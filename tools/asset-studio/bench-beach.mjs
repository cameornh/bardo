// Usage with a local dev server and a separate muted, disposable Chrome
// running with remote debugging on localhost and an empty profile:
// node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/beach school long
// Omit the scenario names to run the entire suite. No existing tabs are used.
// pressureEdits repeats poolEdits with nested pressure, wake and snapshot timers.
// surveyEdits adds a CPU profile and records the changing supported sand
// for bench-pile-survey. Keep this separate from playback measurements.
// contactEdits records per-tick broad and narrow phase loads and a CPU
// profile, independently of the deposit survey and playback measurements.
// Set BEACH_SKIP_PROFILE=1 for just the contact and message timings.
// BEACH_SPLIT_UPDATES=1 enables the live inter-slice delivery experiment.
// Both contact traces count accepted ticks between slices of one admission.
// shelfTravel measures publication delays on first and repeated visits
// to the same coquina outcrop, without scooping or sampling a CPU profile.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const [server,port,output,...modes]=process.argv.slice(2);
const suite=["storm","fire","optics","optics32","workers","again","long","shelf","lod","school","grove","night","opticsDrop"];
const vessels=['vesselSealed','vesselLeak','vesselSpread'];
assert.ok(/^\d+$/.test(server)&&/^\d+$/.test(port)&&output,'Supply Vite port, debugging port and report directory');
const base='http://127.0.0.1:'+server;
await mkdir(output,{recursive:true});
const report=[];
for(const mode of modes.length?modes:suite){
 assert.ok(suite.includes(mode)||vessels.includes(mode)||['opticsTrace','opticsMixed','opticsSwash','swashEdits','poolEdits','pressureEdits','surveyEdits','contactEdits','shelfTravel'].includes(mode),'Unknown scenario '+mode);
 const data=await capture(mode);
 report.push(...rows(mode,data));
}
const columns=[...new Set(report.flatMap(Object.keys))];
const csv=[columns,...report.map(r=>columns.map(k=>r[k]))].map(r=>r.join(',')).join('\n');
await writeFile(join(output,'summary.csv'),csv+'\n');
console.table(report.map(({mode,phase,fps,physics_rate,wildlife_total_ms_tick,pressure_search_ms_sim_s,sand_ms_sim_s})=>
 ({mode,phase,fps,physics_rate,wildlife_total_ms_tick,pressure_search_ms_sim_s,sand_ms_sim_s})));

