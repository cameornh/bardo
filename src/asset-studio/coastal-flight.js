import {densityGLSL,sunDepthGLSL} from './coastal-clouds.js';
import {coastalParticleGLSL} from './coastal-photometeor-optics.js';
import {CLOUD_PERIOD} from './coastal-air.js';
import {cloudLatitudeGLSL} from './cloud-panorama.js';

// Signed ray vs. an altitude interval, in km. Keep horizontal paths finite.
export function cloudInterval(y,dy,base,depth,limit){
 if(Math.abs(dy)<1e-6)return y>=base&&y<=base+depth?[0,limit]:null;
 const a=(base-y)/dy,b=(base+depth-y)/dy;
 const enter=Math.max(0,Math.min(a,b)),exit=Math.min(limit,Math.max(a,b));
 return exit>enter?[enter,exit]:null;
}

// The upward sky already contains the atmospheric integral. Complete the
// lower hemisphere and clip finite rays at the resolved scene depth.
export const flightFragment=`
 uniform sampler2D image,depthMap;
 uniform mat4 inverseProjection;
 uniform vec2 viewport,cloudDriftKm;
 uniform vec4 marineAir,studioHeadlamp;
 uniform vec3 skyHorizon,skyZenith,sunColor,sunDirection;
 uniform float solarDaylight;
 #ifdef ISLAND_TWILIGHT
 ${cloudLatitudeGLSL}
 uniform sampler2D marineSky;
 uniform vec4 twilightProfile;uniform vec3 solarDirection;
 #endif
 #ifdef ISLAND_PHOTOMETEORS
 ${coastalParticleGLSL}
 #endif
 ${densityGLSL}
 ${sunDepthGLSL}
 vec2 interval(float y,float dy,float base,float thickness,float limit){
  if(abs(dy)<.000001)return vec2(0.,y>=base&&y<=base+thickness?limit:0.);
  vec2 t=(vec2(base,base+thickness)-y)/dy;
  return vec2(max(0.,min(t.x,t.y)),min(limit,max(t.x,t.y)));
 }
 void main(){
  vec2 uv=gl_FragCoord.xy/viewport;
  float d=texture2D(depthMap,uv).r;
  vec4 v=inverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);
  vec3 ray=normalize(v.xyz)*mat3(viewMatrix);
  vec3 eye=cameraPosition*.001;
  eye.y-=marineAir.w*.001;eye.xz-=cloudDriftKm;
  float limit=d>=1.?24.:min(24.,length(v.xyz)*.001/max(.000001,v.w));
  #ifdef ISLAND_TWILIGHT
   float remote=0.;
   if(cloudBelow>0. && d<1. && ray.y<0.){
    vec4 farView=inverseProjection*vec4(0.,0.,1.,1.);
    float farFraction=(v.z*farView.w)/(farView.z*v.w);
    // Far ocean/terrain vertices share the same clamped depth. Recover
    // the low surface crossing instead of truncating the march at 10 km.
    float farSurface=smoothstep(.85,.945,farFraction);
    limit=mix(limit,clamp(-eye.y/ray.y,limit,24.),farSurface*cloudBelow);
    // Keep the local deck at screen resolution even when its receiver
    // is remote. Overlap with the curved, coarsely sampled continuation.
    float top=cloudLayer.x+.62*cloudLayer.y;
    float cloudKm=max(0.,eye.y-top)/max(.00001,-ray.y);
    remote=cloudBelow*farSurface*smoothstep(8.,20.,cloudKm);
   }
  #endif
  vec3 background=texture2D(image,uv).rgb;
  float elevated=smoothstep(35.,1200.,cameraPosition.y);
  float skyWeight=d>=1.?smoothstep(-.008-.032*elevated,.065*elevated,ray.y):0.;
  #ifdef ISLAND_TWILIGHT
   if(d>=1.)skyWeight=mix(skyWeight,1.,cloudBelow);
  #endif
  float mu=dot(ray,sunDirection);
  #ifdef ISLAND_PHOTOMETEORS
   vec3 gloryLight=vec3(0.);
   if(solarDirection.y>0. && eye.y>cloudLayer.x)
    gloryLight=1.85*sunColor*glorySpectrum(ray,solarDirection,9.+2.*cloudLayer.z);
  #endif
  float phase=.58+.17*(1.+mu*mu)+.16/pow(max(.095,1.49-1.4*mu),1.15);
  vec3 sum=vec3(0.);float trans=1.;
  if(skyWeight<1.&&cloudLayer.w>0.){
   #ifdef ISLAND_TWILIGHT
    float dusk=twilightProfile.x*(1.-smoothstep(-.085,.01,solarDirection.y));
    vec3 fill=mix(skyHorizon,skyZenith*.31,dusk);
   #else
    vec3 fill=skyHorizon;
   #endif
   // Descending rays see cirrus first. The thin decks use the same
   // column opacity as their upward sky counterparts.
   for(int i=0;i<2;i++){
    float h=i==0?upperDecks.y:upperDecks.x;
    if(ray.y>=0.)continue;
    float width=i==0?.44:.28;
    vec2 deck=interval(eye.y,ray.y,h-.5*width,width,limit);
    if(deck.y<=deck.x)continue;
    float t=.5*(deck.x+deck.y);
    vec2 q=(eye.xz+t*ray.xz)/${CLOUD_PERIOD.toFixed(1)};
    float amount=i==0?.68*iceVeil(q):.63*middleDeck(q);
    float f=(1.-exp(-amount*min(1./.11,(deck.y-deck.x)/width)))*exp(-t*(.003+.15*marineAir.x));
    sum+=trans*f*(fill*.73+sunColor*(.30+.23*phase));trans*=1.-f;
   }
   vec2 span=interval(eye.y,ray.y,cloudLayer.x,cloudLayer.y,limit);
   if(span.y>span.x){
    // Bias samples toward nearby droplets at grazing angles.
    float last=span.x;
    for(int i=1;i<=32;i++){
     float u=float(i)/32.;
     float end=mix(span.x,span.y,u*(.45+.55*u));
     float t=.5*(last+end);
     vec3 p=eye+ray*t;p.y+=t*t/12742.;
     float rho=condensate(p);
     float ds=end-last;last=end;
     if(rho<.0003)continue;
     float f=1.-exp(-ds*cloudExtinction*rho);
     float tau=sunDepth(p,sunDirection);
     vec3 diffuse=skyHorizon*(.29+.36*exp(-.31*tau))+skyZenith*.17+solarDaylight*vec3(.25,.26,.28)*exp(-.24*tau);
     vec3 lit=diffuse+sunColor*(phase*exp(-tau)+.23*exp(-.35*tau));
     #ifdef ISLAND_TWILIGHT
      // Twilight skylight reaches exposed crowns before shaded cores.
      float openTop=exp(-cloudExtinction*rho*max(0.,cloudLayer.x+.76*cloudLayer.y-p.y));
      lit=mix(lit,(skyZenith+vec3(.012,.025,.068))*(.035+.63*openTop),dusk);
     #endif
     #ifdef ISLAND_PHOTOMETEORS
      lit+=gloryLight*exp(-tau);
     #endif
     sum+=trans*f*mix(lit,fill,1.-exp(-marineAir.x*t));
     trans*=1.-f;if(trans<.008)break;
    }
   }
  }
  vec3 c=mix(sum+background*trans,background,skyWeight);
  #ifdef ISLAND_TWILIGHT
   // The distant terrain and sea project onto the far plane. Their depth
   // no longer measures the length of the cloud column in front of them.
   if(remote>0.){
     vec2 dir=vec2(atan(ray.z,ray.x)/6.2831853+.5,cloudLatitude(asin(ray.y)));
     vec4 column=textureLod(marineSky,dir,0.);
     c=mix(c,column.rgb+column.a*background,remote);
   }
  #endif
  if(studioHeadlamp.w>0.){
   float cone=smoothstep(.895,.978,dot(ray,studioHeadlamp.xyz));
   float ext=marineAir.x*exp(-max(0.,eye.y)/1.15)+marineAir.y*exp(-max(0.,eye.y)/marineAir.z)+condensate(eye)*cloudExtinction;
   // At camera-light ranges the column can be treated as locally homogeneous.
   c+=vec3(.92,.96,1.)*studioHeadlamp.w*cone*.001*ext*atan(limit*1000.);
  }
  gl_FragDepth=d;gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
