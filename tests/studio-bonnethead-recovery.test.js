import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {PATCH_COUNT,assignRecruit,relocateResident} from '../src/asset-studio/coastal-food.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';

const guild='coastalSharks',target='gulf:0',neighborKey='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(neighbor=true){
 const land=new Wetland(2187,{dayOfYear:170}),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 if(neighbor)sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:10,lifeStage:'juvenile',sizeScale:1,growth:1,energy:.8,foodSector:a.sectorKey});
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
const residents=(s,key)=>s.sharkPatrols.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.sharkPatrols.get(target)??s.sectorRecords.get(target)).shark;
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
 s.exchangeBonnetheads(h);
 check(s.ecology);
}
function remove(e,id,key=target){
 e.transfer(id,null,5,0,undefined,key,0,false,true);
 close(e.foodAt(id,key),.02);
}
test('only a richer adjacent bed attracts a lone patrol, including across streamed boundaries',t=>{
 for(const mode of ['richer','equal','no donor']){
  let reference;
  for(const away of [[],[target],[neighborKey],[target,neighborKey]]){
   let s=setup();
   remove(s.ecology,guild,neighborKey);
   if(mode==='no donor')remove(s.ecology,guild);
   for(const k of [target,neighborKey])remove(s.ecology,'swimmingCrabs',k);
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=240;i++){
    const e=s.ecology;
    if(i===49 && mode!=='equal')assert.ok(relocateResident(e,'swimmingCrabs','gulf:2',neighborKey,1)>0);
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,neighborKey);
    const before=total();
    tick(s);
    close(total(),before);
    const here=census(s,target),there=census(s,neighborKey);
    assert.equal(here.length+there.length,mode==='no donor'?0:1);
    if(i<=48)assert.equal(there.length,0);
    history.push([here,there,e.foodAt(guild,target)]);
    if(away.length && (i===30||i===140))s=reload(s);
   }
   if(!reference)reference=history;
   else for(let i=0;i<history.length;i++)assert.deepEqual(history[i],reference[i]);
   for(const k of away)s.spawnSector(k===target?0:1,s.land);
   assert.deepEqual(census(s,neighborKey),history.at(-1)[1]);
  }
  const first=(reference.findIndex(row=>row[1].length)+1)/2;
  t.diagnostic(JSON.stringify({mode,first}));
  assert.equal(first>0,mode==='richer');
 }
});

test('shrimp sustain a patrol after crab loss, losing both prey exhausts it',()=>{
 for(const starve of [false,true])for(const away of [false,true]){
  let s=setup(false);
  const e=s.ecology,rate=id=>hourlyLocalMeal(e,guild,id,target);
  const shrimp=rate('seagrassShrimp');
  remove(e,'swimmingCrabs');
  close(rate('swimmingCrabs'));
  assert.ok(rate('seagrassShrimp')>shrimp);
  if(starve)remove(e,'seagrassShrimp');
  if(away)leave(s,target);
  const deaths=e.energyFlow.deaths;
  for(let i=0;i<288;i++){
   tick(s);
   if(i===40)s=reload(s);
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
   if(mode==='extinct')close(s.ecology.hunterBudgets[guild].arrivals);
  }
  times[mode]=reference.findIndex(row=>row[0])+1;
  t.diagnostic(JSON.stringify({mode,hour:times[mode]}));
  assert.equal(reference.at(-1)[0],mode==='summer'?1:0);
 }
 assert.ok(times.summer>0 && !times.winter && !times.extinct);
});

test('nursery settlement draws on regional stock once and preserves juvenile size through independence',t=>{
 for(const empty of [false,true]){
  let reference;
  for(const away of [false,true]){
   let s=setup(false);
   const e=s.ecology;
   if(empty)for(const id of ['swimmingCrabs','seagrassShrimp'])remove(e,id);
   if(away)leave(s,target);
   const history=[];
   for(const day of [230,241,256,305,325]){
    s.land.climate.dayOfYear=day;
    const before=s.ecology.guilds[guild];
    s.syncCalendar(s.land);
    close(s.ecology.guilds[guild],before);
    tick(s);
    history.push([census(s,target),s.ecology.energyFlow.births,s.ecology.foodAt(guild,target)]);
    if(day===241 || day===305)s=reload(s);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   if(away)s.spawnSector(0,s.land);
   const pups=residents(s,target).filter(a=>a.sizeScale<1);
   assert.equal(pups.length,history.at(-1)[1]);
   assert.equal(pups.length>0,!empty);
   assert.equal(history[1][2]>history[0][2],!empty);
   close(residents(s,target)[0].energy,.8);
   for(const pup of pups){
    assert.ok(!pup.natalSite);
    close(pup.len*pup.sizeScale,.49+(pup.len-.49)*.5/(.15*pup.maxAge));
    growJuvenile(pup,.16*pup.maxAge);
    assert.equal(pup.lifeStage,'juvenile');
   }
  }
  t.diagnostic(JSON.stringify({empty,pups:reference.at(-1)[1]}));
 }
});

test('a shrimp below strike depth or behind grass is safe and a catch debits just its own bed',()=>{
 const s=setup(),ecology=s.ecology,a=s.agents[0];
 const prey={speciesId:'grass-shrimp',guild:'seagrassShrimp',sectorKey:neighborKey,foodSector:neighborKey,
  alive:true,visibility:1,x:a.x+.28,z:a.z,y:a.y-.3,bedY:a.y-.33,bedCanopy:0,len:.04};
 const stock=k=>ecology.foodAt(prey.guild,k);
 const here=stock(target),there=stock(neighborKey);
 const strike=()=>consumePrey(a,prey,.34,{ecology});
 assert.equal(strike(),false);
 a.y=prey.y+.08;
 prey.bedCanopy=1;
 assert.equal(strike(),false);
 close(stock(neighborKey),there);
 prey.bedCanopy=0;
 assert.ok(strike());
 close(stock(target),here);
 const meal=ecology.hunterBudgets[guild].observed.seagrassShrimp;
 assert.ok(meal>0);
 close(there-stock(neighborKey),meal*PATCH_COUNT);
 check(ecology);
});

test('an occupied nursery cannot draw pups from an exhausted regional remainder or retry mid-season',()=>{
 let s=setup(false);
 const e=s.ecology;
 // Assign almost all remaining shark stock elsewhere, leaving the local patrol intact.
 const mean=e.guilds[guild]-.02;
 assert.ok(assignRecruit(e,guild,target,.01));
 assert.ok(assignRecruit(e,guild,'gulf:3',.01));
 assert.ok(assignRecruit(e,guild,'gulf:3',mean*(PATCH_COUNT-e.foodPatches[guild].sum)-1e-7));
 assert.ok(e.foodAt(guild,target)>.1);
 s.land.climate.dayOfYear=245;
 s.syncCalendar(s.land);
 assert.equal(s.agents.length,1);
 assert.equal(e.energyFlow.births,0);
 assert.ok(state(s).nurseryUsed);
 s=reload(s);
 assert.equal(residents(s,target).length,1);
 assert.ok(state(s).nurseryUsed);
});
