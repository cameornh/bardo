// Loose beach finds have individual world positions and angular momentum.
// Sparse contacts stay on the CPU, next to the authoritative water/bed samples.
import {grainMass,grainRoll,rollingFraction} from '../shore-bedload.js';
import {bindHandled,caseFootprint,collideCases,fittedPair,rememberStart,solveCases} from './case-contact.js';
import {bearingTop,restingOnFirmBed,startBearing} from './case-bearing.js';
import {advanceRotation} from './patch-load.js';
import {animalContacts} from './loose-impact.js';
import {contactWork} from './contact-work.js';
import {waterPressure} from './water-entry.js';
import {GelMats} from './gel-cohesion.js';
import {contactArea} from '../surface-film.js';
import {GelLinks,boundaryFilm,gels,gripFactor,impactGel,updateGel} from './gels.js';
import {Quaternion,Vector3} from 'three';
import {entrain} from '../coastal-bubbles.js';
import {CELL,key} from './pools.js';

const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const axis=new Vector3();
const bucket=.42;

export const rollingResponse=(dt,wet)=>1-Math.exp(-dt*(wet?24:42));

export function makeBody(g,travel,speed,tile,rolled=travel,rollingSpeed=speed){
 const {ux,uz,length:l,thickness:h,relativeDensity:rho}=g.grain;
 const radius=.45*l,rollRadius=.5*Math.sqrt(l*h);
 const spin=grainRoll(g.grain,rollingSpeed);
 const dx=ux*travel,dz=uz*travel,angle=grainRoll(g.grain,rolled);
 // A loose body can originate in the water column. Its release pose
 // applies once, when tracked, and never replaces an existing body.
 const release=g.release;
 const mass=release?g.mass:grainMass(l,h,rho);
 return {...g.grain,tile,radius,rollRadius,invMass:1/mass,
  birthX:g.x,birthZ:g.z,x:g.x,z:g.z,dx,dz,px:g.x+dx,pz:g.z+dz,travel,speed:Math.abs(speed),
  vx:speed*ux,vz:speed*uz,vy:0,lift:0,wx:uz*spin,wy:0,wz:-ux*spin,
  angle,rotation:new Quaternion().setFromAxisAngle(axis.set(uz,0,-ux),angle),
  revision:0,held:false,wet:0,indexX:g.x,indexZ:g.z,
  ...(release&&{lift:Math.max(0,release.y-g.baseH),floor:g.baseH,
   vx:release.vx,vy:release.vy,vz:release.vz,wy:release.wy,
   speed:Math.hypot(release.vx,release.vz)})};
}

// Sample the same columns as the finite-volume water. A moving object can
// reuse its four corners until it crosses a face or the sand changes.
function ground(s,bed,changed){
 const x=s.px/CELL,z=s.pz/CELL,i=Math.floor(x),j=Math.floor(z);
 if(changed||s.i!==i||s.j!==j){
  const a=i*CELL,b=j*CELL;
  s.h00=bed(a,b);s.h10=bed(a+CELL,b);s.h01=bed(a,b+CELL);s.h11=bed(a+CELL,b+CELL);
  s.i=i;s.j=j;
 }
 const u=x-i,v=z-j,du=s.h10-s.h00,dv=s.h01-s.h00,c=s.h11-s.h10-dv;
 s.sx=(du+c*v)/CELL;s.sz=(dv+c*u)/CELL;
 s.top=s.wideBed?bearingTop(s,caseFootprint(s),bed,changed):s.h00+du*u+dv*v+c*u*v;
 s.floor=s.top-(s.embed||0);
}

