import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {CoastalPropsView,perchSurface} from '../src/asset-studio/coastal-props.js';
import {StrandBed} from '../src/asset-studio/island-shore/strand-bed.js';
import {grainTravel} from '../src/asset-studio/shore-bedload.js';
import {applyCut,pairWrack} from '../src/asset-studio/island-shore/strand-pull.js';
import {advancePhysicalGrip,physicalGrip,softGrip} from '../src/asset-studio/physical-hand.js';
import {createHabitat,habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {TimberSwash} from '../src/asset-studio/island-shore/timber-swash.js';
import {woodClearance} from '../src/asset-studio/island-shore/prop-contact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {RodWorld} from '../src/xpbd-rod.js';

function specimen(wrack=false){
 const tile={groups:[],items:[],ellipsoids:[]};
 function add(x,z,l,r,mass){
  const id=tile.groups.length;
  const g={id,x,z,baseH:0,r:l,mass,indices:[id],itemIndices:[id],timber:!wrack};
  if(wrack)Object.assign(g,{wrackBank:true,wrackRank:.1,wrackSector:'gulf:1',
   grain:{ux:1,uz:0,length:l*2,thickness:r*2,slopeX:0,slopeZ:0,roll:0,relativeDensity:1.1}});
  tile.groups.push(g);
  tile.items.push({x,y:r,z,r:l,anchor:g,materialId:wrack?'sargassum-wrack':'driftwood'});
  tile.ellipsoids.push({cx:x,cy:r,cz:z,ax:l,ay:0,az:0,bx:0,by:0,bz:r,nx:0,ny:r,nz:0,anchor:g,boundR:l+2*r,maxRange:40});
 }
 if(wrack){add(0,0,.36,.052,.44);add(.1,.09,.22,.038,.17);}
 else add(0,0,.85,.075,4.2);
 return tile;
}
function setup(t,wrack,bed,gripX=.68){
 const land={height:()=>0,seed:1};
 const sim={world:{gravity:new Vector3(0,-9.81,0)},shore:{},matter:{groundHeight:(_,x,z)=>bed(x,z),parts:new Map()}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const tile=specimen(wrack);
 props.tiles.set('0,0',tile);props.land=land;
 const hand=new Vector3(wrack?.28:gripX,wrack?.052:.075,0);
 const grip=sim.sphereGrip={target:hand.clone(),forceLimit:1650,bounded:true,items:[],packets:[],soft:[],mass:0};
 const n=props.beginGrab(hand,.035);assert.equal(n,1);
 grip.mass=props.hand[0].st.g.mass;
 grip.carrier={position:hand.clone(),velocity:new Vector3(),move:p=>props.moveGrab(p)};
 if(!wrack)grip.carrier.floor=p=>{
  const {st,offset}=props.hand[0];
  return props.woodFloor(st,p,offset,sim);
 };
 const step=(y,n=1)=>{grip.target.y=hand.y+y;for(let i=0;i<n;i++)advancePhysicalGrip(sim,1/90);};
 return {tile,props,grip,step,hand};
}
test('the buried end holds under a light pull, then breaks under sustained bending without duplicating wood',t=>{
 const {props,tile,grip,step,hand}=setup(t,false,x=>x<-.1?.39:0);
 step(.02,30);
 assert.ok(props.hand[0].st.locked);
 assert.ok(grip.carrier.position.distanceTo(hand)<.001);
 step(1.8,36);
 assert.equal(tile.groups.length,2);
 const [left,right]=tile.groups;
 assert.ok(left.manual.sleeping&&right.manual.held);
 assert.equal(props.hand[0].st.g,right);
 assert.ok(Math.abs(left.mass+right.mass-4.2)<1e-10);
 assert.ok(Math.abs(grip.mass-right.mass)<1e-9);
 assert.ok(tile.ellipsoids[0].cy<.1&&tile.ellipsoids[1].cy>.65);
 const replay=specimen();
 for(const cut of props.cuts.get('0,0'))applyCut(replay,cut);
 assert.deepEqual(replay.groups.map(g=>g.mass),tile.groups.map(g=>g.mass));
 assert.equal(replay.groups[0].indices.length,1);
 props.endGrab();assert.ok(!right.manual.held);
});
test('the same lift carries a free log intact',t=>{
 const {tile,step}=setup(t,false,()=>0);step(1.8,36);
 assert.equal(tile.groups.length,1);assert.ok(tile.ellipsoids[0].cy>1);
});
test('gravity swings either free end down about the selected point and a balanced log stays level',t=>{
 for(const x of [-.68,0,.68]){
  const {grip,tile,step}=setup(t,false,()=>0,x),e=tile.ellipsoids[0];
  const anchor=()=>new Vector3(e.cx,e.cy,e.cz).addScaledVector(new Vector3(e.ax,e.ay,e.az),x/.85);
  step(2,12);
  assert.ok(Math.abs(e.ay)<.18&&anchor().distanceTo(grip.carrier.position)<1e-6);
  step(2,320);
  assert.ok(anchor().distanceTo(grip.carrier.position)<1e-6);
  assert.ok(Math.abs(e.ay-.85*Math.sign(x))<.002);
  assert.ok(Math.abs(grip.carrier.position.y-e.cy-Math.abs(x))<.002);
 }
});
test('the held end can come back down while the far end slides on the bed',t=>{
 const {grip,tile,step,props}=setup(t,false,()=>0);
 const st=props.hand[0].st;
 step(2,300);
 for(let i=1;i<=150;i++){
  step(2-i*.013);
  assert.ok(woodClearance(st,()=>0)>-.0001);
 }
 step(.05,80);
 assert.ok(grip.carrier.position.y<.13&&Math.abs(tile.ellipsoids[0].ay)<.08);
 step(-.2,120);
 const y=grip.carrier.position.y;
 for(let i=0;i<90;i++){
  step(-.2);
  assert.ok(Math.abs(grip.carrier.position.y-y)<.001&&woodClearance(st,()=>0)>-.0001);
 }
});
test('the swing follows world gravity and a deliberate wrist turn braces the current pose',t=>{
 const {props,tile,step,grip}=setup(t,false,()=>0),e=tile.ellipsoids[0];
 const gravity=props.view.activePhysics.world.gravity;
 gravity.y=0;step(2,120);
 assert.ok(Math.abs(e.ay)<1e-6);
 gravity.y=-9.81;step(2,28);
 const angle=Math.atan2(e.ay,e.ax);
 assert.ok(angle>.25&&angle<.8);
 grip.tilt=.3;step(2,100);
 assert.ok(Math.abs(Math.atan2(e.ay,e.ax)-angle-.3)<.001);
 grip.tilt=0;step(2,300);
 assert.ok(e.ay>.849);
});
test('overlapping wrack shares gentle swash and parts under a strong differential current',()=>{
 const {groups}=specimen(true),[a,b]=groups,land={height:()=>0};
 let head=.028;
 const sea={height:x=>x<.05?head:0,seaLevel:0};
 const free=grainTravel(a,sea,land);
 pairWrack(groups);
 const da=grainTravel(a,sea,land),db=grainTravel(b,sea,land);
 assert.ok(da>0&&da<free&&db>0&&db<da);
 assert.ok(Math.abs(a.mass*da+b.mass*db-a.mass*free)<1e-10);
 head=.42;assert.ok(grainTravel(a,sea,land)>.19);assert.equal(grainTravel(b,sea,land),0);
});

test('a dry film shares more of a lift between strands and still lets go under a hard pull',t=>{
 const lift=bond=>{
  const {props,tile,step}=setup(t,true,()=>0);
  for(const g of tile.groups)g.treatment={bond,flake:bond};
  for(let i=1;i<=65;i++)step(.002*i);
  assert.equal(props.links.length,1);
  const h=tile.groups[1].manual.dy;
  step(1.8,45);assert.equal(props.links.length,0);
  props.endGrab();
  return h;
 };
 assert.ok(lift(.8)>lift(0)+.012);
});
test('neighboring wrack follows gentle motion and releases under strain, with conserved torn masses',t=>{
 const {props,tile,step}=setup(t,true,()=>0);
 assert.equal(props.links.length,1);
 for(let i=1;i<=100;i++)step(.0014*i);
 assert.equal(tile.groups.length,2);
 assert.ok(tile.groups[1].manual.dy>.01);
 step(1.8,45);
 assert.equal(props.links.length,0);
 assert.ok(!tile.groups[1].manual.held);
 assert.equal(tile.groups.length,3);
 assert.ok(Math.abs(tile.groups.reduce((n,g)=>n+g.mass,0)-.61)<1e-10);
 assert.ok(tile.groups.every(g=>g.wrackSector==='gulf:1'&&g.load.group===g));
 props.endGrab();
});
test('wildlife sees torn wrack with no renderer or cut recipes in the decision worker',t=>{
 const {props,step}=setup(t,true,()=>0);
 const land=new Wetland(2187),sea=new WindSea(7),sim={agents:[]},eco={foodAt:()=>1};
 sea.coastal={land,waveDecayLen:10};sea.sampleTime(0);
 const habitat=createHabitat(2187,land.climate,null,null,1);
 const view={garden:{land,props,fauna:{sim}},sea};
 function discover(time){
  const input=structuredClone(habitatInput(view,{shore:{}},{}));
  const copy=habitat.apply(input,sim,eco);
  habitat.props.movingGrainNear({x:.2,y:.07,z:.1,bedY:0},copy.land,copy.sea,time);
  return habitat.props.sensoryGrains.get('0,0');
 }
 discover(0);
 step(1.8,45);
 const cues=discover(.25);
 const rows=props.strandFragments.get('0,0');
 assert.equal(rows.size,2);
 for(const [id,p] of rows)assert.equal(cues.find(c=>c.id==='0,0:'+id).group.mass,p.mass);
});

test('a generated log keeps both independent poses across tile eviction',t=>{
 const land=new Wetland(2187),origin=land.transectViewpoints().beach.target;
 const sim={world:{gravity:new Vector3(0,-9.81,0)},shore:{},matter:{}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 props.land=land;
 const [x,,z]=props.strandView(land,origin,'timber').target,key=Math.floor(x/18)+','+Math.floor(z/18);
 const tile=props._loadTile(key,land,null);
 const g=tile.groups.find(g=>g.timber&&Math.hypot(g.x-x,g.z-z)<.001);
 const rows=g.indices.map(i=>tile.ellipsoids[i]),root=rows[0];
 const arm=e=>Math.hypot(e.cx-root.cx,e.cz-root.cz);
 const tip=rows.reduce((a,b)=>arm(a)>arm(b)?a:b);
 sim.matter.groundHeight=(_,x,z)=>land.height(x,z)+(Math.hypot(x-root.cx,z-root.cz)<.64?.54:0);
 const point=new Vector3(tip.cx,tip.cy,tip.cz);
 const grip=sim.sphereGrip={target:point.clone(),forceLimit:1650,bounded:true,items:[],packets:[],soft:[],mass:g.mass};
 grip.carrier={position:point.clone(),velocity:new Vector3(),move:p=>props.moveGrab(p)};
 props.beginGrab(point,.04,g);
 grip.target.y+=1.7;
 for(let i=0;i<48;i++)advancePhysicalGrip(sim,1/90);
 assert.equal(props.cuts.get(key)?.length,1);
 const child=tile.groups.at(-1);
 assert.ok(child.manual.held&&g.manual.sleeping);
 props.endGrab();
 const poses=tile=>[g.id,child.id].map(id=>tile.groups[id].indices.map(i=>{
  const e=tile.ellipsoids[i];return [e.cx,e.cy,e.cz,e.ax,e.ay,e.az];
 }));
 const before=poses(tile);
 props.tiles.delete(key);props.dynamicGroups.clear();
 const restored=props._loadTile(key,land,null);
 assert.notEqual(restored,tile);
 assert.deepEqual(poses(restored),before);
 props.resetDisturbances();
 assert.equal(props._loadTile(key,land,null).groups.length,tile.groups.length-1);
});

test('coquina shelves and separate loose blocks persist across reload and leave historical tiles alone',async t=>{
 const land=new Wetland(2187),origin=land.transectViewpoints().beach.target;
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{}},'');
 t.after(()=>props.dispose());
 const vp=props.strandView(land,origin,'coquina');assert.ok(vp);
 const [x,,z]=vp.target,key=Math.floor(x/18)+','+Math.floor(z/18);
 const tile=props._loadTile(key,land,null);
 const shelf=tile.groups.find(g=>g.outcrop);
 assert.ok(shelf.fixed&&shelf.indices.length>5&&shelf.r>1);
 assert.equal(tile.groups.filter(g=>g.grain?.stone&&g.grain.length>=.38).length,2);
 props.tiles.clear();assert.deepEqual(props._loadTile(key,land,null).groups.map(g=>g.x),tile.groups.map(g=>g.x));
 props.view.islandShore=null;props.tiles.clear();
 assert.ok(!props._loadTile(key,land,null).groups.some(g=>g.outcrop));
});

test('real falling wet sand rests on a log, sleeps, and falls free when the log is removed',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 const tile=specimen(),wood=tile.ellipsoids[0],x=-10,z=-30;
 const bed=sim.matter.groundHeight(sim,x,z);
 Object.assign(wood,{cx:x,cy:bed+.19,cz:z,bz:.14,ny:.14});
 const supports=sim.shore.strandBed=new StrandBed(sim,{_loadTile:()=>({groups:[]})},perchSurface);
 supports.index('log',tile,tile.groups[0]);
 const r=.04,packets=[];
 for(let j=-2;j<=2;j++)packets.push({position:new Vector3(x+j*.085,bed+.74,z),radius:r,volume:4*Math.PI*r**3/3});
 const g=sim.matter.addPackets(sim,'over-log',sim.groundMaterial,packets,true,undefined,true);
 g.wet=g.surfaceMoisture=.65;
 for(let i=0;i<160;i++)sim.step();
 assert.equal(packets.length,5);assert.ok(packets.every(p=>p.resting&&p.position.y>bed+.35));
 supports.remove('log');
 for(let i=0;i<120;i++)sim.step();
 assert.ok(packets.every(p=>p.position.y<bed+.2));
});

