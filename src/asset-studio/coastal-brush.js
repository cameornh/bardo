// The alpha plane is the studio's mipmapped atlas of oriented pigment Gaussians.
// Coordinates follow the material along and across its fibres as the animal or plant bends.
export const coastalBrush = /* glsl */`
 uniform sampler2D grainMap;
 vec3 coastalPigment(vec3 color, vec2 uv, float strength) {
  float dab = texture2D(grainMap, uv).a * 2. - 1.;
  return color * exp2(dab * strength * vec3(.94,.79,.66));
 }`;
