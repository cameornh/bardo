import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import R from '@dimforge/rapier3d-compat';
import {boxFaces,clip,hullShape} from '../src/asset-studio/fracture-cells.js';
import {cuttingEdges,cutCell,axes,piece,solidVolume} from '../src/asset-studio/island-shore/rock-shape.js';
import {mineralEdges,sweepEdges,scoreCut,contactStroke} from '../src/asset-studio/island-shore/cutting.js';
import {advanceEdges,cutFlexible} from '../src/asset-studio/island-shore/edge-contact.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {SettledEdits} from '../src/asset-studio/settled-edits.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {sourcePoint} from '../src/asset-studio/combustion-plume.js';
import {solveStock} from '../src/asset-studio/island-shore/stock-contact.js';
import {applyCut,sliceFibres} from '../src/asset-studio/island-shore/strand-pull.js';
import {RodWorld} from '../src/xpbd-rod.js';
import {createFabricBody} from '../src/fabric-mesh.js';
import {FabricContactWorld} from '../src/fabric-contact.js';

const V=(...p)=>new Vector3(...p);
const cobble={cx:0,cy:0,cz:0,ax:.1,ay:0,az:0,bx:0,by:0,bz:.07,nx:0,ny:.05,nz:0};
function strike(tangent=V(0,0,1)){
 const {a,b}=cutCell(cobble,V(1,0,0),null,Infinity,tangent);
 return [a,b].map(cell=>piece(cobble,cell,axes(cobble),V()));
}
function pass(){
 const edge=y=>[{a:V(0,y,-.012),b:V(0,y,.012),normal:V(0,-1,0),sharp:.75}];
 return sweepEdges(edge(.053),edge(-.013),1,1/24);
}

test('oblique blows leave different, finite cutting ridges and conserve stone',()=>{
 const [a,b]=strike();
 assert.ok(Math.abs(solidVolume(a)+solidVolume(b)-solidVolume(cobble))<1e-10);
 assert.equal(cuttingEdges(cobble).length,0);
 assert.notDeepEqual(a.planes,strike(V(0,0,-1))[0].planes);
 const ridges=[...cuttingEdges(a),...cuttingEdges(b)];
 assert.ok(ridges.some(r=>r.angle<Math.PI/2));
 for(const {a,b} of ridges)assert.ok(a.distanceTo(b)>0);
 const s=mineralEdges(b,new Quaternion(),V(),'pebble-quartz'),prev=s.map(e=>({...e}));
 assert.equal(sweepEdges(prev,s,.4,1/24).length,0);
 assert.equal(contactStroke(pass(),V(0,0,.1),V(0,0,.2),.002),undefined);
});

test('an axial split costs less than cross cutting and a blunt ridge takes more strokes',()=>{
 function strokes(grain,sharp){
  const row={},material={fractureGrain:.92,cutEnergy:4200};
  for(let i=1;i<500;i++){
   const hit={stroke:V(1,0,0),sweep:{work:sharp*.2}};
   if(scoreCut(hit,row,grain,.015,material))return i;
  }
 }
 assert.ok(strokes(V(1,0,0),1)<strokes(V(0,1,0),1));
 assert.ok(strokes(V(1,0,0),.09)>strokes(V(1,0,0),1));
});

function scene(){
 const lib=seedLibrary();installCoastalMaterials(lib,true);
 const world=new MaterialWorld(lib.materials);world.liquids=new LiquidHeat();
 world.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});world.fire=new FireDynamics(world);
 const sim={world:{gravity:V(0,-9.81,0)},wind:{heading:0,speed:0},time:0,materialWorld:world,chunks:new Map(),bodies:new Map(),matter:{groundHeight:()=>0,parts:new Map(),beds:new Map()},pondSea:{height:()=>-1}};
 const wood={timber:true,x:4,z:4,r:.23,id:0,indices:[0],mass:.08,baseH:0,itemIndices:[0]};
 const row={cx:4,cy:.01,cz:4,ax:.23,ay:0,az:0,bx:0,by:0,bz:.01,nx:0,ny:.01,nz:0,anchor:wood};
 const tile={groups:[wood],ellipsoids:[row],items:[{x:4,y:.01,z:4,r:.23,anchor:wood,materialId:'driftwood'}]};
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{
  view:{activePhysics:sim,islandShore:true},tiles:new Map([['0,0',tile]]),cuts:new Map(),
  settledEdits:new SettledEdits(),dynamicGroups:new Map(),_loadTile:key=>key==='0,0'?tile:{groups:[]}});
 sim.shore={sim,props,stones:{local:new Map()}};
 return {sim,props,tile,wood,row,world};
}

