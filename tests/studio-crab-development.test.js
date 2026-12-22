import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {development,setCrabStage,growCrab} from '../src/asset-studio/crab-development.js';
import {createCrabRig,stepCrabIK} from '../src/asset-studio/coastal-kinematics.js';
import {hasChelae,strikeRadius,crabForms} from '../src/asset-studio/crab-form.js';
import {feedingChains} from '../src/asset-studio/feeding-anatomy.js';

const sand={height:()=>0};
const recruit=speciesId=>({speciesId,lifeStage:'juvenile',sex:'M',age:0,energy:1,
 x:0,y:.002,z:0,yaw:0,len:.057,width:.08,height:.026,phase:.7});
const lagoon=()=>({foodAt:()=>1,waterTempC:25,airTempC:25,crabCuticle:{casts:[]}});
const ids=['blue-crab','ghost-crab','mudbean','fiddler-crab','speckled-crab'];

for(const id of ids)test(id+' grows only at ecdysis and gets claws on the last molt',()=>{
 const a=recruit(id),eco=lagoon(),{steps}=development[id];
 setCrabStage(a);
 for(let i=0;i<steps;i++){
  a.energy=1;
  const old=a.sizeScale;
  assert.ok(old<1);
  assert.equal(a.crabStage,i);
  assert.equal(hasChelae(a),false);
  if(crabForms[id]){
   createCrabRig(a,sand);
   stepCrabIK(a,.02,sand,0,0,0);
   assert.equal(a.crabRig.claws.length,0);
   assert.equal(a.crabRig.legs.length,8);
   assert.equal(feedingChains(a).length,1);
  }
  assert.ok(strikeRadius(a,{width:.01},.2)<.04);
  assert.equal(growCrab(a,24,eco,sand,1),false);
  assert.equal(a.sizeScale,old);
  for(let t=0;t<50&&a.crabStage===i;t++)growCrab(a,24,eco,sand,1);
  assert.ok(a.energy<1&&a.sizeScale>old);
  assert.equal(eco.crabCuticle.casts.length,i+1);
  const cast=eco.crabCuticle.casts[i];
  assert.equal(cast.stage,i);
  assert.equal(cast.len,a.len*old);
  assert.equal(cast.width,a.width*old);
 }
 assert.equal(a.lifeStage,'adult');
 assert.equal(a.sizeScale,1);
 assert.ok(hasChelae(a));
 assert.equal(strikeRadius(a,{},.2),.2);
 if(crabForms[id]){
  assert.equal(createCrabRig(a,sand).claws.length,2);
  assert.equal(feedingChains(a).length,id==='fiddler-crab'?2:1);
 }
 assert.equal(growCrab(a,8640,eco,sand,1),false);
 assert.equal(eco.crabCuticle.casts.length,steps);
});

test('cost, water, handling and oxygen gate molts, with no duplicate shells on a delayed molt',()=>{
 const a=recruit('blue-crab'),eco=lagoon();
 setCrabStage(a);
 a.energy=.28;
 growCrab(a,720,eco,sand,1);
 a.energy=1;
 growCrab(a,720,{...eco,foodAt:()=>0},sand,1);
 a.carried=true;
 growCrab(a,720,eco,sand,1);
 assert.equal(a.growth,0);
 a.carried=false;
 growCrab(a,720,eco,sand,0);
 assert.equal(a.crabStage,0);
 assert.ok(a.growth>0);
 assert.equal(eco.crabCuticle.casts.length,0);
 assert.equal(growCrab(a,.5,eco,sand,1),true);
 assert.equal(eco.crabCuticle.casts.length,1);
 assert.ok(a.softHours>0);
 const hermit=recruit('hermit-crab');
 setCrabStage(hermit);
 assert.ok(hasChelae(hermit));
 assert.equal(hermit.crabStage,undefined);
});

function beach(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology:eco});
 return {sim,land,eco};
}