function accelerate(s,dt,sea,props,pores,soil){
 const h=s.thickness,density=s.relativeDensity;
 const level=sea.height(s.px,s.pz);
 const yielding=soil&&!s.lift&&(!s.matKey||s.peeled)&&(s.wideBed||soil.support(s,level,dt));
 const burial=Math.max(0,(s.embed||0)-(s.bedDrop||0)),depth=level-s.floor-s.lift-burial;
 if(s.dropped&&s.vy<-.12&&s.wet===0&&depth>0&&level>s.floor+.01){
  entrain(sea,s.px,s.pz,Math.min(1.6,-s.vy*s.radius),.12*s.vx,.12*s.vz);
  props?.onWaterEntry?.(s.material,{x:s.px,y:level,z:s.pz},s.radius,1/s.invMass,-s.vy);
 }
 if(s.lift>0&&!s.gel&&!s.matKey){
  s.wet=depth>0?waterPressure(s,depth,sea.flow(s.px,s.pz,Math.min(level,s.floor+s.lift+burial+h*.5)),dt):0;
  s.vy-=dt*9.81*(1-s.wet/density);
  s.speed=Math.hypot(s.vx,s.vz);
  return true;
 }
 const wet=s.wet=clamp(depth/h,0,Math.max(0,1-burial/h));
 const gravity=9.81*(1-wet/density);
 const slope=Math.sqrt(1+s.sx*s.sx+s.sz*s.sz);
 let contact=s.lift<=0&&s.vy<=0;
 if(contact&&s.vy<0&&!s.wideBed)s.vy=0;
 if(s.matKey&&!s.peeled){
  // An intact film wets the substrate. It can be torn off by contact,
  // excavation, or brisk surf. Tide level alone never sweeps it away.
  if(contact&&!s.speed&&s.vy===0){
   if(!wet)return false;
   const v=sea.flow(s.px,s.pz,Math.min(level,s.floor+s.lift+burial+h*.5));
   if(wet*Math.hypot(v.x,v.z,v.y||0)<1.24)return false;
  }
  s.peeled=true;
  if(s.mat)s.mat.active=true;
 }
 if(!wet&&contact&&!s.speed&&!s.wy&&!s.wx&&!s.wz&&slope<1.04)return !!yielding;
 let ux=0,uz=0;
 if(wet){
  const v=sea.flow(s.px,s.pz,Math.min(level,s.floor+s.lift+burial+h*.5));
  // Run-up head augments the incident orbital flow only outside solved water.
  const native=1-(sea.pools?.get(s.px,s.pz)?.finite??0);
  const bore=native*clamp(level-sea.seaLevel,-.4,.4)*Math.sqrt(9.81/Math.max(.09,depth));
  ux=v.x+bore*s.ux;uz=v.z+bore*s.uz;
  // An upward orbital pulse can lift a submerged piece off its seat.
  const up=(v.y||0)-s.vy;
  if(up>0&&!burial){
   const lift=.48*wet*up*up/(density*h);
   if(!contact||lift>gravity){s.vy+=dt*lift/(1+dt*lift/up);contact=false;}
  }
 }
 const normal=gravity/slope;
 // The resolved contacts supply rolling inertia and grip themselves.
 // Only the single-foot approximation needs the effective mass here.
 const rolling=contact&&!s.wideBed;
 const step=dt*(rolling?1/1.4:1);
 const drag=(s.gel?.84+.16*gels[s.gel].viscosity:.84)*wet/(density*h);
 const ax=contact?-normal*s.sx:0,az=contact?-normal*s.sz:0;
 let friction=rolling?normal*gripFactor(s)*((s.generation?.46:.14)+.043*clamp(s.length/h-1,0,2)+.16*(1-wet)):0;
 if(contact&&s.speed>0&&!wet&&pores?.contacts.length)
  friction*=1+.32*pores.suction(s.px,s.pz);
 const head=drag*Math.hypot(ux,uz);
 const tx=s.vx+step*(ax+head*ux),tz=s.vz+step*(az+head*uz);
 if(tx*tx+tz*tz<=(step*friction)**2){
  s.vx=s.vz=0;
 }else{
  // Solve quadratic drag in the frame of the moving water. An explicit
  // force can reverse a small shell several times in a single physics tick.
  const k=step*friction/Math.hypot(tx,tz);
  const a=s.vx+step*ax-k*tx-ux,b=s.vz+step*az-k*tz-uz;
  const gain=2/(1+Math.sqrt(1+4*step*drag*Math.hypot(a,b)));
  s.vx=ux+a*gain;s.vz=uz+b*gain;
 }
 if(contact){
  // Friction spins a sliding body up to no-slip. A flat valve mostly skids.
  if(rolling){
   const roll=(s.generation?.42:1)*rollingFraction(s.length,h)/s.rollRadius;
   const coupling=rollingResponse(dt,wet);
   s.wx+=(roll*s.vz-s.wx)*coupling;s.wz+=(-roll*s.vx-s.wz)*coupling;
  }
  s.wy*=Math.exp(-dt*(s.generation?16:wet?4:10));
 }else{
  s.vy=(s.vy-dt*gravity)/(1+dt*drag*Math.abs(s.vy));
 }
 if(Math.abs(s.wx)+Math.abs(s.wz)+Math.abs(s.wy)<.015)s.wx=s.wy=s.wz=0;
 s.speed=Math.hypot(s.vx,s.vz);
 return !!(s.speed||s.wx||s.wy||s.wz||!contact||yielding);
}

