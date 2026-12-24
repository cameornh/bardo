import {FireBox,stepTime} from './model.js';
import {createReactionGPU} from './gpu.js';
import {createView} from './view.js';
import {PlumeSamples} from './quadrature.js';

const ui=id=>document.getElementById(id);
const render=createView(ui);
let model,samples,gpu,paused=false,single=false,reset=true,pendingAir=false,spark=false;
let vessel=new URLSearchParams(location.search).get('mode')==='vessel';
ui('vectors').checked=vessel;
let last=performance.now(),shown=0,debt=0,since=last,frames=0,initial=0;
const unit=(v,n,s)=>v.toFixed(n)+' '+s;
const input=id=>Number(ui(id).value);
const air=()=>[input('wind'),input('vent')/12];

function controls(){
 ui('opening').value=Math.round(input('vent')/12*100)+'%';
 ui('speed').value=unit(input('wind'),2,'m/s');
 ui('flow').value=unit(input('fuel'),1,'g/s');
 ui('temp').value=unit(input('wall'),0,'°C');
 ui('run').textContent=paused?'Resume':'Pause';ui('step').disabled=!paused;
 ui('vessel').setAttribute('aria-pressed',String(vessel));
 ui('burner').setAttribute('aria-pressed',String(!vessel));
 ui('sealedSettings').hidden=!vessel;ui('fireSettings').hidden=ui('compute').hidden=vessel;
 ui('section').textContent=vessel?'16 cm sealed cube · central section':'1.3 m chamber · 30 cm deep';
 ui('hint').textContent=vessel?'The other five walls stay at 20 °C. Switch the heated wall and watch the circulation turn.':
  'Close the vents to starve the flame, or cut the fuel to watch the smoke clear. Changing the obstacle restarts the run.';
 ui('device').textContent=vessel?'CPU · vessel pressure and gas flow at 120 Hz':
  'CPU flow at 48 Hz · '+(activeGPU()?'WebGPU reaction · verified':'CPU reaction'+(gpu?' · WebGPU verified':' · '+gpuStatus));
}
const activeGPU=()=>ui('backend').value==='gpu'?gpu:null;
let gpuStatus='checking WebGPU';
function fallback(error){
 gpu?.dispose();gpu=null;gpuStatus=error.message;
 ui('backend').value='cpu';ui('gpu').disabled=true;controls();
}
let checking;
function checkBackend(){
 if(checking)return;
 checking=createReactionGPU().then(result=>{
  gpu=result;ui('gpu').disabled=false;ui('backend').value=gpu.gpuMs<gpu.cpuMs?'gpu':'cpu';
  ui('backend').title='Median reaction time including transfers, '+gpu.cpuMs.toFixed(2)+' ms CPU and '+
   gpu.gpuMs.toFixed(2)+' ms WebGPU. Maximum errors per cell, '+gpu.massError.toExponential(2)+' kg and '+gpu.heatError.toExponential(2)+' J';
  controls();
 },fallback);
}

function show(){
 const s=model.stats();
 const values=vessel?[
  ['Mean gas',unit(s.T-273.15,1,'°C')],['Gauge pressure',unit(s.gauge/1000,2,'kPa')],
  ['Peak speed',unit(s.max,2,'m/s')],['Net heat',unit(s.heat,1,'J')]]:[
  ['Heat release',unit(s.power/1000,1,'kW')],['Peak gas',unit(s.peakK-273.15,0,'°C')],
  ['O₂ remaining',unit(s.oxygen*100,1,'%')],['Airborne soot',unit(s.smoke*1000,3,'g')]];
 const dl=ui('readings');
 for(const [i,text] of values.flat().entries()){
  const e=dl.children[i]??dl.appendChild(document.createElement(i%2?'dd':'dt'));
  if(e.textContent!==text)e.textContent=text;
 }
 ui('time').value=(vessel?'':unit(model.stock*1000,1,'g left')+' · ')+unit(model.time,2,'s');
 render(model,vessel,samples);
}
let dirty=true;
for(const id of ['burner','vessel'])ui(id).onclick=()=>{
 if(vessel===(id==='vessel'))return;
 vessel=!vessel;reset=true;ui('vectors').checked=vessel;controls();
 const url=new URL(location.href);
 url.searchParams.set('mode',id);history.replaceState(null,'',url);
};
ui('run').onclick=()=>{paused=!paused;debt=0;controls();};
ui('step').onclick=()=>{single=true;};
ui('restart').onclick=ui('obstacle').onchange=()=>{reset=true;};
ui('ignite').onclick=()=>{spark=true;single=paused;};
for(const e of document.querySelectorAll('input, #view, #backend, #side'))e.oninput=()=>{
 if(e.id==='wind'||e.id==='vent')pendingAir=true;
 controls();dirty=true;
};
async function frame(now){
 const elapsed=Math.min(.1,(now-last)*.001);
 last=now;
 if(reset){
  model?.dispose?.();reset=pendingAir=spark=single=false;
  const [wind,vent]=air();
  model=vessel?await (await import('./sealed.js')).sealedBox(input('side'),input('wall')):
   new FireBox({wind,vent,feed:input('fuel')*.001,obstacle:ui('obstacle').value});
  if(!vessel){samples=new PlumeSamples(model.grid);checkBackend();}
  since=last=performance.now();initial=model.time;frames=debt=0;dirty=true;
  if(reset)return;
 }else if(!paused)debt=Math.min(.1,debt+elapsed);
 if(!vessel&&pendingAir){model.setAir(...air());pendingAir=false;}
 const dt=vessel?1/120:stepTime;
 const count=single?1:Math.min(vessel?6:2,Math.floor(debt/dt));
 for(let i=0;i<count;i++){
  if(vessel)model.step(input('side'),input('wall'));
  else{
   model.feed=input('fuel')*.001;
   if(spark){model.ignite();spark=false;}
   try{await model.step(dt,activeGPU());}catch(e){if(!gpu)throw e;fallback(e);}
   samples.step(model,dt);
  }
  debt=single?0:Math.max(0,debt-dt);single=false;dirty=true;
  if(reset||paused)break;
 }
 if(!reset&&dirty&&now-shown>=1000/60-.001){show();frames++;shown=now;dirty=false;}
 if(now-since>=1000){
  ui('rate').textContent=paused?'Paused':unit(1000*frames/(now-since),0,'FPS')+' · '+((model.time-initial)*1000/(now-since)).toFixed(2)+'× physics';
  initial=model.time;frames=0;since=now;
 }
}
async function loop(t){
 try{await frame(t);requestAnimationFrame(loop);}
 catch(e){console.error(e);ui('device').textContent=e.message;}
}
controls();requestAnimationFrame(loop);
