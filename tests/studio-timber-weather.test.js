import test from 'node:test';
import assert from 'node:assert/strict';
import {InstancedBufferAttribute,Vector3} from 'three';
import {TimberWeather,sliceSkin} from '../src/asset-studio/island-shore/timber-weather.js';
import {TimberJoins} from '../src/asset-studio/island-shore/timber-surface.js';
import {sectionLog} from '../src/asset-studio/island-shore/timber-sections.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {surfaceState,react,heat} from '../src/asset-studio/material-reactions.js';
import {woodFuel} from '../src/asset-studio/island-shore/fibre-heat.js';
import {TimberSwash} from '../src/asset-studio/island-shore/timber-swash.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {createHabitat,habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {Pools} from '../src/asset-studio/island-shore/pools.js';

function fixture(length=.7,radius=.1){
 const g={id:0,indices:[0],timber:true,mass:12,itemIndices:[0]};
 const e={cx:0,cy:0,cz:0,ax:length,ay:0,az:0,bx:0,by:0,bz:radius,nx:0,ny:radius,nz:0,
  anchor:g,maxRange:40,rough:.75,r:.6,g:.5,b:.4};
 const tile={groups:[g],ellipsoids:[e]};
 const sea={seaLevel:-2,height(){return this.seaLevel;}};
 const props={dynamicGroups:new Map(),tiles:new Map([['0,0',tile]]),cuts:new Map()};
 const sim={wind:{speed:5},materialWorld:{air:{humidity:.35},lightning:{weather:{rainRateMmHr:0}}}};
 const shore={sim,props,sea},weather=props.timberWeather=new TimberWeather(shore);
 weather.track('0,0',g,tile);
 const step=(s,level=-2)=>{
  sea.seaLevel=level;
  for(let i=0;i<5*s;i++)weather.step(.2);
 };
 return {g,e,tile,props,shore,sim,weather,step};
}
const sum=(p,q)=>p.data.reduce((s,x,i)=>s+(i%3===q?x:0),0);
const water=p=>p.area*.035*sum(p,0);
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('dry wood stays pale, flooding wets it, evaporation fixes only the dissolved fraction',()=>{
 const {e,step,sim,weather}=fixture(),p=e.patina;
 step(120);
 assert.equal(sum(p,0)+sum(p,1)+sum(p,2),0);
 step(90,1);
 assert.ok(sum(p,0)>19.99&&sum(p,1)>9);
 assert.equal(sum(p,2),0);
 sim.materialWorld.air.humidity=1;
 step(45);
 assert.ok(sum(p,0)>19.99);
 assert.equal(sum(p,2),0);
 sim.materialWorld.air.humidity=.35;
 step(30);
 assert.ok(sum(p,0)>10&&sum(p,0)<19&&sum(p,2)>1);
 step(600);
 const dry=sum(p,2);
 assert.ok(sum(p,0)===0&&dry>10&&dry<20);
 step(90);
 close(sum(p,2),dry);
 step(45,1);step(450);
 assert.ok(sum(p,2)>dry&&sum(p,1)+sum(p,2)<=20.00001);
 const b=weather.budget;
 close(b.uptake+b.rain-b.vapor,water(p));
 close(b.heat,2.43e6*b.vapor);
});

test('a finite puddle cannot feed more than its inventory, rain only feeds exposed faces',()=>{
 const {e,shore,step,sim,weather}=fixture();
 const pools=shore.pools=new Pools(shore.sea,()=>0);
 const c={d:1e-6,carried:1};
 pools.get=()=>c;
 step(2,1);
 assert.equal(c.d,0);
 assert.equal(pools.grainUptake,0);
 assert.equal(pools.surfaceUptake,pools.infiltration);
 assert.ok(water(e.patina)>0&&water(e.patina)<1e-3);
 close(water(e.patina)+weather.budget.vapor,pools.infiltration*1000,1e-9);
 sim.materialWorld.lightning.weather.rainRateMmHr=10;
 step(5);
 assert.ok(e.patina.data[3]>.2);
 assert.equal(e.patina.data[9],0);
 const b=weather.budget;
 close(water(e.patina),b.uptake+b.rain-b.vapor);
});

test('water and pigment follow the material through a roll, eviction and JSON restore',()=>{
 const {g,e,tile,props,weather,step}=fixture();
 props.dynamicGroups.set('0,0:0',{tile,g});
 step(45,-.06);
 const p=e.patina;
 assert.ok(p.data[9]>.99&&p.data[3]===0);
 e.ny=-e.ny;e.bz=-e.bz;e.cx=3;
 step(300);
 assert.ok(p.data[11]>.3&&p.data[5]===0);
 props.dynamicGroups.clear();props.tiles.clear();
 const saved=JSON.parse(JSON.stringify(weather.snapshot()));
 const restored=fixture();
 restored.weather.restore(saved);
 assert.deepEqual(restored.e.patina.data,p.data);
 assert.equal(restored.e.patina.u,0);
 step(3,-.06);restored.step(3,-.06);
 assert.ok(p.data[3]>.4&&p.data[9]<.01);
 // The ecology checkpoint restores the material but leaves the pose
 // alone. The unrolled specimen now takes water through its original base.
 assert.ok(restored.e.patina.data[9]>.4&&restored.e.patina.data[3]<.01);
 assert.ok(restored.e.patina.data[11]>.3);
});

