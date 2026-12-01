// Count every stereo sample, including brief foot contacts between scene frames.
class BeachMixMeter extends AudioWorkletProcessor {
 constructor(){
  super();
  this.port.onmessage=({data:seat})=>{
   this.seat=seat;
   this.begin=currentFrame+sampleRate;
   this.samples=0;this.mix=0;this.animal=0;this.next=this.begin;
  };
 }
 process(inputs){
  if(this.seat===undefined||currentFrame<this.begin)return true;
  const [mix,animal]=inputs;
  if(!mix.length)return true;
  for(let ch=0;ch<mix.length;ch++){
   for(const v of mix[ch])this.mix+=v*v;
   if(animal[ch])for(const v of animal[ch])this.animal+=v*v;
  }
  this.samples+=mix.length*mix[0].length;
  if(currentFrame>=this.next){
   this.port.postMessage({seat:this.seat,samples:this.samples,mix:this.mix/this.samples,animal:this.animal/this.samples});
   this.next=currentFrame+sampleRate/10;
  }
  return true;
 }
}
registerProcessor('beach-mix-meter',BeachMixMeter);
