import {Vector3} from 'three';
import {layerTops} from './sound-media.js';
import {AcousticScene} from './sound-paths.js';
import {acousticMaterial,birdSounds,impactResponse,noiseGenerator,synthesize} from './sound-synthesis.js';
import {createRoomReverb,endWallReturn,roomResponse} from './room-reverb.js';
import {windAt} from './wind.js';

const RATE=24000,MAX_VOICES=12;
// Anchor the direct field at the established five-metre listening seat.
// The half-metre core bounds the gain when the listener touches a source.
const SOURCE_RADIUS=.5,DIRECT_LEVEL_AT_1M=5/1.7;
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
function smooth(param,value,now,lag=.1){param.setTargetAtTime(value,now,lag);}
function position(node,p){
 if(node.positionX){node.positionX.value=p.x;node.positionY.value=p.y;node.positionZ.value=p.z;}
 else node.setPosition(p.x,p.y,p.z);
}
function panner(ctx,p){
 const node=ctx.createPanner();node.panningModel='HRTF';node.rolloffFactor=0;
 position(node,p);return node;
}

export function createStudioOutput(ctx,destination=ctx.destination){
 const dynamics=ctx.createDynamicsCompressor();
 dynamics.threshold.value=-14;dynamics.ratio.value=5;
 const master=ctx.createGain();master.gain.value=0;
 dynamics.connect(master).connect(destination);
 const medium=ctx.createBiquadFilter();medium.type='lowpass';medium.frequency.value=15500;medium.Q.value=.6;
 medium.connect(dynamics);
 return {medium,master};
}

// Schedule one source and its indirect paths on the audio clock. Also used by the offline stereo check.
export function spatialVoice(ctx,bus,buffer,ear,source,path,level,rate=1,room=null,radius=SOURCE_RADIUS){
  const player=ctx.createBufferSource(),nodes=[player];player.buffer=buffer;
  player.playbackRate.value=rate;
  const addPath=(p,seconds,level,cutoff)=>{
   const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.6;
   const gain=ctx.createGain();gain.gain.value=level;
   const maxDelay=Math.max(1,seconds+.4);
   const delay=ctx.createDelay(maxDelay);delay.delayTime.value=seconds;
   const pan=panner(ctx,p);
   player.connect(filter).connect(gain).connect(delay).connect(pan).connect(bus);
   nodes.push(filter,gain,delay,pan);return {filter,gain,delay,pan,maxDelay};
  };
  const amp=clamp(level,0,1);
  const dryGain=transmission=>amp*transmission*DIRECT_LEVEL_AT_1M/SOURCE_RADIUS;
  const arrival=path.seconds??path.direct/path.speed;
  const direct=addPath(source,arrival,dryGain(path.transmission),path.cutoff??15480);
  direct.pan.distanceModel='inverse';direct.pan.refDistance=radius;direct.pan.rolloffFactor=1;
  let tail=arrival;
  const reflected=[];
  for(const echo of path.echoes){
   const depth=echo.seconds??echo.length/path.speed;
   reflected.push(addPath(ear.clone().addScaledVector(echo.direction,12),depth,amp*.36*echo.gain*(echo.polarity??1),echo.cutoff));
   tail=Math.max(tail,depth);
  }
  if(room){
   const send=ctx.createGain();send.gain.value=SOURCE_RADIUS/DIRECT_LEVEL_AT_1M*room.sendLevel(source);
   direct.delay.connect(send).connect(room.input);nodes.push(send);
  }
  player.start();
  return {duration:buffer.duration/rate+tail,
   track(ear,route){
    const t=ctx.currentTime;
    smooth(direct.filter.frequency,route.cutoff,t,.07);
    smooth(direct.gain.gain,dryGain(route.transmission),t,.07);
    smooth(direct.delay.delayTime,Math.min(direct.maxDelay,route.seconds),t,.09);
    for(let i=0;i<reflected.length;i++){
     const tap=reflected[i],echo=route.echoes?.[i];
     smooth(tap.gain.gain,echo?amp*.36*echo.gain*(echo.polarity??1):0,t,.07);
     if(!echo)continue;
     position(tap.pan,ear.clone().addScaledVector(echo.direction,12));
     smooth(tap.filter.frequency,echo.cutoff,t,.07);
     smooth(tap.delay.delayTime,Math.min(tap.maxDelay,echo.seconds),t,.09);
    }
   },
   stop(){try{player.stop();}catch{}for(const node of nodes)node.disconnect();}
  };
}

