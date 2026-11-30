import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Vector3} from 'three';
import {validateLibrary} from '../src/asset-studio/model.js';
import {endWallReturn,makeRoomImpulse,roomResponse} from '../src/asset-studio/room-reverb.js';
import {studioTests} from '../src/asset-studio/workbenches.js';
import {AcousticScene} from '../src/asset-studio/sound-paths.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';

const bench = id => studioTests.find(test => test.id === id);
function authoredView(library) {
  const view = {library,groups:new Map(),camera:{position:new Vector3()},groundSurface:library.materials.find(m=>m.id===library.world.groundMaterialId)};
  for (const i of library.world.instances) {
    const group = new Group();
    group.position.fromArray(i.transform.position);group.scale.fromArray(i.transform.scale);
    group.userData.assetId = i.assetId;
    for (const part of library.assets.find(a=>a.id===i.assetId).parts) {
      const obj = new Group(); obj.userData.partId = part.id; group.add(obj);
    }
    group.updateMatrixWorld(); view.groups.set(i.id,group);
  }
  return view;
}

test('equal strikes follow the four material bars and bronze has a longer audible tail', () => {
  const scene = bench('audio-materials'), view = authoredView(scene.create());
  const cues = scene.auditions.map(a=>a.listen(view));
  assert.deepEqual(cues.map(c=>c.material.id),['cotton','wood','stone','bronze']);
  assert.equal(new Set(cues.map(c=>c.size)).size,1);
  assert.equal(new Set(cues.map(c=>c.level)).size,1);
  const powers = cues.map(c=>{
    const samples = synthesize(c.kind,c.material,c.size,17009);
    const energy = values=>values.reduce((n,v)=>n+v*v,0);
    return energy(samples.subarray(1920))/energy(samples); // Fraction after the first 80 ms at 24 kHz.
  });
  assert.ok(powers[3] > 3*Math.max(...powers.slice(0,3)));
  view.groups.get('bronze').position.y+=1;
  assert.equal(scene.auditions[3].listen(view).point.y,cues[3].point.y+1);
  view.groups.delete('wood'); assert.ok(scene.auditions[1].listen(view).message);
});

test('the five-metre listening seats isolate wall losses in both the authored and live physics scene',async()=>{
  const scene=bench('audio-paths'),view=authoredView(scene.create());
  const physics=await StudioPhysics.create(view.library,'world');
  try{
    for(let i=0;i<180;i++)physics.step();
    for(const sim of [null,physics]){
      const paths=new AcousticScene();
      const results=scene.auditions.slice(0,3).map(a=>{
        const {ear,point}=a.listen(view);view.camera.position.copy(ear);
        paths.sync(view,sim);
        return paths.paths(ear,point);
      });
      assert.ok(results.every(p=>Math.abs(p.direct-Math.hypot(5,.4))<1e-5));
      assert.equal(results[0].transmission,1);
      assert.equal(results[1].transmission,1);
      const loss=-20*Math.log10(.06+.94*results[2].transmission);
      assert.ok(loss>15&&loss<20,`wall loss ${loss} dB`);
      // At the open seat the bell can occlude its own floor return. The wall seats
      // still have audible early arrivals, and no return can precede direct sound.
      assert.ok(results[1].echoes.length>0&&results[2].echoes.length>0);
      assert.ok(results.every(p=>p.echoes.every(e=>e.length>=p.direct)));
    }
  }finally{physics.dispose();}
});
test('coastal listening seats straddle the surf zone and every call is attached to a live resident',()=>{
  const scene=bench('audio-coast'),lib=scene.create(),seed=lib.world.wetlandSeed;
  const land=new Wetland(seed,lib.world.climate), sim=new CoastalFaunaSim(seed);
  sim.spawn(land);
  const view={camera:{position:new Vector3()},garden:{land,fauna:{sim}}};
  const [shore,inland,...calls]=scene.auditions;
  const distance=({ear})=>land.shoreDistance(ear.x,ear.z);
  assert.ok(Math.abs(distance(shore.listen(view)))<15);
  assert.ok(distance(inland.listen(view))>65);
  for(const action of calls){
    const cue=action.listen(view);
    assert.ok(sim.agents.some(a=>a.speciesId===cue.kind&&cue.point.distanceToSquared(a)===0));
    assert.ok(cue.point.distanceTo(cue.ear)<8);
    for(const a of sim.agents)if(a.speciesId===cue.kind)a.alive=false;
    assert.ok(action.listen(view).message);
  }
});

