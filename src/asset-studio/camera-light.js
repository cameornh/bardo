// The emitter remains at the real eye during mirror and refraction captures.
// Extinction is per metre. The return path is handled by the sight medium.
export const cameraLightGLSL=`
 uniform vec4 lampMedium; // air extinction, surface height, water extinction, sea present
 float cameraCone(float alignment){
  return studioHeadlamp.w*smoothstep(.895,.978,alignment);
 }
 vec3 cameraIrradiance(vec3 p,vec3 n,vec3 v,float rough,out vec3 highlight,float retro,out vec3 returned){
  highlight=vec3(0.);returned=vec3(0.);
  if(studioHeadlamp.w<=0.)return vec3(0.);
  vec3 delta=studioEyeOrigin-p;
  float d=max(.001,length(delta));
  vec3 l=delta/d;
  float beam=cameraCone(dot(-l,studioHeadlamp.xyz))*max(0.,dot(n,l));
  if(beam<=0.)return vec3(0.);
  float below=clamp((lampMedium.y-min(studioEyeOrigin.y,p.y))/max(.0001,abs(delta.y)),0.,1.)*lampMedium.w;
  vec3 sigma=mix(vec3(lampMedium.x),vec3(.14,.036,.022)+lampMedium.z,below);
  vec3 flux=beam*exp(-sigma*d)/(1.+d*d);
  vec3 h=l+v;
  float exponent=mix(256.,3.,rough*rough);
  highlight=flux*pow(clamp(dot(n,h)/max(.0001,length(h)),0.,1.),exponent);
  if(retro>0.)returned=flux*retroLobe(dot(v,l),rough);
  return flux;
 }`;

export function lampAir(column,height){
 if(!column)return 0;
 const h=Math.max(0,(height-column.seaLevel)*.001);
 return .001*(column.haze*Math.exp(-h/1.15)+column.fog*Math.exp(-h/column.fogHeight));
}
