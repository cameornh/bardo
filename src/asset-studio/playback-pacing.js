// One beach ecology decision per three 24 Hz water steps. This is a
// fixed world cadence, independent of rendering load or detail settings.
export const beachDecisionSteps=15;

// Pace admissions to the measured capacity of the solver. A short queue
// absorbs scheduling jitter while retaining room for a late worker reply.
export class WildlifePacing {
 constructor(){this.rate=1;this.cost=0;this.admission=1;this.load=0;this.hz=60;this.clearSeconds=0;}
 record(count,busyMs,dt){
  if(!(count>0&&busyMs>0&&dt>0))return;
  const cost=busyMs/count;
  this.cost=this.cost?this.cost+.22*(cost-this.cost):cost;
  // The solver and renderer run concurrently. A worker spending 40 ms
  // of a 67 ms tick in JS still has time to run alongside a 30 Hz view.
  // Smooth short bursts, but step down early if unfinished ticks pile up.
  const seconds=count*dt;
  this.load+=(Math.min(1,cost/(1000*dt))-this.load)*-Math.expm1(-seconds/1.5);
  // Only spend the last bit of headroom after two seconds with no
  // queue pressure. Different entry and recovery thresholds prevent
  // rapid switches between two, three and four refreshes per draw.
  const steady=this.clearSeconds>=2;
  const high=steady ? .91 : .76, medium=steady ? .74 : .68;
  if(this.load>high-(this.hz===15 ? .06 : 0))this.hz=15;
  else if(this.load>medium-(this.hz<=20 ? .08 : 0))this.hz=20;
  else if(this.load>(this.hz<=30 ? .40 : .50))this.hz=30;
  else this.hz=60;
  const sustainable=Math.min(1,1000*dt/this.cost);
  this.rate+=Math.max(-.10,Math.min(.06,sustainable-this.rate));
 }
 // Include time waiting behind other ticks, message delivery and main
 // thread stalls. Only relax the 30 Hz cap on sustained early replies.
 response(ms,dt){
  const delay=ms/(1000*dt);
  this.delay=(this.delay??1)*.9+delay*.1;
  this.spare=this.delay<(this.spare ? .94 : .78);
 }
 get presentationHz(){
  if(this.clearSeconds<0||this.rate<.88)return 15;
  if(this.hz===30&&this.clearSeconds>=2&&this.load<.65&&this.spare)return 60;
  return this.hz;
 }
 seconds(wall,queued){
  const elapsed=Math.min(.2,Math.max(0,wall));
  // Only count unsolved ticks. Waiting for a batched publication is
  // normal. Keep the reserve briefly after recovery to avoid oscillation.
  this.clearSeconds=queued>=3 ? -1.5 : Math.min(2,this.clearSeconds+elapsed);
  // A reply can release several slots at once. Ease back to full speed
  // over wall time so a burst of replies doesn't produce a burst of motion.
  const target=queued<=1?1:this.rate;
  this.admission+=(target-this.admission)*-Math.expm1(-elapsed/.20);
  return elapsed*this.admission;
 }
}

// Keep the deadline on the display timeline during jitter. No simulation
// step is skipped when a presentation slot is borrowed.
export class BeachPresentation {
 constructor(){this.reset();}
 reset(){this.next=0;}
 due(now,hz){
  if(hz===60){this.reset();return true;}
  if(now+.4<this.next)return false;
  const interval=1000/hz;
  this.next=this.next?this.next+(1+Math.max(0,Math.floor((now+.4-this.next)/interval)))*interval:now+interval;
  return true;
 }
}

// WebGL submissions can block the main thread behind previously submitted
// work. While the island is playing, let the independent solver timer use
// that time. Never wait synchronously or change the simulation timestep.
export class DrawQueue {
 constructor(gl){this.gl=gl;}
 ready(){
  if(!this.fence)return true;
  const gl=this.gl;
  if(!gl.isContextLost()&&gl.clientWaitSync(this.fence,0,0)===gl.TIMEOUT_EXPIRED)return false;
  this.clear();
  return true;
 }
 submitted(){
  this.clear();
  const gl=this.gl;
  this.fence=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  // The end of requestAnimationFrame flushes the browser's command stream.
 }
 clear(){
  if(this.fence)this.gl.deleteSync(this.fence);
  this.fence=null;
 }
}
