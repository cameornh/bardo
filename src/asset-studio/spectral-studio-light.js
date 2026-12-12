import {spectralGLSL} from './spectral-optics.js';

// Use the same visibility, cones and falloff as studioIrradiance. Only coated
// fragments evaluate a wavelength response for each incident direction.
export const studioSpectralGLSL=spectralGLSL+`
vec3 coatSurface(vec3 lit,vec2 coat,vec3 local,vec3 world,vec3 n,vec3 axis,float sunVis){
 vec3 eye=normalize(cameraPosition-world);
 vec3 sum=structuralLight(lit,coat,local,n,eye,sunDirection,sunColor*sunVis,axis);
 #ifdef STUDIO_RETRO
 // Directional environment radiance supplies the broad reflection from a
 // multilayer, including in shade. Direct sources still use their own directions.
 if(coat.x==3. || coat.x==5. || coat.x==7.){
  vec3 direction=reflect(-eye,n);
  vec3 R=finishSpectrum(int(coat.x),clamp(dot(n,eye),.005,1.),coat.y);
  sum+=.22*R*env(direction,0.);
 }
 if(studioHeadlamp.w>0.){
  vec3 delta=studioEyeOrigin-world,l=delta/max(.00001,length(delta)),highlight,returned;
  float nl=max(0.,dot(n,l));
  if(nl>.0001){
   vec3 flux=cameraIrradiance(world,n,eye,.2,highlight,0.,returned)/nl;
   sum+=structuralLight(vec3(0.),coat,local,n,eye,l,flux,axis);
  }
 }
 #ifndef STUDIO_DAYLIGHT_ONLY
 for(int i=0;i<studioLampColor.length();i++){
  if(i>=studioLampCount)break;
  vec3 delta=studioLampPosition[i].xyz-world;float d2=max(.0001,dot(delta,delta));
  vec3 l=delta*inversesqrt(d2);if(dot(n,l)<=0.)continue;
  vec4 aim=studioLampAim[i];float cone=dot(-l,aim.xyz),gain=1.;
  if(aim.w> -1.){
   if(cone<=aim.w)continue;
   gain=smoothstep(aim.w,aim.w+.22*(1.-aim.w),cone)*min(32.,2./(1.-aim.w));
  }
  vec3 flux=studioLampColor[i]*(gain*lampShadow(i,world,n)/(1.+d2/studioLampPosition[i].w));
  sum+=structuralLight(vec3(0.),coat,local,n,eye,l,flux,axis);
 }
 #endif
 #endif
 return sum;
}`;