test('a knapped face moving through timber produces independent, replayable halves',()=>{
 const {sim,tile,wood,props}=scene(),e=strike()[1];
 const stone={id:1,indices:[1],x:4,z:4,r:.15};
 tile.groups.push(stone);tile.ellipsoids.push(e);
 const rotation=new Quaternion();
 const edge=mineralEdges(e,rotation,V(),'pebble-quartz').sort((a,b)=>b.sharp-a.sharp)[0];
 rotation.setFromUnitVectors(edge.normal,V(0,-1,0));
 const offset=edge.a.clone().lerp(edge.b,.5).applyQuaternion(rotation);
 e.cx=4-offset.x;e.cz=4-offset.z;
 const s={held:true,carrier:{tile,swashHeld:{}},groupId:1,stone:'pebble-quartz',generation:1,rotation,invMass:.5};
 sim.shore.stones.local.set('stone',s);
 e.cy=.12-offset.y;
 advanceEdges(sim.shore,1/24);
 assert.equal(tile.groups.length,2);
 e.cy=.005-offset.y;
 advanceEdges(sim.shore,1/24);
 assert.equal(tile.groups.length,3);
 const other=tile.groups[2];
 assert.ok(other.manual&&wood.manual&&other.manual!==wood.manual);
 assert.ok(Math.abs(wood.mass+other.mass-.08)<1e-10);
 const replay=scene().tile;
 applyCut(replay,props.cuts.get('0,0')[0]);
 assert.equal(replay.groups[1].mass,other.mass);
});

test('a charred log thins, splits lengthwise and carries its fuel and water to both pieces',()=>{
 const {tile,sim,props,wood,row,world}=scene();
 const site=world.target(sim,{point:V(4,.01,4),propGroup:wood});
 assert.ok(world.apply(site,'bulkHeat',1.8));
 for(let i=0;i<68;i++){sim.time+=.125;world.step(sim,.125);}
 const hot=tile.ellipsoids.find(e=>e.band===site.stock.band);
 assert.ok(wood.mass<.08&&hot.bz<.01&&hot.char>0);
 assert.ok(tile.ellipsoids.some(e=>e.bz>hot.bz));
 assert.ok(sourcePoint(site,()=>.34,sim,3).every(Number.isFinite));
 const kg=wood.mass,water=[...world.lightning.sites.values()].reduce((sum,s)=>sum+s.water,0);
 assert.ok(sliceFibres(props,wood.manual,V(4,.01,4),V(0,0,1),true));
 assert.ok(tile.ellipsoids.every(e=>e.ax<=.23&&Math.abs(e.bz)<.009));
 assert.ok(Math.abs(tile.groups.reduce((a,g)=>a+g.mass,0)-kg)<1e-8);
 const fuel=[...world.lightning.sites.values()];
 assert.equal(fuel.length,6);
 assert.ok(Math.abs(fuel.reduce((a,s)=>a+s.water,0)-water)<1e-9);
 assert.ok(Math.abs(fuel.reduce((a,s)=>a+s.fuel*s.mass,0)-kg)<1e-8);
});

test('a real rod and a triangle sheet lose load paths through the cut',()=>{
 const rodWorld=new RodWorld(),rod=rodWorld.add({points:[[-.2,0,0],[-.05,0,0],[.05,0,0],[.2,0,0]],radius:.002,pins:[0],extensionLimit:.05});
 const triangles=[0,1,2],body=createFabricBody({positions:[-.1,0,0,.1,0,0,.1,0,.2],triangles,material:{density:.2}});
 const fabrics=new FabricContactWorld();fabrics.add(body,triangles);
 const total=rod.mass.reduce((a,b)=>a+b);
 cutFlexible({paintedHinges:{rodWorld},fabrics},pass());
 assert.ok(Math.abs(total-rod.mass.reduce((a,b)=>a+b))<1e-12);
 assert.ok(rod.p[2].length()<1e-7&&rod.p[2].equals(rod.p[3]));
 assert.deepEqual(rod.edges.map(e=>!!e.cut),[false,false,true,false,false]);
 assert.ok(body.broken&&body.links.some(l=>l.broken));
 assert.equal(fabrics.contacts.surfaces.get(body).faceEnabled(0),false);
 for(const p of rod.p.slice(3))p.x+=.2;
 rod.begin(1/120,0);
 rod.solve(1/120,false);rod.limitExtension();
 assert.ok(rod.p[3].x-rod.p[2].x>.19);
});

