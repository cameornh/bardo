import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {baitTransferError,startBaitfish} from '../src/asset-studio/coastal-baitfish.js';
import {fishLength,youngSupply,progressNursery,youngStage} from '../src/asset-studio/coastal-fish-nursery.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {advanceDrifters} from '../src/asset-studio/gulf-recruitment.js';
import {drawVisitors,stepVisitors} from '../src/asset-studio/gulf-visitors.js';

const key='gulf:0',other='bay:3';
const climate={dayOfYear:155,airTemperature:26,solarHour:9};
const coast=()=>new CoastalEcologySim({naturalOrigins:true});
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 for(const x of [...Object.values(e.baitfishBalance()),e.marineBalance(),baitTransferError(e)])close(x);
 for(const x of ['baitfish.early','baitfish.late','baitfish.eggs'])assert.ok(e.foodAt(x,key)>=0);
 for(const x of ['protozoa','marineOxygen','plankton'])assert.ok(e.foodAt(x,key)>=.02);
}
function field(e,source,k,value){
 const d=changeFood(e,source,k,(value-e.foodAt(source,k))/PATCH_COUNT);
 if(source!=='marineOxygen'){
  if(d>0)e.marineBudget.imports+=d;
  else e.marineBudget.exports-=d;
 }
 close(e.foodAt(source,k),value);
}
function seed(eggs,early=0,late=0){
 const e=coast();
 e.baitfishBudget=startBaitfish(e,0,eggs,{early,late});
 return e;
}
const advance=e=>progressNursery(e,.25,1,0);

test('a spawn moves through separate feeding stages, with no immediate recruitment or adult food credit',()=>{
 const e=seed(0),adult=e.guilds.baitfish;
 progressNursery(e,.25,1,.04);
 const b=e.baitfishBudget,n=b.young;
 close(b.eggs,.04);close(b.early);close(b.late);check(e);
 advance(e);
 assert.ok(b.early>0);
 close(n.protists+n.plankton);close(b.late);check(e);
 advance(e);
 assert.ok(n.protists>0&&n.plankton>0&&b.late>0);
 close(e.guilds.baitfish,adult-.04);
 close(n.recruited);close(b.feeding);check(e);
 advance(e);
 assert.ok(n.recruited>0&&n.oxygen>0&&n.respiration>0);
 close(e.guilds.baitfish,adult-.04+n.recruited);check(e);
 b.late+=.01;
 close(e.baitfishBalance().nursery,.01);
});

test('prey size changes feeding success, with separate local starvation and oxygen failure',()=>{
 const e=seed(.04,.02,.02);
 field(e,'protozoa',key,.02);
 field(e,'plankton',key,.8);
 field(e,'protozoa',other,.18);
 field(e,'plankton',other,.02);
 assert.ok(youngSupply(e,key,.004)<youngSupply(e,key,.014));
 assert.ok(youngSupply(e,other,.004)>youngSupply(e,other,.014));
 const zoo=e.foodAt('plankton',key),small=e.foodAt('protozoa',other);
 advance(e);
 assert.ok(e.foodAt('plankton',key)<zoo&&e.foodAt('protozoa',other)<small);
 close(e.foodAt('plankton',other),.02);close(e.foodAt('protozoa',key),.02);
 check(e);
 for(const missing of ['oxygen','both prey']){
  const f=seed(.04,.02,.02);
  for(const food of missing==='oxygen'?['marineOxygen']:['plankton','protozoa'])field(f,food,key,.02);
  const before=f.foodAt('baitfish',key);
  for(let i=0;i<48;i++)advance(f);
  close(f.foodAt('baitfish',key),before);
  assert.ok(f.foodAt('baitfish',other)>before);
  assert.ok(f.foodAt('baitfish.late',key)<f.foodAt('baitfish.late',other));
  assert.equal(f.baitfishBudget.failed>0,missing==='oxygen');
  check(f);
 }
});

test('larvae cannot overdraw a scarce resource or lose tissue to a full sediment pool',()=>{
 const e=seed(.01,2,3);
 Object.assign(e.resources,{plankton:.02000001,protozoa:.020001,marineOxygen:.02001,sedimentFood:5});
 e.marineBudget=marineBudget(e);
 advance(e);
 assert.ok(e.baitfishBudget.young.overflow>0);
 close(e.resources.sedimentFood,5);
 check(e);
});

