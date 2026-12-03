import {checkFrame,summarize,comparePhase,regression} from './coastal-endurance-metrics.js';

const $=id=>document.getElementById(id);
const key=scene=>'coastal-playback-v1-'+scene;
const seconds=x=>x.toFixed(2);
let active;
for(const scene of ['studio','sand']){
 $(scene+'Log').textContent=sessionStorage.getItem(key(scene))||'No recorded run';
 $(scene).onclick=()=>start(scene);
}
$('stop').onclick=()=>active?.finish('Stopped by user');
document.addEventListener('visibilitychange',()=>{if(document.hidden)active?.finish('Tab hidden')});
window.addEventListener('pagehide',()=>active?.finish('Interrupted'));

function start(scene){
 if(active)return;
 const laps=Number($('length').value),frames={2:12,4:24,6:60,20:120}[laps];
 const phases=scene==='sand'?['wind','edit','rain & objects','underwater & moon']:['overview','foredune','wildlife','nearshore'];
 const report={scene,laps,framesPerPhase:frames,started:new Date().toISOString(),rows:[]};
 const frame=document.createElement('iframe'),begin=performance.now(),all=[];
 let buffers=0,textures=0,last,simStart,previous,renderer,deadline,intervals=[],peak={},i=0,simTotal=0;
 const current=()=>active?.frame===frame;
 function save(status){
  report.status=status;report.elapsedSeconds=(performance.now()-begin)/1000;
  const json=JSON.stringify(report,(_,n)=>typeof n==='number'?Math.round(n*10000)/10000:n,2);
  sessionStorage.setItem(key(scene),json);
  $(scene+'Log').textContent=json;
  $('status').textContent=scene+' · '+status+(report.total?' · '+report.total.frames+' frames · '+seconds(report.total.fps)+' FPS · '+seconds(report.total.realtime)+'× physics':'');
 }
 function finish(status){
  if(!current())return;
  clearTimeout(deadline);active=null;
  frame.remove();
  for(const id of ['studio','sand','length'])$(id).disabled=false;
  $('stop').disabled=true;
  save(status);
 }
 const fail=e=>finish('Stopped · '+(e?.message||String(e)));
 function watch(ms){
  clearTimeout(deadline);
  deadline=setTimeout(()=>finish('Stopped · no progress during '+report.stage),ms);
 }
 function stage(name){
  if(!current())throw Error('Run stopped');
  report.stage=name;save(name);watch(45000);
 }
 function phase(){
  const lap=Math.floor(i/phases.length)+1,name=phases[i%phases.length];
  stage('Lap '+lap+'/'+laps+' · '+name);
  watch(5000);
  return {name,lap,frames};
 }
 function ready(r,clock,backend){
  renderer=r;report.backend=backend;
  // Count actual allocations during measured playback, including short-lived ones.
  const gl=r.getContext();
  for(const name of ['createBuffer','createTexture']){
   const create=gl[name].bind(gl);
   gl[name]=(...args)=>{
    const resource=create(...args);
    if(resource){if(name==='createBuffer')buffers++;else textures++;}
    return resource;
   };
  }
  report.size=[r.domElement.width,r.domElement.height];
  renderer.domElement.addEventListener('webglcontextlost',()=>fail('Lost graphics context'));
  previous=simStart=clock;last=performance.now();
  return phase();
 }
 function sample(sim,counts){
  if(!current())return null;
  const now=performance.now(),ms=now-last;
  if(now-begin>1800000)throw Error('30 minute limit reached');
  const gl=renderer.getContext();
  if(gl.isContextLost()||gl.getError())throw Error('Graphics failure in '+report.stage);
  const end={...counts,buffersCreated:buffers,texturesCreated:textures,...renderer.info.memory,programs:renderer.info.programs.length};
  checkFrame(ms,sim,previous,end);
  for(const [k,v] of Object.entries(end))peak[k]=Math.max(peak[k]||0,v);
  intervals.push(ms);previous=sim;last=now;watch(5000);
  if(intervals.length<frames)return true;
  const row={lap:Math.floor(i/phases.length)+1,phase:phases[i%phases.length],...summarize(intervals,sim-simStart),peak,end};
  row.delta=comparePhase(row,report.rows);report.rows.push(row);
  all.push(...intervals);simTotal+=row.simSeconds;
  report.total=summarize(all,simTotal);
  $('rows').textContent+=[row.lap,row.phase.padEnd(19),seconds(row.fps),seconds(row.realtime),Math.round(row.p95),Math.round(row.p99),end.programs].join('\t')+'\n';
  const reason=regression(row,report.rows.at(-2));
  if(reason||++i===laps*phases.length){finish(reason?'Stopped · '+reason:'Complete');return null;}
  simStart=sim;peak={};intervals=[];
  return phase();
 }
 active={frame,finish};
 $('rows').textContent='Lap\tView               \tFPS\tSpeed\tp95 ms\tp99 ms\tPrograms\n';
 for(const id of ['studio','sand','length'])$(id).disabled=true;
 $('stop').disabled=false;
 stage('Loading scene');
 // A disposable same-origin frame isolates the scene loop, workers and graphics resources.
 frame.onload=()=>{
  const w=frame.contentWindow;
  w.addEventListener('error',e=>fail(e.error||e.message));
  w.addEventListener('unhandledrejection',e=>fail(e.reason));
  w.runCheck=run=>run({stage,ready,sample,fail}).catch(fail);
  const script=w.document.createElement('script');
  const log=w.console.error.bind(w.console);
  w.console.error=(...args)=>{log(...args);fail(args.join(' ').slice(0,320));};
  script.type='module';script.src=new URL('./coastal-endurance-'+scene+'.js',import.meta.url);
  script.onerror=()=>fail('Scene module failed to load');
  w.document.body.append(script);
 };
 frame.srcdoc='<!doctype html><style>body{margin:0}canvas{width:100%;height:auto}#asset-studio{display:block!important}#asset-studio > :not(.studio-viewport),.studio-viewport > :not(canvas){display:none!important}#asset-studio .studio-viewport{width:100vw;height:100vh}</style><canvas id="view"></canvas>';
 $('preview').replaceChildren(frame);
}
