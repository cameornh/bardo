import {fixtures,runTrial} from './nedo-benchmark.js';

const $=id=>document.getElementById(id);
const ctx=document.querySelector('canvas').getContext('2d');
const pause=()=>new Promise(r=>setTimeout(r,0));
let replays=[];
function draw(){
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  const frame=Number($('pose').value)-1;
  for(const [index,run] of replays.entries()){
    const poses=run.frames[frame];
    if(!poses) continue;
    const x=200+390*index, base=208, scale=690;
    ctx.fillStyle='#d9e8e4';ctx.font='15px system-ui';ctx.fillText(run.label, x-175,23);
    ctx.strokeStyle='#829297';ctx.beginPath();ctx.arc(x,base-.085*scale,.07*scale,0,Math.PI*2);
    ctx.moveTo(x-175,base);ctx.lineTo(x+175,base);ctx.stroke();
    for(const [i,body] of run.bodies.entries()){
      const p=poses[i],line=(a,b)=>{ctx.moveTo(x+p[3*a]*scale,base-p[3*a+1]*scale);ctx.lineTo(x+p[3*b]*scale,base-p[3*b+1]*scale);};
      ctx.strokeStyle=['#f2bd69','#69cfc4','#d4b7e0','#91b8e6'][i%4];ctx.beginPath();
      if(body.triangles) for(let j=0;j<body.triangles.length;j+=3){
        const [a,b,c]=body.triangles.subarray(j,j+3);line(a,b);line(b,c);line(c,a);
      } else for(let j=1;j<p.length/3;j++) line(j-1,j);
      ctx.stroke();
    }
  }
  $('time').textContent=((frame+1)/60).toFixed(3)+' s';
}
function row(label,r){
  const tr=document.querySelector('tbody').insertRow();
  for(const value of [label,r.p50.toFixed(2),r.p95.toFixed(2),(100*r.maxStretch).toFixed(1)+'%',
    (1000*r.penetration).toFixed(2),r.intersections??'—']) tr.insertCell().textContent=value;
}
export async function compare(name=$('fixture').value,budget=$('budget').value){
  $('fixture').value=name;$('budget').value=budget;
  $('run').disabled=$('fixture').disabled=$('budget').disabled=$('pose').disabled=true;
  document.querySelector('tbody').replaceChildren();replays=[];draw();
  let device,validationScope=false;
  try{
    try{
      const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
      if(adapter) device=await adapter.requestDevice();
    }catch{ /* The labeled CPU reference can still run on this device. */ }
    const gpuErrors=[];
    device?.addEventListener('uncapturederror',e=>gpuErrors.push(e.error.message));
    if(device){device.pushErrorScope('validation');validationScope=true;}
    const results=[];
    for(const backend of ['xpbd','xpbd-layer',device?'webgpu':'cpu-ref']){
      const label=backend==='xpbd'?'XPBD · vertex contact · CPU':backend==='xpbd-layer'?'XPBD · layer contact · CPU':backend==='webgpu'?'NeDO · WebGPU':'NeDO · CPU reference';
      const replay={label,bodies:fixtures(name),frames:[]};replays.push(replay);
      const {first,last,...r}=await runTrial(name,backend,{device,budget,onFrame:async (i,p)=>{
        replay.frames.push(p);$('status').textContent=label+' · pose '+(i+1)+' / 36';
        if(i%4===0) await pause();
      }});
      if(device && backend==='webgpu'){
        const validation=await device.popErrorScope();validationScope=false;
        if(validation||gpuErrors.length) throw Error(validation?.message||gpuErrors[0]);
        // Compare the first fixed interval using the identical trained FP32 CPU solver.
        const referenceFrames=name==='Layered fabric'?12:1;
        const ref=await runTrial(name,'cpu-ref',{frames:referenceFrames,budget,onFrame:pause});
        r.parityMaxMm=1000*Math.max(...first.flatMap((p,j)=>Array.from(p,(v,k)=>Math.abs(v-ref.first[j][k]))));
        r.parityPassed=r.parityMaxMm<.1;
        if(referenceFrames>1){
          const pose=replay.frames[referenceFrames-1];
          r.contactPoseMaxMm=1000*Math.max(...pose.flatMap((p,j)=>Array.from(p,(v,k)=>Math.abs(v-ref.last[j][k]))));
        }
      }
      row(label,r);results.push(r);
    }
    $('pose').disabled=false;draw();
    const p=results.at(-1).parityMaxMm;
    $('status').textContent=p===undefined?'Complete · CPU reference fallback':
      (results.at(-1).parityPassed?'Passed':'Failed')+' first-pose CPU comparison · largest coordinate difference '+p.toPrecision(2)+' mm (limit 0.1 mm).'+
      (results.at(-1).contactPoseMaxMm===undefined?'':' At 0.2 s the difference is '+results.at(-1).contactPoseMaxMm.toPrecision(2)+' mm.');
    return results;
  }catch(e){$('status').textContent='Comparison failed · '+e.message;throw e;}
  finally{if(validationScope) await device.popErrorScope();device?.destroy();$('run').disabled=$('fixture').disabled=$('budget').disabled=false;}
}
$('run').onclick=()=>compare().catch(()=>{});
$('pose').oninput=draw;
