import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {Worker as Thread} from 'node:worker_threads';
import {Ray,Triangle,Vector3} from 'three';
import {BirdCalls} from '../src/asset-studio/bird-gape.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';
import {SoundPreparation} from '../src/asset-studio/sound-preparation.js';
import {callPhrases,callVariants,synthesize} from '../src/asset-studio/sound-synthesis.js';
import {cachedBoundary,shoreIntersections} from '../src/asset-studio/sound-props.js';
import {sampledLoft} from '../src/asset-studio/island-shore/carved-solid.js';
import {BoundaryChords} from '../src/asset-studio/island-shore/section-rays.js';
import {course,sceneAt,v} from './studio-opening-fixture.js';

const rate=24000;
const ctx={currentTime:0,createBuffer(channels,count,sampleRate){
 const pcm=new Float32Array(count);
 return {sampleRate,duration:count/sampleRate,copyToChannel:data=>pcm.set(data),getChannelData:()=>pcm};
}};
const ear=v(0,2,0),flock={agents:[],placedLinks:[{x:3,y:2,z:0,speciesId:'royal-tern'}]};
function prepare(t,Worker){
 const before=globalThis.Worker;
 globalThis.Worker=Worker;
 const prep=new SoundPreparation(rate);
 t.after(()=>{
  prep.dispose();
  if(before)globalThis.Worker=before;
  else delete globalThis.Worker;
 });
 return prep;
}

// Run the production worker module with structured cloning and transfer.
class Bridge {
 constructor(url){
  this.thread=new Thread(`
   const {parentPort,workerData}=require('node:worker_threads');
   globalThis.self={postMessage:(data,list)=>parentPort.postMessage(data,list)};
   import(workerData).then(()=>parentPort.on('message',data=>self.onmessage({data})));
  `,{eval:true,workerData:url.href});
  this.thread.on('message',data=>this.onmessage({data}));
 }
 postMessage(msg){this.thread.postMessage(msg);}
 terminate(){void this.thread.terminate();}
}
async function finished(prep){
 const thread=prep.worker.thread;
 while(prep.pending)await once(thread,'message');
 assert.ok(!prep.failed);
}

test('prepared voices match all signal variants, including short notes and paused bill poses',async t=>{
 const prep=prepare(t,Bridge),sound=new StudioSound({},null,true);
 sound.ctx=ctx;sound.preparation=prep;
 prep.survey([],v(100,0,0),flock);
 assert.ok(!prep.worker);
 prep.survey([],ear,flock);
 // Playback cannot wait for module load or the next batch.
 const first=sound.buffer('laughing-gull',{},.39,2);
 await finished(prep);
 assert.equal(prep.phrases.size,callPhrases.length);
 const seen=new Set();
 for(const kind of callPhrases)for(let i=0;i<callVariants;i++){
  const data=synthesize(kind,{},.38,17009+i*7919,rate);
  const buffer=sound.buffer(kind,{},.39,i);
  assert.deepEqual(buffer.getChannelData(0),data);
  assert.equal(sound.buffer(kind,{},.24,i),buffer);
  seen.add(buffer);
 }
 assert.equal(seen.size,70);
 assert.deepEqual(first.getChannelData(0),sound.buffer('laughing-gull',{},.24,2).getChannelData(0));
 assert.equal(sound.cache.size,1);
 const calls=new BirdCalls(),a={},b={},clock={currentTime:0};
 const sample=sound.buffer('sanderling',{},.22,0);
 calls.start(a,sample,clock,0);
 const uncached=new StudioSound({});uncached.ctx=ctx;
 calls.start(b,uncached.buffer('sanderling',{},.22,0),clock,0);
 for(const time of [.03,.03,.09,.15,.24]){
  clock.currentTime=time;calls.sample();
  assert.equal(calls.gape(a),calls.gape(b));
  assert.equal(calls.gape(a)>.3,time===.03||time===.15);
 }
 assert.equal(calls.active.size,0);
 assert.notEqual(sound.buffer('sanderling',{density:500},.22,0),sample);
});

test('transferred stone indices give the same paths before and after a pose change',async t=>{
 const prep=prepare(t,Bridge),e=course(),s=sceneAt([e]);
 const a=v(0,2,-3),b=v(0,2,3),row=s.shore[0].rows[0];
 prep.survey(s.shore,ear);
 assert.equal(cachedBoundary(row),undefined);
 await finished(prep);
 const index=cachedBoundary(row);
 assert.ok(index instanceof BoundaryChords);
 const reference=sceneAt([course()]);
 assert.deepEqual(s.transport(a,b),reference.transport(a,b));
 assert.deepEqual(s.hit(a,v(0,0,1),6),reference.hit(a,v(0,0,1),6));
 const moved=sceneAt([{...course(Math.PI/2),carving:e.carving,planes:e.planes}]);
 assert.equal(moved.spans(a,b).length,0);
 assert.equal(cachedBoundary(moved.shore[0].rows[0]),index);
 const cut=sceneAt([{...e,planes:[...e.planes,[0,1,0,0,1]]}]);
 const clipped=cut.shore[0].rows[0];
 assert.equal(cachedBoundary(clipped),undefined);
 prep.survey(cut.shore,ear);
 await finished(prep);
 assert.ok(cachedBoundary(clipped));
 assert.equal(cut.spans(a,b).length,1);
});

