import {StudioSound,createStudioOutput} from '../src/asset-studio/studio-sound.js';
import {earImmersion} from '../src/asset-studio/sound-media.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';

const output=document.querySelector('#result');
const round=x=>Math.round(10*x)/10;
const db=power=>power>0?round(10*Math.log10(power)):null;
const seats=[
 {name:'Wet sand',d:3,height:1.5},{name:'Back of beach',d:30,height:1.5},
 {name:'Above a breaking wave',d:-14,height:.35},{name:'Just underwater',d:-14,height:-.25}
];

async function compare(){
 const ctx=new AudioContext();
 await ctx.resume();
 await ctx.audioWorklet.addModule(new URL('./studio-mix-meter.js',import.meta.url));
 const {startStudioApp}=await import('../src/asset-studio/main.js');
 const {studioTests,workbenchStore}=await import('../src/asset-studio/workbenches.js');
 const {start,update}=StudioSound.prototype;
 const meter=()=>new AudioWorkletNode(ctx,'beach-mix-meter',{numberOfInputs:2,outputChannelCount:[1]});
 const airMeter=meter(),wetMeter=meter(),air=createStudioOutput(ctx,ctx.createGain()),wet=createStudioOutput(ctx,ctx.createGain());
 const rows=[],airReads={latest:[],windows:[]},wetReads={latest:[],windows:[]};
 // Window powers come from the audio thread even when a graphics frame runs long.
 const sums=ctx.createGain(),channels=ctx.createChannelSplitter(2);
 air.master.connect(sums);wet.master.connect(sums);sums.connect(channels);
 const spectra=[0,1].map(ch=>{
  const a=ctx.createAnalyser();a.fftSize=2048;a.smoothingTimeConstant=0;channels.connect(a,ch);
  return a;
 });
 const bins=new Float32Array(spectra[0].frequencyBinCount),energy=new Float64Array(bins.length);
 function medianHz(){
  const half=energy.reduce((a,b)=>a+b,0)*.5;if(!half)return null;
  let total=0,k=0;while(k<energy.length-1&&total<half)total+=energy[k++];
  return Math.round((k-1)*ctx.sampleRate/spectra[0].fftSize);
 }
 for(const [m,reads] of [[airMeter,airReads],[wetMeter,wetReads]]){
  m.connect(ctx.destination);m.port.onmessage=({data})=>{
   const previous=reads.latest[data.seat];
   if(previous&&previous.samples<data.samples){
    const power=(data.animal*data.samples-previous.animal*previous.samples)/(data.samples-previous.samples);
    (reads.windows[data.seat]??=[]).push(Math.max(0,power));
   }
   reads.latest[data.seat]=data;
  };
 }
 let scene,seat=-1,since=0,frames,immersed,startTime,finished=false;
 function finish(error){
  if(finished)return;finished=true;clearTimeout(timer);
  StudioSound.prototype.start=start;StudioSound.prototype.update=update;
  const toggle=document.querySelector('#studio-sound');if(toggle)toggle.checked=false;
  if(scene)scene.stop();else void ctx.close();
  const valid=rows.length===4&&rows.every(r=>r.population>0&&r.frames>4&&r.simulatedSeconds>1&&r.stereoSeconds>8&&r.mixDbFS!==null)
   &&rows[0].airSurfDbFS!==null&&rows[1].airSurfDbFS!==null&&rows[0].airSurfDbFS>rows[1].airSurfDbFS+4
   &&rows.slice(0,3).every(r=>r.immersion<.1&&r.bubbleDbFS===null)
   &&rows[3].immersion>.9&&rows[3].bubbleDbFS!==null&&(rows[3].airSurfDbFS??-180)<rows[2].airSurfDbFS-18
   &&rows[3].bubbleDbFS>(rows[3].airSurfDbFS??-180)+8
   &&rows[0].surfMedianHz>rows[1].surfMedianHz&&rows[0].surfRangeDb>rows[1].surfRangeDb
   &&rows[3].surfMedianHz>0&&rows[3].surfMedianHz<rows[2].surfMedianHz;
  output.textContent=JSON.stringify({pass:!error&&valid,seed:2187,rows,...(error?{error}:{})},null,2);
  if(!output.isConnected)document.body.append(output);
 }
 const timer=setTimeout(()=>finish('Timed out before all four positions completed.'),150000);
 StudioSound.prototype.start=async function(){
  if(this.ctx)return;
  scene=this;this.connect(ctx);this.setVolume(this.volume);
  for(const [m,stem,receiver,wetSource] of [[airMeter,this.surfAir,air,false],[wetMeter,this.surfWater,wet,true]]){
   this.master.connect(m,0,0);stem.connect(wetSource?receiver.medium:receiver.airBus);
   receiver.master.gain.value=this.volume**1.4;receiver.master.connect(m,0,1);
  }
 };
 StudioSound.prototype.update=function(now,wind,physics,running){
  if(finished)return;
  const land=this.view.garden?.land,sim=this.view.garden?.fauna?.sim,sea=this.view.sea;
  if(!land||!sea||!sim?.agents.length)return update.apply(this,arguments);
  if(seat<0||ctx.currentTime-since>=16){
   if(seat>=0){
    const a=airReads.latest[seat],w=wetReads.latest[seat];
    const windows=seats[seat].height<0?wetReads.windows[seat]:airReads.windows[seat];
    const levels=(windows??[]).filter(x=>x>0).map(db).sort((a,b)=>a-b);
    const spread=levels.length?round(levels[Math.floor(levels.length*.9)]-levels[Math.floor(levels.length*.1)]):null;
    rows.push({seat:seats[seat].name,frames,population:sim.agents.length,simulatedSeconds:round(sea.time-startTime),
     stereoSeconds:round((a?.samples??0)/(ctx.sampleRate*2)),immersion:round(immersed/Math.max(1,frames)),
     surfMedianHz:medianHz(),surfRangeDb:spread,mixDbFS:db(a?.mix),airSurfDbFS:db(a?.animal),bubbleDbFS:db(w?.animal)});
   }
   if(++seat===seats.length){finish();return;}
   energy.fill(0);since=ctx.currentTime;startTime=sea.time;frames=0;immersed=0;
   airMeter.port.postMessage(seat);wetMeter.port.postMessage(seat);
   output.textContent=seats[seat].name+'  ('+(seat+1)+' / 4)';
  }
  const s=seats[seat],[x,z]=worldAtShore(land,s.d,6),ear=this.view.camera.position;
  const y=s.d<0?sea.height(x,z):Math.max(land.height(x,z),sea.height(x,z));
  ear.set(x,y+s.height,z);
  this.view.controls.target.set(x-3,y,z-8);this.view.camera.lookAt(this.view.controls.target);
  update.apply(this,arguments);
  const immersion=earImmersion(this.acoustics.layers,ear);
  air.setImmersion(immersion);wet.setImmersion(immersion);
  if(ctx.currentTime-since>1){
   frames++;immersed+=immersion;
   for(const a of spectra){
    a.getFloatFrequencyData(bins);
    for(let k=0;k<bins.length;k++)energy[k]+=10**(.1*bins[k]);
   }
  }
 };
 try{
  const test=studioTests.find(t=>t.id==='wetland');
  await startStudioApp(undefined,{testId:test.id,cpuOnly:true,store:workbenchStore(test,null,2187)});
  document.body.append(output);
  output.style.cssText='position:fixed;top:0;left:0;max-width:90vw;max-height:85vh;overflow:auto;background:#192126;color:white;z-index:100;margin:0';
  if(!scene){document.querySelector('#studio-sound').checked=true;document.body.click();}
 }catch(e){finish(String(e.stack??e));}
}
document.querySelector('#run').onclick=()=>compare().catch(e=>{output.textContent=String(e.stack??e);});
