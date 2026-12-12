// Angular response of two narrow particle populations. The spectral table is
// integrated once, then sampled while the production cloud panorama is baked.
import {airyDisk} from './photometeors.js';
import {spectralBands,integrateSpectrum} from './spectral-optics.js';
import * as T from 'three';

const bands=spectralBands(48);
const bell=x=>Math.exp(-.5*x*x);

export function gloryResponse(angleDeg,wavelengthNm,radiusUm=10){
 // Laven (2005), Fig. 10. First red crest at 2.4 degrees for 10 um
 // droplets. Scale subsequent, progressively wider crests by lambda/r.
 const theta=angleDeg*(radiusUm/10)*(650/wavelengthNm);
 return .26*bell(theta/.63)+bell((theta-2.4)/.28)
   +.38*bell((theta-4.43)/.37)+.14*bell((theta-6.43)/.47);
}
export function aerosolResponse(angleDeg,wavelengthNm){
 // Asano (1993), narrow Pinatubo mode around 0.60 micrometres.
 const x=Math.PI*1200*Math.sin(angleDeg*Math.PI/180)/wavelengthNm;
 return (.5*airyDisk(x)+.25*airyDisk(.92*x)+.25*airyDisk(1.08*x))*(550/wavelengthNm)**2;
}
export function volcanicScattering(depth){
 return 1-Math.exp(-Math.max(0,Math.min(.5,depth??0))*3);
}
let cached;
export function coastalPhaseTexture(){
 if(cached)return cached;
 const width=512,data=new Uint8Array(width*2*4);
 for(let row=0;row<2;row++)for(let i=0;i<width;i++){
  const angle=(row?65:10)*i/(width-1);
  const rgb=integrateSpectrum(bands,nm=>row?aerosolResponse(angle,nm):gloryResponse(angle,nm));
  const offset=4*(row*width+i);
  for(let c=0;c<3;c++)data[offset+c]=Math.round(255*Math.min(1,Math.max(0,rgb[c])));
  data[offset+3]=255;
 }
 cached=new T.DataTexture(data,width,2);
 cached.minFilter=cached.magFilter=T.LinearFilter;cached.needsUpdate=true;
 return cached;
}
export const coastalParticleGLSL=`
 uniform sampler2D coastalPhase;
 uniform float volcanicScatter;
 vec3 coastalPhaseAt(float t,float row){
  if(t<0.||t>=1.)return vec3(0.);
  return texture2D(coastalPhase,vec2((.5+511.*t)/512.,row)).rgb;
 }
 vec3 glorySpectrum(vec3 ray,vec3 sun,float radiusUm){
  float back=-dot(ray,sun);
  if(back<.975)return vec3(0.);
  // At the antisolar point, acos(dot) loses the small angular separation.
  float angle=degrees(atan(length(cross(ray,sun)),back));
  return coastalPhaseAt(angle*radiusUm*.01,.25);
 }`;
