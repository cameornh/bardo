import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT,changeFood,relocateResident} from '../src/asset-studio/coastal-food.js';
import {patrolDiet,hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';

const guild='spottedSeatrout',target='gulf:0',source='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(neighbor=true){
 const land=new Wetland(2187,{dayOfYear:170}),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 if(neighbor)sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'adult',sizeScale:1,growth:1,energy:.8,foodSector:a.sectorKey});
 for(const rec of sim.sectorRecords.values())rec.nurseries=[];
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
const residents=(s,key)=>s.troutPatrols.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.troutPatrols.get(target)??s.sectorRecords.get(target)).trout;
const census=(s,key)=>residents(s,key).map(a=>[a.slot,a.age,a.energy,a.len,a.sizeScale,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function check(e){
 for(const v of Object.values(e.hunterBalance(guild)))close(v);
 close(e.fishBalance('pinfish'));
 close(e.marineBalance());
 close(e.shrimpBalance());
 for(const v of Object.values(e.baitfishBalance()))close(v);
}
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild){
  a.age+=h;
  if(a.growth<1 && a.energy>.5)growJuvenile(a,h);
 }
 s.exchangeSeatrout(h);
 check(s.ecology);
}
function remove(e,id,key=target){
 e.transfer(id,null,5,0,undefined,key,0,false,true);
 close(e.foodAt(id,key),.02);
}
function cover(e,key,value){
 const delta=changeFood(e,'seagrassHealth',key,(value-e.canopyAt(key))/PATCH_COUNT);
 if(delta<0)e.marineBudget.exports-=delta;
 else e.marineBudget.imports+=delta;
 close(e.canopyAt(key),value);
}

test('an adult follows returning baitfish into grass or open water without duplicating on visits',t=>{
 for(const mode of ['grass','bare','equal','no donor']){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let s=setup();
   const e=s.ecology;
   remove(e,guild);
   if(mode==='no donor')remove(e,guild,source);
   for(const k of [target,source]){
    cover(e,k,mode==='bare' && k===target?.15:1);
    remove(e,'baitfish',k);
   }
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=192;i++){
    const eco=s.ecology;
    if(i===49 && mode!=='equal')assert.ok(relocateResident(eco,'baitfish','gulf:-1',target,1)>0);
    const total=()=>eco.foodAt(guild,target)+eco.foodAt(guild,source);
    const before=total();
    tick(s);
    close(total(),before);
    const here=census(s,target),there=census(s,source);
    assert.equal(here.length+there.length,mode==='no donor'?0:1);
    if(i<=48)assert.equal(here.length,0);
    history.push([here,there,eco.foodAt(guild,target)]);
    if(away.length && (i===30||i===125))s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   for(const k of away)s.spawnSector(k===target?0:1,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[0]);
  }
  const first=(reference.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(JSON.stringify({mode,first}));
  assert.equal(first>0,mode==='grass'||mode==='bare');
 }
});

test('baitfish loss redirects hunting to shrimp and pinfish and only real captures offset meals',()=>{
 let s=setup();
 const e=s.ecology,fish=residents(s,target)[0];
 const rate=k=>hourlyLocalMeal(e,guild,k,target);
 const total=()=>Object.keys(patrolDiet(guild,e,target)).reduce((sum,k)=>sum+rate(k),0);
 const before=total(),shrimp=rate('seagrassShrimp'),pinfish=rate('pinfish');
 remove(e,'baitfish');
 close(rate('baitfish'));
 assert.ok(rate('pinfish')>pinfish && rate('seagrassShrimp')>shrimp && total()<before);
 close(hourlyLocalMeal(e,guild,'pinfish',source),pinfish);
 for(const [name,id] of [['seagrassShrimp','grass-shrimp'],['pinfish','pinfish']]){
  const prey={guild:name,speciesId:id,foodSector:target,x:fish.x,y:fish.y,z:fish.z,len:.02};
  const stock=e.foodAt(name,target),other=e.foodAt(name,source);
  assert.ok(consumePrey(fish,prey,.28,{ecology:e,time:name==='pinfish'?40:1}));
  close(stock-e.foodAt(name,target),e.hunterBudgets[guild].observed[name]*PATCH_COUNT);
  close(e.foodAt(name,source),other);
 }
 s=reload(s);
 const observed=s.ecology.hunterBudgets[guild].observed;
 assert.deepEqual(observed,e.hunterBudgets[guild].observed);
 s.ecology.step(.5,s.land.climate);
 tick(s);
 close(s.ecology.energyFlow.replacedFeeding,observed.seagrassShrimp+observed.pinfish);
});

