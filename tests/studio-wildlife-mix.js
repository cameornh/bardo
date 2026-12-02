import {PerspectiveCamera} from 'three';
import {StudioSound,createStudioOutput} from '../src/asset-studio/studio-sound.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {earImmersion} from '../src/asset-studio/sound-media.js';

const output=document.querySelector('#result'),round=n=>Math.round(n*10)/10;
const db=power=>power>0?round(10*Math.log10(power)):null;
const show=data=>output.textContent=JSON.stringify(data,null,2);

// Render the real ear-wind path at fixed incident angles. Estimate the median
// spectral frequency from Hann-windowed periodograms after the gain has settled.
class OfflineSound extends StudioSound{get active(){return true;}}
async function windAtSpeed(speed){
 const rate=24000,ctx=new OfflineAudioContext(2,3*rate,rate),camera=new PerspectiveCamera();
 camera.position.y=1.6;
 const studio=new OfflineSound({mode:'world',camera,groundSurface:{},groups:new Map(),library:{materials:[],assets:[]}});
 studio.connect(ctx);studio.master.gain.value=studio.volume**1.4;
 studio.update(0,{speed,heading:90,turbulence:0},null,true);
 const buffer=await ctx.startRendering(),N=512,psd=new Float64Array(N/2);
 let power=0,count=0;
 for(let ch=0;ch<2;ch++){
  const data=buffer.getChannelData(ch);
  for(let i=rate;i<data.length;i++){power+=data[i]**2;count++;}
  for(let k=1;k<N/2;k++){
   const c=2*Math.cos(2*Math.PI*k/N);
   for(let start=rate;start<=data.length-N;start+=N){
    let p=0,q=0;
    for(let i=0;i<N;i++){
     const s=data[start+i]*(.5-.5*Math.cos(2*Math.PI*i/N))+c*p-q;q=p;p=s;
    }
    psd[k]+=p*p+q*q-c*p*q;
   }
  }
 }
 const half=psd.reduce((a,b)=>a+b,0)*.5;
 let sum=0,k=0;while(k+1<psd.length&&sum<half)sum+=psd[++k];
 return {speed,rmsDbFS:db(power/count),medianHz:half?Math.round(k*rate/N):null};
}
async function windCheck(){
 const rows=[];
 for(const speed of [0,4.47,8.94,26.82])rows.push(await windAtSpeed(speed));
 const riseDb=round(rows[3].rmsDbFS-rows[1].rmsDbFS);
 return {pass:rows[0].rmsDbFS===null&&riseDb>30&&riseDb<40&&rows[3].medianHz>rows[1].medianHz&&rows[3].medianHz<650,rows,riseDb};
}
document.querySelector('#wind').onclick=async()=>{try{show(await windCheck());}catch(e){show(String(e.stack??e));}};

