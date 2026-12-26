import {crepuscularFragment} from './crepuscular-rays.js';
import {waveOpticsGLSL} from './lenticular-cloud.js';
import {coastalParticleGLSL,coastalPhaseTexture,volcanicScattering} from './coastal-photometeor-optics.js';
import {photometeorGLSL,phaseTexture} from './photometeors.js';
import {DropletLight,dropletLightGLSL} from './droplet-illumination.js';
import {cloudLatitudeGLSL,curvedHeightGLSL,cloudPlaybackFragment} from './cloud-panorama.js';
import {twilightGLSL,twilightProfile} from './coastal-twilight.js';
import * as T from 'three';
import {FIELD_KM,FIELD_SIZE,moistureField} from './coastal-cloud-field.js';
import {greenFlash,solarContact,coastalAirColumn,makeCloudNoise,CLOUD_SIDE,CLOUD_PERIOD,CLOUD_VERTICAL_PERIOD,CLOUD_SHADOW_STEPS} from './coastal-air.js';

const period=CLOUD_PERIOD.toFixed(1);
const vert='varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const densityGLSL=`
 uniform highp sampler3D cloudNoise;
 uniform vec4 cloudLayer; // base, depth, convective fraction, cover
 uniform float cloudExtinction;
 uniform vec4 upperDecks; // middle and ice height (km), middle and ice cover
 uniform float sheetCoverage;
 float sheetFill(float cover){return sheetCoverage*.20*clamp((cover-.55)/.4,0.,1.);}
 float middleDeck(vec2 q){
  float n=.64*texture(cloudNoise,vec3(q.x,.25,q.x-q.y)).r+.36*texture(cloudNoise,vec3(2.*q.x+q.y,.57,q.y)).g;
  return upperDecks.z*smoothstep(.42,.74,n+sheetFill(upperDecks.z));
 }
 float iceVeil(vec2 q){
  float u=q.x+2.*q.y+.42*(texture(cloudNoise,vec3(q.x,.31,q.y)).r-.5);
  float n=.55*texture(cloudNoise,vec3(u,.73,q.y)).r+.30*texture(cloudNoise,vec3(u,.41,q.y)).g
          +.15*texture(cloudNoise,vec3(2.*u,.62,q.y)).b;
  n=mix(n,texture(cloudNoise,vec3(q.x,.17,q.y)).r,.28);
  return upperDecks.w*smoothstep(.44,.65,n+sheetFill(upperDecks.w));
 }
 float columnDensity(vec3 p,vec4 layer){
  float h=(p.y-layer.x)/layer.y;
  if(h<=0.||h>=1.||layer.w<=0.)return 0.;
  p/=vec3(${period},${CLOUD_VERTICAL_PERIOD.toFixed(1)},${period});
  float bank=texture(cloudNoise,vec3(p.x,1.7/${CLOUD_VERTICAL_PERIOD.toFixed(1)},p.z)).r;
  float lobes=texture(cloudNoise,p*vec3(2.,4.,2.)).g;
  float grain=texture(cloudNoise,p*vec3(5.,8.,5.)).b;
  float lift=smoothstep(.40,.79,bank);
  float top=.25+.42*bank+layer.z*(.57*lift+.37*(lobes-.5))+.18*(lobes-.5)+.115*(grain-.5);
  float scarcity=max(0.,1.-layer.w/.18);
  float mass=1.04*layer.w-.16*scarcity*scarcity+.87*bank+.45*lobes+.15*grain-1.23+layer.z*.28*(lift-.53);
  float bottom=.055+.15*(1.-bank)+layer.z*.16*(1.-lobes);
  return min(1.,10.*layer.w)*clamp(5.*mass,0.,1.)*clamp((h-bottom)*12.,0.,1.)*clamp((top-h)*10.,0.,1.);
  }
 float condensate(vec3 p){return columnDensity(p,cloudLayer);}`;

// World-space cloud shadows also determine in-scattering between the observer
// and the first visible surface. Air and cloud use separate optical depths.
export const cloudShadowGLSL=`
 #ifndef COASTAL_CLOUD_BEAM
 #define COASTAL_CLOUD_BEAM
 uniform vec4 cloudProjection; // light XZ / elevation, sea level (m), active
 uniform vec2 cloudDriftKm;
 uniform sampler2D marineShadow;
 float cloudSun(vec2 worldKm){return texture2D(marineShadow,(worldKm-cloudDriftKm)/${period}).r;}
 float cloudBeam(vec3 world){
  if(cloudProjection.w<.5)return 1.;
  vec2 foot=world.xz-(world.y-cloudProjection.z)*cloudProjection.xy;
  return cloudSun(foot*.001);
 }
 #endif