test('both stages inhabit the beach and retain their anatomy across a save',()=>{
 const {sim,land,eco}=beach();
 for(let i=-2;i<=2;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const census=s=>s.agents.filter(a=>development[a.speciesId])
  .map(a=>[a.speciesId,a.crabStage,a.growth,a.sizeScale,a.crabRig?.claws.length]).sort();
 for(const id of ids){
  const group=sim.agents.filter(a=>a.speciesId===id);
  for(const stage of ['adult','juvenile']){
   const a=group.find(c=>c.lifeStage===stage);
   assert.ok(a,id+' '+stage);
   if(a.crabRig)assert.equal(a.crabRig.claws.length,stage==='adult'?2:0);
   if(stage==='juvenile'){
    // A new recruit can be less than 20% of the way to its adult form.
    setCrabStage(a,.035);
    if(crabForms[id])createCrabRig(a,land);
   }
  }
  if(id==='mudbean'){
   const parts=stage=>{
    const a={...group.find(c=>c.lifeStage===stage),visibility:1,emerged:true};
    return collectFaunaEllipsoids({...sim,agents:[a],sectorRecords:new Map()},a).length;
   };
   assert.ok(parts('adult')>parts('juvenile'));
  }
 }
 const restored=beach().sim;
 restored.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 assert.deepEqual(census(restored),census(sim));
});

test('live molting changes the rig and leaves one mobile, persistent cast at the previous scale',t=>{
 const {sim,land,eco}=beach();
 sim.spawnSector(0,land,'bay');
 const a=sim.agents.find(c=>c.guild==='swimmingCrabs');
 const {x,z,speciesId}=a;
 eco.waterTempC=25;
 const sea={seaLevel:.16,height:()=>.16,flow:()=>({x:0,z:0})};
 a.energy=1;a.fear=0;a.y=land.height(x,z)+a.height*.5;
 setCrabStage(a,1-1e-11);
 createCrabRig(a,land);
 const width=a.width*a.sizeScale;
 assert.equal(a.crabRig.claws.length,0);
 eco.ecoHours+=.004;
 sim.step(.05,land,{x:0,z:1,speed:0},sea,eco);
 assert.equal(a.crabRig.claws.length,2);
 const cast=eco.crabCuticle.casts.at(-1);
 assert.equal(cast.speciesId,speciesId);
 assert.equal(cast.width,width);
 eco.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true,sea},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=eco;
 const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
 const tile=props._loadTile(key,land);
 for(let i=0;i<2;i++)props.syncEmptyShells(land,null,stones);
 const fresh=g=>g.exuvia?.speciesId===speciesId&&g.exuvia.serial===cast.serial;
 assert.equal(tile.groups.filter(fresh).length,1);
 assert.ok(stones.body(tile.groups.find(fresh)));
 props.tiles.clear();
 const reloaded=props._loadTile(key,land);
 assert.equal(reloaded.groups.filter(fresh).length,1);
 assert.ok(reloaded.items.some(i=>i.materialId==='crab-exuvia'));
});

test('the resident breeding and seasonal settlement paths both recruit clawless crabs',()=>{
 // Start with ample local stocks and vacant habitat. Sample new recruits
 // before their next individual growth step, independent of settlement date.
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.tide={effectiveDatumM:0};
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology:eco});
 sim.day=land.climate.dayOfYear=195;
 for(const band of ['gulf','bay'])sim.spawnSector(0,land,band);
 sim.agents=sim.agents.filter(a=>development[a.speciesId]&&
  a.slot<(['mudbean','ghost-crab'].includes(a.speciesId)?1:2));
 for(const a of sim.agents){
  Object.assign(a,{sex:a.slot===0?'F':'M',age:1,energy:.97,reproEnergy:1,stamina:.95,satiation:.92,rank:0});
  setCrabStage(a,1);
  sim._initAgentRig(a,land);
 }
 sim.step(.05,land,{x:0,z:1,speed:0},null,eco);
 for(let n=0;n<80;n++){
  sim.bioHours+=24;
  for(const a of sim.agents)a.age+=24;
  sim.exchangeSwimmingCrabs(24);
  sim.exchangeFiddlers(24);
  sim.exchangeGhostCrabs(24);
 }
 const young=sim.agents.filter(a=>a.lifeStage==='juvenile');
 assert.deepEqual(new Set(young.map(a=>a.speciesId)),new Set(ids));
 assert.equal(young.length,eco.energyFlow.births);
 for(const a of young){
  assert.equal(a.crabStage,0);
  assert.equal(hasChelae(a),false);
  if(a.crabRig)assert.equal(a.crabRig.claws.length,0);
 }
});