test('gelatinous grazers share one appetite across all prey, including in unloaded water',()=>{
 for(const alive of [true,false]){
  const e=seed(.04,.02,.01),b=e.baitfishBudget;
  for(const id of Object.keys(e.drifters))if(!alive||id==='portuguese-man-o-war')Object.assign(e.drifters[id],{young:0,adult:0});
  const stock=e.guilds.baitfish,plankton=e.resources.plankton,larvae=b.early+b.late;
  advanceDrifters(e,.25,e.forcing(climate));
  assert.equal(b.young.eggPredation>0,alive);
  assert.equal(b.young.caught>0,alive);
  close(.04-b.eggs,b.young.eggPredation);
  close(larvae-b.early-b.late,b.young.caught);
  close(b.drifterMeals,b.young.eggPredation+b.young.caught);
  close(e.guilds.baitfish,stock);
  close(e.energyFlow.drifterFeeding,b.drifterMeals+plankton-e.resources.plankton);
  check(e);
 }
});

test('a live strand takes the actual size of fry from its patch, once, even after orphaning',()=>{
 for(const speciesId of ['moon-jelly','sea-nettle','portuguese-man-o-war']){
  const e=seed(0,.01,.02),fish=[];
  const ctx={ecology:e,land:{height:()=>-2},seaLevel:0,time:1,nearList:kind=>kind==='forageFish'?fish:[]};
  const v={speciesId,x:0,z:0,homeX:0,homeZ:0,size:.12,phase:0,visibility:1,rank:0,presence:1,
   hand:1,dry:0,state:'drifting',surface:0,bed:-2,vx:0,vz:0,yaw:0};
  stepVisitors([v],.01,ctx);
  const segments=[];
  drawVisitors([v],v,20,segments,ctx.land,()=>{},(out,...segment)=>out.push(segment));
  const [x,y,z]=segments[10];
  const fry={guild:'baitfish',speciesId:'baitfish',emerged:true,alive:true,visibility:1,len:.06,sizeScale:.08,x,y,z,foodSector:key};
  const before=e.guilds.baitfish;
  fish.push(fry);
  stepVisitors([v],.001,ctx);
  assert.equal(fry.deathCause,'predation',speciesId);
  stepVisitors([v],.001,ctx);
  assert.equal(e.energyFlow.captures,1);
  close(e.guilds.baitfish,before);
  const meal=.00012*(fishLength(fry)/.065)**3;
  close(e.foodAt('baitfish.early',key),.01-PATCH_COUNT*meal);
  close(e.foodAt('baitfish.early',other),.01);
  close(e.baitfishBudget.young.caught,meal);
  check(e);
 }
});

function brood(){
 const land=new Wetland(2187,climate),sim=new CoastalFaunaSim(2187),e=coast();
 e.reset(2187,land.climate);
 sim.ecology=e;
 sim.spawnSector(0,land,'gulf');
 const site=sim.sectorRecords.get(key).nurseries.find(s=>s.parent.guild==='baitfish');
 land.setClimate({...land.climate,dayOfYear:site.start+1});
 sim.syncCalendar();
 assert.equal(site.children.length,3);
 return {land,sim,e,site};
}
const fryIn=sim=>(sim.baitSchools.get(key)?.residents??sim.agents).filter(a=>a.guild==='baitfish'&&a.lifeStage==='juvenile');
function pass(sim,hours){
 for(let i=0;i<2*hours;i++){
  sim.bioHours+=.5;
  sim.exchangeBaitfish(.5);
 }
}
test('a nursery holds its size through calendar changes, travel and reload, and fails under sustained shortage',()=>{
 for(const starved of [false,true]){
  const lengths=[];
  for(const away of [false,true]){
   const {sim,e,land,site}=brood();
   if(starved)for(const food of ['protozoa','plankton'])field(e,food,key,.02);
   if(away){
    archiveSector(sim,key);
    sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
    sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
   }
   pass(sim,6);
   const fish=fryIn(sim);
   assert.equal(fish.length,3);
   const length=fishLength(fish[0]);
   assert.equal(length>.0027, !starved);
   lengths.push(length);
   land.setClimate({...land.climate,dayOfYear:site.start+2});
   sim.syncCalendar();
   close(fishLength(fryIn(sim)[0]),length);
   const copy=new CoastalFaunaSim(2187);
   copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,coast());
   if(away)copy.spawnSector(0,land);
   close(fishLength(fryIn(copy)[0]),length);
   check(copy.ecology);
   pass(copy,10);
   assert.equal(fryIn(copy).length,starved?0:3);
   if(starved)assert.ok(copy.ecology.baitfishBudget.young.observedDeaths>0);
   check(copy.ecology);
  }
  close(...lengths);
 }
});

