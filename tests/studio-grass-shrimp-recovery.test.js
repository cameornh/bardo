import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const guild='seagrassShrimp',target='gulf:0',source='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(count){
 const land=new Wetland(2187,{dayOfYear:60}),sim=new CoastalFaunaSim(2187);
 const e=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey===source).slice(0,count);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'adult',energy:.8,brood:null});
 for(const rec of sim.sectorRecords.values())rec.nurseries=[];
 e.transfer(guild,null,5,0,undefined,target);
 if(!count)e.transfer(guild,null,5,0,undefined,source);
 return sim;
}
function cover(e,key,value){
 const amount=changeFood(e,'seagrassHealth',key,(value-e.canopyAt(key))/PATCH_COUNT);
 if(amount<0)e.marineBudget.exports-=amount;
 else e.marineBudget.imports+=amount;
 close(e.canopyAt(key),value);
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
function residents(sim,key){
 return sim.shrimpColonies.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key);
}
function census(sim,key){
 return residents(sim,key).map(a=>[a.slot,a.age,a.energy,a.len,a.lifeStage,a.sex]).sort((a,b)=>a[0]-b[0]);
}
test('meadow recovery moves finite survivors without births across visits and saves',t=>{
 for(const [count,restore] of [[0,true],[4,false],[4,true]]){
  let reference;
  for(const away of [[],[target],[source],[source,target]]){
   let sim=setup(count);
   cover(sim.ecology,target,.15);
   for(const key of away)leave(sim,key);
   const history=[];
   for(let i=1;i<=48;i++){
    const e=sim.ecology;
    if(i===13 && restore)cover(e,target,1);
    sim.bioHours+=.5;
    for(const a of sim.agents)a.age+=.5;
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,source);
    const before=total();
    sim.exchangeGrassShrimp(.5);
    close(total(),before);
    const here=census(sim,target),there=census(sim,source);
    assert.equal(here.length+there.length,count);
    if(i<=12 || !count || !restore)assert.equal(here.length,0);
    if(!here.length)close(e.feedLocal(guild,'epiphytes',target,.001,.1));
    close(e.shrimpBalance());
    close(e.marineBalance());
    history.push([here,there,e.foodAt(guild,target)]);
    if(i===24 && away.length)sim=reload(sim);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),sim.land);
   assert.deepEqual(census(sim,target),history.at(-1)[0]);
   assert.equal(sim.ecology.energyFlow.births,0);
  }
  t.diagnostic(JSON.stringify({count,restore,firstHour:(reference.findIndex(r=>r[0].length)+1)/2||null,final:reference.at(-1).slice(0,2).map(a=>a.length)}));
  assert.equal(reference.at(-1)[0].length>0,!!count && restore);
 }
});

test('local seasonal broods need a mate and suitable habitat and hatch once while away',()=>{
 for(const condition of ['paired','alone','bare','hypoxic']){
  let reference;
  for(const away of [false,true]){
   let sim=setup(2);
   const [female,male]=sim.agents;
   female.sex='F';
   male.sex=condition==='alone'?'F':'M';
   sim.exchangeGrassShrimp(.01);
   const site=sim.sectorRecords.get(source).nurseries.find(s=>s.parent.guild===guild);
   assert.ok(site);
   const day=site.start;
   if(condition==='bare')cover(sim.ecology,source,.15);
   if(condition==='hypoxic')sim.ecology.resources.marineOxygen=.04;
   if(away)leave(sim,source);
   for(const age of [1,14,15,16]){
    sim.land.setClimate({...sim.land.climate,dayOfYear:day+age});
    sim.syncCalendar();
    if(age===15)sim=reload(sim);
   }
   if(away)sim.spawnSector(1,sim.land);
   const n=Number(condition==='paired');
   assert.equal(sim.ecology.energyFlow.hatchlings,n);
   assert.equal(residents(sim,source).filter(a=>a.natalSite).length,n);
   const state=census(sim,source);
   if(reference)assert.deepEqual(state,reference);
   else reference=state;
   close(sim.ecology.shrimpBalance());
  }
 }
});

