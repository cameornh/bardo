import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3,Ray} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {RockContacts,STROKES} from '../src/asset-studio/island-shore/rock-contact.js';
import {chipShelf,replayFracture} from '../src/asset-studio/island-shore/rock-fracture.js';
import {MIN_VOLUME,solidVolume,jointPlanes,rockTop,hitCell} from '../src/asset-studio/island-shore/rock-shape.js';
import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';

const key='0,0',V=(...a)=>new Vector3(...a);
function sample(){
 const groups=[],items=[],ellipsoids=[];
 for(const [id,x] of [-.3,0].entries()){
  const g={x,z:0,r:.08,baseH:0,id,indices:[id],itemIndices:[id],mass:1.2,
   grain:{stone:'coquina-rock',length:.15,thickness:.08,relativeDensity:2.35,ux:1,uz:0,slopeX:0,slopeZ:0}};
  groups.push(g);items.push({anchor:g,x,y:.04,z:0,r:.08,materialId:g.grain.stone});
  ellipsoids.push({cx:x,cy:.04,cz:0,ax:.075,ay:0,az:0,bx:0,by:0,bz:.06,nx:0,ny:.04,nz:0,
   r:.4,g:.36,b:.28,rough:.82,maxRange:32,boundR:.18,anchor:g});
 }
 return {groups,items,ellipsoids};
}
function rig(t,level=-1,shelf=false){
 const land={height:()=>0},sea={seaLevel:level,height:()=>level,flow:()=>V()};
 const sim={sandTerrain:{},matter:{groundHeight:land.height}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},sea,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const stones=sea.stones=new RollingStones(sea,land.height,0,0);
 const shore=sim.shore={sim,props,stones,land,sea},rocks=stones.motion.rocks=new RockContacts(shore);
 const tile=sample();props.tiles.set(key,tile);props.land=land;
 const [a,b]=tile.groups;
 if(shelf){
  a.grain.stone='pebble-quartz';a.grain.length=.04;a.grain.thickness=.026;
  Object.assign(tile.ellipsoids[0],{ax:.02,bz:.017,ny:.013,cy:.013});
  delete b.grain;b.fixed=b.outcrop=true;
  Object.assign(tile.ellipsoids[1],{ax:.35,bz:.3,ny:.2,cy:0,boundR:.85});
  rocks.shelf(key,tile,b);
 }
 for(const g of tile.groups)if(g.grain)stones.track(g,key);
 const step=(n=1)=>{while(n--)stones.advance(1/24);};
 function hold(p){
  const grip=sim.sphereGrip={bounded:true,forceLimit:1650,mass:1.2,target:p.clone(),carrier:{position:p.clone(),velocity:V()}};
  assert.equal(props.beginGrab(p,.009),1);
  return grip;
 }
 return {a,b,tile,props,rocks,stones,step,hold,land,sim};
}

test('a hard throw splits stone into independent, conserved, pickable bodies and replays across tile eviction',t=>{
 const {a,b,stones,step,props,tile,land}=rig(t);
 const first=stones.body(a),mass=2/first.invMass;
 first.vx=first.speed=6;first.lift=stones.body(b).lift=.4;
 step();
 assert.equal(stones.local.size,4);assert.equal(tile.groups.length,4);
 const bodies=[...stones.local.values()];
 const sum=fn=>bodies.reduce((v,s)=>v+fn(s),0);
 assert.ok(Math.abs(sum(s=>1/s.invMass)-mass)<1e-8);
 assert.ok(Math.abs(sum(s=>s.vx/s.invMass)-3*mass)<1e-8);
 assert.ok(Math.abs(tile.groups.reduce((m,g)=>m+g.mass,0)-2.4)<1e-8);
 assert.equal(new Set(tile.groups.map(g=>g.stoneId)).size,4);
 const restored=sample();
 for(const cut of structuredClone(props.cuts.get(key)))replayFracture(restored,cut);
 props.tiles.set(key,restored);step(72);
 const group=restored.groups[3],s=stones.body(group);
 for(const g of restored.groups)props.grainPose(g,restored,land);
 const e=posedLobe(restored.ellipsoids[group.indices[0]],0,{});
 assert.ok(Math.abs(e.cx-s.px)<1e-6);
 const hit=props.pick(new Ray(V(e.cx,1,e.cz),V(0,-1,0)),null,true);
 assert.ok(hit?.propGroup?.grain.generation);
 assert.ok(props.beginGrab(hit.point,.009)>0);assert.ok(props.hand.some(h=>h.st.g===hit.propGroup));
 props.endGrab();assert.equal(s.held,false);
});

test('resting contact and gentle rolling do not break or spark',t=>{
 const {stones,rocks,a,step}=rig(t);
 const s=stones.body(a);s.px=-.14;s.vx=s.speed=.51;step(120);
 assert.equal(stones.local.size,2);assert.equal(rocks.marks.revision,0);
 assert.equal(rocks.flashes.length,0);
});

