import {Vector3} from 'three';
import {FireSignal} from './fire-signal.js';

const silent={flame:0,coal:0,solid:0,steam:0};
// Listen to the strongest nearby group, summing thermal power before
// compression. Subdividing a log must not create a chorus of identical pops.
export function fireMix(fire,ear){
 if(!fire?.sound.length)return;
 let main,best=0;
 for(const s of fire.sound){
  const score=(s.flameW+.18*s.glowW+s.steam*4e5)/(1+ear.distanceToSquared(s.position));
  if(score>best){best=score;main=s;}
 }
 if(!main||ear.distanceToSquared(main.position)>55**2)return;
 const point=new Vector3();
 let weight=0,flame=0,glow=0,steam=0,solid=0;
 for(const s of fire.sound){
  if(s.position.distanceToSquared(main.position)>2.25)continue;
  const w=s.flameW+.18*s.glowW+s.steam*4e5;
  if(s.material.phase==='solid'&&s.material.porosity>.1)solid+=w;
  flame+=s.flameW*(.7+.3*(s.flicker??1));glow+=s.glowW;steam+=s.steam;
  point.addScaledVector(s.position,w);weight+=w;
 }
 if(!weight)return;
 const level=(power,knee)=>Math.sqrt(power/(power+knee));
 return {point:point.multiplyScalar(1/weight),owners:main.record?[main.record.body.handle]:undefined,
  signal:{flame:level(flame,32000),coal:level(glow,6500),solid:solid/weight,steam:level(steam,.026)}};
}

// The same stateful generator runs in an AudioWorklet or scheduled blocks
// on browsers without worklets. Reuse one spatial path while the fire moves.
export class FireSound{
 constructor(ctx,bus,pan){
  this.ctx=ctx;this.pan=pan;this.filter=ctx.createBiquadFilter();
  this.filter.type='lowpass';this.filter.Q.value=.56;
  this.gain=ctx.createGain();this.gain.gain.value=0;
  this.filter.connect(this.gain).connect(pan).connect(bus);
  this.signal=new FireSignal(24000);this.next=0;
  this.load();
 }
 async load(){
  const c=this.ctx;
  if(!c.audioWorklet||typeof AudioWorkletNode==='undefined')return;
  this.loading=true;
  try{
   await c.audioWorklet.addModule(new URL('./fire-signal.js',import.meta.url));
   if(this.disposed)return;
   this.node=new AudioWorkletNode(c,'bardo-burning-fuel',{numberOfInputs:0,outputChannelCount:[1]});
   this.node.connect(this.filter);
   this.node.port.postMessage(this.signal.target);
  }catch{/* Scheduled blocks continue with the same synthesis model. */}
  finally{this.loading=false;}
 }
 update(mix,route,ear){
  const t=this.ctx.currentTime;
  if(!mix){
   if(this.quiet==null){this.quiet=t;this.gain.gain.setTargetAtTime(0,t,.115);}
   if(t-this.quiet>.8){this.stop();return false;}
  }else{
   this.quiet=null;
   const {point}=mix;
   const distance=point.distanceTo(ear);
   this.gain.gain.setTargetAtTime(route.transmission*1.48/Math.hypot(.78,distance),t,.09);
   this.filter.frequency.setTargetAtTime(Math.min(8500,route.cutoff),t,.09);
   for(const a of ['x','y','z']){
    const param=this.pan['position'+a.toUpperCase()];
    if(param)param.setTargetAtTime(point[a],t,.04);
    else{this.pan.setPosition(point.x,point.y,point.z);break;}
   }
  }
  this.signal.target=mix?.signal??silent;
  if(this.node)this.node.port.postMessage(this.signal.target);
  else if(!this.loading){
   this.next=Math.max(t+.005,this.next);
   while(this.next<t+.23){
    const b=this.ctx.createBuffer(1,2400,24000),source=this.ctx.createBufferSource();
    this.signal.fill(b.getChannelData(0));source.buffer=b;
    source.connect(this.filter);source.start(this.next);this.next+=b.duration;
   }
  }
  return true;
 }
 stop(){
  this.disposed=true;this.node?.port.postMessage(null);this.node?.disconnect();
  this.filter.disconnect();this.gain.disconnect();this.pan.disconnect();
 }
}