test('a strike releases a real stem and a loose leaf survives wind hand-off',async()=>{
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const {exampleWorlds}=await import('../src/asset-studio/example-worlds.js');
 const {cutRigid}=await import('../src/asset-studio/island-shore/edge-contact.js');
 const {cutBlade}=await import('../src/asset-studio/island-shore/blade-cut.js');
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const sim=await StudioPhysics.create(lib,'world');
 function through(p){
  const sweeps=pass();
  for(const {e,old} of sweeps)for(const edge of [e,old]){edge.a.add(p);edge.b.add(p);}
  return sweeps;
 }
 try{
  const {stand}=sim,site=[...stand.planted.values()][0],state=stand.activate(site);
  const r=state.records[0],m=sim.paintedHinges.parts.get(r.key)[0].mark;
  const mid=V(...m.root).addScaledVector(V(...m.axis),m.length*.75)
   .addScaledVector(V(...m.up),m.length*m.curl*.48*.75**2).applyMatrix4(r.matrix);
  const {props,tile}=scene();
  props._loadTile=()=>tile;
  const prior=sim.shore;
  sim.shore={props};
  const skin=r.field.sites[0],kg=r.mass;
  skin.fuel=.46;skin.charFuel=.11;skin.strength=.49;
  const {burnStem}=await import('../src/asset-studio/island-shore/fibre-heat.js');
  burnStem(r);
  assert.ok(r.mass<kg&&r.mass>0);
  assert.ok(cutBlade(sim,through(mid),r,mid,.2));
  assert.ok(tile.groups.at(-1).blade&&tile.groups.at(-1).manual);
  assert.ok(!r.field.sites.some(s=>s.mark===m.id));
  stand.release(state);
  sim.shore=prior;
  const restored=stand.activate(site).records[0];
  assert.ok(sim.paintedHinges.parts.get(restored.key)[0].severed);
  assert.equal(restored.field.sites[0].fuel,.46);
  assert.ok(Math.abs(restored.mass-r.mass)<1e-5&&restored.materialStrength<1);
  const center=V(...restored.field.shapes[0].center).applyMatrix4(restored.matrix);
  for(let i=0;i<50;i++)if(cutRigid(sim,through(center),center,.2))break;
  const cut=sim.joints.find(l=>l.severed);
  assert.ok(cut);
  for(let i=0;i<4;i++)sim.step();
  assert.ok(cut.child.jointBroken);
 }finally{sim.dispose();}
});

test('repeated edge strokes at the same section fell a coastal sand pine',async()=>{
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const {exampleWorlds}=await import('../src/asset-studio/example-worlds.js');
 const {cutRigid}=await import('../src/asset-studio/island-shore/edge-contact.js');
 const sim=await StudioPhysics.create(exampleWorlds.find(t=>t.id==='wetland').create(null,2187),'world');
 try{
  const {stand}=sim,variant=stand.assets.findIndex(a=>a.id==='example-sand-pine');
  const tree=stand.activate({...stand.planted.values().next().value,id:'test-pine',x:12,variant});
  const trunk=tree.records[0],center=V(...trunk.field.shapes[0].center).applyMatrix4(trunk.matrix);
  const edge=x=>[{a:center.clone().add(V(x,0,-.032)),b:center.clone().add(V(x,0,.032)),normal:V(-1,0,0),sharp:.78}];
  const chop=()=>cutRigid(sim,sweepEdges(edge(.26),edge(.02),1.7,1/24),center,.35);
  assert.equal(chop(),false);
  assert.ok(tree.links[0].kerf>0&&!trunk.jointBroken);
  for(let i=0;i<150;i++)if(chop())break;
  for(let i=0;i<4;i++)sim.step();
  assert.ok(trunk.jointBroken);
 }finally{sim.dispose();}
});

test('a fire beneath a span weakens the middle under gravity before consuming the ends',()=>{
 for(const supported of [true,false]){
   const {tile,sim,props,wood,row,world}=scene();
   Object.assign(wood,{mass:4.2,r:1.1});
   Object.assign(row,{cy:.22,ax:1,bz:.034,ny:.034});
   sim.matter.groundHeight=(_,x)=>(supported||Math.abs(x-4)>.88) ? .186 : 0;
   const s=world.target(sim,{point:V(4,.22,4),propGroup:wood});
   sim.groundMaterial=world.palette.get('sand');
   sim.R={Ray:class{}};sim.world.castRay=()=>null;
   const kindling=world.fire.admit({key:'kindling',position:V(4,.015,4),r:.155,
    offset:.015,material:world.palette.get('driftwood')});
   kindling.water=0;world.apply(kindling,'heat',5);
   const land={height:x=>sim.matter.groundHeight(null,x)};
   for(let i=0;i<2400&&tile.groups.length===1;i++){
    sim.time+=.125;world.step(sim,.125);
    for(let j=0;j<15;j++)solveStock(props,1/120,land);
   }
   assert.ok(s.fuel<.9&&s.fuel>0);
   assert.equal(tile.groups.length,supported?1:2);
   const ends=tile.ellipsoids.filter(e=>Math.abs(e.cx-4)>.85);
   assert.ok(ends.length>=2&&ends.every(e=>(e.left??1)>.99));
   assert.ok(tile.groups.every(g=>g.mass>1.9));
   if(!supported){
    for(let i=0;i<240;i++)solveStock(props,1/120,land);
    const [a,b]=tile.groups.map(g=>g.manual);
    assert.ok(a.roll*b.roll<0&&a.dy<-.06&&b.dy<-.06);
   }
 }
});

