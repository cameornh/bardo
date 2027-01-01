import {Color} from 'three';

// No new vertex attribute slot. Three 5-bit sRGB channels and two 4-bit
// roughness values fit exactly in a float. A plain vec3 hinge supplies
// +1 in w, so ordinary foliage keeps its existing diffuse response.
export function faceFinish(material){
 if(!material?.backColor)return 0;
 const rgb=new Color(material.backColor).convertLinearToSRGB().toArray();
 const quantize=(x,n)=>Math.round(n*Math.max(0,Math.min(1,x)));
 const [r,g,b]=rgb.map(v=>quantize(v,31));
 return -1-r-32*g-1024*b-32768*quantize(material.roughness,15)
  -524288*quantize(material.backRoughness??material.roughness,15);
}

// A seasonal lobe uses the other sign for the vector from its point
// of emergence. In 2 mm units each axis fits in one byte. Shrinking
// every centre towards the same tip keeps tepals and seeds together.
export function budOffset(center,origin){
 const q=n=>128+Math.round(500*n);
 return q(center.x-origin.x)+256*q(center.y-origin.y)+65536*q(center.z-origin.z);
}

// Start, end and relative width of each Gaussian along the blade.
// The high bit of the finish selects its distal half at fine detail.
export const leafBase=[.14,.724,1],leafTip=[.545,.923,.83],wholeLeaf=[.16,.86,1.18];
export const distalBit=2**23;
const leafUV=([a,b,w])=>`vec2(${(a+b)*.5}+${(b-a)*.54}*local.x,${w.toFixed(3)}*local.y)`;
export const bladeFrameGLSL=`
 if(leafAxis.w<0.){
  #if REED_LOD == 0
   vec2 uv=leafAxis.w<-${distalBit}.?${leafUV(leafTip)}:${leafUV(leafBase)};
  #else
   vec2 uv=${leafUV(wholeLeaf)};
  #endif
  vBrush=vec3(uv,-1.);
 }`;

// Limit density at the pointed ends in the blade frame. Both depth and
// colour see the same outline. Veins change pigment, never illumination.
export const bladeMarginGLSL=`
 if(vBrush.z<0.){
  float t=clamp(vBrush.x,0.,1.);
  float spread=4.*t*(1.-t);
  float margin=abs(vBrush.y)-1.55*spread*(.82+.35*t);
  r2+=12.*max(0.,margin+.07);
  if(vBrush.x<0.||vBrush.x>1.)discard;
 }else r2/=1.+.48*reedMark*vBrush.z;`;

export const veinGLSL=`
 if(vBrush.z<0.){
  float t=clamp(vBrush.x,0.,1.),side=abs(vBrush.y);
  float midrib=1.-smoothstep(.012,.065,side+.022*t);
  float fork=abs(fract(8.*(t-.13*side-.041*side*side)+.5)-.5);
  float network=1.-smoothstep(.013,.069,fork);
  float vein=(midrib+.16*network)*(1.-smoothstep(.6,1.,t));
  return color*exp2(vein*vec3(1.39,.86,.31)+reedMark*.21);
 }`;

export const leafFacesGLSL=`
 vec3 budVector(float code){
  return .002*(mod(floor(code/vec3(1.,256.,65536.)),256.)-128.);
 }
 // Look up the visible side after wind and placement. The
 // signed finish shares z with the thickness used earlier for projection.
 void exposedFace(float finish,bool upper,inout vec3 pigment,inout vec3 optics){
  float bits=-finish-1.;
  if(!upper){
   vec3 srgb=mod(floor(bits/vec3(1.,32.,1024.)),32.)/31.;
   pigment=mix(pow(srgb,vec3(2.2)),pigment,.12);
  }
  float rough=mod(floor(bits/(upper?32768.:524288.)),16.)/15.;
  optics.z=-max(.15,rough);
 }`;

// Keep the solar lobe narrow across a convex blade even with vertex
// lighting. Interpolate the difference between the local normal and the
// half vector in the blade's tangent plane, then evaluate at the pixel.
export const cuticleGLSL=`
  #if defined(REED_LIGHT_VERT) && REED_LOD < 2
   vCuticle=vec4(0.);
  #endif
  if(finish<0.){
   float r=-finish;
   float power=clamp(2./(r*r*r)-2.,3.,148.);
   float fresnel=.035+.965*pow(1.-clamp(dot(nFace,viewDir),0.,1.),5.);
   vec3 halfWay=normalize(sunD+viewDir);
   float nh=max(0.,dot(nFace,halfWay));
   float gain=fresnel*(power+2.)*.075*ndl;
   #if defined(REED_LIGHT_VERT) && REED_LOD < 2
    vec2 slopes=vec2(dot(halfWay,normalize(axis)),dot(halfWay,normalize(width)));
    vec2 curve=vec2(.19,.46)*local.xy*sign(dot(nFace,nW));
    vCuticle=vec4(slopes-curve,gain*sunOcc*(1.-hazeV)*smoothstep(.28,.68,nh),power);
    sunSpec=vec3(0.);
   #else
    sunSpec=sunColor*(gain*pow(nh,power));
   #endif
   lit+=env(reflect(-viewDir,nFace),r)*fresnel*(1.-r)*ao;
  }
  lit+=sunSpec*sunOcc;`;