test('uneven cuts, longitudinal splits and heat sections conserve the skin and have independent histories',()=>{
 const {e,g,tile,props,step}=fixture(1.25,.045);
 step(25,-.02);step(15);
 const p=e.patina;
 const splits=[[sliceSkin(e,-1,.17),sliceSkin(e,.17,1)],
  [sliceSkin(e,-1,1,.3,1.35),sliceSkin(e,-1,1,.7,1.35)]];
 sectionLog(tile,g,props,'0,0');
 assert.ok(g.indices.length>3);
 splits.push(g.indices.map(i=>tile.ellipsoids[i].patina));
 for(const parts of splits){
  assert.equal(new Set(parts.map(s=>s.data)).size,parts.length);
  for(const q of [0,1,2])close(parts.reduce((a,b)=>a+b.area*sum(b,q),0),p.area*sum(p,q));
 }
 step(10);
 assert.ok(tile.ellipsoids[0].patina.data[11]>p.data[11]);
});

test('a stationary camera sees changing skin without remeshing, and drawing never advances it',t=>{
 const {e,weather,step}=fixture();
 const propEco=new InstancedBufferAttribute(new Float32Array(2),2),joins=new TimberJoins();
 t.after(()=>joins.dispose());
 const draw=()=>joins.upload({attributes:{propEco}},[e],new Vector3(1,0,1),300,weather);
 draw();
 const data=joins.value.image.data,addr=data[(propEco.getY(0)-2)*4+1]*4;
 assert.equal(data[addr+3],0);
 step(60,-.05);joins.refresh();
 assert.ok(data[addr+3]>.9&&data[addr+1]===0);
 step(400);joins.refresh();
 assert.ok(data[addr+7]>.45&&data[addr+3]<1e-5);
 const saved=weather.snapshot();
 draw();draw();joins.refresh();
 assert.deepEqual(weather.snapshot(),saved);
});

test('the wildlife worker samples the same storm and calm water heights as strand stock',()=>{
 const land=new Wetland(2187,undefined,undefined,1),sea=new WindSea(9,40);
 sea.coastal={land,waveDecayLen:10};
 const habitat=createHabitat(2187,land.climate,null,null,1),sim={agents:[]};
 const view={garden:{land,fauna:{sim}},sea};
 for(const speed of [9,17,0]){
  sea.setWind(speed,32+speed);sea.sampleTime(12.3);
  const state=structuredClone(habitatInput(view,{shore:{}},{}));
  const copy=habitat.apply(state,sim,{}).sea;
  assert.equal(copy.bands[1].modes,undefined);
  assert.ok(copy.bands[1].incidentWind.length<=20);
  assert.deepEqual(copy.shoreBreak.incidentWind(),sea.shoreBreak.incidentWind());
  const x=sea.shoreBreak.site(1).x,z=sea.shoreBreak.site(1).z;
  for(let i=-8;i<10;i++)close(copy.height(x+i*.3,z),sea.height(x+i*.3,z));
 }
});

test('the same immersed volume accelerates a wet log less, preserving the dry stock',()=>{
 function lift(seconds){
  const {g,tile,props,shore,step}=fixture();
  Object.assign(g,{x:0,baseH:0,z:0,r:.7,dryDensity:480});
  step(seconds,1);
  const swash=new TimberSwash(shore),key='0,0:0';
  const st={key,tile,g,wood:true,vx:0,vy:0,vz:0};
  props.dynamicGroups.set(key,st);
  shore.sea.seaLevel=0;shore.sea.flow=()=>({x:0,z:0});
  swash.prepare(.04);
  assert.equal(g.mass,12);
  return st.vy;
 }
 assert.ok(lift(60)<lift(0));
});

test('a hot timber surface pays latent heat once, releases steam and keeps pigment',()=>{
 const {g,tile,e,props,sim,weather,step}=fixture(.09,.02);
 step(60,1);
 const wood=seedLibrary().materials.find(m=>m.id==='wood');
 sim.shore={props};sim.materialWorld.palette=new Map([['wood',wood]]);
 sim.matter={groundHeight:()=>0};tile.items=[{x:0,y:0,z:0,r:.1,materialId:'wood'}];
 const src=woodFuel(sim,'0,0',tile,g);
 const s=surfaceState(wood,src.key,src.position,src.stock.area,.02);
 s.stock=src.stock;
 const filmKg=water(e.patina),bulk=s.water;
 const air={read:()=>({temperature:294,water:0,oxygen:0})},cell={water:0,heat:0};
 heat(s,(373.15-s.t)*s.mass*wood.heatCapacity+.5*filmKg*2.26e6);
 const before=s.h;
 react(s,air,cell,0,0);
 close(cell.water,filmKg/2);
 close(water(e.patina),filmKg/2);
 close((before-s.h)*s.mass,2.26e6*cell.water);
 close(s.water,bulk);close(s.t,373.15);
 close(weather.budget.vapor,cell.water);
 assert.ok(sum(e.patina,2)>0);
});