function pairRadius(a,b){
 // Adjacent sections overlap at rest. Preserve their spacing on release
 // while still letting a peeled section land on the rest of its mat.
 const r=a.radius+b.radius;
 return a.matKey&&a.matKey===b.matKey?Math.min(r,.9*Math.hypot(a.birthX-b.birthX,a.birthZ-b.birthZ)):r;
}

// Normal restitution plus a friction impulse at the contact patch. Inverse
// inertia of the rounded collision envelope is 5 / (2 m r²).
export function collide(a,b,rocks,links,dt,contacts,trace,r=pairRadius(a,b)){
 if(a.held&&b.held){
  // Pieces captured by one grab share a rigid pose.
  for(const h of a.carrier.handles??[])for(const v of b.carrier.handles??[])if(v.grip===h.grip)return;
 }
 if(fittedPair(a,b))return collideCases(a,b,dt,contacts);
 const dx=b.px-a.px,dz=b.pz-a.pz;
 if(dx*dx+dz*dz>=r*r)return;
 const dy=b.floor+b.lift+.5*b.thickness-a.floor-a.lift-.5*a.thickness;
 const height=.5*(a.thickness+b.thickness);
 if(Math.abs(dy)>=height)return;
 // Oblique and overhead impacts use the normal of the expanded ellipsoid.
 // Seated pieces move tangentially to the bed rather than sinking under it.
 const air=a.lift>0||b.lift>0||a.held||b.held;
 const d2=dx*dx+dz*dz+(dy*r/height)**2;
 if(d2>=r*r)return;
 if(trace)trace.overlaps++;
 // An unlifted slick coating wets touching pieces. Do not treat its
 // whole footprint as a rigid puck wedged underneath an existing rock.
 const film=boundaryFilm(a)?a:boundaryFilm(b)?b:null;
 if(film&&(!film.peeled||film.peeling)){
  links.touch(a,b,null,null,contactArea(a.radius,r-Math.sqrt(d2),b.radius));
  impactGel(film,Math.abs(a.vy-b.vy));
  return;
 }
 const y=air?dy*(r/height)**2:0;
 const n=Math.hypot(dx,y,dz),nx=n?dx/n:1,ny=n?y/n:0,nz=n?dz/n:0;
 const wA=a.held||a.lift||ny<0?a.invMass:0,wB=b.held||b.lift||ny>0?b.invMass:0;
 const inv=a.invMass+b.invMass;
 const denom=inv*(nx*nx+nz*nz)+(wA+wB)*ny*ny;
 const overlap=n?(r*r-d2)/(Math.sqrt(n*n+(r*r-d2)*(1+ny*ny*((r/height)**2-1)))+n):r;
 const separation=overlap/denom;
 a.px-=nx*separation*a.invMass;a.pz-=nz*separation*a.invMass;
 b.px+=nx*separation*b.invMass;b.pz+=nz*separation*b.invMass;
 if(a.held)a.floor-=ny*separation*wA;else a.lift=Math.max(0,a.lift-ny*separation*wA);
 if(b.held)b.floor+=ny*separation*wB;else b.lift=Math.max(0,b.lift+ny*separation*wB);
 if(a.gel||b.gel){
  const u=a.radius/r;
  const point=new Vector3(a.px+(b.px-a.px)*u,a.floor+a.lift+.5*a.thickness+dy*a.thickness/(2*height),a.pz+(b.pz-a.pz)*u);
  links.touch(a,b,point,null,contactArea(a.radius,overlap,b.radius),new Vector3(nx,ny,nz));
 }
 a.awake=b.awake=true;
 const approach=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny+(a.vz-b.vz)*nz;
 if(approach<=0)return;
 const rebound=a.gel||b.gel?Math.max(gelRebound(a),gelRebound(b)):.16;
 if(a.gel||b.gel){impactGel(a,approach);impactGel(b,approach);}
 const j=(approach<.47?1:1+rebound)/denom*approach;
 const slip=(a.vz-b.vz)*nx-(a.vx-b.vx)*nz-a.wy*a.radius-b.wy*b.radius;
 const limit=.38*j*Math.min(gripFactor(a),gripFactor(b));
 const jt=clamp(slip/(3.5*inv),-limit,limit);
 if(rocks&&a.stone&&b.stone&&(approach>.15||a.held||b.held)){
  const normal=new Vector3(nx,ny,nz);
  const tangent=new Vector3(-nz,0,nx).multiplyScalar(slip);
  const t=a.radius/r;
  const point=new Vector3(a.px+(b.px-a.px)*t,a.floor+a.lift+.5*a.thickness+dy*a.thickness/(2*height),a.pz+(b.pz-a.pz)*t);
  // The swash solver transfers tangential momentum in the horizontal
  // plane and changes yaw. Include exactly these degrees of freedom.
  const work=contactWork(approach,j,denom,slip,jt,inv*(nx*nx+nz*nz+2.5));
  rocks.rub(a,b,point,normal,tangent,approach,j,null,work);
 }
 const fx=j*nx-jt*nz,fz=j*nz+jt*nx;
 a.vx-=fx*a.invMass;a.vz-=fz*a.invMass;a.vy-=ny*j*wA;
 b.vx+=fx*b.invMass;b.vz+=fz*b.invMass;b.vy+=ny*j*wB;
 a.wy+=2.5*jt*a.invMass/a.radius;b.wy+=2.5*jt*b.invMass/b.radius;
 if(a.generation&&ny<-.25)settleSpin(a,-ny*j*a.invMass);
 if(b.generation&&ny>.25)settleSpin(b,ny*j*b.invMass);
}