test('summer arrivals draw from the shelf and recover grass beds sooner',t=>{
 const times={};
 for(const mode of ['grass','bare','winter','extinct']){
  let reference;
  for(const away of [false,true]){
   let s=setup(false);
   remove(s.ecology,guild);
   if(mode==='extinct'){
    const b=s.ecology.hunterBudgets[guild];
    b.shelf=b.openingShelf=0;
    s.ecology.transfer(guild,null,5,0);
   }
   if(away)leave(s,target);
   const history=[];
   for(let h=1;h<=144;h++){
    const e=s.ecology;
    e.step(1,{dayOfYear:mode==='winter'?15:180});
    cover(e,target,mode==='bare'?.15:1);
    const stock=e.guilds[guild];
    tick(s,1);
    close(stock,e.guilds[guild]);
    history.push([state(s).returned,census(s,target),state(s).offshore]);
    if(h===24||h===100)s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   assert.equal(state(s).settled,0);
   if(mode==='extinct')close(s.ecology.hunterBudgets[guild].arrivals);
  }
  times[mode]=reference.findIndex(row=>row[0])+1;
  t.diagnostic(JSON.stringify({mode,hour:times[mode]}));
 }
 assert.ok(times.grass>0 && times.bare>times.grass);
 assert.equal(times.winter+times.extinct,0);
});

test('breeding costs energy but only surviving juveniles settle in grass',t=>{
 for(const mode of ['grass','bare','no mate','winter','hungry']){
  let reference;
  for(const away of [false,true]){
   let s=setup();
   residents(s,target)[0].sex='F';
   residents(s,source)[0].sex=mode==='no mate'?'F':'M';
   if(mode==='hungry')residents(s,target)[0].energy=.25;
   if(away){leave(s,target);leave(s,source);}
   const history=[];
   for(let day=1;day<=14;day++){
    const e=s.ecology;
    e.step(24,{dayOfYear:mode==='winter'?15:170+day});
    cover(e,target,mode==='bare'?.15:1);
    tick(s,24);
    history.push([state(s).settled,census(s,target),e.energyFlow.breedingCost]);
    if(day===2||day===10)s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   if(away)s.spawnSector(0,s.land);
   assert.equal(s.ecology.energyFlow.breedingCost>0,['grass','bare'].includes(mode),mode);
   assert.equal(residents(s,target).filter(a=>a.lifeStage==='juvenile').length,mode==='grass'?1:0,mode);
  }
  t.diagnostic(JSON.stringify({mode,day:reference.findIndex(row=>row[0])+1}));
 }
});

test('grass protects juveniles during successive baitfish and shrimp shortages',()=>{
 for(const stage of ['adult','juvenile'])for(const mode of ['grass','bare','starvation']){
  for(const away of [false,true]){
   let s=setup(false);
   const e=s.ecology,fish=residents(s,target)[0];
   if(stage==='juvenile')Object.assign(fish,{lifeStage:stage,sizeScale:.1,growth:0});
   cover(e,target,mode==='bare'?.15:1);
   remove(e,'baitfish');
   if(mode==='starvation')for(const k of ['pinfish','surfFish','seagrassShrimp'])remove(e,k);
   if(away)leave(s,target);
   const initial=e.energyFlow.deaths;
   for(let i=0;i<288;i++){
    tick(s);
    if(i===64)s=reload(s);
   }
   // With shrimp still available, either bottom can support a trout.
   if(mode!=='starvation'){
    assert.equal(residents(s,target).length,1);
    remove(s.ecology,'seagrassShrimp');
    for(let i=0;i<288;i++)tick(s);
   }
   if(away)s.spawnSector(0,s.land);
   const lost=mode==='starvation'||(stage==='juvenile' && mode==='bare');
   assert.equal(residents(s,target).length,lost?0:1,stage+' '+mode);
   assert.equal(s.ecology.energyFlow.deaths-initial,lost?1:0);
   if(lost)close(s.ecology.foodAt(guild,target),.02);
  }
 }
});
