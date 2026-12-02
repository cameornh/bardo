// Mipmapped Gaussian brush marks travel in the surface's own coordinates.
export const coastalDustGLSL = /* glsl */`
 float sandDustCoverage(float heightAboveBed,float mark){
  float heavy=1.-smoothstep(.025,.155+.025*mark,heightAboveBed);
  float veil=1.-smoothstep(.070,.47+.065*mark,heightAboveBed);
  return clamp((.31*heavy+.69*veil)*(.92+.15*mark),0.,1.);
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
