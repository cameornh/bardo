import * as T from 'three';
import {SoftRenderer} from '../soft-renderer.js';
export function materialDisplay(camera){
  const uniforms={uResolution:{value:new T.Vector2()},uEye:{value:camera.position},uLight:{value:new T.Vector3(-.4,.9,.5).normalize()},uSHDegree:{value:3},
 uView:{value:0},uReflections:{value:true},uInverseProjection:{value:camera.projectionMatrixInverse},uCameraMatrix:{value:camera.matrixWorld}};
  const splats=new SoftRenderer(uniforms);
  splats.uniforms.uBall.value.set(0,-100,0);splats.uniforms.uBallRadius.value=0;
  return splats;
}
const x=new T.Vector3(1,0,0),y=new T.Vector3(0,1,0);
const xyz=(p,i)=>new T.Vector3().fromArray(p,i*3);
export function updateMaterialDisplay(splats,camera,study){
  camera.updateMatrixWorld();
  const nodes=[];
  function ellipsoid(center,t,n,length,width,height,color,kind=0){
    const side=new T.Vector3().crossVectors(t,n).normalize(),cov=[];
    for(let i=0;i<3;i++)for(let j=i;j<3;j++)cov.push(t.getComponent(i)*t.getComponent(j)*length**2+side.getComponent(i)*side.getComponent(j)*width**2+n.getComponent(i)*n.getComponent(j)*height**2);
    nodes.push({p:center,cov,t,n,color,kind,depth:center.clone().applyMatrix4(camera.matrixWorldInverse).z});
  }
  function tube(a,b,normal,rad,color,stripe){
    const axis=b.clone().sub(a).normalize(),side=axis.clone().cross(normal).normalize(),length=a.distanceTo(b);
    const stacks=Math.max(1,Math.ceil(length/(rad*1.8))),rings=8;
    for(let k=0;k<stacks;k++)for(let j=0;j<rings;j++){
      const angle=2*Math.PI*j/rings,n=normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
      const c=a.clone().lerp(b,(k+.5)/stacks).addScaledVector(n,rad*.9);
      ellipsoid(c,axis,n,.52*length/stacks,rad*.39,rad*.09,j===0&&stripe?stripe:color);
    }
  }
  for(const r of study.world.rods){
    if(r===study.branch){
      const root=r.p[0],base=root.clone();base.y-=1.15;
      tube(base,root,x,.055,[.2,.095,.045],null);
    }
    for(let i=0;i<r.edges.length;i++){
      const e=r.edges[i],a=r.p[i],b=r.p[i+1],axis=b.clone().sub(a).normalize();
      const normal=x.clone().applyQuaternion(e.frame);
      normal.addScaledVector(axis,-normal.dot(axis)).normalize();
      const color=r===study.branch?[.24,.10,.035]:study.kind==='vine'?[.12,.38,.09]:study.kind==='spring'?[.32,.40,.45]:[.59,.34,.12];
      tube(a,b,normal,e.r,color,r===study.branch?null:[.85,.74,.36]);
    }
  }
  if(study.kind==='cord'||study.kind==='spring'){
    const center=study.rod.p.at(-1),count=96,radius=study.rod.endRadius;
    for(let i=0;i<count;i++){
      const yv=1-2*(i+.5)/count,ring=Math.sqrt(1-yv*yv),angle=i*2.399963;
      const n=new T.Vector3(ring*Math.cos(angle),yv,ring*Math.sin(angle)),t=new T.Vector3(-Math.sin(angle),0,Math.cos(angle));
      ellipsoid(center.clone().addScaledVector(n,radius),t,n,radius*.21,radius*.21,radius*.04,[.49,.16,.066]);
    }
  }
  if(study.body){
    const b=study.body,tris=study.descriptor.triangles;
    for(let i=0;i<tris.length;i+=3){
      const a=xyz(b.positions,tris[i]),p=xyz(b.positions,tris[i+1]),c=xyz(b.positions,tris[i+2]),t=p.clone().sub(a).normalize(),n=t.clone().cross(c.clone().sub(a)).normalize();
      const color=study.kind==='slime'?[.18,.72,.54]:study.kind==='foil'?[.58,.65,.7]:[.92,.82,.62];
      for(const [u,v] of [[.17,.17],[.65,.17],[.17,.65],[.34,.34]]){
        const center=a.clone().multiplyScalar(1-u-v).addScaledVector(p,u).addScaledVector(c,v);
        ellipsoid(center,t,n,a.distanceTo(p)*.24,Math.max(.002,n.clone().cross(t).dot(c.clone().sub(a))*.25),.008,color);
      }
    }
  }
  nodes.sort((a,b)=>a.depth-b.depth);
  nodes.forEach(({p,cov,t,n,kind,color},i)=>{
    const o=i*4,arr=splats.arrays;
    arr[0].set([...p.toArray(),4],o);arr[1].set([cov[0],cov[1],cov[2],study.kind==='foil'?.18:.52],o);
    arr[2].set([cov[3],cov[4],cov[5],0],o);arr[3].set([...n.toArray(),kind],o);arr[4].set([...t.toArray(),0],o);arr[5].set([...color,0],o);
  });
  splats.geometry.instanceCount=splats.count=nodes.length;
  for(const a of Object.values(splats.geometry.attributes))if(a.isInstancedBufferAttribute){a.clearUpdateRanges();a.addUpdateRange(0,nodes.length*4);a.needsUpdate=true;}

}
