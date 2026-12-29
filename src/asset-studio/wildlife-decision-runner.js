import {WildlifePacing} from './playback-pacing.js';
import {WildlifeState} from './wildlife-state.js';
import {applyLoads} from './animal-support.js';
import {advanceDecisionTick,applyAnimalRipple,applyDisturbances} from './wildlife-decisions.js';
import {resolveEffectiveLand} from './coastal-fauna.js';
import {refreshFoodCellOrder} from './coastal-food.js';
import {habitatInput,habitatPlanting,createHabitat} from './wildlife-habitat.js';
import {surveyedDunes} from './island-shore/aeolian.js';
import {standingStock} from './coastal-props.js';
import {bindShelterSurvey} from './shelter-geometry.js';

export class DecisionRunner{
 constructor(worker){
  this.duneSurvey={};
  this.pacing=new WildlifePacing();
  this.worker=worker;this.epoch=0;this.pending=[];this.flight=0;
  this.receivedTicks=0;this.solvedTicks=0;
  this.stats={ticks:0,localTicks:0,batches:0,invalidations:0,handoffs:{},solveMs:0,packMs:0};
  worker.onmessage=({data})=>this.receive(data);
  worker.onerror=worker.onmessageerror=()=>{this.reason='Decision worker unavailable';this.dispose();};
 }
 // Send the expensive first snapshot while loading. The preview still owns
 // its animals and food. A disposable worker copy exercises the hot paths.
 prepare(garden,view,physics,wind){
  if(!this.worker||this.graph||this.preview)return;
  const graph=new WildlifeState(),root={sim:garden.fauna.sim,eco:garden.ecology};
  try{
   const preview=graph.encode(root);
   const warm=view&&{input:habitatInput(view,physics,wind),props:habitatPlanting(garden),
    material:garden.land.sandMaterial,coastVersion:garden.land.coastVersion,
    dunes:surveyedDunes(physics.sandTerrain?.base?.aeolian)};
   this.worker.postMessage({preview,warm,epoch:this.epoch},[preview.fields.buffer,preview.values.buffer]);
   // Only the per-field baselines are needed to compute the first patch.
   graph.rows=null;graph.fields=null;graph.values=null;
   this.preview={graph,root};
   // Let loading wait for the worker's baseline, without blocking an
   // immediate Play or pickup. Those messages follow it in queue order.
   return new Promise(resolve=>{
    this.finishPreview=()=>{clearTimeout(timer);this.finishPreview=null;resolve();};
    const timer=setTimeout(this.finishPreview,10000);
   });
  }catch(e){this.reason=e.message;this.discard();}
 }
 start(view,physics,wind){
  const {fauna,land,ecology}=view.garden,sim=fauna.sim;
  // Capture every change since preparation, including a grab on this tick.
  // Replaced populations and subsequent restarts get a fresh snapshot.
  const preview=this.preview;this.preview=null;
  const primed=!!preview&&preview.root.sim===sim&&preview.root.eco===ecology;
  this.sentBarriers=this.sentImpacts=undefined;
  this.graph=primed?preview.graph:new WildlifeState();
  const root=primed?preview.root:{sim,eco:ecology};
  this.root=root;this.view=view;this.physics=physics;this.streamKey=sim._lastStreamKey;
  sim.ecology=ecology;
  sim.land=resolveEffectiveLand(land,physics);sim.stimuli.land=sim.land;fauna._activeLand=sim.land;
  sim.beforeWorldEdit=reason=>this.sync(reason);
  const definition={seed:land.seed,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup,climate:land.climate,material:land.sandMaterial,state:this.graph.encode(root),
   props:habitatPlanting(view.garden)};
  this.assets=sim.marshAssets;this.plants=view.garden.reeds?.placed;
  this.plantSignature=JSON.stringify(definition.props);
  // The renderer only decodes subsequent patches. Retain object identities,
  // but release the encoder's per-field baselines and scratch buffers.
  this.graph.last=[];this.graph.values=null;this.graph.fields=null;
  this.receivedTicks=0;this.solvedTicks=0;this.recentRipples=[];
  this.definition={...definition,state:undefined};
  this.worker.postMessage({epoch:++this.epoch,init:definition,primed},[definition.state.fields.buffer,definition.state.values.buffer]);
  this.watchdog();
 }
 watchdog(){
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>{this.reason='Decision worker timed out';this.dispose();},10000);
 }
 receive(data){
  if(data.prepared){
   if(data.dunes&&data.epoch===this.epoch){
    this.stats.surveyBytes=data.dunes.bytes;
    this.duneSurvey={...data.dunes,stock:standingStock};
   }
   this.finishPreview?.();
   if(data.retry&&data.epoch===this.epoch){this.reason=data.retry;this.discard();}
   return;
  }
  if(data.epoch!==this.epoch||!this.worker)return;
  if(data.solved!==undefined){
   const ticket=this.pending[data.solved-this.receivedTicks-1];
   if(ticket?.sent!=null)this.pacing.response(performance.now()-ticket.sent,ticket.input.dt);
   this.solvedTicks=Math.max(this.solvedTicks,data.solved);
   return;
  }
  clearTimeout(this.timer);
  if(data.retry){
   this.reason=data.retry;this.dispose();
   return;
  }
  if(data.ready){this.ready=true;this.dispatch();return;}
  if(!this.flight)return;
  const firstNew=this.root.sim.nextId;
  this.graph.apply(data.patch);
  const sim=this.root.sim;
  sim.bindSectorRecruitment(this.view.garden.land);
  if(sim.nextId!==firstNew || this.pending.slice(0,data.count).some(t=>t.input.stream))for(const a of sim.agents){
   if(a.perch&&!a.perch.read)this.view.garden.props?.bindPerch(a);
  }
  this.publishedAt=performance.now();
  this.receivedTicks+=data.count;
  this.solvedTicks=Math.max(this.solvedTicks,this.receivedTicks);
  applyLoads(this.physics,data.loads,this.view.sea);
  for(const event of data.ripples)applyAnimalRipple(this.view.sea,event);
  this.recentRipples.push(...data.ripples);
  this.recentRipples=this.recentRipples.slice(-12);
  this.pacing.record(data.count,data.solveMs+data.packMs,this.pending[0].input.dt);
  this.pending.splice(0,data.count);
  // A later input may already own a water snapshot taken before this
  // publication. Keep exactly the impulses missing from the oldest such
  // snapshot, including their depth-resolved wakes. The live sea has
  // already received these loads and must never receive them again.
  const through=this.pending[0]?.input.heardThrough;
  if(through===undefined)this.replayWater=null;
  else{
   this.replayWater=this.replayWater?.filter(p=>p.tick>through);
   for(const p of data.loads??[])if(p.water&&p.tick>through)(this.replayWater??=[]).push(p);
  }
  this.flight-=data.count;
  this.stats.ticks+=data.count;this.stats.batches++;
  this.stats.spatial=data.spatial;this.stats.solveMs=data.solveMs;this.stats.packMs=data.packMs;
  if(this.flight)this.watchdog();
  this.dispatch();
 }
 dispatch(){
  if(!this.ready||this.flight===this.pending.length)return;
  const ticks=this.pending.slice(this.flight).map(({input})=>{
   // The worker retains unchanged collision geometry. Keep every pending
   // reference for replay, which can start at any tick in this batch.
   const packet={...input};
   if(input.barriers===this.sentBarriers)packet.barriers=undefined;
   if(input.impacts===this.sentImpacts)packet.impacts=undefined;
   this.sentBarriers=input.barriers;
   this.sentImpacts=input.impacts;
   return packet;
  });
  this.worker.postMessage({epoch:this.epoch,ticks,publicationMs:this.publicationMs});
  if(!this.flight)this.watchdog();
  this.flight=this.pending.length;
 }
 get waiting(){
  return this.pending.length-(this.solvedTicks-this.receivedTicks);
 }
 get capacity(){
  // Count work already solved but waiting for an atomic publication separately.
  // Even if the UI misses replies, handoff/replay stays bounded.
  if(!this.worker)return Infinity;
  // Budget lag in world seconds across decision frequencies.
  const dt=this.pending[0]?.input?.dt||1/15;
  const unsolved=Math.ceil((1/3)/dt),unpublished=Math.ceil((7/15)/dt);
  return Math.max(0,Math.min(unsolved-this.waiting,unpublished-this.pending.length));
 }
 // A scoop changes the next habitat input. It needn't replay every
 // pending ecology tick unless the hand actually takes an animal.
 queueGrab({x,y,z},radius,caught){
  if(!this.worker||!this.graph)return false;
  (this.disturbances??=[]).push({grab:{x,y,z,radius,caught}});
  return true;
 }
 queueDisturbance(args,medium){
  if(!this.worker||!this.graph)return false;
  (this.disturbances??=[]).push({args,medium});return true;
 }
 enqueue(view,physics,wind,dt,local){
  if(!this.worker||view.garden.calendarHours!==null||view.garden.fauna.hand?.length||view.garden.fauna.sim.handSectors?.size){
   this.sync('local tick');local();this.stats.localTicks++;return;
  }
  const {fauna,land}=view.garden,sim=fauna.sim;
  try{
   if(this.graph&&(this.assets!==sim.marshAssets||this.plants!==view.garden.reeds?.placed)){
    this.assets=sim.marshAssets;this.plants=view.garden.reeds?.placed;
    if(JSON.stringify(habitatPlanting(view.garden))!==this.plantSignature)this.sync('habitat edit');
   }
   if(!this.graph)this.start(view,physics,wind);
   const input=habitatInput(view,physics,wind);
   const {x,z}=view.camera.position,key=sim.streamKey(x,z,land);
   if(key!==this.streamKey){input.stream={x,z};this.streamKey=key;}
   input.dt=dt;input.heardThrough=this.receivedTicks;input.tick=this.receivedTicks+this.pending.length+1;
   // Seal mutable wave/terrain input at its physics tick, including queued ticks.
   if(this.disturbances)input.disturbances=this.disturbances;
   // Finite water and rolling stones are already independent, freshly
   // allocated snapshots. Keep those exact copies for a possible replay.
   // The spectrum, individual ripples and editable tiles still need sealing.
   const {barriers,impacts,water,...mutable}=input;
   const {pools,stones,...waves}=water??{};
   const sealed=structuredClone({...mutable,water:water&&waves});
   if(water){sealed.water.pools=pools;sealed.water.stones=stones;}
   this.pending.push({input:{...sealed,barriers,impacts},sent:performance.now()});
   this.disturbances=null;
  }catch(e){this.reason=e.message;this.dispose();local();this.stats.localTicks++;return;}
  try{this.dispatch();}catch(e){this.reason=e.message;this.dispose();}
 }
 sync(reason='pause or reset'){
  if(!this.graph)return;
  this.replay(reason);
  // A pause, real animal grab or fallback can precede the next enqueue.
  if(this.disturbances){applyDisturbances(this.root,this.disturbances);this.disturbances=null;}
 }
 replay(reason){
  clearTimeout(this.timer);this.epoch++;this.ready=false;this.flight=0;this.graph=null;
  this.solvedTicks=this.receivedTicks;
  const work=this.pending.splice(0);this.stats.invalidations++;
  const counts=this.stats.handoffs;counts[reason]=(counts[reason]??0)+1;
  if(this.root?.sim)this.root.sim.beforeWorldEdit=null;
  const {sim,eco}=this.root;
  refreshFoodCellOrder(eco);
  if(!work.length)return;
  const {seed,climate,material,props,coastVersion,barrierRunup}=this.definition;
  const habitat=createHabitat(seed,climate,material,props,coastVersion,barrierRunup);
  bindShelterSurvey(habitat.land,this.shelterSurvey??={});
  habitat.duneSurvey=this.duneSurvey;
  habitat.formationSource=this.physics.sandTerrain?.base?.aeolian;
  habitat.ripples=this.recentRipples;
  habitat.pendingWater=this.replayWater;this.replayWater=null;
  const perches=sim.agents.filter(a=>a.perch).map(a=>[a.perch,a.perch.read,a.perch.readWood]);
  const existingSectors=new Set(sim.sectorRecords.values());
  const existingPerches=new Set(perches.map(([perch])=>perch));
  const planting={assignSupport:sim.assignSupport,marshAssets:sim.marshAssets,marshCrowns:sim.marshCrowns};
  const liveLand=sim.land,movingGrainNear=sim.movingGrainNear,stand=sim.marshStand;
  try{
   habitat.bindPlanting(sim,props);
   for(const {input} of work){
    const loads=[];
    for(const event of advanceDecisionTick(this.root,habitat,input,loads))applyAnimalRipple(this.view.sea,event);
    applyLoads(this.physics,loads,this.view.sea);
    this.stats.localTicks++;
   }
  }finally{
   for(const [perch,read,readWood] of perches){perch.read=read;if(readWood)perch.readWood=readWood;}
   sim.land=sim.stimuli.land=liveLand;sim.movingGrainNear=movingGrainNear;sim.marshStand=stand;
   Object.assign(sim,planting);
   for(const rec of sim.sectorRecords.values())if(!existingSectors.has(rec))rec.create=null;
   sim.bindSectorRecruitment(this.view.garden.land);
   for(const a of sim.agents)if(a.perch&&!existingPerches.has(a.perch))this.view.garden.props?.bindPerch(a);
  }
 }
 discard(){
  this.replayWater=null;
  this.finishPreview?.();
  clearTimeout(this.timer);this.epoch++;this.ready=false;this.flight=0;
  if(this.root?.sim)this.root.sim.beforeWorldEdit=null;
  this.pending.length=0;this.graph=null;this.preview=null;this.worker?.terminate();this.worker=null;
 }
 dispose(){this.sync();this.discard();}
}
export function startDecisionWorker(){
 if(typeof Worker==='undefined')return null;
 try{return new DecisionRunner(new Worker(new URL('./wildlife-decision-worker.js',import.meta.url),{type:'module'}));}catch{return null;}
}
