// Pace admissions to the measured capacity of the solver. A short queue
// absorbs scheduling jitter while retaining room for a late worker reply.
export class WildlifePacing {
 constructor(){this.rate=1;this.cost=0;this.admission=1;}
 record(count,busyMs,dt){
  if(!(count>0&&busyMs>0&&dt>0))return;
  const cost=busyMs/count;
  this.cost=this.cost?this.cost+.22*(cost-this.cost):cost;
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

// Borrow a display slot only when the worker is saturated and frames are
// already expensive. Keep the deadline on the display timeline during jitter.
export class BeachPresentation {
 constructor(){this.reset();}
 reset(){this.next=0;this.slow=false;this.last=0;}
 due(now,pressure){
  if(!pressure){this.reset();return true;}
  if(this.last && now-this.last>31)this.slow=true;
  this.last=now;
  if(!this.slow)return true;
  if(now+.4<this.next)return false;
  this.next=this.next?this.next+(1+Math.max(0,Math.floor((now+.4-this.next)/50)))*50:now+50;
  return true;
 }
}
