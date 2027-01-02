import {DataTexture,DataUtils,HalfFloatType,RGBAFormat} from 'three';
import {side,sedimentRoom,sedimentStart,sedimentStride} from './island-shore/terrain-survey.js';
import {reach,section} from './gallery-section.js';
import {NX,NZ,NY,level,step,volumes} from './sediment-volume.js';
import {findGallery} from './bed-gallery.js';

// The texture is a view of occupied parcels. Camera movement changes
// which pages are visible but never steps or allocates any terrain.
const limit=4;
export function galleryUniforms(){
 const rows=()=>({value:new Float32Array(4*limit)});
 if(NX*NZ*limit>sedimentRoom)throw new RangeError('Sediment exceeds the free terrain tiles');
 const texture=new DataTexture(new Uint16Array(4*NX*NZ*limit),NX,NZ*limit,RGBAFormat,HalfFloatType);
 texture.needsUpdate=true;
 return {burrowCount:{value:0},burrowSite:rows(),burrowShape:rows(),burrowBed:rows(),burrowLips:rows(),
  sedimentGrid:{value:texture,pages:[]}};
}

export function surveyGalleries(u,sim,eye,subject){
 const selected=subject?.pumping!=null&&findGallery(sim.sectorRecords.get(subject.sectorKey)?.galleries,subject);
 const nearby=[];
 for(const rec of sim.sectorRecords.values())for(const p of volumes(rec)){
  const span=Math.hypot(eye.x-p.x,eye.z-p.z,eye.y-p.bed)/p.length;
  if(span<42)nearby.push({p,span:p===selected?0:span});
 }
 nearby.sort((a,b)=>a.span-b.span);
 const count=u.burrowCount.value=Math.min(nearby.length,limit);
 const {value:texture,pages}=u.sedimentGrid;
 for(let i=0;i<count;i++){
  const {p}=nearby[i],q=p.dig?section(p):null;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  u.burrowSite.value.set([p.x,p.z,c,s],4*i);
  u.burrowShape.value.set(q?[q.depth,q.r,q.flare,0]:[0,0,0,0],4*i);
  const facing=(eye.z-p.z)*c-(eye.x-p.x)*s;
  u.burrowLips.value[4*i+2]=p===selected?(facing>0?-1:1):0;
  const {cells,revision}=p.soil;
  if(pages[i]?.cells===cells&&pages[i].revision===revision)continue;
  const bytes=texture.image.data;
  let peak=level;
  for(let j=0;j<cells.length;j++){
   peak=Math.max(peak,NY-Math.clz32(cells[j]));
   for(let b=0;b<4;b++)bytes[4*(i*NX*NZ+j)+b]=DataUtils.toHalfFloat((cells[j]>>>(8*b))&255);
  }
  u.burrowBed.value.set([p.length,i,(peak-level+1)*step,p.lining??0],4*i);
  pages[i]={cells,revision};
  texture.needsUpdate=true;
 }
}