`;
// Above the marine layer, use one background veil for all surface materials.
export const aerialVeilGLSL=`
 float aerialVeil(float meters,float density){
  float slant=1.-exp(-.00020*max(1.,density)*meters);
  return mix(slant*smoothstep(60.,640.,cameraPosition.y),1.,smoothstep(4500.,9600.,meters));
 }
 float gaussianAerialVeil(float meters,float density){
  float local=1.-exp(-meters*.00028*max(1.,density));
  return mix(local,aerialVeil(meters,density),smoothstep(60.,640.,cameraPosition.y));
 }`;
export const airPathGLSL=`
 ${cloudShadowGLSL}
 uniform vec4 marineAir; // aerosol extinction, fog extinction, fog depth, sea level (m)
 vec4 marinePath(vec3 origin,vec3 ray,float distanceKm,vec3 horizon,vec3 sun,vec3 sunlight){
  vec3 scatter=vec3(0.);float trans=1.,last=0.;
  float forward=.12+.88*pow(max(0.,dot(ray,sun)),6.);
  float direct=smoothstep(-.012,.10,sun.y);
  for(int j=1;j<=6;j++){
   float f=float(j)/6.,end=distanceKm*f*f;
   vec3 p=origin+ray*((last+end)*.5);
   float h=max(0.,p.y-marineAir.w*.001);
   float ext=marineAir.x*exp(-h/1.15)+marineAir.y*exp(-h/marineAir.z);
   float stepT=exp(-ext*(end-last));
   float beam=cloudSun(p.xz-sun.xz*h/max(.065,sun.y))*direct;
   scatter+=trans*(1.-stepT)*(horizon*(.76+.12*beam)+sunlight*forward*.66*beam);
   trans*=stepT;last=end;
  }
  return vec4(scatter,trans);
 }`;

export const cloudSkyGLSL=`
 uniform sampler2D marineSky;
 ${cloudLatitudeGLSL}
 uniform vec2 marineSkyShift;
 uniform vec3 marineSun,moonDir;
 uniform float marineFlash;
 uniform vec4 moonParams;
   float skyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
   float skyNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),mix(skyHash(i+vec2(0,1)),skyHash(i+vec2(1,1)),f.x),f.y);
   }

 // The sun sets the direction of the bright limb. The lunar clock sets
 // the illuminated fraction even when the solar hour is edited manually.
 vec3 marineMoon(vec3 d,vec3 sky,vec3 stars,float roughness){
  if(d.y<=0.||moonDir.y<-.03)return stars;
  float mu=clamp(dot(d,moonDir),0.,1.);
  if(mu<.9)return stars;
  float night=moonParams.z;
  float lit=moonParams.x;
  vec3 halo=vec3(.36,.62,1.)*(.14*pow(mu,112.)+.42*pow(mu,740.))*night*lit;
  float disc=smoothstep(.99955,.99966,mu)*smoothstep(0.,.023,d.y);
  if(disc<=0.)return stars+halo;
  vec3 tangent=normalize(cross(abs(moonDir.x)>.95?vec3(0.,1.,0.):vec3(1.,0.,0.),moonDir));
  vec3 up=cross(moonDir,tangent);
  vec2 uv=vec2(dot(d,tangent),dot(d,up))/.0285;
  vec2 light=vec2(dot(marineSun,tangent),dot(marineSun,up));
  float rim=dot(uv,light)/max(.0001,length(light));
  float incidence=(2.*lit-1.)*sqrt(max(0.,1.-dot(uv,uv)))+2.*sqrt(max(0.,lit*(1.-lit)))*rim;
  float sunlight=smoothstep(-.065,.095,incidence)*smoothstep(0.,.005,lit);
  float mare=.82+.18*skyNoise(uv*6.5);
  float daylight=smoothstep(-.08,.18,marineSun.y);
  vec3 face=sky+halo+vec3(.82,.87,.96)*mare*mix(1.42,.57,daylight)*sunlight;
  return mix(stars+halo,face,disc*(1.-smoothstep(.12,.56,roughness)));
 }
 // Resolve the solar core separately from the coarser moving cloud map.
 // Its apparent brightness survives long after direct irradiance weakens.
 vec3 lowSunDisc(vec3 background,vec3 d,float roughness,float visibility,float pixel){
  // The final sliver is much smaller than the halo. Resolve the flattened
  // disc against the sea before applying glare or rough reflection.
  const float contact=${solarContact};
  if(d.y<0.)return background;
  vec3 refracted=vec3(0.);
  if(marineSun.y<.025){
   if(marineSun.y<contact && marineFlash<=0.)return background;
   float flash=marineFlash*smoothstep(.065,.32,visibility);
   float limb=mix((marineSun.y-contact)*.83,marineSun.y+.00386,smoothstep(-.006,.005,marineSun.y));
   if(limb<=0. && flash<=0.)return background;
   vec2 offset=d.xz-normalize(marineSun.xz);
   limb=mix(limb,.000044,flash);
   float width=.00465+.095*roughness*roughness;
   float height=.83*width;
   vec2 uv=vec2(length(offset)/width,(d.y-limb+.00386)/height);
   float edge=clamp(pixel/height,.055,.65);
   float disc=(1.-smoothstep(1.-edge,1.+edge,length(uv)))*smoothstep(0.,.00035,limb);
   float glow=.15*exp(-.16*dot(uv,uv))*smoothstep(0.,.005,limb);
   vec3 light=vec3(6.,1.92,.35)*(disc+glow)*(.00465/width);
   if(flash>0.){
    // A mirage widens the last green cusp vertically. Filter its footprint
    // at normal viewing distances so it survives between pixel centres.
    vec2 cusp=vec2(length(offset)/(.00155+.48*pixel),(d.y-.00028)/(.00048+.69*pixel));
    float arc=1.-smoothstep(.53,1.22,dot(cusp,cusp));
    // Replace the broadband aureole within the resolved limb.
    float coverage=arc*flash*(.00465/width);
    // The narrow green band outlasts the red limb. Suppress residual
    // sunset glare in the core while keeping the subpixel fringe soft.
    float core=smoothstep(0.,.65,coverage);
    background*=1.-mix(coverage,1.,core*.86);
    light=light*(1.-flash)*(1.-core)+vec3(.045,6.,.24)*coverage;
   }
   refracted=light*visibility;
   if(marineSun.y<.005)return background+refracted;
  }
  float low=smoothstep(-.006,.007,marineSun.y)*(1.-smoothstep(.055,.17,marineSun.y));
  if(low<=0.)return background;
  vec3 delta=d-marineSun;
  // Integrate unresolved ripples around the reflected direction. They
  // broaden the highlight along the water without moving the solar core.
  float width=.005+.095*roughness*roughness;
  float r2=dot(delta,delta)/(width*width);
  float core=(1.-smoothstep(.38,1.65,r2)+.27*exp(-.13*r2))*(.005/width);
  float streak=smoothstep(0.,.08,roughness)*exp(-2300.*dot(delta.xz,delta.xz)-540.*delta.y*delta.y);
  return background+mix(refracted,vec3(8.,3.3,.74)*low*visibility*(core+.62*streak),smoothstep(.005,.025,marineSun.y));
 }
 vec2 cloudDirection(vec3 d){
  d=normalize(d+vec3(marineSkyShift.x,0.,marineSkyShift.y)*max(0.,d.y));
  float longitude=atan(d.z,d.x)/6.2831853+.5;
  float latitude=cloudLatitude(asin(clamp(d.y,-1.,1.)));
  return vec2(longitude,latitude);
 }
 vec4 cloudSky(vec3 d){return textureLod(marineSky,cloudDirection(d),0.);}
 vec3 marineSkyRadiance(vec3 d,float roughness,vec3 horizon,vec3 zenith){
  vec3 clear=mix(horizon,zenith,pow(clamp(d.y,0.,1.),.48));
  float mip=log2(1.+96.*roughness*roughness);
  vec4 sky=textureLod(marineSky,cloudDirection(d),mip);
  return lowSunDisc(sky.rgb+sky.a*marineMoon(d,clear,clear,roughness),d,roughness,sky.a,0.);
 }`;
const shadowFragment=`varying vec2 coord;uniform vec3 sunDirection;${densityGLSL}
 void main(){
  float sy=max(.065,sunDirection.y),ds=cloudLayer.y/(float(${CLOUD_SHADOW_STEPS})*sy);
  float tau=0.;
  if(sunDirection.y>0.&&cloudLayer.w>0.)for(int i=0;i<${CLOUD_SHADOW_STEPS};i++){
   float h=cloudLayer.x+(float(i)+.5)*ds*sy;
   vec2 p=coord*${period}+h*sunDirection.xz/sy;
   tau+=condensate(vec3(p.x,h,p.y))*ds;
  }
  vec2 shift=sunDirection.xz/(sy*${period});
  float upper=sunDirection.y>0.?.63*middleDeck(coord+upperDecks.x*shift)+.68*iceVeil(coord+upperDecks.y*shift):0.;
  gl_FragColor=vec4(vec3(exp(-cloudExtinction*tau-upper/max(.13,sunDirection.y))),1.);
 }`;

export const sunDepthGLSL=` float sunDepth(vec3 p,vec3 lightDir){
  float len=min(4.,max(0.,cloudLayer.x+cloudLayer.y-p.y)/max(.13,lightDir.y));
  float a=condensate(p+lightDir*len*.06)*.15;
  float b=condensate(p+lightDir*len*.31)*.38;
  float c=condensate(p+lightDir*len*.76)*.47;
  return (a+b+c)*len*cloudExtinction;
 }
`;
const skyFragment=`varying vec2 coord;
 #ifdef ISLAND_PHOTOMETEORS
 ${photometeorGLSL}
 #ifdef SPECTRAL_BEAM
  ${dropletLightGLSL}
 #endif
 ${coastalParticleGLSL}
 uniform vec4 moonParams;uniform vec3 moonDir;
 uniform float rainOptics;
 #endif
 ${cloudLatitudeGLSL}
 ${curvedHeightGLSL}
 #ifdef ISLAND_TWILIGHT
 ${twilightGLSL}
 #endif
 uniform vec4 regionalWeather;
 uniform float solarDaylight;uniform vec3 solarDirection;
 uniform vec3 skyEyeKm,sunDirection,sunColor,skyHorizon,skyZenith;
 ${densityGLSL}
 ${airPathGLSL}
 #ifdef ISLAND_WAVE_STUDY
 ${waveOpticsGLSL}
 #endif
 // Positive intersection with a locally curved layer (Earth radius in km).
 float layerExit(float dh,float dy){return 2.*max(0.,dh)/(sqrt(max(0.,dy*dy+2.*max(dh,0.)/6371.))+dy+.000001);}
