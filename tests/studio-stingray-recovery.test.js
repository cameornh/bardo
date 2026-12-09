import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {PATCH_COUNT,relocateResident} from '../src/asset-studio/coastal-food.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';

const guild='rays',target='gulf:0',source='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(neighbor=true){
 const land=new Wetland(2187,{dayOfYear:170}),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 if(neighbor)sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'adult',sizeScale:1,growth:1,energy:.8,foodSector:a.sectorKey});
 for(const rec of sim.sectorRecords.values())rec.nurseries=rec.nurseries.filter(n=>n.parent.guild===guild);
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
const residents=(s,key)=>s.rayPatrols.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.rayPatrols.get(target)??s.sectorRecords.get(target)).ray;
const census=(s,key)=>residents(s,key).map(a=>[a.slot,a.age,a.energy,a.len,a.sizeScale,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function check(e){
 for(const v of Object.values(e.hunterBalance(guild)))close(v);
 close(e.swimmingCrabBalance());
 close(e.marineBalance());
 close(e.shrimpBalance());
 for(const id of ['coquinaClams','bayScallops'])close(e.molluskBalance(id));
}
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild){
  a.age+=h;
  if(!a.natalSite && a.growth<1 && a.energy>.5)growJuvenile(a,h);
 }
 s.exchangeStingrays(h);
 check(s.ecology);
}
function remove(e,id,key=target){
 e.transfer(id,null,5,0,undefined,key,0,false,true);
 close(e.foodAt(id,key),.02);
}
const prey=['coquinaClams','bayScallops','bedWorms','swimmingCrabs','seagrassShrimp'];
test('neighboring rays relocate with their shelter only after prey returns',t=>{
 for(const mode of ['connected','no donor','equal']){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let s=setup();
   remove(s.ecology,guild);
   if(mode==='no donor')remove(s.ecology,guild,source);
   for(const k of [target,source])for(const id of prey.slice(0,4))remove(s.ecology,id,k);
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=240;i++){
    const e=s.ecology;
    if(i===49 && mode!=='equal')for(const id of ['coquinaClams','swimmingCrabs','bayScallops'])
     assert.ok(relocateResident(e,id,'gulf:-1',target,1)>0);
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,source);
    const before=total();
    tick(s);
    close(total(),before);
    const here=census(s,target),there=census(s,source);
    assert.equal(here.length+there.length,mode==='no donor'?0:1);
    if(i<=48)assert.equal(here.length,0);
    history.push([here,there,e.foodAt(guild,target)]);
    if(away.length && (i===30||i===140))s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   for(const k of away)s.spawnSector(k===target?0:1,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[0]);
   if(mode==='connected'){
    const ray=residents(s,target)[0],site=s.sectorRecords.get(target).habitat.get('atlantic-stingray')[0];
    assert.ok(ray);
    close(ray.shelterX,site.shelterX);close(ray.shelterZ,site.shelterZ);
   }
  }
  const first=(reference.findIndex(row=>row[0].length)+1)/2;
  assert.equal(first>0,mode==='connected');
  t.diagnostic(JSON.stringify({mode,first}));
 }
});

test('crab loss increases shrimp and worm demand, but an exhausted bed loses its ray',()=>{
 for(const starve of [false,true])for(const away of [false,true]){
  let s=setup(false);
  const e=s.ecology,rate=id=>hourlyLocalMeal(e,guild,id,target);
  const shrimp=rate('seagrassShrimp'),worms=rate('bedWorms');
  remove(e,'swimmingCrabs');
  close(rate('swimmingCrabs'));
  assert.ok(rate('seagrassShrimp')>shrimp && rate('bedWorms')>worms);
  if(starve)for(const id of prey.filter(id=>id!=='swimmingCrabs'))remove(e,id);
  if(away)leave(s,target);
  const deaths=e.energyFlow.deaths;
  for(let i=0;i<288;i++){
   tick(s);
   if(i===80)s=reload(s);
  }
  if(away)s.spawnSector(0,s.land);
  assert.equal(residents(s,target).length,starve?0:1);
  assert.equal(s.ecology.energyFlow.deaths-deaths,starve?1:0);
 }
});

test('seasonal returns use finite regional arrivals and never replay on a visit',t=>{
 const times={};
 for(const mode of ['summer','winter','extinct']){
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
    const before=e.guilds[guild];
    tick(s,1);
    close(before,e.guilds[guild]);
    history.push([state(s).returned,census(s,target),state(s).offshore]);
    if(h===24||h===100)s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[1]);
   assert.equal(state(s).settled,0);
   if(mode==='extinct')close(s.ecology.hunterBudgets.rays.arrivals);
  }
  times[mode]=reference.findIndex(row=>row[0])+1;
  t.diagnostic(JSON.stringify({mode,hour:times[mode]}));
  assert.equal(reference.at(-1)[0],mode==='extinct'?0:1);
 }
 assert.ok(times.summer<times.winter);
});

test('a nursery advances through an absence and produces only one pup across saves',()=>{
 let reference;
 for(const away of [false,true]){
  let s=setup(false);
  if(away)leave(s,target);
  const history=[];
  for(const day of [190,225,244,256,305]){
   s.land.climate.dayOfYear=day;
   s.syncCalendar(s.land);
   tick(s);
   history.push([census(s,target),s.ecology.energyFlow.births]);
   if(day===225)s=reload(s);
  }
  if(!reference)reference=history;
  else assert.deepEqual(history,reference);
  assert.equal(history[1][0].length,2);
  assert.equal(history.at(-1)[1],1);
  if(away)s.spawnSector(0,s.land);
  const pup=residents(s,target).find(a=>a.lifeStage==='juvenile');
  assert.ok(!pup.natalSite && pup.sizeScale<1);
  assert.ok(Math.abs(pup.len*pup.sizeScale-.22)<.001);
  growJuvenile(pup,.16*pup.maxAge);
  assert.equal(pup.lifeStage,'adult');
  assert.ok(pup.len*pup.sizeScale>.22);
 }
});

test('Gulf and bay excavations remove only local meals, with no digging on an empty bed',()=>{
 for(const band of ['gulf','bay'])for(const bare of [false,true]){
  const s=new CoastalFaunaSim(2187),land=new Wetland(2187),e=new CoastalEcologySim();
  s.spawnSector(0,land,band);
  const a=s.agents.find(a=>a.guild===guild),key=a.sectorKey;
  s.agents=[a];
  Object.assign(a,{energy:.2,satiation:.1,hunger:.9,fear:0,phase:5,settleTimer:0});
  a.cyber.activeDrive='forage';
  const foods=['bedWorms',band==='bay'?'bayScallops':'coquinaClams'];
  if(bare)for(const id of foods)remove(e,id,key);
  const before=foods.map(id=>[e.foodAt(id,key),e.foodAt(id,band+':1')]);
  s.step(.04,land,null,null,e);
  assert.equal(a.state==='excavating',!bare);
  const observed=e.hunterBudgets.rays.observed;
  let paid=0;
  for(const [i,id] of foods.entries()){
   const meal=observed[id]??0;
   assert.equal(meal>0,!bare);
   close(before[i][0]-e.foodAt(id,key),meal*PATCH_COUNT);
   close(before[i][1],e.foodAt(id,band+':1'));
   paid+=meal;
  }
  const copy=new CoastalEcologySim();
  copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
  copy.step(.5,land.climate);
  close(copy.energyFlow.replacedFeeding,paid);
  check(copy);
 }
});
