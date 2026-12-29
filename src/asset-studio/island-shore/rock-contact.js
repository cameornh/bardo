import {gripReaction} from './grip-reaction.js';
import {balance,impact as normalWork,settle} from './work-balance.js';
import {contactWork} from './contact-work.js';
import {Vector3,Quaternion} from 'three';
import {facePlanes,MIN_VOLUME} from './rock-shape.js';
import {radialContact} from './carved-solid.js';
import {MineralSparks} from './rock-sparks.js';
import {gels,gripFactor,impactGel} from './gels.js';
import {settleSpin} from './rigid-swash.js';
import {key} from './pools.js';
import {contactFailure,spanFailure} from './edge-load.js';
import {splitStone,chipShelf,spallWorkPerVolume} from './rock-fracture.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const center=s=>new Vector3(s.px,s.floor+s.lift+.5*s.thickness,s.pz);
const velocity=s=>new Vector3(s.vx,s.vy,s.vz);
const axis=(e,k)=>new Vector3(e[k+'x'],e[k+'y'],e[k+'z']);
// Asperity work per unit area is stress times slip. Heat spreads about
// two diffusion lengths during contact. The 1 mm run and conversion
// of closing speed to grain slip are unresolved scales.
export function flashFraction(m,speed){
 if(!m)return 0;
 const run=.001,capacity=m.density*m.heatCapacity;
 const rise=.5*m.yieldStress*(1-m.porosity)*Math.sqrt(speed*run/(capacity*m.thermalConductivity));
 return clamp((rise-900)/500,0,1);
}
const R=Math.sqrt(1.71); // Opaque covariance surface in coastal-props.
export const SLOTS=64,STROKES=64;
const tag=(key,g,i)=>key+':'+g.id+':'+(g.grain?.generation??0)+':'+i;

// A short ring of material-space line segments per touched lobe. No
// screen-space trails, texture allocations or uploads on idle frames.
class Scratches{
 constructor(){
  this.data=new Float32Array(SLOTS*STROKES*8);
  this.ids=new Map();this.rows=[];this.next=0;this.revision=0;
 }
 bind(key,tile){
  if(!this.ids.size)return;
  for(const g of tile.groups)if(g.outcrop||g.grain?.stone)
   for(const i of g.indices){
    const row=this.ids.get(tag(key,g,i));
    if(row){row.e=tile.ellipsoids[i];row.e.scratch=row.slot;}
   }
 }
 draw(props,key,g,i,e,point,other,now,width,pressure){
  const id=tag(key,g,i);
  let row=this.ids.get(id);
  if(!row){
   const slot=this.next++%SLOTS,prev=this.rows[slot];
   if(prev){
    if(prev.e.scratch===slot)delete prev.e.scratch;
    this.ids.delete(prev.id);
   }
   this.data.fill(0,slot*STROKES*8,(slot+1)*STROKES*8);
   row={slot,id,e,n:0};this.ids.set(id,row);this.rows[slot]=row;
   e.scratch=slot;props.signature=undefined;
  }
  const join=row.point&&row.other===other&&now-row.time<.095&&point.distanceToSquared(row.point)<.55;
  const from=join?row.point:point;
  if(join&&from.distanceToSquared(point)<width*width*.2){row.time=now;return;}
  const k=8*(row.slot*STROKES+row.n++%STROKES);
  from.toArray(this.data,k);point.toArray(this.data,k+4);
  this.data[k+3]=width;this.data[k+7]=pressure;
  row.other=other;row.point=point;row.time=now;this.revision++;
 }
}

