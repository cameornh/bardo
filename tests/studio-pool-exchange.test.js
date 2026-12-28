import assert from 'node:assert/strict';
import test from 'node:test';
import {WindSea} from '../src/asset-studio/ocean.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {GroundCuts} from '../src/asset-studio/ground-tools.js';
import {LooseMatter} from '../src/asset-studio/loose-matter.js';
import {MaterialBed} from '../src/asset-studio/material-bed.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {AREA,CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';

const dt=1/24;
function budget(p){
 const residual=p.volume()+p.transit+p.infiltration-p.initial-p.exchange;
 assert.ok(Math.abs(residual)<1e-9,'water balance '+residual);
}

test('cuts and replacement solid beds update the active grid and open edge even in still air',()=>{
 const land={height:()=>-.4},sand=new WindSand(land),matter=new LooseMatter();
 const groundMaterial=seedLibrary().materials.find(m=>m.id==='sand');
 const sim={sandTerrain:new SandTerrain(sand,groundMaterial),pondSea:new WindSea(),groundMaterial,
  cuts:new GroundCuts(),matter};
 const shore=new ShoreCoupling(sim),p=shore.pools;
 p.momentum=new FaceMomentum();
 p.screens(new Map([[0,{x:0,z:0,k:0,weight:1}]]));
 const check=()=>{
  shore.step(dt);
  assert.equal(p.get(0,0).bed,matter.groundHeight(sim,0,0));
  assert.equal(p.boundary.get(key(1,0)).bed,matter.groundHeight(sim,CELL,0));
  budget(p);
  return p.get(0,0).bed;
 };
 const initial=check();
 sim.cuts.displace(0,0,.03,.7);
 const pressed=check();
 assert.ok(pressed<initial);
 sim.cuts.relax(dt);
 assert.ok(check()>pressed);
 sim.cuts=new GroundCuts();
 assert.equal(check(),initial);
 const pour=(volume,liquid=false)=>{
  const layer=new MaterialBed(groundMaterial,liquid,sim);
  assert.ok(layer.add(0,0,volume));
  matter.beds.set('deposit',layer);
  return layer;
 };
 pour(.002);
 const thick=check();
 const thin=pour(.001);
 assert.ok(check()<thick);
 thin.add(0,0,.001);
 assert.equal(check(),thick);
 matter.beds.clear();
 assert.equal(check(),initial);
 pour(.002,true);
 assert.equal(check(),initial);
 assert.equal(sand.version,0);
});

test('edits to a distant mound preserve current across shelves and submerged branches',()=>{
 const make=()=>{
  const p=new Pools({openHeight:()=>.31},()=>0);
  p.momentum=new FaceMomentum();
  const patch=new Map();
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
   const k=key(i,j);
   patch.set(k,{k,x:i*CELL,z:j*CELL,weight:1,bed:0,h:0});
  }
  p.seat(patch,.31);
  const screen={...patch.get(0),spans:[[.08,.18]]};
  p.screens(new Map([[0,screen]]));
  p.fluidLoad({x:0,z:0,jx:.4,jy:-.1,jz:-.25,dt});
  p.advance(dt);
  return p;
 };
 const a=make(),b=make();
 const parts=p=>Array.from(a.cells.keys(),k=>{
  const c=p.cells.get(k);
  return [c.d,c.vx,c.vz,c.qx,c.qz,c.age,c.finite];
 });
 assert.ok(parts(a).some(r=>Math.abs(r[3])>.0001&&Math.abs(r[4])>.0001));
 for(const x of [14,14.6,null]){
  b.barriers(x?[{packets:[{position:{x,z:2}}]}]:[],1,0);
  assert.deepEqual(parts(b),parts(a));
  for(let i=0;i<4;i++){
   a.advance(dt,true);b.advance(dt,true);
   assert.deepEqual(parts(b),parts(a));
   budget(a);budget(b);
  }
  assert.deepEqual(b.bedImpulse,a.bedImpulse);
 }
});

test('reorienting a barrier changes the sheltered side and a newly dry face cuts off flow',()=>{
 const sea={openHeight:()=>.25};
 let raised=false;
 const p=new Pools(sea,(x,z)=>raised&&x===CELL&&Math.abs(z)<.5?.8:0);
 p.momentum=new FaceMomentum();
 const mound=[{packets:[{position:{x:0,z:0}}]}];
 p.barriers(mound,1,0);
 assert.equal(p.get(.25,0).lee,true);
 p.barriers(mound,-1,0);
 assert.equal(p.get(.25,0).lee,false);
 assert.equal(p.get(-.25,0).lee,true);
 const c=p.get(0,0);
 c.qx=.03;
 // Move the water above the rising step to the reservoir so the face
 // actually dries. Raising a submerged bed alone displaces a wet column.
 raised=true;
 for(const r of p.cells.values())if(p.ground(r.x,r.z)>0){
  p.exchange-=r.d*AREA;r.d=0;
 }
 p.advance(dt,true);
 assert.equal(c.qx,0);
 assert.equal(p.get(CELL,0).d,0);
 budget(p);
});

test('shared wave samples follow changing forcing and retire with their final column',()=>{
 const sea=new WindSea(6.8,220,.23);
 const land={seed:2187,coastVersion:1,barrierRevision:0,
  shoreDistance:(x,z)=>.42*x-.91*z,height(x,z){return .04*this.shoreDistance(x,z)-.09*this.barrierRevision;}};
 sea.coastal={land,waveDecayLen:18};
 const direct={openHeight:(x,z,rings)=>sea.openHeight(x,z,rings)};
 const pools=[sea,direct].map(ocean=>{
  const p=new Pools(ocean,(x,z)=>land.height(x,z));
  p.momentum=new FaceMomentum();
  return p;
 });
 for(let i=0;i<36;i++){
  if(i===8)sea.setWind(8,110,.24);
  if(i===13)land.barrierRevision++;
  if(i===18)sea.coastal.waveDecayLen=3;
  if(i===25)sea.breakCrest(0,0,.45,.8,.2,true);
  sea.seaLevel=.11*Math.cos(i*.15);
  sea.sampleTime(i*dt);
  for(const p of pools){
   if(i%10===0)p.activate(i*.06-1,-.5,.25);
   if(i%6===0)p.fluidLoad({x:-.5,z:.25,jx:.016,jy:.008,jz:-.01,dt});
   p.advance(dt,i===13);
   budget(p);
  }
  const [a,b]=pools;
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.equal(a.exchange,b.exchange);
  assert.equal(a.volume(),b.volume());
 }
 const p=new Pools({openHeight:()=>0},()=>1);
 // Keep one region active while travelling. Old exterior points must
 // leave with their columns even if the entire grid never empties.
 for(let i=0;i<8;i++){
  p.activate(10*i,0);
  for(const c of p.cells.values())if(c.x>10*i-1)c.finite=1;
  p.advance(dt);
  assert.ok(p.boundary.size>0);
  for(const c of p.cells.values())if(c.x>10*i-1)c.finite=0;
  p.activate(-10,0);
  for(let j=0;j<40;j++){
   p.get(-10,0).age=0;
   p.advance(dt);
  }
  assert.ok(p.cells.size>0);
  assert.equal(p.boundary.size,0);
  assert.equal(p.fringe.size,0);
  assert.equal(p.gauges.size,4);
 }
 for(let j=0;j<40;j++)p.advance(dt);
 for(const m of [p.cells,p.blocks,p.gauges,p.fringe,p.boundary])assert.equal(m.size,0);
});
