// Mipmapped Gaussian brush marks travel in the surface's own coordinates.
export const coastalBrush = /* glsl */`
 uniform sampler2D grainMap;
 float coastalMark(vec2 uv){return texture2D(grainMap,uv).a*2.-1.;}
 vec3 coastalDye(vec3 color,float mark,float strength){
  return color*exp2(mark*strength*vec3(.94,.79,.66));
 }
 vec3 coastalPigment(vec3 color,vec2 uv,float strength){
  return coastalDye(color,coastalMark(uv),strength);
 }`;
