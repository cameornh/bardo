// Presentation and the independent island timer share one pause boundary.
// Keep sampling camera input while paused. Neither timer owes a catch-up step.
export class StudioClock {
 constructor(now){
  this.paused=false;
  this.frameAt=this.islandAt=now;
  this.visualSeconds=now*.001;
 }
 toggle(now){
  this.frameAt=this.islandAt=now;
  return this.paused=!this.paused;
 }
 frame(now){
  const elapsed=Math.max(0,now-this.frameAt)*.001;
  this.frameAt=Math.max(now,this.frameAt);
  if(!this.paused)this.visualSeconds+=elapsed;
  return Math.min(.1,elapsed);
 }
 island(now){
  const elapsed=Math.max(0,now-this.islandAt)*.001;
  this.islandAt=now;
  return this.paused?0:elapsed;
 }
}