async function capture(mode){
 const profileShore=mode==='surveyEdits'||mode==='contactEdits'&&process.env.BEACH_SKIP_PROFILE!=='1';
 const target=new URL("/tests/studio-beach-edits.html?test=wetland&seed=2187&large",base);
 const api='http://127.0.0.1:'+port+'/json/';
 const tab=await (await fetch(api+'new?about:blank',{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 try{
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let next=0,worker={},started=false;
  function command(method,params,sessionId){
   const id=++next;
   return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Timeout waiting for '+method)),60000);
    ws.onmessage=({data})=>{
     const message=JSON.parse(data);
     if(message.id!==id)return;
     clearTimeout(timeout);
     if(message.error)reject(Error(message.error.message));
     else resolve(message.result);
    };
    ws.send(JSON.stringify({id,method,params,sessionId}));
   });
  }
  async function evaluate(expression){
   const value=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(value.exceptionDetails)throw Error(value.exceptionDetails.exception?.description??value.exceptionDetails.text);
   return value.result.value;
  }

  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  ws.addEventListener("message",e=>{const {method,params}=JSON.parse(e.data);
   if(method==='Runtime.exceptionThrown')console.log(params.exceptionDetails.exception?.description?.slice(0,500));
   if(method==='Runtime.consoleAPICalled' && params.type==='error')console.log(params.args.map(a=>a.value??a.description).join(' ').slice(0,1800))});
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method!=='Target.attachedToTarget')return;
  for(const name of ['wildlife-decision-worker','wind-worker'])if(m.params.targetInfo.url.includes('/'+name+'.js'))worker[name]=m.params.sessionId;});
  await command("Target.setAutoAttach",{autoAttach:true,waitForDebuggerOnStart:false,flatten:true});
  await command("Runtime.enable");await command("Page.addScriptToEvaluateOnNewDocument",{source:"performance.setResourceTimingBufferSize(3000)"});
  await command("Emulation.setDeviceMetricsOverride",{width:1060,height:715,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:target.href});
  for(let i=0;i<100;i++){
   await wait(100);
   if(await evaluate("!!document.querySelector('#start')?.onclick"))break;
   if(i===99)throw Error('Missing local scene harness');
  }

  const script=bench.toString();
  await evaluate('void ('+script+')('+JSON.stringify(mode)+','+(process.env.BEACH_SPLIT_UPDATES==='1')+').catch(e=>window.fault=e.stack)');
  let before="";
  for(let n=0;n<250;n++){
   await wait(1300);
   const p=await evaluate('({stage:window.stage,fault:window.fault,samples:window.samples?.length,meta:window.meta})');
   if(p.fault)throw Error(p.fault);
   if(before!==p.stage){before=p.stage;console.log(mode,p.stage);}
   if(profileShore&&!started&&p.samples!=null&&p.stage==='Unedited'){
    await command('Profiler.enable');
    await command('Profiler.setSamplingInterval',{interval:500});
    await command('Profiler.start');
    started=true;
   }
   if(!started && p.stage==='profiling'){
     console.log('worker scope',Object.keys(worker));started=true;
     for(const sid of Object.values(worker)){
      await command("Profiler.enable",{},sid);
      await command('Profiler.setSamplingInterval',{interval:1500},sid);
      await command('Profiler.start',{},sid);
     }
     await evaluate('window.begin=true');
   }
   if(started&&p.stage==='profEnd'){
     for(const [name,sid] of Object.entries(worker)){
      const {profile}=await command("Profiler.stop",{},sid);
      await writeFile(join(output,mode+'-'+name+'.json'),JSON.stringify(profile));
     }
     started=false;await evaluate("window.end=true");
   }
   if(p.stage==='done'){
    if(profileShore){
     assert.ok(started);
     const {profile}=await command('Profiler.stop');
     await writeFile(join(output,'shore.cpuprofile'),JSON.stringify(profile));
    }
    if(mode==='surveyEdits'){
     assert.ok(await evaluate('window.pileTrace.some(p=>p.sites.length)'),'Missing supported sand');
     // Keep the inspector from materializing millions of property handles.
     const n=await evaluate('window.pileTrace.length'),chunks=[];
     for(let i=0;i<n;i+=16){
      const json=await evaluate(`JSON.stringify(window.pileTrace.slice(${i},${i+16}))`);
      chunks.push(json.slice(1,-1));
     }
     await writeFile(join(output,'piles.json'),'['+chunks.join(',')+']');
     const {data}=await command('Page.captureScreenshot',{format:'jpeg',quality:85});
     await writeFile(join(output,'shore.jpg'),Buffer.from(data,'base64'));
    }
    const all=await evaluate('({meta:window.meta,samples:window.samples})');
    await writeFile(join(output,mode+'.json'),JSON.stringify(all));
    assert.equal(all.meta.glError,0);
    assert.deepEqual(all.meta.missing,[]);
    if(mode==='school')assert.ok(all.samples[0].start.stocked>250);
    if(mode==='fire')assert.ok(all.samples.at(-1).end.flame>0);
    if(mode.startsWith('optics'))assert.equal(all.samples[0].end.objects,mode==='optics'?200:32);
    if(all.samples[0].contact)assert.ok(all.samples.some(s=>s.contact.faces>0),'No transported wake samples');
    if(all.samples[0].swash){
     assert.ok(all.samples.every(s=>s.swash.length&&s.calls.filmStep===s.swash.length&&s.incl.filmSurvey>0),'Incomplete film trace');
     if(mode==='swashEdits'||all.samples[0].pool){
      assert.ok(all.samples.some(s=>s.bed.grains>0),'Missing active grains');
      assert.ok(all.samples.some(s=>s.bed.replaced>0),'Missing terrain changes');
     }
    }
    if(all.samples[0].pool){
     assert.ok(all.samples.some(s=>s.pool.donors>0),'Missing wake transport');
     assert.ok(all.samples.every(s=>s.pool.steps===s.calls.pools&&s.pool.cells>0),'Incomplete pool trace');
    }
    if(all.samples[0].contacts){
     assert.ok(all.samples.every(s=>s.contacts.length&&s.contacts.length===s.calls.stones),'Incomplete contact trace');
     assert.ok(all.samples.some(s=>s.contacts.some(c=>c.steps>1&&c.paired)),'No subdivided motion');
     assert.ok(all.samples.some(s=>s.published.length),'No wildlife publications');
     assert.ok(all.samples.every(s=>s.published.every(ms=>ms>=0)&&
      s.replays.every(r=>r.acknowledged>=0&&r.acknowledged<=r.ticks&&r.oldest>=0)),'Invalid wildlife timing');
     assert.ok(all.samples.some(s=>s.calls.targetIndex),'No target surveys');
     const delivered=all.samples.flatMap(s=>s.delivered);
     assert.ok(delivered.length&&delivered.every(t=>t.begin>=t.sent-1&&t.end>=t.begin&&
      t.posted>=t.end&&t.received>=t.posted-1&&t.applied>=t.received),'Invalid worker clock trace');
    }
    if(mode==='shelfTravel'){
     const [first,again]=all.samples.filter(s=>s.visit);
     assert.ok(first.visit.new_shelves>0&&again.visit.new_shelves===0,'Expected a new shelf and a repeat');
     assert.deepEqual(first.destination,again.destination);
    }
    return all;
   }
   if(n===249)throw Error('Scene timed out in '+before);
  }
 }finally{ws.close();await fetch(api+'close/'+tab.id)}
}

