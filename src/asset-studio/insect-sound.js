// Signal generation stays independent of the simulation and can run
// in a sound worker without loading coastal ecology.
const sat=x=>Math.max(0,Math.min(1,x));
export const cricket='sand-field-cricket',cone='marsh-conehead';
export const insectSounds=new Set([cricket,cone]);

// SINA 481ss2 (24.8 C): ~22 ms half-widths, widening pulse intervals.
// 186ss (26 C): noisy high band with a strong ~279 Hz envelope and harmonic.
export function insectSignal(kind,random,rate,variant){
 const marsh=kind===cone,heat=Math.floor(variant/3),tau=2*Math.PI;
 const period=.51*Math.pow(.87,heat-2)+.009*random();
 const length=marsh?3.7+.6*random():period*(3+variant%3);
 const samples=new Float32Array(Math.ceil(rate*length));
 if(marsh){
  const hz=Math.min(rate*.41,9570+135*random()+35*(heat-2));
  const decay=Math.exp(-tau*720/rate),pole=2*decay*Math.cos(tau*hz/rate);
  const pulses=279+24*(heat-2)+3*random();
  let x=0,y=0,stroke=0;
  for(let i=0;i<samples.length;i++){
   const t=i/rate;
   const z=pole*x-decay*decay*y+(1-decay)*random();
   y=x;x=z;
   stroke+=(pulses+3*Math.sin(13*t)+6*random())/rate;
   const envelope=.18+.82*(.5+.5*Math.cos(tau*stroke))**2;
   samples[i]=.34*z*sat(t/1.05)*sat((length-t)/.045)*envelope;
  }
 }else{
  const hz=3618+32*random()+18*(heat-2);
  for(let start=0;start<length-.5*period;start+=period*(1+.038*random())){
   const offsets=[0,.060,.126,.203],width=.045*period/.51;
   for(let j=0;j<offsets.length;j++){
    const first=Math.round((start+offsets[j]*period/.51)*rate);
    const amp=.21*([.75,.92,1,.91][j]+.06*random());
    let phase=0;
    for(let k=0;k<width*rate&&first+k<samples.length;k++){
     const u=k/(width*rate);
     phase+=tau*(hz+70*(.5-u)+16*random())/rate;
     samples[first+k]=amp*Math.sin(Math.PI*u)**2*Math.sin(phase);
    }
   }
  }
 }
 return samples;
}
