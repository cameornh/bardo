// The final color comes from a perspective camera. Reconstruct the slant
// distance to its visible surface before reading the cumulative heat column.
import {thermalPathGLSL} from '../thermal-sightlines.js';

export const thermalFinishGLSL=`
 #ifdef HOT_AIR_FINISH
 ${thermalPathGLSL}
 uniform sampler2D heatDepth;
 uniform mat4 heatProjectionInverse,heatWorld;
 uniform float displayPixel;
 float hotSightline(vec2 uv){
  float depth=texture(heatDepth,uv).r;
  vec4 v=heatProjectionInverse*vec4(uv*2.-1.,depth*2.-1.,1.);
  vec3 ray=mat3(heatWorld)*normalize(v.xyz);
  float distance=length(v.xyz)/max(.000001,abs(v.w));
  return pathWarmth(pathColumns(ray),distance);
 }
 #endif`;

// Only compile the texture-reading variant for active heat. Cool and submerged
// scenes use the original passes. All distances refer to the same color frame.
export function bindHotSightline(mesh,paths,camera,depth,pixelRatio){
 const material=mesh.material,active=!!(paths&&depth);
 if(active!==!!material.defines.HOT_AIR_FINISH){
  if(active)material.defines.HOT_AIR_FINISH=1;else delete material.defines.HOT_AIR_FINISH;
  material.needsUpdate=true;
 }
 if(active){
  const u=material.uniforms;
  u.uThermalPaths??={};u.uThermalPaths.value=paths;
  u.heatDepth??={};u.heatDepth.value=depth;
  u.heatProjectionInverse??={};u.heatProjectionInverse.value=camera.projectionMatrixInverse;
  u.heatWorld??={};u.heatWorld.value=camera.matrixWorld;
  u.displayPixel??={};u.displayPixel.value=pixelRatio;
 }
}
