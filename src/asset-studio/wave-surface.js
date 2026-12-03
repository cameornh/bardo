import {OCEAN_SIZE as N,WAVE_BANDS} from './ocean.js';

// GLSL uses the CPU band's world-to-grid rotation and the same two bracketing
// fields. Keeping the band samplers static also works on WebGL 2 / ANGLE.
const bandGLSL=code=>WAVE_BANDS.map((b,i)=>{
 const c=Math.cos(b.angle),s=Math.sin(b.angle);
 const rotation='mat2('+[c,-s,s,c].map(v=>v.toFixed(9)).join(',')+')';
 return code(i,b,rotation);
}).join('\n');
const sampling=bandGLSL((i,b,r)=>`
 uniform sampler2D height${i};
 const mat2 rot${i}=${r};
 vec2 uv${i}(vec2 p){return (rot${i}*p)/${b.metres.toFixed(3)}+vec2(${(.5/N).toFixed(8)});}
`);
const heightSum=bandGLSL((i,b)=>`
  h=textureLod(height${i},uv${i}(p),max(0.,log2(max(1.,spacing*${(N/b.metres).toFixed(8)}))));
  y+=mix(dot(h.rg,unpack16),dot(h.ba,unpack16),bandMix[${i}])*12.-6.;`);
export const waveHeight=sampling+`
 uniform float seaLevel;
 uniform vec4 coastalWater;
 uniform vec3 bandMix;
 uniform vec4 rings[12];uniform float ringAttenuation[12];uniform int ringCount;
 const vec2 unpack16=vec2(65280.,255.)/65535.;
 float cwHash(ivec2 p){
  uint n=uint(p.x)*1597334677u ^ uint(p.y)*3812015801u;
  n=(n^(n>>16u))*2246822519u;
  return float((n^(n>>13u))>>8u)/16777216.;
 }
 float cwNoise(vec2 p){
  ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(cwHash(i),cwHash(i+ivec2(1,0)),f.x),
   mix(cwHash(i+ivec2(0,1)),cwHash(i+ivec2(1)),f.x),f.y);
 }
 float cwCoastCurve(float along){
  return 13.5*(cwNoise(vec2(along/128.+3.1,7.7))-.5)
   +5.2*(cwNoise(vec2(along/48.-1.7,19.3))-.5)
   +1.6*(cwNoise(vec2(along/19.+5.4,2.3))-.5);
 }
 float cwShoreDist(vec2 pos,vec2 surv){
  vec2 p=pos+surv;
  float along=dot(p,vec2(.906308,-.422618));
  float crossV=dot(p,vec2(.422618,.906308));
  return crossV-cwCoastCurve(along);
 }
 float surfaceHeight(vec2 p,float spacing){
  vec4 h;float y=0.;
  ${heightSum}
  float baseLevel=seaLevel;
  if(coastalWater.x>.5){
   float d=cwShoreDist(p,coastalWater.zw);
   float wf=max(.22,max(exp(-max(0.,d)/max(1.,coastalWater.y)),smoothstep(225.,265.,d)*.65));
   float tf=max(.74+.26*exp(-max(0.,d)/24.),smoothstep(225.,270.,d));
   baseLevel*=tf;y*=wf;
  }
  y+=baseLevel;
  for(int i=0;i<12;i++){if(i>=ringCount)break;vec4 r=rings[i];if(r.z<0.){vec2 d=p-r.xy;float h=max(0.,1.+dot(d,d)/r.z);y-=r.w*h*h;continue;}
   float d=length(p-r.xy),q=d-2.*r.z;
   y+=r.w*cos(6.*q)*exp(-3.*q*q-1.3*r.z-d*ringAttenuation[i])/(1.+spacing*spacing);
  }return y;
 }
 float elevation(vec2 p){return surfaceHeight(p,0.);}
`;
export const wave=waveHeight+bandGLSL(i=>'uniform sampler2D slope'+i+';')+`
 vec2 waterSlopeAtShore(vec2 p,float dShore){
  vec2 slope=vec2(0.);vec4 h;
  ${bandGLSL(i=>`h=texture2D(slope${i},uv${i}(p));slope+=transpose(rot${i})*((mix(h.xy,h.zw,bandMix[${i}])*255.-128.)/120.);`)}
  if(coastalWater.x>.5){
   float wf=max(.22,max(exp(-max(0.,dShore)/max(1.,coastalWater.y)),smoothstep(225.,265.,dShore)*.65));
   slope*=wf;
  }
  for(int i=0;i<12;i++){if(i>=ringCount)break;vec4 r=rings[i];vec2 dv=p-r.xy;
   if(r.z<0.){slope-=4.*r.w*dv*max(0.,1.+dot(dv,dv)/r.z)/r.z;continue;}
   float d=length(dv),q=d-2.*r.z;
   slope+=dv/max(.001,d)*r.w*exp(-3.*q*q-1.3*r.z-d*ringAttenuation[i])*(-6.*sin(6.*q)-(6.*q+ringAttenuation[i])*cos(6.*q));
  }return slope;
 }
 vec2 waterSlope(vec2 p){
  return waterSlopeAtShore(p,coastalWater.x>.5?cwShoreDist(p,coastalWater.zw):0.);
 }
`;
const surfaceClipBody=`
 uniform float clipFloor;uniform bool clipWaves;uniform vec2 clipHeights;
 bool belowReflector(vec3 p){
  if(!clipWaves)return p.y<clipFloor;
  // Coarse vertical rejection avoids texture lookups far from the wave zone.
  if(p.y<clipHeights.x-.012)return true;
  if(p.y>=clipHeights.y-.012)return false;
  return p.y<elevation(p.xz)-.012;
 }`;
