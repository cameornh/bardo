import {insectSignal,insectSounds} from './insect-sound.js';
import {footSignal,walkingFoot} from './sound-footfalls.js';
import {waterImpactSignal} from './water-impact-sound.js';

// Source signals are built in memory. All frequencies are Hz and durations are seconds.
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
const tau=2*Math.PI;
export function acousticMaterial(m={}){
 const density=m.density??1700, porous=clamp(m.porosity??.12,0,1);
 const waveSpeed=Math.sqrt(Math.max(100,m.youngModulus??1e8)/Math.max(1,density));
 const hard=clamp((Math.log2(1+waveSpeed)-4)/8,0,1);
 const metal=clamp(m.metallic??0,0,1),solid=m.phase==='granular'?0:1;
 // A hard surface can reflect sound well without ringing when struck.
 const contact=Math.max(hard,.85*metal)*(1-.85*porous);
 // Dense, stiff, low-loss solids also ring without metallic reflectance.
 const elastic=hard*hard/(1+(porous/.025)**2);
 const grain=m.phase==='granular'?clamp(.4+.65*(m.friction??.6),0,1)*(1-.72*clamp(m.moisture??0,0,1)):0;
 const ring=solid*(1-porous)**2*clamp(.04*hard+Math.max(.93*metal,.84*elastic)+.26*hard*(m.restitution??.15),0,1);
 return {density,hard,contact,ring,grain,reflect:clamp(.15+.76*hard+.12*metal-.48*porous,.06,.93),
  damping:clamp(.2+.68*porous+.14*(1-hard),.08,.94)};
}

export function impactResponse(material,other=material){
 const a=acousticMaterial(material),b=other===material?a:acousticMaterial(other);
 // The more compliant face lengthens the contact pulse and damps the modes of both bodies.
 const contact=Math.min(a.contact,b.contact);
 return {contact,ring:Math.max(a.ring,b.ring)*contact,grain:Math.max(a.grain,b.grain)};
}

export function noiseGenerator(seed){
 let state=seed>>>0||1;
 return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/2147483648-1;};
}
export const birdSounds=new Set(['laughing-gull','royal-tern','sanderling']);
const birdPhrases={
 'royal-tern':[[0,.25,1560,2480],[.31,.18,1310,2130]],
 'sanderling':[[0,.065,2670,3630],[.12,.081,2850,3990]],
 'laughing-gull/alarm':[[0,.12,660,1780],[.16,.13,750,1910],[.33,.17,680,1540]],
 'laughing-gull/defend':[[0,.26,520,1260],[.29,.29,495,1110]],
 'laughing-gull/beg':[[0,.13,1490,2210],[.21,.12,1520,2130]],
 'royal-tern/alarm':[[0,.085,1420,3220],[.10,.095,1480,3120],[.22,.13,1370,2920]],
 'royal-tern/return':[[0,.16,1470,2280],[.20,.32,1720,2640]],
 'royal-tern/beg':[[0,.18,2170,3270],[.33,.15,2240,3050]],
 'sanderling/alarm':[[0,.071,3050,4100],[.107,.052,3220,4220],[.191,.093,2960,3790]]
};
export const callPhrases=['laughing-gull',...Object.keys(birdPhrases)];
export const callVariants=7;
export const voiceSeed=variant=>17009+variant*7919;

// Return null for quiet behaviors such as incubation and probing in the swash.
export function birdCallFor(a){
 if(!birdSounds.has(a.speciesId))return null;
 const sp=a.speciesId;
 if(a.downy)return a.state==='begging'?sp+'/beg':null;
 if(a.fear>.32||a.state==='flushing'||a.cyber?.activeDrive==='escape'){
  if(sp==='laughing-gull'&&['eggs','young'].includes(a.brood?.phase)&&Math.hypot(a.x-a.brood.x,a.z-a.brood.z)<6)return sp+'/defend';
  return sp+'/alarm';
 }
 if(sp==='royal-tern'&&a.state==='landing'&&a.brood?.phase==='young')return sp+'/return';
 if((a.tucked&&!a.airborne)||a.state==='incubating'||a.divePhase==='diving')return null;
 if(sp==='sanderling')return a.airborne||a.state==='outrunning-wave'?sp:null;
 return a.airborne||a.state==='loafing'||a.state==='roosting'?sp:null;
}

