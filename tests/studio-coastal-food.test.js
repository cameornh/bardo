import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {exchange} from '../src/asset-studio/coastal-population.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim,RESOURCE_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {feedingRates,foodSupply} from '../src/asset-studio/coastal-diets.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const here='gulf:0',next='gulf:1',bay='bay:0';
function balance(eco,key){
 const f=eco.foodPatches[key];
 assert.ok(f.keys.length<=PATCH_COUNT/2);
 let total=(PATCH_COUNT-f.keys.length)*eco.foodAt(key,'bay:99999');
 for(const k of f.keys){
  assert.ok(eco.foodAt(key,k)>=.02);
  total+=eco.foodAt(key,k);
 }
 close(total/PATCH_COUNT,eco.foodAt(key));
}

test('local depletion, finite recycling, isolated coasts and recovery',()=>{
 for(const key of RESOURCE_KEYS){
  const eco=new CoastalEcologySim();
  close(eco.transfer(key,'beachHoppers',1,.28,undefined,here),.98/PATCH_COUNT);
  close(eco.foodAt(key,here),.02);
  close(eco.foodAt(key,next),1);
  close(eco.foodAt(key,bay),1);
  close(eco.transfer(key,'beachHoppers',1,.28,undefined,here),0);
  const f=eco.energyFlow;
  close(f.withdrawn,f.assimilated+f.recycled+f.exported);
  if(key==='wrack')close(foodSupply(eco,'beachHoppers',null,here),0);
  balance(eco,key);
  eco.step(.25);
  assert.ok(eco.foodAt(key,here)>.02);
  balance(eco,key);
 }
});

test('a pulse travels preferentially to adjacent habitat and survives a save',()=>{
 const eco=new CoastalEcologySim();
 close(eco.depositFood('plankton',here,.01),.01);
 close(eco.foodAt('plankton',here),2.28);
 close(eco.foodAt('plankton',next),1);
 eco.transfer('plankton','baitfish',.001,.28,undefined,here);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 eco.step(.25);
 copy.step(.25);
 assert.deepEqual(copy.snapshot(),eco.snapshot());
 assert.ok(eco.foodAt('plankton',next)>eco.foodAt('plankton',bay));
 balance(eco,'plankton');
});

test('live meals offset matching background loss and intake once, even with two solver evaluations',()=>{
 const eco=new CoastalEcologySim();
 eco.transfer('wrack','beachHoppers',.001,.28,undefined,here);
 const {resources:R,guilds:N}=eco;
 const before=feedingRates(R,N),after=feedingRates(R,N,eco,.1);
 close((before.removed.wrack-after.removed.wrack)*.1,.001);
 close((before.intake.beachHoppers-after.intake.beachHoppers)*N.beachHoppers*.44*.1,.001);
 close(before.intake.kelpFlies,after.intake.kelpFlies);
 close(eco.energyFlow.replacedFeeding,0);
 eco.step(.1);
 close(eco.energyFlow.replacedFeeding,.001);
 eco.step(.1);
 close(eco.energyFlow.replacedFeeding,.001);
 eco.recordPredation('seabirds','baitfish',.1);
 eco.step(.25);
 close(eco.energyFlow.replacedFeeding,.0028);
});

test('a real hopper eats more after a local landing than after the same landing across the bay',t=>{
 function trial(where){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
  sim.spawnSector(0,land,'gulf');
  const a=sim.agents.find(x=>x.guild==='beachHoppers');
  sim.agents=[a];
  Object.assign(a,{airY:0,jumpCooldown:5,alertTimer:0,satiation:.2,fear:0});
  eco.depositFood('wrack',where,.015);
  sim.step(.05,land,null,null,eco);
  assert.equal(a.foodSector,here);
  assert.equal(a.state,'feeding');
  return {intake:eco.energyFlow.withdrawn,sat:a.satiation};
 }
 const local=trial(here),remote=trial(bay);
 t.diagnostic(JSON.stringify({local,remote}));
 assert.ok(local.intake>remote.intake && local.sat>remote.sat);
});

test('travel and read-only queries cannot mint biomass or grow storage indefinitely',()=>{
 const eco=new CoastalEcologySim();
 for(let i=-120;i<120;i++){
  eco.foodAt('wrack','gulf:'+i);
  eco.depositFood('benthicAlgae','gulf:'+i,.001);
  balance(eco,'benthicAlgae');
 }
 assert.equal(eco.foodPatches.wrack,undefined);
 close(eco.resources.benthicAlgae,1.24);
 close(eco.energyFlow.deposited,.24);
});

