import {reach,bend,apron,section} from './gallery-section.js';
import {findGallery} from './bed-gallery.js';

// Terrain is much coarser than an entrance. Resolve a handful of nearby
// passages in the existing sand pass. No terrain edits or camera inputs
// are sent to the simulation.
const limit=4;
export function galleryUniforms(){
 const rows=()=>({value:new Float32Array(4*limit)});
 return {burrowCount:{value:0},burrowSite:rows(),burrowShape:rows(),burrowBed:rows(),burrowLips:rows()};
}

export function surveyGalleries(u,sim,eye,subject){
 const selected=subject?.pumping!=null&&findGallery(sim.sectorRecords.get(subject.sectorKey)?.galleries,subject);
 const nearby=[];
 for(const rec of sim.sectorRecords.values())for(const p of rec.galleries??[]){
  const span=Math.hypot(eye.x-p.x,eye.z-p.z,eye.y-p.bed)/p.length;
  if(span<42&&p.bound>.01)nearby.push({p,span:p===selected?0:span});
 }
 nearby.sort((a,b)=>a.span-b.span);
 const count=u.burrowCount.value=Math.min(nearby.length,limit);
 for(let i=0;i<count;i++){
  const {p}=nearby[i],q=section(p),m=apron(p,q);
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  const deposits=p.ports.map(b=>Math.max(0,sim.land.height(b.x,b.z)-b.bed)/p.length);
  u.burrowSite.value.set([p.x,p.z,c,s],4*i);
  u.burrowShape.value.set([q.depth,q.r,q.flare,q.fork],4*i);
  u.burrowBed.value.set([p.length,m.width,m.height,p.lining],4*i);
  const facing=(eye.z-p.z)*c-(eye.x-p.x)*s;
  u.burrowLips.value.set([...deposits,p===selected?(facing>0?-1:1):0,p.bound],4*i);
 }
}