// Resistance at a finite contact patch. Limit the angular impulse by
// the normal load, so subdivision and free flight do not bleed spin.
export function settleSpin(s,load){
 const speed=Math.hypot(s.wx,s.wy,s.wz)*s.rollRadius;
 if(!speed||s.held)return;
 const keep=Math.max(0,1-load*(s.generation?.53:.23)/speed);
 s.wx*=keep;s.wy*=keep;s.wz*=keep;
}

function gelRebound(s){
 return (gels[s.gel]?.rebound??0)*(1-.95*(s.heatDamage??0));
}

function candidate(a,b,world,dt,steps,connected){
 if(a===b||b.awake&&(b.sweep>a.sweep||b.sweep===a.sweep&&b.order<a.order))return steps;
 if((b.px-a.px)**2+(b.pz-a.pz)**2>(a.sweep+b.sweep)**2)return steps;
 a.paired=b.paired=true;world.pairs.push(a,b);
 // Material rest distances and envelope dimensions stay fixed during
 // this solve. Sample again next tick, after any fracture or erosion.
 world.ranges.push(pairRadius(a,b));
 if(a.caseReach||b.caseReach){
  world.hasFitted=true;
  if(!b.awake&&!b.precise)connected.push(b);
  a.precise=b.precise=true;
  const spin=s=>Math.hypot(s.wx,s.wy,s.wz);
  // A supported layer is still above the ground. Resolve it between
  // flight updates so water drag never acts on a fictitious free fall.
  steps=Math.max(steps,a.flight,b.flight,Math.min(48,Math.ceil(dt*(spin(a)+spin(b))/.05)));
 }
 const travel=(a.speed+b.speed)/(a.radius+b.radius)+2*Math.abs(a.vy-b.vy)/(a.thickness+b.thickness);
 return Math.max(steps,Math.min(48,Math.ceil(dt*travel)));
}