// Florida field recording ML3301, 45–49 s: the second and third harmonics
// carry the nasal vowel. The fundamental scoops up, holds, then hooks down.
// The gaps, not a tremolo applied to one sustained tone, make the laugh.
function gullLongCall(random,rate){
 const count=9+Math.min(2,Math.floor(1.5*(1+random()))),voice=1+.065*random(),tempo=1+.09*random();
 const notes=[];let time=0;
 for(let j=0;j<count;j++){
  const u=j/(count-1),length=tempo*(.43-.22*u+.032*random());
  notes.push({on:time,length,pitch:voice*(900+65*Math.sin(Math.PI*u)-125*u+21*random()),
   level:(.84+.15*Math.sin(Math.PI*u))*(1-.30*u*u),rasp:30+5*random()});
  time+=length+tempo*(.085+.032*random());
 }
 const last=notes.at(-1),out=new Float32Array(Math.ceil((last.on+last.length)*rate));
 for(const n of notes){
  let phase=0,breath=0;
  const first=Math.round(n.on*rate),samples=Math.min(out.length-first,Math.round(n.length*rate));
  for(let i=0;i<samples;i++){
   const u=i/Math.max(1,samples-1),t=i/rate,rasp=Math.sin(tau*n.rasp*t);
   const f=n.pitch*(.67+.35*(1-Math.exp(-7*u))-.23*u**7)*(1+.009*rasp);
   phase+=tau*f/rate;breath+=.31*(random()-breath);
   const vowel=.10*Math.sin(phase)+.36*Math.sin(2*phase)+.31*Math.sin(3*phase+.35)
    +.11*Math.sin(4*phase+.6)+.047*Math.sin(5*phase);
   const envelope=(1-Math.exp(-18*u))*(1-Math.exp(-20*(1-u)));
   out[first+i]=n.level*envelope*(vowel*(.93+.07*rasp)+.039*breath);
  }
 }
 return out;
}

// Short, irregular friction envelopes. Damp grains lose the high rustle,
// liquid gathers in a soft swell, and releasing tails off more quickly.
function handlingSignal(kind,material,size,speed,random,rate){
 const liquid=material.phase==='liquid',sand=material.phase==='granular';
 const wet=sand?clamp(material.moisture??0,0,1):0;
 const impact=kind==='impact',release=kind==='release';
 const duration=(release?.085:impact?.13:liquid?.29:.19)*clamp(.88+.33*Math.sqrt(size),.9,1.55);
 const out=new Float32Array(Math.ceil(rate*duration));
 const cutoff=liquid?1150:sand?3900-3100*wet:700+1100*acousticMaterial(material).contact;
 const alpha=f=>1-Math.exp(-tau*f/rate);
 const hi=alpha(cutoff),lo=alpha(270/(.8+Math.sqrt(size))),flutter=alpha(34);
 let high=0,low=0,variation=0;
 for(let i=0;i<out.length;i++){
  const t=i/(out.length-1),n=random();
  high+=hi*(n-high);low+=lo*(high-low);variation+=flutter*(random()-variation);
  const shape=impact?(1-Math.exp(-55*t))*Math.exp(-6*t):Math.sin(Math.PI*t)**1.55*(release?1-t:.55+t);
  const grain=(high-low)*(sand?.31-.22*wet:liquid?.19:.15);
  const body=low*(liquid?.96:impact?.94:.52);
  out[i]=(body+grain)*shape*clamp(.8+variation*5,.22,1.3)*Math.min(1,(1-t)*25)*clamp(.65+.15*speed,.65,1);
 }
 return out;
}

