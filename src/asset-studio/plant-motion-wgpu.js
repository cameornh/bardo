import {windblownSandOpacity} from './coastal-brush.js';

// The two articulated LODs share one copy of each prototype. A workgroup
// handles up to 64 consecutive marks on one plant, including detached joints.
const code=`
struct Local { p:vec4f, a:vec4f, b:vec4f, tint:vec4f, skin:vec4f, root:vec4f, hinge:vec4f, optics:vec4f }
struct Site { root:vec4f, pose:vec4f, variation:vec4f, slope:vec4f, detail:vec4f, bed:vec4f }
struct Mark { p:vec4f, a:vec4f, b:vec4f, color:vec4f }
@group(0) @binding(0) var<storage,read> local:array<Local>;
@group(0) @binding(1) var<storage,read> sites:array<Site>;
@group(0) @binding(2) var<storage,read> runs:array<vec4u>;
@group(0) @binding(3) var<storage,read> frames:array<mat4x4f>;
@group(0) @binding(4) var<storage,read> angles:array<f32>;
@group(0) @binding(5) var<storage,read_write> marks:array<Mark>;
struct Conditions { wind:vec4f, sand:vec4f }
@group(0) @binding(6) var<uniform> climate:Conditions;
fn dustIntegral(h:f32,a:f32,b:f32)->f32{
 let t=clamp((h-a)/(b-a),0.,1.);
 return min(h-a,0.)+(b-a)*t*(1.-t*t*(1.-.5*t));
}
fn coating(h:f32,span:f32)->f32{
 if(h-span>=.535){return 0.;}
 let lo=max(0.,h-span);let hi=max(lo+.001,h+span);
 let heavy=dustIntegral(hi,.025,.155)-dustIntegral(lo,.025,.155);
 let veil=dustIntegral(hi,.070,.47)-dustIntegral(lo,.070,.47);
 return ${windblownSandOpacity}*clamp(.92*(.31*heavy+.69*veil)/(hi-lo),0.,1.);
}
fn rotate(v:vec3f,n:vec3f,t:f32)->vec3f{
 return v*cos(t)+cross(n,v)*sin(t)+n*dot(n,v)*(1.-cos(t));
}
@compute @workgroup_size(64) fn skin(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
 let wind=climate.wind;
 let run=runs[group.x];
 if(lane>=run.w){return;}
 let m=local[run.x+lane];let s=sites[run.y];
 var growth=1.;
 if(m.p.w>1.){
  let day=wind.z-floor(m.p.w/512.)+8.*fract(dot(s.root.xz,vec2f(.073,.113)))-4.;
  let age=day-floor(day/365.)*365.;
  growth=clamp(min(age/9.,(m.p.w%512.-age)/12.),0.,1.);
 }
 var blend=s.detail.x;
 var widen=mix(1.,m.b.w,s.detail.y);
 if(s.detail.w==0. && m.a.w>.005){
  let fade=smoothstep(max(0.,m.a.w-.24),min(1.,m.a.w+.08),s.detail.y);
  blend*=-log(max(.045,.05+.95*fade))/2.9957323;
  widen=1.;
 }
 var p=m.p.xyz;var a=m.a.xyz*growth;var b=m.b.xyz*growth*widen;
 if(s.pose.y>=0.){
  let base=u32(s.pose.y);let row=base+u32(m.skin.w);
  var f=frames[row];
  if(m.skin.y>0. && frames[base+u32(m.skin.z)][3].w>.5){
   f=f*(1.-m.skin.y)+frames[base+u32(m.skin.x)]*m.skin.y;
  }
  if(m.root.w>=0.){
   let t=angles[row*u32(wind.w)+u32(m.root.w)];
   p=m.root.xyz+rotate(p-m.root.xyz,m.hinge.xyz,t);
   a=rotate(a,m.hinge.xyz,t);b=rotate(b,m.hinge.xyz,t);
  }
  let basis=mat3x3f(f[0].xyz,f[1].xyz,f[2].xyz);
  p=basis*p+f[3].xyz;a=basis*a;b=basis*b;
 }
 if(s.pose.z<.5){
  let up=vec3f(0,1,0);
  let scale=s.pose.x*select(vec3f(1),s.variation.xyz,m.hinge.w<.98);
  p=rotate(p*scale,up,s.root.w);
  a=rotate(a*scale,up,s.root.w);b=rotate(b*scale,up,s.root.w);
  let h=max(0.,p.y);
  let sway=.05*wind.y*sin(wind.x*2.1+s.root.x*.45+s.root.z*.37);
  let lean=s.slope.zw*(h*h*.13+h*sway);
  p+=s.root.xyz+vec3f(lean.x,dot(p.xz,s.slope.xy)+s.variation.w,lean.y);
 }
 let bed=s.pose.w+dot(p.xz-s.root.xz,s.bed.xy);
 let normal=vec3f(-s.bed.x,1.,-s.bed.y);
 let span=length(vec2f(dot(a,normal),dot(b,normal)));
 let dust=coating(p.y-bed,span)*smoothstep(.025,.52,bed-climate.sand.w);
 let hue=vec3f(1)+vec3f(.55,.20,-.60)*s.bed.z;
 let vit=s.bed.w;
 var dye=m.tint.xyz*hue;
 if(abs(vit-1.)>=.001 && vit>0.){
  dye*=mix(vec3f(1.06,1.,.84),vec3f(.96,1.03,.97),clamp((vit-.7)/.45,0.,1.))*clamp(vit,.8,1.14);
 }
 let coated=mix(dye,climate.sand.rgb*m.optics.y,dust);
 marks[run.z+lane]=Mark(vec4f(p,blend*growth),vec4f(a,s.detail.z),vec4f(b,m.tint.w),vec4f(coated,m.optics.x));
}`;

