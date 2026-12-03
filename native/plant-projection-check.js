import {PerspectiveCamera,Vector3,Matrix3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {projectSH} from '../src/sh.js';
import {plantPass} from '../src/asset-studio/plant-projection-wgpu.js';
import assert from 'node:assert/strict';
// Run with deno run --config native/deno.json --allow-read native/plant-projection-check.js
// Static source poses from the real overview batches. Simulation, wind skinning,
// solid and water masks are outside these isolated rendering timings.
const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
const land=new Wetland(lib.world.wetlandSeed,lib.world.climate,lib.materials.find(m=>m.id==='sand'));
const assets=reedFamily(lib);
const mockView={oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}},activePhysics:null};
const reeds=new WetlandReeds(mockView,'uniform vec3 sunDirection,sunColor; vec3 env(vec3 n,float d){return vec3(1.);}');
const placed=lib.world.instances.filter(i=>assets.some(a=>instancedReed(a)&&a.id===i.assetId));
reeds.configure(assets,lib.materials,placed);
const vp=land.transectViewpoints().overview;
const cam=new PerspectiveCamera(48,1.5,.04,10000);
cam.position.set(...vp.position);cam.lookAt(...vp.target);cam.updateMatrixWorld();
reeds.update(land,cam,lib.world.wind,0,mockView);

const marks=[],up=new Vector3(0,1,0);
for(const mesh of reeds.group.children){
 if(!mesh.visible||mesh.userData.lod>=2)continue;
 const g=mesh.geometry,a=g.attributes;
 for(let i=0;i<g.instanceCount;i++){
  const root=new Vector3().fromBufferAttribute(a.site,i);
  const yaw=a.site.getW(i),size=a.growthPose.getX(i);
  for(let k=0;k<Math.min(g.index.count,g.drawRange.count);k+=6){
   const j=g.index.array[k];
   const pose=attr=>new Vector3().fromBufferAttribute(attr,j).multiplyScalar(size).applyAxisAngle(up,yaw);
   const center=pose(a.position).add(root),axis=pose(a.along),width=pose(a.sideways);
   const tint=new Vector3().fromBufferAttribute(a.tint,j).multiplyScalar(a.foliageOptics.getY(j));
   marks.push(...center,1,...axis,mesh.userData.lod*.14,...width,a.foliageOptics.getZ(j),...tint,a.foliageOptics.getX(j));
  }
 }
}
const lighting={sun:[-.6,1,.5],light:[1.1,1.02,.88],
 sh:Float32Array.from(projectSH(n=>[.44+.24*n[1],.49+.26*n[1],.53+.3*n[1]]))};
const adapter=await navigator.gpu.requestAdapter();
assert(adapter,'No native graphics adapter');
const device=await adapter.requestDevice(),width=672,height=448;
device.pushErrorScope('validation');
const data=new Float32Array(marks),count=data.length/16;
const pass=plantPass(device,width,height,count);
device.queue.writeBuffer(pass.marks,0,data);
const err=await device.popErrorScope();
if(err)throw Error(err.message);
const matrix=cam.matrixWorldInverse.elements,projection=cam.projectionMatrix.elements;
async function frame(n,read=false){
 const encoder=device.createCommandEncoder();
 pass.encode(encoder,matrix,projection,n,lighting);
 const buffers=[];
 function copy(source,size){
  const b=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  if(source.width)encoder.copyTextureToBuffer({texture:source},{buffer:b,bytesPerRow:width*8},[width,height]);
  else encoder.copyBufferToBuffer(source,0,b,0,size);
  buffers.push(b);
 }
 if(read){
  copy(pass.args,16);copy(pass.ids,n*4);copy(pass.output,n*80);
  for(const t of [pass.range,pass.resolved,...pass.layers])copy(t,width*height*8);
 }
 device.queue.submit([encoder.finish()]);
 await device.queue.onSubmittedWorkDone();
 return Promise.all(buffers.map(async b=>{
  await b.mapAsync(GPUMapMode.READ);
  const out=b.getMappedRange().slice(0);b.unmap();b.destroy();return out;
 }));
}
device.pushErrorScope('validation');
await frame(1024);
const error=await device.popErrorScope();
if(error)throw Error(error.message);
await frame(count);
const timings=[];
for(let i=0;i<10;i++){
 const t=performance.now();await frame(count);timings.push(performance.now()-t);
}
const [args,indices,records,range,resolved,...layers]=await frame(count,true);
const visible=new Uint32Array(args)[1],ids=new Uint32Array(indices),gpu=new Float32Array(records);
assert(visible>0&&visible<=count);
const slots=new Map();
for(let i=0;i<visible;i++)slots.set(ids[i],i);
assert.equal(slots.size,visible);
const read=(i,k)=>new Vector3().fromArray(data,i*16+k);
const rotate=p=>p.applyMatrix3(rotation);

