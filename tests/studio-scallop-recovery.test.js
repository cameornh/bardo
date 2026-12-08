import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchangeColonies} from '../src/asset-studio/coastal-population.js';
import {advanceMigration} from '../src/asset-studio/coastal-migration.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const guild='bayScallops',target='gulf:0',ray='cownose-ray';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const warm={season:{day:245},waterTempC:26};
const census=sim=>sim.scallopColonies.get(target)?.residents??
 sim.agents.filter(a=>a.guild===guild && a.sectorKey===target);
function start(index=1){
 const sim=new CoastalFaunaSim(2187),land=new Wetland(2187);
 const e=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(index,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey!==target);
 for(const a of sim.agents)Object.assign(a,{age:10,energy:.8,lifeStage:'adult'});
 e.transfer(guild,null,5,0,undefined,target);
 advanceMigration(e,.1,warm);
 return sim;
}
function cover(e,value){
 const amount=changeFood(e,'seagrassHealth',target,(value-e.canopyAt(target))/PATCH_COUNT);
 if(amount<0)e.marineBudget.exports-=amount;
 else e.marineBudget.imports+=amount;
 close(e.canopyAt(target),value);
}
function leave(sim,key){
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);
 sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
}
function reload(sim){
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),sim.land,new CoastalEcologySim());
 return copy;
}
// Control the spawning draw, then isolate transport and survival from
// further spawning. Advance the biology clock with fixed food and oxygen.
function tick(sim,hour,spawn=false){
 const hours=hour-sim.bioHours;
 sim.bioHours=hour;
 exchangeColonies(sim,hours,guild,()=>()=>spawn?0:.999999);
 close(sim.ecology.molluskBalance(guild));
 close(sim.ecology.marineBalance());
}
function visit(e){
 const algae=e.foodAt('phytoplankton',target);
 const filter=e.feedLocal(guild,'phytoplankton',target,.00001,.01);
 const meal=e.recordPredation(ray,guild,.1,undefined,target);
 assert.equal(filter>0,e.foodAt('phytoplankton',target)<algae);
 close(e.molluskBalance(guild));
 close(e.marineBalance());
 return [filter>0,meal>0];
}

test('larvae, rather than shell movement, reconnect a recovered meadow across visits',t=>{
 for(const index of [1,4]){
  let reference;
  for(const away of [[],[target],['gulf:'+index],[target,'gulf:'+index]]){
   let sim=start(index),e=sim.ecology;
   const donors=sim.agents.length;
   assert.ok(donors>=2);
   cover(e,.15);
   for(const key of away)leave(sim,key);
   tick(sim,.5,true);
   const [batch]=e.molluskBudgets[guild].larvae;
   const initial=batch.mass;
   assert.ok(initial>0);
   tick(sim,batch.readyAt);
   assert.equal(batch.bed,undefined);
   cover(e,1);
   tick(sim,batch.readyAt+12);
   assert.equal(batch.bed,index===1?target:undefined);
   assert.deepEqual(visit(e),[false,false]);
   const at=sim.bioHours;
   tick(sim,at+21*24);
   if(away.length)sim=reload(sim);
   e=sim.ecology;
   tick(sim,at+42*24);
   const connected=index===1;
   assert.equal(census(sim).length,connected?1:0);
   assert.equal(e.molluskBudgets[guild].larvae.length,0);
   const survived=(e.foodAt(guild,target)-.02)/PATCH_COUNT/initial;
   close(survived,connected?.1:0);
   if(!connected)close(e.molluskBudgets[guild].exports,initial);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),sim.land);
   assert.equal(sim.agents.filter(a=>a.guild===guild && a.sectorKey!==target).length,donors);
   if(connected)assert.equal(census(sim)[0].lifeStage,'juvenile');
   for(let i=0;i<3;i++){
    assert.deepEqual(visit(e),[connected,connected]);
    advanceMigration(e,.25,warm);
   }
   const results=[survived,e.foodAt(guild,target),e.molluskBudgets[guild].predators[ray]??0];
   if(reference)assert.deepEqual(results,reference);
   else reference=results;
  }
  t.diagnostic(JSON.stringify({index,survivingFraction:reference[0],rayMeals:reference[2]}));
 }
});

test('post-settlement meadow damage reduces surviving tissue and returns losses to sediment',()=>{
 const fractions=[];
 for(const grass of [1,.575,.15]){
  const sim=start(),e=sim.ecology;
  tick(sim,.5,true);
  const [batch]=e.molluskBudgets[guild].larvae;
  tick(sim,batch.readyAt);
  assert.equal(batch.bed,target);
  const before=e.resources.sedimentFood,initial=batch.mass;
  cover(e,grass);
  tick(sim,batch.detachAt);
  const tissue=(e.foodAt(guild,target)-.02)/PATCH_COUNT;
  close(tissue+e.resources.sedimentFood-before,initial);
  fractions.push(tissue/initial);
 }
 assert.ok(fractions[0]>fractions[1] && fractions[1]>fractions[2]);
 close(fractions[2]);
});

test('a lone scallop cannot spawn or drift into an empty neighboring bed',()=>{
 const sim=start(),e=sim.ecology;
 sim.agents.length=1;
 tick(sim,.5,true);
 assert.equal(e.molluskBudgets[guild].larvae.length,0);
 for(let i=0;i<48;i++){
  e.step(.5);
  sim.bioHours+=.5;
  sim.exchangeScallops(.5);
  close(e.foodAt(guild,target),.02);
  close(e.molluskBalance(guild));
  close(e.marineBalance());
  assert.equal(census(sim).length,0);
 }
});

test('autumn recruitment runs on the normal colony clock with both beds away',t=>{
 const sim=start(),e=sim.ecology;
 leave(sim,target);
 leave(sim,'gulf:1');
 let firstDrift,firstAttachment,firstJuvenile;
 for(let hour=.5;hour<=90*24;hour+=.5){
  sim.bioHours=hour;
  e.season.day=245+Math.floor(hour/24);
  sim.exchangeScallops(.5);
  const cohorts=e.molluskBudgets[guild].larvae;
  if(cohorts.length)firstDrift??=hour;
  if(cohorts.some(a=>a.bed===target))firstAttachment??=hour;
  if(census(sim).length)firstJuvenile??=hour;
  close(e.molluskBalance(guild));
  close(e.marineBalance());
 }
 t.diagnostic(JSON.stringify({firstDrift,firstAttachment,firstJuvenile}));
 assert.ok(firstDrift>0 && firstAttachment>firstDrift && firstJuvenile>firstAttachment);
});
