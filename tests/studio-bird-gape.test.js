import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {BirdCalls} from '../src/asset-studio/bird-gape.js';
import {renderShorebird} from '../src/asset-studio/shorebird-form.js';
import {PaintedView} from '../src/asset-studio/painted-view.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';

function phrase(kind,variant=0){
 const rate=24000,data=synthesize(kind,{},.4,17009+variant*7919,rate);
 return {sampleRate:rate,duration:data.length/rate,getChannelData:()=>data};
}
function countNotes(kind,variant){
 const audio=phrase(kind,variant),clock={currentTime:0},calls=new BirdCalls(),bird={};
 calls.start(bird,audio,clock,0);
 let wasOpen=false,notes=0;
 for(;clock.currentTime<audio.duration+.05;clock.currentTime+=.003){
  calls.sample();
  const open=calls.gape(bird)>.3;
  if(open&&!wasOpen)notes++;
  wasOpen=open;
 }
 assert.equal(calls.active.size,0);
 return notes;
}

test('bill opens once per voiced note, including each randomized gull laugh and chick call',()=>{
 for(const [name,count] of [['sanderling',2],['sanderling/alarm',3],['royal-tern',2],['royal-tern/return',2],
  ['royal-tern/beg',2],['laughing-gull/alarm',3],['laughing-gull/beg',2],['laughing-gull/defend',2]]){
  assert.equal(countNotes(name),count,name);
 }
 for(let v=0;v<7;v++)assert.ok([9,10,11].includes(countNotes('laughing-gull',v)));
});

test('only the caller moves, the audio clock holds the pose and an old voice cannot cancel a new one',()=>{
 const audio=phrase('sanderling'),clock={currentTime:1.032},calls=new BirdCalls(),bird={};
 const end=calls.start(bird,audio,clock,1);
 calls.sample();
 assert.ok(calls.gape(bird)>.8);assert.equal(calls.gape({}),0);
 const revision=calls.revision;
 calls.sample();assert.equal(calls.revision,revision);
 clock.currentTime=1.09;calls.sample();assert.equal(calls.gape(bird),0);
 clock.currentTime=1.156;calls.sample();assert.ok(calls.gape(bird)>.65);
 const next=calls.start(bird,audio,clock,1.124);
 end();calls.sample();assert.ok(calls.gape(bird)>.8);
 next();assert.equal(calls.gape(bird),0);
});

test('rejected audio never opens a bill',()=>{
 const calls=new BirdCalls(),sound=new StudioSound({birdCalls:calls});
 sound.phraseTimes=new Map();sound.birdVoices=new WeakMap();
 const gull={speciesId:'laughing-gull',state:'loafing',x:1,y:0,z:0,len:.39};
 sound.updateBirds({agents:[gull],placedLinks:[]},new Vector3(),0,0);
 assert.equal(calls.active.size,0);
});

test('live shorebird mandibles separate in the head frame without moving the body',()=>{
 const tools={ellipsoid:(out,...args)=>out.push(args),span(){},segment(){},foot(){},primaries(){}};
 for(const speciesId of ['laughing-gull','sanderling','royal-tern']){
  const a=Object.freeze({speciesId,x:0,y:0,z:0,yaw:.4,headYaw:.6,len:.4});
  const draw=gape=>{
   const out=[];renderShorebird(a,out,tools,1,false,false,0,a,gape);return out;
  };
  const closed=draw(0),open=draw(1);
  assert.deepEqual(open.slice(0,4),closed.slice(0,4));
  const bill=open.filter(row=>row.at(-1)===.24||row.at(-1)===.26);
  assert.equal(bill.length,4);
  assert.ok(bill[1][1]-bill[3][1]>.012* a.len);
  assert.ok(Math.abs(bill[3][5]/bill[3][3]-Math.tan(1))<1e-6);
  assert.deepEqual(draw(0),closed);
 }
});

test('placed bill follows its hinge and leaves the editable mark unchanged',()=>{
 const calls=new BirdCalls(),clock={currentTime:.12},link={id:'a',isPlaced:true};
 const paint=new PaintedView({},''),obj=new Group(),parent=new Group();parent.add(obj);
 parent.userData.assetId='tern';obj.userData.partId='head';
 const mark={kind:'ribbon',id:'bill',root:[0,0,0],axis:[0,0,1],up:[0,1,0],length:.12,width:.22,
  bias:1,curl:0,taper:.7,materialId:'orange'};
 const row={mark,angle:.13,owner:obj},part={id:'head',stamps:[],marks:[mark]},asset={id:'tern',fauna:{speciesId:'royal-tern'},parts:[part]};
 const view={birdCalls:calls,mode:'world',groups:new Map([['a',parent]]),library:{assets:[asset],
  materials:[{id:'orange',color:'#ff9220',roughness:.3,metallic:0,opacity:1,emission:0}]}};
 const sim={paintedHinges:{parts:new Map([['a:head',[row]]])}};
 paint.rebuild(view,sim);
 const g=paint.batches[0].sweep;assert.equal(g.instanceCount,1);
 const stop=calls.start(link,phrase('royal-tern'),clock,0);
 calls.sample();paint.update(view,sim);
 assert.equal(g.instanceCount,2);
 assert.ok(g.attributes.swing.array[0]>.13&&g.attributes.swing.array[1]<-.18);
 stop();paint.update(view,sim);
 assert.equal(g.instanceCount,1);assert.equal(row.angle,.13);assert.equal(part.marks.length,1);
 paint.clear();
});
