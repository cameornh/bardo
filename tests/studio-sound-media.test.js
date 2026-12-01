import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from 'three';
import {AcousticScene,authoredProxy} from '../src/asset-studio/sound-paths.js';
import {seedLibrary,stamp} from '../src/asset-studio/model.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {earImmersion,worldLayers} from '../src/asset-studio/sound-media.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {PerspectiveCamera} from 'three';

const library=seedLibrary(),palette=new Map(library.materials.map(m=>[m.id,m]));
const pt=(x,y,z=0)=>new Vector3(x,y,z);
function terrain(ground,sea,bed){
 const view={groundSurface:ground,waterMaterial:palette.get('water'),sea,sand:bed,
  library,camera:{position:pt(0,2)},groups:new Map()};
 const scene=new AcousticScene();scene.sync(view,null);return scene;
}
function reciprocal(scene,from,to){
 const a=scene.transport(from,to),b=scene.transport(to,from);
 for(const key of ['seconds','transmission','cutoff'])assert.ok(Math.abs(a[key]-b[key])<1e-7,key);
 assert.equal(a.sourceMedium,b.listenerMedium);assert.equal(a.listenerMedium,b.sourceMedium);return a;
}
test('ear immersion follows the changing water column, including dry shoreline and shallow films',()=>{
 let tide=1;
 const layers=worldLayers({garden:{land:{height:x=>x}},sea:{height:()=>tide},groundSurface:palette.get('sand'),waterMaterial:palette.get('water')});
 assert.equal(earImmersion(layers,pt(3,1)),0);
 assert.ok(earImmersion(layers,pt(0,.5))>.999);
 assert.ok(Math.abs(earImmersion(layers,pt(0,1))-.5)<1e-8);
 assert.equal(earImmersion(layers,pt(0,-.06)),0);
 tide=.02;const thin=earImmersion(layers,pt(0,.01));assert.ok(thin>0&&thin<.15);
 tide=-.1;assert.equal(earImmersion(layers,pt(0,.01)),0);
});

test('swimming at the surface schedules alternating pulls, entry once, and silence when stationary',()=>{
 const view={camera:new PerspectiveCamera(),controls:{target:new Vector3()},sea:{height:()=>0}};
 const events=[],walk=new StudioWalk(view,(p,speed,wet,kind)=>events.push({p,kind}));
 walk.enter();const ahead=new Set(['KeyW']);
 view.camera.position.y=.34;walk.speedY=-1.3;
 for(let i=0;i<360;i++)walk.step(1/120,ahead);
 assert.equal(events.filter(e=>e.kind==='entry').length,1);
 const pulls=events.filter(e=>e.kind==='surface-stroke');
 assert.equal(pulls.length,3);assert.ok(pulls.every(e=>e.p.y>0));
 assert.ok(pulls[0].p.x*pulls[1].p.x<0);
 const count=events.length;for(let i=0;i<240;i++)walk.step(1/120,new Set());
 assert.equal(events.length,count);
 view.camera.position.y=-2;walk.stride=2.28;walk.step(.04,ahead);
 assert.equal(events.at(-1).kind,'submerged-stroke');assert.ok(events.at(-1).p.y< -1);
});

