// This module also loads directly in the audio rendering thread. No DOM,
// assets or simulation RNG. Times are in seconds, frequencies in Hz.
const silent={flame:0,coal:0,solid:0,steam:0};
const pole=(hz,rate)=>-Math.expm1(-2*Math.PI*hz/rate);
export class FireSignal{
 constructor(rate,seed=451867){
  this.rate=rate;this.seed=seed;
  this.target=silent;
  this.low=this.bass=this.mid=this.high=this.swell=this.body=this.coal=this.steam=0;
  this.sparks=[];this.remaining=this.wait();this.onsets=0;
  this.a=pole(48,rate);this.b=pole(260,rate);this.c=pole(960,rate);this.d=pole(4050,rate);
  this.ramp=pole(2.7,rate);this.flutter=pole(3.8,rate);
 }
 random(){
  let x=this.seed;x^=x<<13;x^=x>>>17;x^=x<<5;this.seed=x;
  return (x>>>0)/4294967296;
 }
 wait(){return -Math.log(Math.max(.000001,this.random()));}
 fill(out){
  const t=this.target,sr=this.rate;
  // Continuous low rumble and fine air noise, with slowly changing
  // turbulence. Never restart the carrier at a thermal update.
  for(let i=0;i<out.length;i++){
   const x=2*this.random()-1;
   this.body+=(t.flame-this.body)*this.ramp;
   this.coal+=(t.coal-this.coal)*this.ramp;
   this.steam+=(t.steam-this.steam)*this.ramp*(t.steam>this.steam?2:.31);
   this.low+=this.a*(x-this.low);this.bass+=this.b*(x-this.bass);
   this.mid+=this.c*(x-this.mid);this.high+=this.d*(x-this.high);
   this.swell+=this.flutter*(x-this.swell);
   const flutter=1+Math.min(.56,Math.max(-.55,13*this.swell));
   let sample=this.body*flutter*(.204*(this.bass-this.low)+.027*(this.mid-this.bass))+
    (.006*this.coal+.003*this.body+.076*this.steam)*(this.high-this.mid);
   // Waiting times are exponential in accumulated activity, independent
   // of frame cadence. Short split fibres occasionally produce a doublet.
   this.remaining-=t.solid*(this.body*3.7+this.coal*1.4)*flutter/sr;
   if(this.remaining<=0){
    const strength=this.random()**2,level=(.031+.22*strength)*Math.min(1,this.body+.68*this.coal);
    this.remaining+=this.wait();this.onsets++;
    this.spark(level,0);
    if(this.random()<.24)this.spark(.48*level,.008+.057*this.random());
   }
   for(let j=this.sparks.length-1;j>=0;j--){
    const s=this.sparks[j];
    if(s.age++<0)continue;
    s.v+=s.band*(x-s.v);
    sample+=s.amp*(s.v-this.bass)*Math.min(1,s.age/(.00065*sr));
    s.amp*=s.decay;
    if(s.amp<.00004)this.sparks.splice(j,1);
   }
   out[i]=sample;
  }
 }
 spark(amp,delay){
  if(this.sparks.length<8)this.sparks.push({age:-Math.round(delay*this.rate),amp,v:0,
   band:pole(1250+this.random()*3400,this.rate),decay:Math.exp(-1/(this.rate*(.002+.014*this.random())))});
 }
}

if(typeof AudioWorkletProcessor!=='undefined'){
 class FireProcessor extends AudioWorkletProcessor{
  constructor(){
   super();this.signal=new FireSignal(sampleRate);this.live=true;
   this.port.onmessage=({data})=>{if(data)this.signal.target=data;else this.live=false;};
  }
  process(inputs,outputs){if(!this.live)return false;this.signal.fill(outputs[0][0]);return true;}
 }
 registerProcessor('bardo-burning-fuel',FireProcessor);
}
