import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Scene} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {REED_TILE} from '../src/asset-studio/wetland.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {react,addWater} from '../src/asset-studio/material-reactions.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {duneFuel} from '../src/asset-studio/fire-controls.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';

function install(w){
 w.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});
 w.fire=new FireDynamics(w);
}
const lib=seedLibrary();
installCoastalMaterials(lib);
const vec=(...v)=>new Vector3(...v);
function strike(sim,p,water=-1,speed=5,stone='pebble-dark'){
 const sea={height:()=>water};
 const rocks=new RockContacts({sim,sea});
 const a={invMass:4,stone},b={invMass:4,stone:'coquina-rock'};
 // A normal blow has zero tangential velocity. Suppress the display
 // stream to verify that the material clock alone drives combustion.
 rocks.rub(a,b,p,vec(1,0,0),vec(),speed,speed/8);
 rocks.flashes.length=0;
 for(let k=0;k<12;k++)rocks.begin(1/24);
 return rocks.sparks;
}
function patch(id='broomsedge-straw',wet=.06){
 const w=new MaterialWorld(lib.materials);install(w);
 const sim={materialWorld:w,matter:{groundHeight:()=>0},wind:{speed:1,heading:0}};
 const site=w.fire.admit({material:w.palette.get(id),key:'litter/'+id,position:vec(0,.06,0),r:.32,offset:.06});
 site.water=wet*site.mass;
 function step(n){
  for(let i=0;i<n;i++){
   w.fire.prepare(sim);
   react(site,w.air,w.air.at(site.position),.125,1,w.fire);
   w.fire.transfer(sim,[site],.125);
   w.air.advance(.125,sim.wind);
  }
 }
 return {sim,w,site,step};
}
for(const id of ['broomsedge-straw','seagrass-wrack','sargassum-wrack']){
 test('a mineral strike on dry '+id+' starts a fuel-limited fire and dousing stops it',()=>{
  const {sim,w,site,step}=patch(id);
  const sparks=strike(sim,vec(0,.24,0));
  assert.ok(sparks.landedJ>0&&sparks.landedJ<sparks.emittedJ);
  assert.ok(sparks.emittedJ<=.5*25/8);
  assert.equal(site.burning,0);
  step(52);
  assert.ok(site.flameW>1&&site.fuel<1&&w.fire.totals.oxygenKg>0);
  addWater(site,2*site.area);step(6);
  assert.equal(site.burning,0);assert.equal(site.sparkJ,0);
 });
}
test('cool, misplaced, spent, flooded, rainy and limestone-only contacts cannot light a patch',()=>{
 for(const reason of ['gentle','away','spent','flood','damp','rain','coquina','high','wet ground']){
  const {sim,w,site,step}=patch('seagrass-wrack',reason==='damp'?.28:.05);
  if(reason==='spent')site.fuel=0;
  if(reason==='rain')w.lightning.weather.rainRateMmHr=3;
  if(reason==='wet ground')w.lightning.weather.fuelWetness=1;
  strike(sim,vec(reason==='away'?1:0,reason==='high'?2:.25,0),
   reason==='flood'?.21:-1,reason==='gentle'?1:5,reason==='coquina'?'coquina-rock':'pebble-dark');
  step(32);assert.equal(w.fire.totals.releasedJ,0,reason);
 }
});
test('a physically active grass body can catch sparks without a second copy of its crown',()=>{
 const {sim,w,site,step}=patch('dune-culm');
 w.lightning.sites.clear();
 site.record={};w.nodes.push(site);
 assert.ok(strike(sim,vec(0,.24,0)).landedJ>0);
 step(52);
 assert.ok(site.flameW>0&&site.fuel<1);
 assert.equal(w.lightning.sites.size,0);
});

test('sparks find and scorch generated grass through the island material clock',async t=>{
 const sim=await StudioPhysics.create(exampleWorlds.find(e=>e.id==='wetland').create(null,2187),'world',null);
 t.after(()=>sim.dispose());
 const w=sim.materialWorld;install(w);
 const site=duneFuel(sim);
 w.lightning.sites.clear();
 const sparks=strike(sim,site.position.clone().add(vec(0,.14,0)));
 assert.ok(sparks.landedJ>0,site.material.id+' '+site.water/site.mass);
 for(let i=0;i<300;i++){sim.time+=.025;w.step(sim,.025);}
 assert.ok(w.fire.totals.burnedKg>0&&w.fire.scars.size>0);
});

test('dry storm wrack follows a move across tile boundaries and quenches when submerged',t=>{
 const w=new MaterialWorld(lib.materials);install(w);
 const land={height:()=>1,environment:()=>({moisture:.04}),crowns:()=>[]};
 const sea={seaLevel:0,height:()=>0};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},sea,islandShore:{}},'');
 t.after(()=>props.dispose());
 const x=REED_TILE*.5,z=x;
 const sim={sand:{landscape:land},shore:{props,land},pondSea:sea,materialWorld:w,
  stand:{planted:new Map(),active:new Map()},matter:{groundHeight:land.height}};
 const g={x,z,id:0,baseH:1,wrackSector:'a',indices:[0],itemIndices:[0],
  grain:{length:.6,thickness:.02,relativeDensity:1.12,ux:1,uz:0,slopeX:0,slopeZ:0}};
 const tile={items:[{x,z,y:1.013,r:.3,anchor:g,materialId:'sargassum-wrack'}],groups:[g],
  ellipsoids:[{cx:x,cy:1.013,cz:z,ax:.3,ay:0,az:0,bx:0,by:0,bz:.15,nx:0,ny:.01,nz:0}]};
 props.tiles.set('0,0',tile);
 props.tiles.set('1,0',{items:[]});
 const st=props._activateGroup('0,0',tile,g);
 st.dx=REED_TILE;st.onSand=true;props._applyGroupTransform(st);
 assert.equal(strike(sim,vec(x,1.21,z)).landedJ,0);
 assert.ok(strike(sim,vec(x+REED_TILE,1.21,z)).landedJ>0);
 const site=[...w.lightning.sites.values()][0];
 assert.ok(site.water/site.mass<.17);
 st.dx+=.7;props._applyGroupTransform(st);
 w.lightning.update(sim,[],.125);
 assert.equal(site.position.x,x+st.dx);
 sea.height=()=>1.3;
 w.lightning.update(sim,[],.125);
 assert.ok(site.submerged);
 react(site,w.air,w.air.at(site.position),.125,1,w.fire);
 assert.equal(site.sparkJ,0);assert.equal(w.fire.totals.burnedKg,0);
});
