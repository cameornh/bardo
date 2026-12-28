import {projectionGLSL} from './vertex-wobble.js';
import {countLimit} from './boiling-bubbles.js';
import * as THREE from 'three';

// A plane cuts each convex void box in at most six vertices. Adjacent
// boxes meet on shared cuts. Internal baffles leave real dry gaps.
export function waterSection(p,out){
 const corners=Array.from({length:8},()=>new THREE.Vector3()),gap=new Float64Array(8);
 const mid=new THREE.Vector3(),poly=[];
 let i=0;
 for(const c of p.g.cells){
  poly.length=0;
  for(let j=0;j<8;j++){
   const v=corners[j];
   for(let a=0;a<3;a++)v.setComponent(a,(j&(1<<a)?c.hi:c.lo)[a]);
   p.g.grid.world(v);gap[j]=v.y-p.surfaceAt(v);
  }
  for(let j=0;j<8;j++)for(let a=1;a<=4;a*=2){
   if(j&a)continue;
   const k=j+a;
   if((gap[j]<0)!==(gap[k]<0))poly.push(corners[j].clone().lerp(corners[k],gap[j]/(gap[j]-gap[k])));
  }
  if(poly.length<3)continue;
  mid.set(0,0,0);
  for(const q of poly)mid.add(q);
  mid.divideScalar(poly.length);
  const angle=v=>Math.atan2(v.z-mid.z,v.x-mid.x);
  poly.sort((a,b)=>angle(b)-angle(a));
  for(let j=2;j<poly.length;j++){
   for(const v of [poly[0],poly[j-1],poly[j]]){v.toArray(out,i);i+=3;}
  }
 }
 return i/3;
}

const vertexShader=`
 varying vec3 atSurface;
 void main(){
  atSurface=position;
  gl_Position=rasterClip(projectionMatrix*viewMatrix*vec4(position,1.));
 }`;

// Follow the refracted ray to the nearest gas/liquid interface. The
// critical angle on a spherical bubble makes a bright outer ring. Use
// the opaque depth and finite column to reject gas beyond the wall.
const surface=`
 varying vec3 atSurface;
 uniform vec3 upNormal;
 uniform float column;
 uniform int bubbleCount;
 uniform highp sampler2D bubbleState;
 void main(){
  vec3 eyeRay=normalize(atSurface-cameraPosition);
  vec3 n=faceforward(upNormal,eyeRay,upNormal);
  vec3 v=refract(eyeRay,n,1./ior);
  vec2 uv=gl_FragCoord.xy/viewport;
  vec3 behind=viewPoint(uv,texture2D(sceneDepth,uv).r);
  float depth=min(column/max(.15,abs(v.y)),max(.00001,length(behind)-distance(atSurface,cameraPosition)));
  vec3 L=opticalSurface(atSurface,n,depth,0.);
  float limit=depth;
  vec3 normalB=vec3(0.);
  for(int i=0;i<bubbleCount;i++){
   vec4 b=texelFetch(bubbleState,ivec2(i,0),0);
   vec3 d=b.xyz-atSurface;
   float a=dot(d,v),r=b.w*b.w-dot(d-a*v,d-a*v);
   if(r<=0.)continue;
   float t=a-sqrt(r);
   if(t>0.&&t<limit){limit=t;normalB=normalize(t*v-d);}
  }
  if(limit<depth){
   float ci=max(0.,-dot(v,normalB)),ct=1.-ior*ior*(1.-ci*ci);
   float F=ct<=0.?1.:pow((ior*ci-sqrt(ct))/(ior*ci+sqrt(ct)),2.);
   L=mix(L,env(reflect(v,normalB),.2),F*exp(-2.*limit));
  }
  gl_FragColor=vec4(L,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export class VesselWaterView{
 constructor(parent,shared,optics){
  this.parent=parent;this.shared=shared;this.optics=optics;
  this.surfaces=new Map();this.immersed=new Set();
 }
 create(p){
  const geometry=new THREE.BufferGeometry();
  const tex=new THREE.DataTexture(new Float32Array(4*countLimit),countLimit,1,THREE.RGBAFormat,THREE.FloatType);
  const uniforms={...this.shared,upNormal:{value:new THREE.Vector3()},column:{value:0},
   bubbleCount:{value:0},bubbleState:{value:tex}};
  const material=new THREE.ShaderMaterial({uniforms,defines:{PARCEL_OPTICS:1},side:THREE.DoubleSide,
   vertexShader:projectionGLSL(uniforms)+vertexShader,fragmentShader:this.optics+surface});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=1;this.parent.add(mesh);
  this.surfaces.set(p,mesh);
  return mesh;
 }
 update(solver){
  this.immersed.clear();
  for(const [p,m] of this.surfaces)if(!solver?.pockets.has(p)||!p.fill||!p.members.some(s=>s.drop&&!s.drop.held&&s.melt>0)){
   m.removeFromParent();m.geometry.dispose();m.material.uniforms.bubbleState.value.dispose();m.material.dispose();
   this.surfaces.delete(p);
  }
  for(const p of solver?.pockets??[]){
   if(!p.fill||!p.members.some(s=>s.drop&&!s.drop.held&&s.melt>0))continue;
   const mesh=this.surfaces.get(p)??this.create(p),g=mesh.geometry,u=mesh.material.uniforms;
   const count=p.g.cells.length*36;
   if(!g.attributes.position||g.attributes.position.array.length<count){
    g.dispose();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count),3).setUsage(THREE.DynamicDrawUsage));
   }
   const positions=g.attributes.position;
   g.setDrawRange(0,waterSection(p,positions.array));positions.needsUpdate=true;
   u.column.value=Math.max(.0001,p.level-p.g.bottom);
   u.upNormal.value.set(-(p.surface?.x??0),1,-(p.surface?.z??0)).normalize();
   const tex=u.bubbleState.value,point=new THREE.Vector3();
   // A newly merged chamber can temporarily exceed the per-source
   // limit. Grow the optical buffer without dropping surviving gas.
   if(tex.image.width<p.bubbles.length){
    tex.dispose();tex.image.width=p.bubbles.length;
    tex.image.data=new Float32Array(4*p.bubbles.length);
   }
   u.bubbleCount.value=p.bubbles.length;
   for(const [i,b] of p.bubbles.entries()){
    p.g.grid.world(point.copy(b.local)).toArray(tex.image.data,4*i);
    tex.image.data[4*i+3]=b.radius;
   }
   if(p.bubbles.length)tex.needsUpdate=true;
   for(const s of p.members)if(s.drop&&!s.drop.held&&s.melt>0)this.immersed.add(s.drop);
  }
 }
 hit(ray,limit){
  const point=new THREE.Vector3();
  for(const [p,m] of this.surfaces){
   const normal=m.material.uniforms.upNormal.value;
   const den=normal.dot(ray.direction);
   if(Math.abs(den)<1e-9)continue;
   const t=normal.y*(p.surfaceAt(ray.origin)-ray.origin.y)/den;
   if(t>0&&t<limit&&p.g.grid.at(ray.at(t,point))===p.g)return true;
  }
  return false;
 }
}
