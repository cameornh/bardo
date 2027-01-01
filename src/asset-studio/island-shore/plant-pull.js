import {Quaternion,Vector3} from 'three';
import {paySection} from './work-balance.js';
import {clipSolid} from './hull-section.js';
import {assess,composite,ellipse,hullSection,soundFraction} from './residual-section.js';

// Mean of the base and tip radii used by crownGeometry before visual LOD.
export const stemRadius=(shape,m)=>shape.radius*(m.density>=620?.615:.505);

// Reduce a circular cantilever to its rotational spring at the parent.
// End moment M turns it by ML/EI. Approximate inertia about its base
// with a uniform rod and damp each free span at 17.5% of critical.
export function stemFlexure(joint,radius,length,material){
 const inertia=material.density*Math.PI*radius**2*length**3/3;
 const stiffness=material.youngModulus*Math.PI*radius**4/(4*length);
 return {...joint,stiffness,damping:.35*Math.sqrt(stiffness*inertia)};
}

const axis=new Vector3(0,1,0),inverse=new Quaternion(),force=new Vector3(),moment=new Vector3(),arm=new Vector3();
function rootSection(sim,l){
 const {child:r,anchorChild:p}=l;
 const shapes=r.field.shapes;
 if(r.sawn){
  const part=clipSolid(shapes,axis,p.y/r.scale.y,r.scale);
  return part&&hullSection(r,sim.materialWorld.palette,part.patches,axis);
 }
 const site=r.field.mapping?.[0]?.[0];
 const material=site?.material??r.stemMaterial;
 const radius=r.stemRadius;
 if(!(radius>0)||!material)return;
 const face=ellipse(p,new Vector3(radius*r.scale.x,0,0),new Vector3(0,0,radius*r.scale.z),
  material,1,()=>soundFraction(material,site)*l.support);
 return composite([face],axis);
}

// Joint force and moment come from the momentum balance of the whole
// distal subtree. The elastic torque was already applied to the child in
// prepareLoads. Remove it here to include the actual bending reaction.
// Parent and child already have opposite torques in the subtree sum.
export function rootFailure(sim,l,f,t,rotation=l.child.body.rotation()){
 const r=l.child;
 if(l.sectionField!==r.field){
  l.sectionField=r.field;
  l.rootFace=rootSection(sim,l);
 }
 const face=l.rootFace;
 if(!face)return;
 inverse.copy(rotation).invert();
 force.copy(f).applyQuaternion(inverse);
 moment.copy(t);
 if(l.flexTorque)moment.sub(l.flexTorque);
 moment.applyQuaternion(inverse).add(arm.subVectors(l.anchorChild,face.origin).cross(force));
 const result=assess(face,force,moment);
 sim.onSectionLoad?.(r,face,force,moment,result);
 return result.ratio>1&&paySection(sim.shore?.edgeBodies?.get(r.body.handle)?.credits,result.price);
}

// A severed wind reference has a flat floor. The hurricane can rotate
// a long capsule through that plane in one solver step. Project the lower
// cap back out before publishing the pose to every matching island tree.
export function seatDetachedStems(bodies){
 for(const r of bodies.values()){
  if(!r.jointBroken||!r.isPlant)continue;
  const b=r.body,p=b.translation(),q=b.rotation(),size=r.part.stamps[0].size;
  const up=1-2*(q.x*q.x+q.z*q.z);
  const bottom=p.y+Math.min(0,2*size[1]*up*r.scale.y)-size[0]*r.scale.x;
  if(bottom>=-.002)continue;
  p.y-=bottom;b.setTranslation(p,true);
  const v=b.linvel();
  if(v.y<0){v.y=0;b.setLinvel(v,true);}
 }
}
