import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {moundView,sitesNear} from '../src/asset-studio/island-shore/mound-survey.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {ShoreWater} from '../src/asset-studio/island-shore/water-support.js';
import {waterGrid,obstacle} from '../src/asset-studio/island-shore/water-grid.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const dt=1/24;
function coast(t){
 const land=new Wetland(17,undefined,null,1,initialRunup);
 const [x,,z]=moundView(land).target,site=sitesNear(land,x,z,230)[0];
 const lib=seedLibrary();installCoastalMaterials(lib,true);
 const world=new MaterialWorld(lib.materials);
 world.liquids=new LiquidHeat();
 const sand={version:0,offset:()=>0,height:(x,z)=>land.height(x,z)};
 const sea=new WindSea(),stones=sea.stones=new RollingStones(sea,sand.height,0,0);
 sea.height=()=>0;sea.bedHeight=sand.height;sea.flow=()=>new Vector3();
 sea.pools={get:()=>null};
 const sim={time:0,world:{gravity:new Vector3(0,-9.81,0)},matter:{groundHeight:(_,x,z)=>land.height(x,z)},
  materialWorld:world,pondSea:sea,shore:{land,stones},sandTerrain:sand,waterMaterial:world.palette.get('water')};
 const props=sim.shore.props=new CoastalPropsView({scene:new Scene(),library:lib,sea,uniforms:{},liveStudio:true,
  islandShore:{},sketchWildlife:true,spectralOptics:true,activePhysics:sim},'');
 props.land=land;props.sand=sand;
 t.after(()=>props.dispose());
 const key=Math.floor(site.x/REED_TILE)+','+Math.floor(site.z/REED_TILE);
 const tile=props._loadTile(key,land,sand);
 const find=label=>tile.items.find(p=>p.label===label).anchor;
 const water=sea.shoreWater=new ShoreWater(sim,props);
 function pour(g,ml,y=.36){
  const d={x:g.x,y:g.baseH+y,z:g.z,r:Math.cbrt(ml*1e-6*.75/Math.PI),vx:0,vy:-1,vz:0,poolVolume:ml*1e-6};
  sea.appendDrop(d);return d;
 }
 return {sim,props,land,sand,world,sea,water,stones,key,tile,find,pour};
}

test('a free parcel crosses empty space and first rests on matter, even above a thin floor',t=>{
 const {sea,water,world,sim,find,pour}=coast(t);
 for(const name of ['Wooden cup','Wooden bowl']){
  const g=find(name),dry=g.mass;
  assert.ok(!('basin' in g));
  const d=pour(g,380);
  const sample=world.liquids.drop(sim,d);
  for(let i=0;i<8;i++)sea.advance(1/60);
  assert.equal(water.contacts.size,name==='Wooden cup'?0:1);
  assert.equal(g.mass,dry);
  for(let i=0;i<10;i++)sea.advance(1/60);
  near(g.mass,dry+.38);
  assert.equal(water.contacts.get(d).s,sample);
  assert.equal(sea.drops.filter(x=>x===d).length,1);
  const level=d.y;
  g.shift=11;g.restDrop=1; // changing the rendered bed cannot move liquid
  water.step(dt);near(d.y,level);
 }
});

test('a centre hole leaves the path to the sand open and a missing course lowers the spill height',t=>{
 const {water,sea,find,pour}=coast(t);
 const g=find('Wooden cup'),dry=g.mass;
 const d=pour(g,830);
 water.collide(Object.assign(d,{y:g.baseH+.1}),{...d,y:g.baseH+.16});
 assert.ok(!water.contacts.has(d)); // the lower envelope has not touched the wood
 d.y=g.baseH;
 water.collide(d,{...d,y:g.baseH+.1});
 near(g.mass,dry+.83);
 const before=d.y;
 for(const e of g.walls)if(e.cy>g.baseH+.048&&e.cx>g.x+.02)e.spent=true;
 water.step(dt);
 assert.ok(d.y<before&&g.mass>dry&&g.mass<dry+.83);
 g.walls[0].spent=true;
 water.step(dt);
 assert.ok(!water.contacts.size);
 near(g.mass,dry);
 near(sea.drops.reduce((a,d)=>a+d.poolVolume,0),.00083);
 const fresh=pour(g,20);
 fresh.y=g.baseH-.02;
 water.collide(fresh,{...fresh,y:g.baseH+.21});
 assert.ok(!water.contacts.has(fresh));
 near(fresh.y,g.baseH-.02);
});

