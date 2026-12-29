import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceIsland,BeachTurns} from '../src/asset-studio/island-clock.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {beachDecisionSteps} from '../src/asset-studio/playback-pacing.js';
import {DecisionRunner} from '../src/asset-studio/wildlife-decision-runner.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Pools} from '../src/asset-studio/island-shore/pools.js';
import {WaterExchange,fluidImpulse} from '../src/asset-studio/animal-water.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {parseHTML} from 'linkedom';
import {bindPerformance,performanceControls} from '../src/asset-studio/performance-controls.js';

const dt=beachDecisionSteps/120;
function clock(decisions){
 return {decisions,animalSteps:0,reserve:0,wildlifeStride:beachDecisionSteps};
}
function messages(resume){
 const queue=[],port1={close(){}},port2={close(){},postMessage(data){queue.push(()=>port1.onmessage({data}));}};
 const turns=new BeachTurns(resume,{port1,port2});
 return {turns,queue,deliver(){queue.shift()();}};
}

test('inter-slice delivery is opt-in, persists in this tab and resets without replacing the worker',()=>{
 const saved=new Map();
 function page(){
  const {document,Event}=parseHTML('<aside>'+performanceControls+'</aside>');
  document.defaultView.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  for(const select of document.querySelectorAll('select'))Object.defineProperty(select,'value',{writable:true});
  const field=k=>document.getElementById('studio-'+k);
  const decisions={worker:{}},sim={islandClock:clock(decisions)};
  bindPerformance(field,{islandShore:{history:{}}},new URLSearchParams('scene=asset-studio'),()=>sim);
  const item=field('perf-splitUpdates');
  assert.equal(item.checked,decisions.splitUpdates);
  return {decisions,enable(){
   item.checked=true;
   item.dispatchEvent(new Event('change',{bubbles:true}));
  },reset(){field('perf-reset').click();}};
 }
 const tab=page(),worker=tab.decisions.worker;
 assert.equal(tab.decisions.splitUpdates,false);
 tab.enable();
 assert.equal(tab.decisions.splitUpdates,true);
 assert.equal(tab.decisions.worker,worker);
 assert.equal(tab.decisions.publicationMs,250);
 const next=page();
 assert.equal(next.decisions.splitUpdates,true);
 next.reset();
 assert.equal(next.decisions.splitUpdates,false);
 assert.equal(page().decisions.splitUpdates,false);
});

test('a recovery turn spends one time budget with or without replies between slices',()=>{
 function run(split){
  const records=[],steps=[],budgets=[],decisions={
   worker:{},pending:[{}],capacity:2,waiting:1,pacing:{seconds(t){return t;}},
   enqueue(){records.push(count);}
  };
  const c=clock(decisions),wind={active:true,queued:0,flush(){steps.push(count);}};
  c.observeBudget=(...args)=>budgets.push(args);
  let count=0,elapsed=0;
  const physics={stand:{windRunner:wind},islandClock:c,accumulator:0,advance:StudioPhysics.prototype.advance,step(){count++;wind.queued++;}};
  const advance=wall=>{elapsed+=advanceIsland(physics,{garden:{}},{},wall,split?tasks.turns:null);};
  const tasks=messages(()=>advance(0));
  let yields=0;
  for(const [wall,queued] of [[.027,0],[.18,0],[.199,31],[.16,0],[.09,0],[10,0],[.001,0]]){
   wind.queued=queued;
   advance(wall);
   while(tasks.queue.length){
    assert.equal(tasks.queue.length,1);
    assert.ok(tasks.turns.remaining>0&&tasks.turns.remaining<=.125);
    tasks.deliver();yields++;
   }
   assert.equal(tasks.turns.remaining,0);
   assert.ok(wind.queued<=36);
  }
  assert.equal(budgets.length,7);
  assert.equal(yields>0,split);
  assert.ok(Math.abs(elapsed-count/120)<1e-12);
  return {steps,count,budgets,records,reserve:c.reserve,phase:c.animalSteps,partial:physics.accumulator};
 }
 assert.deepEqual(run(true),run(false));
});

