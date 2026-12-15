// Measure each synthesized phrase once, before distance, echoes and listener
// gain. Short RMS windows follow notes without following individual harmonics.
const envelopes=new WeakMap();
const hz=100;
function envelope(buffer){
 let curve=envelopes.get(buffer);
 if(curve)return curve;
 const samples=buffer.getChannelData(0),step=buffer.sampleRate/hz;
 const n=Math.ceil(samples.length/step);
 const rms=new Float32Array(n);
 let peak=1e-6;
 for(let j=0;j<n;j++){
  const first=Math.round(j*step),end=Math.min(samples.length,Math.round((j+1)*step));
  let power=0;
  for(let k=first;k<end;k++)power+=samples[k]**2;
  rms[j]=Math.sqrt(power/step);
  peak=Math.max(peak,rms[j]);
 }
 // Anticipate the loudest part of a syllable slightly. Keep an unvoiced
 // interval between closely spaced whistles and relax the jaw on release.
 curve=new Float32Array(n+2);
 for(let i=0;i<n;i++){
  const level=(.20*(rms[i-1]||0)+.50*rms[i]+.30*(rms[i+1]||0))/peak;
  curve[i+1]=Math.min(1,Math.sqrt(Math.max(0,level-.025))*1.18);
 }
 envelopes.set(buffer,curve);
 return curve;
}

const key=bird=>bird.isPlaced?bird.id:bird;

// Owned by the live view. No audio objects or display poses go to the worker.
export class BirdCalls{
 active=new Map();
 revision=0;
 start(bird,buffer,clock,start,rate=1){
  const id=key(bird),entry={curve:envelope(buffer),clock,start,rate,gape:0};
  this.active.set(id,entry);
  this.revision++;
  return ()=>{
   if(this.active.get(id)===entry){this.active.delete(id);this.revision++;}
  };
 }
 sample(){
  for(const [id,entry] of this.active){
   const {clock,start,rate,curve}=entry;
   const u=(clock.currentTime-start)*rate*hz+.5;
   if(u>=curve.length-1){
    this.active.delete(id);this.revision++;continue;
   }
   const i=Math.floor(u);
   const gape=u<0?0:curve[i]+(curve[i+1]-curve[i])*(u-i);
   if(gape!==entry.gape){entry.gape=gape;this.revision++;}
  }
 }
 gape(bird){return this.active.get(key(bird))?.gape??0;}
 placedGape(id){return this.active.get(id)?.gape??0;}
}