test('a sideways contact detaches a thin lip and preserves the smaller solid through replay',t=>{
 const {a,tile,stones,rocks,props,sim,step}=rig(t),s=stones.body(a);
 step();
 const row=Object.assign(tile.ellipsoids[0],{ax:.03,ay:0,az:0,bx:0,by:.03,bz:0,nx:0,ny:0,nz:.02,
  planes:[[-1,0,0,1],[.18,1,0,.18,1],[.18,-1,0,.18],[0,0,1,1],[0,0,-1,1]]});
 sim.materialWorld={palette:new Map([[s.stone,{tensileStrength:2.5e6,crackOpening:.00004}]])};
 const before=solidVolume(row),kg=a.mass;
 rocks.dt=1/24;
 rocks.rub(s,null,V(s.px+.03,s.floor+s.lift+.5*s.thickness,s.pz),V(0,1,0),V(),.5,20/24,{key,id:1,i:1});
 rocks.finish();
 assert.equal(tile.groups.length,3);
 const replay=sample();
 for(const cut of structuredClone(props.cuts.get(key)))replayFracture(replay,cut);
 for(const {groups,ellipsoids} of [tile,replay]){
  assert.ok(groups[2].mass>0&&groups[2].mass<kg*.01);
  assert.ok(Math.abs(groups[0].mass+groups[2].mass-kg)<1e-10);
  assert.ok(Math.abs(solidVolume(ellipsoids[0])+solidVolume(ellipsoids[2])-before)<1e-11);
 }
});

test('an opposed pull keeps a fragment in each hand and the two release independently',t=>{
 const {a,props,stones,step,hold,sim}=rig(t);
 const mineral={tensileStrength:2.5e6,crackOpening:.00004};
 sim.materialWorld={palette:new Map([[a.grain.stone,mineral]])};
 const left=hold(V(a.x-.055,.04,0)),parked=props.hand;props.hand=null;
 const right=hold(V(a.x+.055,.04,0));
 left.target.x-=.5;right.target.x+=.5;
 step(5);
 assert.equal(parked[0].st.g,props.hand[0].st.g);
 // Identical geometry and extension, but a weakly cemented sample.
 mineral.tensileStrength=50000;
 step(5);
 const L=parked[0].st,R=props.hand[0].st;
 assert.notEqual(L.g,R.g);assert.ok(stones.body(L.g).held&&stones.body(R.g).held);
 assert.ok(Math.abs(left.mass+right.mass-1.2)<1e-8);
 props.endGrab();assert.ok(stones.body(L.g).held&&!stones.body(R.g).held);
 props.hand=parked;props.endGrab();assert.ok(!stones.body(L.g).held);
});

for(const wet of [false,true])test('a held pebble draws on the shelf and '+(wet?'water suppresses sparks':'dry friction flashes then fades'),t=>{
 const {a,tile,props,rocks,stones,hold,step}=rig(t,wet?1:-1,true);
 const p=V(a.x,.013,0),s=stones.body(a);
 const grip=hold(p);
 const move=(x,y)=>{grip.carrier.position.set(x,y,0);props.moveGrab(grip.carrier.position);step();};
 // Approach from clear air. Follow the curved surface under pressure.
 move(-.3,.44);move(-.21,.36);move(-.16,.3);move(-.12,.262);
 for(let j=-1;j<=3;j++)move(.055*j,.249);
 const e=tile.ellipsoids[1],slot=e.scratch;
 assert.ok(slot!=null);assert.ok(s.floor>.2);assert.ok(rocks.marks.revision>=4);
 const strokes=rocks.marks.data.subarray(slot*STROKES*8,(slot+1)*STROKES*8);
 assert.ok(strokes[11]>0&&strokes[12]!==strokes[8]);
 assert.equal(rocks.flashes.length>0,!wet);
 const replay=sample();replay.groups[1].outcrop=true;
 rocks.marks.bind(key,replay);assert.equal(replay.ellipsoids[1].scratch,slot);
 props.endGrab();step(10);assert.equal(rocks.flashes.length,0);
});

test('a shelf loses its struck inclusion once, including on reload, and the load-bearing bed stays fixed',t=>{
 const {a,b,stones,rocks,tile,step,props}=rig(t,-1,true);
 b.mass=1800;
 const chip={...tile.ellipsoids[1],cy:.295,inclusion:true,ax:.055,bz:.037,ny:.018,boundR:.11};
 b.indices.push(2);tile.ellipsoids.push(chip);
 rocks.shelves.length=0;rocks.shelf(key,tile,b);
 const replay=structuredClone(tile);
 const hammer=stones.body(a);
 Object.assign(hammer,{px:0,lift:.42,vy:-6,invMass:.7});
 step();
 assert.deepEqual(b.indices,[1]);
 assert.equal(rocks.shelves[0].lobes.length,1);
 const flake=chip.anchor,s=stones.body(flake);
 assert.ok(s&&s.vy>0&&flake!==b&&b.fixed);
 assert.ok(Math.abs(1/s.invMass+b.mass-1800)<1e-9);
 for(const cut of structuredClone(props.cuts.get(key)))replayFracture(replay,cut);
 assert.deepEqual(replay.groups[1].indices,[1]);
 assert.equal(stones.body(replay.ellipsoids[2].anchor),s);
});

