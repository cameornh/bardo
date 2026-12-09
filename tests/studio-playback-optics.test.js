import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Matrix4,Color} from 'three';
import {wildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {advanceIsland} from '../src/asset-studio/island-clock.js';
import {PolishedView} from '../src/asset-studio/polished-view.js';
import {opticStrokes} from '../src/asset-studio/optic-strokes.js';
import {bounceSites} from '../src/asset-studio/optic-bounce.js';
import {polishedShape,transformedOptic} from '../src/asset-studio/polished-shapes.js';
import {polishedShell} from '../src/asset-studio/polished-shell.js';
import {poolMap,projectPool} from '../src/asset-studio/pool-bounce.js';
import {surfaceRayBench,bounceBench,indirectBench,surfaceBounceBench} from '../src/asset-studio/studio-equipment.js';
import {validateLibrary} from '../src/asset-studio/model.js';

test('wildlife viewpoint clears live tide without changing the animal',()=>{
 const a={guild:'ghostCrabs',x:0,y:.12,z:0,yaw:0,len:.05};
 const shot=wildlifeView([a],{height:()=>.1},{target:[0,0,0]},false,false,.45);
 assert.ok(shot.position[1]>=1);
 assert.equal(a.y,.12);
});

test('ecology and animal motion stay paired through stalled draws and wind backpressure',()=>{
 const runner={active:true,queued:0},clock={animalSteps:0,wildlifeStride:8};
 let food=0,motion=0;
 const p={islandClock:clock,stand:{windRunner:runner},accumulator:0,advance:t=>t};
 const garden={land:{},calendarHours:null,ecology:{advanceRealSeconds:t=>food+=t},
  fauna:{sim:{agents:[],stimuli:{setPlayer(){}}},advance(l,c,w,s,t){assert.equal(t,1/15);motion+=t;assert.equal(food,motion);}}};
 for(let i=0;i<10;i++)advanceIsland(p,{garden},{},.2);
 assert.ok(Math.abs(food-2)<1e-8);
 runner.queued=36;
 assert.equal(advanceIsland(p,{garden},{},.2),0);
 garden.calendarHours=2;runner.queued=0;
 garden.fauna.advance=()=>{};
 advanceIsland(p,{garden},{},.2);
 assert.ok(Math.abs(food-2)<1e-8);
});

test('glass and mirror coverage is stable, bounded and distributed over all faces',()=>{
 const lib=surfaceRayBench();
 validateLibrary(lib);validateLibrary(bounceBench());
 for(const a of lib.assets.filter(a=>/^equipment-(silver-mirror|optical-glass)/.test(a.id))){
  const shape=polishedShape(a.parts[0].stamps),shell=polishedShell(shape),g=opticStrokes(shell);
  assert.ok(g.instanceCount>=320 && g.instanceCount<=6000);
  const {center,surfaceNormal}=g.attributes;
  assert.deepEqual(center.array,opticStrokes(shell).attributes.center.array);
  const faces=new Set();
  for(let i=0;i<g.instanceCount;i++){
   const v=new Vector3().fromBufferAttribute(center,i).sub(shape.center);
   const n=new Vector3().fromBufferAttribute(surfaceNormal,i);
   assert.ok(Math.abs(n.length()-1)<1e-5);
   faces.add((v.x>0)*4+(v.y>0)*2+(v.z>0));
   if(a.id.endsWith('ball'))assert.ok(Math.abs(v.length()-.45)<.002);
  }
  assert.equal(faces.size,8);
 }
});

test('a reflected beam lights the first receiver and a blocker stops it',()=>{
 const make=(x,y,z,optic=false)=>{
  const shape=polishedShape([{shape:'box',mode:'add',position:[0,0,0],size:[.5,.5,.06]}]);
  const m=new Matrix4().makeRotationX(optic?-Math.PI/4:0).setPosition(x,y,z);
  return {...transformedOptic(shape,m),object:{},optic,radius:.7,center:new Vector3(x,y,z),material:{metallic:+optic,roughness:.04,color:'#ffffff'}};
 };
 const mirror=make(0,2,0,true),target=make(0,1,0);
 const source=[{position:new Vector3(0,2,-2),direction:new Vector3(0,0,1),limit:.9,range2:10,color:new Color(1,0,0)}];
 target.shape.primitives[0].size.z=.3;
 const spots=bounceSites([mirror,target],source).filter(s=>s.focus);
 assert.equal(spots.length,1);
 assert.equal(spots[0].color.g,0);
 assert.ok(Math.abs(spots[0].point.y-1.5)<.001);
 assert.equal(bounceSites([mirror,target,make(0,2,-1)],source).filter(s=>s.focus).length,0);
});


function study(pool){
 const lib=indirectBench(pool);
 validateLibrary(lib);
 return lib.world.instances.map(i=>{
  const a=lib.assets.find(a=>a.id===i.assetId);
  const shape=polishedShape(a.parts[0].stamps);
  const center=new Vector3(...i.transform.position);
  return {...transformedOptic(shape,new Matrix4().setPosition(center)),object:{},center,
   radius:shape.size.length(),material:lib.materials.find(m=>m.id===a.id)};
 });
}
const sun=new Vector3(-.13,.82,1).normalize();
test('matte study gathers light from both painted panels without an emitter or mirror',()=>{
 const panels=study(false);
 const sites=bounceSites(panels,[{direction:sun.clone().negate(),color:new Color(1,1,1)}]);
 assert.ok(sites.some(s=>s.axis.y>.9&&s.color.r>s.color.b*4));
 assert.ok(sites.some(s=>s.axis.y>.9&&s.color.b>s.color.r*4));
 assert.equal(bounceSites(panels,[]).length,0);
});

test('pool light follows moving slopes, requires incident light and respects an upstream blocker',()=>{
 const solids=study(true),map=poolMap(),sea={seaLevel:0,height:()=>0};
 const plane=projectPool(map,sea,solids,sun);
 assert.ok(Math.abs(plane.y-1.54)<.001);
 const flat=map.flux.slice(),peak=Math.max(...flat);
 assert.ok(peak>0);
 sea.height=(x,z)=>.014*Math.cos(x*7+z*3);
 projectPool(map,sea,solids,sun);
 assert.ok(Math.max(...map.flux)>peak*1.5);
 const blocker=transformedOptic(polishedShape([{shape:'box',mode:'add',position:[0,0,0],size:[5,.05,5]}]),new Matrix4().makeTranslation(0,.12,0));
 blocker.center=new Vector3(0,.12,0);
 projectPool(map,sea,[...solids,blocker],sun);
 assert.equal(Math.max(...map.flux),0);
 assert.equal(projectPool(map,sea,solids,sun.clone().negate()),undefined);
 map.texture.dispose();
});

test('fading optical strokes have continuous depth coverage across repeated mode changes',()=>{
 const view={uniforms:{},oceanView:{uniforms:{}},opticalParts:[]};
 const renderer=new PolishedView(view,'','void main(){}');
 renderer.begin();
 const shape=polishedShape([{shape:'sphere',mode:'add',position:[0,.45,0],size:[.45,.45,.45]}]);
 const mesh=renderer.mesh(shape,{});
 view.opticalParts.push(mesh);
 const shell=mesh.geometry;
 for(let i=0;i<2;i++){
  renderer.setMode('strokes');
  const backing=mesh.children.find(child=>child.geometry===shell);
  assert.ok(backing.visible&&backing.material.depthWrite&&!backing.material.transparent);
  assert.ok(mesh.material.transparent&&!mesh.material.depthWrite);
  renderer.setMode('shell');
  assert.equal(backing.visible,false);
  assert.equal(mesh.geometry,shell);
 }
 renderer.dispose();
});

test('water bounce study combines an inclined slab, curved wall and cutout over one pool',()=>{
 const lib=surfaceBounceBench();
 validateLibrary(lib);
 assert.equal(lib.world.groundMaterialId,'water');
 const slab=lib.world.instances.find(i=>i.id==='canopy');
 assert.ok(Math.abs(slab.transform.rotation[2])>10);
 const receivers=lib.world.instances.map(i=>lib.assets.find(a=>a.id===i.assetId).parts[0]);
 assert.ok(receivers.every(p=>p.physics.fixed));
 assert.ok(receivers.some(p=>p.stamps[0].shape==='sphere'));
 assert.ok(receivers.some(p=>p.stamps.some(s=>s.mode==='subtract')));
});