export function synthesize(kind,material={},size=.4,seed=1,rate=24000,other,loading=0,speed=1,foot=walkingFoot,variant=0){
 const random=noiseGenerator(seed), {hard}=acousticMaterial(material);
 if(kind==='pickup'||kind==='release'||(material.phase==='granular'&&(kind==='impact'||kind==='scrape')))
  return handlingSignal(kind,material,size,speed,random,rate);
 if(insectSounds.has(kind))return insectSignal(kind,random,rate,variant);
 const fluid=material.phase==='liquid'?material:other;
 if(kind==='splash'||kind.startsWith('splash/')){
  const [,type='entry',medium]=kind.split('/');
  return waterImpactSignal(type,medium==='below',size,speed,fluid?.viscosity??.001,random,rate);
 }
 if(kind==='laughing-gull')return gullLongCall(random,rate);
 if(kind==='submerged-breaker')return bubbleCloud(size,random,rate,fluid?.viscosity??.001);
 if(kind==='swim-wake')return swimWake(size,speed,random,rate);
 if(kind==='surface-stroke'||kind==='submerged-stroke'||kind==='wade'||(kind==='swish'&&fluid?.phase==='liquid'))
  return waterStroke(kind,size,speed,fluid,random,rate);
 if(kind==='footfall')return footSignal(impactResponse(material,other),size,foot,speed,random,rate);
 if(kind==='impact')return impactSignal(impactResponse(material,other),size,random,rate,loading);
 if(kind==='wingbeat')return featherStroke(size,speed,random,rate);
 if(activityKinds.has(kind))return activitySignal(kind,material,other,size,speed,random,rate);
 if(kind==='thunder'){
  const out=new Float32Array(Math.ceil(rate*2.45));
  const bassAlpha=1-Math.exp(-tau*84/rate),bodyAlpha=1-Math.exp(-tau*440/rate);
  let low=0,body=0;
  for(let i=0;i<out.length;i++){
   const t=i/rate,x=random();
   low+=bassAlpha*(x-low);
   body+=bodyAlpha*(x-body);
   const rumble=Math.exp(-t/.68)+.6*Math.exp(-Math.abs(t-.62)/.23)+.3*Math.exp(-Math.abs(t-1.15)/.18);
   const crack=Math.exp(-t/.037)+.32*Math.exp(-Math.abs(t-.11)/.025);
   out[i]=Math.tanh(5*low*rumble+crack*(body+x*.32))*Math.min(1,t/.005,(out.length-1-i)/(rate*.15));
  }
  return out;
 }
 const bird=birdPhrases[kind], breaker=kind==='breaker', brush=kind==='scrape';
 const extent=Math.sqrt(clamp(size,.035,8)),drive=clamp(Math.sqrt(speed),.45,3);
 const drag=1/(1+.27*Math.log1p(fluid?.viscosity??0));
 const texture=brush?impactResponse(material,other):null;
 const duration=bird?bird.at(-1)[0]+bird.at(-1)[1]:kind==='swish'?.24:breaker?.94:brush?clamp(.105+.065*extent,.11,.27):.10;
 const out=new Float32Array(Math.ceil(duration*rate));
 const variance=1+.075*random();
 const smallBird=kind.startsWith('sanderling');
 // Short, breath-shaped whistles. Vary articulation per voice without a
 // periodic amplitude or pitch oscillator locking all the notes together.
 const accents=smallBird?bird.map((_,i)=>i===0?1:.67+.18*random()):null;
 let low=0,mid=0,phase=0,grain=0,chirp=0,chirpFreq=0,interval=0,birdIndex=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,white=random();
  low+=.085*(white-low);mid+=(.22+.35*hard)*(white-mid);
  let value=0;
  if(bird){
   if(birdIndex+1<bird.length&&t>=bird[birdIndex+1][0])birdIndex++;
   const [on,length,f0,f1]=bird[birdIndex],u=(t-on)/length;
   if(u>=0&&u<1){
    const arch=Math.sin(Math.PI*u),frequency=(f0+(f1-f0)*arch-.17*f0*u)*variance;
    if(smallBird){
     phase+=tau*frequency*(1+.003*low)/rate;
     value=accents[birdIndex]*arch**1.6*(1-.35*u)*(.38*Math.sin(phase)+.038*Math.sin(2*phase)+.09*mid);
    }else{
     phase+=tau*frequency*(1+.016*Math.sin(t*97))/rate;
     const rasp=kind.endsWith('/defend')?.34:kind.endsWith('/beg')?.045:.19;
     value=arch**1.5*(.54*Math.sin(phase+rasp*Math.sin(phase*2.07))+.16*Math.sin(2*phase)+rasp*mid)
      *(.91+.09*Math.sin(t*(kind.startsWith('royal-tern')?690:310)));
    }
   }
  }else if(kind==='swish'){
   const env=Math.sin(Math.PI*t/duration)**1.8;
   value=env*(1.9*low+.25*drive*(mid-low)/Math.max(.8,extent));
  }else if(breaker){
   const env=(1-Math.exp(-t/.075))*Math.exp(-t/(duration*.23));
   if(--interval<=0){
    interval=rate*(.009+.035*(random()+1))/(drive*drag);
    chirpFreq=clamp((490+630*(1+random()))*variance*drag/Math.sqrt(extent),150,4300);
    chirp=1;phase=0;
   }
   phase+=tau*chirpFreq/rate;chirpFreq*=1.0005;chirp*=.990;
   value=env*(1.6*low+(.32+.36*drive*drag)*(mid-low)+.26*drag*chirp*Math.sin(phase));
  }else if(kind==='clap'){
   const pulse=Math.exp(-t/.011)+.48*Math.exp(-Math.abs(t-.008)/.003);
   value=pulse*(.48*(white-low)+1.05*mid);
  }else if(kind==='crackle'){
   if(--interval<=0){interval=rate*(.006+.028*(1+random()))/drive;grain=.28+.36*(1+random());}
   grain*=.985;
   const ember=Math.exp(-t/.006)+grain*Math.exp(-t/.07);
   value=ember*(mid+.55*(white-low));
  }else if(brush){
   if(--interval<=0){interval=rate*(.005+.009*(random()+1))/drive;grain=1;}
   grain*=.987;
   value=Math.sin(Math.PI*t/duration)**1.3*(.45+.55*grain)*(1.4*mid-.95*low)*(.26+.74*Math.max(texture.grain,texture.contact));
  }
  out[i]=Math.tanh(value)*Math.min(1,i/(rate*.0015),(out.length-1-i)/(rate*.009));
 }
 return out;
}

