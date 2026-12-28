import test from 'node:test';
import assert from 'node:assert/strict';
import {SandBearing} from '../src/asset-studio/island-shore/sand-bearing.js';
import {BedPores} from '../src/asset-studio/island-shore/bed-pores.js';
import {packingLimit,resistance} from '../src/asset-studio/island-shore/pore-stress.js';
import {CELL} from '../src/asset-studio/island-shore/hydraulic-grid.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {CELL as EDIT} from '../src/asset-studio/ground-tools.js';

const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const radius=.118,weight=73*9.81;
const sand={phase:'granular',density:1600,porosity:.4,friction:.6,permeability:2e-10};

test('isolated rim projection can still run without a terrain survey',()=>{
 const soil=new SandBearing({groundMaterial:sand});
 const out=new Float32Array(4);
 soil.displace({},1,1,.03,.08,.01);
 assert.equal(soil.pack(out,{x:1,z:1}),1);
 soil.advance(.3);
 assert.equal(soil.pack(out,{x:1,z:1}),0);
});

function site(material=sand){
 const land={depth:.4,head:0,barrierRevision:0,aquiferHead(){return this.head;},
  sedimentAt(){return {d:1,sheet:0,shoal:this.depth,cut:0};}};
 const terrain=new SandTerrain({height:()=>0,landscape:land},material);
 const sea={level:0,height(){return this.level;}};
 const sim={groundMaterial:material,sandTerrain:terrain,pondSea:sea};
 const soil=new SandBearing(sim);
 const read=(x=0,z=0)=>soil.column(x,z,terrain.height(x,z),sea.level);
 const load=(who={},x=0,z=0,force=weight,r=radius)=>
  soil.load(who,x,z,terrain.height(x,z),sea.level,r,force/(Math.PI*r*r));
 return {soil,sim,land,terrain,sea,read,load};
}

test('drainage leaves a firmer footprint while conserving grain volume and the elevation of the substrate',()=>{
 const {soil,load,read,terrain}=site(),fresh=read();
 const bearing=c=>resistance(c,radius,1,c.drop).bearing;
 let last=fresh,increment=Infinity,peak=Infinity;
 for(let i=0;i<20;i++){
  const who={},loaded=load(who);
  close(loaded.drop,last.drop);
  assert.ok(loaded.excess>0&&loaded.excess<peak);
  peak=loaded.excess;
  soil.release(who);
  soil.advance(30);
  const c=read();
  close(c.excess,0);
  assert.ok(c.drop>last.drop&&c.drop-last.drop<increment);
  increment=c.drop-last.drop;
  close(c.bed-c.depth,-.4);
  close(c.depth*(1-c.porosity),fresh.depth*(1-fresh.porosity));
  close(fresh.porosity*fresh.depth-c.porosity*c.depth,c.drop);
  assert.ok(bearing(c)>bearing(last)&&c.contract<last.contract);
  last=c;
 }
 assert.ok(last.drop>.005&&last.drop<=packingLimit(soil.law,.4,CELL));
 assert.equal(soil.cells.size,0);
 assert.equal(soil.displaced.size,0);
 assert.equal(terrain.tiles.size,0);
 close(read(1,0).drop,0);
 close(read(CELL/2,0).drop,.5*(last.drop+read(CELL,0).drop));
 soil.advance(86400);
 close(read().drop,last.drop);
});

test('steady load, contact sampling, time subdivision and a fresh bearing solver cannot replay the pulse',()=>{
 const a=site(),b=site(),who={};
 a.load(who);b.load();
 for(let i=0;i<96;i++){
  a.soil.advance(1/24);
  a.load(who);
  a.read(CELL*.3,CELL*.2);
 }
 b.soil.advance(4);
 close(a.read().drop,b.read().drop);
 close(a.read().excess,b.read().excess);
 const resumed=new SandBearing(a.sim);
 close(resumed.column(0,0,0,0).drop,b.read().drop);
 resumed.load(who,0,0,0,0,radius,weight/(Math.PI*radius*radius));
 close(resumed.pressure(0,0),b.read().excess);
 resumed.advance(60);b.soil.advance(60);
 close(resumed.column(0,0,0,0).drop,b.read().drop);
 assert.equal(resumed.cells.size,0);
});

test('drainage rate changes timing, and weak, spread, dry, dilating or unsupported loads leave no compaction',()=>{
 const fast=site(),slow=site({...sand,permeability:sand.permeability/5});
 for(const s of [fast,slow]){s.load();s.soil.advance(.4);}
 assert.ok(fast.read().drop>slow.read().drop&&slow.read().drop>0);
 fast.soil.advance(90);slow.soil.advance(90);
 close(fast.read().drop,slow.read().drop);
 const dry=site(),fluid=site(),dense=site({...sand,porosity:.32}),weak=site(),spread=site();
 dry.land.head=dry.sea.level=-.3;
 fluid.land.head=.5;
 assert.equal(dry.load(),null);
 assert.ok(fluid.load().excess>0);
 assert.ok(dense.load().excess<0);
 weak.load({},0,0,weight/10);
 spread.load({},0,0,weight,3*radius);
 for(const s of [dry,fluid,dense,weak,spread]){
  s.soil.advance(120);
  assert.equal(s.soil.packing.packed.size,0);
 }
});

test('a worked patch stays with the deposit through a cut, same-tick refill and overwash change',()=>{
 const {soil,sim,terrain,land,read}=site();
 const x=-32*EDIT;
 soil.press(x,0,radius,weight);
 soil.press(x+2*EDIT,0,radius,weight);
 soil.advance(.3);
 const a=read(x),b=read(x+2*EDIT);
 assert.ok(a.drop>0&&a.excess>0);
 terrain.change(-32,0,-CELL/2);
 close(read(x).drop,a.drop/2);
 terrain.change(-32,0,-CELL/2);
 terrain.change(-32,0,CELL);
 close(read(x).drop,0);close(read(x).excess,0);
 close(read(x+2*EDIT).drop,b.drop);
 close(terrain.offset(x,0),0);
 // Removing and replacing a pulse before its first drainage step also
 // replaces the water, even when nobody sampled the fresh depression.
 soil.press(x,0,radius,weight);
 terrain.change(-32,0,-.4);terrain.change(-32,0,.4);
 close(read(x).excess,0);
 const resumed=new SandBearing(sim);
 land.depth=0;land.barrierRevision++;resumed.advance(.1);
 land.depth=.4;land.barrierRevision++;resumed.advance(.1);
 close(read(x+2*EDIT).drop,0);
 close(read(x+2*EDIT).excess,0);
});

test('at matched saturation, repeated loads can reverse the surface film response on a fresh pour',()=>{
 const {soil,sim,terrain,land,sea,read}=site();
 sim.shore={soil};
 const film=new BedPores(sim);
 land.depth=0;
 terrain.change(0,0,CELL);
 land.head=CELL;sea.level=CELL-.015;
 function probe(){
  assert.equal(read().saturated,1);
  film.press(0,0,.085,180);
  const draw=film.suction(0,0);
  film.advance(20);
  close(film.suction(0,0),0);
  return draw;
 }
 const fresh=probe();
 for(let i=0;i<5;i++){
  soil.press(0,0,radius,weight);
  soil.advance(30);
 }
 const worked=probe();
 assert.ok(fresh<-.2&&worked>.2);
 close(terrain.offset(0,0),CELL);
 terrain.change(0,0,-CELL);terrain.change(0,0,CELL);
 close(probe(),fresh);
});
