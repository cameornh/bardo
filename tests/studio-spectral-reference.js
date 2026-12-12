import {finishes,spectralBands,integrateSpectrum,finishResponse,gratingResponse} from '../src/asset-studio/spectral-optics.js';
import {phaseTexture} from '../src/asset-studio/photometeors.js';
import {prismReceiver} from '../src/asset-studio/spectral-prism.js';
import {primaryBands} from '../src/asset-studio/prism-study.js';

// The fallback plots angular response. Keep the controls usable on machines
// without WebGL and show exactly which representation is being drawn.
export function startCPUReference(){
 const $=id=>document.getElementById(id),canvas=document.createElement('canvas');
 document.querySelector('canvas').replaceWith(canvas);
 const ctx=canvas.getContext('2d'),bands=spectralBands(340);
 finishes.slice(1).forEach((f,i)=>$('finish').add(new Option(f.name,i+1)));
 $('check-coast').hidden=true;$('camera-help').hidden=true;$('reset-camera').hidden=true;
 $('finish').value='6';
 const params=new URLSearchParams(location.search);
 if(params.get('study')==='sky'){$('study').value='sky';$('weather').selectedIndex=Math.min(4,Math.max(0,parseInt(params.get('weather'),10)||0));}
 $('layout').value='Compare angular spectra';$('layout').disabled=true;
 $('validation').textContent='CPU reference · 340-wavelength material integration';
 const table=phaseTexture().image;
 function draw(){
  const choice=$('study').value;for(const id of ['material','sky','prism'])$(id).hidden=id!==choice;
  $('comparison').hidden=choice!=='prism';$('shell-reference').hidden=choice!=='material'||+$('finish').value!==6;
  for(const el of document.querySelectorAll('input'))el.previousElementSibling.value=el.value;
  canvas.width=512;canvas.height=180;const image=ctx.createImageData(512,180);
  const n=$('bands').value==='rgb'?3:+$('bands').value,mono=$('source').selectedIndex===1;
  const rad=Math.PI/180,w=$('weather').selectedIndex;
  let upper=[],lower=[];
  if(choice==='prism'){
   upper=prismReceiver(+$('incidence').value,n,mono,512,n===3?primaryBands:null).image;
   lower=prismReceiver(+$('incidence').value,340,mono).image;
  }
  for(let x=0;x<512;x++){
   let rgb;
   if(choice==='material'){
    const id=+$('finish').value,theta=((x/511-.5)*120-Number($('rotate').value))*rad;
    const light=Number($('light').value)*rad,scale=+$('spacing').value;
    const incidence=Math.abs(Math.cos(theta-.5*light));
    rgb=integrateSpectrum(bands,nm=>id===9?gratingResponse(1200*scale*Math.abs(Math.sin(theta)+Math.sin(theta-light)),nm):finishResponse(id,incidence,scale,nm));
   }else if(choice==='sky'){
    const row=w<2?w:w===4?2:3,drift=w===3?.78+.28*x/511:1;
    const offset=4*(row*512+Math.min(511,Math.round(x*drift)));
    const direct=Number($('elevation').value)>0?Number($('beam').value):0;
    rgb=[0,1,2].map(c=>.06+direct*table.data[offset+c]/255);
   }
   for(let y=0;y<180;y++)for(let c=0;c<3;c++){
    const v=rgb?rgb[c]:(y<90?upper:lower)[3*x+c]*5;
    image.data[4*(y*512+x)+c]=255*Math.max(0,Math.min(1,v))**(1/2.2);
    image.data[4*(y*512+x)+3]=255;
   }
  }
  ctx.putImageData(image,0,0);
  $('reading').textContent=choice==='material'?'Reflectance as the surface normal sweeps through 120°.':choice==='sky'?
   ['27°–61° from antisolar point','27°–61° from antisolar point','0°–18° from sun','0°–18° from sun','17°–31° from sun'][w]:'Receiver angle 35°–74°.';
 }
 document.querySelector('aside').addEventListener('input',draw);draw();
}
