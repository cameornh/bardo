// Re-integrate actual remaining sections after a cut. The old fracture
// lattice belongs to the old shape. Cache quadrature until geometry changes.
import {Vector3,Quaternion} from 'three';
import {openFront,fronts} from './crack-topology.js';
import {clipSolid} from './hull-section.js';
import {hullSection,assess,wrench} from './residual-section.js';
import {paySection} from './work-balance.js';

const V=(...a)=>new Vector3(...a);
function massCenter(shapes,scale,palette){
 const center=V();
 let kg=0;
 for(const s of shapes){
  // A bounding-box centre can lie outside an oblique sliver. The mean
  // of its vertices is inside every convex piece.
  const p=V(),density=palette.get(s.materialId).density;
  let count=0;
  for(const f of s.faces)for(const q of f.points){p.add(q);count++;}
  p.divideScalar(count);
  for(const {points} of s.faces)for(let i=2;i<points.length;i++){
   const a=points[0],b=points[i-1],c=points[i];
   const vol=Math.abs(a.clone().sub(p).dot(b.clone().sub(p).cross(c.clone().sub(p))))/6;
   for(const q of [a,b,c,p])center.addScaledVector(q,vol*density/4);
   kg+=vol*density;
  }
 }
 return {kg:kg*scale.x*scale.y*scale.z,center:center.multiply(scale).divideScalar(kg)};
}

function sections(r,palette){
 const {scale,field:{shapes}}=r;
 const low=V(Infinity,Infinity,Infinity),high=low.clone().negate();
 for(const s of shapes)for(const face of s.faces)for(const p of face.points){low.min(p);high.max(p);}
 const size=high.clone().sub(low).multiply(scale);
 const planes=[...(r.weakSections??[])];
 // A blind fracture still has two lips in the same connected body.
 // Revisit the remaining bridges there, even off the quadrature grid.
 const rims=new Map();
 for(const s of shapes)for(const f of s.faces)for(const id of f.seams??[]){
  const prior=rims.get(id);
  if(prior&&prior.normal.dot(f.normal)<0){
   const n=f.normal,d=n.dot(f.points[0]);
   if(!planes.some(p=>Math.abs(n.dot(p.n))>1-1e-8&&Math.abs(p.n.dot(f.points[0])-p.d)<1e-7))planes.push({n,d});
  }else rims.set(id,f);
 }
 for(let j=0;j<3;j++){
  const length=size.getComponent(j);
  if(length<.008)continue;
  const count=length>=Math.max(size.x,size.y,size.z)?3:1;
  for(let i=1;i<=count;i++)planes.push({n:V().setComponent(j,1),d:low.getComponent(j)+length/scale.getComponent(j)*i/(count+1)});
 }
 const candidates=[];
 for(const {n,d} of planes){
  const part=clipSolid(shapes,n,d,scale);
  if(!part)continue;
  const normal=n.clone().divide(scale).normalize();
  const face=hullSection(r,palette,part.patches,normal);
  // A degenerate moment tensor cannot support a stress estimate.
  // Never shift a surviving piece's index onto a different polygon.
  if(!face||face.pieces.length!==part.patches.length)continue;
  const [minus,plus]=part.halves.map(s=>massCenter(s,scale,palette));
  const share=plus.kg/(plus.kg+minus.kg);
  const side=p=>Number(normal.dot(p)>normal.dot(face.origin));
  const bands=fronts(part).map(group=>group.map(p=>part.patches.indexOf(p)));
  candidates.push({face,n,d,share,side,minus,plus,bands});
 }
 return candidates;
}

export function sectionFailure(sim,r,dt,credits){
 const b=r.body,inv=new Quaternion().copy(b.rotation()).invert();
 const loads=r.forceSamples.map(s=>({
  f:s.force.clone().applyQuaternion(inv),
  p:s.point.clone().sub(b.translation()).applyQuaternion(inv),
  torque:s.torque?.clone().applyQuaternion(inv)
 }));
 const net=V(),spin=V().copy(b.angvel()).applyQuaternion(inv);
 if(!loads.length&&!b.isFixed()&&spin.lengthSq()<1e-10)return;
 const alpha=V().copy(b.angvel()).sub(r.priorSpin).applyQuaternion(inv).divideScalar(dt);
 for(const {f} of loads)net.add(f);
 const gravity=V().copy(sim.world.gravity).applyQuaternion(inv);
 let worst=1,result,price,indices;
 for(const c of r.stressSections??=sections(r,sim.materialWorld.palette)){
  const {face,side,share,minus,plus}=c;
  // Evaluate the unmounted half directly. A fixed Rapier body may report
  // zero mass, so integrate its actual density and scaled volume.
  const reverse=b.isFixed()&&!!side(r.cutAnchor);
  const {kg,center}=reverse?minus:plus;
  const m=r.mass*share;
  const {force,moment}=wrench(face,loads,reverse);
  const weight=gravity.clone().multiplyScalar(reverse?-kg:kg);
  if(!b.isFixed()){
   const arm=center.clone().sub(b.localCom());
   // Uniform acceleration, including free fall, cannot bend a section.
   weight.copy(net).multiplyScalar(-share)
    .addScaledVector(alpha.clone().cross(arm),-m)
    .addScaledVector(spin.clone().cross(spin.clone().cross(arm)),-m);
  }
  force.add(weight);moment.add(center.clone().sub(face.origin).cross(weight));
  const check=assess(face,force,moment);
  sim.onSectionLoad?.(r,face,force,moment,check);
  if(check.ratio>worst){
   // All surviving ligaments support the load together. Only the front
   // containing the peak tensile stress fails in this step.
   const peak=face.pieces.reduce((k,p,i)=>p.ratio>face.pieces[k].ratio?i:k,0);
   indices=c.bands.find(group=>group.includes(peak));
   result=c;worst=check.ratio;
   price=indices.reduce((sum,i)=>sum+face.pieces[i].cost,0);
  }
 }
 if(!result)return;
 const {n,d}=result,part=clipSolid(r.field.shapes,n,d,r.scale);
 if(!part)return;
 // A transient impact and the knife edge can be two observations of
 // the same event. Debit the shared loss before replacing either body.
 if(!paySection(credits,price))return;
 return openFront(r,part,indices.map(i=>part.patches[i]));
}