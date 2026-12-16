import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Pools,samplePool} from '../src/asset-studio/shore-trial/pools.js';
import {PoolView,coupleHeight} from '../src/asset-studio/shore-trial/pool-view.js';
import {ShoreCoupling,refreshStormRoots} from '../src/asset-studio/shore-trial/coupling.js';
import {weatherGrains,solidBed} from '../src/asset-studio/shore-trial/structure.js';
import {struggle} from '../src/asset-studio/shore-trial/struggle.js';
import {roundedHandful} from '../src/asset-studio/shore-trial/handful.js';
import {waterline} from '../src/asset-studio/shore-trial/index.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {waveHeight,evaluateWaveCaustic} from '../src/asset-studio/wave-surface.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {physicalGrip,gripAcceleration,handForce} from '../src/asset-studio/physical-hand.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';

function balance(p){
 const residual=p.volume()+p.transit+p.infiltration-p.initial-p.exchange;
 assert.ok(Math.abs(residual)<1e-9,'balance error '+residual);
 assert.ok([...p.cells.values()].every(c=>c.d>=0&&Number.isFinite(c.d)));
}
test('a scoop crosses 120 m, fills an inland hollow, drains and stays in the worker snapshot',()=>{
 const sea=new WindSea(0,0,0);sea.seaLevel=.4;
 const ground=(x,z)=>x<50?0:1+.25*Math.min(1,Math.hypot(x-120,z));
 const p=sea.pools=new Pools(sea,ground);
 assert.ok(sea.liftSphere(new Vector3(0,.28,0),.18,ground));
 const v=p.transit;assert.ok(v>.018&&v<.025);balance(p);
 assert.ok(sea.height(0,0)<.25);
 sea.release();
 for(const d of sea.drops){d.x+=120;sea.returnDrop(d);sea.returnDrop(d);}
 assert.ok(Math.abs(p.returned-v)<1e-10);balance(p);
 for(let i=0;i<40;i++)p.advance(1/24);
 balance(p);
 const cell=p.get(120,0),h=cell.surface;
 assert.ok(h>1.02&&cell.wet===1);
 const snapshot=Pools.fromSnapshot(structuredClone(p.snapshot())).cells;
 assert.equal(samplePool(snapshot,120,0,0),h);
 const u={},cache=new PoolView(u);
 cache.update(p,{x:0,z:0});cache.update(p,{x:120,z:0});cache.tex.dispose();
 assert.equal(cell.surface,h);
 for(let i=0;i<80;i++)p.advance(1/24);
 assert.ok(cell.surface<h);balance(p);
});
test('water flows both directions across open faces and responds to moving obstacles',()=>{
 let level=.05,bed=0;
 const sea={time:0,openHeight:()=>level,ripple(){}},p=new Pools(sea,(x,z)=>Math.abs(x)+Math.abs(z)<.2?bed:0);
 p.activate(0,0);const count=p.cells.size;
 level=.23;
 for(let i=0;i<80;i++)p.advance(.04);
 assert.ok(p.exchange>0&&p.get(0,0).d>.06);balance(p);
 const edge=p.get(.875,0);
 assert.ok(edge.weight>0&&edge.weight<1&&edge.vx<0);
 assert.equal(Pools.fromSnapshot(p.snapshot()).get(.875,0).vx,edge.vx);
 const high=p.exchange;bed=.6;level=.012;
 for(let i=0;i<90;i++)p.advance(.04,true);
 assert.ok(p.exchange<high&&p.get(0,0).d<.001);assert.equal(count,p.cells.size);balance(p);
});
test('a downhill pour crosses its initial footprint and wets new cells without conjuring a wave',()=>{
 const sea={time:0,seaLevel:0,openHeight:()=>0,ripple(){}};
 const p=new Pools(sea,(x,z)=>Math.max(.6,2-.2*x)+Math.abs(z));
 p.activate(0,0,.16);const count=p.cells.size;
 p.initial=p.transit=.035; // Start with 35 L in the hand above a dry slope.
 p.land({poolVolume:.035,x:0,z:0,r:.16,vy:-2});
 for(let i=0;i<140;i++){p.advance(1/24);sea.time+=1/24;}
 balance(p);
 assert.ok(p.cells.size>count&&[...p.cells.values()].some(c=>c.x>1.4&&c.wet>.1));
 assert.equal(p.exchange,0);
});
test('a grounded span can have an open waterway and exposed faces weather before the core',()=>{
 const packets=[{radius:.1,position:new Vector3(0,.4,0),contacts:1},{radius:.1,position:new Vector3(0,.1,0),contacts:8}];
 const st={shoreBed:{islands:[{packets,bounds:{x0:0,x1:0,z0:0,z1:0},radius:.1}]}};
 assert.equal(solidBed(st,0,0,0),.2);
 const sea={height:()=>-1,flow:()=>({x:2,z:0})},group={groundTool:true,capillary:true,packets,wet:1};
 const sim={pondSea:sea,matter:{parts:new Map([['sand',group]])}},pools=new Map();
 for(let i=0;i<100;i++)weatherGrains(sim,.2,pools);
 assert.ok(packets[0].shoreWet<packets[1].shoreWet);
 sea.height=()=>.6;
 for(const p of packets)p.body={wakeUp(){},mass:()=>1,applyImpulse(){}};
 for(let i=0;i<25;i++)weatherGrains(sim,.2,pools);
 assert.ok(packets.every(p=>!p.scoured));
 for(let i=0;i<150;i++)weatherGrains(sim,.2,pools);
 assert.ok(packets[0].scoured&&!packets[1].scoured);
});
test('carried animals actively resist lateral pull, then depart frightened',()=>{
 const a={speciesId:'american-oystercatcher',len:.5,id:'a',alive:true,x:1,z:1,stateLabel:'resting'},g={mass:6.75},force=new Vector3(80,10,0);
 const release=struggle(g,[{animal:a,offset:new Vector3()}]);
 g.struggle(force,{velocity:new Vector3()},.03);
 assert.ok(force.x<80&&force.y===10&&a.fear===1&&a.phase>0);
 const lift=new Vector3(0,100,0);
 g.struggle(lift,{velocity:new Vector3(0,2,0)},.03);
 assert.ok(lift.y<100);
 release();assert.ok(a.vx<0&&a.panicTimer>1&&a.alertStage===2&&!g.struggle);
 assert.equal(struggle(g,[{animal:{...a,sessile:true},offset:new Vector3()}]),undefined);
});
test('overwash retires stale terrain and canopy jobs without deleting the plant renderer',()=>{
 const stale=()=>new Map([['a',{}]]),mesh={},r={tiles:stale(),macroTiles:stale(),horizonTiles:stale(),
  group:{children:[mesh]},canopy:{pending:stale(),queue:[{}]},signature:'old'};
 refreshStormRoots(r);
 assert.deepEqual(r.group.children,[mesh]);
 assert.equal(r.tiles.size+r.macroTiles.size+r.horizonTiles.size+r.canopy.pending.size+r.canopy.queue.length,0);
 assert.equal(r.signature,undefined);
});
test('real mixed grab produces focused waves, finite drops and a supported 3D deposit',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 const st=sim.sandTerrain,sea=sim.pondSea;
 sim.shore=new ShoreCoupling(sim);
 const {x,y:z}=waterline(st.base.landscape,sea.seaLevel),point=new Vector3(x,st.height(x,z),z);
 sea.seaLevel=point.y+.10;sea.setWind(0,0,0);sea.sampleTime(.5);
 const prior=evaluateWaveCaustic(sea,x,z,.35);
 physicalGrip(sim,point,.21,{});assert.ok(grabBulkMaterials(sim,sea,point,.21));
 const g=sim.sphereGrip,c=sim.heldChunk;
 assert.equal(g.forceLimit,2*handForce);g.mass=10;assert.equal(gripAcceleration(g),165);
 const mesh=roundedHandful(c.cut,c.material,c.wet);
 assert.equal(mesh.instanceCount,768);
 const {center,surfaceNormal}=mesh.attributes;
 assert.ok(mesh.boundingBox.max.y>0&&mesh.boundingBox.min.y<0);
 for(let i=0;i<mesh.instanceCount;i++){
  const position=new Vector3().fromBufferAttribute(center,i);
  assert.ok(mesh.boundingBox.containsPoint(position));
  assert.ok(Math.abs(new Vector3().fromBufferAttribute(surfaceNormal,i).length()-1)<1e-5);
 }
 mesh.dispose();
 assert.ok(sea.held.length&&sea.pools.transit>0);
 assert.ok(Math.abs(prior-evaluateWaveCaustic(sea,x,z,.35))>.01);
 assert.ok(coupleHeight(waveHeight).includes('poolAt(p)'));
 dropBodies(sim);releaseChunk(sim);sea.release();
 for(let i=0;i<300;i++)sim.step();
 balance(sea.pools);assert.ok(Math.abs(sea.pools.transit)<1e-9);
 assert.ok(sea.pools.cells.size<1600);
 assert.ok(sim.matter.capillary.links.size);
 assert.ok(sim.matter.capillary.islands.some(i=>i.support&&i.packets.length>1));
 sim.shore.dispose();assert.equal(sea.pools,undefined);
});
test('two footings and a separate wet lintel hold an opening until surf removes support',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','starter');t.after(()=>sim.dispose());
 const sea=sim.pondSea=new WindSea(0,0,0);sea.seaLevel=-1;sim.pondDensity=1000;
 sim.shore=new ShoreCoupling(sim);
 const y0=sim.matter.groundHeight(sim,0,0);
 const r=.08,grain=(i,j)=>({radius:r,volume:4*Math.PI*r**3/3,position:new Vector3(i*2*r,y0+(2*j+1)*r,0)});
 function place(id,packets){
  const g=sim.matter.addPackets(sim,id,sim.groundMaterial,[...packets],true,undefined,true);
  g.wet=g.surfaceMoisture=1;
  for(const p of packets)p.shoreWet=1;
 }
 const step=n=>{for(let k=0;k<n;k++)sim.step();};
 place('left',[grain(-2,0),grain(-2,1)]);
 place('right',[grain(2,0),grain(2,1)]);
 step(60);
 const top=[-2,-1,0,1,2].map(i=>grain(i,2));place('top',top);
 step(180);
 const base=sim.matter.groundHeight(sim,0,0);
 t.diagnostic('opening '+(top[2].position.y-r-base)+' · links '+sim.matter.capillary.links.size);
 assert.ok(top[2].position.y-r-base>.24);
 assert.ok(sim.sandTerrain.shoreBed.islands.some(i=>i.packets.length===9));
 assert.equal(solidBed(sim.sandTerrain,0,0,base),base);
 sea.seaLevel=.6;sea.flow=()=>({x:2,y:0,z:0});
 for(let n=0;n<240;n++)weatherGrains(sim,.167,sim.shore.pools);
 step(180);
 assert.ok(top[2].scoured);
 assert.ok(top[2].position.y<.28||!sim.matter.parts.has('top/sand'));
});