test('swimming displaces water with a softer attack and less high-frequency energy than a water entry',()=>{
 const water=palette.get('water'),render=k=>synthesize(k,water,.20,17009,24000,undefined,0,1.2);
 const energy=a=>a.reduce((n,x)=>n+x*x,0),brightness=a=>a.reduce((n,x,i)=>i?n+(x-a[i-1])**2:n,0)/energy(a);
 const entry=render('splash'),stroke=render('submerged-stroke'),skim=render('surface-stroke');
 for(const clip of [stroke,skim,render('submerged-breaker')]){
  assert.ok(clip.every(Number.isFinite)&&energy(clip)>.1);
  assert.ok(brightness(clip)<brightness(entry)*.22);
  assert.ok(energy(clip.subarray(0,480))/energy(clip)<.002);
 }
 assert.notDeepEqual(stroke,skim);
});
test('the two bell media and both crossing directions have distinct paths and causal mixed transit time',()=>{
 const s=terrain(palette.get('water'),{height:()=>0});
 const above=reciprocal(s,pt(0,2),pt(4,2)),under=reciprocal(s,pt(0,-2),pt(4,-2));
 const mixed=reciprocal(s,pt(0,2),pt(0,-2));
 assert.ok(Math.abs(mixed.seconds-(2/343+2/1480))<1e-8);
 assert.equal(above.transmission,1);assert.ok(under.transmission>.98);
 assert.ok(mixed.transmission<.15&&mixed.cutoff<under.cutoff*.4);
 assert.equal(under.sourceMedium.phase,'liquid');assert.ok(under.seconds<above.seconds*.25);
});
test('cover thickness and editable bulk properties control thunder loss and spectral balance',()=>{
 const measure=(material,depth)=>reciprocal(terrain(material),pt(0,-depth),pt(0,7));
 const sand=measure(palette.get('sand'),2),rock=measure(palette.get('stone'),2);
 const deeper=measure(palette.get('sand'),3),packed=measure({...palette.get('sand'),porosity:.02,moisture:1},2);
 assert.ok(sand.cutoff<rock.cutoff*.45);
 assert.ok(deeper.transmission<sand.transmission&&deeper.cutoff<sand.cutoff);
 assert.ok(packed.cutoff>sand.cutoff&&packed.seconds<sand.seconds);
 assert.ok(rock.seconds<sand.seconds);
 const thunder=synthesize('thunder',{},2,17009);
 assert.ok(thunder.every(Number.isFinite)&&thunder.some(x=>Math.abs(x)>.1));
 assert.deepEqual(thunder,synthesize('thunder',{},2,17009));
});
test('a waterline clipped by a dune and an authored liquid around an air cavity keep their interfaces',()=>{
 const s=terrain(palette.get('sand'),{height:()=>0},{height:x=>2-Math.abs(x)});
 const dune=reciprocal(s,pt(-5,1),pt(5,1));
 assert.ok(dune.transmission<.3);
 const dry=reciprocal(s,pt(0,-1),pt(0,1));assert.equal(dry.listenerMedium.name,'Sand');
 assert.equal(dry.sourceMedium.name,'Sand');
 const box=(mode,size)=>stamp('box',mode,[0,4,0],size,'water');
 s.objects=[authoredProxy([box('add',[3,1,1]),box('subtract',[1,.5,.5])],new Matrix4(),palette)];
 const cavity=reciprocal(s,pt(-2,4),pt(2,4));
 assert.equal(cavity.listenerMedium.name,'Water');
 assert.ok(Math.abs(cavity.seconds-2/1480-2/343)<1e-7);
 assert.ok(cavity.transmission<.05);
});
test('deposited liquid occupies only its actual depth above the edited solid bed',()=>{
 const scene=new AcousticScene(),water=palette.get('water'),sand=palette.get('sand');
 const view={groundSurface:palette.get('stone'),library,groups:new Map(),camera:{position:pt(0,.3)}};
 const sim={cuts:{offset:()=>-.4,nodes:new Map()},matter:{beds:new Map([
  ['sand',{material:sand,liquid:false,sample:()=>.6}],
  ['water',{material:water,liquid:true,sample:()=>.4}]
 ])}};
 scene.sync(view,sim);
 const mixed=reciprocal(scene,pt(0,.9),pt(0,-.6));
 const speed=m=>scene.profile(m).speed;
 assert.ok(Math.abs(mixed.seconds-(.3/343+.4/speed(water)+.6/speed(sand)+.2/speed(view.groundSurface)))<1e-8);
 assert.equal(scene.underwater,true);
});

test('the live physics bell auditions use the same source and listener media as the staged bells',async()=>{
 const {listeningTests}=await import('../src/asset-studio/listening-tests.js');
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const test=listeningTests.find(t=>t.id==='audio-media').selectSpace('water');
 const lib=test.create(),physics=await StudioPhysics.create(lib,'world'),scene=new AcousticScene();
 const view={groundSurface:palette.get('water'),waterMaterial:palette.get('water'),sea:{height:()=>0},
  library:lib,groups:new Map(),camera:{position:pt(0,1)}};
 try{
  physics.step();scene.sync(view,physics);
  const mixed=reciprocal(scene,pt(5,1.5,2),pt(.415,-1.79,2));
  assert.equal(mixed.listenerMedium.name,'Air');assert.equal(mixed.sourceMedium.name,'Water');
  assert.ok(mixed.transmission<.05&&mixed.transmission>.015);
 }finally{physics.dispose();}
});
