import {PerspectiveCamera,Vector3} from 'three';
import {StudioSound,createStudioOutput} from '../src/asset-studio/studio-sound.js';
import {waterImpactCases} from './studio-water-impact-fixture.js';

class OfflineStudio extends StudioSound{get active(){return true;}}
async function render(events,below){
 const rate=24000,ctx=new OfflineAudioContext(2,rate*2,rate),camera=new PerspectiveCamera();
 const first=events[0],water=first.other;
 camera.position.copy(first.point).add(new Vector3(0,below?-.8:.8,Math.sqrt(4-.8**2)));
 const view={camera,mode:'world',sea:{height:()=>first.point.y},groundSurface:water,waterMaterial:water,
  groups:new Map(),library:{materials:[water],assets:[]}};
 const sound=new OfflineStudio(view);
 sound.ctx=ctx;sound.output=createStudioOutput(ctx);sound.medium=sound.output.medium;
 sound.output.master.gain.value=.6**1.4;sound.output.setImmersion(below?1:0);
 sound.updateListener();sound.acoustics.sync(view,null);
 const frames=new Map();
 for(const event of events){
  const frame=Math.round(60*(event.t-first.t));
  if(!frames.has(frame))frames.set(frame,[]);
  frames.get(frame).push(event);
 }
 function submit(group){
  for(const event of group)sound.report(event);
  for(const e of sound.pending.splice(0))sound.play(e.kind,e.point,e.material,e.level,e.size,0,e.other,e);
 }
 const steps=[];
 for(const [frame,group] of frames){
  if(!frame)submit(group);
  else steps.push(ctx.suspend(frame/60).then(()=>{submit(group);return ctx.resume();}));
 }
 try{
  const [clip]=await Promise.all([ctx.startRendering(),...steps]);
  let power=0,high=0;
  for(let ch=0;ch<2;ch++){
   const data=clip.getChannelData(ch);
   for(let i=1;i<data.length;i++){power+=data[i]**2;high+=(data[i]-data[i-1])**2;}
  }
  if(!(power>0&&Number.isFinite(high)))throw Error('Silent or invalid stereo render');
  return {clip,db:10*Math.log10(power/(2*clip.length)),brightness:high/power};
 }finally{for(const v of sound.voices)v.stop();}
}

const play=document.querySelector('#play'),result=document.querySelector('#result');
try{
 const cases=await waterImpactCases(),clips=new Map(),rows=[];
 for(const [name,events] of Object.entries(cases)){
  const air=await render(events,false),water=await render(events,true);
  if(!(water.brightness<air.brightness))throw Error(name+' lost its underwater contrast');
  clips.set(name+'/air',air.clip);clips.set(name+'/water',water.clip);
  rows.push(name+'  ·  '+events.length+(events.length===1?' contact':' contacts')+'  ·  air '+air.db.toFixed(1)+' dBFS  ·  water '+water.db.toFixed(1)+' dBFS');
 }
 result.textContent=rows.join('\n');play.disabled=false;
 let output,current;
 play.onclick=async()=>{
  output??=new AudioContext();await output.resume();current?.stop();
  current=output.createBufferSource();current.buffer=clips.get(document.querySelector('#example').value+'/'+document.querySelector('#ear').value);
  current.connect(output.destination);current.start();
 };
}catch(error){result.textContent=String(error.stack??error);}
