// A homogeneous slab between two dielectrics. All lengths in metres,
// coefficients in 1/m. This CPU reference is also usable offscreen.
export function dielectric(cosine,ratio){
 const c=Math.min(1,Math.abs(cosine));
 if(ratio===1)return {reflection:0,cosine:c};
 const t=1-ratio*ratio*(1-c*c);
 if(t<=0)return {reflection:1,cosine:0};
 const u=Math.sqrt(t);
 return {reflection:.5*(((ratio*c-u)/(ratio*c+u))**2+((c-ratio*u)/(c+ratio*u))**2),cosine:u};
}

// Two counterpropagating diffuse fluxes (Kubelka–Munk). The fraction
// scattered into the opposite hemisphere is approximated by (1-g)/2.
// Resolve the unscattered paths separately, including repeated internal
// reflection. Any missing power is absorbed. Solve one band at a time.
export function volumeTransport(distance,absorption,scatter,g=0,entry=0,exit=0){
 const s=.5*(1-g)*scatter;
 const k=Math.sqrt(absorption*(absorption+2*s));
 const e=Math.exp(-k*distance);
 const q=k?-Math.expm1(-2*k*distance)/(2*k):distance;
 const inv=1/(.5*(1+e*e)+(absorption+s)*q);
 function escape(r,t){
  const back=1-exit*r;
  const returnPath=r+exit*t*t/back;
  const flux=(1-entry)/Math.max(1e-12,1-entry*returnPath);
  return [entry+(1-entry)*returnPath*flux,(1-exit)*t*flux/back];
 }
 const [R,T]=escape(s*q*inv,e*inv);
 const [reflection,direct]=escape(0,Math.exp(-distance*(absorption+scatter)));
 return {reflection,direct,front:R-reflection,rear:T-direct,absorbed:1-R-T};
}

export const transportGLSL=/* glsl */`
 // Relative index = incident / transmitted. Both Fresnel polarisations.
 float interfaceF(float c,float eta){
  if(eta==1.)return 0.;
  c=clamp(abs(c),0.,1.);
  float t=1.-eta*eta*(1.-c*c);
  if(t<=0.)return 1.;
  vec2 ab=vec2(eta*c,c),cd=vec2(1.,eta)*sqrt(t);
  vec2 f=(ab-cd)/(ab+cd);
  return .5*dot(f,f);
 }
 struct Transport {vec3 reflection,direct,front,rear;};
 void escapeSlab(vec3 r,vec3 t,vec3 entry,float exitF,out vec3 R,out vec3 T){
  vec3 back=max(vec3(.000001),1.-exitF*r);
  vec3 path=r+exitF*t*t/back;
  vec3 flux=(1.-entry)/max(vec3(.000001),1.-entry*path);
  R=entry+(1.-entry)*path*flux;
  T=(1.-exitF)*t*flux/back;
 }
 Transport transportSlab(float travel,vec3 a,vec3 scatter,float g,vec3 entry,float exitF){
  vec3 s=.5*(1.-g)*scatter;
  vec3 k=sqrt(a*(a+2.*s));
  vec3 e=exp(-k*travel);
  // Scale the hyperbolic functions by exp(-kL) to avoid overflow.
  // The series also covers zero absorption without a 0/0.
  vec3 q=mix((1.-e*e)/max(2.*k,vec3(1.e-12)),travel*(1.-k*travel),lessThan(k*travel,vec3(.0005)));
  vec3 inv=1./(.5*(1.+e*e)+(a+s)*q);
  vec3 R,T;
  Transport w;
  escapeSlab(s*q*inv,e*inv,entry,exitF,R,T);
  escapeSlab(vec3(0.),exp(-travel*(a+scatter)),entry,exitF,w.reflection,w.direct);
  w.front=max(vec3(0.),R-w.reflection);
  w.rear=max(vec3(0.),T-w.direct);
  return w;
 }
`;

// Diffuse source radiance at the two ends of a path. Use the local lamps,
// beam, reflected light and the directional environment on each side.
export const volumeLightGLSL=/* glsl */`
 vec3 volumeLight(vec3 p,vec3 n,vec3 view,float roughness,out vec3 spec){
  vec3 l=normalize(sunDirection);
  float sun=sampleSunShadow(p,n)*max(0.,dot(n,l));
  vec3 diffuse=env(n,1.)+studioIrradiance(p,n,view,roughness,spec)+sunColor*sun;
  if(bounceCount>0)diffuse+=focusedBounce(p,n);
  return diffuse;
 }
`;
