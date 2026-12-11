// Broad angular scales for a stylized twilight, in sine-of-elevation units.
// The observer sees the horizon dip with altitude. The sunlit portion of
// the scattering column retreats towards that horizon as the Sun descends.
const ramp=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
export function twilightProfile(sunY,altitudeKm,haze){
 const dip=Math.sqrt(2*Math.max(0,altitudeKm)/6371);
 const apparent=sunY+dip;
 const visible=ramp(-.16,-.055,apparent)*(1-ramp(.046,.19,apparent));
 const width=.047+.225*ramp(-.125,.045,apparent);
 const aerosol=ramp(.012,.061,haze)*Math.exp(-Math.max(0,altitudeKm)/1.15);
 const red=ramp(-.09,-.038,apparent)*(1-ramp(-.023,.047,apparent));
 return [visible,width,aerosol,red];
}

// Shared by direct and reflected sky through the cached marine radiance map.
// Overlapping, unbounded tails avoid hard contours at a fixed elevation.
export const twilightGLSL=`
 uniform vec4 twilightProfile;
 vec3 twilightAir(float up,float bearing,float angle2,float solarY){
  float width=twilightProfile.y;
  float aerosol=twilightProfile.z;
  float red=twilightProfile.w;
  float lift=up/width;
  float gold=exp(-lift*lift*.84);
  float rose=exp(-lift*lift*.27);
  float blue=1.-exp(-lift*lift*.72);
  float face=exp(-2.4*(1.-bearing));
  float late=1.-smoothstep(-.115,-.025,solarY);
  float veil=exp(-up*12.);
  vec3 amber=mix(vec3(.96,.39,.06),vec3(.96,.036,.005),max(red*(.65+.35*aerosol),aerosol*.69));
  amber*=1.-.58*aerosol*veil;
  vec3 upper=mix(vec3(.014,.091,.29),vec3(.001,.016,.063),late);
  vec3 purple=vec3(.34,.083,.16)*(.42+.58*red)*mix(vec3(1.),vec3(.68,.75,.52),aerosol*(1.-red));
  vec3 light=upper*blue+purple*rose*(1.-gold)+amber*gold*(.38+.62*face);
  // Near the solar limb forward scattering is warm even in humid air.
  light+=vec3(.85,.14,.019)*exp(-angle2*(32.-18.*aerosol))*(.25+.55*aerosol);
  return light;
 }`;
