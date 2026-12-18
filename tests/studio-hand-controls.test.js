import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Quaternion,Vector3} from 'three';
import {handShift,resumeCursor,moveCursor,placeCursor} from '../src/asset-studio/island-shore/hand-controls.js';
import {travelMultiplier} from '../src/asset-studio/walk.js';
import {stepTilt,turnCarried} from '../src/asset-studio/island-shore/hand-tilt.js';
import {attachPoint,poseHeld,orientation} from '../src/asset-studio/island-shore/held-pose.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {RodWorld} from '../src/xpbd-rod.js';
import {physicalGrip,softGrip,advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {loadPhysics,StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';

test('two short left Shifts toggle travel while a used grip, repeat or long hold does not',()=>{
 let focused=false;
 const keys=new Set();
 const shift=handShift(left=>focused=left,()=>keys.has('FastTravel')?keys.clear():keys.add('FastTravel'));
 const send=(type,timeStamp,extra)=>shift.change({type,timeStamp,code:'ShiftLeft',...extra});
 const tap=t=>{send('keydown',t);send('keyup',t+45);};
 send('keydown',0);assert.ok(focused);
 send('keydown',20,{repeat:true});send('keyup',630);assert.ok(!focused);
 tap(700);assert.equal(travelMultiplier(keys),1);
 tap(830);assert.equal(travelMultiplier(keys),8);
 tap(915);tap(1075);assert.equal(travelMultiplier(keys),1);
 send('keydown',1100);shift.use();send('keyup',1160);tap(1200);
 send('keydown',1300,{code:'ShiftRight'});send('keyup',1400,{code:'ShiftRight'});
 assert.equal(travelMultiplier(keys),1);
 shift.reset();tap(1430);assert.equal(travelMultiplier(keys),1);
 send('keydown',1550,{altKey:true});assert.ok(focused);
 send('keyup',1600);assert.ok(!focused);assert.equal(travelMultiplier(keys),1);
});

test('returning from a different camera pose starts at the parked point and moves by screen deltas',()=>{
 const camera=new PerspectiveCamera(57,1.6,.05,500),canvas={clientWidth:960,clientHeight:600};
 camera.position.set(-1,3,2);camera.lookAt(0,1,-3);camera.updateMatrixWorld();
 const p=new Vector3(.91,1,-2),h={point:p.clone(),distance:2};
 resumeCursor(h,camera);placeCursor(h,camera);
 assert.ok(p.distanceTo(h.point)<1e-10);
 moveCursor(h,camera,canvas,3,-1);placeCursor(h,camera);
 const diff=h.point.clone().project(camera).sub(p.clone().project(camera));
 assert.ok(Math.abs(480*diff.x-3)<1e-9&&Math.abs(-300*diff.y+1)<1e-9);
 assert.ok(Math.abs(camera.position.distanceTo(p)-h.distance)<1e-10);
 camera.rotateY(.14);camera.updateMatrixWorld();
 placeCursor(h,camera);
 assert.ok(h.point.distanceTo(p)>.45);
});

const z=new Vector3(0,0,1),q=new Quaternion().setFromAxisAngle(z,1);
const v=x=>new Vector3(x,0,0);
test('mixed water, animal, wrack, deposited material and a rolled stone turn about one center',()=>{
 const grip={tilt:1,tiltAxis:z,items:[],soft:[],target:v(0)};
 const animal={x:3,y:2,z:1},a={animal,offset:v(.2),restOffset:v(.2)},water={offset:[-.2,0,0]};
 const pin={offset:v(.18)},packet={gripOffset:v(.1)};
 const wash=new Quaternion().setFromAxisAngle(v(1),.58),origin=new Vector3(.2,.02,0);
 const st={pitch:0,roll:0,dx:0,dy:0,dz:0,g:{x:.2,z:0,baseH:0,indices:[0]},
  tile:{ellipsoids:[{cx:.2,cy:.02,cz:0}]},swashHeld:{dx:.1,dy:0,dz:0,rotation:wash}};
 const item={st,offset:v(0),pins:[pin]};
 attachPoint(item,grip,grip.target,.4);
 const sim={heldDeposit:{packets:[packet]},beachHands:{sea:{held:[water]},garden:{fauna:{hand:[a]},props:{hand:[item]}}}};
 const props={view:{activePhysics:sim},_applyGroupTransform(){}};
 for(let i=0;i<60;i++){stepTilt(sim,grip,1/120);poseHeld(props,item,grip.target);}
 const actual=new Vector3(st.dx+.3,st.dy,st.dz).add(new Vector3(0,.02,0).applyQuaternion(orientation(st)));
 assert.ok(actual.distanceTo(origin.add(v(.1)).applyQuaternion(q))<1e-8);
 assert.ok(wash.clone().multiply(orientation(st)).angleTo(q.clone().multiply(wash))<1e-6);
 for(const [point,x] of [[new Vector3(...water.offset),-.2],[a.restOffset,.2],[a.offset,.2],[pin.offset,.18],[packet.gripOffset,.1]])
  assert.ok(point.distanceTo(v(x).applyQuaternion(q))<1e-9);
 const row={cx:4,cy:2,cz:1,ax:1,ay:0,az:0,sx:0,sy:1,sz:0};
 turnCarried([row],[animal],[a]);
 assert.ok(Math.abs(row.cy-2-Math.sin(1))<1e-9&&Math.abs(row.sx+Math.sin(1))<1e-9);
});

test('two dynamic bodies orbit and turn under torque while a fixed body stays fixed',async t=>{
 const R=await loadPhysics(),sim=new StudioPhysics(R,0);t.after(()=>sim.world.free());
 const bodies=[-.15,0,.15].map(x=>{
  const b=sim.world.createRigidBody((x?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed()).setTranslation(x,0,0));
  sim.world.createCollider(R.ColliderDesc.cuboid(.035,.04,.02).setMass(.25),b);return b;
 });
 assert.equal(physicalGrip(sim,v(0),.22),3);
 Object.assign(sim.sphereGrip,{tilt:1,tiltAxis:z});
 for(let i=0;i<180;i++){advancePhysicalGrip(sim,1/120);sim.world.step();}
 for(const [i,b] of bodies.entries()){
  assert.ok(new Vector3().copy(b.translation()).distanceTo(v((i-1)*.15).applyQuaternion(q))<.002);
  assert.ok(new Quaternion().copy(b.rotation()).angleTo(i===1?new Quaternion():q)<.006);
 }
});

test('a dug handful and a regrabbed pair of loose grains tilt without breaking cohesion',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 const p=new Vector3(-10,sim.matter.groundHeight(sim,-10,-30),-30);
 physicalGrip(sim,p,.15);assert.ok(grabBulkMaterials(sim,null,p,.15));
 const c=sim.heldChunk,g=sim.sphereGrip;
 g.mass+=c.body.mass();g.target.y+=1;moveChunk(sim,g.target);
 for(let i=0;i<100;i++)sim.step();
 const initial=new Quaternion().copy(c.body.rotation());
 Object.assign(g,{tilt:1,tiltAxis:z});
 for(let i=0;i<145;i++)sim.step();
 assert.ok(new Quaternion().copy(c.body.rotation()).angleTo(q.clone().multiply(initial))<.03);
 dropBodies(sim);releaseChunk(sim);
 const point=p.clone().add(new Vector3(2,2,0)),m=sim.groundMaterial;
 const packets=[-.08,.08].map(x=>({position:point.clone().add(v(x)),radius:.05,volume:.0006,material:m}));
 sim.matter.addPackets(sim,'turn-grains',m,packets);
 assert.equal(physicalGrip(sim,point,.22),2);
 Object.assign(sim.sphereGrip,{tilt:1,tiltAxis:z});
 for(let i=0;i<120;i++)sim.step();
 const [left,right]=packets.map(p=>new Vector3().copy(p.body.translation()));
 assert.ok(right.sub(left).distanceTo(v(.16).applyQuaternion(q))<.003);
});

test('a centered grip turns the captured rod segment with no offset from the pointer',()=>{
 const world=new RodWorld({gravity:0});
 const rod=world.add({points:[[-.07,0,0],[.07,0,0]]});
 const sim={paintedHinges:{rodWorld:world},world:{gravity:new Vector3()}};
 assert.equal(softGrip(sim,v(0),.08),1);
 Object.assign(sim.sphereGrip,{tilt:1,tiltAxis:z});
 for(let i=0;i<120;i++){advancePhysicalGrip(sim,1/90);world.advance(1/90);}
 assert.ok(rod.p[1].distanceTo(v(.07).applyQuaternion(q))<.01);
 assert.ok(rod.p[1].clone().add(rod.p[0]).length()<1e-5);
});

test('the two water scoops rotate independently across a focus change',()=>{
 const sim={},sea={},hands=new BeachHands(sim,null,sea),offsets=[];
 for(let i=0;i<2;i++){
  hands.select(i);
  sim.sphereGrip={target:v(i),items:[],soft:[],tilt:i?-1:1,tiltAxis:z};
  sea.held=[{offset:[.1,0,0]}];offsets.push(sea.held[0].offset);
 }
 for(let i=0;i<60;i++){
  if(i===12)hands.select(0);
  hands.step((s,dt)=>stepTilt(s,s.sphereGrip,dt),1/120);
 }
 const [a,b]=offsets.map(off=>new Vector3(...off));
 assert.ok(a.distanceTo(v(.1).applyQuaternion(q))<1e-9);
 assert.ok(b.distanceTo(v(.1).applyQuaternion(q.clone().invert()))<1e-9);
});

test('left Shift taps select the opposite grip and a hold translates both with fixed world separation',async()=>{
 const {bindGrabGesture}=await import('../src/asset-studio/grab-gesture.js');
 const {Ray}=await import('three');
 const host=()=>{
  const listeners={};
  return {addEventListener(type,fn){(listeners[type]??=[]).push(fn);},
   emit(type,data){for(const fn of listeners[type]??[])fn({type,preventDefault(){},stopImmediatePropagation(){},...data});}};
 };
 const win=host(),canvas=Object.assign(host(),{ownerDocument:{defaultView:win,createElement:()=>({style:{},setAttribute(){}})},
  parentElement:{append(){}},style:{},clientWidth:800,clientHeight:500,focus(){},setPointerCapture(){}});
 const camera=new PerspectiveCamera(55,1.6,.04,500);
 const view={camera,canvas,pick:()=>null,ray:e=>new Ray(camera.position,new Vector3(e.clientX/500-.8,0,-1).normalize())};
 const sim={paintedHinges:{}},hands=new BeachHands(sim);
 let fast=false;
 const ui=bindGrabGesture(view,{dual:true,enabled:()=>true,primary:()=>true,simulation:()=>sim,radius:()=>.1,
  select:i=>hands.select(i),toggleFast:()=>{fast=!fast;},acquire:(_,p)=>{sim.sphereGrip={target:p};}});
 function grab(x){
  const e={clientX:x,clientY:200,pointerId:1,isPrimary:true,button:0};
  canvas.emit('pointerdown',e);win.emit('pointerup',e);
 }
 const shift=(type,t)=>win.emit(type,{timeStamp:t,code:'ShiftLeft'});
 const tap=t=>{shift('keydown',t);shift('keyup',t+70);};
 grab(180);const right=sim.sphereGrip;
 tap(0);assert.equal(ui.index,1);grab(565);const left=sim.sphereGrip;
 const start=right.target.clone(),offset=start.clone().sub(left.target);
 shift('keydown',400);
 canvas.emit('pointermove',{clientX:635,clientY:220});ui.draw();
 const dot=()=>view.handIndicator.children[1].position;
 assert.ok(right.target.distanceTo(start)>.08);
 assert.ok(right.target.clone().sub(dot()).distanceTo(offset)<1e-8);
 canvas.emit('wheel',{deltaY:150,deltaMode:0});
 assert.ok(right.target.clone().sub(dot()).distanceTo(offset)<1e-8);
 shift('keyup',520);assert.equal(ui.index,1);
 const parked=right.target.clone();camera.position.y+=1;ui.draw();
 assert.ok(right.target.equals(parked));
 tap(800);assert.equal(ui.index,0);assert.ok(!fast);
 tap(1000);assert.equal(ui.index,1);assert.ok(fast);
 shift('keydown',1800);shift('keyup',2650);assert.equal(ui.index,1);
});
