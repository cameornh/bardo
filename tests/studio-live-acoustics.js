import {Matrix4,Vector3} from 'three';
import {seedLibrary,stamp} from '../src/asset-studio/model.js';
import {AcousticScene,authoredProxy} from '../src/asset-studio/sound-paths.js';
import {spatialVoice} from '../src/asset-studio/studio-sound.js';
import {LocalReverb} from '../src/asset-studio/room-reverb.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';

const report=document.querySelector('#report');
const rate=24000,material=new Map(seedLibrary().materials.map(m=>[m.id,m]));
const impulse=synthesize('clap',material.get('stone'),.4,17009,rate);
const ear=new Vector3(0,1.5,2.5),source=new Vector3(0,1.5,-2.5);
const cases=[
 ['Open',null],['Wall, through only','stone',true,true],['Wall, with edge','stone',true],
 ['Stone room','stone'],['Cotton room','cotton']
];
async function sample([label,wall,pier,muteEdge]){
 const ctx=new OfflineAudioContext(2,rate*1.5,rate);
 const s=new AcousticScene(true);
 s.ground=material.get('stone');
 if(wall){
  const box=(mode,p,size)=>stamp('box',mode,p,size,wall,0);
  const stamps=pier?[box('add',[-.6,1.75,0],[1.1,1.75,.16])]:
   [box('add',[0,2,0],[3.8,2.22,4.8]),box('subtract',[0,2,0],[3.6,2,4.6])];
  s.objects=[authoredProxy(stamps,new Matrix4(),material)];
 }
 s.traceRoom(ear);
 ctx.listener.setPosition(ear.x,ear.y,ear.z);
 const path=s.paths(ear,source);
 if(muteEdge)delete path.bend;
 const room=new LocalReverb(ctx,ctx.destination);
 room.update(s,ear,true);
 const buffer=ctx.createBuffer(1,impulse.length,rate);
 buffer.copyToChannel(impulse,0);
 const voice=spatialVoice(ctx,ctx.destination,buffer,ear,source,path,.7,1,room);
 const result=await ctx.startRendering();
 const power=[0,0];
 let peak=0;
 for(let c=0;c<2;c++){
  const channel=result.getChannelData(c);
  for(let i=0;i<result.length;i++){
   const v=channel[i];
   peak=Math.max(peak,Math.abs(v));
   power[+(i>=rate*.16)]+=v*v;
  }
 }
 const t60=room.current?.response.t60[1];
 voice.stop();room.dispose();
 const stats={label,early:power[0],late:power[1],peak,t60,bend:path.bend?.length};
 return {result,stats};
}

// Check a single running voice as the listener moves into and out of shadow.
// The gain ramps settle before each identical pulse. Changing the listener
// must allow a path to appear even when the sound started with direct sight.
async function walkPastWall(muteEdge){
 const ctx=new OfflineAudioContext(2,rate*1.8,rate);
 const s=new AcousticScene(true);
 s.objects=[authoredProxy([stamp('box','add',[-.6,1.75,0],[1.1,1.75,.16],'stone',0)],new Matrix4(),material)];
 const clear=ear.clone();clear.x=1.8;
 const route=p=>{
  ctx.listener.setPosition(p.x,p.y,p.z);
  const path=s.transport(p,source);
  if(muteEdge)delete path.bend;
  return {...path,echoes:[]};
 };
 const buffer=ctx.createBuffer(1,ctx.length,rate);
 for(const t of [.05,.70,1.35])buffer.copyToChannel(impulse,0,Math.round(t*rate));
 const start=route(clear);
 const voice=spatialVoice(ctx,ctx.destination,buffer,clear,source,start,.7);
 const move=(time,p)=>ctx.suspend(time).then(()=>{
  voice.track(p,route(p));
  return ctx.resume();
 });
 const moves=[move(.25,ear),move(.90,clear)];
 const [result]=await Promise.all([ctx.startRendering(),...moves]);
 const power=[0,0,0];
 for(let c=0;c<2;c++){
  const channel=result.getChannelData(c);
  for(let i=0;i<channel.length;i++)power[Math.floor(i/(rate*.65))]+=channel[i]**2;
 }
 voice.stop();
 return power;
}

async function compare(){
 const outputs=[];
 let playback;
 for(const setup of cases){
  const {result,stats}=await sample(setup);
  const button=document.createElement('button');
  button.textContent=stats.label;
  button.onclick=async()=>{
   playback??=new AudioContext();
   await playback.resume();
   const p=playback.createBufferSource();
   p.buffer=result;p.connect(playback.destination);p.start();
  };
  document.querySelector('#clips').append(button);
  outputs.push({result,stats});
 }
 const [open,wall,edge,stone,soft]=outputs.map(r=>r.stats);
 const walk=await walkPastWall(false),control=await walkPastWall(true);
 const pass=outputs.every(r=>r.stats.peak>0&&r.stats.peak<1)&&edge.bend>5&&
    wall.early<edge.early&&edge.early<open.early&&stone.late>soft.late*4&&stone.t60>soft.t60&&
    walk[1]>control[1]*2&&walk[1]<walk[0]&&Math.abs(walk[2]/control[2]-1)<.03;
 report.textContent=JSON.stringify({pass,rate,clips:outputs.map(r=>r.stats),walk,control},null,2);
 return outputs.map(r=>r.result);
}
window.comparison=compare().catch(e=>{report.textContent=String(e.stack??e);});