// Smooth near-field flow pulse with a little broadband wake during turns.
// No entrained air. The steady stroke's main lobe stays below hearing.
function swimWake(size,drive,random,rate){
 const effort=clamp((drive-.2)/5,0,1);
 const duration=clamp(.25+.19*Math.sqrt(size)-.12*effort,.16,.62);
 const samples=new Float32Array(Math.ceil(duration*rate));
 const alpha=1-Math.exp(-tau*(17+78*effort)/rate);
 let low=0,soft=0;
 for(let i=1;i<samples.length-1;i++){
  const u=i/(samples.length-1),arch=Math.sin(Math.PI*u);
  low+=alpha*(random()-low);soft+=alpha*(low-soft);
  samples[i]=arch**2*(.16*Math.sin(tau*u)+(.18+1.5*effort)*soft);
 }
 return samples;
}

// The hand accelerates a volume of water over the pull. Only a surface
// recovery entrains fresh air. There is no grain contact or repeated impact.
function waterStroke(kind,size,speed,fluid,random,rate){
 const reach=Math.sqrt(clamp(size,.04,3)),drive=clamp(speed,.22,6);
 const surface=kind==='surface-stroke'||kind==='wade';
 const duration=clamp((.32+.36*reach)/drive**.22,.25,.7);
 const cutoff=clamp((100+78*drive**.55)/(.55+reach),80,360);
 const alpha=1-Math.exp(-tau*cutoff/rate),dc=1-Math.exp(-tau*36/rate);
 const thin=1/(1+Math.log1p(fluid?.viscosity??0));
 const onset=.52+.10*random(),freq=(630+180*random())*thin/(.72+.5*reach);
 const decay=Math.exp(-1/(.021*rate)),ring=2*Math.cos(tau*freq/rate)*decay;
 const samples=new Float32Array(Math.ceil(duration*rate));
 let core=0,pull=0,slow=0,prev=0,bubble=0;
 for(let i=0;i<samples.length;i++){
  const u=i/(samples.length-1),white=random();
  core+=alpha*(white-core);pull+=alpha*(core-pull);slow+=dc*(pull-slow);
  const env=Math.sin(Math.PI*u)**2*(1.24-.48*u);
  const v=(u-onset)*7;
  const recovery=surface&&v>0&&v<1?Math.sin(Math.PI*v)**2:0;
  const next=ring*bubble-decay*decay*prev+.006*thin*recovery*white;
  prev=bubble;bubble=next;
  samples[i]=Math.tanh(env*(2.4*(pull-slow)+bubble));
 }
 samples[samples.length-1]=0;
 return samples;
}