// The live scene runs its usual graphics, agents, weather and audio. A second
// listening bus taps only the chosen animal after spatialisation, reproducing
// the receiver filters and master gain. It never plays into the speakers.
async function visitBeach(){
 const ctx=new AudioContext();
 await ctx.resume();
 await ctx.audioWorklet.addModule(new URL('./studio-mix-meter.js',import.meta.url));
 const {startStudioApp}=await import('../src/asset-studio/main.js');
 const {studioTests,workbenchStore}=await import('../src/asset-studio/workbenches.js');
 const test=studioTests.find(t=>t.id==='wetland');
 const seats=[['bonnethead-shark',.5],['pompano',.5],['ghost-crab',1.6],['ghost-crab',.15]];
 let studio,target,seat=-1,since=0,counts,travel,previous,frames,underwater;
 const results=[],measurements=[];
 const meter=new AudioWorkletNode(ctx,'beach-mix-meter',{numberOfInputs:2,outputChannelCount:[1]});
 meter.connect(ctx.destination); // Silent output keeps the measurement graph active.
 meter.port.onmessage=({data})=>{measurements[data.seat]=data;};
 const tap=ctx.createGain(),reference=createStudioOutput(ctx,ctx.createGain());
 reference.master.connect(meter,0,1);
 tap.connect(reference.medium);reference.master.gain.value=.60**1.4;
 let finished=false,status;
 const originalStart=StudioSound.prototype.start,originalUpdate=StudioSound.prototype.update;
 const originalPlay=StudioSound.prototype.play;
 function restore(){
  StudioSound.prototype.start=originalStart;StudioSound.prototype.update=originalUpdate;StudioSound.prototype.play=originalPlay;
 }
 function finish(error){
  if(finished)return;finished=true;restore();clearTimeout(watchdog);
  const toggle=document.querySelector('#studio-sound');
  if(toggle)toggle.checked=false;
  if(studio)studio.stop();else void ctx.close();
  const valid=results.length===seats.length&&results.every(r=>r.travelM>0&&r.frames>=3&&r.stereoSeconds>4&&r.mixDbFS!==null&&
   (r.movementDbFS===null||r.movementDbFS<r.mixDbFS-15)&&r.correctMediumFraction>.85);
  show({pass:!error&&valid&&results[0].acceptedVoices>0&&results[3].movementDbFS!==null&&
   (results[2].movementDbFS===null||results[2].movementDbFS<results[3].movementDbFS),results,...(error?{error}:{})});
  if(!output.isConnected)document.body.append(output);
 }
 const watchdog=setTimeout(()=>finish('Could not obtain all listening positions within 120 s.'),120000);
 StudioSound.prototype.start=async function(){
  if(!this.ctx){studio=this;this.connect(ctx);this.setVolume(this.volume);this.master.connect(meter,0,0);tap.connect(this.medium);}
 };
 StudioSound.prototype.play=function(kind,point,material,level,size,variation,other,event){
  const track=target&&event?.animalId===target.id;
  if(!track)return originalPlay.apply(this,arguments);
  const original=this.medium;this.medium=tap;
  try{const path=originalPlay.apply(this,arguments);if(path)counts++;return path;}finally{this.medium=original;}
 };
 StudioSound.prototype.update=function(now,wind,physics,running){
  if(finished)return;
  const sim=this.view.garden?.fauna?.sim,land=this.view.garden?.land,sea=this.view.sea;
  if(!sim?.agents.length||!sea)return originalUpdate.apply(this,arguments);
  if(!target||ctx.currentTime-since>6){
   const sample=measurements[seat];
   if(target)results.push({species:seats[seat][0],requestedDistanceM:seats[seat][1],frames,travelM:round(travel),
    population:sim.agents.length,acceptedVoices:counts,stereoSeconds:round((sample?.samples??0)/(2*ctx.sampleRate)),
    mixDbFS:db(sample?.mix),movementDbFS:db(sample?.animal),
    correctMediumFraction:round(underwater/frames)});
   if(++seat===seats.length){finish();return;}
   const [species]=seats[seat];
   const candidates=sim.agents.filter(a=>a.speciesId===species&&a.alive!==false&&a.emerged!==false&&a.visibility>=.1);
   target=candidates.sort((a,b)=>(b.speed??0)-(a.speed??0))[0];
   if(!target){finish('No active '+species);return;}
   previous={x:target.x,z:target.z};counts=0;frames=0;travel=0;underwater=0;since=ctx.currentTime;
   meter.port.postMessage(seat);
  }
  const ear=this.view.camera.position,[species,offset]=seats[seat],wet=species!=='ghost-crab';
  if(wet)ear.set(target.x,Math.min(sea.height(target.x,target.z+offset)-.08,
   Math.max(land.height(target.x,target.z+offset)+.08,target.y)),target.z+offset);
  else ear.set(target.x,target.y+offset,target.z);
  this.view.controls.target.set(target.x,target.y,target.z-.02);
  this.view.camera.lookAt(this.view.controls.target);
  const immersed=earImmersion(this.acoustics.layers,ear);
  reference.setImmersion(immersed);
  originalUpdate.apply(this,arguments);
  if(ctx.currentTime-since>1){
   frames++;underwater+=wet?immersed>.95:immersed<.05;
   travel+=Math.hypot(target.x-previous.x,target.z-previous.z);
  }
  previous.x=target.x;previous.z=target.z;
  if(status)status.textContent='Listening by '+species+' at '+offset+' m';
 };
 try{
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true,store:workbenchStore(test,null,2187)});
  status=document.querySelector('#studio-notice');document.body.append(output);
  output.style.cssText='position:fixed;top:0;left:0;max-height:80vh;overflow:auto;background:#192126;color:white;z-index:100;margin:0;pointer-events:none';
  if(!studio){document.querySelector('#studio-sound').checked=true;document.body.click();}
 }catch(e){finish(String(e.stack??e));}
}
document.querySelector('#run').onclick=()=>visitBeach().catch(e=>show(String(e.stack??e)));

document.querySelector('#gull').onclick=async function(){
 this.disabled=true;
 const ctx=new AudioContext();
 try{
  await ctx.resume();
  const rate=24000,samples=synthesize('laughing-gull',{},.4,232,rate);
  const buffer=ctx.createBuffer(1,samples.length,rate);buffer.copyToChannel(samples,0);
  const source=ctx.createBufferSource(),volume=ctx.createGain();
  source.buffer=buffer;volume.gain.value=.22;source.connect(volume).connect(ctx.destination);
  await new Promise(done=>{source.onended=done;source.start();});
 }catch(e){show(String(e));}finally{await ctx.close();this.disabled=false;}
};
