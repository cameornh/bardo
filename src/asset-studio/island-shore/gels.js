import {Vector3} from 'three';
import {orientation} from './held-pose.js';

// Shoreline analogues, not measured specimens. Tuned for hand-scale play.
// Viscosity controls drag and impact recovery. Strength is the external
// adhesive bond limit (N). Cohesion is separate: acceleration per unit
// strain, damping ratio, peel and rupture strains, and creep per second.
export const gels={
 'shell-glue':{label:'Amber shell glue',tint:[.56,.285,.11],density:1.12,viscosity:5.5,rebound:.065,friction:.91,strength:340,
  waterContent:.74,boilingPoint:375.1,binder:.88,heatDamage:.012,
  cohesion:{elastic:86,damping:.91,peel:1.08,rupture:4.9,creep:1.55}},
 // Retain the original material key for saved items and transect links.
 'wrack-gel':{label:'Blue spring gel',tint:[.115,.265,.37],density:1.07,viscosity:.65,rebound:.89,friction:.46,
  waterContent:.95,boilingPoint:373.75,binder:.08,heatDamage:.087,
  cohesion:{elastic:174,damping:.28,peel:.49,rupture:2.6,creep:.025}},
 'slick-film':{label:'Green slick gel',tint:[.163,.31,.106],density:1.035,viscosity:1.7,rebound:.04,friction:.036,
  waterContent:.90,boilingPoint:374.2,binder:.035,heatDamage:.004,
  cohesion:{elastic:57,damping:.68,peel:.36,rupture:1.04,creep:.75}}
};

// A separate random stream keeps existing shells, wood and stone ids stable.
// Only a few patches of stranded material retain enough hydrated gel.
// Follow a valve margin or the damp apron of a rock.
// Section order defines the connected path. Make the complete
// path before publishing anything so a truncated tile can't leave a bead.
export function gelDeposits(groups,items,ellipsoids,land,sea,random,emit){
 const seen=new Set();
 for(const g of groups){
  if(!g.indices.length||g.baseH<sea-.16||g.baseH>sea+1.42||g.grain?.gel)continue;
  const source=items[g.itemIndices[0]]?.materialId??g.grain?.stone;
  const id=g.outcrop||source==='algal-crust'||g.grain?.stone==='coquina-rock'?'slick-film':
   source==='shell-calc'||source==='ribbed-valve'?'shell-glue':null;
  if(!id||seen.has(id)||random()>(g.outcrop?.88:.17))continue;
  const glue=id==='shell-glue';
  // Use the long axis of a real source lobe. On a ledge start at the
  // outermost exposed edge instead of in the middle of a buried block.
  let e=ellipsoids[g.indices[0]];
  const score=a=>g.outcrop?Math.hypot(a.cx-g.x,a.cz-g.z):Math.hypot(a.ax,a.az);
  for(const i of g.indices)if(score(ellipsoids[i])>score(e))e=ellipsoids[i];
  const u=Math.atan2(e.az,e.ax)+(random()<.5?Math.PI:0);
  const v=g.outcrop?Math.atan2(e.cz-g.z,e.cx-g.x):u+Math.PI/2;
  const bend=(random()-.5)*.9,size=.85+.33*random(),parts=[];
  const N=glue?5:6;
  const margin=g.outcrop?Math.hypot(e.ax,e.az):Math.hypot(e.bx,e.bz);
  const radius=glue?.033+Math.min(margin,.047):margin+.032;
  const key=id+'/'+g.x+'/'+g.z;
  for(let j=0;j<N;j++){
   const t=2*j/(N-1)-1;
   const a=v+t*(glue?1.18:Math.min(.65,.115/radius));
   const along=t*(glue?.021:.091)*size;
   const across=radius+(random()-.5)*.021;
   const x=e.cx+across*Math.cos(a)-along*Math.sin(v);
   const z=e.cz+across*Math.sin(a)+along*Math.cos(v);
   const y=land.height(x,z);
   if(y<sea-.055||y>sea+1.5)break;
   const turn=a-Math.PI/2+(random()-.5)*.73+bend*t*.18;
   const l=size*(glue?.097:.155)*(.9+.2*random());
   const w=l*(glue?.38:.43)*(1-.33*t*t)*(.87+.24*random());
   const h=l*(glue?.168:.081)*(1-.46*t*t)*(.82+.34*random())*(j===Math.floor(N/2)?1.22:1);
   parts.push({x,y,z,turn,l,w,h,key,source,id,center:j===Math.floor(N/2)});
  }
  if(parts.length!==N)continue;
  for(const p of parts){
   // Off-axis lobes form branching fingers running out into sand, with
   // thin, tapered margins. Offsets are fractions of the local section.
   const side=random()<.5?1:-1;
   p.lobes=[[0,0,0,1,1,1],
    [random()*.44-.22,side*.61,side*(.27+random()*.6),.69,.76,.71],
    [random()*.28-.14,-side*.78,(random()-.5)*.94,.73,.48,.49],
    [.32*side,side*(.7+random()*.4),side*(.1+random()*.64),.53,.28,.37]];
  }
  if(emit(parts))seen.add(id);
 }
}

