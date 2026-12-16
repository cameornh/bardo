import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {CoastalPropsView,perchSurface} from '../src/asset-studio/coastal-props.js';
import {StrandBed} from '../src/asset-studio/island-shore/strand-bed.js';
import {grainTravel} from '../src/asset-studio/shore-bedload.js';
import {applyCut,pairWrack} from '../src/asset-studio/island-shore/strand-pull.js';
import {advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {createHabitat,habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';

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
function setup(t,wrack,bed){
 const land={height:()=>0,seed:1};
 const sim={world:{gravity:new Vector3(0,-9.81,0)},shore:{},matter:{groundHeight:(_,x,z)=>bed(x,z),parts:new Map()}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const tile=specimen(wrack);
 props.tiles.set('0,0',tile);props.land=land;
 const hand=new Vector3(wrack?.28:.68,wrack?.052:.075,0);
 const grip=sim.sphereGrip={target:hand.clone(),forceLimit:1650,bounded:true,items:[],packets:[],soft:[],mass:0};
 const n=props.beginGrab(hand,.035);assert.equal(n,1);
 grip.mass=props.hand[0].st.g.mass;
 grip.carrier={position:hand.clone(),velocity:new Vector3(),move:p=>props.moveGrab(p)};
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
