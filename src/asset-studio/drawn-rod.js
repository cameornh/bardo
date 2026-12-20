import {Matrix4,Quaternion,Vector3} from 'three';
import {spline,strokeFrame} from './curve-tree.js';
import {RodWorld} from '../xpbd-rod.js';

const forward=new Vector3(1,0,0);
function baseFrame(h){
  const frame=h.owner.matrix.clone().multiply(strokeFrame(h.mark));
  if(!h.parent)return frame;
  const path=spline(h.parent.points);
  const rotation=new Quaternion().setFromUnitVectors(forward,path.getTangent(h.at));
  return frame.multiply(new Matrix4().makeRotationFromQuaternion(rotation).setPosition(path.getPoint(h.at)));
}
function attach(h,world){
  const m=h.mark,frame=baseFrame(h),scale=Math.cbrt(Math.abs(frame.determinant()));
  const radius=Math.max(.001,m.radius*scale),flex=m.flex*m.flex;
  const mount=m.rodMount??'clamp',end=m.points.length-1;
  const pins=mount==='free'?[]:mount==='both'?[0,end]:[0];
  const rod=world.add({points:m.points.map(p=>new Vector3().fromArray(p).applyMatrix4(frame).toArray()),
    pins,selfContact:true,endRadius:Math.max(radius,Math.cbrt((m.rodEndMass??0)*3/(4*Math.PI*1800))),clampFrames:mount==='clamp'?[0]:[],endMass:m.rodEndMass??0,friction:m.rodFriction??.45,radius,radii:m.points.slice(0,-1).map((p,i)=>radius*p[3]*Math.max(.02,1-m.taper*i/(m.points.length-1))),
    flexibility:m.points.map(p=>p[4]??1),lineDensity:Math.max(.01,h.paint.density*Math.PI*radius**2),
    stretch:1/Math.max(1000,h.paint.youngModulus*Math.PI*radius**2),
    bend:flex/Math.max(.002,h.paint.youngModulus*Math.PI*radius**4/4),
    twist:flex/Math.max(.002,h.paint.youngModulus*Math.PI*radius**4/5)});
  rod.mountBody=h.owner.body?.handle;
  const mountRotation=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(frame));
  const localRoot=mountRotation.clone().invert().multiply(rod.edges[0].frame);
  // Track the same side of each cross-section as the original swept stroke.
  let axis=forward.clone(),side=new Vector3(0,0,1);
  const localSides=rod.edges.map((e,i)=>{
    const tangent=new Vector3().fromArray(m.points[i+1]).sub(new Vector3().fromArray(m.points[i])).normalize();
    side.applyQuaternion(new Quaternion().setFromUnitVectors(axis,tangent));axis=tangent;
    return side.clone().transformDirection(frame).applyQuaternion(e.frame.clone().invert());
  });
  const profile=m.points.map(p=>p.slice(3));
  rod.material=h.paint;
  rod.onSplit=(i,t)=>{
    const value=profile[i].map((x,k)=>x*(1-t)+(profile[i+1][k]??x)*t);
    profile.splice(i+1,0,value,value.slice());
    localSides.splice(i+1,0,localSides[i].clone(),localSides[i].clone());
    if(h.grip>i)h.grip+=2;
  };
  return {rod,localRoot,localSides,profile};
}
export function stepDrawnRods(manager,dt,wind,gravity,time,terrain){
  const active=[];
  for(const h of manager.drawnCandidates??[]){
    if(!manager.parts.get(h.body.key)?.includes(h)){manager.drawnCandidates.delete(h);continue;}
    if(h.points&&!h.hidden&&!h.fallen&&!h.detached)active.push(h);
  }
  if(!active.length&&!manager.rodWorld)return;
  const world=manager.rodWorld??=new RodWorld();
  for(const h of manager.drawnRods??[])if(!active.includes(h)){world.rods.delete(h.xpbd.rod);delete h.xpbd;}
  manager.drawnRods=active;
  world.gravity=gravity;world.floor=terrain?(x,z)=>terrain.height(x,z):()=>0;
  const angle=(wind?.heading??0)*Math.PI/180,speed=wind?.speed??0;
  const air=new Vector3(Math.cos(angle),0,Math.sin(angle)).multiplyScalar(speed);
  for(const h of active){
    h.xpbd??=attach(h,world);
    const {rod,localRoot}=h.xpbd,frame=baseFrame(h),position=new Vector3().setFromMatrixPosition(frame);
    const rootQ=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(frame)).multiply(localRoot);
    if(h.cursorForce&&time>=h.until)h.cursorForce=null;
    rod.prepare=(r,step)=>{
      if(!r.w[0])r.p[0].copy(position);
      if(!r.edges[0].iw)r.edges[0].frame.copy(rootQ);
      if(h.mark.rodMount==='both')r.p.at(-1).fromArray(h.mark.points.at(-1)).applyMatrix4(frame);
      for(let i=1;i<r.p.length;i++){
        const e=r.edges[i-1],drag=Math.min(.6,step*1.2*e.r*e.len*r.w[i]*air.distanceTo(r.vel[i]));
        r.vel[i].x+=(air.x-r.vel[i].x)*drag;r.vel[i].z+=(air.z-r.vel[i].z)*drag;
      }
      if(h.cursorForce&&h.grip>0)r.vel[h.grip].addScaledVector(h.cursorForce,step*r.w[h.grip]);
    };
  }
  world.advance(dt);
  for(const h of active){
    const {rod,localSides}=h.xpbd,inverse=h.owner.matrix.clone().multiply(strokeFrame(h.mark)).invert();
    h.points=rod.p.map((p,i)=>[...p.clone().applyMatrix4(inverse).toArray(),...h.xpbd.profile[i]]);
    h.directors=rod.edges.map((e,i)=>localSides[i].clone().applyQuaternion(e.frame).transformDirection(inverse));
    h.version=(h.version??0)+1;
  }
}
