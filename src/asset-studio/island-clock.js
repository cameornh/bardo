import {moveGatheredStones,establishCrescents} from './sketch-fauna/shingle.js';
import {watchSculpts} from './island-shore/handling-memory.js';

// Keep physics on its own elapsed-time clock. Bound recovery after a stall,
// and apply backpressure before queuing more than 300 ms of wind poses.
function budget(physics,seconds){
 const runner=physics.stand.windRunner,clock=physics.islandClock;
 const decisions=clock.decisions;
 // The main thread can be briefly full while a worker reply is waiting
 // for dispatch. Bank at most one decision interval, then repay only
 // from spare capacity. Neither pause time nor a long stall is replayed.
 const wall=Math.min(.2,Math.max(0,seconds));
 const carry=clock.reserve??0;
 const due=Math.min(.2,wall+Math.min(carry,wall*.25));
 let remaining=decisions?.worker?decisions.pacing.seconds(due,decisions.waiting):due;
 if(runner?.active)remaining=Math.min(remaining,(36-runner.queued)/120-physics.accumulator);
 if(decisions){
  // Partial strides need no decision slot. Stop one physics step before
  // an unadmitted biology tick, retaining that phase across draws.
  const stride=clock.wildlifeStride;
  const steps=decisions.capacity*stride+stride-1-clock.animalSteps;
  remaining=Math.min(remaining,Math.max(0,steps/120-physics.accumulator));
 }
 if(clock.reserve!==undefined){
  clock.reserve=Math.max(0,Math.min(clock.wildlifeStride/120,carry+wall-Math.max(0,remaining)));
 }
 clock.observeBudget?.(seconds,Math.max(0,remaining));
 return remaining;
}

// A worker message is a task, so a microtask between slices would still
// leave an already posted patch unread. Keep at most one continuation and
// invalidate it on pause/reset, even if play resumes before its delivery.
export class BeachTurns{
 constructor(resume,channel=new MessageChannel()){
  this.channel=channel;
  this.epoch=0;this.remaining=0;this.completed=0;
  channel.port1.onmessage=({data})=>{
   if(this.remaining&&data===this.epoch)resume();
  };
 }
 cancel(){
  this.epoch++;this.remaining=0;
 }
 dispose(){
  this.cancel();
  this.channel.port1.close();this.channel.port2.close();
 }
 defer(seconds){
  this.remaining=seconds;
  this.channel.port2.postMessage(++this.epoch);
 }
}

export function advanceIsland(physics,view,wind,seconds,turns){
 const runner=physics.stand.windRunner,clock=physics.islandClock;
 // Charge pacing, reserve and queue capacity exactly once. A continuation
 // owns only the unused part of the original (at most 200 ms) admission.
 let remaining=turns?.remaining||budget(physics,seconds),advanced=0;
 while(remaining>0){
  // Stay below the solver's 100 ms accumulator cap even with a partial step.
  const slice=Math.min(remaining,.075);
  const elapsed=physics.advance(slice);
  remaining-=slice;
  advanced+=elapsed;
  // Start wind work while the next slice runs, without waiting for
  // the entire main-thread task to finish and drain its microtasks.
  if(remaining>0&&clock.reserve!==undefined)runner?.flush?.();
  // Retain unfinished decision intervals across draws.
  clock.animalSteps+=Math.round(elapsed*120);
  // Let the biology clock follow completed simulation time even when the GPU
  // presents infrequently. Accelerated calendars supply their own hours.
  const stride=clock.wildlifeStride;
  while(clock.animalSteps>=(stride??4)){
   const steps=stride??Math.min(9,clock.animalSteps),dt=steps/120;
   const {fauna,land,ecology,weather}=view.garden;
   view.islandShore?.updateMounds(physics);
   if(physics.shore?.waryBodies?.size)watchSculpts(physics.shore,view);
   const local=()=>{
    if(view.garden.calendarHours===null)ecology?.advanceRealSeconds(dt,land.climate,wind,weather);
    fauna.sim.stimuli.setPlayer(view.firstPerson?view.camera.position:null,dt,view.aimedGrab?.());
    if(stride)for(const a of fauna.sim.agents){
     a.prevSimX=a.x;a.prevSimY=a.y;a.prevSimZ=a.z;
    }
    fauna.advance(land,view.camera,wind,view.sea,dt,ecology,physics,weather);
   };
   if(clock.decisions)clock.decisions.enqueue(view,physics,wind,dt,local);else local();
   establishCrescents(fauna?.sim,view.sea?.stones);
   moveGatheredStones(fauna?.sim,view.sea?.stones);
   clock.animalSteps-=steps;
  }
  // Never suspend inside a physics step or a decision. Between completed
  // slices give pending worker replies a turn, without waiting for one.
  if(turns&&remaining>=1/120&&clock.decisions?.worker&&clock.decisions.pending.length){
   turns.defer(remaining);
   return advanced;
  }
 }
 if(turns){turns.remaining=0;turns.completed++;}
 return advanced;
}
