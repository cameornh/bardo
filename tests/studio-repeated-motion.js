import {Hz,runTransport} from '../src/experiments/construction/transport.js';
import {runSwing} from '../src/experiments/construction/swing.js';
import {washStudy} from './studio-bond-wash.js';

const el=id=>document.getElementById(id),read=id=>Number(el(id).value);
const ink=['#086e71','#915124','#5741a4','#b63152','#3c659d','#be6119'];
const row=cells=>'<tr>'+cells.map((c,i)=>i?'<td>'+c+'</td>':'<th scope="row">'+c+'</th>').join('')+'</tr>';
const number=n=>n.toLocaleString('en-US');
function chart(id,series,xlabel,ylabel,xmax,ymax,zones=[]){
 const x=t=>38+435*t/xmax,y=v=>126-100*Math.max(0,v)/ymax;
 const parts=['<svg role="img" aria-label="'+ylabel+' by '+xlabel+'" viewBox="0 0 490 157">'];
 function text(u,v,value,anchor='middle'){
  parts.push('<text fill="currentColor" text-anchor="'+anchor+'" x="'+u+'" y="'+v+'">'+value+'</text>');
 }
 for(const [a,b] of zones)parts.push('<rect fill="#dbe3eb" x="'+x(a)+'" y="26" width="'+(x(b)-x(a))+'" height="100"/>');
 text(38,14,ylabel,'start');
 for(let i=0;i<=4;i++){
  const v=i*ymax/4;
  parts.push('<path d="M38 '+y(v)+'h435" stroke="#d1dce1"/>');
  text(30,y(v)+4,v,'end');
  const t=i*xmax/4;
  text(x(t),145,i===4?xmax+' '+xlabel:Number(t.toFixed(1)),i===4?'end':'middle');
 }
 for(const [i,{data}] of series.entries()){
  const points=data.map(([t,v])=>x(t).toFixed(2)+','+y(v).toFixed(2));
  parts.push('<polyline points="'+points.join(' ')+'" fill="none" stroke-width="2.25" stroke="'+ink[i]+'"/>');
 }
 parts.push('</svg><div class="legend">');
 series.forEach(({name},i)=>parts.push('<span style="--ink:'+ink[i]+'">'+name+'</span>'));
 el(id).innerHTML=parts.join('')+'</div>';
}

function conveyor(){
 const brake=el('pad').checked,capacity=read('capacity')*1e6;
 const config={capacity,speed:read('speed')/60,edits:brake?[{tick:155*Hz,normal:3},{tick:339*Hz,normal:0}]:[],
  checkpoints:Array.from({length:129},(_,i)=>i*5*Hz)};
 const full=runTransport({...config,mode:'full'}),fast=runTransport(config),s=fast.end;
 const equal=['samples','events','end'].every(k=>JSON.stringify(full[k])===JSON.stringify(fast[k]));
 const mass=30000000-s.source-s.bin-s.payload.reduce((a,b)=>a+b,0),energy=s.work-s.heat-s.stored-s.potential;
 el('compare').innerHTML=[full,fast].map((r,i)=>row([i?'Verified turns':'Every step',number(r.solved),
  number(r.skipped),(r.end.bin/1e6).toFixed(2)+' kg',(r.end.work/1e6).toFixed(2)+' J'])).join('');
 const limit=fast.events.find(e=>e.limit);
 const status=el('balance');
 status.classList.toggle('error',!equal||!!mass||!!energy);
 status.textContent=(equal?'All 129 readings and events agree. ':'Mismatch. ')+
  'Balance error '+mass+' mg and '+energy+' µJ. '+(limit?'First limit at '+(limit.tick/Hz).toFixed(3)+' s ('+limit.limit+').':'No inventory limit reached.');
 chart('fill',['Hopper','Source'].map((name,i)=>({name,data:full.samples.map(s=>[s.tick/Hz,(i?s.source:s.bin)/1e6])})),
  's','Mass (kg)'+(brake?'  ·  shaded interval shows brake contact':''),640,32,brake?[[155,339]]:[]);
}
const swing=runSwing(),tumble=runSwing({double:true});
el('pendulum').textContent='The damped swing and tumbling links repeated '+swing.rejected+' and '+tumble.rejected+
 ' return crossings. They skipped '+(swing.skipped+tumble.skipped)+' steps.';
el('drive').onchange=conveyor;
conveyor();

function wash(){
 const load=read('load'),seconds=read('seconds');
 const cases=['Both fibres','One fibre','Neither'].map((name,i)=>({name,...washStudy({load,oneSide:i===1,seconds:i===2?0:seconds})}));
 const series=cases.map(({name,data})=>({name,data:data.map(r=>[r.rinse,r.dryLimit])}));
 series.push({name:'Applied shear',data:[[0,load],[8,load]]});
 chart('strength',series,'rinses','Shear force (N)',8,24);
 el('washResults').innerHTML=cases.map(({name,data,firstBelow})=>row([name,
  (data.at(-1).removed*1000).toFixed(2)+' g',data.at(-1).dryLimit.toFixed(2)+' N',
  firstBelow===null?'None':firstBelow?'Rinse '+firstBelow:'Before rinse'])).join('');
 const residual=Math.max(...cases.flatMap(c=>c.data.map(r=>Math.abs(r.balance)*1e6)));
 el('washStatus').textContent='Largest binder balance error '+residual.toPrecision(2)+' mg.';
}
el('wash').onchange=wash;
wash();

let worker;
function runLift(event){
 event?.preventDefault();
 worker?.terminate();
 worker=new Worker(new URL('./studio-repeated-load.worker.js',import.meta.url),{type:'module'});
 const status=el('liftStatus'),history=[];
 let count=0,maxError=0;
 status.classList.remove('error');
 el('lifts').replaceChildren();
 el('clearance').replaceChildren();
 el('backend').textContent='CPU physics · measuring strain…';
 status.textContent='Solving the bare hitch…';
 function fail(message){
  status.classList.add('error');
  status.textContent=message;
  el('backend').textContent='Run interrupted';
  worker.terminate();
 }
 worker.onerror=e=>fail(e.message);
 worker.onmessage=({data:{error,name,done,result:r,check,total}})=>{
  if(error)return fail(error);
  if(done){
   status.textContent='Tests complete. Stretch and release time vary with solver precision. Use the two extra-pass runs to check sensitivity.';
   worker.terminate();
   return;
  }
  count+=check.samples;
  maxError=Math.max(maxError,check.maxDifference??0);
  el('backend').textContent='CPU physics · '+check.backend+' strain · '+number(count)+' samples'+
   (check.maxDifference===null?'':' · max error '+maxError.toExponential(1));
  const max=Math.max(...r.trace);
  el('lifts').insertAdjacentHTML('beforeend',row([name,(100*Math.max(0,max)).toFixed(1)+' cm',
   (100*r.crossingPeak).toFixed(1)+'%',(1000*r.tailDrift).toFixed(1)+' mm',
   max<.005?'No lift':r.released===null?'Clear':r.released.toFixed(2)+' s']));
  history.push({name,data:r.trace.map((v,i)=>[i/24,v*100])});
  const peak=Math.max(...history.flatMap(h=>h.data.map(pair=>pair[1])));
  chart('clearance',history,'s','Clearance (cm) · shaded interval shows initial lift',8,Math.max(40,Math.ceil(peak/8)*8),[[0,56/24]]);
  status.textContent=history.length+' of '+total+' runs complete. Solving the next load…';
 };
 worker.postMessage({mass:read('mass')/1000,shock:read('shock')});
}
el('rig').onsubmit=runLift;
runLift();