// A breaking crest entrains a cloud of air. Excite a broad, damped resonance
// under the crest, with a shorter, brighter decay for a smaller cloud.
function bubbleCloud(width,random,rate,viscosity){
 const scale=Math.sqrt(clamp(width,.075,4)),length=.34+.52*scale;
 const samples=new Float32Array(Math.ceil(rate*length));
 const pitch=(235+40*random())/(scale+.4),damp=1/(1+.3*Math.log1p(viscosity));
 const body=1-Math.exp(-tau*pitch/rate);
 const decay=Math.exp(-tau*pitch/(rate*3.5*damp)),phase=tau*pitch/rate;
 const a=2*decay*Math.cos(phase),b=decay**2,excite=Math.sin(phase)*(1-decay)**.5;
 let low=0,prev=0,bubbles=0;
 for(let i=0;i<samples.length;i++){
  const u=i/(samples.length-1),w=random();low+=body*(w-low);
  const next=a*bubbles-b*prev+excite*w;prev=bubbles;bubbles=next;
  const env=Math.sin(Math.PI*u)**1.4*(1.55-u);
  samples[i]=Math.tanh((1.6*low+.35*bubbles)*env);
 }
 samples[samples.length-1]=0;
 return samples;
}

// One pass of air across the primaries. The wingbeat rhythm is already in
// the animation. A short band of diffuse noise keeps grit and bass impacts
// out of the source. Smaller, faster wings have a shorter, finer sound.
function featherStroke(span,speed,random,rate){
 const duration=clamp(.52*span/Math.max(.6,speed),.055,.19)*(.98+.04*random());
 const upper=clamp(1550+240*speed/Math.sqrt(span),1200,4800);
 const fast=1-Math.exp(-tau*upper/rate),slow=1-Math.exp(-tau*(upper*.32)/rate);
 const samples=new Float32Array(Math.ceil(duration*rate));
 let air=0,low=0,soft=0;
 for(let i=1;i<samples.length-1;i++){
  air+=fast*(random()-air);
  low+=slow*(air-low);
  soft+=fast*(air-low-soft);
  const u=i/(samples.length-1),arch=Math.sin(Math.PI*u);
  samples[i]=.55*soft*arch*arch*(1.15-.30*u);
 }
 return samples;
}

// Continuous sources overlap with a soft attack/release. The modulation rate
// follows contact speed or the dimensions of a moving wing, channel or joint.
export const activityKinds=new Set(['creak','rustle','flutter','wingbeat','flow','hiss','electric','patter']);
function activitySignal(kind,material,other,size,speed,random,rate){
 const {contact,grain}=impactResponse(material,other);
 const fluid=material.phase==='liquid'?material:other;
 const viscous=1/(1+.45*Math.log1p(fluid?.viscosity??0));
 const drive=clamp(Math.sqrt(speed),.28,4);
 const length=clamp(size,.006,4);
 const duration=kind==='electric'?.065:kind==='creak'?.20:.31;
 const samples=new Float32Array(Math.ceil(rate*duration));
 const color=1-Math.exp(-tau*(560+2200*contact+140*drive)/rate);
 const bass=1-Math.exp(-tau*145/rate);
 const beat=clamp(1.15*drive/length**.86,3,280);
 const pulseDecay=Math.exp(-1/(rate*.005));
 let slow=0,fast=0,pulse=0,wait=0,phase=0,frequency=0;
 for(let i=0;i<samples.length;i++){
  const t=i/rate,x=random();
  slow+=bass*(x-slow);fast+=color*(x-fast);
  if(--wait<=0){
   const spacing=kind==='creak'?.019:kind==='patter'?.014:.028;
   wait=rate*spacing*(.7+1.2*(1+random()))/drive;
   pulse=.65+.17*(1+random());
   frequency=clamp((190+360*contact+140*(1+random()))/Math.sqrt(length),110,4600);
  }
  pulse*=pulseDecay;
  phase+=tau*(kind==='flutter'?beat:frequency)/rate;
  let signal;
  switch(kind){
   case 'creak': signal=pulse*(.8*fast+.42*contact*Math.sin(phase));break;
   case 'rustle': {
    const dry=1-clamp(material.moisture??.3,0,1);
    const sweep=.65+.25*Math.sin(t*(17+11*drive)/Math.sqrt(.3+length)+.8*Math.sin(31*t));
    signal=sweep*((.6+.7*dry)*(fast-slow)+.12*dry*x);
    break;
   }
   case 'flutter': signal=(.45-.42*Math.cos(phase))*(2.2*slow+.37*fast)+.20*Math.sin(phase)*Math.min(1,beat/45);break;
   case 'flow': signal=1.8*slow+.65*viscous*(fast-slow)+.32*viscous*pulse*Math.sin(phase);break;
   case 'hiss': signal=(.9+.35*pulse)*(x-.68*fast);break;
   case 'patter': signal=pulse*(1.2*slow+.88*(fast-slow)*(.3+contact+grain));break;
   case 'electric': signal=Math.exp(-t/.008)*(x-.8*slow);break;
  }
  const edge=kind==='electric'?.001:.048;
  samples[i]=Math.tanh(signal)*Math.min(1,t/edge,(samples.length-1-i)/(rate*edge));
 }
 return samples;
}