test('spending separation work alone cannot change the geometry or sharpness of a ridge',()=>{
 const rock=strike()[1],edges=()=>mineralEdges(rock,new Quaternion(),V(),'pebble-quartz');
 const before=edges(),index=before.findIndex(e=>e.sharp>.01),e=before[index];
 assert.ok(index>=0);
 scoreCut({stroke:V(0,-1,0),sweep:{e,work:4}}, {},V(1,0,0),.1,{cutEnergy:2500});
 assert.deepEqual(edges(),before);
});

function passTimber(va,vb,dt,materialId='pebble-quartz',stationary=false){
 const {sim,props,wood,tile,row}=scene(),events=[];
 const s={stone:materialId,groupId:1,faceted:true,tile:'0,0',rotation:new Quaternion().setFromUnitVectors(V(1,0,0),V(0,-1,0)),
  invMass:.5,radius:.04,px:4,pz:4,floor:.04,dx:0,dz:0,lift:0,vx:0,vy:va,vz:0,wx:0,wy:0,wz:0,awake:!stationary};
 const edge={cx:4,cy:.07,cz:4,ax:.03,ay:0,az:0,bx:0,by:.03,bz:0,nx:0,ny:0,nz:.02,
  planes:[[-1,0,0,1],[.18,1,0,.18,1],[.18,-1,0,.18],[0,0,1,1],[0,0,-1,1]]};
 tile.ellipsoids.push(edge);
 tile.groups.push({id:1,x:4,z:4,r:.06,baseH:s.floor,indices:[1]});
 wood.mass=2;
 const st=props._activateGroup('0,0',tile,wood);
 sim.shore.stones.local.set('tool',s);
 sim.shore.onContactWork=e=>events.push(e);
 advanceEdges(sim.shore,dt);
 s.lift+=dt*va;
 st.dy+=dt*vb;st.vy=vb;
 props._applyGroupTransform(st);
 advanceEdges(sim.shore,dt);
 return {events,s,st,kerf:row.kerf??0};
}
test('timber and a sharp edge see relative motion, including a sleeping edge and a common translation',()=>{
 for(const dt of [1/24,1/48]){
  const still=passTimber(-3,-3,dt);
  assert.equal(still.kerf,0);assert.equal(still.events.length,0);
  const strokes=[passTimber(-1,0,dt),passTimber(0,1,dt,'pebble-dark',true),passTimber(2,3,dt)];
  for(const {events,kerf,s,st} of strokes){
   assert.equal(events.length,1);
   assert.ok(kerf>0&&kerf<1);
   assert.ok(Math.abs(kerf-strokes[0].kerf)<1e-9);
   const {speed,impulse,work}=events[0];
   assert.ok(Math.abs(1-speed)<1e-9);
   assert.ok(Math.abs(s.vy-st.vy+1-impulse)<1e-9);
   assert.ok(Math.abs(.5*(1-(s.vy-st.vy)**2)-work)<1e-9);
  }
 }
});

test('a non-mineral rigid wedge wakes untouched stock and recoils on its first cut',async t=>{
 await R.init();
 const {sim,wood,row}=scene();
 const world=new R.World(sim.world.gravity);
 t.after(()=>world.free());
 const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(4,.01,3.95));
 let faces=boxFaces({center:[0,0,0],half:[.03,.03,.02]});
 for(const sign of [1,-1]){
  const n=V(.18,sign,0);
  faces=clip(faces,n.clone().normalize(),.0054/n.length(),'slice');
 }
 const shape=hullShape(faces,'driftwood');
 const vertices=faces.flatMap(f=>f.points.flatMap(p=>p.toArray()));
 world.createCollider(R.ColliderDesc.convexHull(new Float32Array(vertices)).setMass(2),body);
 body.setRotation(new Quaternion().setFromAxisAngle(V(0,1,0),-Math.PI/2),true);
 body.setLinvel(V(0,0,1),true);
 sim.bodies.set('wedge',{body,field:{shapes:[shape]},probeCenter:V(),probeRadius:.05,cutFactory:true,scale:V(1,1,1)});
 advanceEdges(sim.shore,.02);
 assert.equal(wood.manual,undefined);
 body.setTranslation(V(4,.01,3.97),true);
 advanceEdges(sim.shore,.02);
 assert.ok(row.kerf>0&&row.kerf<1);
 assert.ok(wood.manual.vz>0&&body.linvel().z<1);
 assert.ok(Math.abs(2*body.linvel().z+wood.mass*wood.manual.vz-2)<1e-6);
});
