import {moveGatheredStones,establishCrescents} from './sketch-fauna/shingle.js';
import {watchSculpts} from './island-shore/handling-memory.js';

// Keep physics on its own elapsed-time clock. Bound recovery after a stall,
// and apply backpressure before queuing more than 300 ms of wind poses.
export function advanceIsland(physics,view,wind,seconds){
 const runner=physics.stand.windRunner,clock=physics.islandClock;
 const decisions=clock.decisions;
 let remaining=decisions?.worker?decisions.pacing.seconds(seconds,decisions.waiting):Math.min(.2,seconds),advanced=0;
 if(runner?.active)remaining=Math.min(remaining,(36-runner.queued)/120-physics.accumulator);
 if(decisions){
  // Partial strides need no decision slot. Stop one physics step before
  // an unadmitted biology tick, retaining that phase across draws.
  const stride=clock.wildlifeStride;
  const steps=decisions.capacity*stride+stride-1-clock.animalSteps;
  remaining=Math.min(remaining,Math.max(0,steps/120-physics.accumulator));
 }
 clock.observeBudget?.(seconds,Math.max(0,remaining));
 while(remaining>0){
  // Stay below the solver's 100 ms accumulator cap even with a partial step.
  const slice=Math.min(remaining,.075);
  const elapsed=physics.advance(slice);
  remaining-=slice;
  advanced+=elapsed;
  // Animal motion accepts at most 80 ms. Retain partial batches across draws.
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
 }
 return advanced;
}
