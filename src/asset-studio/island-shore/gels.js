import {Vector3} from 'three';
import {slipFactor,shearCapacity,unit} from '../surface-film.js';
import {coat,weatherFilm,filmOn,bridgeStress,boundaryGrip} from './contact-film.js';
import {center,materialPoint} from './contact-point.js';

// Shoreline analogues, not measured specimens. Tuned for hand-scale play.
// Bulk cohesion governs tearing within a deposit. Wet tack is shear
// stress (Pa) of a saturated interface. Mobile fractions are kg/kg dry.
export const gels={
 'shell-glue':{label:'Amber shell glue',tint:[.56,.285,.11],density:1.12,viscosity:5.5,rebound:.065,friction:.91,wetShear:175000,
  waterContent:.74,boilingPoint:375.1,binder:.88,extractant:.075,heatDamage:.012,
  cohesion:{elastic:86,damping:.91,peel:1.08,rupture:4.9,creep:1.55}},
 // Retain the original material key for saved items and transect links.
 'wrack-gel':{label:'Blue spring gel',tint:[.115,.265,.37],density:1.07,viscosity:.65,rebound:.89,friction:.46,
  waterContent:.95,boilingPoint:373.75,binder:.08,extractant:.30,heatDamage:.087,
  cohesion:{elastic:174,damping:.28,peel:.49,rupture:2.6,creep:.025}},
 'slick-film':{label:'Green slick gel',tint:[.163,.31,.106],density:1.035,viscosity:1.7,rebound:.04,friction:.036,
  waterContent:.90,boilingPoint:374.2,binder:.035,extractant:.21,lubricant:.64,heatDamage:.004,
  cohesion:{elastic:57,damping:.68,peel:.36,rupture:1.04,creep:.75}}
};

// A separate random stream keeps existing shells, wood and stone ids stable.
// Sample collection sites once in world coordinates. Preserve the
// original spatial thinning and stream order so existing seed locations
// and subsequent prop ids do not move. These are potential footprints
// even on a sterile coast. They confer no stock or renewal rate.
// Section order defines the connected path. Make the complete
// path before publishing anything so a truncated tile can't leave a bead.
export function gelDeposits(groups,items,ellipsoids,land,sea,random,emit){
 const seen=new Set();
 for(const g of groups){
  if(!(g.cupped||g.roughBed)||!g.indices.length||g.baseH<sea-.16||g.baseH>sea+1.42)continue;
  const glue=g.cupped,id=glue?'shell-glue':'slick-film';
  const coverage=g.outcrop?.88:.17;
  if(seen.has(id)||random()>coverage)continue;
  const source=items[g.itemIndices[0]]?.materialId??g.grain?.stone;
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
export function jellyDeposit({speciesId:source,x,z,yaw=0,size:r,serial,loss=0,share=1},land){
 if(source!=='moon-jelly'&&source!=='sea-nettle')return [];
 const id='wrack-gel',key=id+'/'+x+'/'+z+(serial==null?'':'/'+serial),c=Math.cos(yaw),s=Math.sin(yaw);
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
  parts.push({id,key,source,serial,share,loss,x:px,z:pz,y:land.height(px,pz),l,w,h,turn:yaw+.06*t,center:j===0,lobes});
 }
 return parts;
}

// Opening inventory from earlier tides, dated to world hour zero.
// Even on first discovery much later, all intervening losses apply.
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

export const gripFactor=s=>slipFactor(filmOn(s))*(s.gel?(gels[s.gel].friction+.44*(s.concentration??0))/.4:1);
// A low-shear mat spreads under load while a load-bearing mat supports it.
export function boundaryFilm(s){
 return s.matKey&&boundaryGrip(s,gels[s.gel])<.5;
}
export function impactGel(s,speed){
 if(!s.gel)return;
 s.squeeze=Math.min(.38,Math.max(s.squeeze||0,speed*.095));
}
export function updateGel(s,dt){
 if(s.gel){
  const mu=gels[s.gel].viscosity;
  s.squeeze=(s.squeeze||0)*Math.exp(-dt*15/(.6+mu));
  if(s.cooldown)s.cooldown=0; // legacy readout of the last tick's torn area
 }
}

const axes=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)];
function present(owner,local,shore){
 if(owner.dormant)return false;
 if(owner.g)return shore?.props.dynamicGroups.get(owner.key)===owner;
 if(owner.body)return owner.body.isValid()&&shore?.rigidSurfaces?.some(b=>b.native===owner);
 return local.get(owner.id)===owner;
}

