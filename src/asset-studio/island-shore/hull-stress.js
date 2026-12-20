// Re-integrate actual remaining sections after a cut. The old fracture
// lattice belongs to the old shape. Cache quadrature until geometry changes.
import {Vector3,Quaternion} from 'three';
import {clipSolid} from './hull-section.js';
import {section} from './section-mechanics.js';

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
 return {kg,center:center.multiply(scale).divideScalar(kg)};
}

function sections(r,palette){
 const {scale,field:{shapes}}=r;
 const low=V(Infinity,Infinity,Infinity),high=low.clone().negate();
 for(const s of shapes)for(const face of s.faces)for(const p of face.points){low.min(p);high.max(p);}
 const size=high.clone().sub(low).multiply(scale);
 const planes=[...(r.weakSections??[])];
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
  const face=section(part.patches.map(p=>p.points),normal);
  if(!face)continue;
  const [minus,plus]=part.halves.map(s=>massCenter(s,scale,palette));
  const share=plus.kg/(plus.kg+minus.kg);
  const strength=part.patches.reduce((sum,p)=>sum+p.size*palette.get(p.shape.materialId).tensileStrength,0)/face.area;
  const side=p=>Number(normal.dot(p)>normal.dot(face.origin));
  candidates.push({face,n,d,share,side,strength,center:plus.center});
 }
 return candidates;
}

export function sectionFailure(sim,r,dt){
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
 let worst=1,result;
 for(const c of r.stressSections??=sections(r,sim.materialWorld.palette)){
  const {face,center,side,share,strength}=c;
  // Balance loads on the positive half with its share of rigid
  // acceleration. Uniform free fall contributes no bending load.
  const m=r.mass*share,arm=center.clone().sub(b.localCom());
  const force=b.isFixed()?gravity.clone().multiplyScalar(m):net.clone().multiplyScalar(-share)
   .addScaledVector(alpha.clone().cross(arm),-m)
   .addScaledVector(spin.clone().cross(spin.clone().cross(arm)),-m);
  const moment=center.clone().sub(face.origin).cross(force);
  for(const {p,f,torque} of loads){
   if(side(p)===0)continue;
   force.add(f);moment.add(p.clone().sub(face.origin).cross(f));
   if(torque)moment.add(torque);
  }
  if(b.isFixed()&&side(r.cutAnchor)){
   const support=net.clone().addScaledVector(gravity,r.mass).negate();
   force.add(support);
   // A fixed mount takes the full residual moment. Compute bending
   // from the unmounted half instead of assuming a pin reaction.
   moment.copy(center).sub(arm).sub(face.origin).cross(gravity).multiplyScalar(-r.mass)
    .add(center.clone().sub(face.origin).cross(gravity).multiplyScalar(m));
   for(const {p,f,torque} of loads)if(!side(p)){
    moment.sub(p.clone().sub(face.origin).cross(f));
    if(torque)moment.sub(torque);
   }
  }
  const ratio=face.tension(force,moment)/(strength*Math.max(.01,r.materialStrength??1));
  if(ratio>worst){result=c;worst=ratio;}
 }
 if(!result)return;
 const {n,d,side}=result,part=clipSolid(r.field.shapes,n,d,r.scale);
 if(!part)return;
 if(side(r.cutAnchor)!==Number(!!(r.isPlant&&!b.isFixed()))){
  part.halves.reverse();
  return {geometry:part.halves,side:p=>1-side(p)};
 }
 return {geometry:part.halves,side};
}
