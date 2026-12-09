import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT,changeFood,relocateResident} from '../src/asset-studio/coastal-food.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';

const guild='southernFlounder',target='gulf:0',source='gulf:1';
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
const residents=(s,key)=>s.flounderPatrols.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.flounderPatrols.get(target)??s.sectorRecords.get(target)).flounder;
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
 s.exchangeFlounder(h);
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

test('adjacent flounder follow returning bottom prey without duplicating on visits',t=>{
 for(const mode of ['edge','bare','equal','no donor']){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let s=setup();
   const e=s.ecology;
   remove(e,guild);
   if(mode==='no donor')remove(e,guild,source);
   for(const k of [target,source]){
    cover(e,k,mode==='bare'?.15:.575);
    remove(e,'seagrassShrimp',k);
    remove(e,'pinfish',k);
   }
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=480;i++){
    const eco=s.ecology;
    if(i===49 && mode!=='equal')for(const prey of ['pinfish','seagrassShrimp'])assert.ok(relocateResident(eco,prey,'gulf:-1',target,1)>0);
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
  assert.equal(first>0,mode==='edge'||mode==='bare');
 }
});

test('ambush openings increase access while solid grass shelters prey and observed meals replace demand once',()=>{
 let s=setup();
 const e=s.ecology,fish=residents(s,target)[0];
 const rate=k=>hourlyLocalMeal(e,guild,k,target);
 const measures=[.15,.575,1].map(grass=>{
  cover(e,target,grass);
  return [rate('baitfish'),rate('pinfish'),rate('seagrassShrimp')];
 });
 const [sand,edge,dense]=measures;
 assert.ok(edge[0]>sand[0] && edge[0]>dense[0]);
 assert.ok(sand[1]>dense[1] && sand[2]>dense[2]);
 cover(e,target,.575);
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

test('offshore spawning supplies delayed settlement even without local parents',t=>{
 const times={};
 for(const mode of ['edge','sand','summer','extinct']){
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
   for(let day=1;day<=64;day++){
    const e=s.ecology,b=e.hunterBudgets[guild];
    e.step(24,{dayOfYear:mode==='summer'?160+day:1+(303+day)%365});
    cover(e,target,mode==='sand'?.15:.575);
    const stock=e.guilds[guild];
    tick(s,24);
    close(stock,e.guilds[guild]);
    assert.ok(b.early>=0 && b.middle>=0 && b.larvae>=b.early+b.middle-1e-10);
    if(day===5 && ['edge','sand'].includes(mode)){
     assert.ok(b.spawn>b.hatch && b.hatch>b.recruits && b.larvae>0);
     assert.equal(residents(s,target).length,0);
    }
    if(mode==='extinct')close(b.arrivals+b.recruits+b.spawn);
    if(mode==='summer')close(b.spawn+b.hatch+b.recruits);
    history.push([state(s).settled,state(s).returned,census(s,target),b.larvae,b.recruits]);
    if(day===8||day===45)s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[2]);
   assert.equal(s.ecology.energyFlow.breedingCost,0);
   if(mode==='extinct')assert.equal(residents(s,target).length,0);
  }
  times[mode]=reference.findIndex(row=>row[0])+1;
  t.diagnostic(JSON.stringify({mode,settlement:times[mode],adult:reference.findIndex(row=>row[1])+1}));
  if(mode==='summer')assert.ok(reference.some(row=>row[1]));
 }
 assert.ok(times.edge>5 && times.sand>times.edge);
 assert.equal(times.extinct+times.summer,0);
});

test('a depleted bed cannot store a passing pulse for later or replay it on reopening',()=>{
 let s=setup(false);
 const e=s.ecology,b=e.hunterBudgets[guild];
 for(const prey of ['seagrassShrimp','pinfish','baitfish','surfFish'])remove(e,prey);
 remove(e,guild);
 b.larvae=b.openingLarvae=.01;
 e.step(12,{dayOfYear:190});
 for(const prey of ['seagrassShrimp','pinfish','baitfish','surfFish'])remove(e,prey);
 tick(s,12);
 assert.ok(b.recruits>0);
 close(state(s).young);
 leave(s,target);
 s=reload(s);
 assert.ok(relocateResident(s.ecology,'pinfish','gulf:-1',target,1)>0);
 tick(s);
 s.spawnSector(0,s.land);
 close(state(s).young);
 assert.equal(residents(s,target).length,0);
});

test('a live flounder detects a crossing fish farther away at an opening and strikes only at close range',()=>{
 function approach(grass,distance){
  const land=new Wetland(2187),s=new CoastalFaunaSim(2187),e=new CoastalEcologySim();
  s.spawnSector(0,land);
  const a=s.agents.find(a=>a.guild===guild),p=s.agents.find(a=>a.guild==='baitfish');
  Object.assign(a,{energy:.3,satiation:.1,hunger:.9,fear:0,rank:0,sizeScale:1});
  Object.assign(p,{x:a.x+distance,z:a.z,y:a.y,len:.02,width:.006,rank:.01});
  s.agents=[a,p];
  cover(e,target,grass);
  s.step(.04,land,null,null,e);
  return a;
 }
 assert.notEqual(approach(.15,1.8).state,'hunting');
 const edge=approach(.575,1.8);
 assert.equal(edge.state,'hunting');
 assert.equal(edge.lastCatchGuild,undefined);
 assert.equal(approach(.15,.02).lastCatchGuild,'baitfish');
});