const surface=/* glsl */`
uniform int burrowCount;
uniform vec4 burrowSite[${limit}],burrowShape[${limit}],burrowBed[${limit}],burrowLips[${limit}];

// Reconstruct a surface between finite grains. Average adjacent
// columns with a compact quadratic kernel, preserving a single thin wall.
vec3 grainWeights(float f){
 vec2 a=max(vec2(0.),vec2(.5-f,.5+f));
 a=.5*a*a;
 return vec3(a.x,1.-a.x-a.y,a.y);
}
float columnSample(ivec3 pos,int page,vec3 wy){
 ivec2 pt=clamp(pos.xz,ivec2(0),ivec2(${NX-1},${NZ-1}));
 int i=pt.x+${NX}*(pt.y+page*${NZ});
 ivec2 address=ivec2(${sedimentStart%side},${Math.floor(sedimentStart/side)})+ivec2(i%${sedimentStride},i/${sedimentStride});
 uvec4 bytes=uvec4(texelFetch(sandBed,address,0));
 uint bits=bytes.x|(bytes.y<<8u)|(bytes.z<<16u)|(bytes.w<<24u);
 uvec3 shifts=uvec3(clamp(ivec3(pos.y)+ivec3(-1,0,1),0,31));
 return dot(vec3((uvec3(bits)>>shifts)&uvec3(1)),wy);
}

float sedimentSection(vec3 p,int page,vec4 shape,vec4 lips){
 const vec3 grid=vec3(${NX}.,${NY}.,${NZ}.);
 vec3 cell=p*${1/step}.+vec3(${NX/2}.,${level}.,${NZ/2}.);
 float d=p.y;
 if(all(greaterThanEqual(cell,vec3(0.)))&&all(lessThan(cell,grid))){
  vec3 f=fract(cell)-.5;
  vec3 wx=grainWeights(f.x),wy=grainWeights(f.y),wz=grainWeights(f.z);
  ivec3 j=ivec3(floor(cell));
  float fill=0.;
  for(int z=0;z<3;z++)for(int x=0;x<3;x++)
   fill+=wx[x]*wz[z]*columnSample(j+ivec3(x-1,0,z-1),page,wy);
  d=(.5-fill)*${step};
 }
 if(abs(lips.z)>.5){
  // Optical cutaway only. Leave a section through the far wall.
  float x=abs(p.x),r=shape.y;
  float bay=shape.z*(1.-smoothstep(.41,.65,x));
  float rim=length(vec2(max(0.,x-${reach}),p.z));
  float front=rim-r-shape.z-.075-max(0.,p.y+shape.x)*1.9;
  float back=lips.z*p.z-.31*r-bay;
  d=max(d,-max(max(front,back),.025*r-p.y-shape.x));
 }
 return d;
}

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
  float margin=bed.z/abs(ray.y);
  if(any(greaterThan(abs(site),vec2(${NX*step/2},${NZ*step/2})+margin)))continue;
  // March by at most half a cell. A distance to the height field would
  // skip thin ledges. Bisect the first transition for a stable normal.
  float stride=.023/length(ray);
  float t=max(-margin,-4.);
  bool hit=false;
  for(int j=0;j<300;j++){
   if(sedimentSection(o+t*ray,i,shape,lips)<=0.){hit=true;break;}
   t+=stride;
  }
  if(!hit)continue;
  for(int j=0;j<6;j++){
   stride*=.5;
   if(sedimentSection(o+(t-stride)*ray,i,shape,lips)<=0.)t-=stride;
  }
  if(abs(t)<.0005)continue;
  vec3 q=o+t*ray;
  vec2 e=vec2(.013,-.013);
  vec3 g=e.xyy*sedimentSection(q+e.xyy,i,shape,lips)
        +e.yyx*sedimentSection(q+e.yyx,i,shape,lips)
        +e.yxy*sedimentSection(q+e.yxy,i,shape,lips)
        +e.xxx*sedimentSection(q+e.xxx,i,shape,lips);
  if(dot(g,g)<1.e-14)g=-ray;
  vec2 slope=transpose(rot)*g.xz+groundN.xz*g.y/max(.55,groundN.y);
  vec3 surfaceN=normalize(vec3(slope.x,g.y,slope.y));
  float mask=smoothstep(.0005,.012,abs(t));
  if(lips.z!=0.&&abs(surfaceN.y)<.95)mask=1.;
  n=normalize(mix(n,surfaceN,mask)+.16*mask*(n-groundN));
  p+=bed.x*t*eyeRay;
  vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
  gl_FragDepth=.5+.5*clip.z/clip.w;
  // Disturbed fines and the exposed paper lining have different
  // pigments. The same ground lighting sees the new surface normal.
  float lining=smoothstep(.0,.04,-q.y);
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
  vec3 at=q+normalize(g)*.012;
  for(int j=0;j<80;j++){
   if(at.y>bed.z)break;
   if(sedimentSection(at,i,shape,lips)<0.)return 0.;
   at+=lightRay*.025;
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
