import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {shoreSketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {setCrabStage} from '../src/asset-studio/crab-development.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';

function survey(growth=1){
 const clock={visualSeconds:0,paused:false},camera=new PerspectiveCamera(48,1.3,.03,100);
 const view={scene:new Scene(),uniforms:{},liveStudio:true,islandShore:{},sketchWildlife:true,studioClock:clock};
 const fauna=new CoastalFaunaView(view,''),land={height:()=>0,frictionAt:()=>.74};
 const s=shoreSketchById.get('eyed-crab');
 const a={id:5,speciesId:s.id,clubbed:s.clubbed,guild:s.guild,densityKgM3:s.densityKgM3,
  len:s.length,width:s.width*s.length,height:s.height*s.length,color:s.color,x:0,z:0,yaw:0,
  bedY:0,homeX:0,homeZ:0,phase:0,gait:0,visibility:1,emerged:true,fear:0,energy:1};
 setCrabStage(a,growth);
 a.y=.5*a.height*a.sizeScale;
 driveWalker(a,0,{land,time:0,seaLevel:-1});
 Object.assign(fauna.sim,{land,agents:[a]});
 // Exercise the view and its real instance buffers with the world stopped.
 function render(x,y,z,dt=1/60){
  camera.position.set(x,y,z);
  if(!clock.paused)clock.visualSeconds+=dt;
  fauna.update(land,camera,null,null,0,null,null,null,true);
  const {core,axisFrame}=fauna.skinBuffers,eyes=[],rims=[];
  for(let i=0;i<fauna.geometry.instanceCount*4;i+=4){
   if(core[i+3]===-.5)rims.push([...core.slice(i,i+3)]);
   if(core[i+3]!==-3.375)continue;
   const u=axisFrame[i],v=axisFrame[i+1],side=core[i+2];
   const pupil=new Vector3(u,0,v).multiplyScalar(core[i]+.19);
   pupil.add(new Vector3(-side*v,core[i+1]+.13,side*u));
   const origin=new Vector3().fromArray(fauna.skinBuffers.center,i/4*3);
   eyes.push({pupil:pupil.normalize(),error:pupil.angleTo(camera.position.clone().sub(origin))});
  }
  assert.equal(rims.length,2);
  assert.equal(eyes.length,2);
  return {eyes,rims};
 }
 return {render,a,clock,view,land,fauna};
}

test('Orbit turns both pupils through a sweep, with fixed rims and an unchanged live pose',()=>{
 for(const stage of [.2,1]){
  const {render,a,fauna,view,clock}=survey(stage);
  const before=JSON.stringify(a);
  const first=render(.38,.19,-.2);
  const left=render(.38,.19,-.2,.65);
  assert.ok(left.eyes.every(e=>e.error<.05&&e.pupil.z<-.3));
  clock.paused=true;
  assert.deepEqual(render(.38,.19,.2).eyes.map(e=>e.pupil),left.eyes.map(e=>e.pupil));
  clock.paused=false;
  const mid=render(.38,.19,.2);
  const right=render(.38,.19,.2,.65);
  assert.ok(right.eyes.every(e=>e.error<.05&&e.pupil.z>.3));
  assert.ok(mid.eyes.every((e,i)=>left.eyes[i].pupil.z<e.pupil.z&&e.pupil.z<right.eyes[i].pupil.z));
  assert.deepEqual(first.rims,right.rims);
  assert.equal(JSON.stringify(a),before);
  assert.equal(fauna.sim.stimuli.player??null,null);
  view.firstPerson=true;
  assert.deepEqual(render(.38,.19,-.2),first);
 }
});

test('orbit fixation respects physical walls, the displayed bed, range and stronger animal cues',()=>{
 const {render,land,fauna,a}=survey();
 const wall={x:.2,y:.3,z:0,hx:.01,hy:.3,hz:1,id:42,handle:751,
  axes:[1,0,0,0,1,0,0,0,1],g:{box:[.01,.3,1]}};
 setBarriers(land,{version:1,parts:[wall]});
 const neutral=render(.4,.15,.26);
 assert.deepEqual(render(.4,.15,.26,.45),neutral);
 setBarriers(land,{version:2,parts:[]});
 a.attention={kind:'animal',score:.9};
 assert.deepEqual(render(.4,.15,.26,.45),neutral);
 a.attention=null;
 assert.deepEqual(render(4,.15,.26,.45).eyes.map(e=>e.pupil),neutral.eyes.map(e=>e.pupil));
 // The visible sand can be lower than the coarse physical bed.
 let dune=false;
 fauna.groundContact={land,height:x=>dune&&x>.13?.3:-.09};
 render(.4,.04,.26);
 assert.ok(render(.4,.04,.26,.65).eyes.every(e=>e.pupil.z>.4));
 dune=true;
 render(.4,.04,.26,.65);
 assert.deepEqual(render(.4,.04,.26,.4).eyes.map(e=>e.pupil),neutral.eyes.map(e=>e.pupil));
});
