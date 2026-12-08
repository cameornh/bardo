import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';
import {fishCost,fishYield} from '../src/asset-studio/coastal-resident-fish.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const guild='pinfish',target='gulf:0',source='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(count){
 const land=new Wetland(2187,{dayOfYear:190}),sim=new CoastalFaunaSim(2187);
 const e=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey===source).slice(0,count);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'adult',energy:.8,brood:null,sex:'M'});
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
 return sim.pinfishColonies.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key);
}
function census(sim,key){
 return residents(sim,key).map(a=>[a.slot,a.age,a.energy,a.len,a.lifeStage,a.sex,a.hypoxiaHours??0]).sort((a,b)=>a[0]-b[0]);
}
function oxygen(e,key,value){
 changeFood(e,'marineOxygen',key,(value-e.foodAt('marineOxygen',key))/PATCH_COUNT);
 close(e.foodAt('marineOxygen',key),value);
}
function tick(sim){
 sim.bioHours+=.5;
 for(const a of sim.agents)a.age+=.5;
 sim.exchangePinfish(.5);
 close(sim.ecology.fishBalance(guild));
 close(sim.ecology.marineBalance());
}
test('only connected surviving fish recolonize an oxygenated bed at equal prey supply',t=>{
 for(const mode of ['isolated','depleted','hypoxic','bare','restored']){
  let reference;
  for(const away of [[],[target],[source],[source,target]]){
   let sim=setup(mode==='depleted'?0:4);
   if(mode==='isolated'){
    sim.sectorRecords.delete(source);
    sim.loadedSectors.delete(source);
    sim.spawnSector(2,sim.land);
    sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey==='gulf:2').slice(0,4);
    for(const a of sim.agents)Object.assign(a,{sex:'M',lifeStage:'adult'});
   }
   const donor=mode==='isolated'?'gulf:2':source;
   cover(sim.ecology,target,.15);
   oxygen(sim.ecology,target,.04);
   for(const key of away)leave(sim,key===source?donor:key);
   const history=[];
   for(let i=1;i<=144;i++){
    const e=sim.ecology;
    if(i===49){
     if(mode!=='hypoxic')oxygen(e,target,1);
     if(mode!=='bare')cover(e,target,1);
    }
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,donor);
    const before=total();
    tick(sim);
    close(total(),before);
    const here=census(sim,target),there=census(sim,donor);
    assert.equal(here.length+there.length,mode==='depleted'?0:4);
    if(i<=48 || !['bare','restored'].includes(mode))assert.equal(here.length,0);
    history.push([here,there,e.foodAt(guild,target)]);
    if(away.length && (i===32||i===93))sim=reload(sim);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number((key===source?donor:key).split(':')[1]),sim.land);
   assert.deepEqual(census(sim,target),history.at(-1)[0]);
   assert.equal(sim.ecology.energyFlow.births,0);
  }
  t.diagnostic(JSON.stringify({mode,firstHour:(reference.findIndex(r=>r[0].length)+1)/2||null,final:reference.at(-1).slice(0,2).map(a=>a.length)}));
  assert.equal(reference.at(-1)[0].length>0,['bare','restored'].includes(mode));
 }
});
test('a sustained oxygen deficit removes juveniles first and recovery clears surviving debt',()=>{
 for(const away of [false,true]){
  let sim=setup(2);
  sim.agents[0].lifeStage='juvenile';
  oxygen(sim.ecology,target,.03);
  oxygen(sim.ecology,source,.03);
  if(away)leave(sim,source);
  for(let i=0;i<16;i++){
   tick(sim);
   if(i===6)sim=reload(sim);
  }
  assert.deepEqual(residents(sim,source).map(a=>a.lifeStage),['adult']);
  assert.equal(sim.ecology.energyFlow.deaths,1);
  oxygen(sim.ecology,source,1);
  for(let i=0;i<8;i++)tick(sim);
  assert.equal(residents(sim,source)[0].hypoxiaHours,0);
 }
});