test('both predators lose access under cover and repeated meals debit the shrimp bed once',t=>{
 for(const hunter of ['pinfish','spottedSeatrout']){
  const catches=[];
  for(const grass of [.15,.5,1]){
   let sim=setup(4);
   cover(sim.ecology,source,grass);
   for(let visit=0;visit<3;visit++){
    const e=sim.ecology;
    const strike=x=>consumePrey({guild:hunter,x,z:0,y:.04,energy:.4,len:.4},
     {guild,foodSector:source,x:0,z:0,y:.04,bedY:0,len:.025,width:.006},.08,{ecology:e});
    assert.equal(strike(hunter==='pinfish'?.21:.26),grass===.15);
    assert.ok(strike(.05));
    const predator=hunter==='pinfish'?e.fishBudgets[hunter]:e.hunterBudgets[hunter];
    close(e.shrimpBudget.predators[hunter],predator.observed[guild]);
    close(e.shrimpBalance());
    close(e.marineBalance());
    sim=reload(sim);
   }
   catches.push(sim.ecology.shrimpBudget.predators[hunter]);
   sim.ecology.step(.5);
   close(sim.ecology.shrimpBalance());
   close(sim.ecology.marineBalance());
  }
  t.diagnostic(JSON.stringify({hunter,catches}));
  assert.ok(catches[0]>catches[1] && catches[1]>catches[2]);
 }
});

test('a browsing pinfish can take a nearby shrimp, with no second bite during digestion',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=new CoastalEcologySim();
 sim.spawnSector(0,land);
 const fish=sim.agents.find(a=>a.guild==='pinfish' && a.bedY<-.25);
 Object.assign(fish,{foodSector:target,energy:.5,satiation:.2,fear:0});
 const prey=()=>({guild,speciesId:'grass-shrimp',alive:true,foodSector:target,x:fish.x,y:fish.y,z:fish.z,bedY:fish.bedY});
 const ctx={land,ecology:e,windSpd:0,windX:0,windZ:0,seaLevel:0,elapsedHours:.001,
  alongWorldFn:()=>10,worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>0,time:1,shrimp:[prey()]};
 updateAgentAI(fish,.02,ctx);
 assert.equal(ctx.shrimp[0].alive,false);
 ctx.shrimp=[prey()];
 ctx.time+=.02;
 updateAgentAI(fish,.02,ctx);
 assert.equal(ctx.shrimp[0].alive,true);
 assert.equal(e.energyFlow.captures,1);
 close(e.shrimpBalance());
 close(e.fishBalance('pinfish'));
});

test('independent young keep growing into adults after leaving the nursery',()=>{
 const sim=setup(2);
 sim.agents[0].sex='F';
 sim.agents[1].sex='M';
 sim.exchangeGrassShrimp(.01);
 const site=sim.sectorRecords.get(source).nurseries.find(s=>s.parent.guild===guild);
 leave(sim,source);
 for(const age of [1,14,33]){
  sim.land.setClimate({...sim.land.climate,dayOfYear:site.start+age});
  sim.syncCalendar();
 }
 const young=residents(sim,source).find(a=>a.lifeStage==='juvenile');
 assert.ok(young && !young.dependent);
 close(young.sizeScale*young.len,site.plan.grown);
 sim.bioHours+=young.maxAge*.16;
 sim.spawnSector(1,sim.land);
 const adult=residents(sim,source).find(a=>a.slot===young.slot);
 assert.equal(adult.lifeStage,'adult');
 assert.ok(adult.sizeScale*adult.len>site.plan.grown);
});

test('regional feeding and recycling cannot repopulate an isolated bed',()=>{
 const sim=setup(0),e=sim.ecology;
 for(let i=0;i<48;i++){
  e.step(.5);
  sim.bioHours+=.5;
  sim.exchangeGrassShrimp(.5);
  assert.equal(residents(sim,target).length,0);
  assert.ok(e.foodAt(guild,target)<=.02);
  close(e.shrimpBalance());
  close(e.marineBalance());
 }
});
