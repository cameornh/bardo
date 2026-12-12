// Generate the bench specimen's scalar maps from H. Zell's licensed Haliotis
// iris 01.JPG. The photograph and attribution are linked beside the specimen.
// Usage: node tools/asset-studio/nacre-study-map.mjs path/to/original.jpg
import {readFile,writeFile} from 'node:fs/promises';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {finishResponse,integrateSpectrum,spectralBands} from '../../src/asset-studio/spectral-optics.js';

const photo=await loadImage(await readFile(process.argv[2]));
const size=640,source=createCanvas(size,size),ctx=source.getContext('2d');
// The third view of the composite plate is the interior. Put the long axis
// horizontally, retaining the asymmetry and scars of this individual.
const scale=photo.width/700;
ctx.translate(0,size);ctx.rotate(-Math.PI/2);
ctx.drawImage(photo,465*scale,30*scale,204*scale,282*scale,0,0,size,size);
const input=ctx.getImageData(0,0,size,size),data=input.data;
const output=createCanvas(size,size),out=output.getContext('2d');
const image=out.createImageData(size,size);
const bands=spectralBands(80),clamp=v=>Math.max(0,Math.min(1,v));
const luminance=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const spectral=Array.from({length:128},(_,i)=>{
 const spacing=.73+.58*i/127;
 const rgb=integrateSpectrum(bands,nm=>finishResponse(6,.94,spacing,nm));
 const total=rgb.reduce((a,b)=>a+b);
 return rgb.map(c=>c/total);
});
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const j=(y*size+x)*4;
 const [r,g,b]=[0,1,2].map(c=>linear(data[j+c]/255));
 const total=Math.max(.0001,r+g+b);
 const chroma=[r,g,b].map(c=>c/total);
 let best=0,error=Infinity;
 for(let i=0;i<spectral.length;i++){
  const diff=spectral[i].reduce((sum,c,k)=>sum+(c-chroma[k])**2,0)+.004*((i-59)/128)**2;
  if(diff<error){best=i;error=diff;}
 }
 const Y=luminance(r,g,b);
 // The scar and weathered rim have a warm, less reflective substrate.
 const coat=clamp(1.05-3.5*Math.max(0,(r-g)/total-.035));
 image.data[j]=Math.round(best*255/127);
 image.data[j+1]=Math.round(255*coat);
 image.data[j+2]=Math.round(255*clamp(Math.sqrt(Y)));
 image.data[j+3]=255;
}
out.putImageData(image,0,0);
await writeFile(new URL('../../public/optics-references/nacre-parameters.png',import.meta.url),output.toBuffer('image/png'));
// Sample the outline in the same coordinates as the map. Midpoint of the
// last bright and first black pixels avoids including the plate background.
const radial=Array.from({length:64},(_,i)=>{
 const angle=i*2*Math.PI/64;
 let last=.5;
 for(let r=.5;r<=1.45;r+=.002){
  const x=Math.round(.5*(size-1)*(1+r*Math.cos(angle)));
  const y=Math.round(.5*(size-1)*(1-r*Math.sin(angle)));
  if(x<0||y<0||x>=size||y>=size)break;
  const pos=4*(y*size+x);
  if(Math.max(...data.subarray(pos,pos+3))>34)last=r;
 }
 return +last.toFixed(3);
});
await writeFile(new URL('../../tests/studio-nacre-outline.json',import.meta.url),JSON.stringify(radial)+'\n');
