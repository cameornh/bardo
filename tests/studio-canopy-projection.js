import * as T from 'three';
import {crownGeometry,WetlandReeds} from '../src/asset-studio/wetland-reeds.js';

// Run in the local preview with import('/tests/studio-canopy-projection.js').then(m=>m.checkCanopyProjection()).
// Look level across a single stand. Its vertical variance is independent of
// the width of its root bed, even when leaning across the line of sight.
export function checkCanopyProjection(){
 const w=320,h=80,scale=4,depth=3600;
 const renderer=new T.WebGLRenderer({canvas:new OffscreenCanvas(w,h)});
 const target=new T.WebGLRenderTarget(w,h);
 const camera=new T.PerspectiveCamera(2*Math.atan(.5*h/(scale*depth))*180/Math.PI,w/h,.1,10000);
 camera.position.z=depth;
 const reeds=new WetlandReeds({islandShore:{},beachDetail:{},oceanView:{uniforms:{}},
  uniforms:{viewport:{value:new T.Vector2(w,h)}}},'');
 const geometry=crownGeometry(null,null,3);
 const material=new T.ShaderMaterial({
  vertexShader:reeds.transparency.vertex,defines:{REED_LOD:3,REED_RANGE_ONLY:1},
  uniforms:reeds.uniforms,side:T.DoubleSide,
  // Encode the inner two standard deviations before lighting or compositing.
  fragmentShader:'varying vec2 gaussian;void main(){gl_FragColor=vec4(max(0.,1.-.25*dot(gaussian,gaussian)));}'
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.frustumCulled=false;
 reeds.group.add(mesh);
 for(const key of ['site','siteSlope','growthPose','rootDelta'])
  geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(4),4));
 geometry.attributes.rootDelta.setX(0,-9);
 geometry.instanceCount=1;
 const pixels=new Uint8Array(w*h*4);
 let cases=0,maxError=0;
 try{
  renderer.setRenderTarget(target);
  for(const radius of [1,12,37])for(const yaw of [0,.73,Math.PI/2])for(const wind of [0,.4]){
   const height=1.1,ratio=.84;
   const {site,siteSlope,growthPose}=geometry.attributes;
   site.setXYZW(0,0,0,0,yaw);
   siteSlope.setXYZW(0,0,0,ratio,.88);
   growthPose.setXYZW(0,radius,height,1,-height);
   site.needsUpdate=siteSlope.needsUpdate=growthPose.needsUpdate=true;
   reeds.uniforms.horizonWind.value.set(1,0,wind,1);
   renderer.render(reeds.group,camera);
   renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
   // CPU reference for the projected shear, including the pixel filter.
   const v=(scale*height)**2,yy=v+.24,xy=v*wind;
   const xx=(radius*scale)**2*(Math.cos(yaw)**2+(ratio*Math.sin(yaw))**2)+wind*xy+.24;
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i+.5-w/2-.4*wind*height*scale,y=j+.5-h/2;
    const r2=(yy*x*x-2*xy*x*y+xx*y*y)/(xx*yy-xy*xy);
    const expected=Math.round(255*Math.max(0,1-.25*r2));
    maxError=Math.max(maxError,Math.abs(pixels[4*(j*w+i)]-expected));
   }
   if(maxError>1)throw Error(`Canopy mismatch of ${maxError}/255 at radius ${radius}, yaw ${yaw}, wind ${wind}`);
   cases++;
  }
  return {cases,maxError};
 }finally{
  material.dispose();reeds.dispose();target.dispose();renderer.dispose();
 }
}
