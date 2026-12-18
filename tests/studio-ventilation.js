import {Chamber,shutters} from '../src/experiments/construction/chamber.js';

const el=id=>document.getElementById(id),put=(id,value)=>el(id).textContent=value;
const names=['Open face','Sealed','Low opening','Adjustable'];
const colors=['#236390','#a24a32','#856a21','#087363'];
const rows=names.map((name,i)=>{
  const tr=document.querySelector('tbody').insertRow();
  tr.style.setProperty('--line',colors[i]);
  tr.innerHTML='<th><span></span>'+name+'</th>'+'<td></td>'.repeat(8);
  const key=document.createElement('span');key.style.setProperty('--line',colors[i]);key.textContent=name;
  el('legend').append(key);
  return tr.cells;
});
let runs,mode,paused,previous=0,owed=0,history,stride;
function air(){
  const temp=+el('ambient').value;
  put('air',temp+' °C');
  for(const s of runs)s.setAmbient(temp+273.15);
}
function gaps(){
  const low=+el('low').value/100,high=+el('high').value/100;
  put('lo',Math.round(100*low)+' cm');put('hi',Math.round(100*high)+' cm');
  runs[2].setPanels(shutters(low+high,0));runs[3].setPanels(shutters(low,high));
  el('panel').setAttribute('y',16+168*high);el('panel').setAttribute('height',168*(1-low-high));
}
function sample(s){
  return {air:s.gasK-273.15,o2:s.oxygen*100,power:s.fuel.flameW/1000,water:s.sample.state.mass?s.sample.state.t-273.15:null,
    ice:s.sample.iceKg*1000,steam:s.sample.steamKg*1000};
}
function record(){
  history.push([runs[0].time,...runs.map(sample)]);
  if(history.length>=1600){history=history.filter((_,i)=>i%2===0);stride*=2;}
}
function pause(value){paused=value;put('pause',paused?'Resume':'Pause');}
function start(kind,resetAir=true){
  mode=kind;pause(false);owed=0;history=[];stride=4;
  if(resetAir)el('ambient').value=kind==='cold'?-15:20;
  const cold=kind==='cold',wet=kind==='wet';
  for(const id of ['dry','wet','cold'])el(id).classList.toggle('primary',id===kind);
  runs=names.map(()=>new Chamber({ambient:+el('ambient').value+273.15,ignitionJ:cold?0:120000,moisture:wet ? .3 : 0}));
  runs[1].setPanels(shutters(0,0));gaps();air();record();
  if(resetAir){el('speed').value=cold?'240×':'10×';el('graph').value=cold?'ice':'air';}
  put('setup','Each chamber starts with 400 g of wood'+(wet?' carrying 120 g of water':'')+' and a separate 250 g fresh water sample at 20 °C. '+(cold?'No heat pulse. Raise the outside temperature to melt the ice.':'A single 120 kJ pulse heats the wood. No further ignition energy is supplied.'));
}
for(const id of ['dry','wet','cold'])el(id).onclick=()=>start(id);
el('reset').onclick=()=>start(mode,false);
el('pause').onclick=()=>pause(!paused);
el('ambient').oninput=air;
el('low').oninput=el('high').oninput=gaps;
function plot(){
  const c=el('trace'),ctx=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight;
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  ctx.clearRect(0,0,w,h);
  const key=el('graph').value,end=Math.max(10,runs[0].time),top=14,base=h-32;
  let min=0,max=key==='o2'?100:1;
  for(const point of history)for(let i=1;i<=4;i++){
    const y=point[i][key];min=Math.min(min,y);max=Math.max(max,y);
  }
  const unit=10**Math.floor(Math.log10((max-min)/4));
  const tick=unit*Math.ceil((max-min)/(4*unit));
  min=Math.floor(min/tick)*tick;max=Math.ceil(max/tick)*tick;
  const x=t=>46+t/end*(w-72),y=value=>base-(value-min)/(max-min)*(base-top);
  ctx.font='12px system-ui';ctx.fillStyle='#425d57';ctx.textAlign='right';
  for(let v=min;v<=max+tick*.01;v+=tick){
    ctx.fillText(+v.toFixed(2),38,y(v)+4);ctx.fillStyle='#d4dcd6';ctx.fillRect(46,y(v),w-72,1);ctx.fillStyle='#425d57';
  }
  ctx.textAlign='center';
  for(let i=0;i<=4;i++)ctx.fillText(Math.round(end*i/4)+' s',x(end*i/4),h-10);
  for(let i=0;i<4;i++){
    ctx.beginPath();ctx.strokeStyle=colors[i];ctx.lineWidth=i===3?2.8:1.8;
    ctx.setLineDash([[],[6,4],[3,3],[]][i]);
    for(const p of history)if(p[i+1][key]!=null)ctx.lineTo(x(p[0]),y(p[i+1][key]));
    ctx.stroke();
  }
}
function draw(){
  const s=runs[3],v=sample(s),neutral=s.neutral;
  put('clock',s.time.toFixed(1)+' s');put('inside',Math.round(v.air)+' °C air');put('outside',el('air').value);
  put('sample',v.water==null?'Empty':Math.round(v.water)+' °C sample');put('burn',v.power.toFixed(1)+' kW flame');
  put('readout',(1000*s.flow).toFixed(1)+' L/s exchange · '+Math.round(v.o2)+'% O₂ left');
  el('neutral').setAttribute('d',neutral===null?'':'M28 '+(184-168*neutral)+'h162');
  let arrows='';
  if(neutral!==null)for(const {lo,hi} of s.bands){
    for(const [a,b] of [[lo,Math.min(hi,neutral)],[Math.max(lo,neutral),hi]]){
      if(b<=a)continue;
      const inward=(a<neutral)===(s.gasK>s.air.temperature);
      arrows+='M'+(inward?234:158)+' '+(184-84*(a+b))+'h'+(inward?-76:76);
    }
  }
  el('flow').setAttribute('d',arrows);
  runs.forEach((r,i)=>{
    const a=sample(r);
    [Math.round(a.air)+' °C',(r.flow*1000).toFixed(1)+' L/s',a.o2.toFixed(1)+'%',a.power.toFixed(1)+' kW',
      Math.round(r.fire.totals.releasedJ/1000)+' kJ',a.water==null?'Empty':a.water.toFixed(1)+' °C',a.ice.toFixed(1)+' g',a.steam.toFixed(1)+' g']
      .forEach((v,j)=>rows[i][j+1].textContent=v);
  });
  el('gas').setAttribute('fill',s.gasK>300?'#f6e4cf':'#e2eff4');
  plot();
}
function frame(t){
  requestAnimationFrame(frame);
  if(t-previous<50)return;
  if(!paused&&previous){
    owed+=Math.min(.25,(t-previous)/1000)*parseInt(el('speed').value,10)*8;
    while(owed>=1){
      for(const r of runs)r.step();
      if((runs[0].time*8)%stride===0)record();
      owed--;
    }
  }
  previous=t;draw();
}
start('dry');requestAnimationFrame(frame);
