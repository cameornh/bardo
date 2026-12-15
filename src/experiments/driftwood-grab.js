import {Plane,Quaternion,Raycaster,Sphere,Vector2,Vector3} from 'three';

export function bindDriftwoodGrab(view,rig,onGrip){
  const canvas=view.canvas,cast=new Raycaster(),plane=new Plane(),mouse=new Vector2(),near=new Vector3(),site=new Vector3();
  const tmp=new Vector3(),sphere=new Sphere(),stop=new AbortController();
  let grip=null,pointer;
  function aim(e){
    const r=canvas.getBoundingClientRect();
    mouse.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    cast.setFromCamera(mouse,view.camera);return cast.ray;
  }
  function pick(e){
    const ray=aim(e),{rod,body,limbs}=rig;
    let closest=Infinity,selected;
    function cord(i,point){
      const distance=point.distanceTo(ray.origin);
      if(distance>=closest)return;
      closest=distance;selected={kind:'cord',index:i,target:rod.p[i].clone()};
    }
    for(let i=0;i<rod.edges.length;i++){
      const a=rod.p[i],b=rod.p[i+1],edge=rod.edges[i];
      if(ray.distanceSqToSegment(a,b,near,site)<(edge.r+.006)**2)cord(site.distanceToSquared(a)<site.distanceToSquared(b)?i:i+1,near);
    }
    sphere.center.copy(rod.p.at(-1));sphere.radius=rod.endRadius;
    if(ray.intersectSphere(sphere,near))cord(rod.edges.length,near);
    const rapierRay=new rig.R.Ray(ray.origin,ray.direction);
    for(const {collider} of limbs){
      const hit=collider.castRay(rapierRay,80,true);
      if(hit<0||hit>=closest)continue;
      closest=hit;ray.at(hit,site);
      selected={kind:'wood',target:site.clone(),local:site.clone().sub(body.translation()).applyQuaternion(new Quaternion().copy(body.rotation()).invert())};
    }
    if(!selected)return null;
    const block=view.pick(e,{marks:false});
    if(block?.point&&block.point.distanceTo(ray.origin)+.025<closest)return null;
    return selected;
  }
  function release(){
    if(!grip)return;
    grip=null;rig.grip=null;rig.rod.grab=null;onGrip?.(null);
    if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  }
  const options={capture:true,signal:stop.signal};
  window.addEventListener('pointerdown',e=>{
    if(e.target!==canvas||e.button!==0||grip||e.shiftKey||view.activePhysics?.world==null)return;
    const selected=pick(e);if(!selected)return;
    e.preventDefault();e.stopImmediatePropagation();grip=rig.grip=selected;pointer=e.pointerId;
    plane.setFromNormalAndCoplanarPoint(view.camera.getWorldDirection(tmp),grip.target);
    canvas.setPointerCapture(pointer);onGrip?.(grip.kind);
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(grip&&e.pointerId===pointer){aim(e).intersectPlane(plane,grip.target);e.stopImmediatePropagation();}
  },options);
  for(const event of ['pointerup','lostpointercapture','pointercancel'])canvas.addEventListener(event,e=>{
    if(grip&&e.pointerId===pointer){e.stopImmediatePropagation();release();}
  },options);
  window.addEventListener('blur',release,{signal:stop.signal});
  return ()=>{release();stop.abort();};
}