test('independent undersized fish carry their own tissue when a school splits',()=>{
 const land=new Wetland(2187,{dayOfYear:60}),sim=new CoastalFaunaSim(2187);
 const e=sim.ecology=seed(0,0,.04),from='gulf:1',stage='baitfish.late';
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild==='baitfish'&&a.sectorKey===from);
 for(const a of sim.agents)Object.assign(a,{age:10,energy:.8,lifeStage:'juvenile',
  foodSector:from,growth:0,sizeScale:.009/a.len,dependent:false,natalSite:null});
 const adults=e.foodAt('baitfish',from),stock=e.foodAt(stage,from);
 const target=e.foodAt(stage,key),count=sim.agents.length;
 for(let i=0;i<48&&!sim.agents.some(a=>a.sectorKey===key);i++)pass(sim,.5);
 const arrived=sim.agents.filter(a=>a.sectorKey===key);
 assert.ok(arrived.length>=2);
 for(const a of arrived)assert.equal(youngStage(e,a),stage);
 close(e.foodAt('baitfish',from),adults);
 close(e.foodAt(stage,from),stock*(1-arrived.length/count));
 close(e.foodAt(stage,key),target+stock*arrived.length/count);
 check(e);
});

test('an inshore hunter eats a fry once and the school is not charged an adult catch',()=>{
 const {e,site}=brood();
 const fry=site.children[0],stock=e.guilds.baitfish;
 const hunter={guild:'spottedSeatrout',speciesId:'spotted-seatrout',energy:.5,len:.42,x:fry.x,y:fry.y,z:fry.z};
 assert.equal(youngStage(e,fry),'baitfish.early');
 assert.ok(consumePrey(hunter,fry,.28,{ecology:e}));
 assert.ok(!consumePrey(hunter,fry,.28,{ecology:e,time:99}));
 const taken=e.baitfishBudget.young.caught;
 assert.ok(taken>0);
 close(e.hunterBudgets.spottedSeatrout.observed.baitfish,taken);
 close(e.guilds.baitfish,stock);check(e);
});

test('mid-season saves preserve the living stages, historical hatches stay recruited, and old test worlds stay isolated',()=>{
 const old=new CoastalEcologySim();
 old.step(72,climate);
 assert.ok(old.baitfishBudget.hatch>0);
 assert.equal(old.baitfishBudget.young,undefined);
 const e=coast();
 e.restore(JSON.parse(JSON.stringify(old.snapshot())));
 close(e.baitfishBudget.young.recruited,old.baitfishBudget.hatch);
 close(e.guilds.baitfish,old.guilds.baitfish);check(e);
 field(e,'protozoa','gulf:16',.02);
 e.step(36,climate);
 assert.ok(e.baitfishBudget.early>0&&e.baitfishBudget.late>0);
 const copy=coast();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const s of [copy,e]){
  s.step(16,climate);
  check(s);
 }
 assert.deepEqual(copy.baitfishBudget,e.baitfishBudget);
 close(copy.foodAt('baitfish.early','gulf:16'),e.foodAt('baitfish.early','gulf:16'));
});

test('no diet can populate an empty nursery without eggs or donors',()=>{
 const e=seed(0);
 e.guilds.baitfish=.02;
 e.baitfishBudget=startBaitfish(e,0);
 for(let i=0;i<21;i++)e.step(24,{...climate,dayOfYear:155+i});
 close(e.guilds.baitfish,.02);
 close(e.baitfishBudget.hatch);close(e.baitfishBudget.young.recruited);
 check(e);
});

test('seasonal food and predator accounts close through the spawning window and the following winter',async t=>{
 const {advance}=await import('../tools/coastal-recovery.mjs');
 const e=new CoastalEcologySim({naturalOrigins:true,briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true});
 e.reset(2187,{...climate,dayOfYear:1});
 let peak=0,peakFish=0,peakPredators=0,maximumYoung=0;
 for(let day=1;day<=365;day++){
  for(let h=0;h<24;h+=4)advance(e,day,h,4,day===175);
  peak=Math.max(peak,Math.abs(e.marineBalance()));
  peakFish=Math.max(peakFish,...Object.values(e.baitfishBalance()).map(Math.abs));
  peakPredators=Math.max(peakPredators,baitTransferError(e));
  maximumYoung=Math.max(maximumYoung,e.baitfishBudget.early+e.baitfishBudget.late);
  if(day===110)close(maximumYoung);
 }
 const b=e.baitfishBudget,n=b.young;
 t.diagnostic(JSON.stringify({peak,peakFish,peakPredators,maximumYoung,spawn:b.spawn,hatch:b.hatch,...n}));
 assert.ok(peak<1e-8&&peakFish<1e-9&&peakPredators<1e-9);
 assert.ok(n.recruited>0&&n.advanced>0&&n.eggPredation>0&&n.caught>0);
 assert.ok(b.early+b.late<maximumYoung*.01);
});
