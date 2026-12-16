import {Vector3} from 'three';
import {orientation} from './held-pose.js';

// Shoreline analogues, not measured specimens. Tuned for hand-scale play.
// viscosity controls relaxation and drag. 'strength' is a force per bond (N).
export const gels={
 'shell-glue':{label:'Amber shell glue',tint:[.87,.33,.044],density:1.12,aspect:.58,viscosity:5.5,rebound:.065,friction:.91,strength:340},
 'wrack-gel':{label:'Blue spring gel',tint:[.028,.45,.79],density:1.07,aspect:.88,viscosity:.65,rebound:.89,friction:.46},
 'slick-film':{label:'Green slick gel',tint:[.10,.56,.19],density:1.035,aspect:.43,viscosity:1.7,rebound:.04,friction:.036}
};

// A separate random stream keeps existing shells, wood and stone ids stable.
// Only a few patches of stranded material retain enough hydrated gel.
export function gelDeposits(groups,items,sea,random,emit){
 const seen=new Set();
 for(const g of groups){
  if(!g.indices.length||g.baseH<sea-.16||g.baseH>sea+1.42)continue;
  const source=items[g.itemIndices[0]]?.materialId??g.grain?.stone;
  const id=g.wrackSector&&source==='sargassum-wrack'?'wrack-gel':
   g.outcrop||source==='algal-crust'||g.grain?.stone==='coquina-rock'?'slick-film':
   source==='shell-calc'||source==='ribbed-valve'?'shell-glue':null;
  if(!id||seen.has(id)||random()>(g.outcrop?.88:g.wrackBank?.38:.17))continue;
  const turn=random()*Math.PI*2;
  const r=g.outcrop?g.r+.1:g.wrackSector?.7*g.r+.064:.12;
  const size=.089+.052*random();
  if(emit(id,g.x+r*Math.cos(turn),g.z+r*Math.sin(turn),size,turn,source))seen.add(id);
 }
}

export const gripFactor=s=>s.film>0?.055:s.gel?gels[s.gel].friction/.4:1;
export function impactGel(s,speed){
 if(!s.gel)return;
 s.squeeze=Math.min(.38,Math.max(s.squeeze||0,speed*.095));
}
export function updateGel(s,dt){
 if(s.film>0)s.film=Math.max(0,s.film-dt*(1+2*s.wet));
 if(s.gel){
  const mu=gels[s.gel].viscosity;
  s.squeeze=(s.squeeze||0)*Math.exp(-dt*15/(.6+mu));
  if(s.cooldown>0)s.cooldown-=dt;
 }
}

function pos(b){
 return b.wood?new Vector3(b.g.x+b.dx,b.g.baseH+b.dy,b.g.z+b.dz):
  new Vector3(b.px,b.floor+b.lift+.5*b.thickness,b.pz);
}
function inv(b){return b.held||b.locked||b.embedded?0:b.wood?1/Math.max(.03,b.g.mass):b.invMass;}
function kick(b,j,w){
 if(b.held){
  // The hand is position-driven over this tick. Feed the reaction into
  // its next velocity, shared across grips rather than repeated per grip.
  const handles=(b.wood?b:b.carrier)?.handles;
  for(const {grip} of handles??[]){
   const c=grip.carrier;
   // The impulse needed to lift a log can be huge for a tiny dab.
   // Limit the velocity change on the driven hand, even with free wood.
   const inertia=Math.max(.15,(grip.mass||0)*handles.size);
   if(c)c.velocity.addScaledVector(j,1/Math.max(inertia,j.length()/1.25));
  }
 }else if(w){
  if(b.wood&&j.lengthSq()>1e-8)b.sleeping=false;
  b.vx+=w*j.x;b.vy+=w*j.y;b.vz+=w*j.z;
  b.awake=true;b.speed=Math.hypot(b.vx,b.vz);
 }
}

// Sparse, compliant contact welds. Each couples a gel to one touched
// body. Multiple welds let the same dab join two otherwise separate props.
export class GelLinks{
 constructor(){this.links=[];}
 touch(a,b){
  if(a.gel==='slick-film'&&!b.wood)b.film=7;
  if(b.gel==='slick-film')a.film=7;
  if(b.gel==='shell-glue'&&a.gel!=='shell-glue')[a,b]=[b,a];
  if(a.gel!=='shell-glue'||a.cooldown>0||b.gel==='slick-film')return;
  let count=0;
  for(const link of this.links){
   if(link.a===a&&link.b===b||link.b===a&&link.a===b)return;
   if(link.a===a||link.b===a)count++;
  }
  if(count>=5)return;
  const rest=pos(a).sub(pos(b));
  if(b.wood)rest.applyQuaternion(orientation(b).invert());
  this.links.push({a,b,rest});
 }
 advance(dt,local,timber){
  let n=0;
  for(const link of this.links){
   const {a,b,rest}=link;
   if(local.get(a.id)!==a||(b.wood?timber?.shore.props.dynamicGroups.get(b.key)!==b:local.get(b.id)!==b))continue;
   const gap=pos(a).sub(pos(b)).sub(b.wood?rest.clone().applyQuaternion(orientation(b)):rest);
   const wa=inv(a),wb=inv(b),W=wa+wb;
   // Backward Euler Kelvin-Voigt bond, with a peak-load and extension
   // cutoff. Relative velocity includes both opposed moving hands.
   const k=7400,c=1.6*Math.sqrt(k/Math.max(.2,W));
   const j=new Vector3(b.vx-a.vx,b.vy-a.vy,b.vz-a.vz).multiplyScalar(c+dt*k).addScaledVector(gap,-k);
   j.multiplyScalar(dt/(1+dt*W*(c+dt*k)));
   if(gap.length()>.072||j.length()>dt*gels[a.gel].strength){
    a.cooldown=.24;continue;
   }
   this.links[n++]=link;
   if(j.lengthSq()<1e-14)continue;
   kick(a,j,wa);kick(b,j.negate(),wb);
  }
  this.links.length=n;
 }
}
