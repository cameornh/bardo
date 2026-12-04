import {carcassPortions} from '../src/asset-studio/coastal-carrion.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {shoreCrabs,shoreYield,shoreCost} from '../src/asset-studio/coastal-crab-budget.js';
import {canHunt} from '../src/asset-studio/coastal-diets.js';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const v of Object.values(residuals(e)))close(v);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('wild crabs take both foods locally and return their waste to the strandline',()=>{
 for(const k of shoreCrabs){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=world(2187,150);
  sim.spawnSector(0,land,'gulf');
  const a=sim.agents.find(x=>x.guild===k);
  sim.agents=[a];
  Object.assign(a,{rank:0,alertStage:0,hunger:.85,energy:.35,satiation:.15,fatigue:0,fear:0});
  const stock=e.guilds[k],litter=e.cycles.detritusPool;
  sim.step(.05,land,null,null,e);
  const b=e.shoreCrabBudgets[k],m=b.observed;
  assert.ok(m.wrack>0 && m.benthicAlgae>0);
  const meal=m.wrack+m.benthicAlgae;
  close(e.guilds[k]-stock,meal*shoreYield);
  close(b.respiration,meal*shoreCost);
  close(e.cycles.detritusPool-litter,meal*(1-shoreCost-shoreYield));
  assert.ok(e.foodAt(k,a.foodSector)>e.foodAt(k,'bay:3'));
  check(e);
 }
});

test('observations offset matching predator and grazer meals exactly once across reload',()=>{
 const e=world(),bite=.00001;
 for(const k of shoreCrabs){
  for(const food of ['wrack','benthicAlgae'])close(e.transfer(food,k,bite,shoreYield,undefined,site),1);
  for(const p of ['swimmingCrabs','surfFish','laughingGulls']){
   const allowed=k==='hermitCrabs'||p==='swimmingCrabs';
   close(e.recordPredation(p,k,bite/.018,undefined,site),Number(allowed));
   close(e.shoreCrabBudgets[k].predators[p]??0,allowed?bite:0);
  }
 }
 assert.equal(canHunt({guild:'swimmingCrabs'},{guild:'fiddlerCrabs',state:'burrowed'},e),false);
 const saved=e.snapshot(),copy=world();
 copy.restore(saved);
 for(const sim of [e,copy]){
  sim.step(.25);
  close(sim.energyFlow.replacedFeeding,8*bite);
  sim.step(12);
  close(sim.energyFlow.replacedFeeding,8*bite);
  check(sim);
 }
 assert.deepEqual(copy.shoreCrabBudgets,e.shoreCrabBudgets);
 delete saved.shoreCrabBudgets;
 copy.restore(saved);
 for(const k of shoreCrabs)close(copy.shoreCrabBudgets[k].opening,saved.guilds[k]-.02);
 check(copy);
});

test('a depleted stretch cannot feed absent crabs and removal persists for two weeks',()=>{
 for(const k of shoreCrabs){
  const e=world();
  e.transfer(k,null,5,0,undefined,site);
  close(e.foodAt(k,site),.02);
  close(e.transfer('wrack',k,.001,shoreYield,undefined,site));
  assert.ok(e.transfer('wrack',k,.001,shoreYield,undefined,'bay:2')>0);
  e.transfer(k,null,5,0);
  e.recordDeath('ghostCrabs','age',true,site,.5);
  close(e.consumeRemains({foodSector:site,nutrition:.5},.1,k));
  for(let d=1;d<=14;d++)advance(e,d,0,24);
  close(e.guilds[k],.02);
  close(e.shoreCrabBudgets[k].background.wrack);
  assert.ok(e.guilds[shoreCrabs.find(x=>x!==k)]>.02);
  check(e);
 }
});

test('food shortages reduce both populations and predator removal increases early survival and grazing',()=>{
 const control=world(),short=world(),release=world();
 for(let i=0;i<24;i++){
  for(const food of ['wrack','benthicAlgae'])short.transfer(food,null,5,0);
  for(const p of ['swimmingCrabs','surfFish','laughingGulls'])release.transfer(p,null,5,0);
  for(const e of [control,short,release])advance(e,1,i,1);
  if(i===5)for(const k of shoreCrabs)assert.ok(release.guilds[k]>control.guilds[k]);
 }
 for(const k of shoreCrabs){
  assert.ok(short.guilds[k]<control.guilds[k]);
 }
 assert.ok(release.guilds.hermitCrabs>control.guilds.hermitCrabs);
 assert.ok(release.resources.benthicAlgae<control.resources.benthicAlgae);
 for(const e of [control,short,release])check(e);
});

test('a scavenging hermit draws from the carcass without grazing at the same time',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=world(2187,150);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(x=>x.guild==='hermitCrabs');
 sim.agents=[a];
 Object.assign(a,{rank:0,alertStage:0,hunger:.85,energy:.35,satiation:.15,fatigue:0,fear:0});
 const nutrition=e.recordDeath('ghostCrabs','age',true,a.foodSector,.5);
 sim.carcasses.push({x:a.x,y:a.y,z:a.z,ttl:10,...carcassPortions(.5,nutrition),foodSector:a.foodSector});
 sim.step(.05,land,null,null,e);
 const meals=e.shoreCrabBudgets.hermitCrabs.observed;
 assert.deepEqual(Object.keys(meals),['carrion']);
 assert.ok(meals.carrion>0 && meals.carrion<nutrition*.008);
 check(e);
});
