import {BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,Scene,Color,DoubleSide,WebGLRenderTarget} from 'three';

// Compare GPU coverage against the same deformed triangles rasterized once as
// opaque faces. Both captures use the same projection, viewport and sample count.
export function compareSheetOutline(renderer,camera,splats,study){
  const {width,height}=renderer.domElement,target=new WebGLRenderTarget(width,height);
  const old=renderer.getRenderTarget(),clear=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha();
  const geometry=new BufferGeometry(),material=new MeshBasicMaterial({side:DoubleSide}),reference=new Scene();
  geometry.setAttribute('position',new Float32BufferAttribute(study.body.positions,3));
  geometry.setIndex(study.descriptor.triangles);reference.add(new Mesh(geometry,material));
  function capture(scene){
    renderer.clear();renderer.render(scene,camera);
    const data=new Uint8Array(width*height*4);renderer.readRenderTargetPixels(target,0,0,width,height,data);
    return data;
  }
  try{
    renderer.setRenderTarget(target);renderer.setClearColor(0,0);
    const ref=capture(reference),actual=capture(splats.scene);
    let outside=0,missing=0,area=0;
    for(let i=3;i<ref.length;i+=4){
      if(ref[i]){area++;if(!actual[i])missing++;}
      else if(actual[i])outside++;
    }
    return {width,height,area,outside,missing};
  }finally{
    renderer.setRenderTarget(old);renderer.setClearColor(clear,alpha);target.dispose();geometry.dispose();material.dispose();
  }
}
