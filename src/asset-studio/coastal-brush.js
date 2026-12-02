// Mipmapped Gaussian brush marks travel in the surface's own coordinates.
export const coastalDustGLSL = /* glsl */`
 const float windblownSandOpacity = 2. / 3.;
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
  return color*exp2(mark*strength*vec3(.94,.79,.66));
 }
 vec3 coastalPigment(vec3 color,vec2 uv,float strength){
  return coastalDye(color,coastalMark(uv),strength);
 }`;
