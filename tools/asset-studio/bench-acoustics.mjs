// node tools/asset-studio/bench-acoustics.mjs VITE_PORT CHROME_DEBUG_PORT [stelae] [--replay]
// Use a separate, muted Chrome with a disposable profile. Only the new
// test tab is instrumented. No playback preferences or assets are saved.
import assert from 'node:assert/strict';
const [vite,debug,site]=process.argv.slice(2);
const replay=process.argv.includes('--replay');
assert.ok(/^\d+$/.test(vite)&&/^\d+$/.test(debug),'Supply Vite and Chrome ports');
const api='http://127.0.0.1:'+debug+'/json/';
const tab=await (await fetch(api+'new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
let id=0;
function command(method,params){
 const current=++id;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error(method+' timed out')),90000);
  ws.onmessage=({data})=>{
   const msg=JSON.parse(data);
   if(msg.id!==current)return;
   clearTimeout(timer);
   if(msg.error)reject(Error(msg.error.message));
   else resolve(msg.result);
  };
  ws.send(JSON.stringify({id:current,method,params}));
 });
}
try{
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 const target=new URL('http://127.0.0.1:'+vite+'/?scene=asset-studio&test=wetland&seed=2187');
 if(site==='stelae')target.searchParams.set('transect',site);
 await command('Page.navigate',{url:target.href});
 const evaluate=async expression=>{
  const msg=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(msg.exceptionDetails)throw Error(msg.exceptionDetails.exception?.description??msg.exceptionDetails.text);
  return msg.result.value;
 };
 for(let i=0;i<90;i++){
  await new Promise(r=>setTimeout(r,500));
  if(await evaluate('!!window.__assetStudio'))break;
 }
 const result=await evaluate('('+profile.toString()+')('+replay+')');
 assert.ok(result.physics&&result.updates>0&&result.sections>0&&result.mutedAtStart);
 if(site==='stelae')assert.ok(result.carvings>0);
 if(replay){
  assert.equal(result.ms.survey.calls,32);
  if(site!=='stelae')assert.equal(result.calls.length,6);
 }
 console.log(JSON.stringify(result,null,2));
}finally{
 ws.close();
 await fetch(api+'close/'+tab.id);
}

async function profile(replay){
 const find=key=>performance.getEntriesByType('resource').find(e=>e.name.includes('/src/asset-studio/'+key+'.js')).name;
 const {StudioSound}=await import(find('studio-sound'));
 const toggle=document.getElementById('studio-sound'),mutedAtStart=!toggle.checked;
 const sleep=t=>new Promise(r=>setTimeout(r,t));
 const frames=[],samples={};
 let mix,frame,timing=false,origin,connectMs;
 const calls=[],coast=!location.search.includes('transect=stelae');
 const phrases=['laughing-gull','royal-tern','sanderling','royal-tern/alarm','laughing-gull','sanderling/alarm'];
 const now=()=>performance.now();
 if(replay){
  const connect=StudioSound.prototype.connect;
  StudioSound.prototype.connect=function(...args){
   const t=now();
   connect.apply(this,args);
   connectMs=now()-t;
  };
 }
 function time(obj,key,label=key){
  const method=obj[key];
  obj[key]=function(...args){
   if(!frame||timing)return method.apply(this,args);
   timing=true;
   const t=now(),value=method.apply(this,args),dt=now()-t;
   timing=false;
   if(key==='buffer')(frame.kinds??=[]).push(args[0]);
   (samples[label]??=[]).push(dt);
   frame[label]=(frame[label]??0)+dt;
   return value;
  };
 }
 const base=StudioSound.prototype.update;
 StudioSound.prototype.update=function(...args){
  if(!this.active)return base.apply(this,args);
  if(!mix){
   mix=this;
   // Top-level time categories are disjoint. Paths includes direct
   // transport for a new voice and all of its early reflection legs.
   time(this,'syncAcoustics','survey');
   time(this,'buffer','buffers');
   time(this.activity,'animals');
   time(this.activity,'sample','activity');
   time(this.shore,'sample','surf');
   time(this.acoustics,'paths');
   time(this.acoustics,'transport','direct');
   if(replay){
    time(this,'noiseBed','beds');
    origin=this.view.camera.position.clone();
    // Only replace random call selection in this tab. Keep the production
    // call path, the other sounds, the running world and the audio clock.
    this.updateBirds=()=>{};
   }
  }
  const step=samples.survey?.length??0;
  if(replay&&step>=32)return;
  const ear=this.view.camera.position;
  const saved=replay&&ear.clone();
  if(replay){
   const angle=2*Math.PI*step/32;
   ear.set(origin.x+2*Math.sin(angle),origin.y+.3*(1-Math.cos(angle)),origin.z+Math.cos(angle)-1);
  }
  const t=now();
  frame={};
  try{
   base.apply(this,args);
   const index=(step-8)/4;
   if(replay&&coast&&frame.survey!==undefined&&phrases[index]){
    const point=origin.clone();point.z-=4;point.y+=1;
    const kind=phrases[index],start=now();
    const route=this.play(kind,point,{},.35,.4,index,undefined,undefined,{});
    if(route)calls.push({kind,step,total:now()-start,buffer:samples.buffers.at(-1),seconds:route.seconds,
     prepared:!!this.preparation?.phrases.has(kind)});
   }
  }finally{
   if(replay)ear.copy(saved);
  }
  const total=now()-t;
  frames.push({total,...frame});
  frame=null;
 };
 document.getElementById('studio-play').click();
 for(let i=0;i<90&&!window.__assetStudio.diagnostics.physics;i++)await sleep(250);
 if(!toggle.checked)toggle.click();
 for(let i=0;i<90&&!mix;i++)await sleep(250);
 if(!mix)throw Error('Sound did not start');
 if(replay){
  for(let i=0;i<180&&(samples.survey?.length??0)<32;i++)await sleep(250);
 }else await sleep(12000);
 const scene=mix.acoustics;
 const result={mutedAtStart,physics:!!scene.physics,updates:frames.length,
  ...(replay?{calls,origin,connectMs,surveys:samples.survey.slice(),prepared:mix.preparation?.phrases.size??0,
   backgroundFailed:!!mix.preparation?.failed}:{}),
  sections:scene.shore.reduce((n,c)=>n+c.rows.length,0),cells:scene.shore.length,
  carvings:scene.shore.flatMap(c=>c.rows).filter(s=>s.carving).length,
  status:document.getElementById('studio-sound-status').textContent};
 if(toggle.checked)toggle.click();
 function stats(values){
  values.sort((a,b)=>a-b);
  const at=f=>+values[Math.floor(values.length*f)].toFixed(2);
  return {calls:values.length,median:at(.5),p95:at(.95),max:+values.at(-1).toFixed(2)};
 }
 samples.whole=frames.map(f=>f.total);
 return {...result,ms:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)])),
  largest:frames.sort((a,b)=>b.total-a.total).slice(0,5)};
}