test('young fish can escape to neighboring grass before severe oxygen debt becomes lethal',()=>{
 for(const grass of [.15,1]){
  const sim=setup(2);
  for(const a of sim.agents)a.lifeStage='juvenile';
  cover(sim.ecology,target,grass);
  oxygen(sim.ecology,source,.03);
  for(let i=0;i<16;i++)tick(sim);
  assert.equal(residents(sim,source).length,0);
  assert.equal(residents(sim,target).length,grass===1?1:0);
  assert.equal(sim.ecology.energyFlow.deaths+residents(sim,target).length,2);
 }
});

test('seasonal settlement needs a funded pair, oxygen and shelter even offscreen',()=>{
 for(const mode of ['paired','bare','alone','summer','unfunded','hypoxic']){
  for(const away of [false,true]){
   let sim=setup(2);
   const e=sim.ecology;
   oxygen(e,target,.03);
   if(mode!=='summer')sim.land.setClimate({...sim.land.climate,dayOfYear:52});
   if(mode!=='alone')sim.agents[0].sex='F';
   if(mode==='bare')cover(e,source,.15);
   if(mode==='unfunded')sim.agents[0].energy=.3;
   if(mode==='hypoxic')oxygen(e,source,.03);
   if(away)leave(sim,source);
   for(let i=0;i<1440 && !e.energyFlow.births;i++)tick(sim);
   const expected=Number(mode==='paired');
   assert.equal(e.energyFlow.births,expected,mode+' away='+away);
   close(e.energyFlow.breedingCost,.32*expected);
   sim=reload(sim);
   if(away)sim.spawnSector(1,sim.land);
   assert.equal(residents(sim,source).filter(a=>a.lifeStage==='juvenile').length,expected);
  }
 }
});

test('blades limit trout strikes at the bed, with the same grazing cost and no repeated meal after reload',()=>{
 for(const [grass,height,caught] of [[1,.1,false],[.15,.1,true],[1,.32,true]]){
  let sim=setup(1);
  const e=sim.ecology;
  cover(e,source,grass);
  const [a]=sim.agents;
  Object.assign(a,{lifeStage:'juvenile',y:a.bedY+height,foodSector:source});
  const trout={speciesId:'spotted-seatrout',guild:'spottedSeatrout',len:.4,sizeScale:1,
   x:a.x+.14,y:a.y,z:a.z,energy:.4};
  const before=e.resources.marineOxygen;
  close(e.transfer('epiphytes',guild,.00001,fishYield,undefined,source),1);
  close(before-e.resources.marineOxygen,.00001*fishCost);
  const stock=e.foodAt(guild,source);
  assert.equal(consumePrey(trout,a,.28,{ecology:e}),caught);
  assert.equal(e.foodAt(guild,source)<stock,caught);
  if(caught)assert.equal(consumePrey(trout,a,.28,{ecology:e,time:30}),false);
  sim=reload(sim);
  assert.equal(residents(sim,source).length,Number(!caught));
  close(sim.ecology.foodAt(guild,source),e.foodAt(guild,source));
  close(sim.ecology.fishBalance(guild));
  close(sim.ecology.marineBalance());
 }
});

test('bare sediment preserves grazing when prey are held constant and shrimp are absent',()=>{
 const sim=setup(1),e=sim.ecology;
 e.transfer('seagrassShrimp',null,5,0,undefined,source);
 const supply=()=>foodSupply(e,guild,guild,source);
 cover(e,source,1);
 const intact=supply();
 assert.ok(intact>0);
 cover(e,source,.15);
 close(supply(),intact);
 oxygen(e,source,.03);
 close(supply(),0);
});

test('a total loss persists after oxygen returns and the bed is revisited',()=>{
 let sim=setup(4);
 for(const key of [source,target])oxygen(sim.ecology,key,.03);
 leave(sim,source);
 for(let i=0;i<48;i++)tick(sim);
 assert.equal(sim.ecology.energyFlow.deaths,4);
 close(sim.ecology.foodAt(guild,source),.02);
 sim=reload(sim);
 sim.spawnSector(1,sim.land);
 for(const key of [source,target])oxygen(sim.ecology,key,1);
 for(let i=0;i<144;i++)tick(sim);
 for(const key of [source,target]){
  assert.equal(residents(sim,key).length,0);
  close(sim.ecology.foodAt(guild,key),.02);
 }
});