// Group facets on the same pair before solving for its velocity. A finer
// tessellation must not apply damping, adhesion or hand limits repeatedly.
const footprint=a=>Math.PI*a.radius*a.radius;
export class GelLinks{
 constructor(){
  this.links=[];this.coated=new Set();this.patches=new Map();
  this.out={intake:0,vapour:0,water:0,solids:0,binder:0,lubricant:0,extractant:0,energy:0};
 }
 index(patch){
  let row=this.patches.get(patch.a);
  if(!row)this.patches.set(patch.a,row=new Map());
  row.set(patch.b,patch);
 }
 touch(a,b,point,element,area,normal,facet){
  if(a.matKey&&a.matKey===b.matKey)return;
  if(!a.gel||(gels[b.gel]?.wetShear??0)>(gels[a.gel]?.wetShear??0))[a,b]=[b,a];
  const m=gels[a.gel];
  if(!m)return;
  const surface=footprint(a);
  area=Math.min(area??surface,surface);
  if(!(area>0))return;
  // Distinct facets can contribute their own area. A repeated solver
  // substep on one facet can enlarge its patch but cannot duplicate it.
  let patch=this.patches.get(a)?.get(b);
  if(!patch){
   patch={a,b,requested:0,areas:new Map()};
   this.index(patch);
  }
  const key=facet??element?.edge??b;
  const before=patch.areas.get(key)??0;
  if(area>before){
   patch.areas.set(key,area);
   patch.requested=Math.min(surface,patch.requested+area-before);
  }
  if(coat(a,m,b,patch.requested))this.coated.add(b);
  if(patch.left||!bridgeStress(a,m,b))return;
  const p=point??center(a);
  const n=normal?.clone()??center(b).sub(center(a)).normalize();
  if(!n.lengthSq())n.y=1;
  if(a.rotation)n.applyQuaternion(a.rotation.clone().invert());
  const rest=a.rotation&&b.rotation?a.rotation.clone().invert().multiply(b.rotation):null;
  Object.assign(patch,{rest,left:materialPoint(a,p),right:materialPoint(b,p,element),normal:n,area});
  this.links.push(patch);
 }
 advance(dt,local,timber,sea){
  // Keep only surviving bonds between contact sweeps.
  this.patches.clear();
  const sim=timber?.shore?.sim,humidity=sim?.materialWorld?.air?.humidity??.45;
  const flux=.0026*(1-unit(humidity))*(1+.14*Math.sqrt(sim?.wind?.speed??0));
  for(const owner of this.coated){
   if(!present(owner,local,timber?.shore)){this.coated.delete(owner);continue;}
   let wet=unit(owner.wet??Number(!!owner.submerged));
   if(sea&&(owner.held||owner.body||owner.g)){
    const p=center(owner);
    const h=owner.thickness??2*(owner.g?.r??owner.radius??Math.sqrt(filmOn(owner).area/Math.PI));
    wet=unit(.5+(sea.height(p.x,p.z)-p.y)/Math.max(.001,h));
   }
   if(!weatherFilm(owner,dt,this.out,wet,flux))this.coated.delete(owner);
  }
  if(!this.links.length)return;
  let n=0;
  const totals=new Map();
  for(const link of this.links){
   const {a,b,left,right}=link;
   if(!present(a,local,timber?.shore)||!present(b,local,timber?.shore)||!left.valid()||!right.valid())continue;
   totals.set(a,(totals.get(a)??0)+link.requested);
   this.links[n++]=link;
  }
  this.links.length=n;
  for(const link of this.links){
   const {a,b,left,right}=link;
   const p=left.read(),q=right.read();
   link.gap=p.clone().sub(q);link.p=p.lerp(q,.5);
   link.area=link.requested*Math.min(1,footprint(a)/totals.get(a));
   link.shearPa=bridgeStress(a,gels[a.gel],b);
   link.capacity=shearCapacity(link.area,link.shearPa);
   link.axis=link.normal.clone();
   if(a.rotation)link.axis.applyQuaternion(a.rotation);
   link.impulse=new Vector3();link.couple=new Vector3();
  }
  // A chain of finite patches couples translation and rotation. Solve
  // for the *total* impulse, updating only its increment on each sweep.
  for(let pass=0;pass<5&&this.links.length;pass++){
   n=0;let changed=false;
   for(const link of this.links){
    const prescribed=link.a.held||link.b.held||!link.rest;
    if(pass&&prescribed){this.links[n++]=link;continue;}
    if(solveBridge(link,dt))this.links[n++]=link;
    else link.a.cooldown=link.area/footprint(link.a); // diagnostic of torn area only
    if(link.changed)changed=true;
   }
   this.links.length=n;
   if(!changed)break;
  }
  for(const link of this.links)this.index(link);
 }
}

