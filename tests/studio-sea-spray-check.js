import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {packetsPerSource} from '../src/asset-studio/sea-spray.js';

const panel=document.querySelector('#spray-check'),report=panel.querySelector('#report');
const draw=StudioView.prototype.draw,frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const wait=async ms=>{const end=performance.now()+ms;while(performance.now()<end)await frame();};
const control=id=>document.getElementById('studio-'+id);
function set(id,v){control(id).value=v;control(id).dispatchEvent(new Event('input'));}
let view,draws=0;
StudioView.prototype.draw=function(...args){view=this;draws++;return draw.apply(this,args);};

async function run(){
 const url=new URL(location.href);url.searchParams.set('test','wetland');url.searchParams.set('seed','2187');history.replaceState(null,'',url);
 await startStudioApp();document.body.append(panel);
 while(!view?.garden)await frame();
 set('resolution',85);set('lod',200);set('wind-heading',35);
 const land=view.garden.land;
 const [x,z]=worldAtShore(land,1.5,-14),[tx,tz]=worldAtShore(land,-22,13);
 view.camera.position.set(x,3.2,z);view.controls.target.set(tx,1,tz);view.controls.update();
 const spray=view.oceanView.effects.windSpray,original=spray.update.bind(spray);
 let enabled=true;
 spray.update=(...args)=>{if(enabled)original(...args);else spray.mesh.visible=false;};
 const count=()=>spray.mesh.geometry.instanceCount/packetsPerSource;
 async function wind(speed){
  set('wind-speed',speed);await wait(500);
  report.textContent=view.sea.speed+' m/s · '+count()+' recent plume sources';
 }
 for(const button of panel.querySelectorAll('[data-wind]'))button.onclick=()=>wind(+button.dataset.wind);
 async function measure(){
  const buttons=panel.querySelectorAll('button');for(const b of buttons)b.disabled=true;
  const gl=view.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  const lines=[],log=s=>{lines.push(s);report.textContent=lines.join('\n');};
  try{
   for(const speed of [5,17,28]){set('wind-speed',speed);await wait(4500);log(speed+' m/s · '+count()+' recent plume sources');}
   if(!count()||gl.isContextLost())throw Error('Missing storm sources or graphics context');
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   log(w+' × '+h+' · 200% LOD · '+(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL'));
   control('full-pause').click();
   try{
    const read=()=>{view.draw();const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
    enabled=false;read();const baseline=read(),controlImage=read();enabled=true;const withSpray=read();
    const changed=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>4)n++;return 100*n/(w*h);};
    const repeat=changed(baseline,controlImage),effect=changed(controlImage,withSpray);
    log('Frozen storm · '+effect.toFixed(1)+'% of pixels changed by >4/255 · repeat baseline '+repeat.toFixed(1)+'%');
    if(effect<repeat+.5)throw Error('Spray did not visibly alter the storm frame');
   }finally{control('full-pause').click();}
   const bins=[{frames:0,ms:0},{frames:0,ms:0}];
   for(const on of [false,true,true,false]){
    enabled=on;await wait(650);
    const start=performance.now(),first=draws;await wait(3600);
    bins[+on].frames+=draws-first;bins[+on].ms+=performance.now()-start;
   }
   log('Storm, wave clock running · '+bins.map((b,i)=>(1000*b.frames/b.ms).toFixed(1)+' FPS '+(i?'with':'without')+' extra spray').join(' · '));
   if(gl.getError()||gl.isContextLost()||view.renderer.info.programs.some(p=>p.diagnostics?.runnable===false))throw Error('GPU error');
   log('Passed');
  }catch(e){log('Failed · '+e.message);}
  finally{enabled=true;for(const b of buttons)b.disabled=false;}
 }
 panel.querySelector('#measure').onclick=measure;
 if(url.searchParams.has('run'))await measure();else await wind(28);
}
run().catch(e=>{document.body.append(panel);report.textContent='Failed · '+e.message;});