test('a pinch lifts one end, with free wrack hanging under gravity',t=>{
 const {props,tile,grip,step}=setup(t,true,()=>0);
 for(let i=1;i<=180;i++)step(i*.005);
 step(.90,120);
 const st=props.hand[0].st,e=tile.ellipsoids[0];
 assert.equal(tile.groups.length,2);
 assert.ok(st.drape.nodes.some(n=>n.fixed));
 assert.ok(e.cy-Math.abs(e.ay)<grip.carrier.position.y-.42);
 assert.ok(e.cy+Math.abs(e.ay)>grip.carrier.position.y-.08);
});
function opposite(t){
 const setupA=setup(t,false,()=>0),{props,grip:a,step}=setupA;
 const sim=props.view.activePhysics,hands=new BeachHands(sim,{props},null);
 step(.45,120);
 // Reach the actual hanging end, then use the second hand to level it.
 const e=setupA.tile.ellipsoids[0];
 const b={...a,target:new Vector3(e.cx,e.cy,e.cz).addScaledVector(new Vector3(e.ax,e.ay,e.az),-.8),carrier:null};
 hands.select(1);sim.sphereGrip=b;
 assert.equal(props.beginGrab(b.target,.035),1);
 b.carrier={position:b.target.clone(),velocity:new Vector3(),move:p=>props.moveGrab(p)};
 const both=n=>{for(let i=0;i<n;i++)hands.step(advancePhysicalGrip,1/90);};
 b.target.set(-.68,a.carrier.position.y,0);both(90);
 return {...setupA,hands,a,b,both};
}
test('two grips tilt a shared log around the parked hand and either one can let go',t=>{
 const {a,b,hands,both,tile,props}=opposite(t);
 const saved=a.target.clone(),parked=a.carrier.position.clone(),e=tile.ellipsoids[0];
 b.target.y+=.46;b.target.x+=.08;both(110);
 assert.ok(a.target.equals(saved)&&a.carrier.position.distanceTo(parked)<.002);
 assert.ok(e.ay<-.22&&tile.groups.length===1);
 const at=b.carrier.position.clone();hands.select(0);both(90);
 assert.ok(at.distanceTo(b.carrier.position)<.014);
 props.endGrab();hands.sim.sphereGrip=null;both(5);
 assert.ok(tile.groups[0].manual.held);
 hands.select(1);props.endGrab();assert.ok(!tile.groups[0].manual.held);
});
test('letting go of one end restores gravity at the remaining grip without a pose jump',t=>{
 const {a,b,both,props,hands,tile}=opposite(t),e=tile.ellipsoids[0];
 a.target.y=b.target.y=2;both(120);
 assert.ok(Math.abs(e.ay)<.001);
 props.endGrab();hands.sim.sphereGrip=null;both(1);
 assert.ok(Math.abs(e.ay)<.01);
 both(300);
 assert.ok(e.ay>.849&&Math.abs(e.cy+.68-a.carrier.position.y)<.002);
});
test('sustained opposed pulls split the log with each hand retaining its own piece',t=>{
 const {a,b,both,tile,hands,props}=opposite(t);
 b.target.x-=1.5;both(90);
 assert.equal(tile.groups.length,2);
 const l=props.hand[0].st,r=hands.parked.props[0].st;
 assert.ok(l!==r&&l.held&&r.held);
 assert.ok(Math.abs(a.mass+b.mass-4.2)<1e-6);
 assert.ok(tile.ellipsoids[l.g.indices[0]].cx<tile.ellipsoids[r.g.indices[0]].cx);
});
function surf(t,z,speed){
 const {props,tile}=setup(t,false,()=>0);
 props.endGrab();
 const st=tile.groups[0].manual;
 st.sleeping=st.supported=true;
 const sea={height:()=>-1,flow:()=>({x:0,z:0}),seaLevel:-1},stones=new RollingStones(sea,()=>0,0,0);
 const shore={props,sea,land:props.land,sim:props.view.activePhysics};
 const timber=stones.motion.timber=new TimberSwash(shore);
 const s=stones.track({x:0,z,baseH:0,grain:{ux:0,uz:1,length:.17,thickness:.14,relativeDensity:2.4,stone:true}});
 s.vz=s.speed=speed;
 const run=n=>{for(let i=0;i<n;i++){
  timber.prepare(1/24);props.stepDynamic(1/24,props.land);
  stones.motion.advance(stones.local,sea,()=>0,1/24,false);
 }};
 return {st,s,sea,run};
}
test('a fast stone pushes a grounded log without crossing it, but clears a raised branch',t=>{
 const {st,s,run}=surf(t,-.27,10);
 run(1);assert.ok(st.vz>1&&s.pz<st.dz-.13);
 const gap=surf(t,-.27,10);
 gap.st.dy=.4;gap.st.held=true;gap.st.tile.ellipsoids[0].cy+=.4;
 gap.run(1);assert.ok(gap.s.pz>.1&&gap.st.vz===0);
});
test('swash drives timber into a dry seated rock and pushes it through contact',t=>{
 const {st,s,sea,run}=surf(t,.24,0);
 sea.height=(_,z)=>z<.23?.106:-1;
 sea.flow=()=>({x:0,z:2});
 run(10);
 assert.ok(st.dz>.10&&s.pz>.26&&s.vz>0);
 assert.ok(s.pz>st.dz+.1);
});
test('a resting sand load follows the material frame, then slides off tilted wood',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 const tile=specimen(),wood=tile.ellipsoids[0],x=-10,z=-30;
 const bed=sim.matter.groundHeight(sim,x,z);
 Object.assign(wood,{cx:x,cy:bed+.19,cz:z,bz:.14,ny:.14});
 const g=tile.groups[0];Object.assign(g,{x,z,baseH:bed});
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const st=props._activateGroup('0,0',tile,g);
 const supports=sim.shore.strandBed=new StrandBed(sim,{_loadTile:()=>({groups:[]})},perchSurface);
 supports.index(st.key,tile,g);
 const r=.04,packets=[];
 for(let j=-2;j<=2;j++)packets.push({position:new Vector3(x+j*.085,bed+.74,z),radius:r,volume:4*Math.PI*r**3/3});
 const grains=packets.slice();
 const sand=sim.matter.addPackets(sim,'load',sim.groundMaterial,packets,true,undefined,true);
 sand.wet=sand.surfaceMoisture=.65;
 for(let i=0;i<160;i++)sim.step();
 assert.ok(packets.every(p=>p.resting&&p.strandId===st.key));
 props.tiles.set('0,0',tile);
 // Lift at the balance point so the sand stays on until the wrist turns.
 const point=new Vector3(x,bed+.19,z);
 physicalGrip(sim,point,.05);
 assert.equal(props.beginGrab(point,.05),1);
 assert.ok(!st.locked);
 const grip=sim.sphereGrip;
 grip.mass+=g.mass;
 grip.carrier={position:point.clone(),velocity:new Vector3(),move:p=>props.moveGrab(p)};
 grip.target.y+=1.6;grip.target.z+=.63;
 for(let i=0;i<130;i++)sim.step();
 assert.ok(grains.every(p=>p.position.y>bed+1.43&&p.position.z>z+.55));
 grip.tilt=1.04;
 for(let i=0;i<240;i++)sim.step();
 assert.ok(st.roll>1&&st.held);
 assert.ok(grains.every(p=>p.position.y<bed+.36&&!p.strandId));
 assert.ok(grains.some(p=>p.position.x<x-.49));
});