// Pack constant Gaussian attributes only when the visible batch layout changes.
const four=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)];
const three=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)];
const smooth=(a,b,d)=>{const t=Math.min(1,Math.max(0,(d-a)/(b-a)));return t*t*(3-2*t);};
export function plantMotion(device,pass){
 const module=device.createShaderModule({code,label:'Island plant joints and leaf hinges'});
 const pipe=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'skin'}});
 const buffers=[],destroy=()=>buffers.forEach(b=>b.destroy());
 let key,bind,count,groups;
 function upload(index,data){
  let buf=buffers[index];
  if(!buf||buf.size<data.byteLength){
   const size=Math.max(16,data.byteLength);
   if(size>device.limits.maxStorageBufferBindingSize)throw RangeError('Plant motion table');
   buf?.destroy();bind=null;
   buffers[index]=buf=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|(index===6?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE)});
  }
  if(data.length)device.queue.writeBuffer(buf,0,data);
 }
 return {dispose:destroy,encode(encoder,reeds,camera,seaLevel=0,mirror=false){
  const batches=reeds.group.children.filter(m=>m.visible&&m.userData.lod<2&&m.geometry.instanceCount);
  const length=g=>Math.min(g.index.count,g.drawRange.count)/6;
  const signature=batches.map(({geometry:g})=>[g.id,g.instanceCount,length(g)].join(':')).join('|');
  if(signature!==key){
   const locals=[],runs=[];
   count=0;let site=0;
   for(const {geometry:g} of batches){
    const n=length(g),a=g.attributes,start=locals.length/32;
    if(count+n*g.instanceCount>pass.capacity)throw RangeError('Plant motion capacity');
    for(let k=0;k<n;k++){
     const j=g.index.array[k*6],o=four(a.foliageOptics,j);
     locals.push(...three(a.position,j),o[3],...three(a.along,j),a.quadLod.getZ(j),...three(a.sideways,j),a.quadLod.getW(j),
      ...three(a.tint,j).map(v=>v*o[1]),o[2],...four(a.skin,j),...four(a.leafRoot,j),...three(a.leafAxis,j),o[1],...o);
    }
    for(let i=0;i<g.instanceCount;i++,site++,count+=n)
     for(let k=0;k<n;k+=64)runs.push(start+k,site,count+k,Math.min(64,n-k));
   }
   groups=runs.length/4;
   if(groups>device.limits.maxComputeWorkgroupsPerDimension)throw RangeError('Plant groups');
   upload(0,new Float32Array(locals));upload(2,new Uint32Array(runs));key=signature;
  }
  if(!count)return 0;
  const sites=[];
  for(const {geometry:g,userData:{lod}} of batches){
   const a=g.attributes;
   for(let i=0;i<g.instanceCount;i++){
    const root=four(a.site,i),[x,y,z]=root,[vitality,lx,lz,max]=four(a.siteTrait,i);
    const [sx,sz,hue,conform]=four(a.siteSlope,i);
    const d=camera.position.distanceTo({x,y,z})*Math.max(1,reeds.uniforms.lodSpeedScale.value);
    const tree=Math.min(1,Math.max(0,(max-195)/175)),lo=11.5*(1+tree),hi=19*(1+tree);
    const t=smooth(lo,hi,d),u=smooth(28+30*tree,46+48*tree,d);
    const detail=lod?smooth(hi,28+30*tree,d):mirror?1:smooth(6.5+5.5*tree,lo,d);
    const seed=Math.sin(x*127.1+z*311.7)*43758.5453,h=seed-Math.floor(seed),w=.88+.24*h;
    sites.push(...root,...four(a.growthPose,i),w,.90+.20*((h*17.31)%1),w,a.rootDelta.getX(i),
     sx*conform,sz*conform,lx,lz,lod?t*(1-u):1-t,detail,lod*.14*u,lod,sx,sz,hue,vitality);
   }
  }
  const {reedWindTime,reedWindAmp,coastalDay}=reeds.uniforms;
  upload(1,new Float32Array(sites));upload(3,reeds.poses.image.data);upload(4,reeds.angles.image.data);
  upload(6,new Float32Array([reedWindTime.value,reedWindAmp.value,coastalDay.value,reeds.angles.image.width,...reeds.uniforms.rootSandColor.value.toArray(),seaLevel]));
  bind??=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:Array.from({length:7},(_,binding)=>({binding,resource:{buffer:binding===5?pass.marks:buffers[binding]}}))});
  const p=encoder.beginComputePass();p.setPipeline(pipe);p.setBindGroup(0,bind);p.dispatchWorkgroups(groups);p.end();
  return count;
 }};
}
