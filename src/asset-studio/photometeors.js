import * as T from 'three';
import {integrateSpectrum,spectralBands} from './spectral-optics.js';

const deg=180/Math.PI, gauss=x=>Math.exp(-.5*x*x);
export function bowAngle(nm,order=1){
 const n=1.322+.0031/(.001*nm)**2;
 const i=Math.acos(Math.sqrt((n*n-1)/((order+1)**2-1)));
 const r=Math.asin(Math.sin(i)/n);
 return Math.abs(Math.PI-(order*Math.PI+2*i-2*(order+1)*r))*deg;
}
export function haloAngle(nm){return (2*Math.asin(.5*(1.300+.003/(.001*nm)**2))-Math.PI/3)*deg;}
// Airy diffraction intensity for a circular projected droplet. The power
// series is well conditioned near zero, with an asymptotic expansion outside.
export function airyDisk(x){
 if(x<.0001)return 1;
 let j=0;
 if(x<9){let term=x/2;j=term;for(let k=1;k<24;k++){term*=-x*x/(4*k*(k+1));j+=term;}}
 else{const a=x-3*Math.PI/4;j=Math.sqrt(2/(Math.PI*x))*((1+15/(128*x*x))*Math.cos(a)-3/(8*x)*Math.sin(a));}
 return (2*j/x)**2;
}
export const phaseTableWidth=512;
const bands=spectralBands(48);
export function phaseResponse(row,angle,nm){
 if(row<=1){
  const primary=angle-bowAngle(nm),secondary=angle-bowAngle(nm,2);
  if(row===1)return .46*gauss((primary+2.4)/2.25)+.10*gauss((primary+5.4)/4.0);
  // An extended illuminated branch exists inward of the primary and
  // outward of the secondary. Between the caustics neither branch arrives.
  const interior=.11*Math.exp(-Math.max(0,-primary)/10)*Math.min(1,Math.max(0,-primary));
  const exterior=.043*Math.exp(-Math.max(0,secondary)/7)*Math.min(1,Math.max(0,secondary));
  return interior+exterior+.88*gauss(primary/.31)+.28*gauss((primary+.53)/.72)
   +.34*gauss(secondary/.48)+.07*gauss((secondary-.76)/1.08);
 }
 if(row===2){
  const d=angle-haloAngle(nm);
  return .68*gauss(d/.26)+.32*gauss((d-.52)/.78);
 }
 const x=Math.PI*12000*Math.sin(angle/deg)/nm;
 // Compress the very bright central aureole so the weaker rings fit the
 // same display range. Suppress ringing at large angles with a size spread.
 return Math.min(1,12*(.5*airyDisk(x)+.25*airyDisk(.94*x)+.25*airyDisk(1.06*x)));
}
let cached;
export function phaseTexture(){
 if(cached)return cached;
 const data=new Uint8Array(phaseTableWidth*4*4);
 for(let row=0;row<4;row++)for(let x=0;x<phaseTableWidth;x++){
  const t=x/(phaseTableWidth-1),angle=row<2?27+34*t:row===2?17+14*t:18*t;
  const rgb=integrateSpectrum(bands,nm=>phaseResponse(row,angle,nm));
  const offset=4*(row*phaseTableWidth+x);
  for(let c=0;c<3;c++)data[offset+c]=Math.round(255*Math.min(1,rgb[c]));
  data[offset+3]=255;
 }
 cached=new T.DataTexture(data,phaseTableWidth,4);
 cached.minFilter=cached.magFilter=T.LinearFilter;cached.needsUpdate=true;
 return cached;
}
export const photometeorGLSL=`
uniform sampler2D phaseOptics;
vec3 phaseAt(float row,float t){
 if(t<=0.||t>=1.)return vec3(0.);
 return texture2D(phaseOptics,vec2((.5+511.*t)/512.,(.5+row)/4.)).rgb;
}
vec3 dropletBow(float cosine,float fine){
 if(cosine>-.48||cosine<-.892)return vec3(0.);
 float t=(degrees(acos(clamp(-cosine,-1.,1.)))-27.)/34.;
 return mix(phaseAt(0.,t),phaseAt(1.,t),fine)*smoothstep(0.,.07,t)*(1.-smoothstep(.92,1.,t));
}
vec3 cloudOptics(float cosine,bool ice,float diameter){
 if(cosine<.85)return vec3(0.);
 float angle=degrees(acos(clamp(cosine,-1.,1.)));
 return ice?phaseAt(2.,(angle-17.)/14.):phaseAt(3.,max(.00001,angle*diameter/18.));
}`;
