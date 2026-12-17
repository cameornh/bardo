import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';
import {turnCarried} from '../src/asset-studio/island-shore/hand-tilt.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {loadPhysics,StudioPhysics} from '../src/asset-studio/physics.js';
import {advancePhysicalGrip,physicalGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {LooseMatter} from '../src/asset-studio/loose-matter.js';

const v=(...args)=>new Vector3(...args);
function scene(){
 return {world:{gravity:v(0,-9.81,0)},shore:{},matter:{groundHeight:()=>0}};
}
function grip(sim,point,move=()=>{}){
 return sim.sphereGrip={bounded:true,items:[],soft:[],packets:[],mass:1,forceLimit:1650,
  target:point.clone(),carrier:{position:point.clone(),velocity:v(),move}};
}
function step(sim,n=300){
 for(let i=0;i<n;i++)advancePhysicalGrip(sim,1/120);
}

for(const kind of ['pen-shell','coquina-rock','gel'])test(kind+' swings from its actual attachment with the wave pose applied',t=>{
 const sim=scene(),sea={height:()=>-1,seaLevel:-1,flow:()=>v()},land={height:()=>0};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},sea,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());props.land=land;
 const g={id:0,x:0,z:0,baseH:0,r:.3,mass:.3,indices:[0],itemIndices:[0]};
 const e={cx:0,cy:.04,cz:0,ax:.28,ay:0,az:0,bx:0,by:0,bz:.05,nx:0,ny:.04,nz:0,boundR:.37};
 const tile={ellipsoids:[e],groups:[g],items:[{materialId:kind,x:0,y:.04,z:0,r:.3,anchor:g}]};
 props.tiles.set('0,0',tile);
 if(kind!=='pen-shell'){
  g.grain={length:.56,thickness:.08,relativeDensity:1.8,ux:1,uz:0,slopeX:0,slopeZ:0};
  if(kind==='gel')g.grain.gel='shell-glue';else g.grain.stone=kind;
  const stones=sim.shore.stones=sea.stones=new RollingStones(sea,land.height,0,0);
  const s=stones.track(g,'0,0');
  s.rotation.setFromAxisAngle(v(0,1,0),.73);
  s.px=s.dx=.18;s.pz=s.dz=-.09;
  props.grainPose(g,tile,land);
 }
 const row=()=>posedLobe(e,0,{});
 const site=()=>{const r=row();return v(r.cx,r.cy,r.cz).addScaledVector(v(r.ax,r.ay,r.az),.8);};
 const p=site(),hand=grip(sim,p,q=>props.moveGrab(q));
 assert.equal(props.beginGrab(p,.018),1);
 hand.carrier.floor=q=>{
  const {st,offset}=props.hand[0];return props.woodFloor(st,q,offset,sim);
 };
 hand.target.y+=1;step(sim,10);
 assert.ok(row().ay<.1&&site().distanceTo(hand.carrier.position)<1e-5);
 step(sim);
 assert.ok(row().ay>.279&&site().distanceTo(hand.carrier.position)<1e-5);
 hand.target.y=.1;step(sim,150);
 assert.ok(row().cy-Math.hypot(row().ay,row().by,row().ny)>-.0001);
 props.endGrab();assert.ok(!g.manual.held);
});

test('a struggling animal and a passive drifter hang independently while retaining their animated pose',()=>{
 const sim=scene(),hand=['pompano','moon-jelly'].map((speciesId,i)=>({
  animal:{speciesId,len:.4,width:.08,height:.08,yaw:0,x:0,y:0,z:0},offset:v(i?.18:-.18),mass:.5,
 }));
 const hands=new BeachHands(sim,{fauna:{hand}});
 const g=grip(sim,v(0,1,0)),release=struggle(g,hand);
 hands.select(1);
 for(let i=0;i<300;i++)hands.step(advancePhysicalGrip,1/120);
 hands.select(0);
 for(const item of hand){
  const {animal:a,restOffset,clearance}=item;
  assert.ok(restOffset.y<-.179&&clearance>.199);
  const skin={cx:Math.cos(a.yaw),cy:0,cz:Math.sin(a.yaw),ax:.2,ay:0,az:0,sx:0,sy:.03,sz:0};
  turnCarried([skin],[a],hand);
  assert.ok(Math.abs(skin.cy)>.999);
 }
 assert.equal(hand[0].animal.fear,1);
 release();assert.ok(hand.every(item=>!item.turn));
});

test('an off-centre scoop swings as one volume and stays separate from the other hand',()=>{
 const sim=scene(),sea={},hands=new BeachHands(sim,null,sea),loads=[];
 for(const sign of [1,-1]){
  grip(sim,v(0,2,0));
  sea.held=[.06,.14].map(x=>({drop:{r:.03},offset:[sign*x,0,0]}));
  loads.push(sea.held);hands.select(1-hands.index);
 }
 for(let i=0;i<230;i++)hands.step(advancePhysicalGrip,1/120);
 for(const load of loads){
  const [a,b]=load.map(({offset})=>v(...offset));
  assert.ok(a.y<-.0599&&b.y<-.1399&&Math.abs(a.distanceTo(b)-.08)<1e-8);
 }
});

test('volume determines the balance point and a braced wrist can release the load again',()=>{
 const sim=scene(),sea={};
 new BeachHands(sim,null,sea);
 const g=grip(sim,v(0,1,0));
 const left=[-.08,0,0],right=[.08,0,0];
 sea.held=[{drop:{r:.04},offset:left},{drop:{r:.02},offset:right}];
 sim.world.gravity.y=0;step(sim,80);
 assert.deepEqual(left,[-.08,0,0]);
 sim.world.gravity.y=-9.81;
 g.tilt=-.6;g.tiltAxis=v(0,0,1);
 step(sim,120);
 assert.ok(left[1]>.044&&right[1]<-.044);
 g.tilt=0;step(sim);
 assert.ok(left[1]<-.0799&&right[1]>.0799);
});

test('off-centre rigid bodies and a regrabbed clump both turn while retaining their attachment',async t=>{
 const R=await loadPhysics(),sim=new StudioPhysics(R,9.81);t.after(()=>sim.world.free());
 sim.shore={};
 const p=v(.34,2,0),b=sim.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,2,0));
 sim.world.createCollider(R.ColliderDesc.cuboid(.4,.04,.04).setMass(1),b);
 assert.equal(physicalGrip(sim,p,.025),1);
 const run=n=>{for(let i=0;i<n;i++){advancePhysicalGrip(sim,1/120);sim.world.step();}};
 run(500);
 assert.ok(b.translation().y<1.68&&Math.abs(b.translation().x-p.x)<.06);
 dropBodies(sim);
 const point=v(2,2,0),material={id:'sand',density:1500,phase:'granular',moisture:0,friction:.7,restitution:0};
 const packets=[.04,.12].map(x=>({material,position:point.clone().add(v(x)),volume:.0001,radius:.02}));
 sim.matter=new LooseMatter();
 sim.matter.addPackets(sim,'sand',material,packets);
 assert.equal(physicalGrip(sim,point,.16),2);
 run(220);
 const [a,c]=packets.map(({body})=>v().copy(body.translation()));
 assert.ok(c.y<a.y-.078&&Math.abs(c.distanceTo(a)-.08)<.001);
 dropBodies(sim);assert.ok(packets.every(p=>!p.sphereHeld));
});
