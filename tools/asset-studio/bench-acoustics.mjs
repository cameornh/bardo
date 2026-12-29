// node tools/asset-studio/bench-acoustics.mjs VITE_PORT CHROME_DEBUG_PORT [stelae]
// Use a separate, muted Chrome with a disposable profile. Only the new
// test tab is instrumented. No playback preferences or assets are saved.
import assert from 'node:assert/strict';
const [vite,debug,site]=process.argv.slice(2);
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
 const result=await evaluate('('+profile.toString()+')()');
 assert.ok(result.physics&&result.updates>0&&result.sections>0&&result.mutedAtStart);
 if(site==='stelae')assert.ok(result.carvings>0);
 console.log(JSON.stringify(result,null,2));
}finally{
 ws.close();
 await fetch(api+'close/'+tab.id);
}

async function profile(){
 const find=key=>performance.getEntriesByType('resource').find(e=>e.name.includes('/src/asset-studio/'+key+'.js')).name;
 const {StudioSound}=await import(find('studio-sound'));
 const toggle=document.getElementById('studio-sound'),mutedAtStart=!toggle.checked;
 const sleep=t=>new Promise(r=>setTimeout(r,t));
 const frames=[],samples={};
 let mix,frame,timing=false;
 const now=()=>performance.now();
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
  }
  const t=now();
  frame={};
  base.apply(this,args);
  const total=now()-t;
  frames.push({total,...frame});
  frame=null;
 };
 document.getElementById('studio-play').click();
 for(let i=0;i<90&&!window.__assetStudio.diagnostics.physics;i++)await sleep(250);
 if(!toggle.checked)toggle.click();
 for(let i=0;i<90&&!mix;i++)await sleep(250);
 if(!mix)throw Error('Sound did not start');
 await sleep(12000);
 const scene=mix.acoustics;
 const result={mutedAtStart,physics:!!scene.physics,updates:frames.length,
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
