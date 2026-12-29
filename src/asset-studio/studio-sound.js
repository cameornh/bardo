import {FireSound,fireMix} from './fire-sound.js';
import {acousticArrival} from './lightning-discharge.js';
import {singingInsects,canSing,chorus,insectSounds} from './coastal-insects.js';
import {Vector3} from 'three';
import {workSound} from './sound-work.js';
import {motionSound,surfaceSound,workLevel} from './sound-contacts.js';
import {earImmersion,layerTops} from './sound-media.js';
import {AcousticScene} from './sound-paths.js';
import {StudioActivity} from './sound-activity.js';
import {footContact,walkingFoot} from './sound-footfalls.js';
import {fillRain,activityKinds,birdCallFor,birdSounds,callVariants,voiceSeed,impactResponse,noiseGenerator,synthesize} from './sound-synthesis.js';
import {SoundPreparation} from './sound-preparation.js';
import {createRoomReverb,endWallReturn,roomResponse,LocalReverb} from './room-reverb.js';
import {ShoreSurf,createShoreVoices,surfCarrier} from './shore-surf.js';
import {windAt} from './wind.js';

const RATE=24000,MAX_VOICES=12;
const sustained=e=>e.continuous||e.parcel||e.kind==='scrape'||e.kind==='swish';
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
 // Underwater sound reaches the bare head with weaker external-ear cues.
 // Fold part of the stereo field to its mid channel, preserving the level
 // of a centered source and some direction for nearby underwater sources.
 const stereo=ctx.createGain(),mid=ctx.createGain();
 mid.channelCount=1;mid.channelCountMode='explicit';mid.gain.value=0;
 medium.connect(stereo).connect(dynamics);medium.connect(mid).connect(dynamics);
 const airBus=ctx.createGain();airBus.connect(medium);
 let last=-1;
 function setImmersion(wet){
  if(Math.abs(wet-last)<.005)return;
  const set=(param,value)=>last<0?param.setValueAtTime(value,ctx.currentTime):smooth(param,value,ctx.currentTime,.055);
  set(medium.frequency,15500*(3200/15500)**wet);
  set(mid.gain,.7*wet);set(stereo.gain,1-.7*wet);set(airBus.gain,1-.82*wet);
  last=wet;
 }
 return {medium,master,airBus,setImmersion};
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
  // A bending path has a different arrival time and apparent direction.
  // One reusable tap can fade in during a call as the listener passes a wall.
  let edge;
  function diffraction(listener,route,initial){
   const b=route.bend,t=ctx.currentTime;
   if(!b){
    if(edge)smooth(edge.gain.gain,0,t,.07);
    return;
   }
   const p=listener.clone().addScaledVector(b.direction,route.direct);
   if(!edge){
    edge=addPath(p,b.seconds,initial?dryGain(b.gain):0,b.cutoff);
    edge.filter.Q.value=Math.SQRT1_2;
    edge.pan.distanceModel='inverse';edge.pan.refDistance=radius;edge.pan.rolloffFactor=1;
   }
   if(initial)return;
   position(edge.pan,p);
   smooth(edge.gain.gain,dryGain(b.gain),t,.07);
   smooth(edge.filter.frequency,b.cutoff,t,.07);
   smooth(edge.delay.delayTime,Math.min(edge.maxDelay,b.seconds),t,.09);
  }
  diffraction(ear,path,true);
  let tail=Math.max(arrival,path.bend?.seconds??0);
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
  const started=ctx.currentTime;
  player.start();
  return {started,duration:buffer.duration/rate+tail,
   track(ear,route){
    const t=ctx.currentTime;
    diffraction(ear,route,false);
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
 constructor(view,layout,live=false){
  this.roomLayout=layout;
  this.view=view;this.activity=new StudioActivity();this.acoustics=new AcousticScene(live);this.volume=.60;
  this.voices=new Set();this.cache=new Map();this.cooldowns=new Map();this.pending=[];
  this.heardCrests=new WeakSet();this.heardBolts=new WeakSet();this.random=noiseGenerator(315906);this.serial=0;
  this.heard={};this.tokens=5;this.tokenTime=0;
  this.propLand=(id,point,radius,mass,speed)=>{
   const material=view.library.materials.find(m=>m.id===id)??view.groundSurface;
   this.report(motionSound(point,material,view.groundSurface,2*radius,mass,speed));
  };
  this.propEntry=(id,point,radius,mass,speed)=>{
   const water=view.waterMaterial,material=view.library.materials.find(m=>m.id===id);
   if(water)this.report(surfaceSound('entry',point,material??water,water,2*radius,
    Math.min(mass,4*Math.PI/3*radius**3*water.density),speed));
  };
  this.playerContact=(point,speed,wet,action='entry')=>{
   if(!this.active)return;
   if(wet){
    const water=view.waterMaterial;
    if(water){
     const entry=action==='entry';
     this.report(entry?surfaceSound('entry',point,water,water,.38,6.7,speed):
      workSound(action,point,water,undefined,.20,.12*speed**2,speed));
    }
   }else this.report(footContact(point,view.groundSurface,walkingFoot,12,speed));
  };
  this.authoredDrop=(d,speed,bed)=>{
   const fluid=view.waterMaterial;
   if(!fluid)return;
   const mass=4.189*d.r**3*fluid.density;
   const event=bed===false?surfaceSound('return',d,fluid,fluid,2*d.r,mass,speed):
    motionSound(d,fluid,bed===true?view.groundSurface:bed||fluid,2*d.r,mass,speed);
   if(event){event.parcel=true;this.report(event);}
  };
  this.report=event=>{
   if(!event||!this.active)return;
   const d=this.view.camera.position.distanceTo(event.point),extent=Math.max(.5,Math.min(5,event.size));
   if(d>65+24*extent)return;
   // Fade distant foot contacts and feathers below the listening floor
   // before allocating voices or tracing their paths.
   if(event.movementReach){
    // The wake or tiny contact couples mostly to the immediate surroundings.
    // This rolls off in addition to the normal spatial path loss.
    const near=1/(1+(d/event.movementReach)**2),level=near*event.level;
    if(level/(.5+d)<.000025)return;
    event={...event,level};
   }else if(event.foot||event.kind==='wingbeat'){
    const received=event.level/(.5+d);
    const audible=event.foot?clamp((received-.002)/.004,0,1):clamp((received-.0023)/.0022,0,1);
    if(!audible)return;
    if(audible<1)event={...event,level:event.level*audible};
   }
   const cell=Math.max(.55,Math.min(3,extent)),p=event.point;
   // One handful may straddle several spatial buckets on re-entry.
   const key=event.releaseId?'scoop/'+event.releaseId:[event.kind??'impact',event.splashType,event.material?.id,event.other?.id,event.foot?.pad,
    Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell)].join('/');
   let score=event.level*Math.sqrt(extent)/(1+d);
   const same=this.pending.findIndex(e=>e.key===key);
   const prior=this.pending[same];
   if(prior?.parcel&&event.parcel){
    const energy=prior.energy+event.energy;
    event={...(score>prior.score?event:prior),level:workLevel(energy),energy};
    score=event.level*Math.sqrt(extent)/(1+d);
   }else if(prior&&prior.score>=score)return;
   const entry={...event,key,score};
   if(same>=0)this.pending[same]=entry;
   else this.pending.push(entry);
   this.pending.sort((a,b)=>b.score-a.score);
   if(this.pending.length>4){
    const last=this.pending.length-1;
    // A continuous source can fill the queue before a quiet nearby onset
    // (e.g. a glass tap). Keep a seat for the strongest distinct onset.
    if(!sustained(this.pending[last])&&this.pending.slice(0,last).every(sustained))this.pending.splice(last-1,1);
    else this.pending.pop();
   }
  };
 }
 get active(){return !this.paused&&this.ctx?.state==='running'&&!document.hidden;}
 connect(ctx){
  this.ctx=ctx;
  if(this.acoustics.live&&this.view.garden&&typeof Worker!=='undefined'){
   this.preparation=new SoundPreparation(RATE);
   this.preparation.begin(this.view);
  }
  this.output=createStudioOutput(ctx);
  this.master=this.output.master;this.medium=this.output.medium;
  if(this.acoustics.live&&!this.roomLayout)this.localRoom=new LocalReverb(ctx,this.medium);
  this.wind=this.noiseBed('lowpass',140,false,'ear-wind',this.output.airBus);
  this.surfAir=ctx.createGain();this.surfAir.connect(this.output.airBus);
  this.surfWater=ctx.createGain();this.surfWater.connect(this.medium);
  this.surf=this.noiseBed('bandpass',900,true,this.view.garden?.land?'surf':undefined,this.surfAir);
  this.shore=new ShoreSurf();this.shoreVoices=null;
  this.localBeds={};
  this.activity=new StudioActivity();this.nextAnimals=-Infinity;
  this.nextTrace=-Infinity;this.nextBird=ctx.currentTime+2.6;
  this.nextInsect=0;this.callTimes=new WeakMap();
  this.birdVoices=new WeakMap();this.phraseTimes=new Map();
 }
 async start(){
  if(!this.ctx){
   const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Audio)throw Error('This browser has no Web Audio output.');
   this.connect(new Audio({latencyHint:'interactive'}));
  }
  const ctx=this.ctx;
  await ctx.resume();
  if(this.ctx===ctx)this.setVolume(this.volume);
 }
 noiseBed(type,frequency,spatial,texture,bus=this.medium){
  const ctx=this.ctx,noise=noiseGenerator(texture==='foliage'?4321:texture==='saltation'?7877:texture==='subsurf'?271939:spatial?215532:73621);
  const earWind=texture==='ear-wind',shoreBubbles=texture==='shore-bubbles';
  const surf=texture==='surf',rain=texture==='patter';
  const buffer=surf?surfCarrier(ctx,RATE,noise):ctx.createBuffer(earWind?2:1,RATE*(texture?7:3),RATE),data=buffer.getChannelData(0);
  const right=earWind?buffer.getChannelData(1):null;
  // A loopable, smoothly changing envelope gives each blowing patch its
  // own swells between wind updates. Individual grains have no sharp attack.
  const rustle=texture==='foliage'||texture==='saltation';
  const swells=rustle?Array.from({length:17},noise):null;
  let slow=0,eddy=0;
  if(rain)fillRain(data,RATE);
  for(let start=0;!surf&&!rain&&start<data.length;start+=64){
   const phase=2*Math.PI*start/data.length;
   let modulation=1;
   if(swells){
    const u=start/data.length*swells.length,index=Math.floor(u),f=u-index;
    const drift=swells[index]+(swells[(index+1)%swells.length]-swells[index])*f*f*(3-2*f);
    modulation=texture==='foliage'?.60+.14*drift:.83+.08*drift;
   }else if(texture==='subsurf')modulation=.60+.24*Math.sin(2*phase+.8*Math.sin(3*phase))+.12*Math.sin(5*phase);
   for(let i=start;i<Math.min(start+64,data.length);i++){
    const sample=noise();
    if(shoreBubbles){
     // Submerged foam on a sandy shore has a low, broad band. The wave
     // moves its envelope; faster bubble resonances come from overturning lips.
     slow+=.028*(sample-slow);eddy+=.0036*(slow-eddy);
     data[i]=(slow-eddy)*4.5;
    }else if(texture==='subsurf'){
     slow+=.072*(sample-slow);eddy+=.009*(slow-eddy);
     data[i]=(slow-eddy)*2.8*modulation;
    }else data[i]=sample*modulation;
    if(right)right[i]=noise(); // Local turbulence differs between ears.
   }
  }
  const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
  const filter=ctx.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;filter.Q.value=.55;
  const gain=ctx.createGain();gain.gain.value=0;
  const splitter=surf?ctx.createChannelSplitter(3):null;
  if(splitter)source.connect(splitter);
  (splitter??source).connect(filter,0);filter.connect(gain);
  const pan=spatial?panner(ctx,this.view.camera.position):null;
  const balance=earWind?ctx.createStereoPanner():null;
  if(pan||balance)gain.connect(pan??balance).connect(bus);else gain.connect(bus);
  source.start();return {source,filter,gain,pan,balance,splitter};
 }
 setVolume(value){
  this.volume=clamp(value,0,1);
  if(this.ctx)smooth(this.master.gain,this.volume**1.4,this.ctx.currentTime,.035);
 }
 stop(){
  const ctx=this.ctx;if(!ctx)return;
  this.preparation?.dispose();this.preparation=null;
  if(this.view.garden?.props){this.view.garden.props.onLand=null;this.view.garden.props.onWaterEntry=null;}
  this.ctx=null;this.tokens=5;this.tokenTime=0;this.acoustics.physics=null;this.acoustics.objects.length=0;this.pending.length=0;this.cache.clear();this.cooldowns.clear();
  this.fire?.stop();this.fire=null;
  for(const voice of this.voices)voice.stop();
  this.room?.dispose();this.room=null;
  this.localRoom?.dispose();this.localRoom=null;this.acoustics.shore.length=0;
  this.voices.clear();this.wind?.source.stop();this.surf?.source.stop();this.subsurf?.source.stop();this.subsurf=null;
  for(const bed of Object.values(this.localBeds??{}))bed.source.stop();
  void ctx.close().catch(()=>{});
 }
 visibility(){
  this.pending.length=0;this.nextTrace=-Infinity;
  if(!this.ctx)return;
  if(this.paused||document.hidden)void this.ctx.suspend().catch(()=>{});
  else void this.ctx.resume().catch(()=>{});
 }
 buffer(kind,mat,size,variation=this.serial++%3,other,sourceMedium,speed=1,foot){
  const ready=this.preparation?.buffer(this.ctx,kind,variation,mat);
  if(ready)return ready;
  const splash=kind==='splash'||kind.startsWith('splash/');
  const band=Math.round(3*Math.log2(clamp(size,kind==='footfall'?.001:kind==='flutter'?.006:splash?.012:.04,5)));
  const timbre=impactResponse(mat,other);
  // Added fluid mass shifts the modes of an immersed struck body and damps its ring.
  const loading=kind==='impact'&&sourceMedium?.phase==='liquid'
   ?Math.round(16*Math.min(2,sourceMedium.density/Math.max(1,mat.density??1700)*3))/16:0;
  const fluid=mat.phase==='liquid'?mat:other;
  const wetMotion=kind==='submerged-stroke'||kind==='surface-stroke'||kind==='wade'||(kind==='swish'&&fluid?.phase==='liquid');
  const drag=splash||wetMotion||['breaker','submerged-breaker','flow'].includes(kind)?Math.log1p(fluid?.viscosity??0):0;
  const drive=(splash||wetMotion||activityKinds.has(kind)||['footfall','scrape','swish','swim-wake','crackle'].includes(kind))?Math.round(2*Math.log2(clamp(speed,.2,splash?18:9))):0;
  const moisture=kind==='rustle'||mat.phase==='granular'?Math.round((mat.moisture??.3)*12):0;
  const key=[kind,mat.phase,wetMotion,loading,Math.round(drag*8),Math.round(timbre.grain*24),drive,Math.round(timbre.contact*64),Math.round(timbre.ring*64),band,variation,moisture,foot&&Math.round(foot.pad*16),foot&&Math.round(foot.roll*16)].join('/');
  let buffer=this.cache.get(key);
  if(!buffer){
   const samples=synthesize(kind,mat,2**(band/3),voiceSeed(variation),RATE,other,loading,2**(drive/2),foot,variation);
   buffer=this.ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);
   if(this.cache.size>=48)this.cache.delete(this.cache.keys().next().value);
   this.cache.set(key,buffer);
  }
  return buffer;
 }
 play(kind,point,material={},level=.5,size=.4,variation,other,event,bird){
  if(!this.active||!point||!(level>(event?.movementReach||kind==='wingbeat'?0:.008)))return;
  const ctx=this.ctx,now=ctx.currentTime;
  const key=event?.key??kind;
  if(now<(this.cooldowns.get(key)??0))return;
  const ear=this.view.camera.position,source=new Vector3().copy(point);
  const arrived=event?.wavefront;
  const radius=arrived?Math.min(190,9+ear.distanceTo(source)*.12):kind==='thunder'?4:event?clamp(size*.75,SOURCE_RADIUS,5):SOURCE_RADIUS;
  if(source.distanceToSquared(ear)>(arrived?16000:kind==='thunder'?900:event?65+24*Math.max(.5,size):65)**2)return;
  if(event&&!arrived){
   this.tokens=Math.min(5,this.tokens+Math.max(0,now-this.tokenTime)*20);this.tokenTime=now;
   // Leave an onset available when a continuing scrape or shower fills the mix.
   if(this.tokens<(sustained(event)?2:1))return;
  }
  const priority=level*radius/(radius+ear.distanceTo(source));
  if(this.voices.size>=MAX_VOICES){
   let quiet;
   for(const v of this.voices)if(!quiet||v.priority<quiet.priority)quiet=v;
   if(priority<=quiet.priority*1.25)return;
   quiet.stop();
  }
  if(event&&!arrived)this.tokens--;
  if(this.cooldowns.size>=128)for(const [id,end] of this.cooldowns)if(end<=now)this.cooldowns.delete(id);
  this.cooldowns.set(key,now+(event?.releaseId ? .16 : kind==='scrape'?.075:kind==='breaker'?.19:.024));
  let submerged;
  const signal=event?.splashType?'splash/'+event.splashType:kind;
  if(event?.splashType){
   const layers=this.acoustics.layers,tops=layerTops(layers,source.x,source.z);
   for(let i=tops.length-1;i>=0;i--){
    const depth=tops[i]-(tops[i-1]??-Infinity);
    if(layers[i].material?.phase!=='liquid'||depth<=.002||Math.abs(tops[i]-source.y)>.35)continue;
    submerged=source.clone();submerged.y=tops[i]-Math.min(.45*depth,clamp(.17*size,.025,.45));
    source.y=tops[i]+.015;
    break;
   }
  }
  const variant=variation??this.serial++%3;
  // Distant thunder travels on the simulation clock. Arrival already includes
  // the path delay. Avoid allocating long WebAudio delay lines or delaying it twice.
  const path=arrived?{seconds:0,transmission:1,cutoff:120+6000/(1+ear.distanceTo(source)/180),echoes:[],sourceMedium:'air'}
   :this.acoustics.paths(ear,source,event?.owners),buffer=this.buffer(signal,material,size,variant,other,path.sourceMedium,event?.speed,event?.foot);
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
  const airborne=arrived||!!submerged||kind==='breaker'||kind==='wingbeat'||insectSounds.has(kind)||birdSounds.has(kind.split('/')[0]);
  let bus=airborne&&this.output?this.output.airBus:this.medium;
  if(kind==='breaker'&&this.surfAir)bus=this.surfAir;
  if(kind==='submerged-breaker'&&this.surfWater)bus=this.surfWater;
  const pitch=variation===undefined?1+.055*this.random():1;
  const reverb=indoors?this.room:!arrived&&this.view.mode==='world'?this.localRoom:null;
  const audio=spatialVoice(ctx,bus,buffer,ear,source,path,level,pitch,reverb,radius);
  let bubbles;
  if(submerged){
   const route=this.acoustics.transport(ear,submerged,event.owners);
   const signalBelow=this.buffer(signal+'/below',material,size,variant,other,route.sourceMedium,event.speed);
   bubbles=spatialVoice(ctx,this.medium,signalBelow,ear,submerged,{...route,echoes:[]},level*.78,pitch,null,radius);
  }
  this.heard[kind]=(this.heard[kind]??0)+1;
  const caller=insectSounds.has(kind)?point:null;
  if(caller)singingInsects.add(caller);
  const closeBill=bird&&this.view.birdCalls?.start(bird,buffer,ctx,audio.started,pitch);
  const voice={source,priority,caller,arrived,owners:event?.owners,hasEchoes:path.echoes.length>0,track:(listener,route)=>{
   audio.track(listener,route);
   if(bubbles)bubbles.track(listener,this.acoustics.transport(listener,submerged,event.owners));
  },stop:()=>{
   if(caller)singingInsects.delete(caller);
   closeBill?.();
   clearTimeout(voice.timer);audio.stop();bubbles?.stop();this.voices.delete(voice);
  }};
  this.voices.add(voice);
  const duration=Math.max(audio.duration,bubbles?.duration??0)+.10;
  // Suspension freezes both the jaw and the source. A wall-clock timeout
  // during a long pause must not cut off the rest of a gull call.
  const finishCall=()=>{
   const left=audio.started+duration-ctx.currentTime;
   if(left>.001)voice.timer=setTimeout(finishCall,Math.max(100,left*1000));
   else voice.stop();
  };
  voice.timer=setTimeout(closeBill?finishCall:voice.stop,duration*1000);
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
 paintedMotion(physics){
  // Emit as a group per moving host, even when it has hundreds of painted
  // details. The fastest-moving blade supplies the position and material.
  for(const [key,hinges] of physics.paintedHinges.parts){
   const crown=physics.stand?.records.get(key);
   if(crown&&!crown.jointBroken&&!hinges.some(h=>h.cursorForce)&&physics.drag?.key!==key&&
    !physics.pulses.some(force=>force.key===key))continue; // Wind in this stand already drives its local bed.
   let peak=0,work=0,best=null,rate=0;
   for(const h of hinges){
    const speed=Math.abs(h.velocity)*h.mark.length,area=h.mark.length**2*h.mark.width;
    if(!h.initialized||speed<.025)continue;
    const e=.5*1.2*area*speed**3*.25;
    work+=e;
    if(e>peak){peak=e;best=h;rate=speed;}
   }
   if(best){
    const mat=physics.materialWorld?.palette.get(best.mark.materialId);
    const e=workSound('rustle',best.previous,mat,best.owner.colliders[0]?.soundMaterial,best.mark.length,work*.04,rate,true);
    if(e){e.owners=[best.owner.body.handle];this.report(e);}
   }
  }
 }
 updateBed(kind,source,ear,t){
  if(!this.localBeds)return;
  let bed=this.localBeds[kind];
  if(!bed){
   if(!source)return;
   bed=this.localBeds[kind]=this.noiseBed('bandpass',source.frequency,true,kind);
  }
  let gain=0;
  if(source){
   const point=new Vector3().copy(source.point),path=this.acoustics.continuous(ear,point);
   const reach=kind==='patter'?4:kind==='foliage'?2:.8;
   gain=source.level*path.transmission/(1+ear.distanceTo(point)/reach);
   if(source.rate)smooth(bed.source.playbackRate,source.rate,t,.5);
   smooth(bed.filter.frequency,Math.min(path.cutoff,source.frequency),t,.35);
   if(bed.pan.positionX){
    for(const [axis,param] of [['x','positionX'],['y','positionY'],['z','positionZ']])smooth(bed.pan[param],point[axis],t,.18);
   }else position(bed.pan,point);
  }
  smooth(bed.gain.gain,gain,t,.32);
 }
 syncAcoustics(physics){
  this.acoustics.sync(this.view,physics);
  this.localRoom?.update(this.acoustics,this.view.camera.position,this.view.mode==='world');
 }
 update(now,settings,physics,running){
  if(!this.active)return;
  const view=this.view,ear=view.camera.position,t=this.ctx.currentTime;
  if(view.garden?.props){view.garden.props.onLand=this.propLand;view.garden.props.onWaterEntry=this.propEntry;}
  this.updateListener();
  const traceDue=now>=this.nextTrace||(this.acoustics.physics??null)!==(physics??null);
  if(traceDue){this.nextTrace=now+250;this.syncAcoustics(physics);}
  const immersion=earImmersion(this.acoustics.layers,ear);
  this.output?.setImmersion(immersion);
  const fire=running&&view.mode==='world'?physics?.materialWorld?.fire:null;
  if((this.fire||fire?.sound.length)&&(traceDue||t>=(this.fireAt??0)||!fire)){
   this.fireAt=t+.075;
   const mix=fireMix(fire,ear);
   if(mix&&!this.fire)this.fire=new FireSound(this.ctx,this.output.airBus,panner(this.ctx,mix.point));
   if(this.fire){
    const route=mix&&this.acoustics.continuous(ear,mix.point,mix.owners);
    if(!this.fire.update(mix,route,ear))this.fire=null;
   }
  }
  // Consume each flash at emission time. The transport delay is measured from
  // the current ear, independently of the delayed wildlife stimulus.
  const weather=view.garden?.weather;
  if(running&&weather?.storm){
   for(const tap of weather.pendingThunder){
    if(this.heardBolts.has(tap))continue;
    const lag=tap.age-acousticArrival(tap,ear);
    if(lag<0)continue;
    this.heardBolts.add(tap);
    if(lag>.2)continue;
    this.play('thunder',tap,{},.58*tap.intensity,2,undefined,undefined,{wavefront:true,key:'thunder/'+tap.index});
   }
  }else if(running)for(const bolt of weather?.bolts??[]){
   if(this.heardBolts.has(bolt))continue;
   this.heardBolts.add(bolt);
   this.play('thunder',{x:bolt.x,y:bolt.groundY+(bolt.cloudY-bolt.groundY)*.18,z:bolt.z},{},1,2);
  }
  const fauna=view.mode==='world'&&view.garden?.fauna?.sim;
  if(traceDue)this.preparation?.survey(this.acoustics.shore,ear,running&&fauna);
  for(const voice of this.voices){
   if(voice.caller&&(!running||!fauna||!canSing(voice.caller)))voice.stop();
  }
  if(running&&fauna&&now>=this.nextAnimals){
   this.nextAnimals=now+45;
   this.activity.animals(fauna,ear,view.sea,view.groundSurface,view.waterMaterial,this.report,view.library?.materials);
  }
  if(traceDue){
   const layers={};
   if(running&&view.mode==='world'){
    const wind=windAt(settings,physics?.time??view.sea?.time??t,ear.x,ear.z).speed;
    this.activity.sample(view,physics,ear,wind,this.report,e=>{layers[e.kind]=e;});
   }
   this.updateBed('foliage',layers.foliage,ear,t);
   this.updateBed('saltation',layers.saltation,ear,t);
   this.updateBed('patter',layers.patter,ear,t);
  }
  if(traceDue&&running&&physics?.paintedHinges)this.paintedMotion(physics);
  if(this.pending.length){
   const impulses=this.pending.splice(0);
   for(const e of impulses){
    this.play(e.kind??'impact',e.point,e.material,e.level,e.size,undefined,e.other,e);
   }
  }
  if(!traceDue)return;
  this.room?.listen(ear,view.mode==='world');
  for(const voice of this.voices){
   if(voice.arrived)continue;
   const route=voice.hasEchoes?this.acoustics.paths(ear,voice.source,voice.owners):this.acoustics.transport(ear,voice.source,voice.owners);
   if(voice.hasEchoes&&this.room&&view.mode==='world')endWallReturn(this.acoustics,this.response,ear,voice.source,route);
   voice.track(ear,route);
  }
  const world=view.mode==='world',sea=world&&view.sea,land=world&&view.garden?.land;
  const flow=windAt(settings,physics?.time??view.sea?.time??t,ear.x,ear.z);
  const wind=world?flow.speed:0;
  const strength=1-Math.exp(-Math.max(0,wind)/14);
  const above=ear.clone();
  for(const top of layerTops(this.acoustics.layers,ear.x,ear.z))above.y=Math.max(above.y,top+.08);
  const windPath=this.acoustics.transport(ear,above);
  const outdoors=.12+.88*this.acoustics.exposure;
  const height=land?Math.max(0,ear.y-land.height(ear.x,ear.z)):0;
  const shelter=1+((land?.windExposure?.(ear.x,ear.z)??1)-1)*Math.exp(-height/6);
  const localSpeed=Math.max(0,wind)*shelter*outdoors;
  const pressure=(localSpeed/25)**2;
  const angle=(flow.heading??0)*Math.PI/180;
  const right=new Vector3(1,0,0).applyQuaternion(view.camera.quaternion);
  const crosswind=right.x*Math.cos(angle)+right.z*Math.sin(angle);
  // Ear-local pressure fluctuations grow roughly as U²; the occupied
  // bandwidth also grows. Bound extreme slider speeds above the reference range.
  smooth(this.wind.filter.frequency,Math.min(windPath.cutoff,55+Math.min(780,10*localSpeed)),t,.28);
  smooth(this.wind.gain.gain,.85*pressure/Math.hypot(1,pressure/2.6)*(1-immersion)*windPath.transmission,t,.20);
  smooth(this.wind.balance.pan,.32*crosswind,t,.15);

  let wash=0,washSource;
  let shoreBubbles=0;
  if(sea&&land&&running){
   if(!this.surf.splitter){
    this.surf.source.stop();this.surf=this.noiseBed('bandpass',900,true,'surf',this.surfAir);
   }
   const strips=this.shore.sample(land,this.acoustics.layers[0],sea,ear);
   this.shoreVoices??=createShoreVoices(this.ctx,this.surf.splitter,this.surfAir);
   for(const [i,strip] of strips.entries()){
    const v=this.shoreVoices[i];
    const rollPath=this.acoustics.continuous(ear,strip.toe),edgePath=this.acoustics.continuous(ear,strip.edge);
    position(v.toe,strip.toe);position(v.edge,strip.edge);
    for(const [band,level,hz,path,lag] of [[v.roll,strip.breakLevel,strip.breakHz,rollPath,.09],
     [v.wash,strip.washLevel,strip.washHz,edgePath,.14],[v.drain,strip.returnLevel,strip.returnHz,edgePath,.22]]){
     smooth(band.gain.gain,level*path.transmission,t,lag);
     smooth(band.band.frequency,Math.min(path.cutoff,hz),t,.22);
    }
    if(immersion>0&&strip.bubbleLevel>0){
     const throughWater=this.acoustics.continuous(ear,strip.cloud);
     shoreBubbles=Math.hypot(shoreBubbles,strip.bubbleLevel*throughWater.transmission);
    }
   }
  }else if(this.shoreVoices){
   for(const v of this.shoreVoices)for(const band of [v.roll,v.wash,v.drain])smooth(band.gain.gain,0,t,.12);
  }
  if(sea&&running){
   let strongest=null,best=0;
   for(const crest of sea.crests){
    if(this.heardCrests.has(crest)||(land&&sea.time-crest.t<.38*crest.duration))continue;
    this.heardCrests.add(crest);
    const score=crest.width/(1+.15*Math.hypot(ear.x-crest.frame.x,ear.z-crest.frame.z));
    if(score>best){strongest=crest;best=score;}
   }
   if(strongest){
    const {x,z}=strongest.frame;
    const h=sea.height(x,z),width=strongest.width,level=Math.min(.86,.19+width);
    this.play('breaker',{x,y:h+.08,z},view.waterMaterial,level,width);
    const bottom=land?(physics?.sandTerrain??view.sand??land).height(x,z):-Infinity;
    if(immersion>.01&&h-bottom>.06)
     this.play('submerged-breaker',{x,y:h-Math.min(.35*width,.45*(h-bottom)),z},view.waterMaterial,level*.56,width);
   }
   if(!land&&sea.whitewater.particles.length){
    const p=sea.whitewater.particles[sea.whitewater.particles.length-1];
    washSource=new Vector3(p.x,sea.height(p.x,p.z)+.10,p.z);wash=.16*Math.min(1,sea.whitewater.count.whitewater/24)/(1+.12*ear.distanceTo(p));
   }
  }
  const surfPath=washSource&&running?this.acoustics.continuous(ear,washSource):null;
  if(surfPath)position(this.surf.pan,washSource);
  smooth(this.surf.gain.gain,(surfPath?.transmission??0)*wash*(.7+.3*Math.sin((sea?.time??t)*1.14)),t,.22);
  smooth(this.surf.filter.frequency,Math.min(surfPath?.cutoff??Infinity,640+520*strength),t,.5);
  // Breaking surf has a source on each side of the interface. Bubble-cloud
  // noise is strongest in shallow, agitated water and falls off offshore.
  const depth=sea?Math.max(0,sea.height(ear.x,ear.z)-ear.y):0;
  // Wind-driven surface agitation reaches a submerged listener offshore too.
  // Above whitecap onset, acoustic power grows faster than linearly with wind.
  const whitecaps=Math.max(0,wind-3.3)/18;
  const surfaceNoise=.11*(-Math.expm1(-(whitecaps**1.35)));
  const bubbleWash=running&&sea?immersion*Math.hypot(shoreBubbles,wash,surfaceNoise)*Math.exp(-depth/8):0;
  if(bubbleWash>.0001&&!this.subsurf)this.subsurf=this.noiseBed('lowpass',550,false,land?'shore-bubbles':'subsurf',this.surfWater);
  if(this.subsurf){
   smooth(this.subsurf.gain.gain,.44*bubbleWash,t,.20);
   const cutoff=land?125+85*Math.exp(-depth/3):190+460*Math.exp(-depth/3);
   smooth(this.subsurf.filter.frequency,cutoff,t,.25);
  }
  if(running&&fauna&&t>=this.nextInsect)this.updateInsects(fauna,ear,t,localSpeed);
  if(running&&view.garden?.fauna&&t>=this.nextBird)this.updateBirds(view.garden.fauna.sim,ear,t,localSpeed);
 }
 updateInsects(sim,ear,t,speed){
  this.nextInsect=t+.55;
  const climate=sim.land?.climate,eco=sim.ecology;
  if(!climate||!eco?.insects||!sim.sectorRecords)return;
  const rain=this.view.garden.weather?.rainIntensity??0;
  const activity=chorus(eco,climate,speed,rain);
  const local=new Map();
  const drive=s=>{
   if(!s.foodSector)return activity[s.kind];
   if(!local.has(s.foodSector))local.set(s.foodSector,chorus(eco,climate,speed,rain,s.foodSector));
   return local.get(s.foodSector)[s.kind];
  };
  for(const voice of this.voices??[]){
   if(voice.caller&&drive(voice.caller)<=voice.caller.rank)voice.stop();
  }
  // Regional cover can be exhausted while a local refuge still has singers.
  let chosen,level=0,best=0;
  for(const sector of sim.sectorRecords.values())for(const s of sector.callSites??[]){
   if(!canSing(s)||t<(this.callTimes.get(s)??0))continue;
   const d=ear.distanceTo(s);
   if(d>=15)continue;
   const availability=drive(s)-s.rank;
   if(availability<=0)continue;
   const bed=sim.land.height(s.x,s.z),marsh=s.kind==='marsh-conehead';
   const above=bed-(this.view.sea?.seaLevel??climate.seaLevelOffset??0);
   if(above<(marsh?-.22:.03)||Math.abs(s.y-bed)>(marsh?1.1:.15))continue;
   const gain=(marsh?.076:.055)*Math.min(1,availability*5)*clamp((15-d)/7,0,1);
   if(gain>.008&&gain/(1+d)>best){chosen=s;level=gain;best=gain/(1+d);}
  }
  if(!chosen)return;
  const reference=chosen.kind==='marsh-conehead'?26:24.8;
  const variant=chosen.voice+3*clamp(2+Math.round((climate.airTemperature-reference)/4),0,4);
  if(!this.play(chosen.kind,chosen,{},level,.04,variant))return;
  this.callTimes.set(chosen,t+5.3+1.6*(1+this.random()));
  this.nextInsect=t+2.8+1.2*(1+this.random());
 }
 updateBirds(sim,ear,t,localSpeed){
  // Neighbouring birds often enter escape together. Space the same
  // phrase across the flock, while letting a new behaviour speak at once.
  const gust=clamp((localSpeed-7)/20,0,1);
  let selected=null,phrase=null,total=0;
  for(const flock of [sim.agents,sim.placedLinks])for(const a of flock){
   if(a.alive===false||a.emerged===false||a.visibility<.1||!birdSounds.has(a.speciesId))continue;
   const d=ear.distanceToSquared(a);if(d>60**2)continue;
   const call=birdCallFor(a);if(!call)continue;
   if(t<(this.phraseTimes.get(call)??0))continue;
   const previous=this.birdVoices.get(a);
   if(previous&&t<previous.until&&(call===previous.call||t<previous.time+2))continue;
   const weight=(call.includes('/')?3:1)/(12+d);total+=weight;
   if((1+this.random())*.5*total<weight){selected=a;phrase=call;}
  }
  if(selected){
   const voice=Math.floor(callVariants*((selected.rank??.5)+1))%callVariants;
   const level=selected.downy?.20:phrase.endsWith('/defend')?.50:.35;
   // The call originates at the bill, including when a bird is wading.
   const beak=new Vector3(selected.x,selected.y+.32*(selected.height??0),selected.z);
   const distance=ear.distanceTo(beak);
   const audible=1/(1+gust*distance/(phrase.startsWith('sanderling')?6:18));
   this.play(phrase,beak,{},level*audible,selected.len,voice,undefined,undefined,selected);
   this.phraseTimes.set(phrase,t+3+gust*(8+3*this.random()));
   this.birdVoices.set(selected,{call:phrase,time:t,until:t+(selected.downy?5:12)+4*(1+this.random())});
  }
  this.nextBird=t+(selected?(phrase.includes('/')?1.7:4)+1.3*(1+this.random()):.55);
 }
}
