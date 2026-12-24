import {Vector3} from 'three';
import {gels} from './gels.js';

const centerY=s=>s.floor+s.lift+.5*s.thickness;

// An edge joins consecutive *material* samples, never the nearest
// spatial neighbor. Folding, crossing a tile or touching the torn ends
// cannot change the topology. The authoritative bodies outlive draw tiles.
function join(a,b){
 // A newly resolved layer cannot stitch itself to a transported strip.
 if(a.peeled||b.peeled)return;
 const rest=Math.hypot(b.birthX-a.birthX,b.birthZ-a.birthZ,b.restY-a.restY);
 const scale=Math.max(.028,Math.min(.072,rest));
 const edge={a,b,rest,scale,creep:0,damage:0};
 a.nextGel=b.prevGel=edge;
 a.mat.edges.push(edge);
}

function pull(s,x,y,z){
 if(s.held){
  s.reaction.x+=x;s.reaction.y+=y;s.reaction.z+=z;
 }else if(s.peeled){
  s.vx+=x*s.invMass;s.vz+=z*s.invMass;
  s.vy+=y*s.invMass;
  if(!s.lift&&s.vy<0)s.vy=0;
  s.awake=true;
 }
}

function tension(edge,dt){
 const {a,b,rest,scale}=edge;
 const dx=b.px-a.px,dy=centerY(b)-centerY(a),dz=b.pz-a.pz;
 const d=Math.hypot(dx,dy,dz);
 if(d<1e-7)return;
 const m=gels[a.gel].cohesion;
 // Use the surviving cross section after secretion, erosion or boiling.
 const mass=1/(a.invMass+b.invMass),k=m.elastic*mass/scale;
 // Matrix damping and the solvent's extensional stress act on the
 // same strain. Fold both into the implicit solve. A slack edge cannot
 // transmit a compressive kick. Gel densities are relative to water.
 const gel=gels[a.gel],nu=gel.viscosity/(1000*gel.density);
 const damping=2*m.damping*Math.sqrt(k*mass)+2*mass*nu/Math.max(scale,d)**2;
 const strain=(d-rest)/scale;
 // Delayed recovery in the tacky gels, almost purely elastic in the bell.
 const target=Math.max(0,Math.min(strain*.53,m.rupture*.34));
 edge.creep+=(target-edge.creep)*(1-Math.exp(-dt*(target>edge.creep?m.creep:.86)));
 const load=strain/(m.rupture*(1-.75*Math.max(a.heatDamage??0,b.heatDamage??0)));
 // A sustained thinning neck fatigues. Unload early and it recovers.
 edge.damage=Math.max(0,edge.damage+dt*(load>.63?7*(load-.63):-.75));
 if(load>=1||edge.damage>=1){
  edge.broken=true;
  return;
 }
 if(strain<=0)return;
 if(strain>m.peel&&(a.peeled||b.peeled)){
  a.peeled=b.peeled=true;
 }
 const wa=a.held||!a.peeled?0:a.invMass,wb=b.held||!b.peeled?0:b.invMass;
 const outward=(dx*(b.vx-a.vx)+dy*(b.vy-a.vy)+dz*(b.vz-a.vz))/d;
 // Implicit Kelvin-Voigt tension. Only contact resists compression.
 const c=damping+dt*k;
 // A fast cursor jump must not inject an unlimited damping impulse
 // in the last substep before separation.
 const force=Math.min(k*scale*m.rupture,k*scale*(strain-edge.creep)+c*outward);
 if(force<=0)return;
 const j=dt*force/(d*(1+dt*(wa+wb)*c));
 pull(a,dx*j,dy*j,dz*j);
 pull(b,-dx*j,-dy*j,-dz*j);
}

export class GelMats{
 constructor(){
  this.deposits=new Map();
  this.live=[];
  this.hands=[];
 }
 register(s,baseH){
  let mat=this.deposits.get(s.matKey);
  if(!mat)this.deposits.set(s.matKey,mat={sections:[],edges:[],active:false});
  const i=s.section;
  mat.sections[i]=s;s.mat=mat;s.restY=baseH+.5*s.thickness;
  if(mat.sections[i-1])join(mat.sections[i-1],s);
  if(mat.sections[i+1])join(s,mat.sections[i+1]);
 }
 prepare(){
  this.live.length=this.hands.length=0;
  for(const mat of this.deposits.values()){
   if(!mat.active||!mat.edges.some(({a,b,broken})=>!broken&&(a.held||b.held||a.awake||b.awake)))continue;
   // A pull can propagate across multiple links within the same tick.
   // Integrate every member of this connected chain at the same cadence.
   for(const s of mat.sections)if(s&&!s.dormant){
    s.paired=true;
    if(s.held){
     (s.reaction??=new Vector3()).set(0,0,0);
     this.hands.push(s);
    }
   }
   for(const link of mat.edges)if(!link.broken){
    const {a,b}=link;
    if(a.dormant||b.dormant){
     // A trace film cannot carry a free end. Two resting sections
     // can still thicken side by side as new material arrives.
     if(a.peeled||b.peeled)link.broken=true;
    }else this.live.push(link);
   }
  }
 }
 solve(dt,step){
  // Alternate direction to avoid favoring one end of the deposit.
  const n=this.live.length;
  for(let i=0;i<n;i++){
   const edge=this.live[step%2?n-1-i:i];
   if(!edge.broken)tension(edge,dt);
  }
 }
 feedback(){
  // Return the integrated impulse once per water tick. The hand already
  // integrated its pose and may have several overlapping contacts.
  for(const s of this.hands){
   const handles=s.carrier?.handles;
   for(const {grip} of handles??[]){
    const mass=Math.max(.22,(grip.mass||0)*handles.size);
    grip.carrier?.velocity.addScaledVector(s.reaction,1/Math.max(mass,s.reaction.length()/1.1));
   }
  }
 }
}

