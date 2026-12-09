// A compact lobe around the direction back to the source. Rougher coatings
// spread the same return over a larger solid angle. Angles in radians.
// The capped gain leaves headroom for the studio tone mapper.
export const retroGLSL=`
#define STUDIO_RETRO
uniform vec4 studioHeadlamp;
uniform vec3 studioEyeOrigin;
float retroLobe(float alignment,float rough){
 float variance=.00072+.009*rough*rough;
 return exp2(-1.442695*max(0.,1.-alignment)/variance)*(.078/variance);
}
`;

// CPU reference for the angular response before pigment and tone mapping.
export function retroLobe(alignment,rough){
 const variance=.00072+.009*rough*rough;
 return Math.exp(-Math.max(0,1-alignment)/variance)*(.078/variance);
}