const rotation=new Matrix3().setFromMatrix4(cam.matrixWorldInverse);
let maxError=0,missed=0;
for(let i=0;i<count;i++){
 const v=read(i,0).applyMatrix4(cam.matrixWorldInverse),z=-v.z;
 const a=read(i,4),b=read(i,8),n=a.clone().cross(b);
 if(n.lengthSq()<1e-24||z<.035){assert(!slots.has(i));continue;}
 const axes=[a,b,n.normalize().multiplyScalar(b.length()*data[i*16+11])].map(rotate);
 const row=(k,f)=>new Vector3(...axes.map(p=>f*(p[k]+v[k]*p.z/z)/z));
 const x=row('x',width*.5*projection[0]),y=row('y',height*.5*projection[5]);
 const xx=x.lengthSq(),yy=y.lengthSq(),xy=x.dot(y);
 const l=Math.sqrt(xx+.24),m=xy/l,h=Math.sqrt(Math.max(.005,yy+.24-m*m));
 const slot=slots.get(i);
 if(slot===undefined){
  if(Math.abs(v.x*projection[0])<z&&Math.abs(v.y*projection[5])<z)missed++;
  continue;
 }
 const ref=[l,m,h,Math.max(.07,Math.sqrt(Math.max(0,xx*yy-xy*xy)/Math.max(.0001,(xx+.24)*(yy+.24)-xy*xy)))];
 ref.forEach((r,j)=>{maxError=Math.max(maxError,Math.abs(r-gpu[slot*20+12+j])/Math.max(1,Math.abs(r)));});
}
const rgba=new Uint16Array(resolved);
const hits=new Uint16Array(range),bands=layers.map(x=>new Uint16Array(x));
let covered=0,empty=0;
for(let i=0;i<hits.length;i+=4){
 const active=hits[i]!==0x3c00;
 const hasColor=bands.some(b=>b[i+3]>0);
 if(active&&!hasColor)empty++;
 assert(active||!hasColor);
 if(!active)assert.equal(rgba[i+3],0);
 if(active){
  covered++;
  for(let k=0;k<4;k++)assert(rgba[i+k]<0x7c00,'Negative or nonfinite resolved color');
  assert(rgba[i+3]<=0x3c00);
 }
}
// Reuse the same resources for an empty view. No stale indirect draws or colors.
device.queue.writeBuffer(pass.marks,0,new Float32Array(16));
const cleared=await frame(1,true);
assert.equal(new Uint32Array(cleared[0])[1],0);
assert(!new Uint16Array(cleared[4]).some(Boolean));
console.log({adapter:adapter.info.description,count,visible,covered,empty,missed,maxError,timings});
pass.dispose();device.destroy();
assert(empty===0&&covered>100&&missed===0&&maxError<.002);

if(Deno.args.includes('--image'))await Deno.writeFile('/tmp/bardo-plant.rgba16f',new Uint8Array(resolved));
