// Idealized stable-air wave crest. All lengths are km. Separate moist strata
// cross saturation at different heights. The crest stays fixed as air crosses it.
export function waveSaturation(liftM, humidity, temperatureC=5){
 const rh=Math.max(.01,Math.min(1,humidity));
 const gamma=Math.log(rh)+17.625*temperatureC/(243.04+temperatureC);
 const dewPoint=243.04*gamma/(17.625-gamma);
 const condensationM=125*Math.max(0,temperatureC-dewPoint);
 return Math.max(0,Math.min(1,(liftM-condensationM)/320));
}

// Across-crest radius, along-flow radius, half thickness, level, crest offset.
// These are illustrative dimensions of moist strata in the test sounding.
const strata=[
 [2.12,.91,.225,.46,.08],
 [1.75,.94,.235,.11,-.085],
 [1.33,.81,.215,-.21,-.18],
 [.87,.66,.20,-.51,-.22]
];
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export function waveDensity(x,y,z,saturation,erosion=0){
 if(saturation<=0)return 0;
 let margin=-10;
 for(const [a,b,h,level,offset] of strata){
  const u=(x-offset)/a,v=(z-.12*u)/b;
  const lift=.08*(1-u*u-v*v)+.036*u-.025*u*v;
  const w=(y-level-lift-erosion)/h;
  margin=Math.max(margin,saturation-u*u-v*v-w*w);
 }
 return saturation*smooth((margin+.04)/.32);
}

const num=x=>x.toFixed(5);
const layers=strata.map(([a,b,h,level,offset])=>
 'margin=max(margin,waveLayer(p,vec4('+[a,b,h,level].map(num).join(',')+'),'+num(offset)+'));').join('\n');
export const waveDensityGLSL=`
 float waveLayer(vec3 p,vec4 s,float offset){
  float u=(p.x-offset)/s.x,v=(p.z-.12*u)/s.y;
  float lift=.08*(1.-u*u-v*v)+.036*u-.025*u*v;
  float w=(p.y-s.w-lift)/s.z;
  return -u*u-v*v-w*w;
 }
 float waveMargin(vec3 p){
  float margin=-10.;
  ${layers}
  return margin;
 }
 float waveDensity(vec3 p,float saturation){
  return saturation*smoothstep(-.04,.28,saturation+waveMargin(p));
 }`;

export const waveOpticsGLSL=`
 uniform vec4 waveFrame; // crest XZ, long horizontal axis XZ
 uniform float waveSaturation;
 ${waveDensityGLSL}
 vec3 waveBasis(vec3 v){
  return vec3(dot(v.xz,waveFrame.zw),v.y,dot(v.xz,vec2(-waveFrame.w,waveFrame.z)));
 }
 // Intersect the finite crest before sampling. Rays through blue sky do no march.
 vec2 waveBounds(vec3 p,vec3 d){
  vec3 extent=vec3(2.45,.93,1.32);
  vec3 inv=mix(vec3(-1.),vec3(1.),step(vec3(0.),d))/max(abs(d),vec3(.00001));
  vec3 a=(-extent-p)*inv,b=(extent-p)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  return vec2(max(0.,max(max(lo.x,lo.y),lo.z)),min(min(hi.x,hi.y),hi.z));
 }
 vec4 waveRadiance(vec3 eye,vec3 ray,float limit,out float meanRange){
  meanRange=0.;
  vec3 origin=waveBasis(eye-vec3(waveFrame.x,1.90,waveFrame.y)),dir=waveBasis(ray);
  vec2 span=waveBounds(origin,dir);span.y=min(span.y,limit);
  if(span.y<=span.x || waveSaturation<=0.)return vec4(0.,0.,0.,1.);
  vec3 light=waveBasis(sunDirection);
  float ds=(span.y-span.x)/48.,transmission=1.;
  vec3 radiance=vec3(0.);
  vec3 drift=waveBasis(vec3(cloudDriftKm.x,0.,cloudDriftKm.y));
  for(int i=0;i<48;i++){
   float t=span.x+(float(i)+.5)*ds;
   vec3 p=origin+t*dir;
   // Condensation stays smooth in the body. Shear erodes exposed margins.
   vec3 air=p-drift;
   vec3 q=air*vec3(.78,1.4,1.15);
   vec3 noise=texture(cloudNoise,q).rgb-.5;
   float fringe=smoothstep(.25,1.72,abs(p.x))+.35*smoothstep(.23,.48,p.y);
   p.y-=(noise.r*.10+noise.g*.045+noise.b*.025)*(.45+fringe);
   p.xz+=noise.rg*.041;
   float rho=waveDensity(p,waveSaturation);
   // A small fraction of the liquid survives briefly past the crest.
   // Stretch the noise along the flow so the edge peels into filaments.
   if(rho<.55 && (p.z>.22 || p.y>.42)){
    float remnant=waveDensity(p-vec3(-.10,.18,.16),waveSaturation);
    vec2 streak=texture(cloudNoise,air*vec3(2.7,.82,.58)+noise.r*.16).gb;
    float moist=smoothstep(-.16,.17,noise.r+.09*p.z);
    rho=max(rho,remnant*moist*.62*smoothstep(.37,.64,.68*streak.x+.32*streak.y));
   }
   if(rho<.001)continue;
   float tau=0.,overhead=0.;
   for(int j=0;j<7;j++){
    float distance=(float(j)+.5)*.16;
    tau+=waveDensity(p+light*distance,waveSaturation)*.16;
    overhead+=waveDensity(p+vec3(0.,distance,0.),waveSaturation)*.16;
   }
   float beam=exp(-6.5*tau);
   float illumination=smoothstep(-.045,.11,sunDirection.y);
   // Thin lips receive lateral skylight even where the next layer shades
   // the direct beam. Estimate the orientation of the exposed condensate.
   vec3 stepKm=vec3(.025,0.,0.);
   float margin=waveMargin(p);
   vec3 slope=vec3(waveMargin(p+stepKm.xyy),waveMargin(p+stepKm.yxy),waveMargin(p+stepKm.yyx))-margin;
   float skyFacing=.5-.5*slope.y/max(length(slope),.0001);
   vec3 diffuse=skyHorizon*.15+skyZenith*.06+vec3(.13,.134,.14)*solarDaylight;
   diffuse+=solarDaylight*vec3(.36,.35,.34)*skyFacing+vec3(.20,.19,.18)*solarDaylight*exp(-2.7*overhead);
   vec3 lit=diffuse+sunColor*illumination*(.08+3.3*beam);
   float opacity=1.-exp(-8.6*ds*rho);
   radiance+=transmission*opacity*lit;
   meanRange+=transmission*opacity*t;
   transmission*=1.-opacity;
   if(transmission<.006)break;
  }
  meanRange/=max(.00001,1.-transmission);
  return vec4(radiance,transmission);
 }`;