test('short, empty and local turns finish inline and stale continuations cannot advance a resumed world',()=>{
 const decisions={worker:{},pending:[],capacity:2,pacing:{seconds:t=>t},enqueue(){}};
 const physics={stand:{},islandClock:clock(decisions),accumulator:0,advance:StudioPhysics.prototype.advance,step(){count++;}};
 let count=0;
 const advance=wall=>advanceIsland(physics,{garden:{}},{},wall,tasks.turns);
 const tasks=messages(()=>advance(0));
 assert.equal(advance(.15),.15);
 decisions.pending.push({});
 assert.equal(advance(.025),.025);
 assert.equal(tasks.queue.length,0);
 advance(.2);
 assert.equal(count,30);
 tasks.turns.cancel();
 advance(.15);
 assert.equal(count,39);
 tasks.deliver();
 assert.equal(count,39);
 decisions.worker=null;
 tasks.deliver();
 assert.equal(count,48);
 advance(.2);
 assert.equal(count,72);
 assert.equal(tasks.queue.length,0);
 decisions.worker={};
 advance(.15);
 tasks.turns.dispose();
 tasks.deliver();
 assert.equal(count,81);
});

test('a missing reply never blocks a turn and a wind cap still prevents an extra step',{timeout:4000},async()=>{
 const decisions={worker:{},pending:[{}],capacity:2,pacing:{seconds:t=>t},enqueue(){}};
 const wind={active:true,queued:18,flush(){}};
 const physics={stand:{windRunner:wind},islandClock:clock(decisions),accumulator:0,
  advance:StudioPhysics.prototype.advance,step(){wind.queued++;}};
 let resume,finish;
 const done=new Promise(resolve=>finish=resolve);
 const turns=new BeachTurns(()=>{
  resume=advanceIsland(physics,{garden:{}},{},0,turns);
  finish();
 });
 try{
  const first=advanceIsland(physics,{garden:{}},{},.2,turns);
  assert.equal(first,.075);
  assert.equal(wind.queued,27);
  await done;
  assert.equal(resume,.075);
  assert.equal(wind.queued,36);
  assert.equal(turns.remaining,0);
  assert.equal(advanceIsland(physics,{garden:{}},{},.1,turns),0);
 }finally{turns.dispose();}
});

// Use the real snapshot, delta, input and handoff paths. Control just the
// timing of delivery and the force or motion applied by the test resident.
function beach(step,agents=[],sea=null){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.agents=agents;sim.ecology=eco;sim.samples=[];
 sim._lastStreamKey=sim.streamKey(0,0,land);
 const install=s=>Object.defineProperty(s,'step',{value:step});
 install(sim);
 const view={garden:{land,fauna:{sim},ecology:eco,calendarHours:null},camera:{position:{x:0,z:0}},sea};
 let worker,epoch;
 const inputs=[];
 const runner=new DecisionRunner({terminate(){},postMessage(m){
  if(m.init){
   epoch=m.epoch;
   worker=new DecisionWorld(structuredClone(m.init));
   install(worker.root.sim);
  }
  if(m.ticks)inputs.push(...structuredClone(m.ticks));
 }});
 const physics=view.activePhysics={stand:{},islandClock:clock(runner),accumulator:0,advance:StudioPhysics.prototype.advance};
 const enqueue=()=>runner.enqueue(view,physics,{},dt,()=>assert.fail('unexpected fallback'));
 function reply(count=1){
  if(!runner.ready)runner.receive({epoch,ready:true});
  assert.ok(inputs.length>=count);
  const loads=[],ripples=[];
  for(const input of inputs.splice(0,count))ripples.push(...worker.step(input,loads));
  const patch=structuredClone(worker.graph.encode(worker.root));
  const packet={epoch,count,patch,loads,ripples,solveMs:20,packMs:2};
  return ()=>runner.receive(packet);
 }
 return {land,sim,view,physics,runner,enqueue,reply};
}