function impactSignal({contact,ring,grain},size,random,rate,loading){
 const scale=Math.sqrt(clamp(size,.04,5)),pitch=(.96+.08*(random()+1)*.5)/(scale*Math.sqrt(1+loading));
 const decay=.017+.24*ring*ring/(1+2*loading);
 const duration=Math.max(.105,6*decay,grain*(.16+.15*scale));
 const samples=new Float32Array(Math.ceil(duration*rate));
 const modes=[1,2.32,3.87,5.41].map((ratio,i)=>{
  const w=tau*Math.min(rate*.43,210*pitch*ratio)/rate;
  const d=Math.exp(-(1+i*.30)/(rate*decay));
  return {a:2*Math.cos(w)*d,b:d*d,last:0,now:Math.sin(w)*d/(1+i*.8)};
 });
 const cutoff=clamp((190+contact**1.5*(700+950*ring))*pitch,100,4200);
 const filter=1-Math.exp(-tau*cutoff/rate);
 const attack=.0008+.005*(1-contact)**2;
 const knockDecay=.012+.009*(1-contact);
 const gain=.12+.74*contact;
 // A granular contact first compresses the bed, then successively disturbs grains.
 const grainDecay=.034+.035*scale;
 let low=0,knock=0,grainNoise=0,burst=0,wait=0;
 for(let i=0;i<samples.length;i++){
  const t=i/rate;
  const white=random();low+=filter*(white-low);
  knock+=filter*(low-knock);
  let tone=0;
  for(const m of modes){
   tone+=m.now;const next=m.a*m.now-m.b*m.last;m.last=m.now;m.now=next;
  }
  const transient=knock*Math.exp(-t/knockDecay);
  let value=gain*(1.65*transient+.58*ring*tone);
  if(grain){
   if(--wait<=0){burst=.45+.27*(1+random());wait=rate*(.002+.005*(1+random()));}
   burst*=.975;grainNoise+=(.12+.23*grain)*(white-grainNoise);
   value+=grain*(3.8*transient+.85*grainNoise*(.45+burst)*Math.exp(-t/grainDecay));
  }
  samples[i]=Math.tanh(value)*(1-Math.exp(-t/attack))*Math.min(1,(samples.length-1-i)/(.005*rate));
 }
 return samples;
}

// A diffuse wash with overlapping, independently timed impacts. Carry the
// decay across the loop boundary so the storm never restarts from silence.
export function fillRain(data,rate){
 const noise=noiseGenerator(90347),decay=Math.exp(-1/(.006*rate));
 const threshold=1-2*155/rate;
 let tail=0;
 for(let i=0;i<data.length;i++){
  data[i]=noise()>threshold?.14+.11*noise():0;
  tail=tail*decay+data[i];
 }
 for(let i=0;i<data.length;i++){
  tail=tail*decay+data[i];
  data[i]=noise()*(.32+Math.min(.72,tail));
 }
}