function rows(mode,run){
 const windows=new Map();
 for(const sample of run.samples){
  const phase=sample.name.replace(/ [0-9]+$/,'');
  if(!windows.has(phase))windows.set(phase,[]);
  windows.get(phase).push(sample);
 }
 return Array.from(windows,([phase,samples])=>{
  const sum=(a,fn)=>a.reduce((total,s)=>total+fn(s),0);
  const seconds=sum(samples,s=>s.seconds),duration=sum(samples,s=>s.ms);
  const counters=k=>samples.flatMap(s=>s[k]);
  const frames=counters('frames'),ticks=counters('wild'),count=sum(ticks,t=>t[0]);
  const at=(values,p)=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length*p)];
  const ms=(...keys)=>sum(samples,s=>sum(keys,k=>s.incl[k]??0));
  const cost=(...keys)=>ms(...keys)/seconds;
  const gpu=run.meta.disjoint?[]:counters('gpu').map(v=>v.time).filter(t=>t>0);
  const end=samples.at(-1).end;
  const values={
   mode,phase,lod:samples[0].lod,frames:frames.length,wall_seconds:duration/1000,simulation_seconds:seconds,
   fps:frames.length*1000/duration,physics_rate:seconds?seconds*1000/duration:null,
   frame_p95_ms:at(frames.map(f=>f[0]),.95),gpu_median_ms:at(gpu,.5),draw_ms_frame:ms('draw','poses')/frames.length,
   wildlife_ticks:count,worker_solve_ms_tick:sum(ticks,t=>t[1])/count,worker_pack_ms_tick:sum(ticks,t=>t[2])/count,
   wildlife_total_ms_tick:sum(ticks,t=>t[1]+t[2])/count,
   physics_ms_sim_s:cost('physics'),pressure_search_ms_sim_s:cost('discover'),sand_ms_sim_s:cost('sand','terrain','grains'),
   bridge_ms_sim_s:cost('bridges'),rigid_ms_sim_s:cost('rapier'),pools_ms_sim_s:cost('pools'),foam_ms_sim_s:cost('foam'),
   stone_wood_ms_sim_s:cost('stones','wood'),materials_ms_sim_s:cost('materials'),ocean_ms_sim_s:cost('ocean'),
   residents_end:end.n,extra_fish_end:end.stocked,objects_end:end.objects,active_cells_end:end.cells,
   grain_packets_end:end.parcels,flame_kw_end:end.flame,wind_m_s_end:end.windSpeed,rain_end:end.rain
  };
  if(samples[0].vessel)Object.assign(values,samples[0].vessel);
  if(samples[0].visit)Object.assign(values,samples[0].visit);
  if(samples[0].contacts){
   const ticks=counters('contacts');
   values.motion_ticks=ticks.length;
   for(const key of Object.keys(ticks[0]))values[key+'_per_tick']=sum(ticks,t=>t[key])/ticks.length;
   values.substeps_p95=at(ticks.map(t=>t.steps),.95);
   values.substeps_max=Math.max(...ticks.map(t=>t.steps));
   values.pair_tests=sum(ticks,t=>t.pairs*t.steps);
   values.shelf_tests=sum(ticks,t=>t.shelves*t.steps);
   values.surface_tests=sum(ticks,t=>t.surfaces*t.steps);
   values.motion_ms_sim_s=cost('motion');
   const published=counters('published'),replays=counters('replays').filter(r=>r.reason==='loose body contact');
   values.published_ticks=published.length;
   values.followup_slices=sum(samples,s=>s.followups);
   values.between_ticks=sum(samples,s=>s.between);
   values.publish_median_ms=at(published,.5);values.publish_p95_ms=at(published,.95);
   values.contact_handoffs=replays.length;
   values.contact_replayed_ticks=sum(replays,r=>r.ticks);
   values.contact_acknowledged_ticks=sum(replays,r=>r.acknowledged);
   values.contact_oldest_ms=replays.length?Math.max(...replays.map(r=>r.oldest)):null;
   values.contact_replay_ms_sim_s=sum(replays,r=>r.ms)/seconds;
   values.target_indices=sum(samples,s=>s.calls.targetIndex??0);
   values.reused_rosters=sum(samples,s=>s.reused??0);
   values.target_index_ms_sim_s=cost('targetIndex');
   values.support_visits=sum(samples,s=>s.calls.shelters??0);
   values.support_ms_sim_s=cost('shelters');
   const delivered=counters('delivered');
   for(const [name,a,b] of [['queue','sent','begin'],['solve','begin','end'],['batch','end','posted'],
    ['delivery','posted','received'],['apply','received','applied']]){
    const delays=delivered.map(t=>t[b]-t[a]);
    values[name+'_median_ms']=at(delays,.5);
    values[name+'_p95_ms']=at(delays,.95);
   }
   // Join even obsolete replies by epoch and tick. An unobserved reply
   // gives no evidence about whether the worker had finished.
   const pending=replays.flatMap(r=>r.pending.map(t=>({...t,at:r.at})));
   values.replay_observed=pending.filter(t=>t.end!=null).length;
   values.replay_solved=pending.filter(t=>t.end<=t.at).length;
   values.replay_posted=pending.filter(t=>t.posted<=t.at).length;
  }
  if(samples[0].swash){
   const steps=counters('swash'),times=steps.map(s=>s.ms);
   Object.assign(values,{
    film_steps:steps.length,active_pages_per_step:sum(steps,s=>s.active)/steps.length,
    fine_pages_per_step:sum(steps,s=>s.fine)/steps.length,
    survey_us_page:ms('filmSurvey')*1000/sum(steps,s=>s.active),
    film_ms_median:at(times,.5),film_ms_p95:at(times,.95),film_ms_max:Math.max(...times),
    film_select_ms:ms('filmSelect'),film_prepare_ms:ms('filmPrepare'),
    film_survey_ms:ms('filmSurvey'),film_step_ms:ms('filmStep'),
    grain_contacts_ms_sim_s:cost('grainContacts'),heightfield_ms_sim_s:cost('heightfield'),
    active_grains_per_solve:sum(samples,s=>s.bed.grains)/sum(samples,s=>s.calls.grainContacts??0),
    height_creations:sum(samples,s=>s.bed.created),height_replacements:sum(samples,s=>s.bed.replaced),
    net_pool_exchange_m3:sum(samples,s=>s.bed.exchange)
   });
  }
  if(samples[0].contact)Object.assign(values,{
   // Inclusive stone time can contain a whole wildlife replay. The
   // diagnostic nests motion inside stones, so add both exclusive costs.
   stone_self_ms_sim_s:sum(samples,s=>(s.cpu.stones??0)+(s.cpu.motion??0)+(s.cpu.targetIndex??0))/seconds,
   replay_ms:ms('replay'),decision_start_ms:ms('decisionStart'),dune_solve_ms:ms('survey'),
   replays:sum(samples,s=>s.calls.replay??0),dune_solves:sum(samples,s=>s.calls.survey??0),
   wake_ms_sim_s:cost('wake'),wake_us_face:ms('wake')*1000/sum(samples,s=>s.contact.faces),
   wake_peak_faces:Math.max(...samples.map(s=>s.contact.peak)),
   wake_input_faces:sum(samples,s=>s.contact.faces),timber_ms:ms('wood'),
   preview_dune_bytes:run.meta.stats?.surveyBytes??0
  });
  if(samples[0].pool){
   const total=k=>sum(samples,s=>s.pool[k]);
   const steps=total('steps'),cells=total('cells');
   Object.assign(values,{
    pool_steps:steps,pool_cells:cells,bed_refreshes:total('changed'),
    pool_us_cell:(ms('pools')-ms('wake'))*1000/cells,
    momentum_ms_sim_s:cost('faces'),banks_ms_sim_s:cost('banks'),
    wake_substeps:sum(samples,s=>s.calls.transport??0),wake_donors:total('donors'),
    wake_us_donor:ms('wake')*1000/total('donors'),transport_ms_sim_s:cost('transport')
   });
   // Earlier builds ran these stages inline. Leave unavailable timings blank.
   const stages=['forceColumns','exchangeFaces','settleColumns'];
   if(mode==='surveyEdits'){
    for(const k of ['surveyed','pileCells','pileUpdates','pileMoves'])values[k]=total(k);
   }
   if(mode==='pressureEdits'||mode==='surveyEdits'||mode==='contactEdits'){
    stages.push('pressure_solve','pressure_apply','pressure_sweep','packPool','packWake');
    // Measure the rest of each step by subtraction. Timing individual
    // velocity samples or faces would dominate the work being measured.
    if(samples.some(s=>s.calls.pressure_solve&&s.calls.pressure_apply))
     values.assembly_ms_sim_s=cost('exchangeFaces')-cost('pressure_solve','pressure_apply');
    values.wake_prep_ms_sim_s=cost('wake')-cost('transport');
   }
   for(const k of stages)
    if(samples.some(s=>s.calls[k]))values[k+'_ms_sim_s']=cost(k);
  }
  for(const [key,value] of Object.entries(values))if(typeof value!=='string'){
   // Retain enough precision to reproduce combined playback rates.
   const digits=samples[0].swash&&key.endsWith('_seconds')?6:3;
   values[key]=Number.isFinite(value)?Number(value.toFixed(digits)):'';
  }
  return values;
 });
}

