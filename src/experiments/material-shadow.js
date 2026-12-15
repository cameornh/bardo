import {Scene,Mesh,InstancedMesh,MeshBasicMaterial,DoubleSide,CylinderGeometry,SphereGeometry,BufferGeometry,BufferAttribute,Vector3,Object3D} from 'three';

// Use the current centerlines, weight and folded faces in the directional and
// local-light depth maps. The light does not see eye-facing Gaussian quads.
export function materialShadow(study){
  const scene=new Scene(),mat=new MeshBasicMaterial({colorWrite:false,side:DoubleSide});
  const transform=new Object3D(),up=new Vector3(0,1,0),d=new Vector3(),a=new Vector3(),b=new Vector3();
  const capacity=[...study.world.rods].reduce((sum,r)=>sum+r.edges.length,0)+(study.rig?.limbs.length??0)+(study.branch?1:0);
  const tubes=capacity?new InstancedMesh(new CylinderGeometry(1,1,1,8),mat,capacity):null;
  const tip=['cord','spring'].includes(study.kind)?new Mesh(new SphereGeometry(1,12,8),mat):null;
  if(tubes){tubes.frustumCulled=false;scene.add(tubes);}
  if(tip)scene.add(tip);
  let sheet;
  if(study.body){
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(study.body.positions.length),3));g.setIndex(study.descriptor.triangles);
    sheet=new Mesh(g,mat);sheet.frustumCulled=false;scene.add(sheet);
  }
  function update(){
    let index=0;
    function segment(p,q,r){
      d.subVectors(q,p);transform.scale.set(r,d.length(),r);transform.position.copy(p).lerp(q,.5);
      transform.quaternion.setFromUnitVectors(up,d.normalize());transform.updateMatrix();tubes.setMatrixAt(index++,transform.matrix);
    }
    if(study.rig){
      const {body,limbs}=study.rig,pose=body.rotation(),pos=body.translation();
      for(const limb of limbs)segment(a.copy(limb.a).applyQuaternion(pose).add(pos),b.copy(limb.b).applyQuaternion(pose).add(pos),limb.radius);
    }
    for(const r of study.world.rods){
      for(let i=0;i<r.edges.length;i++)segment(r.p[i],r.p[i+1],r.edges[i].r);
      if(r===study.branch){a.copy(r.p[0]);a.y-=1.15;segment(a,r.p[0],.055);}
    }
    if(tubes)tubes.instanceMatrix.needsUpdate=true;
    if(tip){tip.position.copy(study.rod.p.at(-1));tip.scale.setScalar(study.rod.endRadius);}
    if(sheet){const p=sheet.geometry.attributes.position;p.array.set(study.body.positions);p.needsUpdate=true;}
  }
  return {scene,update,dispose(){for(const o of scene.children){o.geometry.dispose();if(o.isInstancedMesh)o.dispose();}mat.dispose();}};
}