const surface=/* glsl */`
uniform int burrowCount;
uniform vec4 burrowSite[${limit}],burrowShape[${limit}],burrowBed[${limit}],burrowLips[${limit}];

// Mirrored by bore() and invert(). Negative inside grains, positive
// inside the tunnel and the water above the two fans of loose material.
float sedimentSection(vec3 p,vec4 shape,vec4 bed,vec4 lips,out float wall){
 float x=abs(p.x),r=shape.y,s=x-${reach}+${bend},h=p.y+shape.x-r-${bend};
 float d=s<=0.?h+${bend}:h>=0.?s-${bend}:length(vec2(s,h))-${bend};
 float bay=shape.z*(1.-smoothstep(.41,.65,x));
 float w=max(0.,abs(p.z)-bay);
 float bore=length(vec2(d,w))-r;
 if(shape.w>0.){
  float t=clamp(p.z-.26,0.,.36*shape.w);
  bore=min(bore,length(vec3(p.x-.4*t,p.y+shape.x-r+.35*t,p.z-.26-t))-.85*r*shape.w);
 }
 float radial=length(vec2(x-${reach},p.z));
 float spread=bed.y*(1.+.74*(x-${reach})/max(.0001,radial));
 float skirt=clamp(1.-(radial-r)/max(.0001,spread),0.,1.);
 float top=bed.z*skirt*skirt;
 float deposit=p.x<0.?lips.x:lips.y;
 // New overburden can plug either throat without filling the chamber.
 float plug=clamp(deposit/max(.0001,bed.z+.66*r*bed.w*lips.w),0.,1.);
 if(plug>0.&&p.y>-.14&&radial<r+.02)bore=max(bore,min(r*plug+radial-r,p.y+.14));
 wall=bore;
 if(abs(lips.z)>.5){
  // Longitudinal section. Keep the far side of each rising elbow
  // and the wall behind it, so the mouths stay joined to the floor.
  float rim=length(vec2(max(0.,x-${reach}),p.z));
  float front=rim-r-shape.z-.075-max(0.,p.y+shape.x)*1.9;
  float back=lips.z*p.z-.31*r-bay;
  float window=max(max(front,back),.025*r-p.y-shape.x);
  bore=min(bore,window);
 }
 return max(p.y-top,-bore);
}

// Refine a ray from the top of the possible spoil down to the first
// solid. Work in lengths relative to the rasterized bed so displaced
// sand, the underside of the arch and the resident agree in depth.
float resolveSediment(inout vec3 p,inout vec3 n,inout vec3 base,vec3 groundN){
 for(int i=0;i<${limit};i++){
  if(i>=burrowCount)break;
  vec4 a=burrowSite[i],shape=burrowShape[i],bed=burrowBed[i],lips=burrowLips[i];
  vec2 delta=(p.xz-a.xy)/bed.x;
  if(dot(delta,delta)>16.)continue;
  mat2 rot=mat2(a.z,-a.w,a.w,a.z);
  vec3 eyeRay=normalize(p-cameraPosition);
  vec2 dir=rot*eyeRay.xz;
  vec3 ray=vec3(dir.x,dot(groundN,eyeRay)/max(.55,groundN.y),dir.y);
  if(ray.y>-.055)continue;
  vec2 site=rot*delta;
  vec3 o=vec3(site.x,0.,site.y);
  float radial=length(vec2(abs(site.x)-${reach},site.y));
  float margin=bed.z/abs(ray.y);
  if(lips.z==0.&&radial>shape.y+1.74*bed.y+margin)continue;
  float t=bed.z/ray.y,mark;
  vec3 q;
  for(int j=0;j<48;j++){
   q=o+t*ray;
   float stepD=sedimentSection(q,shape,bed,lips,mark);
   if(stepD<.0007)break;
   t+=max(.0006,stepD*.66);
  }
  if(abs(t)<.0015&&abs(mark)>.006&&lips.z==0.)continue;
  q=o+t*ray;
  float iso=sedimentSection(q,shape,bed,lips,mark);
  if(iso>.006)continue;
  vec2 e=vec2(.001,-.001);
  float unused;
  vec3 g=e.xyy*sedimentSection(q+e.xyy,shape,bed,lips,unused)
        +e.yyx*sedimentSection(q+e.yyx,shape,bed,lips,unused)
        +e.yxy*sedimentSection(q+e.yxy,shape,bed,lips,unused)
        +e.xxx*sedimentSection(q+e.xxx,shape,bed,lips,unused);
  vec2 slope=transpose(rot)*g.xz+groundN.xz*g.y/max(.55,groundN.y);
  vec3 surfaceN=normalize(vec3(slope.x,g.y,slope.y));
  float mask=max(1.-smoothstep(.001,.006,abs(mark)),smoothstep(.0015,.012,abs(t)));
  if(lips.z!=0.&&abs(surfaceN.y)<.95)mask=1.;
  n=normalize(mix(n,surfaceN,mask)+.16*mask*(n-groundN));
  p+=bed.x*t*eyeRay;
  vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
  gl_FragDepth=.5+.5*clip.z/clip.w;
  // Disturbed fines and the exposed paper lining have different
  // pigments. The same ground lighting sees the new surface normal.
  float lining=1.-smoothstep(.001,.0045,abs(mark));
  float spoil=smoothstep(.001,.026,q.y);
  vec3 wall=mix(vec3(.162,.103,.062),vec3(.61,.392,.197),bed.w);
  vec2 uv=bed.x*(q.xz+vec2(.46,.77)*q.y);
  float aggregate=landNoise(uv*347.)-.5;
  float grains=landNoise(uv*1280.)-.5;
  float roughness=mask*(1.-.82*lining*bed.w);
  n=normalize(n+roughness*vec3(.37*grains,.18*aggregate,.33*(landNoise(uv.yx*1291.)-.5)));
  base=mix(base,vec3(.39,.265,.136),.83*spoil);
  base=mix(base,wall,.69*lining)*(1.+roughness*(.34*aggregate+.33*grains));
  // The terrain shadow map cannot see a cavity smaller than a texel.
  // Check direct light along the actual path out of this section.
  vec3 sun=normalize(sunDirection);
  vec3 lightRay=vec3((rot*sun.xz).x,dot(groundN,sun)/max(.55,groundN.y),(rot*sun.xz).y);
  vec3 at=q+normalize(g)*.004;
  for(int j=0;j<16;j++){
   if(at.y>bed.z)break;
   float stepD=sedimentSection(at,shape,bed,lips,unused);
   if(stepD<.0005)return 0.;
   at+=lightRay*max(.004,stepD*.76);
  }
  break;
 }
 return 1.;
}`;

export function galleryShader(source){
 // Install only on the live island's bed, before all lighting and
 // underwater transport. The mesh at the same pixel supplies the datum.
 return source.replace('void main(){\n  vec3 p=worldPosition',surface+'\nvoid main(){\n  vec3 p=worldPosition')
  .replace('float sunVis=sampleSunShadow(p,n);',
   'float lightPath=resolveSediment(p,n,base,bedNormal);float sunVis=lightPath*sampleSunShadow(p,n);');
}