${sunDepthGLSL}
 // Horizon depression increases with altitude. The horizontal term lets a
 // distant bank on the sunward side stay illuminated after the local sunset.
 vec3 grazingSun(float height,vec2 offset){
  float apparent=solarDirection.y+dot(solarDirection.xz,offset)/6371.+sqrt(2.*max(0.,height)/6371.);
  float visible=smoothstep(-.005,.010,apparent);
  float reddening=exp(-13.*max(0.,apparent));
  return visible*mix(vec3(.71,.68,.66),vec3(.69,.16,.045),reddening);
 }
 // Sample the weather surrounding the station along each azimuth. Only
 // the spatial anomaly grows with distance. The station owns local cover.
 uniform sampler2D humidityMap;
 vec4 weatherColumn(vec2 world,vec2 advected,float range){
  float regional=smoothstep(24.,74.,range);
  if(regional<=0.)return cloudLayer;
  float track=regionalWeather.y,radius=regionalWeather.z;
  float offset=radius>0.?length(world-vec2(.52992,.84805)*track)-radius
                         :dot(world,vec2(.422618,.906308))+track;
  float storm=regionalWeather.w*exp(-.014*offset*offset);
  float moisture=texture2D(humidityMap,advected/${FIELD_KM.toFixed(1)}+.5/${FIELD_SIZE.toFixed(1)}).r;
  float lift=smoothstep(.48,.86,moisture)*regionalWeather.x;
  float cover=clamp(cloudLayer.w+regionalWeather.x*(moisture-.49)*1.65+.58*storm,0.,1.);
  float base=mix(cloudLayer.x,.32,clamp(.77*lift+.64*storm,0.,1.));
  float depth=cloudLayer.y+lift*(.6+1.2*cloudLayer.z)+2.6*storm;
  return mix(cloudLayer,vec4(base,depth,min(1.,cloudLayer.z+.36*lift+.4*storm),cover),regional);
 }
 void main(){
  float az=(coord.x-.5)*6.2831853,el=cloudElevation(coord.y);
  vec3 ray=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
  float up=max(0.,ray.y);
  vec3 eye=skyEyeKm;eye.y-=marineAir.w*.001;
  float start=layerExit(cloudLayer.x-eye.y,ray.y);
  float end=min(24.,layerExit(cloudLayer.x+cloudLayer.y-eye.y,ray.y));
  float groundRange=ray.y<0.?surfaceRange(eye.y,ray.y,0.):1.e6;
  if(ray.y<0.){
   // Conservative bounds include the 45 m of curvature within 24 km.
   start=max(0.,(eye.y-cloudLayer.x-cloudLayer.y)/(-ray.y));
   end=min(min(24.,groundRange),max(0.,(eye.y+.046-cloudLayer.x)/(-ray.y)));
  }
  vec3 sum=vec3(0.);float trans=1.,airEnd=0.,hitMass=0.;
  #ifdef ISLAND_PHOTOMETEORS
   float solarDot=dot(ray,solarDirection);
   // A liquid bank behind the observer's shadow can return a glory.
   // Only intercepted, sunlit cloud contributes as the ray marches.
   bool gloryPath=solarDot<-.975 && solarDirection.y>0. && eye.y>cloudLayer.x;
   vec3 gloryPhase=gloryPath?glorySpectrum(ray,solarDirection,9.+2.*cloudLayer.z):vec3(0.);
  #endif
  float light=smoothstep(-.075,.15,sunDirection.y);
  float mu=dot(ray,sunDirection);
  // At night the surface illuminant tracks the moon, including phase and elevation.
  float lunar=(1.-smoothstep(-.09,0.,solarDirection.y))*smoothstep(0.,.10,sunDirection.y)*clamp(sunColor.b/.04,0.,1.);
  #ifdef ISLAND_TWILIGHT
   // The ground key switches to the moon at sunset. The sun still
   // illuminates higher layers, so keep its phase function continuous.
   float solarMu=dot(ray,solarDirection);
   float moonMu=mu;
   mu=mix(mu,solarMu,smoothstep(-.12,-.005,solarDirection.y));
   float corona=lunar*exp(-64.*max(0.,1.-moonMu));
  #else
  float corona=lunar*exp(-64.*max(0.,1.-mu));
  #endif
  #ifdef ISLAND_PHOTOMETEORS
   corona*=1.-.80*smoothstep(.15,.75,upperDecks.z);
  #endif
  vec3 silver=vec3(.29,.53,.94)*corona;
  float solarBand=(solarDirection.y+.026)/.083;
  float dusk=exp(-solarBand*solarBand);
  float sunward=pow(max(0.,dot(ray.xz,solarDirection.xz)),3.);
  // The lower atmosphere goes into shadow before the upper decks.
  float afterglow=smoothstep(-.065,.004,solarDirection.y)*(1.-smoothstep(.046,.18,solarDirection.y));
  float opening=1.-smoothstep(.68,.99,cloudLayer.w);
  float warm=afterglow*sunward*(.35+.65*opening);
  // Project sight lines across the same low banks along parallel solar
  // rays. The apparent fan is perspective, with no angular stripe texture.
  float shaft=0.;
  float moist=smoothstep(.014,.066,marineAir.x);
  if(warm>.001 && cloudLayer.w>.001){
   vec3 lateral=ray-solarDirection*dot(ray,solarDirection);
   for(int i=0;i<4;i++){
    float reach=6.+float(i)*4.;
    float height=cloudLayer.x+cloudLayer.y*(.23+.08*float(i));
    float rise=height-eye.y-reach*solarDirection.y-reach*reach/12742.;
    float t=rise/max(.012,lateral.y);
    vec3 q=eye+reach*solarDirection+lateral*clamp(t,0.,reach);
    q.xz-=cloudDriftKm;
    q.y+=reach*reach/12742.;
    shaft+=condensate(q)*smoothstep(0.,.04,lateral.y)*(1.-smoothstep(.78,1.,t/reach));
   }
  }
  #ifdef ISLAND_TWILIGHT
   // Project the same distant banks onto the aerosol column. At low
   // elevations a long shadow can reach across an otherwise clear shore.
   if(warm>.015&&regionalWeather.x>.01&&eye.y<cloudLayer.x){
    vec3 lateral=ray-solarDirection*dot(ray,solarDirection);
    for(int i=0;i<3;i++){
     float r=36.+float(i)*12.;
     vec2 centre=eye.xz+r*solarDirection.xz;
     vec4 layer=weatherColumn(centre,centre-cloudDriftKm,r);
     float rise=layer.x+.43*layer.y-eye.y-r*solarDirection.y-r*r/12742.;
     float t=rise/max(.005,lateral.y);
     vec2 q=centre+lateral.xz*clamp(t,0.,r)-cloudDriftKm;
     float h=eye.y+r*solarDirection.y+r*r/12742.+lateral.y*clamp(t,0.,r);
     float rho=columnDensity(vec3(q.x*.39,h,q.y*.39),layer);
     shaft+=rho*smoothstep(.002,.03,lateral.y)*smoothstep(0.,.5,t)*(1.-smoothstep(.62,1.,t/r));
    }
   }
  #endif
  float shade=warm*(.25+.55*moist)*(1.-exp(-1.1*shaft));
  float ember=(1.-smoothstep(.0,.085,solarDirection.y))*(.34+.66*moist);
  // Earth's shadow climbs opposite the sun. The sunlit aerosol belt
  // above it spreads laterally, then fades as the upper air goes dark.
  float clearDusk=opening*smoothstep(-.095,-.038,solarDirection.y)
    *(1.-smoothstep(-.01,.082,solarDirection.y))/(1.+marineAir.y);
  float bearing=dot(ray.xz,solarDirection.xz);
  float lateralGlow=clearDusk*(1.-smoothstep(-.25,.82,bearing));
  float shadowHeight=max(0.,-solarDirection.y)*1.32;
  float litAir=smoothstep(shadowHeight-.035,shadowHeight+.065,ray.y);
  float belt=(ray.y-shadowHeight-.13)/(.34+.22*moist);
  vec3 rose=mix(vec3(.27,.12,.16),vec3(.91,.32,.18),litAir);
  rose=mix(rose,vec3(.73,.34,.405),smoothstep(.12,.4,ray.y));
  float hazeRange=1./max(.016,marineAir.x);
  float seam=exp(-10.*up)*sunward;
  vec3 glow=dusk*seam*vec3(.65,.095,.025);
  vec3 airColor=mix(skyHorizon,skyZenith*.72+vec3(.008,.012,.032),dusk);
  vec3 separation=ray-solarDirection;
  float angle2=dot(separation,separation);
  float forwardGlow=exp(-65.*angle2);
  float aureole=exp(-95.*angle2)+2.1*exp(-1050.*angle2);
  #ifdef ISLAND_PHOTOMETEORS
   // Direct forward glare retreats with the visible disc. Twilight still
   // illuminates the high air after the last refracted solar image sets.
   aureole*=mix(.035,1.,smoothstep(-.0145,.024,solarDirection.y));
  #endif
  vec3 lowAir=mix(vec3(.125,.062,.137),vec3(.49,.105,.037),exp(-76.*angle2));
  vec3 beamColor=mix(vec3(1.,.61,.24),vec3(1.,.14,.026),ember);
  airColor=mix(airColor,mix(lowAir,beamColor*.59,exp(-6.*up)*(.18+.77*forwardGlow)),warm);
  airColor=(airColor+warm*forwardGlow*vec3(.48,.055,.006))*(1.-shade);
  airColor=mix(airColor,rose,lateralGlow);
  #ifdef ISLAND_TWILIGHT
   float sunSide=exp(-1.62*(1.-bearing));
   float above=smoothstep(cloudLayer.x,cloudLayer.x+cloudLayer.y,eye.y);
   float colorWeight=twilightProfile.x*sunSide*mix(opening,1.,above)/(1.+marineAir.y);
   float highDusk=above*twilightProfile.x*(1.-smoothstep(-.085,.01,solarDirection.y));
   vec3 columnLight=twilightAir(up,bearing,angle2,solarDirection.y);
   float clearPath=exp(-4.*cloudLayer.w);
   // Above the marine layer the short path through haze leaves a deep
   // blue sky. The long slant path still carries a narrow warm horizon.
   float highGlow=exp(-ray.y*ray.y*170.);
   vec3 highSky=mix(vec3(.001,.009,.047),vec3(.008,.12,.35),exp(-4.5*up));
   columnLight=mix(columnLight,highSky+vec3(1.45,.68,.16)*highGlow,highDusk);
   airColor=mix(airColor,columnLight*(1.-shade),colorWeight*(.16+.72*clearPath));
  #endif
  // Residual twilight through the long, damp marine air column. Keep
  // this behind the low banks and let it die away at astronomical night.
  float lowLight=lunar*opening*smoothstep(-.30,-.13,solarDirection.y)
                *(.35+.65*moist)*exp(-3.2*up)*(.32+.68*max(0.,mu));
  vec3 amber=lowLight*vec3(.25,.132,.023);
  airColor+=amber;
  // Broad multiple scattering in the interior and a narrow forward silver lining.
  float phase=.58+.17*(1.+mu*mu)+.16/pow(max(.095,1.49-1.4*mu),1.15);
  if(cloudLayer.w>0.&&end>start){
   float ds=(end-start)/36.;
   for(int i=0;i<36;i++){
    float t=start+(float(i)+.5)*ds;
    vec3 p=eye+ray*t;p.y+=t*t/12742.;p.xz-=cloudDriftKm;
    float rho=condensate(p);
    // Fade repeated banks into haze as the view crosses multiple weather
    // cells. A second, broader scale breaks up distant lines of fair cumulus.
    if(t>9. && rho>.0003){
     float regional=texture(cloudNoise,vec3(p.x*.029,.38,p.z*.029)).r;
     float farBank=smoothstep(9.,29.,t)*(1.-smoothstep(.46,.86,cloudLayer.w));
     rho*=mix(1.,smoothstep(.35,.76,regional)*exp(-.044*(t-9.)),farBank);
    }
    if(rho>.0003){
     // Beyond the haze range, distant repeated banks merge into
     // the air column. Fade density before integrating optical depth.
     float resolved=1.-smoothstep(.32,1.,t/hazeRange);
     float frac=1.-exp(-ds*cloudExtinction*rho*mix(1.,resolved,afterglow*opening));
     float tau=sunDepth(p,mix(sunDirection,solarDirection,dusk));
     vec3 diffuse=skyHorizon*(.29+.36*exp(-.31*tau))+skyZenith*.17+solarDaylight*vec3(.25,.26,.28)*exp(-.24*tau);
     float openSky=exp(-.53*cloudExtinction*rho*max(0.,cloudLayer.x+.82*cloudLayer.y-p.y));
     vec3 twilightAmbient=(skyZenith+vec3(.014,.022,.066))*(.13+.62*openSky);
     #ifdef ISLAND_TWILIGHT
      // A shaded low bank receives a larger fraction of its light from
      // the blue hemisphere. The white sunlit edge keeps the direct beam.
      float skylight=(1.-exp(-.49*tau))*(1.-.53*openSky);
      diffuse=mix(diffuse,skyZenith*.48+skyHorizon*.35,skylight*.57);
     #endif
     diffuse=mix(diffuse,twilightAmbient,dusk);
     vec3 direct=sunColor*light+dusk*grazingSun(p.y,ray.xz*t);
     vec3 irradiance=diffuse+direct*(phase*exp(-tau)+.23*exp(-.35*tau));
     irradiance+=silver*exp(-1.3*tau)+amber*vec3(.16,.08,.22)*openSky;
     float crown=smoothstep(.12,.85,(p.y-cloudLayer.x)/cloudLayer.y);
     vec3 bankLight=mix(vec3(.088,.059,.141),vec3(.32,.19,.275),.49*openSky+.51*crown);
     float rim=exp(-.78*tau)*smoothstep(-.024,.012,solarDirection.y+.016*crown);
     vec3 bank=mix(bankLight*.44,beamColor*(.35+.42*crown),rim);
     irradiance=mix(irradiance,bank+.19*irradiance,warm*.94);
     #ifdef ISLAND_PHOTOMETEORS
      if(gloryPath)irradiance+=.85*gloryPhase*sunColor*exp(-tau);
     #endif
     sum+=trans*frac*irradiance;
     airEnd+=t*trans*frac;hitMass+=trans*frac;
     trans*=1.-frac;if(trans<.008)break;
    }
   }
  }
  // Continue the same volume beyond the fine march. Fixed world ranges
  // keep adjacent rays coherent. A cloud at 100 km loses 785 m of apparent
  // height to curvature, so the sea naturally hides its lower portion.
  float bankShadow=0.;
  if(max(cloudLayer.w,max(regionalWeather.x,regionalWeather.w))>.001 && trans>.008){
   // When looking down across the deck, place samples within the curved
   // weather layer. Fixed kilometre steps can miss a whole bank between
   // two samples and paint parallel empty strips across the view.
   float weatherReach=150.+min(350.,sqrt(12742.*max(eye.y,0.)));
   float baseLo=min(cloudLayer.x,.32);
   float topHi=cloudLayer.x+cloudLayer.y+regionalWeather.x*1.8+2.6*regionalWeather.w;
   vec2 band=curvedBand(eye.y,ray.y,baseLo,topHi,24.,min(weatherReach,groundRange));
   for(int i=0;i<28;i++){
    float ds=2.1+.18*float(i);
    float r=24.+float(i)*(2.01+.09*float(i))+.5*ds;
    if(cloudBelow>.001){
     if(band.y<=band.x)break;
     float u=float(i)/28.,v=(float(i)+1.)/28.;
     float a=mix(band.x,band.y,u*(.55+.45*u)),b=mix(band.x,band.y,v*(.55+.45*v));
     r=mix(r,.5*(a+b),cloudBelow);ds=mix(ds,b-a,cloudBelow);
    }
    float h=eye.y+r*ray.y+r*r/12742.;
    if(r>=groundRange||(h>cloudLayer.x+cloudLayer.y+4.5&&ray.y+r/6371.>=0.))break;
    vec2 world=eye.xz+ray.xz*r,q=world-cloudDriftKm;
    vec4 layer=weatherColumn(world,q,r);
    if(h<layer.x||h>layer.x+layer.y||layer.w<.001)continue;
    vec3 p=vec3(q.x,h,q.y);
    // Resolve broad updrafts as the ray spacing outgrows small lobes.
    // Both frequencies travel with the same parcel of air.
    float broad=smoothstep(24.,63.,r);
    float rho=columnDensity(vec3(.39*q.x,h,.39*q.y),layer);
    if(broad<1.)rho=mix(columnDensity(p,layer),rho,broad);
    rho*=mix(mix(.23,1.,cloudBelow),1.,smoothstep(24.,45.,r));
    float crown=clamp((h-layer.x)/layer.y,0.,1.);
    float coarse=cloudBelow*smoothstep(32.,110.,r);
    float banks=texture(cloudNoise,vec3(q.x*.021,.31,q.y*.021)).r;
    float unresolved=smoothstep(.08,.25,crown)*(1.-smoothstep(.45,.86,crown))
                     *smoothstep(.45,.96,layer.w*.75+banks*.55);
    rho=mix(rho,unresolved,coarse);
    if(rho<.001)continue;
    float tau=cloudExtinction*rho*min(1.8,layer.y*(1.-crown));
    float depthStep=mix(min(ds,1.4),ds,cloudBelow);
    float lastRange=mix(150.,weatherReach,cloudBelow);
    float opacity=(1.-exp(-cloudExtinction*rho*depthStep))*(1.-smoothstep(lastRange*(112./150.),lastRange,r));
    float rim=crown*crown*exp(-tau);
    vec3 lit=skyHorizon*(.33+.32*crown)+skyZenith*.12+sunColor*light*(.14+.82*rim);
    vec3 shadow=mix(skyZenith*.28,vec3(.068,.031,.092),sunward*.68);
    lit=mix(lit,shadow+grazingSun(h,ray.xz*r)*beamColor*(.11+1.55*rim),dusk);
    bankShadow+=trans*opacity*(1.-rim);
    sum+=trans*opacity*lit;
    airEnd+=r*trans*opacity;hitMass+=trans*opacity;
    trans*=1.-opacity;
    if(trans<.008)break;
   }
  }
  #ifdef ISLAND_WAVE_STUDY
   float waveRange;
   vec4 lens=waveRadiance(eye,ray,groundRange,waveRange);
   float intercepted=trans*(1.-lens.a);
   airEnd+=waveRange*intercepted;hitMass+=intercepted;
   sum+=trans*lens.rgb;trans*=lens.a;
  #endif
  // The two thinner decks sit behind the convective volume. At a grazing
  // angle their long optical paths resolve into layered banks on the horizon.
  for(int deck=0;deck<2;deck++){
   if(trans<.008)break;
   float h=deck==0?upperDecks.x:upperDecks.y;
   float width=deck==0?.28:.44;
   float sense=ray.y<0.?-1.:1.;
   float remaining=clamp(.5+sense*(h-eye.y)/width,0.,1.);
   float dist=layerExit(remaining<1.?.5*width*remaining:h-eye.y,ray.y);
   float deckPath=remaining/max(.11,abs(ray.y));
   if(cloudBelow>0. && ray.y<=0.){
    vec2 span=curvedBand(eye.y,ray.y,h-.5*width,h+.5*width,0.,min(groundRange,550.));
    if(span.y<=span.x)continue;
    dist=.5*(span.x+span.y);
    deckPath=min(9.1,(span.y-span.x)/width);
   }else if(remaining<=0.||dist>=groundRange)continue;
   vec2 q=(eye.xz+ray.xz*dist-cloudDriftKm)/${period};
   float amount=deck==0?.63*middleDeck(q):.68*iceVeil(q);
   float opacity=1.-exp(-amount*deckPath);
   // Distant layers lose contrast through the intervening air.
   opacity*=exp(-dist*(.003+.15*marineAir.x));
   vec3 highSun=grazingSun(h,ray.xz*dist);
   vec3 upperLight=mix(skyHorizon*.73,skyZenith*.88+vec3(.028,.039,.11),dusk)
      +(sunColor+dusk*highSun)*(.30+.23*phase);
   #ifdef ISLAND_TWILIGHT
    // Light leaks through the thinner parts of the upper deck. Keep
    // the same optical depth as the CPU and the sun-shadow pass.
    float edge=1.-smoothstep(.025,.35,amount);
    upperLight=mix(upperLight,skyHorizon+.22*sunColor,.28*edge*(1.-dusk));
   #endif
   vec3 sunsetLight=mix(vec3(.08,.055,.145),vec3(.085,.12,.25),float(deck))
                    +highSun*mix(vec3(1.5,.92,.70),vec3(1.65,.48,.82),ember);
   upperLight=mix(upperLight,sunsetLight+.12*upperLight,dusk*sunward*opening);
   // High ice still sees the sun when the lower deck is shaded.
   float sideLight=clearDusk*highSun.r*(.68+.32*sunward);
   upperLight=mix(upperLight,vec3(.31,.12,.16)+highSun*vec3(2.6,.47,.39),sideLight);
   #ifdef ISLAND_TWILIGHT
    // The high decks can still intercept the red beam above shaded low air.
    float flush=twilightProfile.w*sunSide*(.28+.72*twilightProfile.z)*opening;
    upperLight=mix(upperLight,upperLight*vec3(1.45,.41,.28),flush);
    upperLight=mix(upperLight,highSky*.48+highSun*.19,highDusk);
   #endif
   upperLight+=.44*silver+.38*amber;
   #ifdef ISLAND_PHOTOMETEORS
    // A thin deck transmits direct light. The local condensate changes the
    // effective drop size and bends corona fringes into cloud irisations.
    // A fresh thin fringe has smaller particles than the cloudy interior.
    float sizeRatio=.62+2.35*amount;
    if(deck==0){
     // The active growth zone and older droplets have different sizes
     // across just a few hundred metres along a forming cloud edge.
     float growth=texture(cloudNoise,vec3(q.x*4.,.43,q.y*4.)).g;
     sizeRatio*=mix(.66,1.38,smoothstep(.24,.74,growth));
     // A widespread, stratiform liquid sheet has less spatial variation.
     sizeRatio=mix(sizeRatio,1.,smoothstep(.74,.98,upperDecks.z)*(1.-smoothstep(.6,.95,cloudLayer.z)));
    }
    // The coastal key follows the Moon at night. Account for visual
    // adaptation while retaining phase, elevation and beam extinction.
    float moonBeam=lunar*moonParams.x*smoothstep(.0,.12,moonDir.y);
    bool solarBeam=solarDirection.y>0.;
    vec3 opticsLight=solarBeam?sunColor:(sunColor+vec3(.25,.28,.34))*moonBeam;
    float opticMu=solarBeam?dot(ray,solarDirection):dot(ray,moonDir);
    float ringGain=solarBeam?(deck==1?5.4:24.):(deck==1?1.3:1.85);
    upperLight+=cloudOptics(opticMu,deck==1,sizeRatio)*opticsLight
     *exp(-1.15*amount*deckPath)*ringGain*smoothstep(0.,.035,sunDirection.y);
   #endif
   sum+=trans*opacity*upperLight;trans*=1.-opacity;
  }
  // The long sunward light path is seen through gaps and veils. Nearby
  // opaque banks admit only the twilight scattered in front of them.
  vec3 twilight=glow+dusk*vec3(.085,.11,.22)*exp(-1.9*up);
  vec3 veil=mix(vec3(.24,.055,.057),vec3(.55,.34,.27),smoothstep(.03,.22,ray.y));
  veil=mix(veil,beamColor*(.49+.21*sunward),exp(-5.*up)*(.36+.64*forwardGlow));
  vec3 scattering=mix(twilight,veil+beamColor*aureole,warm);
  #ifdef ISLAND_TWILIGHT
   // Let bright upper air fade into the dome and keep the antisolar belt.
   scattering=mix(scattering,rose*exp(-belt*belt),lateralGlow);
   scattering=mix(scattering,columnLight+beamColor*aureole*(1.-smoothstep(.012,.08,-solarDirection.y)),colorWeight);
  #else
  vec3 gold=mix(vec3(.86,.22,.025),vec3(1.28,.76,.17),smoothstep(.01,.15,ray.y));
  gold=mix(gold,vec3(.008,.108,.28),smoothstep(.12,.34,ray.y));
  scattering=mix(scattering,gold+beamColor*aureole,clearDusk*smoothstep(.39,.92,bearing));
  scattering=mix(scattering,rose*exp(-belt*belt),lateralGlow);
  #endif
  sum+=trans*(scattering*(1.-shade)+amber);
  float clearRange=min(groundRange,24./(.55+4.*up));
  float path=airEnd+max(0.,1.-hitMass)*clearRange;
  // Backlit towers shade the aerosol column along the view to the sun.
  float beamShade=1.-.74*bankShadow*warm*forwardGlow;
  vec4 air=marinePath(skyEyeKm,ray,min(55.,path),(airColor+.19*glow)*beamShade,sunDirection,(sunColor+.24*silver)*beamShade);
  // Clouds with intermediate optical depth scatter grazing sunlight at
  // their edges. Thick banks shade the foreground haze as well as the sky.
  float bankDusk=afterglow*smoothstep(.34,.78,cloudLayer.w);
  float edgeLight=4.*trans*(1.-trans);
  float gap=exp(-32.*angle2);
  float backlit=bankDusk*sunward*(1.-shade)*(.4+.6*opening);
  vec3 horizonLight=air.rgb+air.a*sum;
  horizonLight*=mix(vec3(1.),vec3(.33,.27,.31),bankDusk*(1.-trans)*(1.-gap));
  horizonLight+=backlit*(edgeLight*vec3(.66,.17,.025)*(.12+.88*gap)
                  +gap*sqrt(max(0.,trans))*vec3(1.25,.52,.14));
  #ifdef ISLAND_TWILIGHT
   // Keep transmittance intact for the sun, stars and reflected disc.
   // Suppress the cool background contribution already present in the column.
   vec3 base=mix(skyHorizon,skyZenith,pow(up,.48));
   horizonLight=max(vec3(0.),horizonLight-trans*air.a*base*colorWeight*.92);
   float redden=twilightProfile.w*twilightProfile.z*colorWeight;
   horizonLight*=mix(vec3(1.),vec3(1.13,.34,.28),redden);
   float hazeGlow=twilightProfile.z*colorWeight*smoothstep(-.018,.036,solarDirection.y);
   horizonLight*=mix(vec3(1.),vec3(.62,.39,.27),hazeGlow);
   horizonLight+=vec3(.29,.046,.004)*hazeGlow*forwardGlow;
   horizonLight*=1.-.44*shade*opening;
  #endif
  #ifdef ISLAND_PHOTOMETEORS
   float sunMu=dot(ray,solarDirection);
   // At grazing incidence the lowest marine air loses direct sunlight first.
   // Leave the resolved solar limb and its dispersion to lowSunDisc.
   float lastLight=1.-smoothstep(-.0145,.006,solarDirection.y);
   float shadeDepth=lastLight*smoothstep(-.065,-.026,solarDirection.y)
    *exp(-max(0.,ray.y)/.014)*smoothstep(.78,.97,sunMu);
   horizonLight*=mix(vec3(1.),vec3(.27,.36,.54),shadeDepth);
   if(volcanicScatter>.0001&&sunMu>.42&&solarDirection.y>0.){
    float angle=degrees(acos(clamp(sunMu,-1.,1.)));
    vec3 aureole=coastalPhaseAt(angle/65.,.75);
    horizonLight+=trans*air.a*volcanicScatter*sunColor*3.5*aureole;
   }
   if(sunMu<-.975&&marineAir.y>.01&&solarDirection.y>0.&&eye.y>marineAir.z*.4){
    vec2 fogPath=curvedBand(eye.y,ray.y,0.,marineAir.z,0.,min(groundRange,4.));
    float fogLength=max(0.,fogPath.y-fogPath.x);
    if(fogLength>0.){
     vec3 p=eye+ray*.5*(fogPath.x+fogPath.y);p.xz-=cloudDriftKm;
     horizonLight+=.42*sunColor*exp(-sunDepth(p,solarDirection))*(1.-exp(-marineAir.y*fogLength))*glorySpectrum(ray,solarDirection,8.)*air.a;
    }
   }
   if(sunMu<-.48&&sunMu>-.892&&solarDirection.y>0.&&(rainOptics>.001||marineAir.y>.01)){
    vec2 rainPath=curvedBand(eye.y,ray.y,0.,cloudLayer.x,0.,min(groundRange,4.));
    float path=max(0.,rainPath.y-rainPath.x);
   #ifdef SPECTRAL_BEAM
    vec2 mistPath=curvedBand(eye.y,ray.y,0.,min(marineAir.z,cloudLayer.x),0.,min(groundRange,4.));
    vec3 mist=eye+ray*(.5*(mistPath.x+mistPath.y));
    float fogDepth=marineAir.y*exp(-max(0.,mist.y)/max(.012,marineAir.z))*max(0.,mistPath.y-mistPath.x);
    float rainDepth=.8*rainOptics*path;
    vec3 bow=vec3(0.);
    if(rainDepth>0.){
     vec3 drop=eye+ray*(.5*(rainPath.x+rainPath.y));
     float lit=cloudSun(drop.xz-drop.y*cloudProjection.xy);
     bow+=(1.-exp(-rainDepth))*lit*dropletBow(sunMu,0.,drop.y);
    }
    if(fogDepth>0.){
     float lit=cloudSun(mist.xz-mist.y*cloudProjection.xy);
     bow+=.56*(1.-exp(-fogDepth))*lit*dropletBow(sunMu,1.,mist.y);
    }
    horizonLight+=exp(-.24*(fogDepth+rainDepth))*bow;
   #else
    // Fixed RGB illuminants in the original optical test.
    if(path>0.){
     vec3 drop=eye+ray*(.5*(rainPath.x+rainPath.y));drop.xz-=cloudDriftKm;
     float sunlight=exp(-sunDepth(drop,solarDirection))*smoothstep(0.,.04,solarDirection.y);
     float fogDepth=marineAir.y*exp(-max(0.,drop.y)/max(.012,marineAir.z))*path;
     float rainDepth=.8*rainOptics*path;
     vec3 bow=(1.-exp(-rainDepth))*dropletBow(sunMu,0.)
       +.56*(1.-exp(-fogDepth))*dropletBow(sunMu,1.);
     horizonLight+=sunColor*sunlight*exp(-.24*(fogDepth+rainDepth))*bow;
    }
   #endif
   }
  #endif
  gl_FragColor=vec4(horizonLight,trans*air.a);
 }`;

function target(w,h,float){
 const rt=new T.WebGLRenderTarget(w,h,{depthBuffer:false,type:float?T.HalfFloatType:T.UnsignedByteType,
  magFilter:T.LinearFilter,minFilter:T.LinearFilter,wrapS:T.RepeatWrapping});
 return rt;
}
export class CoastalCloudVolume {
 constructor(renderer,sky,receivers=sky){
  this.renderer=renderer;
  this.shadow=target(384,384,false);this.shadow.texture.wrapT=T.RepeatWrapping;
  this.sky=target(1024,144,renderer?.extensions?.has('EXT_color_buffer_float'));
  this.sky.texture.generateMipmaps=true;this.sky.texture.minFilter=T.LinearMipmapLinearFilter;
  this.bakedDrift=new T.Vector2();
  this.uniforms={cloudBelow:{value:0},moonDir:sky.moonDir,moonParams:sky.moonParams,marineSun:sky.sunDirection,marineFlash:{value:0},cloudProjection:receivers.cloudProjection??{value:new T.Vector4()},marineSkyShift:{value:new T.Vector2()},marineSky:{value:this.sky.texture},marineShadow:receivers.marineShadow??{value:null},
   cloudDriftKm:receivers.cloudDriftKm??{value:new T.Vector2()},marineAir:{value:new T.Vector4()}};
  this.uniforms.marineShadow.value=this.shadow.texture;
  this.u={sheetCoverage:{value:0},twilightProfile:{value:new T.Vector4()},...sky,...this.uniforms,sunDirection:receivers.sunDirection,sunColor:receivers.sunColor,
   solarDirection:sky.sunDirection,upperDecks:{value:new T.Vector4()},solarDaylight:{value:0},skyEyeKm:{value:new T.Vector3()},cloudLayer:{value:new T.Vector4()},
   humidityMap:{value:null},regionalWeather:{value:new T.Vector4()},cloudExtinction:{value:0},cloudNoise:{value:null}};
  this.shadowMaterial=new T.ShaderMaterial({name:'Marine cloud sunlight',uniforms:this.u,vertexShader:vert,fragmentShader:shadowFragment});
  this.skyMaterial=new T.ShaderMaterial({name:'Marine sky scattering',uniforms:this.u,vertexShader:vert,fragmentShader:skyFragment});
  this.mesh=new T.Mesh(new T.PlaneGeometry(2,2),this.shadowMaterial);this.mesh.frustumCulled=false;
  this.scene=new T.Scene();this.scene.add(this.mesh);this.camera=new T.Camera();
  this.lastEye=new T.Vector3(Infinity,Infinity,Infinity);
 }
 enablePhotometeors({spectralBeam=false}={}){
  this.skyMaterial.defines.ISLAND_PHOTOMETEORS=1;
  if(spectralBeam){
   this.skyMaterial.defines.SPECTRAL_BEAM=1;
   this.droplets??=new DropletLight(this.renderer);
   this.u.incidentBow={value:this.droplets.texture};
  }
  this.u.phaseOptics={value:phaseTexture()};this.u.rainOptics={value:0};
  this.u.coastalPhase={value:coastalPhaseTexture()};this.u.volcanicScatter={value:0};
  this.skyMaterial.needsUpdate=true;
 }
 update(land,atmosphere,wind,weather,time,eye,seaLevel,cycling=false){
  if(!atmosphere)return;
  const u=this.u;
  const active=weather?.mode==='steady'?null:weather;
  if(u.rainOptics){
   u.rainOptics.value=active?.rainIntensity??Math.min(1,(atmosphere.climate.showerMmHr??0)/12);
   u.volcanicScatter.value=volcanicScattering(atmosphere.climate.volcanicAod);
  }
  const speed=active?.windSpeed??wind?.speed??0;
  const angle=(wind?.heading??atmosphere.climate.prevailingWindHeading)*Math.PI/180;
  // The weather clock continues while the rigid-body preview is idle.
  // Integrate its displacement once, including frames skipped by the viewer.
  const drift=u.cloudDriftKm.value;
  if(this.seed!==land.seed)drift.set(0,0);
  if(Number.isFinite(weather?.airXKm)){
   drift.set(weather.airXKm,weather.airZKm);
  }else{
   const dt=Math.max(0,time-(this.lastTime??time));
   drift.x+=Math.cos(angle)*speed*dt*.001;
   drift.y+=Math.sin(angle)*speed*dt*.001;
  }
  this.lastTime=time;
  const changedSeed=this.seed!==land.seed;
  if(changedSeed){
   this.seed=land.seed;
   this.humidity?.dispose();
   const data=weather?.seed===land.seed&&weather.moisture||moistureField(land.seed);
   this.humidity=new T.DataTexture(data,FIELD_SIZE,FIELD_SIZE,T.RedFormat);
   this.humidity.wrapS=this.humidity.wrapT=T.RepeatWrapping;
   this.humidity.minFilter=this.humidity.magFilter=T.LinearFilter;
   this.humidity.needsUpdate=true;u.humidityMap.value=this.humidity;
   this.noise?.dispose();
   this.noise=new T.Data3DTexture(makeCloudNoise(land.seed),CLOUD_SIDE,CLOUD_SIDE,CLOUD_SIDE);
   this.noise.format=T.RGBAFormat;this.noise.minFilter=this.noise.magFilter=T.LinearFilter;
   this.noise.wrapS=this.noise.wrapT=this.noise.wrapR=T.RepeatWrapping;
   this.noise.needsUpdate=true;u.cloudNoise.value=this.noise;
  }
  const solarY=atmosphere.solar.sunDirection[1], light=u.sunDirection.value;
  u.solarDaylight.value=Math.max(0,Math.min(1,(solarY+.075)/.225));
  const c=coastalAirColumn(atmosphere.climate,solarY,speed,weather,atmosphere.season?.waterTempC);
  u.sheetCoverage.value=c.sheetCoverage?1:0;
  if(Number.isFinite(seaLevel))c.seaLevel=seaLevel;
  this.column=c;
  let spectrumChanged=false;
  if(this.droplets){
   const input={sunY:solarY,haze:c.haze,pressure:atmosphere.pressureHpa,
    volcanicAod:atmosphere.climate.volcanicAod??0,source:atmosphere.incidentSun};
   // Refine near grazing incidence, where a small change in elevation
   // changes the optical depth much more than it does at noon.
   const elevationBin=Math.round(200*Math.log(.025+Math.max(0,solarY)));
   const key=input.source>0?[elevationBin,Math.round(input.haze*10000),
    Math.round(input.pressure),Math.round(input.volcanicAod*10000),Math.round(input.source*1000)].join('/'):'dark';
   if(this.droplets.key!==key){
    this.droplets.update(this.renderer,input);
    this.droplets.key=key;
    // Spray samples the table directly. Only rain or mist in the
    // panorama needs an additional volume solve when the beam changes.
    spectrumChanged=u.rainOptics.value>.001||c.fog>.01;
   }
  }
  if(changedSeed || !cycling)this.previousSolarY=solarY;
  if(this.lastSolarY!==solarY && cycling && !changedSeed)this.previousSolarY=this.lastSolarY;
  this.lastSolarY=solarY;
  u.marineFlash.value=0;
  if(Math.abs(solarY-solarContact)<.012 && land.shoreDistance){
   const [sx,,sz]=atmosphere.solar.sunDirection;
   const fetch=-land.shoreDistance(eye.x+2000*sx,eye.z+2000*sz);
   const airTemp=active?.targetAirTemp??atmosphere.climate.airTemperature;
   u.marineFlash.value=greenFlash(solarY,this.previousSolarY,eye.y-c.seaLevel,fetch,c.sst-airTemp,speed,c);
  }
  const live=!!this.skyMaterial.defines.ISLAND_TWILIGHT;
  const through=live?T.MathUtils.smoothstep((eye.y-c.seaLevel)*.001,c.base,c.base+Math.max(.12,.32*c.depth)):0;
  // Allocate the extra vertical samples only while flying. Hysteresis
  // avoids reallocating the panorama as the camera skims the cloud base.
  const mapWidth=this.u.waveFrame?2048:1024;
  const mapHeight=this.u.waveFrame?512:through>.08?320:through===0?144:this.sky.height;
  const resized=mapHeight!==this.sky.height || mapWidth!==this.sky.width;
  const sy=Math.max(.065,light.y);
  u.cloudProjection.value.set(light.x/sy,light.z/sy,c.seaLevel,1);
  const shadowKey=[u.sheetCoverage.value,c.base,c.depth,c.convective,c.cover,c.extinction,c.middleHeight,c.iceHeight,c.middleCover,c.iceCover,...light.toArray()].map(x=>Math.round(x*500)).join('/');
  const updateShadow=changedSeed||shadowKey!==this.shadowKey;
  const profile=this.skyMaterial.defines.ISLAND_TWILIGHT
   ?twilightProfile(Math.sin(atmosphere.solar.elevationDeg*Math.PI/180),(eye.y-c.seaLevel)*.001,c.haze)
   :[];
  const key=[u.rainOptics?.value??0,u.volcanicScatter?.value??0,u.moonParams?.value.x??0,...profile,...c.regional,...u.solarDirection.value.toArray(),u.solarDaylight.value,c.base,c.depth,c.convective,c.cover,c.extinction,c.haze,c.fog,c.fogHeight,c.seaLevel,
   ...u.sunDirection.value.toArray(),...u.sunColor.value.toArray(),...u.skyHorizon.value.toArray(),...u.skyZenith.value.toArray()].map(x=>Math.round(x*120)).join('/');
  // Never translate the dome as if it were overhead once inside it.
  const flying=eye.y-c.seaLevel>=1000*c.base-20;
  const waveAmount=u.waveSaturation?.value??0;
  const waveChanged=waveAmount!==(this.lastWaveAmount??0);
  const relight=spectrumChanged||waveChanged||resized||updateShadow||key!==this.key||flying&&Math.abs(eye.y-this.lastEye.y)>1;
  if(!live&&!relight){
   const height=Math.max(.12,c.base+.35*c.depth-eye.y*.001);
   u.marineSkyShift.value.set(((eye.x-this.lastEye.x)*.001+this.bakedDrift.x-drift.x)/height,
    ((eye.z-this.lastEye.z)*.001+this.bakedDrift.y-drift.y)/height);
  }
  const moved=this.lastEye.distanceToSquared(eye);
  if(!relight&&moved<(flying?4:225)&&this.bakedDrift.distanceToSquared(drift)<.0004&&Math.abs(time-this.lastBake)<1.25){
   if(live)this.presentSky(time);
   return;
  }
  if(!relight&&!moved&&this.bakedDrift.equals(drift)){
   if(live)this.presentSky(time);
   return;
  }
  const elapsed=time-this.lastBake;
  const continuousLight=Math.abs(solarY-(this.bakedSolarY??solarY))<.004&&
   Math.abs(c.cover-u.cloudLayer.value.w)<.012&&Math.abs(c.base-u.cloudLayer.value.x)<.02;
  const animate=live&&!waveChanged&&!resized&&!changedSeed&&(!relight||continuousLight)&&moved<225&&
   Math.abs(through-u.cloudBelow.value)<.001&&elapsed>0&&elapsed<3&&this.bakedDrift.distanceToSquared(drift)<.01;
  if(animate)this.presentSky(time);
  const interrupted=animate&&this.presented<1;
  this.bakedSolarY=solarY;
  this.lastWaveAmount=waveAmount;
  u.cloudBelow.value=through;
  this.shadowKey=shadowKey;this.key=key;this.lastEye.copy(eye);this.lastBake=time;
  this.bakedDrift.copy(u.cloudDriftKm.value);u.marineSkyShift.value.set(0,0);
  if(profile.length)u.twilightProfile.value.fromArray(profile);
  u.upperDecks.value.set(c.middleHeight,c.iceHeight,c.middleCover,c.iceCover);
  u.regionalWeather.value.fromArray(c.regional);
  u.cloudLayer.value.set(c.base,c.depth,c.convective,c.cover);u.cloudExtinction.value=c.extinction;
  u.marineAir.value.set(c.haze,c.fog,c.fogHeight,c.seaLevel);
  u.skyEyeKm.value.copy(eye).multiplyScalar(.001);
  const r=this.renderer,previous=r.getRenderTarget();
  try{
   if(updateShadow){this.mesh.material=this.shadowMaterial;r.setRenderTarget(this.shadow);r.render(this.scene,this.camera);}
   // Interpolate complete radiance and transmission between volume solves.
   // Shifting a single flattened map gave every layer the low deck's speed.
   if(live && !this.frames){
    this.frames=[0,1].map(()=>target(this.sky.width,this.sky.height,this.sky.texture.type===T.HalfFloatType));
    this.playback=new T.ShaderMaterial({uniforms:{older:{value:null},newer:{value:null},progress:{value:1}},
     vertexShader:vert,fragmentShader:cloudPlaybackFragment,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false});
   }
   if(resized)for(const frame of [this.sky,...this.frames])frame.setSize(mapWidth,mapHeight);
   if(live)this.frames.reverse();
   if(interrupted){
    // Wind or weather can request the next solve before the blend ends.
    // Start from the column actually presented on that frame.
    const playback=this.playback.uniforms;
    playback.older.value=playback.newer.value=this.sky.texture;playback.progress.value=1;
    this.mesh.material=this.playback;r.setRenderTarget(this.frames[0]);r.render(this.scene,this.camera);
   }
   const output=live?this.frames[1]:this.sky;
   const shafts=u.rainOptics && (eye.y-c.seaLevel)*.001<c.base && solarY>.003 && solarY<.40 && c.cover>.12 && c.cover<.98;
   if(shafts&&!this.shaftImage){
    this.shaftImage=target(output.width,output.height,output.texture.type===T.HalfFloatType);
    this.shaftMaterial=new T.ShaderMaterial({uniforms:{...u,cloudImage:{value:this.shaftImage.texture}},
     fragmentShader:crepuscularFragment,vertexShader:vert,depthTest:false,depthWrite:false,blending:T.NoBlending});
   }
   if(shafts)this.shaftImage.setSize(output.width,output.height);
   this.mesh.material=this.skyMaterial;r.setRenderTarget(shafts?this.shaftImage:output);r.render(this.scene,this.camera);
   if(shafts){
    this.mesh.material=this.shaftMaterial;r.setRenderTarget(output);r.render(this.scene,this.camera);
   }
   if(live){
    this.blendDuration=animate?Math.min(elapsed,1.25):0;
    this.presented=-1;this.presentSky(time);
   }
  }finally{r.setRenderTarget(previous);}
 }
 presentSky(time){
  if(!this.frames)return;
  const progress=this.blendDuration?T.MathUtils.clamp((time-this.lastBake)/this.blendDuration,0,1):1;
  if(progress===this.presented)return;
  this.presented=progress;
  const r=this.renderer,previous=r.getRenderTarget(),u=this.playback.uniforms;
  u.older.value=this.frames[0].texture;u.newer.value=this.frames[1].texture;u.progress.value=progress;
  this.mesh.material=this.playback;
  try{r.setRenderTarget(this.sky);r.render(this.scene,this.camera);}finally{r.setRenderTarget(previous);}
 }
 dispose(){
  this.droplets?.dispose();
  this.shaftImage?.dispose();this.shaftMaterial?.dispose();
  this.playback?.dispose();for(const frame of this.frames??[])frame.dispose();
  this.mesh.geometry.dispose();this.shadowMaterial.dispose();this.skyMaterial.dispose();
  this.humidity?.dispose();this.noise?.dispose();this.sky.dispose();this.shadow.dispose();
 }
}
