import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore,FAUNA_SECTOR_M} from '../src/asset-studio/coastal-fauna.js';
import {exchange} from '../src/asset-studio/coastal-population.js';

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
  const target=sim.agents.find(a=>a.guild==='baitfish'||a.guild==='benthicMollusks');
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
