import * as T from 'three';
import {field,seed,seaLevel,DT,budget} from './model.js';
import {createSolver,validate} from './gpu.js';
import {Hands} from './interaction.js';
import {makeView} from './view.js';

const $=id=>document.getElementById(id),canvas=document.querySelector('canvas'),params=new URLSearchParams(location.search);
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
let f,solver,hands,view,clock=0,pulse=-100,tool='grab',radius=.15,pressed=false,paused=params.has('paused');
let acc=0,last=0,refresh=0,interval=0,frames=0,ticks=0,gpu=false;
let initial,audit=false,measured=-1;
const frameTimes=[];
function reset(){
 view?.dispose();solver?.dispose();
 f=seed(field());hands=new Hands(f);initial=budget(f);measured=-1;
 frameTimes.length=0;$('balance').textContent=$('timings').textContent='';
 clock=0;pulse=-100;pressed=false;acc=0;interval=0;frames=0;ticks=0;
 if(!params.has('flat')){
  hands.basin();
  for(let k=0;k<f.edit.length;k++)f.soil[4*k]+=f.edit[k];
  f.edit.fill(0);f.dirty=false;
 }
 solver=createSolver(renderer,f,gpu);view=makeView(renderer,f,solver,hands);
 view.pose($('view').selectedIndex);
 last=performance.now();refresh=last;hint();
 report();
}
function contactSnapshot(now){
 const includeHistory=audit&&clock-measured>.5;
 if(!includeHistory&&(!gpu||now-refresh<95))return;
 refresh=now;
 if(!includeHistory){solver.sync().catch(fail);return;}
 // Match the hand inventory to this exact submitted tick, even if the user
 // keeps pouring before the asynchronous snapshot arrives.
 const held=hands.total(),carried=hands.liquidTotal(),time=clock,source=f;
 const show=ok=>{
  if(!ok||source!==f||!audit)return;
  measured=time;
  const b=budget(f);
  const solids=b.solids+held-initial.solids,water=carried+b.liquid+b.loss-b.exchange-initial.liquid;
  $('balance').textContent='Drift (mL)   Sand '+(solids*1e6).toFixed(1)+'  ·  Water '+(water*1e6).toFixed(1);
 };
 if(gpu)solver.sync(true).then(show).catch(fail);else show(true);
}
function report(){
 const litres=v=>(v*1000).toFixed(1);
 $('sand').textContent='Grip '+litres(hands.grip?.volume??0)+' L  ·  Stock '+litres(hands.stock)+' L  ·  On rocks '+litres(hands.rocks.reduce((a,r)=>a+r.load,0))+' L';
 $('stats').textContent=(interval>0?(frames/interval).toFixed(1)+' FPS  ·  '+(ticks*DT/interval).toFixed(2)+'×':'4 cm grid')+'  ·  '+clock.toFixed(1)+' s';
 if(audit&&frameTimes.length){
  const sorted=[...frameTimes].sort((a,b)=>a-b);
  const percentile=p=>sorted[Math.ceil(p*sorted.length)-1].toFixed(1);
  $('timings').textContent='Frame (ms)   p50 '+percentile(.5)+'  ·  p95 '+percentile(.95);
 }
}
function frame(now){
 requestAnimationFrame(frame);
 const dt=(now-last)/1000;
 if(dt<.01656)return;
 last=now;
 if(!paused){
  acc=Math.min(.18,acc+dt);
  // The clock follows completed fixed steps. Dropped time remains visible
  // in the speed display even when the CPU fallback cannot keep pace.
  const start=performance.now();
  while(acc>=DT){
   hands.step();
   solver.tick({rocks:hands.rocks,press:hands.drag?.press?hands.drag.r:null,sea:seaLevel(clock,+$('waves').value/100,pulse)});
   clock+=DT;ticks++;acc-=DT;
   if(!gpu&&performance.now()-start>24)break;
  }
  contactSnapshot(now);
  frameTimes.push(dt*1000);if(frameTimes.length>180)frameTimes.shift();
 }
 view.draw(clock);
 interval+=dt;frames++;if(interval>.62){report();frames=0;interval=ticks=0;}
}
function stop(){
 pressed=false;
 if(hands){hands.last=null;hands.drag=null;hands.pouring=null;}
}
function change(t){
 stop();
 if(t!==tool)hands?.drop();
 tool=t;
 for(const btn of document.querySelectorAll('[data-tool]'))btn.setAttribute('aria-pressed',String(btn.dataset.tool===t));
 hint();
 if(view)view.brush.visible=false;
}
function hint(){
 if(tool==='grab'){
  $('hint').textContent=hands?.grip?'Move to carry  ·  Wheel changes lift  ·  Click or Esc to drop  ·  H hides controls':
    'Click sand to lift  ·  Hold and right-click to change size  ·  Right drag to orbit  ·  Wheel to zoom  ·  H hides controls';
  return;
 }
 $('hint').textContent=({dig:'Drag to dig a channel',pour:'Hold to pour onto sand or a rock',roll:'Drag a rock to roll it, hold Shift to press down'})[t]+'  ·  Right drag to orbit  ·  Wheel to zoom  ·  H hides controls';
}
function move(e){
 if(!view)return;
 const hit=view.pick(e.clientX,e.clientY,!!hands.grip||tool==='pour'||(tool==='roll'&&!pressed));
 const p=hit?.point;
 view.brush.visible=!!p&&tool!=='roll'&&!document.body.classList.contains('clean');
 if(!p)return;
 view.brush.position.copy(p);view.brush.position.y+=.008;view.brush.scale.setScalar(radius);
 if(paused)return;
 if(hands.grip){
  if(!e.buttons){hands.grip.targetX=p.x;hands.grip.targetZ=p.z;}
  return;
 }
 if(!pressed)return;
 if(tool==='dig')hands.cut(p.x,p.z,radius);
 if(tool==='pour')hands.pouring={x:p.x,z:p.z,radius};
 if(tool==='roll'&&hands.drag){hands.drag.x=p.x+hands.drag.dx;hands.drag.z=p.z+hands.drag.dz;hands.drag.press=e.shiftKey;}
}
// Intercept sizing before OrbitControls sees the right button or wheel.
// Pointerdown is only delivered for the first button of a chord.
canvas.addEventListener('mousedown',e=>{
 if(e.button!==2||!pressed||tool!=='grab')return;
 e.stopImmediatePropagation();e.preventDefault();
 const sizes=[80,45,26,15,8];
 $('radius').value=sizes.find(v=>v<Math.round(radius*100))??80;
 $('radius').oninput({target:$('radius')});move(e);
},true);
canvas.addEventListener('wheel',e=>{
 if(!hands?.grip||paused)return;
 e.preventDefault();e.stopImmediatePropagation();
 const h=hands.grip;
 h.height=T.MathUtils.clamp(h.height-e.deltaY*(e.deltaMode ? .08 : .002),.015,2.6);
},{capture:true,passive:false});
canvas.onpointerdown=e=>{
 if(!view||e.button!==0||paused)return;
 if(hands.grip){hands.drop();hint();report();return;}
 if(tool==='roll'){
  const r=view.pick(e.clientX,e.clientY,true)?.rock,p=view.pick(e.clientX,e.clientY)?.point;
  if(!r||!p)return;
  hands.drag={r,x:r.x,z:r.z,dx:r.x-p.x,dz:r.z-p.z};
 }
 pressed=true;canvas.setPointerCapture(e.pointerId);move(e);
};
canvas.onpointermove=move;
canvas.onpointerleave=()=>{if(view)view.brush.visible=false;};
canvas.onpointerup=e=>{
 if(e.button!==0)return;
 if(pressed&&tool==='grab'&&!paused){
  const p=view.pick(e.clientX,e.clientY)?.point;
  if(p){
   solver.refreshGrip(p.x,p.z,radius);
   hands.grab(p.x,p.z,radius);hint();report();
  }
 }
 stop();
};
canvas.onpointercancel=window.onblur=stop;
canvas.oncontextmenu=e=>e.preventDefault();
for(const btn of document.querySelectorAll('[data-tool]'))btn.onclick=()=>change(btn.dataset.tool);
$('radius').oninput=e=>{radius=e.target.value/100;$('size').textContent=e.target.value+' cm';};
$('waves').oninput=e=>{$('waveSize').textContent=e.target.value+' cm';};
$('view').onchange=()=>{if(view){view.brush.visible=false;view.pose($('view').selectedIndex);}};
$('audit').onclick=()=>{
 audit=!audit;$('audit').setAttribute('aria-pressed',String(audit));
 $('timings').textContent=$('balance').textContent='';measured=-1;
 if(view)report();
};
$('send').onclick=()=>{if(paused)$('pause').click();pulse=clock;};
$('outlet').onclick=()=>{if(!hands)return;if(paused)$('pause').click();stop();hands.outlet();};
$('reset').onclick=()=>{if(view)reset();};
$('pause').textContent=paused?'Play':'Pause';
$('pause').onclick=()=>{stop();paused=!paused;$('pause').textContent=paused?'Play':'Pause';report();};
window.onkeydown=e=>{
 if(e.key==='Shift'&&hands?.drag)hands.drag.press=true;
 if(e.repeat)return;
 if(e.key.toLowerCase()==='h'){document.body.classList.toggle('clean');if(view)view.brush.visible=false;}
 if(e.key.toLowerCase()==='d')$('audit').click();
 if(e.key===' '&&e.target===document.body){e.preventDefault();$('pause').click();}
 if(e.key.toLowerCase()==='g')change('grab');
 if(e.key==='Escape'){stop();hands?.drop();hint();if(hands)report();}
 if('123'.includes(e.key))change(['dig','pour','roll'][+e.key-1]);
};
window.onkeyup=e=>{if(e.key==='Shift'&&hands?.drag)hands.drag.press=false;};
window.onresize=()=>view?.resize();
function fail(err){$('status').textContent=err.message;console.error(err);}
async function start(){
 let err=null;
 if(!params.has('cpu'))try{err=await validate(renderer);}catch(error){console.warn(error);}
 gpu=err!==null&&Number.isFinite(err)&&err<.001;
 $('backend').textContent=(gpu?'GPU · WebGL 2':'CPU reference')+'  ·  320 × 240'+(err===null?'':'  ·  Δ '+err.toExponential(1));
 $('backend').title='Peak difference from CPU after 12 steps. The hand, grains and rigid contacts run on CPU.';
 $('status').textContent='';change('grab');reset();
 requestAnimationFrame(frame);
}
start().catch(fail);
