// Cross-shore displacement of loose bed material, in metres of bed elevation.
// A profile follows cohorts across successive swash bores. Interpolation gives
// every grain its own response without storing the infinite beach in memory.
const LEVELS=65, BED_MIN=-2, BED_STEP=.08;
const EXPOSURE=[.22,.48,.74,1];
const WEIGHT=[.002,.011,.035,.095,.24,.50]; // thickness × excess relative density, m
const SIZE=LEVELS*EXPOSURE.length*WEIGHT.length;
const unit=x=>Math.max(0,Math.min(1,x));
export const DEPOSIT_REACH=5;

export class ShoreDeposits{
 constructor(band){
  this.band=band;
  this.period=2*Math.PI/band.swell[0].omega;
  this.previous=new Float32Array(SIZE);
  this.current=new Float32Array(SIZE);
  this.tick=null;
  this.mix=1;
 }
 advance(time,datum){
  const tick=Math.floor(time/this.period);
  if(this.tick===null||tick<this.tick){
   // Begin inside the ongoing wave group. Previous washes sort the bed
   // before anyone visits it, using the very same transport as live waves.
   this.current.fill(0);this.previous.fill(0);
   this.tick=Math.min(0,tick)-96;
   this.still=false;
  }
  const amplitude=this.band.swellAmplitude;
  if(!(amplitude>0)){
   if(!this.still){
    for(let i=0;i<SIZE;i++)this.current[i]=this.previous[i]+this.mix*(this.current[i]-this.previous[i]);
    this.previous.set(this.current);
   }
   this.still=true;
   this.tick=tick;
   return;
  }
  this.still=false;
  this.mix=unit(time/this.period-tick);
  if(tick===this.tick)return;
  // A seek across many hours needs only the recent forcing on the saved bed.
  this.tick=Math.max(this.tick,tick-256);
  while(this.tick<tick){
   this.tick++;
   this.step(this.tick*this.period,amplitude,datum);
  }
 }
 step(time,amplitude,datum){
  // The slowly beating envelope of the same three incoming Gulf swell trains.
  let real=0,imag=0;
  for(const wave of this.band.swell){
   const phase=wave.phase-wave.omega*time;
   real+=wave.weight*Math.cos(phase);imag+=wave.weight*Math.sin(phase);
  }
  const runup=amplitude*(.16+1.24*Math.hypot(real,imag));
  [this.previous,this.current]=[this.current,this.previous];
  let i=0;
  for(const exposure of EXPOSURE){
   const head=runup*exposure;
   for(const weight of WEIGHT){
    const available=Math.max(0,head-.007-weight);
    const lift=.095*available/(1+12*weight);
    for(let j=0;j<LEVELS;j++,i++){
     const rest=this.previous[i],bed=BED_MIN+j*BED_STEP+rest;
     const depth=datum-bed;
     // Dry berms retain their deposits. Orbital motion on a deeply covered
     // bed contributes little net transport. The uprush reaches higher than
     // the draining film; a lower tide can rework only what it still wets.
     const wet=unit((depth+available)/(.035+.36*head));
     const shallow=unit(1-Math.max(0,depth)/(.12+2.4*head));
     const balance=depth+.42*available;
     const move=lift*wet*shallow*unit(Math.abs(balance)/(.045+.35*head));
     this.current[i]=rest+Math.sign(balance)*Math.min(Math.abs(balance),move);
    }
   }
  }
 }
 displacement(bed,weight,exposure,slope){
  if(this.tick===null)return 0;
  const y=(bed-BED_MIN)/BED_STEP;
  if(y<=0||y>=LEVELS-1)return 0;
  const iy=Math.floor(y),fy=y-iy;
  const e=unit((exposure-.22)/.78)*3,ie=Math.min(2,Math.floor(e)),fe=e-ie;
  let iw=0;
  while(iw<WEIGHT.length-2&&weight>WEIGHT[iw+1])iw++;
  const fw=unit((weight-WEIGHT[iw])/(WEIGHT[iw+1]-WEIGHT[iw]));
  let rise=0;
  for(let de=0;de<=1;de++)for(let dw=0;dw<=1;dw++){
   const i=((ie+de)*WEIGHT.length+iw+dw)*LEVELS+iy;
   const prev=this.previous[i]+fy*(this.previous[i+1]-this.previous[i]);
   const next=this.current[i]+fy*(this.current[i+1]-this.current[i]);
   rise+=(de?fe:1-fe)*(dw?fw:1-fw)*(prev+this.mix*(next-prev));
  }
  // Low-relief bars offer pockets where a rolling grain can lodge before
  // crossing the whole flat. Keep the streamed support footprint bounded.
  return DEPOSIT_REACH*Math.tanh(rise/(DEPOSIT_REACH*Math.max(.065,slope)));
 }
}
