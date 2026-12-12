// Two air/glass interfaces of a 60-degree prism. A lost exit ray is total
// internal reflection. The receiver is a screen at fixed angular distance.
import {refractiveIndex,spectralBands,wavelengthRGB} from './spectral-optics.js';
const deg=Math.PI/180;
function transmission(n1,n2,c1,c2){
 const rs=(n1*c1-n2*c2)/(n1*c1+n2*c2),rp=(n2*c1-n1*c2)/(n2*c1+n1*c2);
 return 1-(rs*rs+rp*rp)*.5;
}
export function prismPath(incidence,nm,abbe=36){
 const n=refractiveIndex(1.62,abbe,nm),i=incidence*deg;
 const r=Math.asin(Math.sin(i)/n),r2=Math.PI/3-r,s=n*Math.sin(r2);
 if(Math.abs(s)>=1)return null;
 const e=Math.asin(s);
 return {angle:(i+e-Math.PI/3)/deg,power:transmission(1,n,Math.cos(i),Math.cos(r))*transmission(n,1,Math.cos(r2),Math.cos(e))};
}
const line=wavelengthRGB(546.1);
export const greenLine={nm:546.1,rgb:line.map(c=>Math.max(0,c)/Math.max(...line))};
export function prismReceiver(incidence,count,single=false,width=512,weights=null){
 const image=new Float32Array(3*width),nodes=single?[greenLine]:weights??spectralBands(count);
 let power=0;
 for(const {nm,rgb} of nodes){
  const ray=prismPath(incidence,nm);if(!ray)continue;
  power+=ray.power/nodes.length;
  const center=(ray.angle-35)*width/39,spread=.095*width/39;
  for(let x=Math.max(0,Math.floor(center-5*spread));x<Math.min(width,Math.ceil(center+5*spread));x++){
   const v=ray.power*Math.exp(-.5*((x+.5-center)/spread)**2)/(spread*Math.sqrt(2*Math.PI));
   for(let c=0;c<3;c++)image[3*x+c]+=v*rgb[c];
  }
 }
 return {image,power};
}