export const reflectedSurfaceClip=waveHeight+surfaceClipBody;
export const waveCaustics=bandGLSL(i=>'uniform sampler2D slope'+i+';')+`
 vec2 waterSpectralSlopeAtShore(vec2 p,float dShore){
  vec2 slope=vec2(0.);vec4 h;
  ${bandGLSL(i=>`h=texture2D(slope${i},uv${i}(p));slope+=transpose(rot${i})*((mix(h.xy,h.zw,bandMix[${i}])*255.-128.)/120.);`)}
  if(coastalWater.x>.5){
   float wf=max(.22,max(exp(-max(0.,dShore)/max(1.,coastalWater.y)),smoothstep(225.,265.,dShore)*.65));
   slope*=wf;
  }
  return slope;
 }
 vec2 waterDisturbanceSlope(vec2 p){
  vec2 slope=vec2(0.);
  for(int i=0;i<12;i++){if(i>=ringCount)break;vec4 r=rings[i];vec2 dv=p-r.xy;
   if(r.z<0.){slope-=4.*r.w*dv*max(0.,1.+dot(dv,dv)/r.z)/r.z;continue;}
   float d=length(dv),q=d-2.*r.z;
   slope+=dv/max(.001,d)*r.w*exp(-3.*q*q-1.3*r.z-d*ringAttenuation[i])*(-6.*sin(6.*q)-(6.*q+ringAttenuation[i])*cos(6.*q));
  }
  return slope;
 }
 // Snell refraction Jacobian det(I + k * subDepth * D(waterSlope)) at the
 // sun-refracted surface point, coupling wave bands and surface ripples/scoops.
 float waterCausticIntensity(vec2 bedXZ,float dShore,float subDepth,vec3 sunD){
  vec2 refrXZ=sunD.xz/1.333;
  float refrY=sqrt(max(.08,1.-dot(refrXZ,refrXZ)));
  vec2 surfXZ=bedXZ+(refrXZ/refrY)*subDepth;
  float sShore=coastalWater.x>.5?cwShoreDist(surfXZ,coastalWater.zw):dShore;
  const float eW=.625;
  vec2 dSx=(waterSpectralSlopeAtShore(surfXZ+vec2(eW,0.),sShore)-waterSpectralSlopeAtShore(surfXZ-vec2(eW,0.),sShore))/(2.*eW);
  vec2 dSz=(waterSpectralSlopeAtShore(surfXZ+vec2(0.,eW),sShore)-waterSpectralSlopeAtShore(surfXZ-vec2(0.,eW),sShore))/(2.*eW);
  float aW=.25*4.2*min(subDepth,2.8)/refrY;
  float jxx=1.+aW*dSx.x,jxz=aW*dSz.x,jzx=aW*dSx.y,jzz=1.+aW*dSz.y;
  if(ringCount>0){
   const float eR=.06;
   vec2 dRx=(waterDisturbanceSlope(surfXZ+vec2(eR,0.))-waterDisturbanceSlope(surfXZ-vec2(eR,0.)))/(2.*eR);
   vec2 dRz=(waterDisturbanceSlope(surfXZ+vec2(0.,eR))-waterDisturbanceSlope(surfXZ-vec2(0.,eR)))/(2.*eR);
   float aR=.25*2.2*min(subDepth,2.)/refrY;
   jxx+=aR*dRx.x;jxz+=aR*dRz.x;jzx+=aR*dRx.y;jzz+=aR*dRz.y;
  }
  return clamp(1./max(.26,jxx*jzz-jxz*jzx),.52,2.65);
 }
`;
export function evaluateWaveCaustic(sea,x,z,subDepth,sunDir=[0,1,0]){
 if(!sea||!(subDepth>0))return 1;
 const sx=sunDir[0]??0,sy=sunDir[1]??1,sz=sunDir[2]??0;
 const sLen=Math.hypot(sx,sy,sz)||1;
 const rx=(sx/sLen)/1.333,rz=(sz/sLen)/1.333;
 const ry=Math.sqrt(Math.max(0.08,1-(rx*rx+rz*rz)));
 const px=x+(rx/ry)*subDepth,pz=z+(rz/ry)*subDepth;
 const hess=(fn,eps)=>{
  const f00=fn(px,pz),fxp=fn(px+eps,pz),fxm=fn(px-eps,pz),fzp=fn(px,pz+eps),fzm=fn(px,pz-eps);
  const fpp=fn(px+eps,pz+eps),fpm=fn(px+eps,pz-eps),fmp=fn(px-eps,pz+eps),fmm=fn(px-eps,pz-eps);
  return {xx:(fxp-2*f00+fxm)/(eps*eps),zz:(fzp-2*f00+fzm)/(eps*eps),xz:(fpp-fpm-fmp+fmm)/(4*eps*eps)};
 };
 const hW=hess((u,v)=>sea.bulk(u,v),0.625);
 const aW=0.25*4.2*Math.min(subDepth,2.8)/ry;
 let jxx=1+aW*hW.xx,jxz=aW*hW.xz,jzz=1+aW*hW.zz;
 if(sea.ripples?.length){
  const hR=hess((u,v)=>sea.baseHeight(u,v)-sea.bulk(u,v),0.06);
  const aR=0.25*2.2*Math.min(subDepth,2.0)/ry;
  jxx+=aR*hR.xx;jxz+=aR*hR.xz;jzz+=aR*hR.zz;
 }
 return Math.max(0.52,Math.min(2.65,1/Math.max(0.26,jxx*jzz-jxz*jxz)));
}