test('one bounded batch, no stale writes after synchronous use, cancellation or failure',t=>{
 const workers=[];
 class Delayed {
  constructor(){workers.push(this);}
  postMessage(data){this.data=data;}
  terminate(){this.terminated=true;}
 }
 const prep=prepare(t,Delayed);
 const rows=Array.from({length:27},(_,i)=>({...course(),cx:i*.4}));
 const s=sceneAt(rows),ref=s.shore[0].rows[0];
 prep.begin({camera:{position:ear},garden:{props:{tiles:new Map([[0,{
  groups:[{outcrop:true,indices:rows.map((_,i)=>i)}],ellipsoids:rows
 }]])}}});
 prep.survey(s.shore,ear,flock);
 const [worker]=workers;
 assert.equal(workers.length,1);
 assert.equal(worker.data.sections.length,16);
 assert.equal(worker.data.sections[0].carving,ref.carving);
 const spans=[];
 shoreIntersections(s.shore,v(0,2,-3),v(0,0,1),6,spans);
 assert.ok(spans.length>=2);
 const direct=cachedBoundary(ref);
 worker.onmessage({data:{index:0,query:{}}});
 assert.equal(cachedBoundary(ref),direct);
 prep.dispose();
 assert.ok(worker.terminated);
 worker.onmessage({data:{kind:'royal-tern',samples:[new Float32Array(2)]}});
 assert.equal(prep.phrases.size,0);
 const next=new SoundPreparation(rate);
 next.survey([],ear,flock);
 workers[1].onerror();
 assert.ok(workers[1].terminated);
 next.survey([],ear,flock);
 assert.equal(workers.length,2);
 const sound=new StudioSound({});sound.ctx=ctx;sound.preparation=next;
 assert.deepEqual(sound.buffer('royal-tern',{},.42,0).getChannelData(0),synthesize('royal-tern',{},.42,17009,rate));
 next.dispose();
});

// Vary listening start across a complete frame interval at each cadence.
// Count distinct openings above 30% of full gape. One frame may catch
// both calls without showing an intervening closed bill.
function countOpenings(sound,kind,fps){
 const counts=[0,0,0,0];
 for(let i=0;i<callVariants;i++){
  const buffer=sound.buffer(kind,{},.22,i);
  for(let f=0;f<100;f++){
   const calls=new BirdCalls(),bird={},clock={currentTime:0};
   calls.start(bird,buffer,clock,0);
   let wasOpen=false,n=0;
   for(let k=0;k<fps*(buffer.duration+.05)+1;k++){
    clock.currentTime=(k+f/100)/fps;calls.sample();
    const open=calls.gape(bird)>.3;
    if(open&&!wasOpen)n++;
    wasOpen=open;
   }
   counts[n]++;
   assert.equal(calls.active.size,0);
  }
 }
 return counts;
}

test('brief sanderling notes follow the audio clock through sparse display sampling',()=>{
 const sound=new StudioSound({});sound.ctx=ctx;
 const n=100*callVariants;
 for(const hz of [30,60]){
  assert.deepEqual(countOpenings(sound,'sanderling',hz),[0,0,n,0]);
  assert.deepEqual(countOpenings(sound,'sanderling/alarm',hz),[0,0,0,n]);
 }
 assert.deepEqual(countOpenings(sound,'sanderling',20),[0,0,n,0]);
 // Below this cadence separate openings can merge into one frame.
 assert.ok(countOpenings(sound,'sanderling/alarm',20)[3]<n);
 assert.ok(countOpenings(sound,'sanderling',15)[2]<n);
 assert.ok(countOpenings(sound,'sanderling',10)[0]>0);
});

// Independent full triangle walk. No cell bounds, visibility culling or
// triangle ordering assumptions. Use oblique rays away from shared edges.
function allHits(mesh,ray){
 const pos=mesh.attributes.position.array,idx=mesh.index.array;
 const tri=new Triangle(),p=new Vector3(),hits=[];
 for(let i=0;i<idx.length;i+=3){
  tri.a.fromArray(pos,3*idx[i]);tri.b.fromArray(pos,3*idx[i+1]);tri.c.fromArray(pos,3*idx[i+2]);
  if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,p))hits.push(p.sub(ray.origin).dot(ray.direction)/ray.direction.lengthSq());
 }
 return hits.sort((a,b)=>a-b);
}
test('unshaded openings and cuts retain all mesh crossings in the spatial index',()=>{
 const crown=course().carving;
 for(const [desc,planes] of [[crown,[]],[crown,[[1,0,0,.32,1]]],
  [{type:'story',role:1,seed:510,angle:.064,register:'coil'},[]],
  [{type:'story',role:2,seed:172,angle:-.11,register:'armour'},[]],
  [{type:'neck',seed:381,angle:.17},[]]]){
  const shaded=sampledLoft(desc,planes),bare=sampledLoft(desc,planes,false);
  assert.deepEqual(shaded.attributes.position.array,bare.attributes.position.array);
  assert.deepEqual(shaded.index.array,bare.index.array);
  if(!planes.length)assert.equal(bare.attributes.normal,undefined);
  const index=new BoundaryChords(bare);
  for(let i=0;i<64;i++){
   const x=i*2.43+.019,d=v(Math.sin(x),Math.cos(x),.111*Math.cos(i*6.7)).multiplyScalar(.35+.04*i);
   const o=v(.76*Math.cos(x)*Math.sin(i*3),-.76*Math.sin(x)*Math.sin(i*3),.816*Math.sin(i*1.7)+.011);
   const ray=new Ray(o.addScaledVector(d,-6),d);
   const hits=allHits(shaded,ray);
   const result=index.intervals(ray,12).flatMap(s=>[s.a,s.b]);
   assert.equal(result.length,hits.length,desc.type+' '+i);
   hits.forEach((h,j)=>assert.ok(Math.abs(h-result[j])<1e-8));
  }
 }
});