// A flattened bell is the deposit. The seven soft strips can be peeled
// independently. Two pairs of horseshoe marks travel with the inner folds.
export function jellyDeposit({speciesId:source,x,z,yaw=0,size:r},land){
 if(source!=='moon-jelly'&&source!=='sea-nettle')return [];
 const id='wrack-gel',key=id+'/'+x+'/'+z,c=Math.cos(yaw),s=Math.sin(yaw);
 const parts=[];
 for(let j=-3;j<=3;j++){
  const t=j/3,edge=t*t,side=Math.sign(j)||1;
  const u=.075*r*edge,v=.79*r*t;
  const px=x+c*u-s*v,pz=z+s*u+c*v;
  const l=1.86*r*Math.sqrt(1-.72*edge),w=r*(.25-.048*edge),h=r*(.31-.195*edge);
  const lobes=[[0,0,0,1,1,1],
   [.025,side*.53,.055*t,.94,.78,.76],
   [-.445,.04,Math.PI/2-.81*t,.39,.35,.68,'rim'],
   [.448,-.03,Math.PI/2+.84*t,.38,.38,.61,'rim']];
  if(Math.abs(j)===3)lobes[1]=[.02,side*.81,.04*t,.89,.42,.73,'rim'];
  if(Math.abs(j)===1&&source==='moon-jelly'){
   for(const sign of [-1,1])lobes[sign<0?2:3]=[sign*.129,-side*.24,side*sign*.45,.184,.68,.32,'ring'];
  }
  parts.push({id,key,source,x:px,z:pz,y:land.height(px,pz),l,w,h,turn:yaw+.06*t,center:j===0,lobes});
 }
 return parts;
}

// Remains from earlier tides keep the transect usable before the first
// live stranding. Sample exposed strandline sand independently of vegetation.
export function previousStranding(land,sea,x0,z0,span,random,emit){
 if(random()>.46)return;
 for(let i=0;i<14;i++){
  const x=x0+.22+(span-.44)*random(),z=z0+.22+(span-.44)*random();
  const d=land.shoreDistance(x,z),height=land.height(x,z)-sea;
  if(d<0||d>16||height<.14||height>.72)continue;
  const moon=random()<.84;
  const bell={x,z,speciesId:moon?'moon-jelly':'sea-nettle',size:moon?.12+.048*random():.09+.04*random(),yaw:random()*Math.PI*2};
  if(emit(jellyDeposit(bell,land)))return;
 }
}

export const gripFactor=s=>s.film>0?.055:s.gel?(gels[s.gel].friction+.44*(s.concentration??0))/.4:1;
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
  // A torn internal seam cannot re-weld just because its ends touch.
  if(a.matKey&&a.matKey===b.matKey)return;
  if(a.gel==='slick-film'&&!b.wood)b.film=7*(1-(a.concentration??0));
  if(b.gel==='slick-film')a.film=7*(1-(b.concentration??0));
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
   if(gap.length()>.072||j.length()>dt*gels[a.gel].strength*(1-.9*(a.heatDamage??0))){
    a.cooldown=.24;continue;
   }
   this.links[n++]=link;
   if(j.lengthSq()<1e-14)continue;
   kick(a,j,wa);kick(b,j.negate(),wb);
  }
  this.links.length=n;
 }
}
