// Pace admissions to the measured capacity of the solver. A short queue
// absorbs scheduling jitter while retaining room for a late worker reply.
export class WildlifePacing {
 constructor(){this.rate=1;this.cost=0;this.admission=1;this.busy=false;this.constrained=false;this.load=0;}
 record(count,busyMs,dt){
  if(!(count>0&&busyMs>0&&dt>0))return;
  const cost=busyMs/count;
  this.cost=this.cost?this.cost+.22*(cost-this.cost):cost;
  // Prefer a steady 20 Hz presentation to saturating the device with
  // extra draws while biology already consumes most of its tick budget.
  // Separate thresholds and a time-weighted average ignore a single costly
  // sector load, and let faster machines present at their usual rate.
  const seconds=count*dt;
  this.load+=(Math.min(1,cost/(1000*dt))-this.load)*-Math.expm1(-seconds/1.5);
  if(this.load>.57)this.busy=true;
  else if(this.load<.42)this.busy=false;
  // Use a four-refresh interval on 60 Hz displays when there is less
  // than a third of the tick left for other work. Keep every physics step.
  if(this.load>.66)this.constrained=true;
  else if(this.load<.54)this.constrained=false;
  const sustainable=Math.min(1,1000*dt/this.cost);
  this.rate+=Math.max(-.10,Math.min(.06,sustainable-this.rate));
 }
 seconds(wall,queued){
  const elapsed=Math.min(.2,Math.max(0,wall));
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
 due(now,pressure,constrained=false){
  if(!pressure){this.reset();return true;}
  if(now+.4<this.next)return false;
  const interval=constrained?1000/15:50;
  this.next=this.next?this.next+(1+Math.max(0,Math.floor((now+.4-this.next)/interval)))*interval:now+interval;
  return true;
 }
}
