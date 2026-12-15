import * as T from 'three';
import {field,seed,seaLevel,DT,budget} from './model.js';
import {createSolver,validate} from './gpu.js';
import {archDrop} from './example.js';
import {Hands} from './interaction.js';
import {makeView} from './view.js';

const $=id=>document.getElementById(id),canvas=document.querySelector('canvas'),params=new URLSearchParams(location.search);
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
let f,solver,hands,view,clock=0,pulse=-100,tool='grab',radius=.15,pressed=false,paused=params.has('paused');
let acc=0,last=0,refresh=0,interval=0,frames=0,ticks=0,gpu=false;
let initial,audit=false,measured=-1,pointer=null;
const frameTimes=[],keys=new Set();
let packRadius=.1,looseRadius=.15;
let demo=false;
function reset(showDrops=false){
 if(showDrops){
  change('grab');$('view').selectedIndex=6;
  $('radius').value=15;$('radius').oninput({target:$('radius')});
 }
 demo=showDrops;
 view?.dispose();solver?.dispose();
 f=seed(field());hands=new Hands(f);initial=budget(f);measured=-1;
 frameTimes.length=0;$('balance').textContent=$('timings').textContent='';
 clock=0;pulse=-100;pressed=false;acc=0;interval=0;frames=0;ticks=0;
 if(!params.has('flat')){
  hands.basin();
  for(let k=0;k<f.edit.length;k++){f.soil[4*k]+=f.edit[k];f.soil[4*k+1]+=f.moisture[k];}
  f.moisture.fill(0);f.moistureDirty=false;
  f.edit.fill(0);f.dirty=false;
  if(params.has('arch')&&!demo)hands.arch();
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
 const held=hands.total(),carried=hands.liquidTotal()+hands.packed.evaporated,time=clock,source=f;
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
 const litres=v=>(v*1000).toFixed(1),s=hands.packed;
 $('structure').textContent=s.cells.size||s.eroded||s.shed?
  '3D sand '+litres(s.volume)+' L'+(s.cells.size?' ('+Math.round(100*s.liquid/(.3*s.volume))+'% wet)':'')+
  '  ·  Scoured '+litres(s.eroded)+' L  ·  Shed '+litres(s.shed)+' L':'';
 $('sand').textContent='Grip '+litres(hands.grip?.volume??0)+' L'+(hands.grip?' ('+Math.round(100*hands.grip.wet)+'% wet)':'')+'  ·  Stock '+litres(hands.stock)+' L'+'  ·  On rocks '+litres(hands.rocks.reduce((a,r)=>a+r.load,0))+' L';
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
   if(demo){
    demo=archDrop(hands,hands.stepIndex,solver.refreshGrip);
    if(!demo)hint();
   }
   hands.step(solver.refreshGrip);
   solver.tick({rocks:hands.rocks,press:hands.drag?.press?hands.drag.r:null,sea:seaLevel(clock,+$('waves').value/100,pulse)});
   clock+=DT;ticks++;acc-=DT;
   if(!gpu&&performance.now()-start>24)break;
  }
  contactSnapshot(now);
  frameTimes.push(dt*1000);if(frameTimes.length>180)frameTimes.shift();
 }
 if(view.travel(keys,Math.min(.09,dt))&&pointer)move(pointer);
 view.draw(clock);
 interval+=dt;frames++;if(interval>.62){report();frames=0;interval=ticks=0;}
}
function stop(){
 pressed=false;
 pointer=null;
 if(hands){hands.last=null;hands.drag=null;hands.pouring=null;}
}
function change(t){
 demo=false;stop();
 if(t!==tool)hands?.drop();
 if(tool==='pack')packRadius=radius;else looseRadius=radius;
 tool=t;
 radius=tool==='pack'?packRadius:looseRadius;
 const slider=$('radius');
 slider.min=tool==='pack'?6:8;slider.max=tool==='pack'?20:80;
 slider.value=Math.round(radius*100);$('size').textContent=slider.value+' cm';
 for(const btn of document.querySelectorAll('[data-tool]'))btn.setAttribute('aria-pressed',String(btn.dataset.tool===t));
 hint();
 if(view)view.brush.visible=false;
}
function hint(){
 if(demo){$('hint').textContent='Building an arch with five wet drops  ·  Click the beach to take over';return;}
 if(tool==='grab'){
  $('hint').textContent=hands?.grip?'Move to carry  ·  Wheel changes lift  ·  Click to drop  ·  Hold still for wet sand to stick, flick to scatter':
    'Click to lift  ·  Drop wet scoops to stack  ·  Hold and right-click to resize  ·  WASD to move  ·  Right drag to orbit  ·  Wheel to zoom  ·  H hides controls';
  return;
 }
 $('hint').textContent=({pack:'Click or drag to build from stock  ·  Dig to refill or carve',dig:'Drag to dig a channel or carve packed sand',pour:'Hold to pour onto sand or a rock',roll:'Drag a rock to roll it, hold Shift to press down'})[tool]+'  ·  WASD to move  ·  Right drag to orbit  ·  Wheel to zoom  ·  H hides controls';
}
function move(e){
 if(!view)return;
 pointer=e;
 const hit=view.pick(e.clientX,e.clientY,!!hands.grip||tool==='pour'||(tool==='roll'&&!pressed),tool!=='roll');
 const p=hit?.point;
 view.brush.visible=!!p&&tool!=='roll'&&!document.body.classList.contains('clean');
 if(!p)return;
 view.brush.position.copy(p);view.brush.position.y+=.008;view.brush.scale.setScalar(radius);
 if(paused||demo)return;
 if(hands.grip){
  if(!e.buttons){hands.grip.targetX=p.x;hands.grip.targetZ=p.z;hands.grip.targetY=hit.packed?p.y:undefined;}
  return;
 }
 if(!pressed)return;
 if(tool==='pack'){
  const r=radius;
  if(!hands.last||p.distanceTo(hands.last)>.57*r){
   hands.last=p.clone();hands.packed.build(hands,p.x,p.y,p.z,r);
   $('hint').textContent=hands.stock<.000064?'Dig more sand to refill the stock':'Click to add another layer  ·  Dig or grab to carve  ·  WASD to move';
   report();
  }
 }
 if(tool==='dig'){
  if(hit.packed){hands.last=null;hands.packed.cut(hands,p.x,p.y,p.z,radius,false);}
  else hands.cut(p.x,p.z,radius);
 }
 if(tool==='pour')hands.pouring={x:p.x,z:p.z,radius,height:hit.packed?p.y:undefined};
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
 if(!hands?.grip||paused||demo)return;
 e.preventDefault();e.stopImmediatePropagation();
 const h=hands.grip;
 h.height=T.MathUtils.clamp(h.height-e.deltaY*(e.deltaMode ? .08 : .002),.015,2.6);
},{capture:true,passive:false});
canvas.onpointerdown=e=>{
 if(!view||e.button!==0||paused)return;
 if(demo){demo=false;hint();}
 if(hands.grip){hands.drop();hint();report();return;}
 if(tool==='roll'){
  const r=view.pick(e.clientX,e.clientY,true)?.rock,p=view.pick(e.clientX,e.clientY)?.point;
  if(!r||!p)return;
  hands.drag={r,x:r.x,z:r.z,dx:r.x-p.x,dz:r.z-p.z};
 }
 pressed=true;canvas.setPointerCapture(e.pointerId);move(e);
};
canvas.onpointermove=move;
canvas.onpointerleave=()=>{pointer=null;if(view)view.brush.visible=false;};
canvas.onpointerup=e=>{
 if(e.button!==0)return;
 if(pressed&&tool==='grab'&&!paused){
  const hit=view.pick(e.clientX,e.clientY,false,true),p=hit?.point;
  if(p){
   solver.refreshGrip(p.x,p.z,radius);
   if(hit.packed)hands.packed.cut(hands,p.x,p.y,p.z,radius,true);
   else hands.grab(p.x,p.z,radius);
   hint();report();
  }
 }
 stop();pointer=e;
};
canvas.onpointercancel=stop;
window.onblur=()=>{keys.clear();stop();};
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
$('demo').onclick=()=>{if(view){if(paused)$('pause').click();reset(true);}};
$('reset').onclick=()=>{if(view)reset();};
$('pause').textContent=paused?'Play':'Pause';
$('pause').onclick=()=>{stop();paused=!paused;$('pause').textContent=paused?'Play':'Pause';report();};
window.onkeydown=e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){
  keys.add(e.code);if(e.code.startsWith('Key'))e.preventDefault();
 }
 if(e.key==='Shift'&&hands?.drag)hands.drag.press=true;
 if(e.repeat)return;
 if(e.key.toLowerCase()==='h'){document.body.classList.toggle('clean');if(view)view.brush.visible=false;}
 if(e.key.toLowerCase()==='i')$('audit').click();
 if(e.key===' '&&e.target===document.body){e.preventDefault();$('pause').click();}
 if(e.key.toLowerCase()==='g')change('grab');
 if(e.key==='Escape'){demo=false;stop();hands?.drop();hint();if(hands)report();}
 if('1234'.includes(e.key))change(['dig','pour','roll','pack'][+e.key-1]);
};
window.onkeyup=e=>{keys.delete(e.code);if(e.key==='Shift'&&hands?.drag)hands.drag.press=false;};
window.onresize=()=>view?.resize();
function fail(err){$('status').textContent=err.message;console.error(err);}
async function start(){
 let err=null;
 if(!params.has('cpu'))try{err=await validate(renderer);}catch(error){console.warn(error);}
 gpu=err!==null&&Number.isFinite(err)&&err<.001;
 $('backend').textContent=(gpu?'GPU · WebGL 2':'CPU reference')+'  ·  320 × 240'+(err===null?'':'  ·  Δ '+err.toExponential(1));
 $('backend').title='Peak difference from CPU after 12 steps and an overlapping grip read. Water and sediment run on the selected backend. The hand, grains, 3D drying, scour and support run on CPU.';
 $('status').textContent='';change('grab');reset(params.has('erosion'));
 requestAnimationFrame(frame);
}
start().catch(fail);