async function bench(mode,splitUpdates){
 const surveyEdits=mode==='surveyEdits',contacts=mode==='contactEdits'||mode==='shelfTravel';
 const pressureEdits=mode==='pressureEdits'||surveyEdits||mode==='contactEdits',poolEdits=mode==='poolEdits'||pressureEdits;
 const swash=mode==='opticsSwash'||mode==='swashEdits'||poolEdits;
 if(swash)mode=mode==='opticsSwash'?'opticsMixed':'long';
 const paths=performance.getEntriesByType('resource').map(e=>e.name);
 function asset(p){
  let u=paths.find(u=>u.includes('/src/asset-studio/'+p+'.js'))||'/src/asset-studio/'+p+'.js';
  return import(u);
 }
 const {StudioView}=await asset('view'),{startStudioApp}=await asset('main');
 const {AnimalContacts}=contacts?await asset('island-shore/loose-impact'):{};
 const {ShelterGeometry}=contacts?await asset('shelter-geometry'):{};
 const {waterline}=await asset('island-shore/index'),{INLAND_DIR_X:ix,INLAND_DIR_Z:iz}=await asset('coastal-climate');
 const {physicalGrip}=await asset('physical-hand'),{grabBulkMaterials}=await asset('bulk-grip'),{heldMass}=await asset('sound-work');
 const {moveChunk,releaseChunk}=await asset('ground-interaction'),{dropBodies}=await asset('sphere-grip');
 const frame=()=>new Promise(r=>requestAnimationFrame(r)),now=()=>performance.now(),field=k=>document.getElementById('studio-'+k);
 document.documentElement.classList.add('large');
 const shelf=mode==='shelf';
 if(shelf){
  const url=new URL(location.href);url.searchParams.set('transect','coquina-high');url.searchParams.set('solarHour','13');url.searchParams.set('dayOfYear','155');history.replaceState(null,'',url);
 }
 window.stage='Booting';
 const draw=StudioView.prototype.draw;let v;
 StudioView.prototype.draw=function(...args){v=this;return draw.apply(this,args)};
 let spot;
 const trace=mode==='opticsTrace'||mode==='opticsMixed',drop=mode==='opticsDrop'||trace;
 const vessel=mode.startsWith('vessel')?await import('/tools/asset-studio/bench-vessels.js'):null;
 if(vessel)vessel.prepare(StudioView,mode,waterline,ix,iz);
 // Add the authored assets before the collision world is prepared.
 // The 200-object run stays in preview because live physics caps parts at 32.
 if(mode.startsWith('optics')){
  const {Wetland}=await asset('wetland'),rebuild=StudioView.prototype.rebuild;
  StudioView.prototype.rebuild=function(lib,...args){
   if(!spot){
    const w=lib.world,ground=lib.materials.find(m=>m.id===w.groundMaterialId);
    const land=new Wetland(w.wetlandSeed,w.climate,ground,w.coastVersion,w.barrierRunup);
    const {x,y:z}=waterline(land,0);
    const u=x+7*ix,q=z+7*iz;spot=[u,land.height(u,q),q];
    for(let k=0;k<(mode==='optics'?200:32);k++){
     const shape=mode==='opticsMixed'?['ball','cup','convex','ball'][k%4]:'ball';
     const assetId='equipment-'+(k%2?'silver-mirror':'optical-glass')+'-'+shape;
     const obj=lib.assets.find(a=>a.id===assetId);obj.parts[0].physics={fixed:!drop};
     const a=u+((k%16)-7.5)*.36,b=q+(Math.floor(k/16)-6)*.36;
     const fall=drop?1.7:0;
     w.instances.push({assetId,id:'optics-bench-'+k,transform:{position:[a,land.height(a,b)+.015+fall,b],rotation:[0,0,0],scale:[.32,.32,.32]}});
    }
   }
   return rebuild.call(this,lib,...args);
  };
 }
 await startStudioApp();
 while(!v)await frame();
 if(field('sound').checked) throw Error('unexpected audio');
 if(splitUpdates)field('perf-splitUpdates').click();
 const change=(key,value)=>{const e=field(key);e.value=value;e.onchange();};
 const slide=(key,value)=>{const e=field(key);e.value=value;e.oninput();};
 if(shelf){change('eco-cycle','manual');change('weather-regime','steady');slide('wind-speed',6.8);slide('wind-heading',220);change('transect','coquina-high');}
 slide('lod',200);slide('resolution',85);
 if(mode==='storm'){change('eco-cycle','manual');change('weather-regime','tropical-storm');}
 if(mode==='fire'){change('eco-cycle','manual');change('weather-regime','steady');slide('climate-solarHour',14);slide('wind-speed',4);}
 if(mode==='grove')change('transect','myrtle-oak');
 if(mode==='night'){change('eco-cycle','manual');slide('climate-solarHour',1);}
 if(mode==='school')change('transect','school');
 const target=v.controls.target.clone(),g=v.garden,r=v.renderer,gl=r.getContext(),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const renderer=gl.getExtension('WEBGL_debug_renderer_info');
 const meta=window.meta={width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,renderer:renderer?gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL):'unknown',timer:!!timer,film:v.islandShore.film.label,missing:[]};
 // Add residents to one existing pod before the first worker publication.
 // The school then feeds, moves and loses members under ordinary rules.
 let stock=0;
 if(mode==='school'){
  const sim=g.fauna.sim;
  const src=sim.agents.filter(a=>a.guild==='baitfish'&&a.band==='gulf'&&a.podObj&&g.land.height(a.x,a.z)<-.45)
    .sort((a,b)=>Math.hypot(a.x-target.x,a.z-target.z)-Math.hypot(b.x-target.x,b.z-target.z))[0];
  if(!src)throw Error('Need a marine baitfish school');
  let seed=2187;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const create=sim.residentFactory(src.sectorIdx,src.band,()=>g.land,0,new Map(),rand,rand);
  stock=sim.nextId;
  const {speciesId,guild,commonName,scientific,podObj,podId,color,accent,homeX,homeZ,homeAlong}=src;
  for(let k=0;k<300;k++){
   const x=src.x+2*rand()-1,z=src.z+2*rand()-1,len=.05+.026*rand(),bedY=g.land.height(x,z);
   create({speciesId,guild,commonName,scientific,podObj,podId,color,accent,homeX,homeZ,homeAlong,sex:rand()<.5?'F':'M',x,z,y:Math.max(bedY+.06,Math.min(-.10,src.y+rand()*.4-.2)),bedY,rank:(k+.3)/300,len,width:len*.17,height:len*.24,state:'schooling'});
  }
  const y=Math.min(-.13,src.y);
  target.set(src.x,y,src.z);v.camera.position.set(src.x+2.3,y,src.z+1.2);v.controls.update();
 }
 let cur=null,parent=null,last=0,sim,sea,p,sub=null,disjoint=false;
 const samples=window.samples=[],timers=[];
 function run(key,fn,self,args){
  if(!cur)return fn.apply(self,args);
  const par=parent;parent=key;
  const t=now();
  try{return fn.apply(self,args)}
  finally{
   const ms=now()-t;parent=par;
   cur.cpu[key]=(cur.cpu[key]||0)+ms;
   cur.incl[key]=(cur.incl[key]||0)+ms;
   cur.calls[key]=(cur.calls[key]||0)+1;
   if(par)cur.cpu[par]=(cur.cpu[par]??0)-ms;
  }
 }
 function timed(obj,name,key){
  const f=obj?.[name];if(!f){meta.missing.push(key);return}
  obj[name]=function(...a){return run(key,f,this,a)};
 }
 // GPU queries cannot nest. Sample individual passes every fifth frame
 // and total draw time on the others. Read queries asynchronously.
 function gpuBegin(dest,label){
  const q=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,q);timers.push([q,dest,label]);
 }
 function gpuRead(){
  if(!timer)return;
  if(gl.getParameter(timer.GPU_DISJOINT_EXT))disjoint=true;
  while(timers.length&&gl.getQueryParameter(timers[0][0],gl.QUERY_RESULT_AVAILABLE)){
   const [q,dest,k]=timers.shift();dest[k]=(dest[k]||0)+gl.getQueryParameter(q,gl.QUERY_RESULT)*1e-6;gl.deleteQuery(q);
  }
 }
 const cap=v.oceanView.capture;
 for(const [obj,name,key] of [
  [v,'applyPhysics','poses'],
  [g,'update','garden'],
  [g.props,'update','props'],
  [g.props,'updateWash','wash'],
  [g.props,'updateContact','contacts'],
  [g.fauna,'update','fauna'],
  [g.reeds,'update','plants'],
  [g,'updateSandPatch','sandPatch'],
  [g.sunCaustics,'update','caustics'],
  [g.clouds,'update','sky'],
  [v.oceanView,'update','wavesView'],
  [v.islandShore,'update','shoreView'],
  [cap,'prepareHeat','heat'],
  [cap,'render','graphics']
 ])timed(obj,name,key);
 const realRender=r.render;
 r.render=function(scene,camera){
  if(!sub)return realRender.apply(this,arguments);
  const to=r.getRenderTarget(),reeds=g.reeds;
  let label='other';
  if(scene===reeds.transparency?.projection?.scene||scene===reeds.group||scene===reeds.transparency?.screen)label='plants';
  else if(scene===v.waterScene)label='surface';
  else if(scene===v.scene)label=camera===cap.camera?'mirrorLand':camera.isOrthographicCamera?'shadowLand':'land';
  else if(scene===v.assetScene)label='assets';
  else if(!to)label='finish';
  const out=sub;sub=null;gpuBegin(out,label);
  try{return realRender.apply(this,arguments)}finally{gl.endQuery(timer.TIME_ELAPSED_EXT);sub=out}
 };
 v.draw=function(...args){
  if(!cur)return draw.apply(this,args);
  gpuRead();
  const count=cur.frames.length,use=timer&&count%5===0;
  if(timer){
   const entry={};if(use){cur.passes.push(entry);sub=entry;}
   else{cur.gpu.push(entry);gpuBegin(entry,'time');}
  }
  let t=now();const val=run('draw',draw,this,args);
  if(timer&&!use)gl.endQuery(timer.TIME_ELAPSED_EXT);sub=null;
  const end=now();cur.frames.push([end-last,end-t]);last=end;
  return val;
 };
 function bindPressure(){
  const {liquids}=sim.materialWorld,pressure=liquids.pressureSolver;
  timed(pressure,'advance','pocketAdvance');
  timed(pressure,'connect','vessels');
  timed(pressure,'rebuild','rebuild');
  timed(pressure,'discover','discover');
  timed(liquids,'connect','liquid');
 }
 // Capture the active stations inside the pile envelope and their
 // underlying floor. Count horizontal intersections independently of
 // vertical gaps. Include repeated surveys of an unchanged pile.
 const {CELL:cell,key:address}=surveyEdits?await asset('island-shore/pools'):{};
 function tracePiles(){
  const trace=window.pileTrace=[],pad=.44*cell;
  let last,prior=[];
  const covered=new Set();
  return (counts,cells)=>{
   const field=sim.sandTerrain.shoreBed;
   const changed=field!==last;
   if(changed){
    last=field;counts.pileUpdates++;
    covered.clear();
    const geometry=[];
    for(const island of field?.islands??[])for(const {position:{x,y,z},radius:r} of island.packets){
     geometry.push(x,y,z,r);
     const reach=r+pad;
     for(let i=Math.ceil((x-reach)/cell);i*cell<=x+reach;i++)
      for(let j=Math.ceil((z-reach)/cell);j*cell<=z+reach;j++){
       const dx=Math.max(0,Math.abs(i*cell-x)-pad),dz=Math.max(0,Math.abs(j*cell-z)-pad);
       if(r*r-dx*dx-dz*dz>0)covered.add(address(i,j));
      }
    }
    if(prior.length!==geometry.length||geometry.some((v,i)=>v!==prior[i]))counts.pileMoves++;
    prior=geometry;
   }
   counts.surveyed+=cells.size;
   for(const k of covered)if(cells.has(k))counts.pileCells++;
   if(!field?.islands.length)return;
   const b=field.bounds,sites=[];
   for(const {x,z} of cells.values()){
    if(x<b.x0-pad||x>b.x1+pad||z<b.z0-pad||z>b.z1+pad)continue;
    sites.push(x,z,sim.matter.groundHeight(sim,x,z));
   }
   trace.push({field:changed?field:undefined,sites});
  };
 }
 // Count the main thread's terrain solves and the work nested inside
 // impacts. Install only in diagnostic tabs, never in the worker.
 function traceContact(){
  const decisions=sim.islandClock.decisions;
  timed(decisions,'replay','replay');
  timed(decisions,'start','decisionStart');
  timed(Object.getPrototypeOf(sim.sandTerrain.base.aeolian),'solve','survey');
  if(poolEdits){
   timed(p,'reconstruct','banks');
   if(pressureEdits){
    for(const k of ['solve','apply','sweep'])if(p.momentum?.[k])timed(p.momentum,k,'pressure_'+k);
    timed(p,'snapshot','packPool');
   }
   for(const k of ['forceColumns','exchangeFaces','settleColumns'])if(p[k])timed(p,k,k);
  }
  // Bind the field that actually received impulses, including late creation.
  const pools=p.advance;
  const coverage=surveyEdits&&tracePiles();
  let field;
  p.advance=function(...args){
   if(poolEdits&&cur){
    cur.pool.steps++;cur.pool.cells+=this.cells.size;
    if(args[1])cur.pool.changed++;
    if(args[1]&&coverage)coverage(cur.pool,this.cells);
   }
   if(this.wake&&field!==this.wake){
    field=this.wake;
    if(poolEdits){
     if(pressureEdits)timed(field,'snapshot','packWake');
     const transport=field.transport;
     field.transport=function(...a){
      if(cur)cur.pool.donors+=this.rows.size;
      return run('transport',transport,this,a);
     };
    }
    const advance=field.advance;
    field.advance=function(...a){
     if(cur){
      cur.contact.faces+=this.rows.size;
      cur.contact.peak=Math.max(cur.contact.peak,this.rows.size);
     }
     return run('wake',advance,this,a);
    };
   }
   return pools.apply(this,args);
  };
 }
 // Measure the whole survey between preparing the atlas and advancing
 // it. Per-node timers would dominate this loop. Include preview updates.
 function traceSwash(){
  const dunes=sim.dunes,capillary=sim.matter.capillary,update=dunes.update,solve=capillary.step;
  capillary.step=function(...args){
   const result=run('grainContacts',solve,this,args);
   if(cur)for(const group of this.islands)if(!group.cached)cur.bed.grains+=group.packets.length;
   return result;
  };
  dunes.update=function(...args){
   if(!cur||sim.time<this.next)return update.apply(this,args);
   const before=new Map();
   for(const [k,c] of this.tiles)before.set(k,c.bedSamples);
   const result=run('heightfield',update,this,args);
   for(const [k,c] of this.tiles){
    if(!before.has(k))cur.bed.created++;
    else if(before.get(k)!==c.bedSamples)cur.bed.replaced++;
   }
   return result;
  };
  const h=v.islandShore.history,f=h.film;
  const advance=h.advance,prepare=f.prepare,step=f.step;
  let start;
  timed(h,'select','filmSelect');
  f.prepare=function(...args){
   const data=run('filmPrepare',prepare,this,args);
   start=now();
   return data;
  };
  f.step=function(...args){
   if(cur)cur.incl.filmSurvey=(cur.incl.filmSurvey??0)+now()-start;
   return run('filmStep',step,this,args);
  };
  h.advance=function(...args){
   const before=this.tick,t=now(),result=advance.apply(this,args);
   if(cur&&before!==this.tick){
    const ms=now()-t;
    let active=0,fine=0;
    for(const p of f.pages)if(p.active){active++;if(p.fine)fine++;}
    cur.swash.push({ms,active,fine});
   }
   return result;
  };
 }
 function bind(){
  if(swash)traceSwash();
  bindPressure();
  const c=sim.islandClock,d=c.decisions,w=sim.stand.windRunner,sh=sim.shore;
  meta.splitUpdates=!!d?.splitUpdates;
  if(meta.splitUpdates!==splitUpdates)throw Error('Unexpected wildlife delivery mode');
  const timings=new Map();
  function ticket(epoch,tick){
   const id=epoch+':'+tick;
   if(!timings.has(id))timings.set(id,{epoch,tick});
   return timings.get(id);
  }
  if(contacts){
   timed(ShelterGeometry.prototype,'tile','shelters');
   const index=AnimalContacts.prototype.index;
   AnimalContacts.prototype.index=function(){
    run('targetIndex',index,this,[]);
    if(cur&&this.reused)cur.reused++;
   };
   const post=d.worker.postMessage.bind(d.worker);
   d.worker.postMessage=(msg,...rest)=>{
    if(msg.ticks)msg.traceDecisionTimes=true;
    return post(msg,...rest);
   };
   const motion=sh.stones.motion;
   motion.observeContacts=t=>{if(cur)cur.contacts.push(t);};
   timed(motion,'advance','motion');
   // A possible strike has to bring the animals up to date before the
   // final contact test. Keep the reason even inside another timer.
   const replay=d.replay;
   d.replay=function(reason){
    if(!cur)return replay.call(this,reason);
    const ticks=this.pending.length,t=now();
    // These are positive worker replies. A busy main thread can still
    // have a newer, unread reply in its message queue.
    const acknowledged=ticks-this.waiting,oldest=ticks?t-this.pending[0].sent:0;
    const pending=this.pending.map(p=>ticket(this.epoch,p.input.tick));
    const result=replay.call(this,reason);
    cur.replays.push({reason,ticks,acknowledged,oldest,at:t,pending,ms:now()-t});
    return result;
   };
  }
  for(const [obj,method,key] of [
  [sim,'advance','physics'],
  [sim.world,'step','rapier'],
  [sim.stand,'step','windMain'],
  [sim.sand,'advance','sand'],
  [sim.sandTerrain,'advance','terrain'],
  [sim.matter,'update','grains'],
  [sh,'support','bridges'],
  [sim.materialWorld,'step','materials'],
  [sea,'advance','ocean'],
  [sh,'step','shore'],
  [p,'advance','pools'],
  [p.momentum,'advance','faces'],
  [sh.stones,'advance','stones'],
  [sh,'advanceFilm','foam'],
  [sh.timber,'prepare','wood'],
  [sh.soil,'advance','soil'],
  [sh.bedPores,'advance','pores'],
  [d,'enqueue','enqueue'],
  [d,'receive','receive']
 ])timed(obj,method,key);
  if(w)w.observeBatch=(ms,latency)=>{if(cur)cur.wind.push([ms,latency]);};
  if(d){
   const fn=d.receive;
   d.receive=function(msg){
    if(msg.timing){
     const {origin,ticks,posted}=msg.timing,offset=origin-performance.timeOrigin;
     const received=now();
     for(const [tick,begin,end] of ticks){
      const t=ticket(msg.epoch,tick);
      t.begin=begin+offset;t.end=end+offset;
      if(msg.count){t.posted=posted+offset;t.received=received;}
     }
    }
    if(cur&&msg.count)cur.wild.push([msg.count,msg.solveMs,msg.packMs]);
    if(contacts&&cur&&msg.count&&msg.epoch===this.epoch&&this.flight){
     // One delay per accepted tick, even for a combined publication.
     const batch=this.pending.slice(0,msg.count),result=fn.apply(this,arguments);
     for(const tick of batch){
      cur.published.push(this.publishedAt-tick.sent);
      const t=ticket(msg.epoch,tick.input.tick);
      if(t.posted!=null)cur.delivered.push({...t,sent:tick.sent,applied:this.publishedAt});
     }
     return result;
    }
    return fn.apply(this,arguments);
   }
  }
  let previous;
  if(contacts){
   // A new budget starts a new timer turn. Count only worker results
   // applied before another slice of that same budget actually runs.
   const advance=sim.advance;
   sim.advance=function(seconds){
    if(cur&&previous!==undefined){
     cur.followups++;
     cur.between+=d.stats.ticks-previous;
    }
    previous=d.stats.ticks;
    return advance.call(this,seconds);
   };
  }
  c.observeBudget=(wall,got)=>{
   previous=undefined;
   if(cur)cur.budgets.push([wall,got,d?.waiting,w?.queued,d?.pacing?.rate,d?.pacing?.admission,d?.pacing?.presentationHz]);
  };
 }
 const at=()=>sim?.time??0;
 function snapshot(){
  return {stocked:stock?g.fauna.sim.agents.filter(a=>a.id>=stock&&a.id<stock+300&&a.alive!==false).length:0,sim:at(),rain:v.wetland?.weather?.rainIntensity,windSpeed:v.wetland?.weather?.windSpeed,flame:sim?.materialWorld.fire?.snapshot()?.flameKW,objects:v.opticalParts?.length,active:sim?.matter?.activeCount,parcels:sim?.matter?.count,cells:p?.cells.size,n:g.fauna.sim.agents.length,queued:sim?.islandClock?.decisions?.waiting};
 }
 async function idle(seconds){
  const t=now(),s=at();
  do{await frame();gpuRead();}while((sim?at()-s:(now()-t)/1000)<seconds&&now()-t<30000)
 }
 async function sample(name,seconds,act,wall=false){
  window.stage=name;
  const a={name,lod:+field('lod').value,start:snapshot(),cpu:{},calls:{},incl:{},frames:[],wild:[],wind:[],budgets:[],gpu:[],passes:[]};
  if(trace||poolEdits)a.contact={faces:0,peak:0};
  if(poolEdits)a.pool={steps:0,cells:0,changed:0,donors:0};
  if(contacts){a.contacts=[];a.published=[];a.replays=[];a.delivered=[];a.reused=0;a.followups=a.between=0;}
  if(surveyEdits)Object.assign(a.pool,{surveyed:0,pileCells:0,pileUpdates:0,pileMoves:0});
  if(swash){a.swash=[];a.bed={created:0,replaced:0,grains:0,exchange:p.exchange};}
  const t=now();last=t;cur=a;
  if(act)run('grip',act,null,[]);
  do{
   await frame();
   if(now()-t>Math.max(30000,seconds*9000))throw Error('Stalled '+name);
  }while((wall?(now()-t)*.001:at()-a.start.sim)<seconds-1e-6||!a.frames.length);
  cur=null;
  if(swash)a.bed.exchange=p.exchange-a.bed.exchange;
  a.ms=now()-t;a.end=snapshot();a.seconds=a.end.sim-a.start.sim;samples.push(a);
 }
 if(mode==='lod'){
  await idle(2);await sample('Preview200',3,null,true);
 }
 if(mode==='optics'){
  const [x,y,z]=spot;
  v.controls.target.set(x,y,z);v.camera.position.set(x,y+4.3,z+4.9);v.controls.update();await idle(2);
  await sample('Optics preview',6,null,true);
  for(let n=0;n<8&&timers.length;n++){await frame();gpuRead();}
  Object.assign(meta,{timerLeft:timers.length,disjoint,glError:gl.getError()});window.stage='done';return;
 }
 window.stage='Starting physics';await field('play').onclick();if(!v.activePhysics&&field('notice').textContent.includes('did not start'))throw Error(field('notice').textContent);while(!v.activePhysics)await frame();
 sim=v.activePhysics;sea=sim.pondSea;p=sea.pools;
 if(shelf){sim.shore.trackShore(target.x,target.z,3);if(!p.shelves?.size)throw Error('Shelf missing');}
 bind();
 if(poolEdits)traceContact();
 if(vessel){
  await vessel.measure({mode,sim,v,idle,sample,samples,meta});
 }else if(drop){
  if(trace)traceContact();
  const [x,y,z]=spot;
  v.controls.target.set(x,y,z);v.camera.position.set(x,y+4.3,z+4.9);v.controls.update();
  await sample('Drop',14,null,true);await sample('Rolling',12,null,true);
 }else{
  await idle(3);
  if(mode==='shelfTravel'){
   // Use the same three-metre physical survey as the shelf workload.
   // Measure that survey separately from finding and framing the view.
   const visit=()=>{
    const sh=sim.shore,rocks=sh.stones.motion.rocks;
    const n=rocks.shelves.length;
    change('transect','coquina-high');
    const {x,z}=v.controls.target;
    cur.destination=[x,z];
    const t=now();
    sh.trackShore(x,z,3);
    cur.visit={new_shelves:rocks.shelves.length-n,track_ms:now()-t};
   };
   await sample('Beach',4);
   await sample('First visit',4,visit);
   await sample('Beach return',4,()=>change('transect','swash'));
   await sample('Revisit',4,visit);
  }
  else if(mode==='school')await sample('School',7);
  else if(mode==='night')await sample('Night',6);
  else if(mode==='storm'){await sample('Storm',6);}
  else if(mode.startsWith('optics')){
   const [x,y,z]=spot;
   v.controls.target.set(x,y,z);v.camera.position.set(x,y+4.3,z+4.9);v.controls.update();
   await idle(1);await sample('Optics',4);
  }
  else if(mode==='fire'){
   const {duneFuel}=await asset('fire-controls'),{nearbyFuel}=await asset('lightning-heat'),{activeMass,heat}=await asset('material-reactions');
   const fuel=duneFuel(sim),p=fuel.position;
   v.controls.target.set(p.x,p.y+.25,p.z);v.camera.position.set(p.x+3.4,p.y+2.2,p.z+1.2);v.controls.update();
   await idle(1);
   await sample('Dry dune',3);
   const sites=new Set([fuel]);
   for(const s of nearbyFuel(sim,p.x,p.z)){
    if(sites.size>=12)break;
    const f=sim.materialWorld.fire.admit(s);
    if(f?.fuel>.15 && f.position.distanceToSquared(p)<6.25)sites.add(f);
   }
   meta.pulses=sites.size;
   for(const site of sites)heat(site,activeMass(site)*900000);
   await idle(.6);await sample('Dune fire',5);
  }
  else if(mode==='workers'||mode==='grove'){
   if(mode==='grove')await sample('Scrub',5);
   else{window.stage='profiling';while(!window.begin)await frame();
   await sample('Baseline',8);window.stage='profEnd';while(!window.end)await frame();}
   const center=target.clone(),eye=v.camera.position.clone();
   const run=function(){
     const d=sim.time-start;
     const dx=iz*d*1.65,dz=-ix*d*1.65;
     v.camera.position.copy(eye);v.camera.position.x+=dx;v.camera.position.z+=dz;
     v.controls.target.copy(center);v.controls.target.x+=dx;v.controls.target.z+=dz;v.controls.update();
     if(d<6)requestAnimationFrame(run);
   };
   const start=sim.time;run();await sample('Moving',6);
   await idle(1);await sample('Stopped',4);
  }
  else if(shelf)await sample('Shelf200',7);
  else if(mode==='lod'){
   for(const lod of [200,100,100,200]){
    if(+field('lod').value!==lod){slide('lod',lod);await idle(1.1)}
    await sample('Idle'+lod,3.5);
   }
  }else{
   await sample('Unedited',5);
   const {x,y:z}=waterline(g.land,sea.seaLevel);
   const sand=target.clone().set(x+.28*ix,0,z+.28*iz);
   const home=sand.clone();
   for(let k=0;k<(mode==="long"?14:7);k++){
    // Keep the original first seven. Work outward to alternate sides from there.
    const offset=k<7?k-3:(k%2?1:-1)*Math.ceil(k/2);
    await sample('Holding '+(k+1),.45,()=>{
     sand.copy(home).add(target.clone().set(offset*.72*iz,0,-offset*.72*ix));
     sand.y=sim.matter.groundHeight(sim,sand.x,sand.z);
     physicalGrip(sim,sand,.31,{});
     grabBulkMaterials(sim,sea,sand,.31);
     if(!sim.heldChunk)throw Error('Missed the ground');
     const g=sim.sphereGrip;
     g.mass+=heldMass(sim,sea,null,1000)-g.items.reduce((m,i)=>m+i.body.mass(),0);
     g.target.copy(sand).add(target.clone().set(.48*ix,.78,.48*iz));
     moveChunk(sim,g.target);
     if(sea.held){sea.moveLift(g.target);sea.moveLift(g.target);}
    });
    await sample('Dropped '+(k+1),.65,()=>{
     dropBodies(sim);releaseChunk(sim);sea.release();
    });
   }

   await sample('Settling',4);await sample('After',6);await idle(4); await sample('Later',8);
  }
 }
 for(let n=0;n<8&&timers.length;n++){await frame();gpuRead();}
 Object.assign(meta,{timerLeft:timers.length,disjoint,stats:sim.islandClock.decisions?.stats,issue:sim.islandClock.decisions?.reason,glError:gl.getError()});
 window.stage='done';
}
