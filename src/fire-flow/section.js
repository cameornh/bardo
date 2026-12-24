import {vesselRig} from '../../tests/studio-cavity-fixture.js';
import {FireDynamics} from '../asset-studio/fire-dynamics.js';
import {heat,react,surfaceState} from '../asset-studio/material-reactions.js';
import {ROOM} from '../asset-studio/material-air.js';

const $=id=>document.getElementById(id);
const canvas=$('section'),ctx=canvas.getContext('2d');
const color=f=>{
 const v=Math.min(1,Math.max(0,f))*4,i=Math.min(3,Math.floor(v));
 const palette=[[17,45,73],[15,106,128],[117,174,154],[236,142,71],[255,236,151]];
 return 'rgb('+palette[i].map((c,j)=>Math.round(c+(palette[i+1][j]-c)*(v-i))).join(',')+')';
};

async function start(){
 const r=await vesselRig();
 const {sim,w,solver}=r;
 w.fire=new FireDynamics(w);
 const params=new URLSearchParams(location.search);
 const burn=params.get('mode')==='fuel';
 $('mode').value=burn?'fuel':'water';
 $('fill').value=params.get('air')==='spent'?'spent':'fresh';
 $('air').hidden=!burn;$('wall').hidden=burn;
 function restart(){
  params.set('mode',$('mode').value);params.set('air',$('fill').value);
  location.search=params;
 }
 $('mode').onchange=$('fill').onchange=$('restart').onclick=restart;
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const walls=Array.from(sim.bodies.values(),b=>b.field.sites);
 const sites=[];
 if(burn){
  r.box(0,.047,0,.035,.012,.026);
  const record=[...sim.bodies.values()].at(-1);
  const wood=w.palette.get('wood');
  for(const s of record.field.sites){
   const kg=s.mass*wood.density/s.material.density;
   Object.assign(s,surfaceState(wood,s.key,s.position,s.area,kg));
   s.water=0;
   heat(s,(1030-s.t)*s.mass*s.material.heatCapacity);
   sites.push(s);
  }
 }else r.drop(.04,Math.cbrt(.16*.16*.08*3/(4*Math.PI)));
 r.connect();
 const p=solver.at(r.point(-.055,.11,0)),initial=p.oxygen;
 if(burn&&$('fill').value==='spent')p.oxygen=0;
 let steps=0;
 function advance(){
  if(burn&&steps%15===0){
   w.fire.prepare(sim);
   for(const s of sites)react(s,w.air,w.air.at(s.position),.125,0,w.fire);
  }
  if(!burn)for(const [i,faces] of walls.entries())for(const s of faces){
   const T=i===Number($('side').value)?363.15:ROOM;
   heat(s,(T-s.t)*s.mass*s.material.heatCapacity);
  }
  r.advance();steps++;
 }
 function render(){
  const flow=p.flow,g=flow.grid;
  const samples=[];
  let peak=0,roll=0,hot=ROOM,warm=ROOM;
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   const k=g.index(x,y,4);
   const domain=g.fluid[k]?p.flow:p.bath?.grid.fluid[k]?p.bath:null;
   if(!domain)continue;
   const q=domain.grid;
   const u=.5*(q.v[0][k]+q.v[0][k-1]),v=.5*(q.v[1][k]+q.v[1][k-q.stride[1]]);
   const speed=Math.hypot(u,v),T=domain.temperature(k),gas=domain===flow;
   if(gas){peak=Math.max(peak,speed);hot=Math.max(hot,T);}
   else{roll=Math.max(roll,speed);warm=Math.max(warm,T);}
   samples.push({x,y,u,v,speed,T,gas});
  }
  ctx.fillStyle='#63402b';ctx.fillRect(0,0,640,640);
  for(const {x,y,u,v,speed,T,gas} of samples){
   const max=gas?hot-ROOM:warm-ROOM;
   ctx.fillStyle=color((T-ROOM)/Math.max(.0001,max));
   ctx.fillRect(x*80,(7-y)*80,80,80);
   const length=29*speed/(gas?peak:roll);
   if(!(length>2))continue;
   ctx.save();ctx.translate(40+x*80,600-y*80);ctx.rotate(Math.atan2(-v,u));
   ctx.beginPath();ctx.moveTo(-length,0);ctx.lineTo(length,0);
   const head=Math.min(9,length);
   ctx.lineTo(length-head,-head*.6);ctx.moveTo(length,0);ctx.lineTo(length-head,head*.6);
   ctx.lineWidth=5;ctx.strokeStyle='#17243180';ctx.stroke();
   ctx.lineWidth=2.4;ctx.strokeStyle='white';ctx.stroke();ctx.restore();
  }
  if(!burn){ctx.fillStyle='white';ctx.fillRect(0,319,640,2);}
  const values=[
   ['Elapsed',(steps/120).toFixed(2)+' s'],
   ['Gauge pressure',((p.pressure-p.ambient)*.001).toFixed(2)+' kPa'],
   ['Gas peak',(hot-273.15).toFixed(1)+' °C'],
   ['Gas speed',peak.toFixed(3)+' m/s'],
   ...burn?[
    ['Oxygen left',(100*p.oxygen/initial).toFixed(1)+'%'],
    ['Unburned vapour',(p.fuel*1e6).toFixed(2)+' mg'],
    ['Suspended soot',(p.soot*1e6).toFixed(2)+' mg'],
    ['Gas reaction',p.power.toFixed(1)+' W'],
    ['Heat released',((solver.budget.combustionJ+w.fire.totals.releasedJ)/1000).toFixed(3)+' kJ']
   ]:[
    ['Water peak',(warm-273.15).toFixed(3)+' °C'],
    ['Water speed',(roll*1000).toFixed(3)+' mm/s']
   ]
  ];
  for(const [i,text] of values.flat().entries()){
   const dl=$('values'),el=dl.children[i]??dl.appendChild(document.createElement(i%2?'dd':'dt'));
   if(el.textContent!==text)el.textContent=text;
  }
 }
 $('hint').textContent=burn?'A dry wood block starts hot. The walls and lid stay fixed. Try the same heat with the oxygen already spent.':
  'Water fills the lower half. One wall stays at 90 °C and the others at 20 °C. Switch sides to reverse the circulation.';
 let paused=false,last=performance.now(),shown=0,debt=0;
 $('pause').onclick=()=>{
  paused=!paused;$('pause').textContent=paused?'Resume':'Pause';
 };
 function frame(now){
  if(!paused){
   debt=Math.min(.067,debt+Math.max(0,now-last)/1000);
   while(debt>=1/120){advance();debt-=1/120;}
   if(now-shown>=1000/60-.01&&steps){render();shown=now;}
  }
  last=now;requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}
start().catch(e=>{$('hint').textContent=e.message;console.error(e);});
