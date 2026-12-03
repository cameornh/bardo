import {breakdown} from './studio-frame-timing.js';
const $=s=>document.querySelector(s);
if(window!==parent&&location.search==='?route'){
 document.body.replaceChildren();
 document.body.style.margin='0';
 window.profile=parent.profile;
 import('./studio-frame-route.js').catch(e=>window.profile.finish(String(e)));
}else $('#run').onclick=()=>{
 const frame=document.createElement('iframe'),rows=[];
 const status=$('[role=status]');
 let timeout,active=true;
 function finish(message){
  if(!active)return;
  active=false;clearTimeout(timeout);
  document.removeEventListener('visibilitychange',hide);
  delete window.profile;
  frame.contentWindow.dispatchEvent(new Event('pagehide'));
  frame.remove();
  status.textContent=message;
  $('#graphics').disabled=$('#run').disabled=false;$('#stop').disabled=true;
  render(true);
 }
 function render(done){
  const body=$('tbody'),summary=[];
  body.replaceChildren();
  function line(label,frames){
   if(!frames.some(r=>r.sim>0))return;
   const s=breakdown(frames),tr=body.insertRow();
   summary.push({label,...s});
   for(const v of [label,s.fps.toFixed(2),s.realtime.toFixed(2)+'×',s.maxMs,s.draw,s.physics,s.animals,s.other,s.gpu,s.samples,
    s.busy+'/'+s.checks,s.maxWind,s.limited])tr.insertCell().textContent=typeof v==='number'?v.toFixed(0):v??'—';
  }
  for(let i=0;i<rows.length;i+=12)line(rows[i].phase,rows.slice(i,i+12));
  if(rows.length)line('Total',rows);
  const total=summary.find(s=>s.label==='Total');
  $('#limits').textContent=total?
   'Time excluded by catch-up cap '+(total.clockLoss/1000).toFixed(2)+' s · Wind queue limit '+(total.windLoss/1000).toFixed(2)+' s · Timing overhead '+total.probe.toFixed(1)+' ms/frame'+
   (total.batches?' · '+total.batches+' wind batches averaging '+total.compute.toFixed(1)+' ms processing / '+total.roundTrip.toFixed(1)+' ms round trip':' · No wind batches measured'):'';
  if(done)$('pre').textContent=JSON.stringify({summary,rows},(_,v)=>typeof v==='number'?+v.toFixed(3):v,2);
 }
 function hide(){if(document.hidden)finish('Stopped while hidden');}
 function watch(ms){clearTimeout(timeout);timeout=setTimeout(()=>finish('Stopped after timeout'),ms);}
 $('#graphics').disabled=$('#run').disabled=true;$('#stop').disabled=false;
 $('#stop').onclick=()=>finish('Stopped');
 document.addEventListener('visibilitychange',hide);
 $('pre').textContent=$('#backend').textContent='';render(false);
 status.textContent='Preparing Shell Island';
 watch(45000);
 window.profile={graphics:$('#graphics').checked,finish,ready:label=>$('#backend').textContent=label,
  progress:phase=>{status.textContent=phase;watch(5000);},
  sample:row=>{watch(5000);rows.push(row);if(rows.length%12===0)render(false);}};
 frame.src='?route';
 $('#preview').replaceChildren(frame);
};
