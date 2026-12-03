import {Matrix3,Matrix4,Vector3,Quaternion} from 'three';
import {poseCurve,spline,strokeFrame} from './curve-tree.js';

const v=p=>new Vector3().fromArray(p);
const xAxis=new Vector3(1,0,0);
export function grabRod(h,world){
 const local=world.clone().applyMatrix4(h.owner.matrix.clone().multiply(strokeFrame(h.mark)).invert());
 let best=Infinity;
 for(let i=1;i<h.points.length;i++){
  const d=v(h.points[i]).distanceToSquared(local);
  if(d<best){h.grip=i;best=d;}
 }
 h.cursorForce=new Vector3();h.until=Infinity;
 return h;
}

// Cantilever approximation. Integrate force and moment from tip to root,
// then rotate length-constrained rest segments from root to tip.
export function bendRod(h,dt,wind,gravity,time){
 const m=h.mark,p=m.points,n=p.length,mat=h.paint;
 const transform=h.owner.matrix.clone().multiply(strokeFrame(m));
 const scale=Math.cbrt(Math.abs(transform.determinant()));
 const inverse=new Matrix3().setFromMatrix4(transform).invert().multiplyScalar(scale);
 const turn=new Quaternion();
 if(h.parent){
  turn.setFromUnitVectors(xAxis,spline(h.parent.points).getTangent(h.at));
  inverse.premultiply(new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(turn.clone().invert())));
 }
 // Use the last completed step for child reactions. No iterative tree
 // solve, and a fork never receives its own reaction twice.
 const loads=[];
 for(const child of h.children||[]){
  if(!child.reaction||child.parent!==h)continue;
  const i=Math.max(1,Math.ceil(child.at*(n-1)));
  (loads[i]??=[]).push(child);
 }
 const pressure=wind.clone().multiplyScalar(.62*wind.length()*(.9+.1*Math.sin(time*2.8+transform.elements[12]))).applyMatrix3(inverse);
 const g=new Vector3(0,gravity,0).applyMatrix3(inverse);
 const force=new Vector3(),moment=new Vector3();
 if(time>=h.until)h.cursorForce=null;
 h.joints??=p.map(()=>({angle:new Vector3(),velocity:new Vector3(),damage:0}));
 let cut=0;
 for(let i=n-1;i>0;i--){
  const delta=v(p[i]).sub(v(p[i-1])).multiplyScalar(scale),length=delta.length();
  const r=Math.max(.0001,m.radius*scale*p[i-1][3]*(1-m.taper*(i-1)/(n-1)));
  const flat=m.section==='sheet'||m.section==='soft';
  const depth=flat?.13*(1-.96*m.flatten):m.section==='tube'?1-.96*m.flatten:1;
  const load=pressure.clone().multiplyScalar(2*r*length).addScaledVector(g,Math.PI*r*r*depth*length*mat.density);
  if(i===h.grip&&h.cursorForce)force.add(h.cursorForce.clone().applyMatrix3(inverse));
  moment.add(delta.clone().cross(force.addScaledVector(load,.5)));
  if(loads[i])for(const child of loads[i]){
   const reaction=child.reaction.clone().applyMatrix3(inverse);
   force.add(reaction);
   moment.addScaledVector(delta.clone().cross(reaction),child.at*(n-1)-(i-1));
   moment.add(child.torque.clone().applyMatrix3(inverse));
  }
  force.addScaledVector(load,.5);
  const joint=h.joints[i],bend=m.flex*(p[i][4]??1);
  const stress=4*moment.length()/(Math.PI*r**3*depth);
  // Studio strength presets are calibrated for bulky sculpt parts.
  // Use a fixed safety factor for fine brush strokes.
  const strength=Math.max(1,mat.tensileStrength+mat.cohesion)*16*(p[i][5]??1);
  joint.damage=Math.max(0,joint.damage+dt*Math.min(12,stress/strength-1)/Math.max(.04,mat.fractureDelay));
  if(joint.damage>=1)cut=Math.min(i,n-2);
  const target=moment.clone().multiplyScalar(bend*4*length/(Math.PI*r**4*depth*Math.max(1000,mat.youngModulus)))
   .clampLength(0,Math.min(.85,2.2*length/Math.max(.03,m.length)));
  const omega=18/(.7+bend);
  joint.velocity.addScaledVector(target.sub(joint.angle),dt*omega*omega).multiplyScalar(Math.exp(-1.55*omega*dt));
  joint.angle.addScaledVector(joint.velocity,dt);
 }
 if(h.parent){
  const toWorld=inverse.clone().invert();
  h.reaction=force.applyMatrix3(toWorld);h.torque=moment.applyMatrix3(toWorld);
 }
 const points=[p[0]],rotation=new Quaternion(),tip=new Vector3();
 for(let i=1;i<n;i++){
  const a=h.joints[i].angle;
  if(a.lengthSq()>1e-14)rotation.premultiply(new Quaternion().setFromAxisAngle(a.clone().normalize(),a.length()));
  tip.add(v(p[i]).sub(v(p[i-1])).applyQuaternion(rotation));
  points.push([...tip.toArray(),...p[i].slice(3)]);
 }
 poseCurve(h,points);
 h.version=(h.version||0)+1;
 return cut;
}

export function fractureRod(h,cut,rows){
 const m=h.mark,n=m.points.length-1,split=cut/n;
 const width=(p,i)=>[...p.slice(0,3),p[3]*(1-m.taper*i/n),...p.slice(4)];
 const piece={...h,mark:{...m,taper:0,twist:m.twist*(1-split),points:m.points.map(width).slice(cut)},
  points:h.points.map(width).slice(cut),fallen:h.owner.matrix.clone(),fallSpeed:0,parent:null,cursorForce:null};
 h.points=h.points.slice(0,cut+1);
 h.mark={...m,points:m.points.slice(0,cut+1),taper:m.taper*split,twist:m.twist*split};
 h.grip=0;
 for(const child of rows)if(child.parent===h){
  if(child.at>=split){child.parent=piece;child.at=(child.at-split)/(1-split);}
  else child.at/=split;
 }
 rows.push(piece);
}
export function fallRod(h,dt,gravity,terrain){
 h.fallSpeed+=gravity*dt;
 const matrix=h.fallen.clone().multiply(strokeFrame(h.mark));
 let clearance=Infinity;
 for(const p of h.points){
  const q=v(p).applyMatrix4(matrix);
  clearance=Math.min(clearance,q.y-(terrain?.height(q.x,q.z)??0)-h.mark.radius*p[3]*matrix.getMaxScaleOnAxis());
 }
 const dy=Math.max(-clearance,h.fallSpeed*dt);
 if(dy===-clearance)h.fallSpeed=0;
 h.fallen.elements[13]+=dy;
}
