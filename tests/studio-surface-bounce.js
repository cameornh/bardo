import {indirectShadowBench} from '../src/asset-studio/studio-equipment.js';
import {bakeFast} from '../src/asset-studio/sculpt-fast.js';
import {bounceUniforms,updateBounce} from '../src/asset-studio/optic-bounce.js';
import * as T from 'three';
import {SurfaceBounce,heights} from '../src/asset-studio/surface-bounce.js';
import {createDefaultShadowUniforms} from '../src/asset-studio/coastal-shadows.js';

// Feed the production solver an exactly flat water patch with a variable bed.
// Compare flux against an independent Fresnel calculation, averaged over the
// interior to remove boundary loss and subpixel point placement.
const report=document.querySelector('pre');
const expected=c=>c*(.02+.98*(1-c)**5);
const canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2');
if(!gl)report.textContent='CPU reference only · vertical incidence '+expected(1);
else{
 const r=new T.WebGLRenderer({canvas,context:gl});
 r.setSize(192,128,false);
 const camera=new T.PerspectiveCamera(50,1.5,.04,80);
 camera.position.set(0,1,4);camera.lookAt(0,.6,0);camera.updateMatrixWorld();
 const shadow={...createDefaultShadowUniforms(),...bounceUniforms()};
 const sample=new T.DataTexture(new Uint8Array([128,0,120,0]),1,1);sample.needsUpdate=true;
 const sun=new T.Vector3(0,1,0);
 const coast={shoreHeights:{value:sample},causticOrigin:{value:new T.Vector2()},causticDaylight:{value:1}};
 const ocean={sunDirection:{value:sun},sunColor:{value:new T.Color(1,1,1)},
  seaLevel:{value:0},coastalWater:{value:new T.Vector4()},bandMix:{value:new T.Vector3()},
  rings:{value:Array.from({length:12},()=>new T.Vector4())},ringAttenuation:{value:new Float32Array(12)},ringCount:{value:0}};
 const view={renderer:r,camera,sea:{seaLevel:0},garden:{sunCaustics:{uniforms:coast}},
  reflectPool:true,shadowUniforms:shadow,oceanView:{uniforms:ocean}};
 const b=new SurfaceBounce(view);
 const scene=new T.Scene();
 function panel(geometry,color,x,y,z){
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  mesh.position.set(x,y,z);scene.add(mesh);return mesh;
 }
 const wall=panel(new T.PlaneGeometry(4,2),0x505050,0,1,0);
 const floor=panel(new T.PlaneGeometry(4,2),0xff1809,0,0,1);
 floor.rotation.x=-Math.PI/2;
 function draw(){
  b.begin(r);r.render(scene,camera);b.finish(view);
 }
 const checks=[];
 for(const [cosine,wet] of [[1,true],[.8,true],[1,false]]){
  sun.set(Math.sqrt(1-cosine*cosine),cosine,0);
  sample.image.data[2]=wet?120:136;sample.needsUpdate=true;
  draw();
  const data=new Uint8Array(32*32*4);
  r.readRenderTargetPixels(b.atlas,48,48,32,32,data);
  const actual=heights.map((_,i)=>data.reduce((a,v,j)=>j%4===i?a+v:a,0)/(1024*255*6));
  const target=wet?expected(cosine):0;
  checks.push({cosine,wet,target,actual,pass:actual.every(x=>Math.abs(x-target)<.003)});
 }
 view.reflectPool=false;coast.causticDaylight.value=0;
 function pixels(gain){
  shadow.bounceStrength.value=gain;draw();
  const p=new Uint8Array(192*128*4);gl.readPixels(0,0,192,128,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;
 }
 const off=pixels(0),on=pixels(1);
 let redSpill=0;
 for(let i=0;i<on.length;i+=4)if(off[i]===off[i+1]&&off[i]>0&&on[i]-off[i]>on[i+1]-off[i+1]+1)redSpill++;
 // Only the wall is drawn. The red sculpt and the independent blocker
 // never enter the depth buffer, so no screen-space sample can supply them.
 floor.visible=false;
 const library=indirectShadowBench(),a=library.assets.find(a=>a.id==='vermilion');
 const group=new T.Group(),donor=new T.Group(),blocker=new T.Group();
 group.add(donor,blocker);donor.position.set(0,0,1);blocker.position.set(2,.5,.5);
 Object.assign(view,{library,controls:{target:new T.Vector3()},indirectOptics:true,
  materialIndices:new Map(library.materials.map((m,i)=>[m.id,i])),raySolids:[],activeLamps:[],
  surfaces:new Map([['red',bakeFast(a.parts[0].stamps,a.spacing)]]),uniforms:ocean,
  bounceParts:[{object:donor,key:'red'},{object:blocker,stamp:{shape:'box',position:[0,0,0],size:[1,.04,1]}}]});
 sun.set(0,1,0);
 updateBounce(view);
 const baseline=pixels(0),lit=pixels(2);
 // Insert the blocker after evaluating direct lighting to isolate the
 // return path. Keep source flux exactly constant through all three draws.
 blocker.position.x=0;view.bounceVolume.update(view);
 const occluded=pixels(2);
 blocker.position.x=2;view.bounceVolume.update(view);
 const reopened=pixels(2);
 const spill=image=>{
  let sum=0;
  for(let y=66;y<84;y++)for(let x=78;x<114;x++){
   const i=(y*192+x)*4;sum+=image[i]-baseline[i];
  }
  return sum;
 };
 const indirect=[lit,occluded,reopened].map(spill);
 const shadowPass=indirect[0]>100&&indirect[1]<.1*indirect[0]&&indirect[2]===indirect[0];
 view.bounceVolume.dispose();
 const error=gl.getError();
 report.textContent=JSON.stringify({pass:checks.every(c=>c.pass)&&redSpill>10&&shadowPass&&!error,indirect,checks,redSpill,error},null,2);
 b.dispose();wall.geometry.dispose();floor.geometry.dispose();wall.material.dispose();floor.material.dispose();sample.dispose();r.dispose();
}
