// At a small physical radius the polynomial smooth minimum moves the edge
// by at most k/4 pixels. Only a narrow ring of neighbors can cover this sample.
// Estimate opposing patch boundaries locally in this regime. Larger radii
// still use the connected-component labels and complete contour search.
import {thermalFinishGLSL} from './thermal-finish.js';
export const subpixelPatchShader = thermalFinishGLSL+`
 uniform sampler2D image;
 uniform float radius,tolerance;
 uniform bool compare;
 out highp vec4 ink;
 const ivec2 ring[8]=ivec2[8](ivec2(-1,0),ivec2(0,-1),ivec2(1,0),ivec2(0,1),
   ivec2(-1,-1),ivec2(1,-1),ivec2(1,1),ivec2(-1,1));
 float difference(vec3 a,vec3 b){vec3 d=abs(a-b);return max(max(d.r,d.g),d.b);}
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),last=textureSize(image,0)-1;
  if(compare&&p.x<(last.x+1)/2)discard;
  vec4 source=texelFetch(image,p,0);
  vec3 pigment[8];bool foreign[8];int axial=0;
  for(int i=0;i<4;i++){
   pigment[i]=texelFetch(image,clamp(p+ring[i],ivec2(0),last),0).rgb;
   foreign[i]=difference(source.rgb,pigment[i])>tolerance;
   axial+=int(foreign[i]);
  }
  if(axial==0||axial==4)discard;
  for(int i=4;i<8;i++){
   pigment[i]=texelFetch(image,clamp(p+ring[i],ivec2(0),last),0).rgb;
   foreign[i]=difference(source.rgb,pigment[i])>tolerance;
  }
  float k=radius;
  #ifdef HOT_AIR_FINISH
   // The eight-neighbour approximation resolves deformations below a
   // pixel (the smooth-minimum displacement is at most k/4).
   k+=min(3.75-radius,2.5*displayPixel)*hotSightline(gl_FragCoord.xy/vec2(last+1));
  #endif
  float best=0.;vec3 nearest=source.rgb;
  for(int i=0;i<4;i++){
   if(!foreign[i])continue;
   for(int j=i+1;j<8;j++){
    if(!foreign[j]||dot(vec2(ring[i]),vec2(ring[j]))>0.)continue;
    if(difference(pigment[i],pigment[j])>tolerance)continue;
    // An adjacent pair sharing its outside corner is a single filled rim.
    // Keep straight contours and convex tips intact.
    if(j<4&&((j-i)%2)==1){
     ivec2 corner=clamp(p+ring[i]+ring[j],ivec2(0),last);
     if(difference(texelFetch(image,corner,0).rgb,source.rgb)<=tolerance)continue;
    }
    float d=j<4?.5:.70710678;
    float h=max(0.,1.-(d-.5)/k);
    float cover=smoothstep(0.,1.,.25*k*h*h);
    if(cover>best){best=cover;nearest=pigment[i];}
   }
  }
  if(best==0.)discard;
  ink=vec4(mix(source.rgb,nearest,best),source.a);
 }`;