test('moving the same wrack pulse between coasts changes recolonization of a vacant beach',t=>{
 function count(where){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
  sim.spawnSector(0,land,'gulf');
  const rec=sim.sectorRecords.get(here);
  rec.habitat=new Map([...rec.habitat].filter(([,sites])=>sites[0].guild==='beachHoppers'));
  sim.agents=[];
  sim.ecology=new CoastalEcologySim();
  sim.ecology.resources.wrack=.09;
  sim.ecology.depositFood('wrack',where,.015);
  exchange(sim,here,rec,6);
  return sim.agents.length;
 }
 const gulf=count(here),across=count(bay);
 t.diagnostic(JSON.stringify({gulf,across}));
 assert.ok(gulf>across,gulf+' vs '+across);
});

function checkMeals(eco){
 const f=eco.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
 for(const source in eco.foodPatches)balance(eco,source);
}

test('a tern spends the prey patch once and leaves nutrients at the feeding site',()=>{
 const eco=new CoastalEcologySim();
 const hunt=sector=>consumePrey({guild:'seabirds',speciesId:'royal-tern',foodSector:next,energy:.5},
  {guild:'baitfish',foodSector:sector,sectorKey:next},.2,{ecology:eco});
 assert.ok(hunt(here));
 close(eco.foodAt('baitfish',here),1-.018*.2*PATCH_COUNT);
 close(eco.foodAt('seabirds',here),1+.35*.018*.2*PATCH_COUNT);
 close(eco.foodAt('duneNutrients',here),1+eco.energyFlow.guano*PATCH_COUNT);
 for(const key of ['baitfish','seabirds','duneNutrients','detritusPool'])close(eco.foodAt(key,bay),1);
 assert.ok(eco.energyFlow.guano>0);
 assert.ok(hunt(here)&&hunt(here));
 assert.equal(hunt(here),false);
 assert.ok(hunt(bay));
 checkMeals(eco);
 eco.step(.25);
 assert.ok(hunt(here));
 checkMeals(eco);
});

test('scavenging, save and decay spend one carcass even without resident animals',()=>{
 const eco=new CoastalEcologySim(),land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.ecology=eco;
 sim.land=land;
 const car={foodSector:here,nutrition:eco.recordDeath('ghostCrabs','senescence',true,here,.8),ttl:.01};
 sim.carcasses.push(car);
 close(eco.energyFlow.carrion,.008*car.nutrition);
 close(eco.consumeRemains(car,.15,'hermitCrabs'),.15);
 close(eco.foodAt('hermitCrabs',bay),1);
 close(eco.foodAt('hermitCrabs',here),1+.15*.008*.32*PATCH_COUNT);
 checkMeals(eco);
 const copy=new CoastalFaunaSim(2187),restored=new CoastalEcologySim();
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,restored);
 const saved=copy.carcasses[0];
 close(saved.nutrition,car.nutrition);
 copy.step(.05,land,null,null,restored);
 assert.equal(copy.carcasses.length,0);
 close(restored.energyFlow.carrion,0);
 close(restored.consumeRemains(saved,1,'hermitCrabs'),0);
 close(restored.foodAt('detritusPool',bay),1);
 close(restored.cycles.detritusPool-1,restored.energyFlow.recycled);
 checkMeals(restored);
});

test('unloaded sectors pass a wrack pulse through decay, nutrients and plant growth in order',()=>{
 const eco=new CoastalEcologySim();
 for(let i=100;i<180;i++)eco.depositFood('wrack','gulf:'+i,.0001);
 eco.depositFood('wrack',here,.015);
 const contrast=k=>eco.foodAt(k,here)-eco.foodAt(k,bay);
 for(const key of ['detritusPool','duneNutrients','duneFloraVigor']){
  close(contrast(key),0);
  eco.step(.25);
  assert.ok(contrast(key)>0,key);
  checkMeals(eco);
 }
});

test('saturated recycling pools export overflow and leave a finite food budget',()=>{
 const eco=new CoastalEcologySim();
 eco.cycles.detritusPool=eco.cycles.duneNutrients=3.2;
 eco.guilds.seabirds=5;
 eco.recordPredation('seabirds','baitfish',.2,undefined,here);
 close(eco.energyFlow.exported,.018*.2);
 checkMeals(eco);
});