function move(s,dt,props,pores,soil,animals,elapsed,bed){
 if(animals)dt=animals.sweep(s,dt,elapsed);
 if(s.wideBed&&!s.lift&&s.vy<=0){
  const seat=startBearing(s,caseFootprint(s),soil,bed,dt);
  if(seat){
   // Only the sweep needs the unconstrained pose. Integrating the
   // horizontal prediction permanently would bypass static friction.
   if(s.precise){
    seat.start=s.rotation.clone();seat.angle=s.angle;
    seat.x=s.px;seat.z=s.pz;
    s.px+=dt*s.vx;s.pz+=dt*s.vz;
    advanceRotation(s,dt);
   }
   return seat;
  }
  s.vy=0;
 }
 s.px+=dt*s.vx;s.pz+=dt*s.vz;
 if(s.held){s.floor+=dt*s.vy;return;}
 if(s.caseReach)advanceRotation(s,dt);
 if(s.lift>0||s.vy){
  if(s.gel&&s.vy<=0){
   const sim=props?.view?.activePhysics;
   const y=s.floor+s.lift,top=sim?.materialWorld?.liquids?.support(sim,s.px,s.pz,y,y+dt*s.vy);
   if(top>s.floor){
    s.lift=top-s.floor;s.vy=s.vy<-.55?-s.vy*gelRebound(s):0;
    const drag=Math.exp(-20*dt*gels[s.gel].friction);
    s.vx*=drag;s.vz*=drag;return;
   }
  }
  s.lift+=dt*s.vy;
  if(s.lift<=0){
   if(s.vy<-.12&&pores)pores.press(s.px,s.pz,s.radius,(9.81-s.vy/.035)/s.invMass);
   if(s.dropped&&s.vy<-.5)props?.onLand?.(s.material,{x:s.px,y:s.floor,z:s.pz},s.radius,1/s.invMass,-s.vy);
   if(s.gel)impactGel(s,-s.vy);
   // Resolve the remaining part of the crossing against the bearing
   // surface before returning any restitution impulse from a firm bed.
   const after=s.vy<0?Math.min(dt,s.lift/s.vy):0;
   if(s.wideBed){
    const seat=startBearing(s,caseFootprint(s),soil,bed,after,true);
    if(seat){s.dropped=false;s.lift=0;return seat;}
   }else if(soil&&after>0&&(!s.matKey||s.peeled))soil.support(s,soil.sim.pondSea.height(s.px,s.pz),after,true);
   s.dropped=false;s.lift=0;s.vy=s.vy<-.55?-s.vy*(s.gel?gelRebound(s):.12):0;
  }
 }
}

