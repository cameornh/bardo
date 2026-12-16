import {DataTexture,FloatType,RGBAFormat,Vector2} from 'three';
import {CELL} from './pools.js';

// A sliding upload window only. Moving it never advances, drops or
// reinitializes a simulated column. Units are metres in world coordinates.
const N=256;
export class PoolView{
 constructor(uniforms){
  this.tex=new DataTexture(new Float32Array(N*N*4),N,N,RGBAFormat,FloatType);
  this.origin=new Vector2();this.tex.needsUpdate=true;
  Object.assign(uniforms,{poolMap:{value:this.tex},poolOrigin:{value:this.origin},poolActive:{value:false}});
  this.active=uniforms.poolActive;
 }
 update(pools,eye){
  this.active.value=!!pools?.cells.size;
  if(!this.active.value)return;
  const i=Math.round(eye.x/4)*4-N*CELL*.5,j=Math.round(eye.z/4)*4-N*CELL*.5;
  if(this.pools===pools&&this.revision===pools.revision&&this.origin.x===i&&this.origin.y===j)return;
  this.origin.set(i,j);this.pools=pools;this.revision=pools.revision;
  const data=this.tex.image.data;data.fill(0);
  for(const c of pools.cells.values()){
   const x=(c.x-i)/CELL,z=(c.z-j)/CELL;
   if(x<0||x>=N||z<0||z>=N)continue;
   const k=4*(x+N*z);
   data[k]=c.surface*c.weight;data[k+1]=c.wet*c.weight;
   data[k+2]=c.foam*c.weight;data[k+3]=c.weight;
  }
  this.tex.needsUpdate=true;
 }
}
export const poolField=`
uniform highp sampler2D poolMap;
uniform vec2 poolOrigin;
uniform bool poolActive;
vec4 poolAt(vec2 p){
 if(!poolActive)return vec4(0.);
 vec2 f=(p-poolOrigin)/${CELL};
 if(any(lessThan(f,vec2(0.)))||any(greaterThanEqual(f,vec2(${N-1}.))))return vec4(0.);
 ivec2 i=ivec2(f);vec2 s=fract(f);
 return mix(mix(texelFetch(poolMap,i,0),texelFetch(poolMap,i+ivec2(1,0),0),s.x),
  mix(texelFetch(poolMap,i+ivec2(0,1),0),texelFetch(poolMap,i+ivec2(1),0),s.x),s.y);
}
`;
// Bind the same surface to the ordinary ocean, overturned sheet, terrain
// receiver and the GPU pass that refracts sunlight onto the edited bed.
export function coupleHeight(source){
 if(!source.includes('float surfaceHeight(vec2 p,float spacing)'))return source;
 return poolField+source.replace('y+=baseLevel;',`y+=baseLevel;
  vec4 pool=poolAt(p);
  y=y*(1.-pool.a)+pool.r;`);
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
 mat.vertexShader=coupleHeight(mat.vertexShader);
 mat.fragmentShader=coupleHeight(mat.fragmentShader);
 if(!mat.fragmentShader.includes('vec4 poolAt('))mat.fragmentShader=poolField+mat.fragmentShader;
 if(mat.fragmentShader.includes('vec3 radiance=opticalSurface(surface,n,-1.,air);'))
  mat.fragmentShader=mat.fragmentShader.replace(/void main\s*\(/,contactSlope+'void main(');
 mat.fragmentShader=mat.fragmentShader
  .replace('float dark=wash.x', 'wash.xy=max(wash.xy,poolAt(bedUV).gb);float dark=wash.x')
  // Water held above the mean sea datum in a hollow is not a rising
  // breaker. Let local flux and trapped air supply its persistent bubbles.
  .replace('churn=front;', `vec4 localWash=poolAt(surface.xz);
    front*=1.-.93*localWash.a;
    churn=front;`)
  .replace('float tail=track.y', `
    track.y=mix(track.y,min(1.,.2*track.y+.85*localWash.b),localWash.a);
    rim*=mix(1.,.19+.67*localWash.b,localWash.a);
    float tail=track.y`)
  .replace('vec3 radiance=opticalSurface(surface,n,-1.,air);',`
    vec3 localNormal=cross(dFdx(surface),dFdy(surface));
    float poolCover=poolAt(surface.xz).a;
    if(poolCover>.01){
     if(dot(localNormal,localNormal)>1.e-16){
      localNormal=normalize(localNormal)*sign(localNormal.y);
      n=normalize(mix(n,localNormal,.66*poolCover));
     }
    }
    vec2 extra=contactSlope(surface.xz)*(1.-smoothstep(.045,.16,span));
    n=normalize(n-vec3(extra.x,0.,extra.y)*n.y);
    vec3 radiance=opticalSurface(surface,n,-1.,air);`);
 mat.needsUpdate=true;
}
