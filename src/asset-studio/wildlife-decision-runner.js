import {WildlifeState} from './wildlife-state.js';
import {advanceDecisionTick,applyAnimalRipple} from './wildlife-decisions.js';
import {resolveEffectiveLand} from './coastal-fauna.js';
import {refreshFoodCellOrder} from './coastal-food.js';
import {habitatInput,habitatPlanting,createHabitat} from './wildlife-habitat.js';

export class DecisionRunner{
 constructor(worker){
  this.worker=worker;this.epoch=0;this.pending=[];this.flight=0;
  this.stats={ticks:0,localTicks:0,batches:0,invalidations:0,handoffs:{},solveMs:0,packMs:0};
  worker.onmessage=({data})=>this.receive(data);
  worker.onerror=worker.onmessageerror=()=>{this.reason='Decision worker unavailable';this.dispose();};
 }
 start(view,physics,wind){
  const {fauna,land,ecology}=view.garden,sim=fauna.sim;
  this.graph=new WildlifeState();
  const root={sim,eco:ecology};
  this.root=root;this.view=view;this.physics=physics;
  sim.ecology=ecology;
  sim.land=resolveEffectiveLand(land,physics);sim.stimuli.land=sim.land;
  sim.beforeWorldEdit=reason=>this.sync(reason);
  const definition={seed:land.seed,climate:land.climate,material:land.sandMaterial,state:this.graph.encode(root),
   props:habitatPlanting(view.garden)};
  this.assets=sim.marshAssets;this.plants=view.garden.reeds?.placed;
  this.plantSignature=JSON.stringify(definition.props);
  // The renderer only decodes subsequent patches. Retain object identities,
  // but release the encoder's per-field baselines and scratch buffers.
  this.graph.last=[];this.graph.values=null;this.graph.fields=null;
  this.receivedTicks=0;this.recentRipples=[];
  this.definition={...definition,state:undefined};
  this.worker.postMessage({epoch:++this.epoch,init:definition},[definition.state.fields.buffer,definition.state.values.buffer]);
  this.watchdog();
 }
 watchdog(){
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>{this.reason='Decision worker timed out';this.dispose();},10000);
 }
 receive(data){
  if(data.epoch!==this.epoch||!this.worker)return;
  clearTimeout(this.timer);
  if(data.retry){
   if(data.retry==='sector exchange')this.sync(data.retry);
   else {this.reason=data.retry;this.dispose();}
   return;
  }
  if(data.ready){this.ready=true;this.dispatch();return;}
  if(!this.flight)return;
  this.graph.apply(data.patch);
  this.publishedAt=performance.now();
  this.receivedTicks+=data.count;
  for(const event of data.ripples)applyAnimalRipple(this.view.sea,event);
  this.recentRipples.push(...data.ripples);
  this.recentRipples=this.recentRipples.slice(-12);
  this.pending.splice(0,data.count);
  this.flight-=data.count;
  this.stats.ticks+=data.count;this.stats.batches++;
  this.stats.spatial=data.spatial;this.stats.solveMs=data.solveMs;this.stats.packMs=data.packMs;
  if(this.flight)this.watchdog();
  this.dispatch();
 }
 dispatch(){
  if(!this.ready||this.flight===this.pending.length)return;
  const ticks=this.pending.slice(this.flight).map(t=>t.input);
  this.worker.postMessage({epoch:this.epoch,ticks});
  if(!this.flight)this.watchdog();
  this.flight=this.pending.length;
 }
 get capacity(){return this.worker?Math.max(0,5-this.pending.length):Infinity;}
 enqueue(view,physics,wind,dt,local){
  if(!this.worker||view.garden.calendarHours!==null||view.garden.fauna.hand?.length){
   this.sync('local tick');local();this.stats.localTicks++;return;
  }
  const {fauna,land}=view.garden,sim=fauna.sim;
  // Stream on the owner of the sector closures. Fence before a topology change.
  const key=sim.streamKey(view.camera.position.x,view.camera.position.z,land);
  if(key!==sim._lastStreamKey){this.sync('stream');local();this.stats.localTicks++;return;}
  try{
   if(this.graph&&(this.assets!==sim.marshAssets||this.plants!==view.garden.reeds?.placed)){
    this.assets=sim.marshAssets;this.plants=view.garden.reeds?.placed;
    if(JSON.stringify(habitatPlanting(view.garden))!==this.plantSignature)this.sync('habitat edit');
   }
   if(!this.graph)this.start(view,physics,wind);
   const input=habitatInput(view,physics,wind);
   input.dt=dt;input.heardThrough=this.receivedTicks;input.tick=this.receivedTicks+this.pending.length+1;
   // Seal mutable wave/terrain input at its physics tick, including queued ticks.
   this.pending.push({input:structuredClone(input)});
  }catch(e){this.reason=e.message;this.dispose();local();this.stats.localTicks++;return;}
  try{this.dispatch();}catch(e){this.reason=e.message;this.dispose();}
 }
 sync(reason='pause or reset'){
  if(!this.graph)return;
  clearTimeout(this.timer);this.epoch++;this.ready=false;this.flight=0;this.graph=null;
  const work=this.pending.splice(0);this.stats.invalidations++;
  const counts=this.stats.handoffs;counts[reason]=(counts[reason]??0)+1;
  if(this.root?.sim)this.root.sim.beforeWorldEdit=null;
  const {sim,eco}=this.root;
  refreshFoodCellOrder(eco);
  if(!work.length)return;
  const {seed,climate,material,props}=this.definition;
  const habitat=createHabitat(seed,climate,material,props);
  habitat.ripples=this.recentRipples;
  const perches=sim.agents.filter(a=>a.perch).map(a=>[a.perch,a.perch.read]);
  const liveLand=sim.land,movingGrainNear=sim.movingGrainNear,stand=sim.marshStand;
  try{
   for(const {input} of work){
    for(const event of advanceDecisionTick(this.root,habitat,input,true))applyAnimalRipple(this.view.sea,event);
    this.stats.localTicks++;
   }
  }finally{
   for(const [perch,read] of perches)perch.read=read;
   sim.land=sim.stimuli.land=liveLand;sim.movingGrainNear=movingGrainNear;sim.marshStand=stand;
  }
 }
 discard(){
  clearTimeout(this.timer);this.epoch++;this.ready=false;this.flight=0;
  if(this.root?.sim)this.root.sim.beforeWorldEdit=null;
  this.pending.length=0;this.graph=null;this.worker?.terminate();this.worker=null;
 }
 dispose(){this.sync();this.discard();}
}
export function startDecisionWorker(){
 if(typeof Worker==='undefined')return null;
 try{return new DecisionRunner(new Worker(new URL('./wildlife-decision-worker.js',import.meta.url),{type:'module'}));}catch{return null;}
}
