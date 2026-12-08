import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchangeColonies} from '../src/asset-studio/coastal-population.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';

const guild='moleCrabs',target='gulf:0',source='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(n){
 const sim=new CoastalFaunaSim(2187),land=new Wetland(2187);
 const eco=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey===source).slice(0,n);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'adult',sex:'F',energy:.8});
 eco.transfer(guild,null,5,0,undefined,target);
 if(!n)eco.transfer(guild,null,5,0,undefined,source);
 return sim;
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
function census(sim,key){
 return (sim.moleColonies.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key))
  .map(a=>[a.slot,a.age,a.energy,a.len,a.lifeStage,a.color]).sort((a,b)=>a[0]-b[0]);
}

test('washout with matched plankton, finite survivors and repeated predator visits',t=>{
 for(const count of [0,4]){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let sim=setup(count);
   const history=[],meals=[0,0];
   for(const key of away)leave(sim,key);
   for(let i=1;i<=48;i++){
    const e=sim.ecology;
    e.step(.5);
    sim.bioHours+=.5;
    for(const a of sim.agents)a.age+=.5;
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,source);
    const before=total();
    sim.exchangeMoleCrabs(.5);
    close(total(),before);
    const here=census(sim,target),there=census(sim,source);
    assert.equal(here.length+there.length,count);
    if(!here.length){
     close(e.foodAt(guild,target),.02);
     close(e.transfer('phytoplankton',guild,.00001,.55,undefined,target));
    }
    for(const [j,k] of ['ghostCrabs','shorebirds'].entries()){
     const prior=e.moleCrabBudget.predators[k]??0;
     const caught=e.recordPredation(k,guild,.001,undefined,target,.01);
     if(!here.length)close(caught);
     meals[j]+=(e.moleCrabBudget.predators[k]??0)-prior;
    }
    close(e.moleCrabBalance());
    close(e.ghostCrabBalance());
    history.push([here,there,e.foodAt(guild,target),...meals]);
    if(i===24 && away.length)sim=reload(sim);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),sim.land);
   assert.deepEqual(census(sim,target),history.at(-1)[0]);
   for(const amount of meals)assert.equal(amount>0,count>0);
  }
  t.diagnostic(JSON.stringify({count,firstHour:(reference.findIndex(r=>r[0].length)+1)/2||null,
   final:reference.at(-1).slice(0,2).map(a=>a.length),meals:reference.at(-1).slice(3)}));
 }
});

test('funded larvae survive a second washout and settle once after a save or leave the coast',()=>{
 const sim=setup(2),e=sim.ecology;
 // Force spawning but suppress alongshore movement.
 const spawn=()=>exchangeColonies(sim,.5,guild,index=>()=>index>=1000003?0:1);
 spawn();
 assert.equal(e.moleCrabBudget.larvae.length,0);
 sim.agents[1].sex='M';
 spawn();
 const [cohort]=e.moleCrabBudget.larvae;
 assert.ok(cohort.mass>0);
 close(sim.agents[0].energy,.56);
 close(e.moleCrabBalance());
 e.transfer(guild,null,5,0,undefined,source);
 sim.exchangeMoleCrabs(.5);
 assert.equal(sim.agents.length,0);
 leave(sim,target);
 leave(sim,source);
 for(const fed of [true,false]){
  const copy=reload(sim),eco=copy.ecology;
  copy.bioHours=cohort.readyAt-.5;
  copy.exchangeMoleCrabs(.5);
  assert.equal(census(copy,target).length,0);
  if(!fed)for(const k of ['phytoplankton','plankton'])eco.transfer(k,null,5,0,undefined,target);
  close(foodSupply(eco,guild,'mole-crab',target),fed?1:0);
  for(const k of ['phytoplankton','plankton'])eco.transfer(k,null,5,0,undefined,source);
  const before=eco.guilds[guild],exports=eco.moleCrabBudget.exports;
  copy.bioHours=cohort.readyAt;
  copy.exchangeMoleCrabs(.5);
  assert.equal(census(copy,target).length,fed?1:0);
  if(fed)assert.equal(census(copy,target)[0][4],'juvenile');
  copy.bioHours+=48;
  copy.exchangeMoleCrabs(.5);
  close(eco.guilds[guild]-before,fed?cohort.mass:0);
  close(eco.moleCrabBudget.exports-exports,fed?0:cohort.mass);
  assert.equal(eco.moleCrabBudget.larvae.length,0);
  close(eco.moleCrabBalance());
 }
});