function solveBridge(link,dt){
 const {a,b,p,left,right,gap,area,capacity,impulse,couple}=link;
 const k=3.7e6*area,h=dt*(.012+dt)*k;
 const trial=impulse.clone();
 const rows=axes.map((axis,i)=>{
  const l=left.at(p,axis),r=right.at(p,axis);
  const W=(a.held?0:l.inverse)+(b.held?0:r.inverse);
  const change=(h*(r.speed-l.speed)-dt*k*gap.dot(axis)-impulse.getComponent(i))/(1+h*W);
  trial.setComponent(i,trial.getComponent(i)+change);
  return {l,r};
 });

 // Integrate traction over a disc with second moment A²/(4π).
 const turns=link.rest&&!a.held&&!b.held;
 const torque=couple.clone(),moment=area/(4*Math.PI);
 let invA,invB;
 if(turns){
  invA=2.5*a.invMass/a.radius**2;invB=2.5*b.invMass/b.radius**2;
  const rotation=b.rotation.clone().multiply(link.rest.clone().invert()).multiply(a.rotation.clone().invert());
  const sign=2*Math.sign(rotation.w);
  for(const name of ['x','y','z']){
   const key='w'+name;
   torque[name]+=(moment*(h*(b[key]-a[key])+dt*k*sign*rotation[name])-couple[name])/(1+h*moment*(invA+invB));
  }
 }
 // Compare the normal and tangential loads and bending stress together.
 const normal=trial.dot(link.axis),shear2=Math.max(0,trial.lengthSq()-normal**2);
 const broken=!capacity||shear2+(normal/.85)**2+torque.lengthSq()/moment>(dt*capacity)**2||gap.length()*k>capacity;
 if(broken){trial.setScalar(0);torque.setScalar(0);}
 const load=trial.length();
 if(load&&(a.held||b.held)){
  let scale=1;
  for(const {l,r} of rows){
   if(a.held&&l.inverse)scale=Math.min(scale,1.25/(load*l.inverse));
   if(b.held&&r.inverse)scale=Math.min(scale,1.25/(load*r.inverse));
  }
  trial.multiplyScalar(scale);
 }
 for(let i=0;i<3;i++){
  const j=trial.getComponent(i)-impulse.getComponent(i);
  if(j){rows[i].l.push(j);rows[i].r.push(-j);}
 }
 if(turns)for(const name of ['x','y','z']){
  const t=torque[name]-couple[name];
  a['w'+name]+=t*invA;b['w'+name]-=t*invB;
 }
 link.changed=impulse.distanceToSquared(trial)+couple.distanceToSquared(torque)/moment>1e-18;
 impulse.copy(trial);couple.copy(torque);
 if(b.g&&load)b.sleeping=false;
 return !broken;
}