test('accelerating a support excites the free surface, while water can also be picked up separately',t=>{
 const {water,props,sea,find,pour}=coast(t);
 const g=find('Wooden cup'),dry=g.mass,d=pour(g,400);
 d.y=g.baseH;water.collide(d,{...d,y:g.baseH+.2});
 const at=new Vector3(g.x,g.baseH+.009,g.z);
 assert.equal(props.beginGrab(at,.04,g),1);
 water.step(dt);
 const rows=[];water.rows(at,rows);
 assert.ok(rows.length>10&&rows.every(r=>r.cy===rows[0].cy));
 const dx=.008;
 props.moveGrab(at.clone().add(new Vector3(dx,0,0)));water.step(dt);
 assert.ok(water.contacts.get(d).surface.x<-.03);
 rows.length=0;water.rows(at,rows);
 assert.ok(rows.some(r=>Math.abs(r.ay)>.00001));
 props.endGrab();assert.ok(sea.grabDrops(new Vector3().copy(d),.004));
 near(g.mass,dry);assert.equal(water.contacts.size,0);assert.equal(d.held,true);
 sea.release();assert.ok(!d.held);
});

function plates(){
 // A floor and four overlapping wall patches. No radial profile.
 function row(x,y,z,a,b,n){return {cx:x,cy:y,cz:z,ax:a,ay:0,az:0,bx:0,by:b,bz:0,nx:0,ny:0,nz:n,maxRange:20};}
 return [row(0,0,0,.104,.009,.084),row(.055,.032,0,.009,.062,.085),row(-.055,.032,0,.009,.062,.085),
 row(0,.032,.041,.105,.062,.009),row(0,.032,-.041,.105,.062,.009)];
}

test('unlabelled separate solids share a depression, moving one wall opens it',t=>{
 const {tile,water,pour,world}=coast(t);
 const walls=plates(),testMaterial=world.palette.get('coquina-rock');
 const measure=rows=>waterGrid(rows.map(e=>obstacle(e,testMaterial))).regions;
 const [hollow]=measure(walls);
 assert.ok(hollow.volume>.0004);
 assert.equal(measure(walls.slice(1)).length,0);
 assert.equal(measure(walls.slice(0,1)).length,0);
 const scaled=walls.map(e=>Object.fromEntries(Object.entries(e).map(([k,v])=>[k,v*2])));
 near(measure(scaled)[0].volume/hollow.volume,8,.2);
 const groups=walls.map(e=>{
  const g={x:1842,y:0,z:-879,baseH:18,r:.15,id:tile.groups.length,indices:[tile.ellipsoids.length],mass:1,itemIndices:[tile.items.length]};
  e.cx+=g.x;e.cy+=g.baseH;e.cz+=g.z;e.anchor=g;
  tile.items.push({x:e.cx,y:e.cy,z:e.cz,materialId:'coquina-rock',anchor:g});
  tile.ellipsoids.push(e);tile.groups.push(g);
  return g;
 });
 const d=pour(groups[0],285);d.y=groups[0].baseH;
 water.collide(d,{...d,y:d.y+.19});water.step(dt);
 assert.equal(water.contacts.size,1);
 near(groups[0].mass,1.285);
 walls.at(-1).cz-=.15;
 water.step(dt);
 assert.equal(water.contacts.size,0);
 near(groups[0].mass,1);
 near(d.poolVolume,.000285);
});

test('a porous floor seeps faster than a sealed one, with a real parcel below',t=>{
 for(const permeability of [0,2e-9]){
  const {water,world,sea,find,pour}=coast(t);
  const g=find('Wooden cup'),dry=g.mass;
  world.palette.get('wood').permeability=permeability;
  const d=pour(g,480);d.y=g.baseH;
  water.collide(d,{...d,y:d.y+.2});
  const s=water.contacts.get(d).s;
  s.solutes={binder:.001};
  const energy=s.mass*s.h;
  for(let i=0;i<3;i++)water.step(dt);
  near(sea.drops.reduce((v,d)=>v+d.poolVolume,0),.00048);
  const samples=sea.drops.map(d=>world.liquids.drop(water.sim,d));
  near(samples.reduce((v,s)=>v+s.mass*s.h,0),energy,1e-7);
  near(samples.reduce((v,s)=>v+s.solutes.binder,0),.001);
  near(g.mass,dry+s.mass);
  if(permeability){
   assert.ok(s.mass<.479);
   const floor=g.walls[0];
   for(const free of sea.drops.filter(x=>x!==d)){
    const h=floor.ny*Math.sqrt(1-((free.x-g.x)/floor.ax)**2-((free.z-g.z)/floor.bz)**2);
    assert.ok(free.y<floor.cy-h);
   }
  }else{
   near(s.mass,.48);
   assert.equal(sea.drops.length,1);
  }
 }
});