export class SwashBodies{
 constructor(){
  this.mats=new GelMats();this.gels=new GelLinks();this.held=[];this.bins=new Map();this.bodies=[];this.pairs=[];this.revision=0;
  this.repeated=[];this.fitted=[];this.ranges=[];
 }
 advance(local,sea,bed,dt,changed){
  const {bodies,bins,pairs,props,rocks,bedPores,repeated,fitted,ranges}=this;
  const previous=this.bearingLoads;
  this.bearingLoads=undefined;
  rocks?.begin(dt);
  bodies.length=pairs.length=this.held.length=0;bins.clear();
  repeated.length=fitted.length=ranges.length=0;this.hasFitted=false;
  let steps=1,active=0,restRadius=0,maxSweep=0;
  for(const s of local.values()){
   if(s.dormant||s.skipper&&!s.held)continue;
   if(s.gel)updateGel(s,dt);
   if(s.peeling&&(!s.held||Math.hypot(s.px-s.birthX,s.pz-s.birthZ,s.floor-s.peelFloor)>s.radius))s.peeling=false;
   const sweptHand=s.held&&rocks&&s.carrier;
   if(sweptHand){
    rocks.prepare(s,dt);
    if(s.caseReach)bindHandled(s,s.carrier);
    if(this.soil&&(s.embed||s.vy<0))this.soil.pull(s,bed(s.px,s.pz),sea.height(s.px,s.pz),dt);
   }
   else if(s.held){
    if((this.timber||s.mat)&&s.carrier){
     const st=s.carrier,p=st.swashHeld;
     s.px=st.g.x+st.dx+(p?.dx??0);s.pz=st.g.z+st.dz+(p?.dz??0);
     s.floor=st.g.baseH+st.dy+(st.g.seat??0)+(p?.bedRise??0)+(p?.lift??0);s.lift=0;
     s.vx=st.vx;s.vy=st.vy;s.vz=st.vz;s.speed=Math.hypot(s.vx,s.vz);
     s.sweep=s.radius;s.awake=true;this.held.push(s);
    }
    continue;
   }
   const shape=this.soil&&s.caseReach&&caseFootprint(s);
   const firstSeat=shape&&!s.wideBed;
   s.wideBed=!!shape;
   if(!sweptHand&&(changed||s.i==null||firstSeat)){
    const prev=s.i==null&&!(shape&&s.dropped)?undefined:s.floor;
    ground(s,bed,true);
    // Lowering the sand removes support. Preserve altitude until gravity
    // closes the gap, ignoring sub-millimetre changes from wind ripples.
    if(prev!=null&&(s.lift>0||prev-s.floor>.001))s.lift=Math.max(0,s.lift+prev-s.floor);
   }
   s.flight=0;
   if(!sweptHand){
    if((s.lift>0||s.sinkSpeed||s.wideBed)&&!s.gel&&!s.matKey){
     const travel=dt*(Math.abs(s.vy)+Math.abs(s.sinkSpeed||0)+9.81*dt+.25*s.speed);
     s.flight=s.lift||s.sinkSpeed||s.vy?Math.min(32,Math.max(1,Math.ceil(travel/Math.max(.004,.4*s.thickness)))):1;
     s.awake=!shape||!restingOnFirmBed(s,caseFootprint(s),this.soil);
    }else s.awake=accelerate(s,dt,sea,props,bedPores,this.soil);
   }
   s.precise=false;s.paired=false;s.scanned=false;s.order=bodies.length;bodies.push(s);
  }
  if(this.gels.patches.size||this.gels.coated.size)this.gels.advance(dt,local,this.timber,sea);
  for(const s of bodies){
   const id=key(Math.floor(s.px/bucket),Math.floor(s.pz/bucket));
   s.next=bins.get(id);bins.set(id,s);
   s.sweep=(s.caseReach??s.radius)+dt*s.speed;maxSweep=Math.max(s.sweep,maxSweep);
   if(s.awake)active++;
   else restRadius=Math.max(restRadius,s.caseReach??s.radius);
  }
  this.active=active;
  // Only the contact survey requests these counts. Distinguish broad
  // phase candidates from constraints actually reached at each substep.
  const trace=this.observeContacts?{bodies:bodies.length,active,steps:0,paired:0,precise:0,
   pairs:0,shelves:0,surfaces:0,links:0,overlaps:0,patches:0,rockHits:0,surfaceHits:0,targets:0,recoils:0,
   faceTests:0,projections:0,afterSurfaces:0,afterLinks:0,afterShelves:0}:null;
  if(this.timber)steps=this.timber.candidates(this.held.length?bodies.concat(this.held):bodies,dt,bins,bucket,this.held.length?Infinity:maxSweep);
  this.mats.prepare();
  if(!active&&!this.timber?.pairs.length&&!this.mats.live.length){
   if(trace)this.observeContacts(trace);
   return;
  }
  if(trace)trace.afterSurfaces=steps;
  if(this.mats.live.length)steps=Math.max(steps,Math.min(12,Math.ceil(dt*120)));
  if(trace)trace.afterLinks=steps;
  if(rocks)steps=rocks.candidates(bodies,steps,bins,bucket,maxSweep);
  if(trace)trace.afterShelves=steps;
  // One swept broad phase per water tick. Only close pairs need substeps.
  const connected=[];
  for(const s of bodies){
   if(!s.awake)continue;
   // The larger sweep owns the pair. A single fast throw cannot expand
   // every other search, and a very long sweep costs at most one list scan.
   const r=s.sweep+Math.max(s.sweep,restRadius);
   if(r>bucket*2){
    for(const b of bodies)steps=candidate(s,b,this,dt,steps,connected);
    continue;
   }
   for(let i=Math.floor((s.px-r)/bucket);i<=Math.floor((s.px+r)/bucket);i++)
    for(let j=Math.floor((s.pz-r)/bucket);j<=Math.floor((s.pz+r)/bucket);j++)
     for(let b=bins.get(key(i,j));b;b=b.next)steps=candidate(s,b,this,dt,steps,connected);
  }
  // A moving patch can load a chain of already seated neighbours.
  // Close the local graph before solving, including sleeping pairs.
  for(const s of connected){
   s.scanned=true;
   const r=s.sweep+restRadius;
   for(let i=Math.floor((s.px-r)/bucket);i<=Math.floor((s.px+r)/bucket);i++)
    for(let j=Math.floor((s.pz-r)/bucket);j<=Math.floor((s.pz+r)/bucket);j++)
     for(let b=bins.get(key(i,j));b;b=b.next)if(!b.awake&&!b.scanned&&(s.caseReach||b.caseReach))
      steps=candidate(s,b,this,dt,steps,connected);
  }
  // Capture all swept case starts before the first body moves.
  if(this.hasFitted)for(const s of bodies)if(s.precise)fitted.push(s);
  const animals=animalContacts(props,sea,dt,bedPores,bodies);
  if(trace){
   trace.steps=steps;trace.pairs=pairs.length/2;trace.shelves=(rocks?.near.length??0)/2;
   trace.surfaces=(this.timber?.pairs.length??0)/3;trace.links=this.mats.live.length;
   trace.precise=fitted.length;
  }
  const sub=dt/steps,contacts=[];
  let loads,bearings;
  for(let step=0;step<steps;step++){
   if(this.mats.live.length)this.mats.solve(sub,step);
   for(const s of fitted)rememberStart(s);
   for(const s of step?repeated:bodies){
    // The swept graph is fixed for this tick. Build the remaining
    // schedule in body order on the first pass, including sleepers
    // that a neighbour, gel link, shelf or timber might wake later.
    if(!step&&s.paired)repeated.push(s);
    if(!s.awake&&!(s.paired&&s.wideBed))continue;
    const interval=s.paired?sub:dt;
    if(!s.flight){
     move(s,interval,props,bedPores,this.soil,animals,step*sub,bed);
     if(s.precise&&!s.caseReach)advanceRotation(s,interval);
     continue;
    }
    // Resolve the crossing locally. A thin valve can enter and leave
    // within one swash tick. Never multiply the work of unrelated pairs.
    const count=s.paired?Math.ceil(s.flight/steps):s.flight;
    const h=interval/count;
    for(let i=0;i<count;i++){
     accelerate(s,h,sea,props,bedPores,this.soil);
     const seat=move(s,h,props,bedPores,this.soil,animals,step*sub+i*h,bed);
     if(seat){
      loads??=new Map();
      if(!s.paired||i<count-1)solveCases([],h,loads,this.soil,null,new Map([[s,seat]]));
      else (bearings??=new Map()).set(s,seat);
     }
     if(!s.caseReach)advanceRotation(s,h);
    }
   }
   contacts.length=0;
   for(let k=0;k<pairs.length;k+=2)collide(pairs[k],pairs[k+1],rocks,this.gels,sub,contacts,trace,ranges[k/2]);
   if(contacts.length||bearings?.size){
    if(trace)trace.patches+=contacts.length;
    if(bedPores||this.soil)loads??=new Map();
    solveCases(contacts,sub,loads,this.soil,pairs,bearings);
    if(this.soil)for(const s of fitted)if(s.embed&&!s.held){
     this.soil.reseat(s,bearings?.get(s));
     if(s.sinkSpeed&&!s.flight)s.flight=1;
    }
    bearings?.clear();
   }
   rocks?.solve(trace);
   this.timber?.solve((step+1)/steps,dt,trace);
  }
  if(trace){
   trace.paired=repeated.length;
   trace.targets=animals?.all?.length??0;trace.recoils=animals?.moved?.size??0;
   this.observeContacts(trace);
  }
  if(loads&&dt>0)for(const [s,p] of loads){
   const old=previous?.get(s);
   if(p.pads)this.soil.transmitPads(p.pads,dt,old?.pads);
   p.force=p.j/dt;
   if(!p.j)continue;
   const x=p.x/p.j,z=p.z/p.j;
   bedPores?.press(x,z,s.radius,p.force);
   if(!p.pads)this.soil?.transmit(s,x,z,p.force,old?.force??0);
  }
  if(this.soil)this.bearingLoads=loads;
  for(const s of bodies){
   if(!s.awake)continue;
   if(s.held){rocks.project(s);continue;}
   const prev=s.floor;
   ground(s,bed,false);
   if(s.lift>0||!s.embed&&prev-s.floor>Math.max(.01,.45*dt*s.speed))s.lift=Math.max(0,s.lift+prev-s.floor);
   if(!s.flight&&!s.precise&&!s.caseReach)advanceRotation(s,dt);
   s.dx=s.px-s.x;s.dz=s.pz-s.z;
   s.travel=s.dx*s.ux+s.dz*s.uz;
   s.speed=Math.hypot(s.vx,s.vz);s.revision++;
   // Refresh spatial visibility only after leaving the old padded region.
   if(Math.abs(s.px-s.indexX)>4||Math.abs(s.pz-s.indexZ)>4){
    s.indexX=s.px;s.indexZ=s.pz;this.revision++;
   }
  }
  this.mats.feedback();
  rocks?.finish();
 }
}
