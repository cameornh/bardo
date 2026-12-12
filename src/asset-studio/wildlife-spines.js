// The four bending offsets are in body space. Large island coordinates never
// enter the f32 shader. Contact and escape decisions use the current body pose.
const stations=[0,.33,.67,1];
export function spineOffsets(p,i,out,j){
 const length=p[i],wave=p[i+1],phase=p[i+2],amp=p[i+3];
 const drive=p[i+4],turn=p[i+5],bend=p[i+6],kind=p[i+7];
 for(let n=0;n<4;n++){
  const s=stations[n];
  const env=kind===2?.04+.14*s+.82*s*s:kind===1?.08+.14*s+.78*s*s:.16+.28*s+.56*s*s;
  out[j+n]=Math.sin(wave*s-phase)*env*amp*drive+Math.sin(s*Math.PI)*length*.36*bend-s*s*turn;
 }
}

const shader=`
struct Shape {a:vec4f,b:vec4f};
@group(0) @binding(0) var<storage,read> shapes:array<Shape>;
@group(0) @binding(1) var<storage,read_write> offsets:array<vec4f>;
// Different Metal adapters use different approximations for sin(). Reduce
// into [-pi/2,pi/2] and evaluate the same odd polynomial at each station.
fn spineSin(t:vec4f)->vec4f{
 let x=t-6.28318530718*floor(t/6.28318530718+.5);
 let y=sign(x)*min(abs(x),vec4f(3.14159265359)-abs(x));
 let z=y*y;
 return y*(1.+z*(-.16666666667+z*(.00833333333+z*(-.000198412698+z*(.000002755732-z*.0000000250521)))));
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=arrayLength(&shapes)){return;}
 let p=shapes[id.x];
 let s=vec4f(0,.33,.67,1);
 var env=.16+.28*s+.56*s*s;
 if(p.b.w>1.5){env=.04+.14*s+.82*s*s;}
 else if(p.b.w>.5){env=.08+.14*s+.78*s*s;}
 let bend=vec4f(0.,.860742027,.860742027,0.);
 offsets[id.x]=spineSin(p.a.y*s-p.a.z)*env*p.a.w*p.b.x+bend*p.a.x*.36*p.b.z-s*s*p.b.y;
}`;
export async function createSpineGPU(device){
 const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code:shader}),entryPoint:'main'}});
 let capacity=0,input,output,read;
 const dispose=()=>{input?.destroy();output?.destroy();read?.destroy();};
 return {dispose,async compute(shapes){
  const count=shapes.length/8;
  if(!count)return new Float32Array();
  if(count>capacity){
   dispose();capacity=2**Math.ceil(Math.log2(count));
   input=device.createBuffer({size:32*capacity,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
   output=device.createBuffer({size:16*capacity,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
   read=device.createBuffer({size:16*capacity,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  }
  const numeric=new Float32Array(shapes);
  // Long-running sessions can exceed single precision phase resolution.
  for(let i=2;i<numeric.length;i+=8)numeric[i]=shapes[i]%(2*Math.PI);
  device.queue.writeBuffer(input,0,numeric);
  const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:input,size:32*count}},{binding:1,resource:{buffer:output,size:16*count}}]});
  const command=device.createCommandEncoder(),pass=command.beginComputePass();
  pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end();
  command.copyBufferToBuffer(output,0,read,0,16*count);device.queue.submit([command.finish()]);
  await read.mapAsync(GPUMapMode.READ,0,16*count);
  const result=new Float32Array(read.getMappedRange(0,16*count)).slice();read.unmap();return result;
 }};
}
