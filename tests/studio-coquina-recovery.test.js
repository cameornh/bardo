import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchangeColonies} from '../src/asset-studio/coastal-population.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {foodSupply,feedingRates} from '../src/asset-studio/coastal-diets.js';

const guild='coquinaClams',target='gulf:0',source='gulf:1',bird='shorebirds';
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
 return (sim.coquinaColonies.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key))
  .map(a=>[a.slot,a.age,a.energy,a.len,a.lifeStage,a.color,a.sex]).sort((a,b)=>a[0]-b[0]);
}

test('coquina washout and local filtration agree across return visits and saves',t=>{
 for(const count of [0,4]){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let sim=setup(count);
   const history=[];
   for(const key of away)leave(sim,key);
   for(let i=1;i<=48;i++){
    const e=sim.ecology;
    e.step(.5);
    sim.bioHours+=.5;
    for(const a of sim.agents)a.age+=.5;
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,source);
    const before=total();
    sim.exchangeCoquinas(.5);
    close(total(),before);
    const here=census(sim,target),there=census(sim,source);
    assert.equal(here.length+there.length,count);
    const algae=e.foodAt('phytoplankton',target);
    const filtered=e.feedLocal(guild,'phytoplankton',target,.00001,.01);
    assert.equal(filtered>0,here.length>0);
    assert.equal(e.foodAt('phytoplankton',target)<algae,here.length>0);
    if(!here.length)close(e.foodAt(guild,target),.02);
    close(e.molluskBalance(guild));
    close(e.marineBalance());
    history.push([here,there,e.foodAt(guild,target),algae,filtered]);
    if(i===24 && away.length)sim=reload(sim);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),sim.land);
   assert.deepEqual(census(sim,target),history.at(-1)[0]);
   assert.equal(history.at(-1)[0].length,count/2);
  }
  t.diagnostic(JSON.stringify({count,firstHour:(reference.findIndex(r=>r[0].length)+1)/2||null,
   final:reference.at(-1).slice(0,2).map(a=>a.length)}));
 }
});

test('a funded clam cohort survives adult loss, needs oxygen and settles only once',()=>{
 const sim=setup(2),e=sim.ecology;
 const spawn=()=>exchangeColonies(sim,.5,guild,index=>()=>index>=1000003?0:1);
 spawn();
 assert.equal(e.molluskBudgets[guild].larvae.length,0);
 sim.agents[1].sex='M';
 spawn();
 const [cohort]=e.molluskBudgets[guild].larvae;
 assert.ok(cohort.mass>0);
 close(sim.agents[0].energy,.56);
 e.transfer(guild,null,5,0,undefined,source);
 sim.exchangeCoquinas(.5);
 assert.equal(sim.agents.length,0);
 leave(sim,target);
 leave(sim,source);
 const copy=reload(sim),eco=copy.ecology;
 copy.bioHours=cohort.readyAt-.5;
 copy.exchangeCoquinas(.5);
 assert.equal(census(copy,target).length,0);
 eco.transfer('phytoplankton',null,5,0,undefined,source);
 const oxygen=eco.resources.marineOxygen;
 eco.resources.marineOxygen=.02;
 copy.bioHours+=.5;
 copy.exchangeCoquinas(.5);
 assert.equal(census(copy,target).length,0);
 close(eco.molluskBalance(guild));
 eco.resources.marineOxygen=oxygen;
 const before=eco.guilds[guild];
 copy.bioHours+=.5;
 copy.exchangeCoquinas(.5);
 close(eco.guilds[guild]-before,cohort.mass);
 assert.equal(eco.molluskBudgets[guild].larvae.length,0);
 copy.spawnSector(0,copy.land);
 assert.equal(census(copy,target).length,1);
 assert.equal(census(copy,target)[0][4],'juvenile');
 close(eco.molluskBalance(guild));
});

test('a probing sanderling redirects effort to worms and hoppers while total food falls',t=>{
 function probe(shortage){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=new CoastalEcologySim();
  sim.spawnSector(0,land);
  const a=sim.agents.find(a=>a.guild===bird);
  Object.assign(a,{energy:.35,satiation:.2,fear:0,airborne:false,foodSector:target,flightTimer:0});
  if(shortage)for(const prey of [guild,'moleCrabs'])e.transfer(prey,null,5,0,undefined,target);
  const supply=foodSupply(e,bird,'sanderling',target);
  const ctx={land,ecology:e,windSpd:0,windX:0,windZ:0,seaLevel:0,elapsedHours:.001,
   alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,waterHeightAtFn:(_,l,x,z)=>l.height(x,z)-.01};
  for(let i=0;i<40;i++){
   ctx.time=i*.05;
   updateAgentAI(a,.05,ctx);
  }
  const meals=e.seabirdBudgets[bird].observed;
  e.step(.25);
  close(e.molluskBalance(guild));
  for(const v of Object.values(e.seabirdBalance(bird)))close(v);
  return {supply,meals};
 }
 const full=probe(false),scarce=probe(true);
 t.diagnostic(JSON.stringify({full,scarce}));
 assert.ok(scarce.supply<full.supply);
 for(const k of [guild,'moleCrabs'])assert.ok(full.meals[k]>0 && !scarce.meals[k]);
 for(const k of ['bedWorms','beachHoppers'])assert.ok(scarce.meals[k]>full.meals[k]);
 const e=new CoastalEcologySim(),rates=()=>feedingRates(e.resources,e.guilds).birdMeals[bird];
 const baseline=rates();
 for(const k of [guild,'moleCrabs'])e.transfer(k,null,5,0);
 for(const k of ['bedWorms','beachHoppers'])assert.ok(rates()[k]>baseline[k]);
});
