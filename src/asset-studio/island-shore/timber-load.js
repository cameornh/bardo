import {Vector3} from 'three';
import {sliceFibres} from './strand-pull.js';
import {ringKey} from './timber-sections.js';
import {assess,composite,ellipse,soundFraction,wrench} from './residual-section.js';

const V=(...p)=>new Vector3(...p);
const v=(e,k)=>V(e[k+'x'],e[k+'y'],e[k+'z']);

// Resolve what is left after rigid translation and rotation. Loose stock
// uses the same scalar inverse inertia as the stock contact solver.
// In free fall there is no contact impulse and all weight cancels.
function loadsOnStock(sim,st,cells){
 const loads=st.reactions?.slice()??[],center=V();
 let mass=0;
 for(const c of cells){center.addScaledVector(c.p,c.mass);mass+=c.mass;}
 if(!mass)return [];
 center.divideScalar(mass);
 const hands=[];
 for(const h of st.handles??[]){
  if(!h.grip.carrier)continue;
  if(st.locked||st.span){
   if(h.reaction)loads.push(h.reaction);
   if(h.bearing)loads.push(h.bearing);
  }
  hands.push(h.bearing?.p??h.grip.carrier.position);
 }
 const net=V(),torque=V();
 for(const l of loads){
  net.add(l.f);torque.add(l.p.clone().sub(center).cross(l.f));
  if(l.torque)torque.add(l.torque);
 }
 if(hands.length){
  // A prescribed pose supplies the unbalanced force and couple. Two
  // separated bearings take the bending part as opposite point forces.
  const gravity=V().copy(sim.world.gravity);
  for(const c of cells)loads.push({p:c.p,f:gravity.clone().multiplyScalar(c.mass)});
  net.addScaledVector(gravity,mass).negate();
  torque.negate().sub(hands[0].clone().sub(center).cross(net));
  if(hands.length>1){
   const arm=hands[1].clone().sub(hands[0]);
   if(arm.lengthSq()>1e-10){
    const f=torque.clone().cross(arm).addScaledVector(arm,.5*arm.dot(net)).divideScalar(arm.lengthSq());
    loads.push({p:hands[1],f});
    torque.sub(arm.cross(f));net.sub(f);
   }
  }
  loads.push({p:hands[0],f:net,torque});
 }else{
  const spin=st.bodyState?.omega??V();
  if(!loads.length&&!spin.lengthSq())return [];
  const alpha=torque.multiplyScalar((st.bodyState?.inertia??0)/mass);
  for(const c of cells){
   const arm=c.p.clone().sub(center);
   const f=net.clone().divideScalar(mass).add(alpha.clone().cross(arm))
    .add(spin.clone().cross(spin.clone().cross(arm))).multiplyScalar(-c.mass);
   loads.push({p:c.p,f});
  }
 }
 return loads;
}

// Intersect each surviving axial strip with the section plane. Projection
// along the grain gives the affine ellipse of an oblique intersection.
function crossSection(cells,axis,point,material){
 const parts=[];
 for(const c of cells){
  const {e,a,p,site,g}=c;
  if(e.spent)continue;
  const length=axis.dot(a);
  if(Math.abs(length)<1e-7)continue;
  const t=axis.dot(point.clone().sub(p))/length;
  if(t< -1||t>=1)continue;
  const project=d=>d.addScaledVector(a,-axis.dot(d)/length);
  const origin=p.clone().addScaledVector(a,t);
  parts.push(ellipse(origin,project(v(e,'b')),project(v(e,'n')),material,length/a.length(),
   ()=>soundFraction(material,site??{fuel:e.left??g.fuel,charFuel:e.coal??g.charFuel},e.left??g.fuel??1)));
 }
 return composite(parts,axis);
}

// Unrated, weathered stock in worlds without a material library uses a
// low effective section strength. Rated material always supplies its own
// stress limit, whether the pull is opposed, clamped or carried by fill.
const unrated={tensileStrength:6e4};
export function weakestSection(sim,st,boundary){
 const {tile,g}=st,index=g.itemIndices[0];
 const material=sim.materialWorld?.palette?.get(tile.items[index].materialId)??unrated;
 const key=st.key.split(':')[0],sites=sim.materialWorld?.lightning?.sites;
 const cells=g.indices.map(i=>{
  const e=tile.ellipsoids[i];
  const a=v(e,'a'),mass=e.dryKg??a.length()*v(e,'b').length()*v(e,'n').length();
  const site=sites?.get(e.band==null?'litter/'+key+'/'+index:ringKey(key,index,e.band));
  return {p:v(e,'c'),a,e,g,mass:mass*(e.left??1),site};
 });
 if(!cells.length)return;
 if(!cells[0].e.dryKg){
  const volume=cells.reduce((s,c)=>s+c.mass,0);
  for(const c of cells)c.mass*=g.mass/(volume||1);
 }
 const loads=boundary?.loads??loadsOnStock(sim,st,cells);
 if(!loads.length)return;
 const stem=cells.reduce((a,b)=>a.mass>b.mass?a:b),dir=stem.a.clone().normalize();
 let weakest;
 // The two end loads can be on the same long strip. Probe the clear
 // span and the face of the support even before thermal subdivision.
 let samples=cells;
 if(boundary){
  const contacts=loads.map(l=>l.p).sort((a,b)=>a.dot(dir)-b.dot(dir));
  const min=contacts[0].dot(dir),max=contacts.at(-1).dot(dir);
  samples=[];
  if(boundary.rim)samples.push({p:boundary.rim});
  for(let i=1;i<contacts.length;i++)if(contacts[i].dot(dir)>contacts[i-1].dot(dir)+1e-8)
   samples.push({p:contacts[i].clone().lerp(contacts[i-1],.5)});
  for(const c of cells)if(c.p.dot(dir)>min&&c.p.dot(dir)<max)samples.push(c);
 }
 for(const {p} of samples){
  const face=crossSection(cells,dir,p,material);
  if(!face)continue;
  const {force,moment}=wrench(face,loads);
  const result=assess(face,force,moment);
  sim.onSectionLoad?.(st,face,force,moment,result);
  if(result.ratio>1&&(!weakest||result.ratio>weakest.ratio))
   weakest={point:face.origin,dir,ratio:result.ratio,moment:moment.length()};
 }
 return weakest;
}

export function splitUnderLoad(sim,props,st){
 const fail=weakestSection(sim,st);
 return !!fail&&sliceFibres(props,st,fail.point,fail.dir,false);
}

export function checkTimber(sim){
 const pending=sim.shore?.hotTimber;
 if(!pending?.size)return;
 const {props,strandBed}=sim.shore;
 for(const st of pending){
  if(st.g.manual!==st)continue;
  if(st.g.spent){strandBed?.remove(st.key);continue;}
  if(splitUnderLoad(sim,props,st))continue;
  if(strandBed?.records.has(st.key))strandBed.index(st.key,st.tile,st.g);
 }
 pending.clear();
}