export class StudioSound{
 constructor(view,layout){
  this.roomLayout=layout;
  this.view=view;this.acoustics=new AcousticScene();this.volume=.60;
  this.voices=new Set();this.cache=new Map();this.cooldowns=new Map();this.pending=[];
  this.heardCrests=new WeakSet();this.heardBolts=new WeakSet();this.random=noiseGenerator(315906);this.serial=0;
  this.report=event=>{
   if(!this.active||this.view.camera.position.distanceToSquared(event.point)>65**2)return;
   this.pending.push(event);
   this.pending.sort((a,b)=>b.level-a.level);
   if(this.pending.length>4)this.pending.pop();
  };
 }
 get active(){return this.ctx?.state==='running'&&!document.hidden;}
 async start(){
  if(!this.ctx){
   const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Audio)throw Error('This browser has no Web Audio output.');
   const ctx=this.ctx=new Audio({latencyHint:'interactive'});
   const output=createStudioOutput(ctx);
   this.master=output.master;this.medium=output.medium;
   this.wind=this.noiseBed('lowpass',830,false);
   this.surf=this.noiseBed('bandpass',900,true);
   this.nextTrace=-Infinity;this.nextBird=0;this.nextFire=0;this.lastStep=null;
  }
  const ctx=this.ctx;
  await ctx.resume();
  if(this.ctx===ctx)this.setVolume(this.volume);
 }
 noiseBed(type,frequency,spatial){
  const ctx=this.ctx,noise=noiseGenerator(spatial?215532:73621),buffer=ctx.createBuffer(1,RATE*3,RATE),data=buffer.getChannelData(0);
  // White noise is stationary, including across the loop seam. Gusts and swells are live envelopes.
  for(let i=0;i<data.length;i++)data[i]=noise();
  const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
  const filter=ctx.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;filter.Q.value=.55;
  const gain=ctx.createGain();gain.gain.value=0;source.connect(filter).connect(gain);
  const pan=spatial?panner(ctx,this.view.camera.position):null;
  if(pan)gain.connect(pan).connect(this.medium);else gain.connect(this.medium);
  source.start();return {source,filter,gain,pan};
 }
 setVolume(value){
  this.volume=clamp(value,0,1);
  if(this.ctx)smooth(this.master.gain,this.volume**1.4,this.ctx.currentTime,.035);
 }
 stop(){
  const ctx=this.ctx;if(!ctx)return;
  this.ctx=null;this.acoustics.physics=null;this.acoustics.objects.length=0;this.pending.length=0;this.cache.clear();this.cooldowns.clear();
  for(const voice of this.voices)voice.stop();
  this.room?.dispose();this.room=null;
  this.voices.clear();this.wind?.source.stop();this.surf?.source.stop();
  void ctx.close().catch(()=>{});
 }
 visibility(){
  this.pending.length=0;this.nextTrace=-Infinity;
  if(!this.ctx)return;
  if(document.hidden)void this.ctx.suspend().catch(()=>{});
  else void this.ctx.resume().catch(()=>{});
 }
 buffer(kind,mat,size,variation=this.serial++%3,other,sourceMedium){
  const band=Math.round(3*Math.log2(clamp(size,.04,5)));
  const timbre=kind==='impact'?impactResponse(mat,other):{contact:acousticMaterial(mat).hard,ring:0};
  // Added fluid mass shifts the modes of an immersed struck body and damps its ring.
  const loading=kind==='impact'&&sourceMedium?.phase==='liquid'
   ?Math.round(16*Math.min(2,sourceMedium.density/Math.max(1,mat.density??1700)*3))/16:0;
  const key=[kind,loading,Math.round(timbre.contact*64),Math.round(timbre.ring*64),band,variation].join('/');
  let buffer=this.cache.get(key);
  if(!buffer){
   const samples=synthesize(kind,mat,2**(band/3),17009+variation*7919,RATE,other,loading);
   buffer=this.ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);
   if(this.cache.size>=48)this.cache.delete(this.cache.keys().next().value);
   this.cache.set(key,buffer);
  }
  return buffer;
 }
 play(kind,point,material={},level=.5,size=.4,variation,other){
  if(!this.active||!point||!(level>.008)||this.voices.size>=MAX_VOICES)return;
  const ctx=this.ctx,now=ctx.currentTime;
  if(now<(this.cooldowns.get(kind)??0))return;
  const ear=this.view.camera.position,source=new Vector3().copy(point);
  if(source.distanceToSquared(ear)>(kind==='thunder'?900:65)**2)return;
  this.cooldowns.set(kind,now+(kind==='scrape'?.075:kind==='breaker'?.19:.024));
  const path=this.acoustics.paths(ear,source),buffer=this.buffer(kind,material,size,variation,other,path.sourceMedium);
  const indoors=this.roomLayout&&this.view.mode==='world';
  if(indoors){
   if(!this.room||this.roomDirty){
    const next=roomResponse(this.roomLayout,this.view.library);
    if(!this.room||next.t60.some((t,i)=>Math.abs(t-this.response.t60[i])>.005)){
     const replacement=createRoomReverb(ctx,this.medium,next);
     this.room?.dispose();this.room=replacement;this.response=next;
    }
    this.roomDirty=false;
   }
   this.room.listen(ear);endWallReturn(this.acoustics,this.response,ear,source,path);
  }
  const audio=spatialVoice(ctx,this.medium,buffer,ear,source,path,level,variation===undefined?1+.055*this.random():1,indoors?this.room:null,kind==='thunder'?4:SOURCE_RADIUS);
  const voice={source,hasEchoes:path.echoes.length>0,track:audio.track,stop:()=>{
   clearTimeout(voice.timer);audio.stop();this.voices.delete(voice);
  }};
  this.voices.add(voice);voice.timer=setTimeout(voice.stop,(audio.duration+.10)*1000);
  return path;
 }
 updateListener(){
  const camera=this.view.camera,ear=camera.position;
  const listener=this.ctx.listener,forward=camera.getWorldDirection(new Vector3()),up=new Vector3(0,1,0).applyQuaternion(camera.quaternion);
  position(listener,ear);
  if(listener.forwardX){
   listener.forwardX.value=forward.x;listener.forwardY.value=forward.y;listener.forwardZ.value=forward.z;
   listener.upX.value=up.x;listener.upY.value=up.y;listener.upZ.value=up.z;
  }else listener.setOrientation(...forward.toArray(),...up.toArray());
 }
 update(now,settings,physics,running,walking){
  if(!this.active)return;
  const view=this.view,ear=view.camera.position,t=this.ctx.currentTime;
  this.updateListener();
  const traceDue=now>=this.nextTrace;
  if(traceDue){this.nextTrace=now+250;this.acoustics.sync(view,physics);}
  // Consume each flash at emission time. The transport delay is measured from
  // the current ear, independently of the delayed wildlife stimulus.
  if(running)for(const bolt of view.garden?.weather?.bolts??[]){
   if(this.heardBolts.has(bolt))continue;
   this.heardBolts.add(bolt);
   this.play('thunder',{x:bolt.x,y:bolt.groundY+(bolt.cloudY-bolt.groundY)*.18,z:bolt.z},{},1,2);
  }
  if(this.pending.length){
   const impulses=this.pending.splice(0);
   for(const e of impulses){
    this.play('impact',e.point,e.material,e.level,e.size,undefined,e.other);
   }
  }
  if(!traceDue)return;
  this.room?.listen(ear,view.mode==='world');
  for(const voice of this.voices){
   const route=voice.hasEchoes?this.acoustics.paths(ear,voice.source):this.acoustics.transport(ear,voice.source);
   if(voice.hasEchoes&&this.room&&view.mode==='world')endWallReturn(this.acoustics,this.response,ear,voice.source,route);
   voice.track(ear,route);
  }
  const world=view.mode==='world',sea=world&&view.sea,land=world&&view.garden?.land;
  const wind=world?windAt(settings,t,ear.x,ear.z).speed:0;
  const strength=1-Math.exp(-Math.max(0,wind)/14),submerged=this.acoustics.underwater;
  const above=ear.clone();
  for(const top of layerTops(this.acoustics.layers,ear.x,ear.z))above.y=Math.max(above.y,top+.08);
  const windPath=this.acoustics.transport(ear,above);
  const outdoors=.12+.88*this.acoustics.exposure;
  smooth(this.wind.filter.frequency,Math.min(windPath.cutoff,220+1500*strength*outdoors),t,.4);
  smooth(this.wind.gain.gain,outdoors*strength*.35*(.82+.18*Math.sin(t*.87))*windPath.transmission,t,.28);

  let wash=0,washSource;
  if(sea&&land){
   const d=land.shoreDistance(ear.x,ear.z),dx=land.shoreDistance(ear.x+1,ear.z)-d,dz=land.shoreDistance(ear.x,ear.z+1)-d;
   const ds=d>135?d-270:d,norm=Math.max(.1,dx*dx+dz*dz);
   const shore=new Vector3(ear.x-ds*dx/norm,sea.seaLevel+.15,ear.z-ds*dz/norm);
   washSource=shore;
   wash=(.03+.23*strength)*Math.exp(-Math.abs(ds)/37);
  }
  if(sea&&running){
   let strongest=null,best=0;
   for(const crest of sea.crests){
    if(this.heardCrests.has(crest))continue;
    this.heardCrests.add(crest);
    const score=crest.width/(1+.15*Math.hypot(ear.x-crest.frame.x,ear.z-crest.frame.z));
    if(score>best){strongest=crest;best=score;}
   }
   if(strongest){
    const {x,z}=strongest.frame;
    this.play('breaker',{x,y:sea.height(x,z)+.08,z},view.waterMaterial,Math.min(.86,.19+strongest.width),strongest.width);
   }
   if(!land&&sea.whitewater.particles.length){
    const p=sea.whitewater.particles[sea.whitewater.particles.length-1];
    washSource=new Vector3().copy(p);wash=.16*Math.min(1,sea.whitewater.count.whitewater/24)/(1+.12*ear.distanceTo(p));
   }
  }
  const surfPath=washSource&&running?this.acoustics.transport(ear,washSource):null;
  if(surfPath){position(this.surf.pan,washSource);wash*=surfPath.transmission;}
  smooth(this.surf.gain.gain,running?wash*(.7+.3*Math.sin((sea?.time??t)*1.14)):0,t,.65);
  smooth(this.surf.filter.frequency,Math.min(surfPath?.cutoff??Infinity,640+520*strength),t,.5);
  if(running&&view.garden?.fauna&&t>=this.nextBird){
   const sim=view.garden.fauna.sim;
   let selected=null,total=0;
   for(const flock of [sim.agents,sim.placedLinks])for(const a of flock){
    if(a.alive===false||a.emerged===false||a.visibility<.1||!birdSounds.has(a.speciesId))continue;
    const d=ear.distanceToSquared(a);if(d>60**2)continue;
    const weight=1/(12+d);total+=weight;
    if((1+this.random())*.5*total<weight)selected=a;
   }
   if(selected)this.play(selected.speciesId,selected,{},.67,.24);
   this.nextBird=t+(selected?3.5+2.4*(1+this.random()):1.5);
  }
  if(running&&physics&&t>=this.nextFire){
   const sources=physics.materialWorld?.plume.sources;
   if(sources?.length){
    const {site}=sources[Math.min(sources.length-1,Math.floor((1+this.random())*.5*sources.length))];
    this.play('crackle',site.position,site.material,.32,.045);
   }
   this.nextFire=t+.24+.4*(1+this.random());
  }
  if(walking){
   const bed=(physics?.sandTerrain??view.sand)?.height(ear.x,ear.z)??0;
   if(this.lastStep&&this.lastStep.distanceToSquared(ear)>1.15**2&&Math.abs(ear.y-bed-1.62)<.13&&!submerged){
    this.play('scrape',{x:ear.x,y:bed+.04,z:ear.z},view.groundSurface,.31,.2);this.lastStep.copy(ear);
   }else if(!this.lastStep)this.lastStep=ear.clone();
  }else this.lastStep=null;
 }
}