test('a posted pose can land before the next sweep without losing a hit, a miss or the second impulse',()=>{
 function strike(mode,start,end,scale){
  const a={id:1,x:1.65,y:1,z:start,vx:0,vy:0,vz:0,len:.1,width:.1,height:.1,sizeScale:scale,alive:true,emerged:true};
  const {land,physics,view,runner,reply}=beach(function(){this.agents[0].z=end;},[a]);
  const m=animalMass(a),props={view,land};
  const rock={px:1.15,pz:0,lift:.98,floor:0,radius:.02,thickness:.04,vx:100,vy:0,vz:0,invMass:.5,awake:true,speed:100};
  const other={...rock,px:6,vx:-30,invMass:10,speed:30};
  let n=0,first=0,contact;
  physics.islandClock.animalSteps=6;
  physics.step=()=>{
   if(++n!==10)return;
   if(mode==='local')runner.sync('control');
   const bodies=animalContacts(props,null,.05,null,[rock]);
   contact=bodies.sweep(rock,.05);
   first=a.vx;
   bodies.sweep(other,.05);
  };
  const advance=wall=>advanceIsland(physics,view,{},wall,mode==='local'?null:tasks.turns);
  const tasks=messages(()=>advance(0));
  try{
   advance(.15);
   if(mode!=='local'){
    assert.equal(n,9);
    const publish=reply();
    if(mode==='early')publish();
    tasks.deliver();
    if(mode==='late')publish();
   }
   assert.equal(n,18);
   assert.equal(runner.stats.ticks+runner.stats.localTicks,1);
   assert.equal(runner.stats.ticks,mode==='early'?1:0);
   assert.ok(Math.abs(m*a.vx+rock.vx/rock.invMass+other.vx/other.invMass-197)<1e-10);
   if(!end)assert.ok(first>0&&a.vx<first&&other.vx>-30);
   else assert.equal(first,0);
   return {contact,first,rock,other,vx:a.vx,z:a.z,recoil:a.recoil};
  }finally{runner.discard();}
 }
 for(const scale of [.75,1])for(const [start,end] of [[0,0],[0,.4],[.4,0],[.4,.4]]){
  const reference=strike('local',start,end,scale);
  assert.deepEqual(strike('early',start,end,scale),reference);
  if(!start)assert.deepEqual(strike('late',start,end,scale),reference);
 }
});

test('a partial publication carries the missing current and wake into replay exactly once',()=>{
 function strokes(mode,force){
  const x=-81.36,z=112.13,y=-.072,bed=-.31;
  const sea=new WindSea(0,0);
  sea.seaLevel=0;sea.sampleTime(0);
  const ground={height:()=>bed};
  const pools=sea.pools=new Pools(sea,ground.height);
  function stroke(dt,land,wind,water,eco,physics){
   const exchange=new WaterExchange({sea:water,land:ground,physics},dt,physics.pendingWater);
   const q=exchange.point(x,y,z,0,bed);
   this.samples.push([q.u,q.v,q.w]);
   if(this.samples.length<=2){
    const sign=this.samples.length===1?1:-.25;
    fluidImpulse({vx:0,vy:0,vz:0},.08,q,force*sign,.25*force*sign,-.8*force*sign);
   }
   exchange.finish();
  }
  const {runner,sim,enqueue,reply}=beach(stroke,[],sea);
  try{
   enqueue();
   if(mode==='fresh'||mode==='mixed')reply()();
   enqueue();
   if(mode==='fresh')reply()();
   enqueue();
   if(mode==='whole')reply(3)();
   if(mode==='two')reply(2)();
   if(mode==='separate'){reply()();reply()();}
   if(mode==='mixed')reply()();
   if(mode==='fresh')reply()();
   const outstanding=runner.pending.length;
   runner.sync('pickup');
   assert.equal(runner.stats.localTicks,outstanding);
   assert.equal(runner.stats.localTicks+runner.stats.ticks,3);
   assert.ok(!runner.replayWater?.length);
   const flow=sea.flow(x,z,y);
   return {samples:sim.samples,final:[flow.x,flow.y,flow.z],energy:pools.wake?.energy()??0};
  }finally{runner.discard();}
 }
 for(const force of [0,.16,-.09]){
  const ref=strokes('whole',force);
  assert.equal(ref.energy>0,!!force);
  for(const mode of ['two','separate','mixed','fresh','none']){
   const r=strokes(mode,force);
   assert.equal(r.samples.length,3);
   const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,mode+' '+a+' vs '+b);
   for(let i=0;i<3;i++){
    close(r.final[i],ref.final[i]);
    close(r.samples[2][i],ref.final[i]);
    for(let j=0;j<3;j++)close(r.samples[j][i],ref.samples[j][i]);
   }
   close(r.energy,ref.energy);
  }
 }
});
