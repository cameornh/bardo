import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore,FAUNA_SECTOR_M} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchange} from '../src/asset-studio/coastal-population.js';

test('meals and deaths debit one stock and account for every unit including overflow',()=>{
 const eco=new CoastalEcologySim();
 eco.guilds.baitfish=.02;
 assert.equal(eco.recordPredation('seabirds','baitfish',1),0);
 assert.equal(eco.guilds.baitfish,.02);
 eco.guilds.baitfish=.023;
 eco.cycles.detritusPool=3.199;
 eco.guilds.seabirds=5;
 eco.recordPredation('seabirds','baitfish',1);
 eco.recordDeath('ghostCrabs','senescence',true);
 eco.recordCarcassScavenge(.3,'ghostCrabs');
 assert.equal(eco.resources.wrack,1);
 assert.equal(eco.guilds.seabirds,5);
 const f=eco.energyFlow;
 assert.ok(f.exported>0 && f.assimilated>0);
 assert.ok(Math.abs(f.withdrawn-f.assimilated-f.recycled-f.exported)<1e-12);
});

for(const [seed,band] of [[2187,'gulf'],[723,'bay']]){
 test(band+' vacancies survive eviction and food shortage, then allow recolonization',()=>{
  const land=new Wetland(seed),sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim();
  const key=band+':0';
  sim.spawnSector(0,land,band);
  sim.ecology=eco;
  const target=sim.agents.find(a=>a.guild==='baitfish'||a.guild==='bayScallops');
  assert.ok(target);
  const here=a=>a.sectorKey===key && a.speciesId===target.speciesId;
  sim.agents=sim.agents.filter(a=>!here(a));
  const d=band==='bay'?235:4;
  sim.ensureSectorsAround(...worldAtShore(land,d,12.4*FAUNA_SECTOR_M),land);
  assert.ok(sim.archive.has(key));
  sim.spawnSector(0,land,band);
  assert.ok(!sim.agents.some(here));
  const rec=sim.sectorRecords.get(key);
  eco.resources.plankton=.02;
  exchange(sim,key,rec,240);
  assert.ok(!sim.agents.some(here));
  eco.resources.plankton=1;
  for(let i=0;i<30&&!sim.agents.some(here);i++)exchange(sim,key,rec,24);
  assert.ok(sim.agents.some(here) && eco.energyFlow.immigrants>0);
 });
}

test('checkpoint restores the calendar, stocked food web, age classes and live nursery once',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(),eco=new CoastalEcologySim();
 sim.spawnSector(0,land);
 eco.step(5,land.climate);
 sim.step(.05,land,null,null,eco);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const next=new CoastalFaunaSim(),web=new CoastalEcologySim();
 next.restorePopulation(saved,land,web);
 const census=s=>s.agents.map(a=>[a.speciesId,a.lifeStage,a.age,a.energy,a.natalSite?.cycle]);
 assert.deepEqual(census(next),census(sim));
 assert.deepEqual(web.snapshot(),eco.snapshot());
 assert.equal(next.bioHours,5);
 next.step(.01,land,null,null,web);
 assert.equal(web.energyFlow.births,eco.energyFlow.births);
});

test('reduced predation releases crabs and storm overwash exports litter before recovery',()=>{
 const control=new CoastalEcologySim(), depleted=new CoastalEcologySim(), storm=new CoastalEcologySim();
 for(let hour=0;hour<24;hour++){
  control.step(1,climate);
  depleted.guilds.coastalSharks=.02;
  depleted.step(1,climate);
  storm.step(1,{...climate,seaLevelOffset:1.2},{speed:32,heading:65},{rainRateMmHr:45,pressureHpa:970});
 }
 assert.ok(depleted.guilds.swimmingCrabs>control.guilds.swimmingCrabs);
 assert.ok(storm.energyFlow.washedOut>control.energyFlow.washedOut);
 const {duneStability,soilSalinity}=storm.cycles;
 assert.ok(duneStability<control.cycles.duneStability && soilSalinity>control.cycles.soilSalinity);
 for(let hour=0;hour<168;hour++)storm.step(1,climate);
 assert.ok(storm.cycles.duneStability>duneStability && storm.cycles.soilSalinity<soilSalinity);
});

const colony='gulf:0',neighbor='gulf:1',guild='beachHoppers';
function extinction(count){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey===neighbor).slice(0,count);
 eco.transfer(guild,null,5,0,undefined,colony);
 assert.equal(eco.foodAt(guild,colony),.02);
 eco.depositFood('wrack',colony,.05);
 for(const rec of sim.sectorRecords.values()){
  rec.habitat=new Map([...rec.habitat].filter(([,sites])=>sites[0].guild===guild));
 }
 return {sim,eco,rec:sim.sectorRecords.get(colony)};
}