test('a second hand can grind one held stone on another without a free release',t=>{
 const {a,b,props,rocks,stones,hold,step}=rig(t);
 a.grain.stone=stones.body(a).stone='pebble-quartz';
 const left=hold(V(-.3,.04,0)),parked=props.hand;props.hand=null;
 const right=hold(V(0,.04,0));
 const move=(hand,items,x,y,z)=>{
  props.hand=items;hand.carrier.position.set(x,y,z);props.moveGrab(hand.carrier.position);
 };
 const other=props.hand;
 move(right,other,0,.55,0);move(left,parked,-.3,.55,0);step();
 move(left,parked,-.16,.55,-.07);step();
 for(let i=0;i<3;i++){
  move(right,other,0,.55,0);
  move(left,parked,-.119,.55,-.053+.046*i);
  step();
 }
 assert.equal(rocks.marks.ids.size,2);
 assert.ok(rocks.flashes.length>0);
 assert.ok(stones.body(a).held&&stones.body(b).held);
 const d=left.carrier.position.distanceTo(right.carrier.position);
 assert.ok(d>=.1349);
 props.endGrab();props.hand=other;props.endGrab();
});

test('repeated impacts consume the available volume, with no generation cap',t=>{
 const {a,stones,rocks,step,tile}=rig(t);
 const total=()=>tile.ellipsoids.reduce((v,e)=>v+solidVolume(e),0);
 const before=total();
 step();
 for(let i=0;i<12;i++){
  for(const s of stones.local.values())rocks.damage(s,V(1,0,0),1e6);
  rocks.finish();
 }
 assert.ok(stones.local.size>8&&stones.local.size<=before/MIN_VOLUME);
 assert.equal(stones.local.size,tile.groups.length);
 assert.ok([...stones.local.values()].every(s=>s.generation>2));
 for(const e of tile.ellipsoids){
  const volume=solidVolume(e);
  assert.ok(volume>=MIN_VOLUME-1e-12&&volume<2*MIN_VOLUME);
 }
 assert.ok(Math.abs(total()-before)<1e-10);
 assert.ok(Math.abs(tile.groups.reduce((m,g)=>m+g.mass,0)-2.4)<1e-9);
 assert.ok(stones.body(a));
});

test('successive shelf chips remove the same volume, support and mass after tile replay',t=>{
 const {b,stones,rocks,tile,props,sim}=rig(t,-1,true);
 const e=tile.ellipsoids[1];e.planes=jointPlanes(e);
 const volume=solidVolume(e),mass=b.mass=2200*volume;
 const replay=structuredClone(tile);
 rocks.shelves.length=0;rocks.shelf(key,tile,b);
 const shelf=rocks.shelves[0],top=rockTop(e);
 let left=volume;
 for(const [sign,energy] of [[1,11],[-1,440],[1,290]]){
  chipShelf(sim.shore,shelf,shelf.lobes[0],energy,V(0,1,0),V(sign*.48,.3,.87));
  const part=tile.groups.at(-1),after=solidVolume(e),chip=solidVolume(tile.ellipsoids.at(-1));
  assert.ok(after<left&&chip<=energy/250000);
  assert.ok(Math.abs(left-after-chip)<1e-10);
  assert.ok(Math.abs(part.mass-chip*2200)<1e-8);
  assert.ok(Math.abs(1/stones.body(part).invMass-part.mass)<1e-9);
  left=after;
 }
 assert.ok(Math.abs(b.mass-2200*left)<1e-8);
 assert.ok(Math.abs(tile.groups.slice(1).reduce((m,g)=>m+g.mass,0)-mass)<1e-8);
 for(const cut of structuredClone(props.cuts.get(key)))replayFracture(replay,cut);
 assert.equal(replay.groups[1].mass,b.mass);
 const shape=replay.ellipsoids[1],support=rockTop(shape);
 let changed=0;
 for(let x=-.33;x<.33;x+=.02)for(let z=-.28;z<.28;z+=.02){
  const y=support.height(x,z);
  if(y<top.height(x,z)-1e-6)changed++;
  const hit=hitCell(new Ray(V(x/e.ax,z/e.bz,2),V(0,0,-1)),shape.planes,V());
  assert.ok(hit?Math.abs(y-hit.z*e.ny)<1e-8:y===-Infinity);
 }
 assert.ok(changed>0);
});
