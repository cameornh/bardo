import {DataTexture,FloatType,RGBAFormat,Vector2,LinearFilter} from 'three';
import {CELL} from './pools.js';

// Bound uploads to changed water. Pad with zero residuals for interpolation.
// The camera selects display data only. It never evicts simulated columns.
const N=256,margin=12;
export class PoolView{
 constructor(uniforms,renderer){
  this.linear=!!renderer?.extensions.has('OES_texture_float_linear');
  this.origin=new Vector2();this.map={value:null};
  Object.assign(uniforms,{poolMap:this.map,poolOrigin:{value:this.origin},poolActive:{value:false},poolLinear:{value:this.linear}});
  this.active=uniforms.poolActive;
  this.resize(16);
 }
 resize(n){
  this.tex?.dispose();
  this.tex=this.map.value=new DataTexture(new Float32Array(n*n*4),n,n,RGBAFormat,FloatType);
  if(this.linear)this.tex.magFilter=this.tex.minFilter=LinearFilter;
  this.tex.needsUpdate=true;
 }
 update(pools,eye,basins){
  if(!basins&&!pools?.cells.size&&!pools?.pores?.size){this.active.value=false;this.pools=null;return;}
  const i=Math.round(eye.x/CELL),j=Math.round(eye.z/CELL);
  if(this.basins===basins&&this.pools===pools&&this.revision===pools?.revision&&i===this.i&&j===this.j)return;
  this.i=i;this.j=j;this.basins=basins;this.pools=pools;this.revision=pools?.revision;
  const idle=basins?.visible(eye.x,eye.z,N*CELL*.5);
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  const visible=this.visible??=[];visible.length=0;
  for(const field of [idle,pools?.cells,pools?.pores])if(field)for(const c of field.values()){
   if(field===idle&&pools?.cells.has(c.k))continue;
   if(!c.bias&&!c.blend&&!c.stain&&c.foam<.001)continue;
   const x=c.x/CELL,z=c.z/CELL;
   if(Math.max(Math.abs(x-i),Math.abs(z-j))>=N/2-2)continue;
   visible.push(c);
   x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
  }
  this.active.value=visible.length>0;
  if(!visible.length)return;
  const side=Math.max(x1-x0,z1-z0)+3;
  let n=this.tex.image.width;
  if(side>n||side<=n/4){n=Math.max(16,2**Math.ceil(Math.log2(side)));if(n!==this.tex.image.width)this.resize(n);}
  x0--;z0--;this.origin.set(x0*CELL,z0*CELL);
  const data=this.tex.image.data;data.fill(0);
  for(const c of visible){
   const x=c.x/CELL,z=c.z/CELL,k=4*(x-x0+n*(z-z0));
   const edge=Math.min(1,(N/2-2-Math.max(Math.abs(x-i),Math.abs(z-j)))/margin);
   data[k+1]=Math.max(data[k+1],c.stain*edge);
   if(c.bias===undefined)continue;
   data[k]=c.bias*edge;
   data[k+2]=c.foam*c.weight*edge;data[k+3]=(idle?.get(c.k)===c?-1:c.blend)*edge;
  }
  this.tex.needsUpdate=true;
 }
}
export const poolField=`
uniform highp sampler2D poolMap;
uniform vec2 poolOrigin;
uniform bool poolActive,poolLinear;
vec4 poolAt(vec2 p){
 if(!poolActive)return vec4(0.);
 vec2 f=(p-poolOrigin)/${CELL},size=vec2(textureSize(poolMap,0));
 if(any(lessThan(f,vec2(0.)))||any(greaterThanEqual(f,size-1.)))return vec4(0.);
 if(poolLinear)return textureLod(poolMap,(f+.5)/size,0.);
 ivec2 i=ivec2(f);vec2 s=fract(f);
 return mix(mix(texelFetch(poolMap,i,0),texelFetch(poolMap,i+ivec2(1,0),0),s.x),
  mix(texelFetch(poolMap,i+ivec2(0,1),0),texelFetch(poolMap,i+ivec2(1),0),s.x),s.y);
}
`;
// Bind the same surface to the ordinary ocean, overturned sheet, terrain
// receiver and the GPU pass that refracts sunlight onto the edited bed.
export function coupleHeight(source){
 const header='float surfaceHeight(vec2 p,float spacing){';
 if(!source.includes(header)||source.includes('vec4 poolAt('))return source;
 // Differentiate the same interpolated height used for intersection.
 // For y = (1-a) H + b the missing terms are grad b - H grad a.
 // Sample half a cell each way to avoid a normal jump at every centre.
 // Keep short contact waves additive, after the background is replaced.
 const rings='for(int i=0;i<12;i++){if(i>=ringCount)break;vec4 r=rings[i];vec2 dv=p-r.xy;';
 return poolField+source.replace(header,'float openWaterHeight(vec2 p,float spacing){')
  .replace('y+=baseLevel;',`return y+baseLevel;
 }
 ${header}
  float y=openWaterHeight(p,spacing);
  vec4 pool=poolAt(p);
  // A crest above an inactive basin can overtop its sill.
  y=pool.a<0.?max(y,y*(1.+pool.a)+pool.r):y*(1.-pool.a)+pool.r;`)
  .replace(rings,`if(poolActive){
   vec2 m=poolAt(p).ra;
   if(m.x!=0.||m.y!=0.){
    vec2 stepXZ=vec2(${CELL*.5},0.);
    vec2 dx=poolAt(p+stepXZ).ra-poolAt(p-stepXZ).ra;
    vec2 dz=poolAt(p+stepXZ.yx).ra-poolAt(p-stepXZ.yx).ra;
    float h=m.y<0.||dx.y!=0.||dz.y!=0.?openWaterHeight(p,0.):0.;
    if(m.y>=0.||m.x> -h*m.y){
     slope=(1.-abs(m.y))*slope+
      (vec2(dx.x,dz.x)-h*vec2(dx.y,dz.y)*(m.y<0.?-1.:1.))/${CELL};
    }
   }
  }
  ${rings}`);
}
// Resolve the short waves inside a contact packet below the spacing of
// the ocean mesh. Use the same derivative when tracing refracted sunlight.
const contactSlope=`
 vec2 contactSlope(vec2 p){
  vec2 slope=vec2(0.);
  for(int i=0;i<12;i++){
   if(i>=ringCount)break;
   vec4 r=rings[i];if(r.z<0.)continue;
   vec2 d=p-r.xy;
   float l=length(d),q=l-1.38*r.z;
   if(abs(q)>.94||l<.005)continue;
   float gain=min(.31,5.2*r.w)*exp(-6.*q*q-1.7*r.z-l*ringAttenuation[i]);
   slope+=d/l*(gain*sin(23.*l-16.*r.z));
  }
  return slope;
 }
`;
export function coupleLight(mat){
 mat.vertexShader='uniform vec4 rings[12];uniform float ringAttenuation[12];uniform int ringCount;'+
  contactSlope+mat.vertexShader.replace('slope+=shoreRippleSlope(p,h.x);',
   'slope+=shoreRippleSlope(p,h.x)+contactSlope(p);');
 mat.needsUpdate=true;
}
export function coupleMaterial(mat,uniforms){
 Object.assign(mat.uniforms,uniforms);
 mat.vertexShader=coupleHeight(mat.vertexShader).replace('refineOcean(surface);',`refineOcean(surface);
    // The breaker folds the mesh after corner displacement. Reconcile
    // the folded sheet with the resolved column, including dry lee cells.
    float resolved=poolAt(referenceXZ).a;
    if(resolved>0.){
     surface=mix(surface,vec3(referenceXZ.x,surfaceHeight(referenceXZ,0.),referenceXZ.y),resolved);
     dxOffset*=1.-resolved;dzOffset*=1.-resolved;sheetDetail*=1.-resolved;
    }`);
 mat.fragmentShader=coupleHeight(mat.fragmentShader);
 if(!mat.fragmentShader.includes('vec4 poolAt('))mat.fragmentShader=poolField+mat.fragmentShader;
 if(mat.fragmentShader.includes('vec3 radiance=opticalSurface(surface,n,-1.,air);'))
  mat.fragmentShader=mat.fragmentShader.replace(/void main\s*\(/,contactSlope+'void main(');
 mat.fragmentShader=mat.fragmentShader
  .replace('float dark=max(0.,wash.x', 'wash.xy=max(wash.xy,poolAt(bedUV).gb);float dark=max(0.,wash.x')
  .replace('float tail=track.y','track.y=max(track.y,poolAt(surface.xz).b);float tail=track.y')
  .replace('vec3 radiance=opticalSurface(surface,n,-1.,air);',`
    vec2 extra=contactSlope(surface.xz)*(1.-smoothstep(.045,.16,span));
    n=normalize(n-vec3(extra.x,0.,extra.y)*n.y);
    vec3 radiance=opticalSurface(surface,n,-1.,air);`);
 mat.needsUpdate=true;
}