test('immersing, lifting, reloading, tilting and inverting preserves a finite withdrawal',t=>{
 const {props,land,sand,key,sea,sim,find,water,stones}=coast(t);
 const g=find('Wooden cup'),dry=g.mass;
 const point=new Vector3(g.x,g.baseH+.009,g.z);
 assert.equal(props.beginGrab(point,.04,g),1);
 let available=.00084,level=g.baseH+.065;
 sea.height=()=>level;
 sea.pools={get:()=>null,availableAt:()=>available,withdrawAt:(_,v)=>{available-=v;}};
 water.step(dt);near(available,.00084);
 level=g.baseH+.22;
 for(let i=0;i<6;i++)water.step(dt);
 near(available,0);near(g.mass,dry+.84);
 level=0;
 props.moveGrab(point.clone().add(new Vector3(.004,.04,0)));water.step(dt);
 props.endGrab();
 const body=stones.body(g);
 const before=[...water.contacts.values()][0];
 const prior=before.surface.x;
 const pos=before.s.drop.x;
 assert.ok(Math.abs(prior)>.01);
 props.tiles.clear();props.dynamicGroups.clear();
 const copy=props._loadTile(key,land,sand).groups[g.id];
 water.step(dt);
 assert.equal(water.contacts.size,1);
 assert.equal(sea.drops.length,1);
 near(copy.mass,dry+.84);near(1/body.invMass,copy.mass);
 const [d]=sea.drops;
 near(d.x,pos);
 const p=water.contacts.get(d);
 assert.ok(p.surface.x!==0);
 assert.equal(sim.materialWorld.liquids.drop(sim,d),p.s);
 body.rotation.setFromAxisAngle(new Vector3(1,0,0),.71);
 const append=sea.appendDrop;
 sea.appendDrop=()=>false;water.step(dt);
 near(copy.mass,dry+.84);
 sea.appendDrop=append;water.step(dt);
 assert.ok(copy.mass>dry&&copy.mass<dry+.84);
 body.rotation.setFromAxisAngle(new Vector3(0,0,1),Math.PI);
 water.step(dt);
 near(copy.mass,dry);assert.equal(water.contacts.size,0);
 near(sea.drops.reduce((v,d)=>v+d.poolVolume,0),.00084);
});

test('the moving water surface itself receives a second pour and retains both inventories',t=>{
 const {sea,sim,water,world,stones,key,find,pour}=coast(t);
 const g=find('Wooden cup'),body=stones.track(g,key),dry=g.mass;
 const a=pour(g,420),b=pour(g,110);
 const hot=world.liquids.drop(sim,a);hot.h+=30000;hot.solutes={binder:.0001};
 const cold=world.liquids.drop(sim,b),energy=hot.mass*hot.h+cold.mass*cold.h;
 b.poolVolume=0;b.flow=true;b.vy=-.32;
 a.y=g.baseH;
 water.collide(a,{...a,y:g.baseH+.16});
 const initial=a.y;
 b.y=initial+b.r-.001;
 assert.ok(b.y-b.r>g.baseH+.04);
 assert.ok(water.collide(b,{...b,y:initial+b.r+.02}));
 sea.drops.splice(sea.drops.indexOf(b),1);
 assert.ok(a.y>initial);
 near(g.mass,dry+.53);near(hot.mass,.53);
 near(g.mass*body.vy,-.42-.32*.11);
 near(a.poolVolume,.00042);
 near(hot.h*hot.mass,energy,1e-7);
 near(hot.solutes.binder,.0001);
 body.rotation.setFromAxisAngle(new Vector3(0,0,1),Math.PI);
 water.step(dt);
 assert.equal(sea.drops[0],a);
 assert.equal(water.contacts.size,0);
 near(g.mass,dry);
 near(world.liquids.drop(sim,a).mass,.53);
 near(a.poolVolume,.00042);
});

test('no support from an invisible opening, woven gaps, zero gravity or a rapidly lowered floor',t=>{
 const {sim,water,props,find,pour}=coast(t);
 const g=find('Wooden cup'),dry=g.mass;
 const basket=find('Woven basket');
 const strand=pour(basket,18);
 strand.y=basket.baseH-.02;
 water.collide(strand,{...strand,y:basket.baseH+.34});
 assert.equal(water.contacts.size,0);
 sim.world.gravity.y=0;
 const a=pour(g,45);a.y=g.baseH;
 water.collide(a,{...a,y:g.baseH+.18});
 assert.equal(water.contacts.size,0);
 sim.world.gravity.y=-9.81;
 const point=new Vector3(g.x,g.baseH+.009,g.z);
 props.beginGrab(point,.04,g);
 props.moveGrab(point.clone().add(new Vector3(0,.7,0)));
 const d=pour(g,240);d.y=g.baseH+.7;
 water.collide(d,{...d,y:d.y+.18});water.step(dt);
 assert.equal(water.contacts.size,1);
 const y=d.y;
 props.moveGrab(point.clone().add(new Vector3(0,.55,0)));water.step(dt);
 assert.equal(water.contacts.size,0);
 near(d.y,y);near(g.mass,dry);
 props.endGrab();
});