test('enclosed listening rooms share one clear five-metre reference and keep the hallway end-wall slap',async()=>{
  const base=bench('audio-paths'),profiles={};
  assert.equal(base.selectSpace('bad-link').spaceId,'courtyard');
  for(const space of base.spaces.slice(1)){
    const scene=base.selectSpace(space.id),library=validateLibrary(scene.create()),view=authoredView(library);
    const cue=scene.auditions[0].listen(view);
    const profile=profiles[space.id]=roomResponse(scene.roomLayout,library);
    assert.ok(Math.abs(cue.ear.distanceTo(cue.point)-Math.hypot(5,.4))<1e-5);
    const [w,h,d]=profile.size,back=scene.auditions.find(a=>a.label==='Bell · back of room').listen(view).ear;
    for(const p of [cue.ear,cue.point,back])assert.ok(Math.abs(p.x)<w/2&&Math.abs(p.z)<d/2&&p.y>0&&p.y<h);
    assert.equal(cue.material.id,'bronze');
    view.camera.position.copy(cue.ear);
    // Check that both geometry representations hear the same end wall.
    const physics=space.id==='hallway'?await StudioPhysics.create(library,'world'):null;
    try{
      if(physics)physics.step();
      for(const sim of physics?[null,physics]:[null]){
        const tracer=new AcousticScene();tracer.sync(view,sim);
        const path=tracer.paths(cue.ear,cue.point);
        assert.equal(path.transmission,1,space.id);assert.ok(path.echoes.length);
        endWallReturn(tracer,profile,cue.ear,cue.point,path);
        if(physics)assert.ok(path.echoes.some(e=>(e.length-path.direct)/343>.10),'missing distant hallway echo');
      }
    }finally{physics?.dispose();}
    assert.ok(profile.t60[0]>profile.t60[1]&&profile.t60[1]>profile.t60[2]);
  }
  assert.ok(profiles.small.t60[1]<.35);
  assert.ok(profiles.hallway.t60[1]>profiles.small.t60[1]*3);
  assert.ok(profiles.concert.t60[1]>1.35&&profiles.concert.t60[1]<2.15);
  assert.ok(profiles.large.t60[2]>profiles.concert.t60[2]);
});

test('the close bell seat uses the same source and strike half a metre away in every space',()=>{
  const base=bench('audio-paths');
  for(const space of base.spaces){
    const scene={...base,...base.selectSpace(space.id)},view=authoredView(scene.create());
    const reference=scene.auditions[0].listen(view);
    const close=scene.auditions.find(a=>a.label==='Bell · 0.5 m').listen(view);
    assert.ok(Math.abs(close.ear.distanceTo(close.point)-.5)<1e-8);
    assert.ok(close.point.equals(reference.point));
    assert.deepEqual([close.kind,close.level,close.size,close.material],[reference.kind,reference.level,reference.size,reference.material]);
  }
});

test('room response is causal, stereo and bounded, and absorption changes its decay',()=>{
  const s=bench('audio-paths').selectSpace('large'),lib=s.create();
  const response=roomResponse(s.roomLayout,lib);
  const [left,right]=makeRoomImpulse(response,12000);
  const first=Math.round(12000*response.predelay);
  assert.ok(left.subarray(0,first).every(v=>v===0));
  const energy=left.reduce((sum,v)=>sum+v*v,0),correlation=left.reduce((sum,v,i)=>sum+v*right[i],0);
  assert.ok(Math.abs(energy-1)<.001&&Math.abs(correlation)<.15);
  const roof=s.roomLayout.panels.find(p=>p.name==='Ceiling');
  const roofInstance=lib.world.instances.find(i=>i.id===roof.id);
  roofInstance.transform.position[1]+=5;
  assert.ok(roomResponse(s.roomLayout,lib).t60[1]<response.t60[1]*.70);
  roofInstance.transform.position[1]-=5;
  lib.materials.find(m=>m.id==='stone').porosity=.85;
  const treated=roomResponse(s.roomLayout,lib);
  assert.ok(treated.t60[2]<response.t60[2]*.3);
});
