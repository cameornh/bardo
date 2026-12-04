// Transform a unit-ball surface gradient by the inverse transpose of its three
// covariance axes. Only direction matters, so the cofactors avoid a division
// by a small determinant on thin feathers. Axes may be skew or left-handed.
export const coastalCovarianceFrame = /* glsl */`
 mat3 gaussianGradientFrame(mat3 axes){
  vec3 ab=cross(axes[0],axes[1]);
  return mat3(cross(axes[1],axes[2]),cross(axes[2],axes[0]),ab)
        *(dot(ab,axes[2])<0.?-1.:1.);
 }
 vec3 gaussianFront(mat3 gradients,vec3 toEye){
  vec3 local=toEye*gradients;
  return local*inversesqrt(max(dot(local,local),1.e-28));
 }
`;

// Mipmapped Gaussian brush marks travel in the surface's own coordinates.
export const windblownSandOpacity = 1 / 3;
export const coastalDustGLSL = /* glsl */`
 const float windblownSandOpacity = ${windblownSandOpacity};
 float sandDustCoverage(float heightAboveBed,float mark){
  float heavy=1.-smoothstep(.025,.155+.025*mark,heightAboveBed);
  float veil=1.-smoothstep(.070,.47+.065*mark,heightAboveBed);
  return windblownSandOpacity*clamp((.31*heavy+.69*veil)*(.92+.15*mark),0.,1.);
 }
 // Integral of 1-smoothstep. The difference of two samples gives the
 // coating averaged over the visible height interval of a coarse Gaussian.
 float dustIntegral(float h,float a,float b){
  float t=clamp((h-a)/(b-a),0.,1.);
  return min(h-a,0.)+(b-a)*t*(1.-t*t*(1.-.5*t));
 }
 float filteredSandDust(float h,float span,float mark){
  if(h-span>=.535)return 0.;
  if(span<.014)return sandDustCoverage(h,mark);
  float lo=max(0.,h-span),hi=max(lo+.001,h+span);
  float heavyTop=.155+.025*mark,veilTop=.47+.065*mark;
  float heavy=dustIntegral(hi,.025,heavyTop)-dustIntegral(lo,.025,heavyTop);
  float veil=dustIntegral(hi,.070,veilTop)-dustIntegral(lo,.070,veilTop);
  return windblownSandOpacity*clamp((.31*heavy+.69*veil)*(.92+.15*mark)/(hi-lo),0.,1.);
 }`;

export const coastalBrush = /* glsl */`
 uniform sampler2D grainMap;
 float coastalMark(vec2 uv){return texture2D(grainMap,uv).a*2.-1.;}
 vec3 coastalDye(vec3 color,float mark,float strength){
  return color*(1.+.60*strength*mark);
 }
 vec3 coastalPigment(vec3 color,vec2 uv,float strength){
  return coastalDye(color,coastalMark(uv),strength);
 }`;
