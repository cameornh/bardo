import {aerialVeilGLSL} from './coastal-clouds.js';

// The transparency pass already holds foliage optical depth and its first hit.
// Work on that coverage before compositing over the intact water or terrain.
// All offsets and signed distances below are in render pixels.
export const foliageFinishGLSL=`
 ${aerialVeilGLSL}
 uniform float hazeDensity,patchBlend,detailDistance,pixelScale;
 uniform bool coastalResolveAir;
 uniform vec2 viewport;
 uniform mat4 inverseProjection;
 uniform vec3 marineHorizon,hazeColor,sunDirection,sunColor;

 float foliageZ(ivec2 p){
  float r=texelFetch(reedRange,p,0).r;
  #ifdef BYTE_LAYERS
   return projectionMatrix[3][2]/(2.*r-1.+projectionMatrix[2][2]);
  #else
   return 256.*r/max(.00001,1.-r);
  #endif
 }
 vec4 nearestBand(ivec2 p){
  return DENSITY(layer0,fine0);
 }
 float compatible(float a,float b,float reach){
  return 1.-smoothstep(reach,2.*reach,abs(a-b));
 }
 vec4 foliagePatch(ivec2 p,vec4 own,float bedZ,inout float depth){
  float reference=own.a>.004?depth:bedZ;
  float effect=patchBlend*smoothstep(9.,43.,reference/max(.25,detailDistance));
  if(effect<.01||bedZ>2.e6)return own;
  vec2 xy=gl_FragCoord.xy/max(.35,pixelScale);
  // Continuous distortion avoids imprinting a regular sampling cross.
  vec2 drift=vec2(sin(.18*xy.x+.24*xy.y)+.55*sin(.42*xy.y-.09*xy.x),
                  cos(.20*xy.x-.13*xy.y)+.6*sin(.31*xy.x+.18*xy.y));
  float radius=(2.8+2.7*effect)*pixelScale;
  ivec2 edge=textureSize(layer0,0)-1;
  float reach=clamp(.065*reference+.35,.4,12.);
  ivec2 shifted=clamp(p+ivec2(round(drift*radius*.55)),ivec2(0),edge);
  float strength=clamp(effect,0.,1.);
  vec4 moved=nearestBand(shifted);
  float shiftedZ=foliageZ(shifted);
  float displaced=compatible(reference,shiftedZ,reach);
  if(moved.a<.005){
   float b=texelFetch(baseDepth,shifted,0).r;
   float behind=projectionMatrix[3][2]/(2.*b-1.+projectionMatrix[2][2]);
   displaced=compatible(reference,behind,reach);
  }
  vec4 local=mix(own,moved,strength*displaced*.88);
  float localZ=moved.a>.01&&displaced>.5?shiftedZ:depth;
  float support=0.,best=0.,bestZ=localZ;
  vec4 donor=vec4(0.);
  for(int j=0;j<6;j++){
   float angle=float(j)*1.04719755+.52*drift.y;
   vec2 offset=radius*(vec2(cos(angle),sin(angle))+.2*drift);
   ivec2 q=clamp(p+ivec2(round(offset)),ivec2(0),edge);
   vec4 band=nearestBand(q);
   if(band.a<.01)continue;
   float z=foliageZ(q);
   // Distant plants never bleed across a nearer bank or rock.
   float gate=compatible(reference,z,reach)*smoothstep(-.04*reach,.22*reach,bedZ-z+.15*reach);
   float density=gate*(1.-exp(-band.a));
   support+=density;
   if(density>best){best=density;donor=band;bestZ=z;}
  }
  // Multiple occupied neighbours pull the contour through narrow gaps.
  // Isolated marks keep their own colour and the surrounding gaps stay open.
  float joined=strength*smoothstep(.7,2.7,support)*best;
  float added=(1.-exp(-donor.a))*joined*(1.-exp(-1.7*max(0.,donor.a-local.a)));
  local+=vec4(donor.rgb/max(.001,donor.a),1.)*added;
  depth=own.a>.01?depth:(added>.02?bestZ:localZ);
  return local;
 }
 vec3 foliageThroughAir(vec3 color,ivec2 p,float z){
  vec2 uv=(vec2(p)+.5)/viewport;
  vec4 v=inverseProjection*vec4(uv*2.-1.,0.,1.);
  vec3 direction=normalize(v.xyz);
  float meters=z/max(.001,-direction.z);
  vec3 ray=direction*mat3(viewMatrix);
  vec4 air=marinePath(cameraPosition*.001,ray,min(55.,meters*.001),marineHorizon,sunDirection,sunColor);
  return mix(color,hazeColor,aerialVeil(meters,hazeDensity))*air.a+air.rgb;
 }`;
