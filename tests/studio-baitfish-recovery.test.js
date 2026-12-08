import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const guild='baitfish',target='gulf:0',source='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(index=1){
 const land=new Wetland(2187,{dayOfYear:60}),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(index,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:10,energy:.8,lifeStage:'adult',foodSector:a.sectorKey});
 return sim;
}
function field(e,key,name,value){
 const amount=changeFood(e,name,key,(value-e.foodAt(name,key))/PATCH_COUNT);
 if(name==='plankton'){
  if(amount<0)e.marineBudget.exports-=amount;
  else e.marineBudget.imports+=amount;
 }
 close(e.foodAt(name,key),value);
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
 return sim.baitSchools.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
}
function census(sim,key){
 return residents(sim,key).map(a=>[a.slot,a.rank,a.age,a.energy,a.len,a.lifeStage,a.sex,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
}
function check(e){
 for(const v of Object.values(e.baitfishBalance()))close(v);
 close(e.marineBalance());
}
function tick(sim){
 sim.bioHours+=.5;
 for(const a of sim.agents)a.age+=.5;
 sim.exchangeBaitfish(.5);
 check(sim.ecology);
}
function hunt(sim,a){
 const predator={guild:'spottedSeatrout',speciesId:'spotted-seatrout',len:.45,energy:.5,x:a.x,y:a.y,z:a.z};
 assert.ok(consumePrey(predator,a,.28,{ecology:sim.ecology}));
}
test('recovery moves real schoolmates only after plankton returns, across visits and saves',t=>{
 for(const mode of ['connected','isolated','depleted','shortage']){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   const index=mode==='isolated'?2:1,donor='gulf:'+index;
   let sim=setup(index);
   const e=sim.ecology;
   for(const a of residents(sim,target).slice(0,2))hunt(sim,a);
   assert.ok(e.baitfishBudget.visibleMeals>0);
   // A concentrated feeding event exhausts the remaining local tissue.
   assert.ok(e.recordPredation('spottedSeatrout',guild,1,undefined,target)>0);
   close(e.foodAt(guild,target),.02);
   for(const residual of Object.values(e.hunterBalance('spottedSeatrout')))close(residual);
   if(mode==='depleted')e.transfer(guild,null,5,0,undefined,donor,0,false,true);
   field(e,target,'plankton',.02);
   for(const key of away)leave(sim,key===source?donor:target);
   const history=[];
   for(let i=1;i<=144;i++){
    const eco=sim.ecology;
    if(i===49 && mode!=='shortage')field(eco,target,'plankton',1);
    const total=()=>eco.foodAt(guild,target)+eco.foodAt(guild,donor);
    const before=total();
    tick(sim);
    close(total(),before);
    const here=census(sim,target),there=census(sim,donor);
    if(i<=48||mode!=='connected')assert.equal(here.length,0);
    assert.equal(here.length+there.length,mode==='depleted'?0:24);
    if(!here.length)close(eco.feedLocal(guild,'plankton',target,.00001));
    history.push([here,there,eco.foodAt(guild,target),eco.baitfishBudget.visibleMeals]);
    if(away.length && (i===32||i===93))sim=reload(sim);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(key===source?index:0,sim.land);
   assert.deepEqual(census(sim,target),history.at(-1)[0]);
   assert.equal(sim.ecology.energyFlow.births,0);
   if(mode==='connected')assert.equal(new Set(residents(sim,target).map(a=>a.podObj.inSurf)).size,2);
   for(const a of residents(sim,target))assert.ok(sim.sectorRecords.get(target).baitPods.includes(a.podObj));
  }
  t.diagnostic(JSON.stringify({mode,firstHour:(reference.findIndex(r=>r[0].length)+1)/2||null,final:reference.at(-1).slice(0,2).map(a=>a.length)}));
  if(mode==='connected')assert.ok(reference.at(-1)[0].length>=2);
 }
});

test('plankton shortages and predator meals persist without a second withdrawal',()=>{
 for(const away of [false,true]){
  let sim=setup();
  const e=sim.ecology;
  const before=e.resources.plankton;
  assert.ok(e.feedLocal(guild,'plankton',target,.00001)>0);
  close(before-e.resources.plankton,e.baitfishBudget.observed);
  hunt(sim,residents(sim,target)[0]);
  const paid=e.baitfishBudget.visibleMeals;
  for(const key of [source,target])field(e,key,'plankton',.02);
  if(away)leave(sim,target);
  for(let i=0;i<124;i++){
   tick(sim);
   if(i===57)sim=reload(sim);
  }
  assert.equal(sim.ecology.energyFlow.deaths,47);
  if(away)sim.spawnSector(0,sim.land);
  for(const key of [source,target])field(sim.ecology,key,'plankton',1);
  for(let i=0;i<48;i++)tick(sim);
  for(const key of [source,target]){
   assert.equal(residents(sim,key).length,0);
   close(sim.ecology.foodAt(guild,key),.02);
  }
  close(sim.ecology.baitfishBudget.visibleMeals,paid);
  close(sim.ecology.baitfishBudget.observed,e.baitfishBudget.observed);
 }
});

test('funded clutches hatch once with a mate, local plankton and oxygen, including while away',()=>{
 for(const mode of ['fed','plankton','marineOxygen','unpaired']){
  let reference;
  for(const away of [false,true]){
   let sim=setup();
   const site=sim.sectorRecords.get(target).nurseries.find(s=>s.parent.guild===guild);
   const day=site.start;
   if(mode==='unpaired')for(const a of residents(sim,target))a.sex='F';
   if(away)leave(sim,target);
   const history=[];
   for(const age of [0,1,2,9,18]){
    if(mode==='plankton'||mode==='marineOxygen')field(sim.ecology,target,mode,age<=1?.02:1);
    sim.land.setClimate({...sim.land.climate,dayOfYear:day+age});
    sim.syncCalendar();
    if(age===1)sim=reload(sim);
    const fry=residents(sim,target).filter(a=>a.lifeStage==='juvenile');
    assert.equal(fry.length,mode==='fed'&&age>0?3:0,mode+' '+age);
    assert.equal(new Set(residents(sim,target).map(a=>a.slot)).size,24+fry.length);
    history.push(fry.map(a=>[a.slot,a.energy,a.len*a.sizeScale,a.sex]));
    check(sim.ecology);
   }
   if(away)sim.spawnSector(0,sim.land);
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   if(mode==='fed'){
    const fry=residents(sim,target).filter(a=>a.lifeStage==='juvenile');
    assert.equal(fry.length,3);
    for(const a of fry){
     close(a.len*a.sizeScale,.019);
     assert.ok(!a.natalSite && a.podObj);
    }
   }
  }
 }
});

test('regional shelf exchange and plankton production cannot refill an extinct streamed school',()=>{
 const sim=setup(2),e=sim.ecology;
 e.transfer(guild,null,5,0,undefined,target,0,false,true);
 for(let i=0;i<48;i++){
  e.step(.5,sim.land.climate);
  tick(sim);
  close(e.foodAt(guild,target),.02);
  assert.equal(residents(sim,target).length,0);
 }
});

test('a lost spawning adult leaves swimming fry in their original school at their existing size',()=>{
 for(const away of [false,true]){
  let sim=setup();
  const site=sim.sectorRecords.get(target).nurseries.find(s=>s.parent.guild===guild);
  sim.land.setClimate({...sim.land.climate,dayOfYear:site.start+6});
  sim.syncCalendar();
  assert.equal(site.children.length,3);
  const length=site.children[0].len,pod=site.parent.podId;
  hunt(sim,site.parent);
  if(away)leave(sim,target);
  sim.exchangeBaitfish(0);
  sim=reload(sim);
  if(away)sim.spawnSector(0,sim.land);
  const fry=residents(sim,target).filter(a=>a.lifeStage==='juvenile');
  assert.equal(fry.length,3);
  for(const a of fry){
   close(a.len*a.sizeScale,length);
   assert.equal(a.podId,pod);
   assert.ok(!a.natalSite);
  }
 }
});