// Pull one existing fold into the neck. Use the very same axes for
// projection, the ray test and the spherical hand. No extra mass or draw
// calls, and no additional geometry to clean up after a rupture.
const along=new Vector3(),direction=new Vector3(),cross=new Vector3(),tangent=new Vector3(),neighbor=new Vector3();
function tip(s,out){
 const st=s.held?s.carrier:null;
 if(st?.tile?.ellipsoids){
  const e=st.tile.ellipsoids[st.g.indices[0]],p=st.swashHeld;
  return out.set(e.cx+(p?.dx??0),e.cy+(p?.dy??0),e.cz+(p?.dz??0));
 }
 return out.set(s.px,centerY(s),s.pz);
}
// Gather a peeled sheet into a rounded, tapered end. Rotate the folds
// together about their pivot so the rim and markings follow the bulk.
function gather(s,load){
 const {parts}=load;
 const lift=s.held?Math.max(0,s.floor-s.pickupBed):s.lift;
 if(!(lift>.001))return;
 const origin=parts[0].source,p=load.pose;
 tangent.set(0,0,0);
 for(const edge of [s.prevGel,s.nextGel]){
  if(!edge||edge.broken||edge.a.dormant||edge.b.dormant)continue;
  const other=edge.a===s?edge.b:edge.a;
  if(!Number.isFinite(other.floor))continue;
  tip(other,neighbor);
  neighbor.x-=origin.cx+p.dx;neighbor.y-=origin.cy+p.dy;neighbor.z-=origin.cz+p.dz;
  tangent.addScaledVector(neighbor,edge.a===s?1:-1);
 }
 const t=1-Math.exp(-lift/Math.max(.022,s.thickness));
 const length=tangent.length(),v=parts[0].rotated;
 along.fromArray(v,3).normalize();
 if(length>.001)tangent.multiplyScalar((tangent.dot(along)<0?-1:1)/length);
 else tangent.copy(along);
 const angle=Math.acos(Math.min(1,along.dot(tangent)))*t;
 cross.crossVectors(along,tangent).normalize();
 for(const part of parts){
  const a=part.rotated;
  along.fromArray(a).applyAxisAngle(cross,angle).multiplyScalar(1-.45*t).toArray(a);
  const l=Math.hypot(a[3],a[4],a[5]),w=Math.hypot(a[6],a[7],a[8]),h=Math.hypot(a[9],a[10],a[11]);
  if(Math.min(l,w,h)<1e-7)continue;
  const radius=Math.cbrt(l*w*h);
  const aspect=part===parts[0]?1+Math.min(1.35,length/(radius*5)):1;
  const L=l*(radius*aspect/l)**t,W=w*(radius/Math.sqrt(aspect)/w)**t;
  along.fromArray(a,3).applyAxisAngle(cross,angle).multiplyScalar(L/l).toArray(a,3);
  along.fromArray(a,6).applyAxisAngle(cross,angle).multiplyScalar(W/w).toArray(a,6);
  along.fromArray(a,9).applyAxisAngle(cross,angle).multiplyScalar(l*w/(L*W)).toArray(a,9);
 }
}

export function stretchFold(s,load){
 const part=load.parts[1],edge=s.nextGel;
 part.strandReach=0;
 if(s.peeled)gather(s,load);
 if(!edge||edge.broken||!s.mat.active||edge.b.dormant||s.dormant)return;
 const {b,rest,scale}=edge;
 if(!(s.peeled||b.peeled)||!Number.isFinite(b.floor))return;
 const origin=load.parts[0].source,p=load.pose,v=part.rotated;
 tip(b,direction);
 direction.x-=origin.cx+p.dx;direction.y-=origin.cy+p.dy;direction.z-=origin.cz+p.dz;
 const d=direction.length();
 if(d<.001)return;
 // A hanging fold also needs to span the gap between thin horizontal
 // sections that have turned upright without appreciable axial strain.
 const gap=Math.max(d-rest,Math.abs(direction.y)-.32*(s.thickness+b.thickness));
 if(gap<=0)return;
 const u=Math.min(1,gap/(scale*.44)),t=u*u*(3-2*u);
 v[0]+=(.5*direction.x-v[0])*t;
 v[1]+=(.5*direction.y-v[1])*t;
 v[2]+=(.5*direction.z-v[2])*t;
 const a=along.fromArray(v,3).length(),w=Math.hypot(v[6],v[7],v[8]),h=Math.hypot(v[9],v[10],v[11]);
 if(Math.min(a,w,h)<1e-7)return;
 along.divideScalar(a);
 direction.multiplyScalar(along.dot(direction)<0?-1/d:1/d);
 const angle=Math.acos(Math.min(1,along.dot(direction)))*t;
 cross.crossVectors(along,direction).normalize();
 // Preserve the covariance ellipsoid's volume as the neck becomes
 // longer and rounder. Rotate all three axes together to avoid shear.
 const length=a+t*(Math.max(a,.63*d)-a);
 const width=(w*h*a/length)**.5*(w/h)**(.5-.37*t);
 const thick=a*w*h/(length*width);
 along.applyAxisAngle(cross,angle).multiplyScalar(length).toArray(v,3);
 along.fromArray(v,6).applyAxisAngle(cross,angle).multiplyScalar(width/w).toArray(v,6);
 along.fromArray(v,9).applyAxisAngle(cross,angle).multiplyScalar(thick/h).toArray(v,9);
 part.strandReach=Math.max(length,width,thick);
}
