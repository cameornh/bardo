// Posed Gaussian records in world space. The fourth input vector holds linear
// albedo times ambient occlusion and translucency. Project once per camera, then draw only survivors.
const code=`
struct Camera { view:mat4x4f, proj:mat4x4f, size:vec4f, sun:vec4f, light:vec4f, sh:array<vec4f,9>, grid:vec4f }
struct Mark { center:vec4f, axis:vec4f, width:vec4f, color:vec4f }
struct Projected { center:vec4f, dx:vec4f, dy:vec4f, shape:vec4f, lit:vec4f }
struct Args { vertices:u32, count:atomic<u32>, first:u32, base:u32 }
@group(0) @binding(0) var<uniform> cam:Camera;
@group(0) @binding(1) var<storage,read> marks:array<Mark>;
@group(0) @binding(2) var<storage,read_write> outBuf:array<Projected>;
@group(0) @binding(3) var<storage,read_write> args:Args;
@group(0) @binding(4) var<storage,read_write> ids:array<u32>;
// Water and bed use the same interpolated world point in both raster passes.
@group(0) @binding(12) var<storage,read> field:array<vec4f>;
@group(0) @binding(13) var<storage,read_write> blockers:array<atomic<u32>>;
fn surface(xz:vec2f)->vec4f{
 let q=(xz-cam.grid.xy)*cam.grid.z;
 if(any(q<vec2f(0))||any(q>=vec2f(128))){return vec4f(cam.light.w,-1e5,1,0);}
 let i=u32(q.x)+129u*u32(q.y);let uv=fract(q);
 return mix(mix(field[i],field[i+1u],uv.x),mix(field[i+129u],field[i+130u],uv.x),uv.y);
}
fn shadowCoord(p:vec3f)->vec2f{
 return (p.xz-p.y*cam.sun.xz/max(.025,cam.sun.y)-cam.grid.xy)*cam.grid.z*8.;
}
fn elevation(y:f32)->u32{return u32(clamp((y+256.)*4096.,1.,16777215.));}
@compute @workgroup_size(64) fn castPlants(@builtin(global_invocation_id) tid:vec3u){
 if(tid.x>=u32(cam.size.z)){return;}
 let m=marks[tid.x];
 if(m.center.w<.15){return;}
 let a=shadowCoord(m.center.xyz-m.axis.xyz);
 let b=shadowCoord(m.center.xyz+m.axis.xyz);
 let steps=u32(clamp(ceil(length(a-b)),1.,12.));
 for(var i=0u;i<=steps;i++){
  let f=f32(i)/f32(steps);
  let q=mix(a,b,f);
  if(all(q>=vec2f(0))&&all(q<vec2f(1024))){
   atomicMax(&blockers[u32(q.x)+1024u*u32(q.y)],elevation(m.center.y+(2.*f-1.)*m.axis.y));
  }
 }
}
fn transmission(p:vec3f,sun:vec3f)->f32{
 if(cam.grid.w==0.){return 1.;}
 let cloud=surface(p.xz).z;
 if(sun.y<.025){return 0.;}
 var vis=1.;
 let q=shadowCoord(p)-.5;
 if(all(q>=vec2f(0))&&all(q<vec2f(1023))){
  let i=u32(q.x)+1024u*u32(q.y);let f=fract(q);
  let h=elevation(p.y+.09);
  vis=mix(mix(f32(atomicLoad(&blockers[i])<=h),f32(atomicLoad(&blockers[i+1u])<=h),f.x),
          mix(f32(atomicLoad(&blockers[i+1024u])<=h),f32(atomicLoad(&blockers[i+1025u])<=h),f.x),f.y);
 }
 for(var d=.4;d<24.;d*=1.85){
  let r=p+sun*d;
  vis=min(vis,smoothstep(-.08,.08,r.y-surface(r.xz).y));
 }
 return cloud*mix(.32,1.,vis);
}
fn ambient(n:vec3f)->vec3f{
 let b=array<f32,9>(.282094792,-.488602512*n.y,.488602512*n.z,-.488602512*n.x,
   1.092548431*n.x*n.y,-1.092548431*n.y*n.z,.315391565*(3.*n.z*n.z-1.),
   -1.092548431*n.x*n.z,.546274215*(n.x*n.x-n.y*n.y));
 var result=cam.sh[0].xyz*b[0];
 for(var k=1u;k<9u;k++){result+=cam.sh[k].xyz*b[k]*select(.25,.6666667,k<4u);}
 return max(vec3f(.03),result);
}
fn lighting(m:Mark,n:vec3f,eye:vec3f)->vec4f{
 let sun=normalize(cam.sun.xyz);
 let face=faceForward(n,-eye,n);
 let wrap=.5*dot(n,sun)+.5;
 let back=pow(max(0.,dot(eye,-sun)),2.4)*m.color.w*(.45+.55*wrap);
 let spec=pow(max(0.,dot(face,normalize(sun+eye))),26.)*(.04+.08*(1.-m.color.w));
 let direct=max(0.,dot(face,sun))*(.34+.28*wrap)+back*.52;
 let beam=cam.light.xyz*transmission(m.center.xyz,sun);
 return vec4f(m.color.xyz*(.5*(ambient(n)+ambient(-n))+beam*direct)+beam*spec,1);
}
fn projectMark(i:u32)->Projected{
 if(i>=u32(cam.size.z)){return Projected();}
 let m=marks[i];
 let v=cam.view*vec4f(m.center.xyz,1);
 let z=-v.z;
 let reach=3.*(length(m.axis.xyz)+length(m.width.xyz));
 let focal=vec2f(cam.proj[0].x,cam.proj[1].y);
 if(m.center.w<=.001 || z<.035 || any(abs(v.xy)>(z+reach)/focal+reach)){return Projected();}
 let n=cross(m.axis.xyz,m.width.xyz);
 if(dot(n,n)<1e-24){return Projected();}
 let third=normalize(n)*length(m.width.xyz)*m.width.w;
 let basis=mat3x3f(cam.view[0].xyz,cam.view[1].xyz,cam.view[2].xyz)*mat3x3f(m.axis.xyz,m.width.xyz,third);
 let scale=.5*focal*cam.size.xy/z;
 let x=vec3f(1,0,v.x/z)*basis*scale.x;
 let y=vec3f(0,1,v.y/z)*basis*scale.y;
 let xx=dot(x,x);let yy=dot(y,y);let xy=dot(x,y);
 let a=sqrt(xx+.24);let b=xy/a;let c=sqrt(max(.005,yy+.24-b*b));
 let ewa=clamp(sqrt(max(0.,xx*yy-xy*xy)/max(.0001,(xx+.24)*(yy+.24)-xy*xy)),.07,1.);
 let soft=clamp(m.axis.w,0.,1.);
 let kurt=mix(.75,.04,soft);
 let bound=1.22*(.04+sqrt((sqrt(1.-8.*kurt*log(mix(.045,.018,soft)))-1.)/(2.*kurt)));
 let clip=cam.proj*v;
 if(any(abs(clip.xy)>clip.w*(1.+2.*bound*vec2f(a,abs(b)+c)/cam.size.xy))){return Projected();}
 // Conditional depth gradients keep tilted blades correctly ordered.
 return Projected(vec4f(v.xyz,m.center.w*smoothstep(.035,.08+reach,z)),
  vec4f(basis*(x/a),bound),vec4f(basis*((y-x*(b/a))/c),soft),vec4f(a,b,c,ewa),
  lighting(m,-normalize(n),normalize(-v.xyz*mat3x3f(cam.view[0].xyz,cam.view[1].xyz,cam.view[2].xyz))));
}
// Reserve one contiguous range per workgroup. Every lane must reach both barriers.
var<workgroup> localCount:atomic<u32>;
var<workgroup> start:u32;
@compute @workgroup_size(64) fn project(@builtin(global_invocation_id) tid:vec3u,@builtin(local_invocation_index) lane:u32){
 let p=projectMark(tid.x);
 var offset=0u;
 if(p.dx.w>0.){offset=atomicAdd(&localCount,1u);}
 workgroupBarrier();
 if(lane==0u){start=atomicAdd(&args.count,atomicLoad(&localCount));}
 workgroupBarrier();
 if(p.dx.w>0.){
  ids[start+offset]=tid.x;
  outBuf[start+offset]=p;
 }
}
@group(0) @binding(5) var<storage,read> projected:array<Projected>;

@group(0) @binding(7) var ranges:texture_2d<f32>;
struct V { @builtin(position) pos:vec4f, @location(0) g:vec2f, @location(1) z:f32,
 @location(2) optical:vec2f, @location(3) color:vec3f, @location(4) world:vec3f }
@vertex fn vertex(@builtin(vertex_index) j:u32,@builtin(instance_index) i:u32)->V{
 let p=projected[i];let s=p.shape;
 let g=(vec2f(f32(j&1u),f32(j>>1u))*2.-1.)*p.dx.w;
 let offset=vec2f(s.x*g.x,s.y*g.x+s.z*g.y);
 let clip=cam.proj*vec4f(p.center.xyz,1);
 let point=p.center.xyz+p.dx.xyz*g.x+p.dy.xyz*g.y;
 let q=cam.proj*vec4f(point,1);
 let ndcZ=.5+.5*q.z/max(.03,q.w);
 return V(vec4f(clip.xy+offset*2./cam.size.xy*clip.w,ndcZ*clip.w,clip.w),g,-point.z,
  vec2f(p.center.w*s.w,p.dy.w),p.lit.xyz,(point-cam.view[3].xyz)*mat3x3f(cam.view[0].xyz,cam.view[1].xyz,cam.view[2].xyz));
}
fn density(v:V)->f32{
 let r=dot(v.g,v.g);let soft=v.optical.y;
 let w=exp(-.5*r*(1.+mix(.75,.04,soft)*r));
 let cut=mix(.045,.018,soft);
 if(v.z<=0.||w<cut){discard;}
 let d=mix(4.2,1.85,soft)*v.optical.x*smoothstep(cut,mix(.28,.72,soft),w);
 // Do not write a depth extremum for contributions below half float precision.
 if(d<.00000024){discard;}
 if(cam.grid.z>0.){
  let env=surface(v.world.xz);
  if(v.world.y<env.y-.015){discard;}
  if(cam.size.w!=0. && (v.world.y>=env.x)!=(cam.size.w>0.)){discard;}
 }
 return d;
}
@fragment fn depth(v:V)->@location(0) vec4f{
 let d=v.z/(256.+v.z);
 return vec4f(d,-d,0,density(v));
}
struct Layers { @location(0) a:vec4f,@location(1) b:vec4f,@location(2) c:vec4f,@location(3) d:vec4f }
@fragment fn color(v:V)->Layers{
 let value=density(v)*vec4f(v.color,1);
 let r=textureLoad(ranges,vec2i(v.pos.xy),0).xy;
 let nearZ=256.*r.x/(1.-r.x);
 let span=max(0.,-256.*r.y/(1.+r.y)-nearZ);
 let eps=max(.00004,v.z*.00065);
 if(span<=2.*eps){return Layers(value,vec4f(0),vec4f(0),vec4f(0));}
 let gap=clamp(v.z-nearZ,0.,span);
 let rim=min(.20*span,max(2.*eps,max(.001,.012*span)));
 let lo=min(.18*span,eps);let hi=min(.42*span,eps+rim);
 let front=1.-smoothstep(lo,hi,gap);let back=1.-smoothstep(lo,hi,span-gap);
 let inner=max(0.,1.-front-back);
 let mid=smoothstep(.42,.68,log(1.+gap/max(rim,.02))/log(1.+span/max(rim,.02)));
 return Layers(value*front,value*inner*(1.-mid),value*inner*mid,value*back);
}

@group(0) @binding(8) var layer0:texture_2d<f32>;
@group(0) @binding(9) var layer1:texture_2d<f32>;
@group(0) @binding(10) var layer2:texture_2d<f32>;
@group(0) @binding(11) var layer3:texture_2d<f32>;
@vertex fn screen(@builtin(vertex_index) j:u32)->@builtin(position) vec4f{
 return vec4f(vec2f(f32(j&1u),f32(j>>1u))*4.-1.,0,1);
}
fn over(bg:vec4f,d:vec4f)->vec4f{
 let t=exp(-d.a);
 return vec4f(d.rgb/max(.00001,d.a),1)*(1.-t)+bg*t;
}
@fragment fn resolve(@builtin(position) p:vec4f)->@location(0) vec4f{
 let q=vec2i(p.xy);
 let back=over(over(vec4f(0),textureLoad(layer3,q,0)),textureLoad(layer2,q,0));
 return over(over(back,textureLoad(layer1,q,0)),textureLoad(layer0,q,0));
}`;

