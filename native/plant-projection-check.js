import {PerspectiveCamera,Vector3,Matrix3,Matrix4} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {climateAtmosphere} from '../src/asset-studio/coastal-climate.js';
import {plantRenderer} from '../src/asset-studio/plant-renderer-wgpu.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import assert from 'node:assert/strict';
// Run with deno run --config native/deno.json --allow-read native/plant-projection-check.js
// Check the static covariance reference first, then animated island physics.
// --image writes three vertically stacked 672x448 linear premultiplied
// RGBA16F views (air, submerged, reflected) to /tmp/bardo-plant.rgba16f.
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
const atm=climateAtmosphere(land.climate,lib.materials.find(m=>m.id==='sand'));
const lighting={sun:atm.keyLight.direction,light:atm.keyLight.color,
 sh:Float32Array.from(atm.environment.flatMap(v=>v.toArray()))};
const sim=await StudioPhysics.create(lib,'world',null);
mockView.activePhysics=sim;mockView.sand=sim.sand;
sim.step();
reeds.update(land,cam,lib.world.wind,sim.time,mockView,1/120);
let options;
const adapter=await navigator.gpu.requestAdapter();
assert(adapter,'No native graphics adapter');
const device=await adapter.requestDevice(),width=672,height=448;
device.pushErrorScope('validation');
const data=new Float32Array(marks),count=data.length/16;
const renderer=plantRenderer(device,width,height,Math.ceil(count*1.2),land);
const {pass,environment:env}=renderer;
console.log(renderer.backend);
device.queue.writeBuffer(pass.marks,0,data);
const err=await device.popErrorScope();
if(err)throw Error(err.message);
const matrix=cam.matrixWorldInverse.elements,projection=cam.projectionMatrix.elements;
async function frame(n,read=false){
 const encoder=device.createCommandEncoder();
 if(options)n=renderer.encode(encoder,options);
 else pass.encode(encoder,matrix,projection,n,lighting);
 const buffers=[];
 function copy(source,size){
  const b=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  if(source.width)encoder.copyTextureToBuffer({texture:source},{buffer:b,bytesPerRow:width*8},[width,height]);
  else encoder.copyBufferToBuffer(source,0,b,0,size);
  buffers.push(b);
 }
 if(read==='layer'){
  copy(pass.resolved,width*height*8);copy(pass.marks,n*64);
 }else if(read){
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
assert(empty===0&&covered>100&&missed===0&&maxError<.002);

const cost=[0,0,0];
function advance(dt){
 const a=performance.now();
 sim.advance(dt);const b=performance.now();
 reeds.update(land,cam,lib.world.wind,sim.time,mockView,dt);
 const c=performance.now();
 renderer.prepare(reeds,cam,sim,atm);
 cost[0]+=b-a;cost[1]+=c-b;cost[2]+=performance.now()-c;
}
options={};
advance(.05);
device.pushErrorScope('validation');
const [all,initial]=await frame(count,'layer');
const validation=await device.popErrorScope();
if(validation)throw Error(validation.message);
assert(env.data.every(Number.isFinite));
// Independently pose sampled centers using the CPU joint matrices. Transform
// points before blending so a detached segment cannot inherit its old parent.
function checkPose(buffer){
 const values=new Float32Array(buffer),poses=reeds.poses.image.data;
 const map=(row,p)=>{
  const m=new Matrix4().fromArray(poses,16*row);
  m.elements[15]=1;
  return p.clone().applyMatrix4(m);
 };
 let index=0,joints=0,hinges=0,worst=0;
 for(const mesh of reeds.group.children){
  if(!mesh.visible||mesh.userData.lod>=2)continue;
  const g=mesh.geometry,a=g.attributes;
  for(let i=0;i<g.instanceCount;i++){
   const site=new Vector3().fromBufferAttribute(a.site,i),base=a.growthPose.getY(i);
   for(let k=0;k<Math.min(g.index.count,g.drawRange.count);k+=6,index++){
    if(index%31!==0)continue;
    const j=g.index.array[k];
    let p=new Vector3().fromBufferAttribute(a.position,j);
    if(base>=0){
     joints++;
     const row=base+a.skin.getW(j),leaf=a.leafRoot.getW(j);
     if(leaf>=0){
      const root=new Vector3().fromBufferAttribute(a.leafRoot,j);
      const angle=reeds.angles.image.data[row*reeds.angles.image.width+leaf];
      if(angle!==0)hinges++;
      p.sub(root).applyAxisAngle(new Vector3().fromBufferAttribute(a.leafAxis,j),angle).add(root);
     }
     const q=map(row,p);
     if(a.skin.getY(j)>0&&poses[(base+a.skin.getZ(j))*16+15]>.5)
      q.lerp(map(base+a.skin.getX(j),p),a.skin.getY(j));
     p=q;
    }
    if(a.growthPose.getZ(i)<.5){
     if(a.foliageOptics.getY(j)<.98){
      const seed=Math.sin(site.x*127.1+site.z*311.7)*43758.5453,h=seed-Math.floor(seed);
      p.multiply(new Vector3(.88+.24*h,.9+.2*((17.31*h)%1),.88+.24*h));
     }
     p.multiplyScalar(a.growthPose.getX(i)).applyAxisAngle(up,a.site.getW(i));
     const h=Math.max(0,p.y),u=reeds.uniforms;
     const lean=h*h*.13+h*.05*u.reedWindAmp.value*Math.sin(u.reedWindTime.value*2.1+site.x*.45+site.z*.37);
     p.y+=(p.x*a.siteSlope.getX(i)+p.z*a.siteSlope.getY(i))*a.siteSlope.getW(i)+a.rootDelta.getX(i);
     p.x+=lean*a.siteTrait.getY(i);p.z+=lean*a.siteTrait.getZ(i);p.add(site);
    }
    worst=Math.max(worst,p.distanceTo(new Vector3().fromArray(values,16*index)));
   }
  }
 }
 console.log({joints,hinges,worst});
 assert.equal(index*16,values.length);
 assert(worst<.0001&&joints>0&&hinges>0);
}
checkPose(initial);
options.shadows=false;
const [unlit]=await frame(count,'layer');
options.shadows=true;
options.side=-1;
const [below]=await frame(count,'layer');
options.side=1;
const [above]=await frame(count,'layer');
const [both,air,water,clear]=[all,above,below,unlit].map(buf=>new Uint16Array(buf));
let shadowedPixels=0,abovePixels=0,belowPixels=0;
for(let i=0;i<both.length;i+=4){
 const a=air[i+3]>0,b=water[i+3]>0;
 assert.equal(a||b,both[i+3]>0,'Water split lost coverage');
 assert.equal(both[i+3]>0,clear[i+3]>0);
 if(a)abovePixels++;
 if(b)belowPixels++;
 if(both[i+1]+8<clear[i+1])shadowedPixels++;
}
console.log({abovePixels,belowPixels,shadowedPixels});
const mirror=cam.clone();
mirror.position.y=2*env.seaLevel-cam.position.y;
mirror.lookAt(vp.target[0],2*env.seaLevel-vp.target[1],vp.target[2]);
mirror.updateMatrixWorld();
options={camera:mirror,mirror:true};
const [reflection]=await frame(count,'layer');
const mirrored=new Uint16Array(reflection);
assert(mirrored.every(v=>v<0x7c00)&&mirrored.some(Boolean));
options={side:1};
const start=performance.now(),t0=sim.time;
cost.fill(0);
let last=start,steps=0;
for(let i=0;i<30;i++){
 await frame(count);
 const remaining=1000/60-(performance.now()-last);
 if(remaining>0)await new Promise(done=>setTimeout(done,Math.ceil(remaining)));
 const now=performance.now();
 advance((now-last)/1000);
 last=now;
 steps++;
}
// Consecutive completion times include the preceding frame's simulation.
const duration=(last-start)/1000;
const [final,end]=await frame(count,'layer');
checkPose(end);
const before=new Float32Array(initial),after=new Float32Array(end);
assert(before.every(Number.isFinite)&&after.every(Number.isFinite));
let moved=0;
for(let i=0;i<before.length;i+=16)if(Math.abs(before[i]-after[i])>.001)moved++;
console.log({cost,moved,steps,duration,fps:steps/duration,physics:(sim.time-t0)/duration,prepMs:cost.reduce((a,b)=>a+b)/steps});
renderer.dispose();sim.dispose();device.destroy();
if(Deno.args.includes('--image')){
 const bytes=new Uint8Array(final.byteLength*3);
 [final,below,reflection].forEach((buf,i)=>bytes.set(new Uint8Array(buf),i*buf.byteLength));
 await Deno.writeFile('/tmp/bardo-plant.rgba16f',bytes);
}
assert(abovePixels>100&&belowPixels>0&&shadowedPixels>0&&moved>0);