// Orient the stroke in the same local basis used by the pixel ray. Invert
// swash roll first. Manual wrist rotation is already in the source axes.
function localDirection(e,dir){
 const u=axis(e,'a'),v=axis(e,'b'),w=axis(e,'n');
 return new Vector3(u.dot(dir)/u.lengthSq(),v.dot(dir)/v.lengthSq(),w.dot(dir)/w.lengthSq()).normalize();
}
export class RockContacts{
 constructor(shore){
  this.shore=shore;this.shelves=[];this.near=[];this.books=[];this.breaks=new Map();this.chips=new Map();
  this.projections=new WeakMap();
  this.sparks=new MineralSparks();this.marks=new Scratches();this.flashes=[];this.time=0;this.seed=1729;
 }
 refit(lobe,e){
  // Replacing the planes also invalidates every projected support.
  lobe.faces=facePlanes(e);
  lobe.carving=e.carving;lobe.planes=e.planes;
  lobe.bound=e.boundR;
 }
 shelf(key,tile,g){
  // Keep the actual tilted faces, including the shell-rich ridges.
  // A whole shelf produces just one (deepest) impulse per substep.
  const lobes=[];
  for(const i of g.indices){
   const e=tile.ellipsoids[i];
   const axes=['a','b','n'].map(k=>axis(e,k).multiplyScalar(R));
   const radii=axes.map(v=>v.length());
   lobes.push({i,inclusion:e.inclusion,origin:axis(e,'c'),axes:axes.map(v=>v.normalize()),radii,bound:Math.max(...radii)});
   if(e.planes)this.refit(lobes.at(-1),e);
  }
  this.shelves.push({key,id:g.id,x:g.x,z:g.z,r:g.r*1.55,lobes});
 }
 begin(dt){
  this.sparks.advance(dt,this.shore.sim,this.shore.sea);
  this.time+=dt;this.dt=dt;this.near.length=0;
  while(this.flashes.length&&this.time-this.flashes[0].time>.16)this.flashes.shift();
 }
 candidates(bodies,steps,bins,bucket,maxSweep){
  if(!this.shelves.length)return steps;
  const admit=(s,shelf)=>{
   if(!s.awake||(!s.stone&&!s.gel)||Math.abs(s.px-shelf.x)>shelf.r+s.sweep||Math.abs(s.pz-shelf.z)>shelf.r+s.sweep)return;
   s.paired=true;this.near.push(s,shelf);
   steps=Math.max(steps,Math.min(48,Math.ceil(this.dt*(s.speed+Math.abs(s.vy))/s.radius)));
  };
  for(const shelf of this.shelves){
   const range=shelf.r+maxSweep;
   if((2*range/bucket+2)**2>bodies.length){
    for(const s of bodies)admit(s,shelf);
   }else{
    for(let i=Math.floor((shelf.x-range)/bucket);i<=Math.floor((shelf.x+range)/bucket);i++)
     for(let j=Math.floor((shelf.z-range)/bucket);j<=Math.floor((shelf.z+range)/bucket);j++)
      for(let s=bins.get(key(i,j));s;s=s.next)admit(s,shelf);
   }
  }
  return steps;
 }
 // Sweep from the previous physics sample. The hand integration has
 // already run, so feeding its position in as a new origin would teleport.
 prepare(s,dt){
  const st=s.carrier,p=st.swashHeld;
  const x=st.g.x+st.dx+(p?.dx??0),z=st.g.z+st.dz+(p?.dz??0);
  const y=st.g.baseH+st.dy+(st.g.seat??0)+(p?.bedRise??0)+(p?.lift??0);
  s.goalX=x;s.goalY=y;s.goalZ=z;
  s.vx=(x-s.px)/dt;s.vy=(y-s.floor)/dt;s.vz=(z-s.pz)/dt;
  s.speed=Math.hypot(s.vx,s.vz);s.awake=true;
  if(st.span&&s.stone){
   const {a,b}=st.span;
   const left=a.grip.carrier.position,right=b.grip.carrier.position;
   const axis=right.clone().sub(left).normalize();
   const book=gripReaction(st.span,axis,dt);
   st.span.sink=this.shore;
   this.books.push(book);
   if(book.impulse>0){
    const row=st.tile.ellipsoids[st.g.indices[0]];
    const material=this.shore.sim.materialWorld?.palette?.get(s.stone);
    const failed=spanFailure(row,s.rotation,new Vector3(x,y+.5*s.thickness,z),left,right,
     book.force,book.elasticAfter,material);
    if(failed)this.breaks.set(s,{...failed,book});
   }
  }
 }
 project(s){
  const st=s.carrier,d=new Vector3(s.px-s.goalX,s.floor-s.goalY,s.pz-s.goalZ);
  if(d.lengthSq()<1e-14)return;
  st.dx+=d.x;st.dy+=d.y;st.dz+=d.z;
  st.vx=s.vx;st.vy=s.vy;st.vz=s.vz;
  for(const item of st.handles??[]){
   const c=item.grip.carrier;
   c.position.add(d);
   const n=d.clone().normalize(),inward=c.velocity.dot(n);
   if(inward<0)c.velocity.addScaledVector(n,-inward);
  }
  this.shore.props._applyGroupTransform(st);this.shore.props.signature=undefined;
 }
 queue(s,normal,energy,glance,book){
  if(s.tile==null||s.tooSmall||s.volume<2*MIN_VOLUME||s.groupId==null||this.breaks.has(s))return;
  this.breaks.set(s,{normal,energy,glance,book});
 }
 damage(s,n,energy,tangent,approach,book){
  if(s.tile==null||s.tooSmall||s.groupId==null||s.volume<2*MIN_VOLUME)return;
  const oblique=tangent&&tangent.length()>.35*approach;
  this.queue(s,n,energy,oblique?tangent.clone().normalize():null,book);
 }
 rub(s,b,point,n,tangent,approach,load,surface,work=contactWork(approach,load,s.invMass+(b?.invMass??0))){
  if(!work.total)return;
  const {props,land,sim}=this.shore;
  const before=this.sparks.emittedJ;
  this.trace(s,b,point,n,tangent,approach,load,surface,work.total);
  // Reserve only particles that actually left the interface. A wet
  // contact or full particle pool keeps this energy at the contact.
  const emitted=this.sparks.emittedJ-before;
  const book=balance('mineral',s,b,point);
  normalWork(book,work.approach,work.normalImpulse,work.normalK);
  if(work.tangentK>0){
   const initial=.5*work.slip**2/work.tangentK;
   book.kineticBefore+=initial;book.kineticAfter+=initial-work.shear;
   book.frictionImpulse=work.frictionImpulse;
  }
  book.emitted=emitted;
  book.remaining=work.total-emitted;
  this.books.push(book);
  const retained=Math.max(0,1-emitted/work.total);
  const shelf=surface?.shelf,lobe=surface?.lobe;
  const share=b||lobe?.faces||lobe?.inclusion ? .5 : 1;
  const impact=work.normal*retained,friction=work.shear*retained;
  const react=(body,sign)=>{
   if(body.tile==null||this.breaks.has(body))return;
   const direction=n.clone().multiplyScalar(sign),slide=tangent.clone().multiplyScalar(sign);
   const material=sim.materialWorld?.palette?.get(body.stone);
   if(material&&load>0){
    const tile=props._loadTile(body.tile,land,sim.sandTerrain);
    const row=tile.ellipsoids[tile.groups[body.groupId]?.indices[0]];
    const force=direction.clone().multiplyScalar(-load/this.dt)
     .addScaledVector(slide.clone().normalize(),-Math.abs(work.frictionImpulse)/this.dt);
    const chip=contactFailure(row,body.rotation,center(body),point,force,(impact+friction)*share,material);
    if(chip){this.breaks.set(body,{...chip,book});return;}
   }
   if(impact>0)this.damage(body,direction,impact*share,slide,approach,book);
  };
  react(s,1);if(b)react(b,-1);
  const shelfWork=shelf?impact*(1-share):0;
  if(shelfWork>(this.chips.get(shelf)?.energy??0)&&(!lobe.faces||shelfWork>=MIN_VOLUME*spallWorkPerVolume)){
   this.chips.set(shelf,{lobe,book,energy:shelfWork,n:n.clone().negate(),local:surface.local});
  }
  this.shore.onContactWork?.({...work,emitted,first:(impact+friction)*share,second:b?(impact+friction)*share:shelfWork});
 }
 trace(s,b,point,n,tangent,approach,load,surface,work){
  const speed=tangent.length(),inv=s.invMass+(b?.invMass??0);
  const {props,sea,land,sim}=this.shore;
  const strike=approach>2.4;
  if(load<.00001||(!strike&&(speed<.045||(!s.held&&!b?.held&&speed<.6))))return;
  const mark=(body,normal,other,face)=>{
   const key=face?.key??body.tile;
   if(key==null||!props)return;
   const tile=props._loadTile(key,land,sim.sandTerrain);
   const g=tile.groups[face?.id??body.groupId];
   if(!g)return;
   const i=face?.i??g.indices[0],e=tile.ellipsoids[i];
   const p=face?.local?.clone()??localDirection(e,normal.clone().applyQuaternion(new Quaternion().copy(body.rotation).invert()));
   // Record points on the actual surface. Projecting everything to the
   // unit ball would transfer old scratches onto a newly cut interior.
   if(e.planes&&!face){
    let distance=Infinity;
    for(const [x,y,z,d] of e.planes){
     const facing=x*p.x+y*p.y+z*p.z;
     if(facing>0)distance=Math.min(distance,d/facing);
    }
    p.multiplyScalar(distance);
   }
   const width=clamp(.0021/Math.hypot(e.ax,e.ay,e.az),.006,.092);
   this.marks.draw(props,key,g,i,e,p,other,this.time,width,clamp(.42+load*inv,.45,.92));
  };
  if(speed>=.045){
   mark(s,n,b?.id??surface.key+':'+surface.id);
   mark(b,n.clone().negate(),s.id,surface);
  }
  if(!strike&&(speed<.85||speed*load*inv<.07)||this.time<Math.max(s.nextFlash??0,b?.nextFlash??0)||
    sea.height(point.x,point.z)>=point.y-.006)return;
  const palette=sim.materialWorld?.palette,slip=Math.hypot(speed,approach);
  // Either surface can shed a hot fragment. Mechanical-only contact
  // fixtures have no thermal library and use the full work allowance.
  const hot=palette?Math.max(flashFraction(palette.get(s.stone),slip),
   flashFraction(palette.get(b?.stone??surface?.materialId),slip)):1;
  if(!hot)return;
  s.nextFlash=this.time+.075;
  if(b)b.nextFlash=s.nextFlash;
  const rand=()=>((this.seed=Math.imul(1664525,this.seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<4;i++){
   const v=tangent.clone().multiplyScalar((.23+rand()*.85)/Math.max(.1,speed));
   v.add(new Vector3(rand()-.5,rand()*.74,rand()-.5)).addScaledVector(n,-.21*rand());
   const p=point.clone();
   this.sparks.eject(p,v,Math.min(.14,work*.015*hot));
   if(this.flashes.length<48)this.flashes.push({time:this.time,p,v});
  }
 }
 // The collision envelope is axisymmetric and upright. Travel, spin and
 // slip change the distance to a plane, but leave its support radius
 // unchanged. Keep no strong reference to departed grains or old faces.
 faceSupport(faces,s){
  let grains=this.projections.get(faces);
  if(!grains)this.projections.set(faces,grains=new WeakMap());
  let entry=grains.get(s);
  if(!entry||entry.radius!==s.radius||entry.thickness!==s.thickness){
   entry={radius:s.radius,thickness:s.thickness,values:[]};
   grains.set(s,entry);
  }
  return entry.values;
 }
 solve(trace){
  for(let k=0;k<this.near.length;k+=2){
   const s=this.near[k],shelf=this.near[k+1],p=center(s);
   let best=0,hit;
   for(const lobe of shelf.lobes){
    const {i,origin,axes,radii,bound}=lobe;
    if(p.distanceToSquared(origin)>(bound+Math.max(s.radius,.5*s.thickness))**2)continue;
    const d=p.clone().sub(origin),n=new Vector3(),local=new Vector3();
    if(lobe.faces){
     let depth=Infinity,support;
     const supports=this.faceSupport(lobe.faces,s);
     for(let j=0;j<lobe.faces.length;j++){
      const face=lobe.faces[j],a=face.n;
      if(trace){trace.faceTests++;if(supports[j]==null)trace.projections++;}
      const r=supports[j]??=Math.hypot(a.x*s.radius,a.y*.5*s.thickness,a.z*s.radius);
      const room=face.d+r-d.dot(a);
      if(room<depth){depth=room;n.copy(a);support=r;}
      if(depth<=best)break;
     }
     if(depth<=best)continue;
     if(lobe.carving&&!lobe.carving.blank){
      const r=radii[0]/R,h=radii[2]/R;
      const x=d.dot(axes[0])/r,y=d.dot(axes[1])/r,z=d.dot(axes[2])/h;
      const penetration=r*radialContact(lobe.carving,x,y,z,s.radius/r,.5*s.thickness/h,local,lobe.planes,r/h);
      if(penetration<=best)continue;
      if(penetration<depth&&(local.lengthSq()||Math.abs(n.y)<.5)){
       depth=penetration;
       if(local.lengthSq()){
        n.copy(axes[0]).multiplyScalar(local.x).addScaledVector(axes[1],local.y).addScaledVector(axes[2],local.z);
        support=Math.hypot(n.x*s.radius,n.y*.5*s.thickness,n.z*s.radius);
       }else n.copy(axes[0]).multiplyScalar(x).addScaledVector(axes[1],y).normalize();
      }
     }
     best=depth;
     const point=p.clone().addScaledVector(n,depth-support);
     d.subVectors(point,origin);
     for(let j=0;j<3;j++)local.setComponent(j,R*d.dot(axes[j])/radii[j]);
     hit={lobe,n,point,face:{key:shelf.key,id:shelf.id,i,local}};
     continue;
    }
    let r2=0;
    for(let j=0;j<3;j++){
     const a=axes[j],r=radii[j]+Math.hypot(s.radius*a.x,.5*s.thickness*a.y,s.radius*a.z);
     const u=d.dot(a)/r;
     r2+=u*u;local.setComponent(j,u);n.addScaledVector(a,u/r);
    }
    if(r2>=1||r2<1.e-12)continue;
    const depth=(1-Math.sqrt(r2))*Math.sqrt(r2)/n.length();
    if(depth<=best)continue;
    best=depth;local.normalize();
    const point=origin.clone();
    for(let j=0;j<3;j++)point.addScaledVector(axes[j],radii[j]*local.getComponent(j));
    hit={lobe,n:n.normalize(),point,face:{key:shelf.key,id:shelf.id,i,local}};
   }
   if(!hit)continue;
   if(trace)trace.rockHits++;
   const {n,point,face}=hit,v=velocity(s),approach=-v.dot(n),tangent=v.clone().addScaledVector(n,approach);
   const j=Math.max(0,approach)*(s.held||approach<.55?1:1+(gels[s.gel]?.rebound??.16));
   if(s.gel)impactGel(s,approach);
   const friction=(s.generation?.73:.49)*gripFactor(s);
   const speed=tangent.length(),drag=Math.min(speed,friction*j);
   if(s.stone&&j>0){
    const work=contactWork(approach,j/s.invMass,s.invMass,speed,drag/s.invMass,s.invMass);
    this.rub(s,null,point,n.clone().negate(),tangent,approach,work.normalImpulse,{...face,shelf,lobe:hit.lobe},work);
   }
   v.addScaledVector(n,j).addScaledVector(tangent,-drag/(speed||1));
   if(n.y>0)settleSpin(s,j*n.y);
   s.vx=v.x;s.vy=v.y;s.vz=v.z;
   // The normal projection alone moves a resting chip downslope by
   // gravity * dt² every tick, even when static friction stopped the slide.
   if(!s.held&&n.y>.72&&approach>0&&approach<.55&&v.lengthSq()<1e-10){
    s.lift+=best/n.y;
   }else{
    s.px+=best*n.x;s.pz+=best*n.z;
    if(s.held)s.floor+=best*n.y;else s.lift=Math.max(0,s.lift+best*n.y);
   }
  }
 }
 finish(){
  for(const [s,{normal,energy,glance,partition,book,cost}] of this.breaks)splitStone(this.shore,s,normal,energy,glance,partition,book,cost);
  this.breaks.clear();
  for(const [shelf,{lobe,energy,n,local,book}] of this.chips)chipShelf(this.shore,shelf,lobe,energy,n,local,book);
  for(const book of this.books)settle(this.shore,book);
  this.books.length=0;
  this.chips.clear();
 }
}