test('a local extinction with identical wrack recovers only from finite adjacent survivors',t=>{
 for(const hours of [.5,1])for(const count of [0,4]){
  const {sim,eco,rec}=extinction(count);
  const donors=new Set(sim.agents);
  let first=null;
  for(let tick=1;tick<=24/hours;tick++){
   sim.bioHours+=hours;
   eco.step(hours);
   const stock=key=>eco.foodAt(guild,key);
   const here=stock(colony),there=stock(neighbor),total=eco.guilds[guild];
   if(first===null)assert.equal(here,.02);
   const before=sim.agents.filter(a=>a.sectorKey===neighbor);
   exchange(sim,colony,rec,hours);
   const moved=before.filter(a=>a.sectorKey===colony);
   if(moved.length){
    first??=sim.bioHours;
    assert.ok(stock(colony)>here && stock(neighbor)<there);
    for(const a of moved){
     assert.ok(donors.has(a));
     assert.equal(a.foodSector,colony);
     assert.equal(a.sectorIdx,0);
    }
   }
   assert.equal(eco.guilds[guild],total);
   assert.ok(Math.abs(stock(colony)+stock(neighbor)-here-there)<1e-10);
   assert.ok(Math.abs(eco.hopperBalance())<1e-9);
  }
  const arrivals=eco.energyFlow.immigrants;
  t.diagnostic(JSON.stringify({hours,count,first,arrivals,remaining:sim.agents.filter(a=>a.sectorKey===neighbor).length}));
  assert.equal(arrivals,eco.energyFlow.emigrants);
  if(count)assert.ok(first && arrivals>0 && arrivals<=count);
  else{
   assert.equal(arrivals,0);
   assert.equal(sim.agents.length,0);
   assert.equal(eco.transfer('wrack',guild,.0001,.55,undefined,colony),0);
   const restored=new CoastalFaunaSim(2187);
   restored.restorePopulation(sim.populationSnapshot(),new Wetland(2187),new CoastalEcologySim());
   assert.equal(restored.ecology.foodAt(guild,colony),.02);
   assert.ok(!restored.agents.some(a=>a.guild===guild && a.sectorKey===colony));
  }
 }
});

test('last hopper carries its entire local share and cannot be counted twice',()=>{
 const {sim,eco,rec}=extinction(1),a=sim.agents[0];
 const original=[a.id,a.age,a.energy,a.sex,a.len],mass=eco.foodAt(guild,neighbor);
 rec.random=()=>0;
 a.carried=true;
 exchange(sim,colony,rec,24);
 assert.equal(a.sectorKey,neighbor);
 a.carried=false;
 exchange(sim,colony,rec,24);
 assert.equal(a.sectorKey,colony);
 assert.deepEqual([a.id,a.age,a.energy,a.sex,a.len],original);
 assert.equal(eco.foodAt(guild,neighbor),.02);
 assert.equal(eco.foodAt(guild,colony),mass);
 const other=sim.sectorRecords.get(neighbor);
 other.random=()=>0;
 exchange(sim,neighbor,other,24);
 assert.equal(a.sectorKey,colony);
 assert.equal(eco.energyFlow.immigrants,1);
 assert.equal(sim.agents.length,1);
});

test('local tissue loss retires stale residents even with food and surviving remote colonies',()=>{
 const {sim,eco}=extinction(3);
 const rec=sim.sectorRecords.get(neighbor);
 eco.transfer(guild,'ghostCrabs',5,.28,undefined,neighbor);
 assert.equal(eco.foodAt(guild,neighbor),.02);
 assert.ok(eco.guilds[guild]>.02);
 exchange(sim,neighbor,rec,1);
 assert.equal(sim.agents.length,0);
 assert.equal(eco.energyFlow.emigrants,0);
 assert.ok(Math.abs(eco.hopperBalance())<1e-9);
});

function leave(sim,key){
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);
 sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
}

test('migration follows the same half-hour history with either or both stretches unloaded',t=>{
 for(const count of [0,4]){
  let reference;
  for(const away of [[],[neighbor],[colony],[colony,neighbor]]){
   let {sim,eco}=extinction(count);
   const land=sim.land,history=[];
   for(const key of away)leave(sim,key);
   if(away.length===2){
    for(let i=10;i<76;i++){
     sim.spawnSector(i,land);
     leave(sim,'gulf:'+i);
    }
    assert.equal(sim.archive.size,64);
    assert.ok(!sim.archive.has(colony) && !sim.archive.has(neighbor));
   }
   for(let tick=1;tick<=48;tick++){
    eco.step(.5);
    sim.bioHours+=.5;
    for(const a of sim.agents)a.age+=.5;
    sim.exchangeBeachHoppers(.5);
    const census=key=>(sim.hopperColonies.get(key)?.residents??sim.agents.filter(a=>a.sectorKey===key))
     .map(a=>[a.slot,a.age,a.energy,a.sex]).sort((a,b)=>a[0]-b[0]);
    history.push([census(colony),census(neighbor),eco.foodAt(guild,colony),eco.foodAt(guild,neighbor)]);
    assert.ok(Math.abs(eco.hopperBalance())<1e-9);
    if(tick===24 && away.length===2){
     const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
     sim=new CoastalFaunaSim(2187);
     sim.restorePopulation(saved,land,eco=new CoastalEcologySim());
    }
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),land);
   const restored=sim.agents.filter(a=>a.guild===guild);
   assert.equal(restored.length,count);
   assert.equal(restored.filter(a=>a.sectorKey===colony).length,history.at(-1)[0].length);
   assert.ok(restored.every(a=>Number.isFinite(a.y) && a.age>=24));
  }
  const first=reference.findIndex(row=>row[0].length);
  t.diagnostic(JSON.stringify({count,firstHour:first<0?null:(first+1)/2,final:reference.at(-1).slice(0,2).map(x=>x.length)}));
  assert.equal(first>=0,count>0);
 }
});

test('unloaded pouch young stay with their parent and do not hatch twice on return',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 const pouch=()=>sim.sectorRecords.get(colony).nurseries.find(s=>s.parent.guild===guild);
 const site=pouch();
 site.parent.energy=.9;
 land.setClimate({...land.climate,dayOfYear:site.start+site.plan.eggs+1});
 sim.syncCalendar();
 const count=site.children.length;
 assert.ok(count>0);
 leave(sim,colony);
 sim.bioHours+=.5;
 sim.exchangeBeachHoppers(.5);
 sim.spawnSector(0,land);
 sim.syncCalendar();
 assert.equal(pouch().children.length,count);
 assert.equal(sim.agents.filter(a=>a.guild===guild && a.natalSite).length,count);
 assert.ok(pouch().children.every(a=>a.natalSite===pouch() && sim.agents.includes(a)));
});
