import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from 'three';
import {acousticMaterial,birdSounds,synthesize} from '../src/asset-studio/sound-synthesis.js';
import {AcousticScene,authoredProxy} from '../src/asset-studio/sound-paths.js';
import {asset,part,seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';

const ear=new Vector3(-3,1,0), source=new Vector3(3,1,0);
const metal={id:'metal',density:7850,youngModulus:2e11,metallic:.97,porosity:.02};
const soft={id:'felt',density:130,youngModulus:1e5,porosity:.9};
const materials=new Map([[metal.id,metal],[soft.id,soft]]);
const box=(mode,pos,size,mat='metal')=>stamp('box',mode,pos,size,mat);
function scene(){
 const world=new AcousticScene();
 world.floorPoint.set(0,-100,0);return world;
}
function energy(samples){return samples.reduce((n,v)=>n+v*v,0)/Math.max(1,samples.length);}

test('synthesized sources are finite, reproducible, distinct and fade to silence',()=>{
 const kinds=['impact','scrape','release','splash','breaker','crackle',...birdSounds];
 const signatures=new Set();
 for(const kind of kinds){
  const x=synthesize(kind,metal,.3,232);
  assert.ok(x.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert.equal(Math.abs(x[0])+Math.abs(x.at(-1)),0);
  assert.ok(energy(x)>.00001);assert.deepEqual(x,synthesize(kind,metal,.3,232));signatures.add(energy(x));
 }
 assert.equal(signatures.size,kinds.length);
 const ring=synthesize('impact',metal),thud=synthesize('impact',soft);
 assert.ok(ring.length>thud.length*2&&energy(ring.slice(3600))>energy(thud.slice(3600))*20);
 assert.ok(acousticMaterial(metal).reflect>acousticMaterial(soft).reflect);
});
test('direct rays retain carved openings and lose more energy through thicker, denser material',()=>{
 const measure=(stamps,matrix=new Matrix4())=>{
  const world=scene();world.objects=[authoredProxy(stamps,matrix,materials)];
  return world.transmission(ear,source);
 };
 const wall=box('add',[0,1,0],[.12,2,2]);
 const closed=measure([wall]),thick=measure([wall],new Matrix4().makeScale(4,1,1));
 assert.ok(thick<closed&&closed<measure([{...wall,materialId:'felt'}]));
 assert.equal(measure([wall,box('subtract',[0,1,0],[.4,.3,.5])]),1);
 for(const shape of ['sphere','capsule']){
  const round=stamp(shape,'add',[0,1,0],[.3,.8,.3],'metal');
  assert.ok(measure([round])<.3);
 }
});
test('felt damps both a direct strike and a collision with stone, independent of collider order',()=>{
 const library=seedLibrary(),preset=id=>library.materials.find(m=>m.id===id);
 const [felt,stone,bronze]=['cotton','stone','bronze'].map(preset);
 const strike=(a,b,seed)=>synthesize('impact',a,.4,seed,24000,b);
 const power=x=>x.reduce((sum,v)=>sum+v*v,0);
 const brightness=x=>x.reduce((sum,v,i)=>i?sum+(v-x[i-1])**2:sum,0)/power(x);
 for(const seed of [17009,24928,32847]){
  const rock=strike(stone,stone,seed),metal=strike(bronze,stone,seed);
  for(const fabric of [strike(felt,undefined,seed),strike(felt,stone,seed)]){
   assert.ok(power(fabric)<power(rock)*.04);
   assert.ok(brightness(fabric)<brightness(rock)*.2);
  }
  assert.deepEqual(strike(felt,stone,seed),strike(stone,felt,seed));
  assert.ok(power(rock.subarray(1920))<power(rock)*.001);
  assert.ok(power(metal.subarray(1920))>power(metal)*.04);
 }
});
test('a flat stone floor gives an elevated source one mirror return and a floor contact no delayed repeats',()=>{
 const w=new AcousticScene(),ear=new Vector3(0,1.6,0),raised=new Vector3(2,1.6,0);
 w.ground=seedLibrary().materials.find(m=>m.id==='stone');w.traceRoom(ear);
 assert.deepEqual(w.paths(ear,new Vector3(2,.008,0)).echoes,[]);
 const echoes=w.paths(ear,raised).echoes;
 assert.equal(echoes.length,1);
 assert.ok(Math.abs(echoes[0].length-Math.hypot(2,3.2))<1e-6);
});
test('queued collisions carry both faces into the audio buffer cache',()=>{
 const palette=seedLibrary().materials,mat=id=>palette.find(m=>m.id===id);
 const buffers=[];
 class CaptureSound extends StudioSound{
  get active(){return true;}
  updateListener(){}
  play(kind,point,material,level,size,variation,other){buffers.push(this.buffer(kind,material,size,0,other));}
 }
 const sound=new CaptureSound({camera:{position:new Vector3()}});
 sound.ctx={currentTime:0,createBuffer:()=>({copyToChannel(samples){this.samples=samples;}})};
 sound.nextTrace=Infinity;
 for(const pair of [['stone','stone'],['cotton','stone'],['stone','cotton']]){
  sound.report({point:new Vector3(),material:mat(pair[0]),other:mat(pair[1]),level:.8,size:.4});
  sound.update(0,{},null,false,false);
 }
 assert.notEqual(buffers[0],buffers[1]);assert.equal(buffers[1],buffers[2]);
});
test('enclosure yields multi-bounce arrivals with causal delay and softer walls damp reflections',()=>{
 const measure=mat=>{
  const w=scene();w.objects=[authoredProxy([box('add',[0,1,0],[5,3,5],mat),box('subtract',[0,1,0],[4.8,2.8,4.8])],new Matrix4(),materials)];
  w.traceRoom(ear);return [w.probes,w.paths(ear,source)];
 };
 const [probes,path]=measure('metal'),[,damped]=measure('felt');
 assert.ok(probes.length>16&&probes.length<=32);assert.ok(path.echoes.length>=2&&path.echoes.length<=3);
 assert.ok(path.echoes.every(e=>e.length>=path.direct&&e.direction.length()>.99));
 assert.ok(path.echoes[0].gain>damped.echoes[0].gain&&path.echoes[0].cutoff>damped.echoes[0].cutoff);
 const empty=scene();empty.traceRoom(ear);assert.equal(empty.paths(ear,source).echoes.length,0);
});
test('real Rapier impact is reported with contact position, strength and material, then resting and mute stay quiet',async()=>{
 const l=seedLibrary(),a=asset('drop');a.parts=[part('Ball',[stamp('sphere','add',[0,0,0],[.16,.16,.16],'bronze')])];
 a.parts[0].transform.position=[0,1.5,0];l.assets=[a];l.world.groundMaterialId='stone';
 l.world.instances=[{id:'drop',assetId:a.id,transform:transform()}];
 const p=await StudioPhysics.create(l,'world',a.id);const events=[];
 try{
  assert.ok(!p.soundContacts);p.setImpactListener(e=>events.push(e));
  for(let i=0;i<240;i++)p.step();
  assert.ok(events.length>=1&&events.length<10);const e=events[0];
  assert.equal(e.material.id,'bronze');assert.equal(e.other.id,'stone');assert.ok(Math.abs(e.point.y)<.08&&e.level>.05);
  const body=[...p.bodies.values()][0].body;const w=scene();w.physics=p;
  const y=body.translation().y;
  assert.ok(w.transmission(new Vector3(-1,y,0),new Vector3(1,y,0))<.3);
  const count=events.length;
  for(let i=0;i<120;i++)p.step();assert.equal(events.length,count);
  p.setImpactListener(null);assert.equal(p.soundContacts,null);
  assert.equal(body.collider(0).activeEvents(),0);
 }finally{p.dispose();}
});

test('gull long call has separate shortening notes and a nasal harmonic pair',()=>{
 const rate=24000,voice=synthesize('laughing-gull',{},.4,232,rate);
 const windows=[],step=240;
 for(let i=0;i<voice.length;i+=step){
  let power=0;
  for(let j=i;j<Math.min(i+step,voice.length);j++)power+=voice[j]**2;
  windows.push(power/step>.002);
 }
 const lengths=[];
 for(let i=0;i<windows.length;i++)if(windows[i]){
  const start=i;while(windows[i+1])i++;
  lengths.push((i-start+1)*.01);
 }
 assert.ok(voice.length/rate>3&&voice.length/rate<5);
 assert.ok(lengths.length>=9&&lengths.length<=11);
 assert.ok(lengths.at(-1)<.75*lengths[0]);
 function peak(lo,hi){
  let maximum=0,at=0;
  for(let f=lo;f<=hi;f+=10){
   let x=0,y=0;
   for(let j=0;j<960;j++){
    const a=2*Math.PI*f*j/rate,v=voice[4800+j]*(1-Math.cos(2*Math.PI*j/960));
    x+=Math.cos(a)*v;y+=Math.sin(a)*v;
   }
   const power=x*x+y*y;if(power>maximum){maximum=power;at=f;}
  }
  return [at,maximum];
 }
 const [fund,p1]=peak(720,1080),[second,p2]=peak(1520,2100),[third,p3]=peak(2300,3150);
 assert.ok(Math.abs(second-2*fund)<=35&&Math.abs(third-3*fund)<=45);
 assert.ok(p2>3*p1&&p3>3*p1);
});

test('a gust does not turn a flushing flock into repeated pairs of loud alarms',()=>{
 const agents=Array.from({length:10},()=>({speciesId:'sanderling',fear:.8,x:15,y:1,z:0,len:.2}));
 const calls=[];
 class Capture extends StudioSound{
  play(kind,point,mat,level){calls.push({kind,level});}
 }
 const mix=new Capture({camera:{position:new Vector3(0,1,0)}});
 mix.birdVoices=new WeakMap();mix.phraseTimes=new Map();mix.nextBird=0;
 for(let t=0;t<60;t+=.25){
  if(t<mix.nextBird)continue;
  const before=calls.length;
  mix.updateBirds({agents,placedLinks:[]},mix.view.camera.position,t,38);
  if(calls.length>before)calls.at(-1).t=t;
 }
 assert.ok(calls.length>=3);
 for(const [i,call] of calls.entries()){
  assert.equal(call.kind,'sanderling/alarm');
  assert.ok(call.level>.04&&call.level<.14);
  if(i)assert.ok(call.t-calls[i-1].t>=8);
 }
 for(let i=0;i<7;i++){
  const samples=synthesize('sanderling/alarm',{},.2,17009+i*7919);
  assert.ok(energy(samples)>.003&&energy(samples)<.018);
 }
});

test('small wings have no sustained pitch at the beat rate and paired tern calls stay soft',()=>{
 const size=.017,speed=2,rate=24000,hz=1.15*Math.sqrt(speed)/size**.86;
 for(let i=0;i<7;i++){
  const seed=17009+7919*i;
  const x=synthesize('flutter',{},size,seed,rate,undefined,0,speed);
  let re=0,im=0;
  for(let j=0;j<x.length;j++){
   const a=2*Math.PI*hz*j/rate;
   re+=x[j]*Math.cos(a);im+=x[j]*Math.sin(a);
  }
  assert.ok(energy(x)>1e-5&&2*(re*re+im*im)/(x.length**2*energy(x))<.08);
  const call=synthesize('royal-tern',{},.45,seed);
  assert.ok(energy(call)>.004&&energy(call)<.024);
 }
});
