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
 for(const h of st.handles??[])if(h.grip.carrier)hands.push(h.grip.carrier.position);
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
    const f=torque.clone().cross(arm).divideScalar(arm.lengthSq());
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
  const {e,a,p,site}=c;
  if(e.spent)continue;
  const length=axis.dot(a);
  if(Math.abs(length)<1e-7)continue;
  const t=axis.dot(point.clone().sub(p))/length;
  if(t< -1||t>=1)continue;
  const project=d=>d.addScaledVector(a,-axis.dot(d)/length);
  const origin=p.clone().addScaledVector(a,t);
  parts.push(ellipse(origin,project(v(e,'b')),project(v(e,'n')),material,length/a.length(),
   ()=>soundFraction(material,site??{fuel:e.left,charFuel:e.coal},e.left??1)));
 }
 return composite(parts,axis);
}

export function weakestSection(sim,st){
 const {tile,g}=st,index=g.itemIndices[0],material=sim.materialWorld.palette.get(tile.items[index].materialId);
 const key=st.key.split(':')[0],sites=sim.materialWorld.lightning?.sites;
 const cells=g.indices.map(i=>{
  const e=tile.ellipsoids[i];
  return {p:v(e,'c'),a:v(e,'a'),e,mass:e.dryKg*(e.left??1),site:sites?.get(ringKey(key,index,e.band))};
 });
 if(!cells.length)return;
 const loads=loadsOnStock(sim,st,cells);
 if(!loads.length)return;
 const stem=cells.reduce((a,b)=>a.e.dryKg>b.e.dryKg?a:b),dir=stem.a.clone().normalize();
 let weakest;
 for(const {p} of cells){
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

export function checkTimber(sim){
 const pending=sim.shore?.hotTimber;
 if(!pending?.size)return;
 const {props,strandBed}=sim.shore;
 for(const st of pending){
  if(st.g.manual!==st)continue;
  if(st.g.spent){strandBed?.remove(st.key);continue;}
  const fail=weakestSection(sim,st);
  if(fail&&sliceFibres(props,st,fail.point,fail.dir,false))continue;
  if(strandBed?.records.has(st.key))strandBed.index(st.key,st.tile,st.g);
 }
 pending.clear();
}
