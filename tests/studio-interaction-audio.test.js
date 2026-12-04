import {WindSea} from '../src/asset-studio/ocean.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {coastalContacts} from './studio-interaction-fixture.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {motionSound,handlingSound} from '../src/asset-studio/sound-contacts.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {seedLibrary,asset,part,stamp,transform} from '../src/asset-studio/model.js';

test('real glass lenses strike one another and the coastal heightfield; ejected sand and water sound on returning',async()=>{
 const events=await coastalContacts();
 for(const [name,e] of Object.entries(events)){
  assert.ok(e,name);assert.ok(e.level>.08&&e.level<=1&&Number.isFinite(e.point.y),name);
 }
 const {landing,clink,sandLaunch,sandReturn,waterLaunch,waterReturn}=events;
 assert.ok(landing.t<clink.t&&landing.size>8*clink.size);
 assert.ok(sandReturn.t>sandLaunch.t+.08&&waterReturn.t>waterLaunch.t+.08);
 const struck=e=>synthesize(e.kind,e.material,e.size,17009,24000,e.other,0,e.speed);
 const energy=x=>x.reduce((s,v)=>s+v*v,0);
 const tail=e=>{const a=struck(e);return energy(a.subarray(1920))/energy(a);};
 assert.ok(tail(clink)>.04&&tail(clink)>2*tail(landing),'glass rings on glass; loose sand damps it');
 assert.notDeepEqual(struck(waterLaunch),struck(waterReturn));
});

test('sliding has sustained contact sound and stops when motion ceases',async()=>{
 const lib=seedLibrary(),a=asset('slider');
 a.parts=[part('Body',[stamp('box','add',[0,.16,0],[.32,.16,.32],'wood')])];
 lib.assets=[a];lib.world.groundMaterialId='stone';lib.world.instances=[{id:'block',assetId:a.id,transform:transform()}];lib.world.wind={speed:0,heading:0};
 const sim=await StudioPhysics.create(lib,'world',a.id),events=[];
 try{
  sim.setImpactListener(e=>events.push(e));
  for(let i=0;i<80;i++)sim.step();
  events.length=0;const body=[...sim.bodies.values()][0].body;
  body.setLinvel({x:3,y:0,z:0},true);
  for(let i=0;i<230;i++)sim.step();
  assert.ok(events.filter(e=>e.kind==='scrape').length>=2);
  const n=events.length;for(let i=0;i<120;i++)sim.step();
  assert.equal(events.length,n);
 }finally{sim.dispose();}
});

test('excitation scales with moving mass and speed; distinct nearby materials survive a simultaneous shower',()=>{
 const mat={id:'a'},other={id:'b'},p=new Vector3(),event=(m,s)=>motionSound(p,mat,other,.3,m,s);
 assert.ok(event(1,.4).level<event(1,2).level&&event(1,2).level<event(5,2).level);
 assert.equal(event(4,0),null);
 class Capture extends StudioSound{get active(){return true;}}
 const sound=new Capture({camera:{position:p}});
 for(let i=0;i<180;i++)sound.report({...event(.01,2),point:{x:18+i%6*.1,y:0,z:0}});
 sound.report(event(1,3));sound.report({...event(4,2),material:other,kind:'scrape'});
 assert.ok(sound.pending.length<=4&&sound.pending.some(e=>e.kind==='scrape')&&sound.pending.some(e=>e.point.x===0&&e.kind==='impact'));
});

test('loose coastal props report their material and arrival speed only on landing',()=>{
 const g={x:2,z:3,baseH:0,r:.35,mass:1.8,itemIndices:[0]};
 const prop={g,tile:{items:[{materialId:'driftwood'}]},key:'log',dx:0,dy:1,dz:0,
  vx:0,vy:0,vz:0,pitch:0,roll:0,vPitch:0,vRoll:0};
 const events=[],scene={dynamicGroups:new Map([[prop.key,prop]]),settledEdits:new Map(),
  _savePose(){},_placeWrack(){},_applyGroupTransform(){},onLand(...event){events.push(event);}};
 const step=()=>CoastalPropsView.prototype.stepDynamic.call(scene,1/60,{height:()=>0});
 for(let i=0;i<180;i++)step();
 const [material,point,radius,mass,speed]=events[0];
 assert.equal(material,'driftwood');assert.equal(radius,g.r);assert.equal(mass,g.mass);
 assert.ok(speed>4&&speed<5&&point.y<.01&&prop.sleeping);
 const count=events.length;for(let i=0;i<120;i++)step();assert.equal(events.length,count);
});

test('a scoop makes subdued handling sounds and a single grouped sea return',()=>{
 const water={phase:'liquid',density:1000,id:'water',viscosity:.001},p=new Vector3();
 class Capture extends StudioSound{get active(){return true;}}
 const sound=new Capture({camera:{position:p},waterMaterial:water});
 const sea=new WindSea();
 sea.lift(0,0,.45);
 for(let i=0;i<2;i++)sea.moveLift(new Vector3(0,1,0));
 sea.release();
 let hits=0;
 for(let i=0;i<90;i++)sea.advance(1/60,undefined,(d,v,bed)=>{
  if(bed===false){hits++;sound.authoredDrop(d,v,bed);}
 });
 assert.equal(hits,10);
 assert.equal(sound.pending.length,1);
 const pickup=handlingSound('pickup',p,water,.45,180),release=handlingSound('release',p,water,.45,180);
 assert.ok(release.level>0&&release.level<pickup.level&&pickup.level<sound.pending[0].level);
 const energy=(kind,mat)=>synthesize(kind,mat,.45,321).reduce((sum,v)=>sum+v*v,0);
 const sand=moisture=>({phase:'granular',moisture});
 assert.ok(energy('release',water)<energy('pickup',water));
 assert.ok(energy('impact',sand(1))<energy('impact',sand(.5))&&energy('impact',sand(.5))<energy('impact',sand(0)));
});