test('two different excavations remain supported and can be poured separately',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 const hands=new BeachHands(sim,null,sim.pondSea),loads=[];
 for(let i=0;i<2;i++){
  hands.select(i);
  const x=-10+i,z=-30,p=new Vector3(x,sim.matter.groundHeight(sim,x,z),z);
  physicalGrip(sim,p,.15);assert.ok(grabBulkMaterials(sim,null,p,.15));
  const c=sim.heldChunk;loads.push(c);
  sim.sphereGrip.mass+=c.body.mass();
  p.y+=.45;sim.sphereGrip.target.copy(p);moveChunk(sim,p);
 }
 assert.notEqual(loads[0].key,loads[1].key);
 for(let i=0;i<85;i++)sim.step();
 for(const c of loads)assert.ok(c.body.translation().y>c.cut.top.y+.28);
 assert.ok(sim.sandTerrain.parkedCut&&sim.sandTerrain.heldCut);
 dropBodies(sim);releaseChunk(sim);
 assert.ok(loads[0].body.isValid()&&!loads[1].body.isValid());
 for(let i=0;i<50;i++)sim.step();
 hands.select(0);assert.ok(sim.heldChunk.body.translation().y>loads[0].cut.top.y+.28);
 dropBodies(sim);releaseChunk(sim);
 assert.equal(sim.chunks.size,0);assert.ok(!sim.sandTerrain.heldCut&&!sim.sandTerrain.parkedCut);
});
test('two water scoops keep separate droplets, velocities and releases',()=>{
 const sea=new WindSea(1);sea.sampleTime(0);
 const hands=new BeachHands({},null,sea);
 const groups=[];
 for(let i=0;i<2;i++){
  hands.select(i);
  const p=new Vector3(i,sea.height(i,0)-.2,0);
  assert.ok(sea.liftSphere(p,.09));
  groups.push(sea.held);p.y+=.25;sea.moveLift(p);
 }
 sea.advance(.02);
 sea.release();
 assert.ok(groups[1].every(i=>!i.drop.held));
 assert.ok(groups[0].every(i=>i.drop.held));
 hands.select(0);assert.equal(sea.held,groups[0]);sea.release();
 assert.ok(sea.drops.every(d=>!d.held));
});
test('a drawn cord accepts two independently released XPBD attachments',()=>{
 const world=new RodWorld({gravity:0});
 const rod=world.add({points:Array.from({length:9},(_,i)=>[i*.1,0,0])});
 const sim={paintedHinges:{rodWorld:world},world:{gravity:new Vector3()}};
 const hands=new BeachHands(sim);
 for(let i=0;i<2;i++){
  hands.select(i);assert.equal(softGrip(sim,new Vector3(i*.8,0,0),.03),1);
  sim.sphereGrip.target.y+=.16;
 }
 for(let i=0;i<45;i++){hands.step(advancePhysicalGrip,1/90);world.advance(1/90);}
 assert.ok(rod.p[0].y>.05&&rod.p[8].y>.05);
 dropBodies(sim);assert.ok(!rod.otherHandGrip&&rod.handGrip);
 hands.select(0);dropBodies(sim);assert.ok(!rod.handGrip);
});
