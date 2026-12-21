// A directed section crossing delimits a candidate period. "state" must
// contain ALL feedback (poses in the assembly frame, velocities, contacts,
// drives, loads, constraint history). Only additive integer accounts may
// change between returns. Their limits must bound the entire region in
// which the step is independent of their absolute levels.
//
// This observer cannot infer isolation. The caller must supply a future
// horizon from the boundary conditions, contact sweep and input schedule.
// Without that certificate, even a perfect recurrence is observation only.
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const snapshot=({state,accounts})=>({state:Array.from(state),accounts:Array.from(accounts)});

export class CycleObserver {
 constructor(bounds=[],maxTicks=4096){
  this.bounds=bounds.map(([lo,hi])=>[lo,hi]);
  this.maxTicks=maxTicks;
  this.checked=0;
  this.skipped=0;
  this.rejected=0;
  this.invalidate();
 }
 invalidate(){
  this.first=null;
  this.trace=[];
  this.template=null;
  this.verified=0;
 }
 get ready(){return this.verified>=2&&this.trace.length===0;}
 sample(frame){
  const {state,accounts,event,revision}=frame;
  this.checked++;
  if(this.revision!==revision||this.trace.length>=this.maxTicks){
   this.invalidate();
   this.revision=revision;
  }
  if(accounts.length!==this.bounds.length||
     !accounts.every((x,i)=>Number.isSafeInteger(x)&&this.bounds[i][0]<x&&x<this.bounds[i][1])||
     !state.every(Number.isFinite)){
   if(this.first)this.invalidate();
   return;
  }
  if(!this.first){
   if(event)this.first=snapshot(frame);
   return;
  }
  const row=Array.from(state);
  for(let i=0;i<accounts.length;i++){
   const d=accounts[i]-this.first.accounts[i];
   if(!Number.isSafeInteger(d)){this.invalidate();return;}
   row.push(d);
  }
  this.trace.push(row);
  if(!event)return;
  // No tolerance on a feedback channel. Small drift can be the only
  // sign of a slipping wrap, a leaking chamber or a decaying orbit.
  if(!same(this.first.state,state)){
   this.rejected++;
   this.template=null;
   this.verified=0;
  }else if(this.template?.length===this.trace.length&&this.trace.every((v,i)=>same(v,this.template[i]))){
   this.verified++;
  }else{
   this.template=this.trace;
   this.verified=0;
  }
  this.first=snapshot(frame);
  this.trace=[];
 }
 // Mutate only the extensive accounts. A full period returns all other
 // state bit-for-bit. The caller advances its clock by the returned ticks.
 advance(frame,horizon=0){
  if(!this.ready)return 0;
  const {event,revision,state,accounts}=frame;
  if(!event||revision!==this.revision||!same(this.first.state,state)||!same(this.first.accounts,accounts)){
   this.invalidate();
   return 0;
  }
  if(!Number.isSafeInteger(horizon)||horizon<=0)return 0;
  const period=this.template.length;
  let count=Math.floor(horizon/period);
  if(!count)return 0;
  const offset=state.length,deltas=this.template.at(-1);
  for(let i=0;i<accounts.length;i++){
   const [lower,upper]=this.bounds[i];
   const x=accounts[i],d=deltas[offset+i];
   // Check every intra-cycle excursion, including offset zero. The first
   // cycle to touch any limit is left for the ordinary contact/flux solve.
   let min=0,max=0;
   for(const row of this.template){
    // The number of active contacts can vary within a period.
    const amount=row[row.length-accounts.length+i];
    min=Math.min(min,amount);
    max=Math.max(max,amount);
   }
   const down=x+min-Math.max(-Number.MAX_SAFE_INTEGER,lower+1);
   const up=Math.min(Number.MAX_SAFE_INTEGER,upper-1)-x-max;
   if(!(down>=0&&up>=0))return 0;
   if(d)count=Math.min(count,1+Math.floor((d>0?up:down)/Math.abs(d)));
  }
  if(!count)return 0;
  const next=Array.from(accounts,(x,i)=>x+count*deltas[offset+i]);
  if(!next.every((x,i)=>{
   const [lo,hi]=this.bounds[i];
   const step=deltas[offset+i];
   if(!Number.isSafeInteger(x)||!Number.isSafeInteger(count*step))return false;
   const last=x-step;
   return this.template.every(row=>{
    const v=last+row[row.length-accounts.length+i];
    return Number.isSafeInteger(v)&&lo<v&&v<hi;
   });
  }))return 0;
  for(let i=0;i<next.length;i++)accounts[i]=next[i];
  this.first=snapshot(frame);
  this.skipped+=count*period;
  return count*period;
 }
}