export function plantPass(device,width,height,capacity){
 if(!Number.isInteger(capacity)||capacity<1||capacity>524288)throw RangeError('Plant capacity');
 const resources=[];
 function buffer(size,usage){
  const b=device.createBuffer({size,usage:usage|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  resources.push(b);return b;
 }
 const storage=GPUBufferUsage.STORAGE;
 const camera=buffer(336,GPUBufferUsage.UNIFORM),marks=buffer(capacity*64,storage);
 const output=buffer(capacity*80,storage),ids=buffer(capacity*4,storage);
 const args=buffer(16,storage|GPUBufferUsage.INDIRECT);
 device.queue.writeBuffer(args,0,new Uint32Array([4,0,0,0]));
 const module=device.createShaderModule({code,label:'Island plant projection and transparency'});
 const compute=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'project'}});
 const format='rgba16float';
 function target(){
  const t=device.createTexture({size:[width,height],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC});
  resources.push(t);return t;
 }
 const range=target(),layers=Array.from({length:4},target);
 const field=buffer(129*129*16,storage),blockers=buffer(1024*1024*4,storage);
 const bindings=[camera,marks,output,args,ids,output,ids,range.createView()];
 bindings[12]=field;bindings[13]=blockers;
 const group=(pipe,list)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),
  entries:list.map(binding=>({binding,resource:binding===7?bindings[binding]:{buffer:bindings[binding]}}))});
 const inputs=group(compute,[0,1,2,3,4,12,13]);
 const cast=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'castPlants'}});
 const casters=group(cast,[0,1,13]);
 function raster(name,targets,operation,list){
  const blend={operation,srcFactor:'one',dstFactor:'one'};
  const pipe=device.createRenderPipeline({layout:'auto',vertex:{module,entryPoint:'vertex'},primitive:{topology:'triangle-strip'},
   fragment:{module,entryPoint:name,targets:targets.map(()=>({format,blend:{color:blend,alpha:blend}}))}});
  const bind=group(pipe,list);
  const colorAttachments=targets.map(t=>({view:t.createView(),loadOp:'clear',storeOp:'store',clearValue:name==='depth'?[1,1,0,0]:[0,0,0,0]}));
  return encoder=>{
   const pass=encoder.beginRenderPass({colorAttachments});
   pass.setPipeline(pipe);pass.setBindGroup(0,bind);pass.drawIndirect(args,0);pass.end();
  };
 }
 const depth=raster('depth',[range],'min',[0,5,12]),color=raster('color',layers,'add',[0,5,7,12]);
 const resolved=target();
 const combine=device.createRenderPipeline({layout:'auto',vertex:{module,entryPoint:'screen'},
  fragment:{module,entryPoint:'resolve',targets:[{format}]}});
 const bands=device.createBindGroup({layout:combine.getBindGroupLayout(0),
  entries:layers.map((t,i)=>({binding:8+i,resource:t.createView()}))});
 const viewOut=resolved.createView();
 return {capacity,marks,output,args,ids,layers,range,resolved,
  encode(encoder,view,projection,count,{sun,light,sh,environment,side=0,shadows=true}){
   if(!Number.isInteger(count)||count<0||count>capacity)throw RangeError('Plant count');
   const params=new Float32Array([...view,...projection,width,height,count,side,...sun,0,...light,environment?.seaLevel??0]);
   const uniforms=new Float32Array(84);
   if(environment){
    uniforms.set([...environment.grid,Number(shadows)],80);
    device.queue.writeBuffer(field,0,environment.data);
   }
   uniforms.set(params);
   for(let k=0;k<9;k++)uniforms.set(sh.subarray(k*3,k*3+3),44+k*4);
   device.queue.writeBuffer(camera,0,uniforms);
   encoder.clearBuffer(args,4,4);
   if(environment&&shadows){
    encoder.clearBuffer(blockers);
    const shadow=encoder.beginComputePass();
    shadow.setPipeline(cast);shadow.setBindGroup(0,casters);shadow.dispatchWorkgroups(Math.ceil(count/64));shadow.end();
   }
   const pass=encoder.beginComputePass();
   pass.setPipeline(compute);pass.setBindGroup(0,inputs);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end();
   depth(encoder);color(encoder);
   const merge=encoder.beginRenderPass({colorAttachments:[{view:viewOut,loadOp:'clear',storeOp:'store'}]});
   merge.setPipeline(combine);merge.setBindGroup(0,bands);merge.draw(3);merge.end();
  },
  dispose(){for(const resource of resources)resource.destroy();}
 };
}
