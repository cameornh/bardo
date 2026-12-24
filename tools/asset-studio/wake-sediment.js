import {nx,nz} from './shore-wake.js';
import {CELL} from '../../src/asset-studio/island-shore/pools.js';

// Dilute mineral tracer on a frozen hydraulic snapshot. kg per cell.
// Both half-depth layers inherit the measured horizontal discharge.
// Vertical exchange combines diffusion and downward slip relative to water.
const n=nx*nz,dt=1/30;
export function sediment(water,diameter,steps=360){
 const initial=new Float32Array(4*n),rates=new Float32Array(n*8);
 const offsets=[-1,1,-nx,nx];
 const settling=1.65*9.81*diameter**2/(18e-6+Math.sqrt(.75*1.65*9.81*diameter**3));
 const critical=.045*1650*9.81*diameter;
 for(let k=0;k<n;k++){
  const x=k%nx,z=Math.floor(k/nx),d=water[k*4];
  if(!d)continue;
  const inside=[x>0,x+1<nx,z>0,z+1<nz],shear=water[k*4+3];
  for(let j=0;j<4;j++){
   const m=k+offsets[j];
   if(!inside[j]||!water[m*4])continue;
   const q=(j%2?water[k*4+1+(j>>1)]:-water[m*4+1+(j>>1)]);
   rates[8*k+j]=Math.max(0,Math.min(.24,q*dt/(CELL*d)));
  }
  const dz=d/2;
  // Eddy diffusivity scales with shear velocity and layer thickness.
  const mix=.08*Math.sqrt(shear/1000)*dt/dz;
  rates.set([1-Math.exp(-dt*Math.max(0,shear/critical-1)*.05),
   Math.min(.45,mix),Math.min(.5,settling*dt/dz),Number(!x||x===nx-1)],8*k+4);
  if(x>=9&&x<=11)initial[k*4]=.001;
 }
 return {rates,initial,steps};
}

export function cpuTransport({initial,rates:r,steps}){
 let a=initial.slice(),b=new Float32Array(a.length);
 for(let t=0;t<steps;t++){
  for(let k=0;k<n;k++){
   const i=k*4,j=k*8;
   const stay=1-r[j]-r[j+1]-r[j+2]-r[j+3];
   let lo=stay*a[i+1],hi=stay*a[i+2];
   for(let side=0;side<4;side++){
    const m=k+(side===0?-1:side===1?1:side===2?-nx:nx);
    const f=r[8*m+(side^1)];
    if(f){lo+=a[4*m+1]*f;hi+=a[4*m+2]*f;}
   }
   const pickup=a[i]*r[j+4],rise=(lo-hi)*r[j+5]-hi*r[j+6],fall=lo*r[j+6];
   const out=r[j+7];
   b[i]=a[i]-pickup+fall;
   b[i+1]=(lo+pickup-rise-fall)*(1-out);
   b[i+2]=(hi+rise)*(1-out);
   b[i+3]=a[i+3]+out*(lo+hi+pickup-fall);
  }
  [a,b]=[b,a];
 }
 return a;
}

const kernel=`
struct Rates { flux:vec4f, vertical:vec4f }
@group(0) @binding(0) var<storage, read> r:array<Rates>;
@group(0) @binding(1) var<storage, read> a:array<vec4f>;
@group(0) @binding(2) var<storage, read_write> b:array<vec4f>;
@compute @workgroup_size(64)
fn transport(@builtin(global_invocation_id) id:vec3u){
 let k=id.x;
 if(k>=arrayLength(&a)){return;}
 let p=a[k];
 var s=p.yz*(1.-dot(r[k].flux,vec4f(1.)));
 let delta=array<i32,4>(-1,1,-${nx},${nx});
 for(var j=0u;j<4u;j++){
  let m=u32(i32(k)+delta[j]);
  if(m<arrayLength(&a)){s+=a[m].yz*r[m].flux[j^1u];}
 }
 let v=r[k].vertical;
 let lift=p.x*v.x;
 let rise=(s.x-s.y)*v.y-s.y*v.z;
 let fall=s.x*v.z;
 b[k]=vec4f(p.x-lift+fall,(s+vec2f(lift-rise-fall,rise))*(1.-v.w),p.w+v.w*(s.x+s.y+lift-fall));
}`;

export async function gpuTransport(device,{rates,initial,steps}){
 const size=initial.byteLength,U=GPUBufferUsage;
 const buffers=[];
 const alloc=(data,usage)=>{
  const buf=device.createBuffer({size:data?.byteLength??size,usage});
  buffers.push(buf);
  if(data)device.queue.writeBuffer(buf,0,data);
  return buf;
 };
 try{
  const r=alloc(rates,U.STORAGE|U.COPY_DST),a=alloc(initial,U.STORAGE|U.COPY_SRC|U.COPY_DST);
  const b=alloc(null,U.STORAGE|U.COPY_SRC),read=alloc(null,U.COPY_DST|U.MAP_READ);
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{
   module:device.createShaderModule({code:kernel}),entryPoint:'transport'}});
  const groups=[[r,a,b],[r,b,a]].map(list=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:list.map((buffer,binding)=>({binding,resource:{buffer}}))}));
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);
  for(let i=0;i<steps;i++){
   pass.setBindGroup(0,groups[i%2]);pass.dispatchWorkgroups(Math.ceil(n/64));
  }
  pass.end();encoder.copyBufferToBuffer(steps%2?b:a,0,read,0,size);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  return new Float32Array(read.getMappedRange().slice(0));
 }finally{for(const b of buffers)b.destroy();}
}
export function ledger({initial},state){
 const result={bed:0,lower:0,upper:0,exported:0,deposited:0,residual:0};
 for(let i=0;i<state.length;i+=4){
  result.bed+=state[i];result.lower+=state[i+1];result.upper+=state[i+2];
  result.exported+=state[i+3];
  if(!initial[i])result.deposited+=state[i];
 }
 result.residual=result.bed+result.lower+result.upper+result.exported-initial.reduce((s,x)=>s+x,0);
 return result;
}
