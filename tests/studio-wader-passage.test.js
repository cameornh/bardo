import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as base} from '../src/asset-studio/coastal-climate.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchange} from '../src/asset-studio/coastal-population.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {feedWaders,waderRation,waderGuilds} from '../src/asset-studio/coastal-waders.js';
import {birdYield,guanoShare} from '../src/asset-studio/coastal-seabirds.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
const plover='wilsonsPlovers',oyster='oystercatchers',here='gulf:0';
const noon=dayOfYear=>({...base,dayOfYear,solarHour:12});
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function beach(day){
 const e=new CoastalEcologySim(live);
 e.reset(2187,noon(day));
 return e;
}
function check(e){
 for(const [k,r] of Object.entries(residuals(e)))assert.ok(r<1e-8,k+' '+r);
 for(const k of waderGuilds)for(const r of Object.values(e.seabirdBalance(k)))close(r);
}

test('opposite passages transfer surviving birds and respect an empty flyway',()=>{
 const e=beach(12),b=e.seabirdBudgets;
 close(e.guilds[plover],.02);
 assert.ok(b[plover].away>0&&e.guilds[oyster]>.02);
 e.step(24,noon(135));
 assert.ok(b[plover].arrivals>0&&b[oyster].departures>0&&e.guilds[oyster]>.02);
 e.step(24,noon(340));
 assert.ok(b[plover].departures>0&&b[oyster].arrivals>0);
 check(e);
 const empty=beach(12);
 for(const k of waderGuilds){
  empty.guilds[k]=.02;empty.seabirdBudgets[k].away=0;
 }
 empty.rebaseAfterHistory();
 for(const day of [133,320])empty.step(24,noon(day));
 for(const k of waderGuilds){
  close(empty.guilds[k],.02);
  assert.equal(empty.targetCount(k,100),0);
  assert.equal(empty.seabirdBudgets[k].arrivals,0);
 }
 check(empty);
});

test('generated coasts inherit the season and continue the same migration after restoration',()=>{
 for(const day of [1,105,228,310]){
  const e=new CoastalEcologySim(live),c=noon(day),sky=new CoastalWeatherSim(2187);
  sky.reset(2187,'steady',c);
  establishEcology(e,2187,c,null,sky);
  const b=e.seabirdBudgets,summer=day===105||day===228;
  assert.ok(summer?e.guilds[plover]>.1&&b[plover].away<.03:e.guilds[plover]===.02&&b[plover].away>.08);
  assert.ok(e.guilds[oyster]>.08);
  assert.ok(summer?b[oyster].away>.05:b[oyster].away<.02);
  const copy=new CoastalEcologySim(live);
  copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
  for(const sim of [e,copy]){
   sim.step(2,c,null,sky,{dated:true});
   check(sim);
  }
  for(const k of waderGuilds){
   close(e.guilds[k],copy.guilds[k]);
   close(e.seabirdBudgets[k].away,copy.seabirdBudgets[k].away);
  }
 }
});

for(const [k,prey,key] of [[plover,'fiddlerCrabs','bay:0'],[oyster,'bayScallops','bay:0'],
 [plover,'beachHoppers',here],['snowyPlovers','beachHoppers',here],[oyster,'coquinaClams',here]]){
 test(k+' pay for '+prey+' across a save and account for a lost bird',()=>{
  const e=beach(154);
  e.tide.effectiveDatumM=.45;
  assert.equal(e.feedLocal(k,prey,key,.01),0);
  e.tide.effectiveDatumM=-.23;
  if(key!==here)assert.equal(e.feedLocal(k,prey,here,.01),0);
  const budget=e.seabirdBudgets[k],before=budget.observed[prey]??0;
  const hourly=waderRation(e,k,prey,key),opening=e.guilds[prey];
  assert.ok(hourly>0);
  for(let i=0;i<8;i++)assert.ok(e.feedLocal(k,prey,key,.01,.125)>0);
  // A thinning prey patch can reduce later strikes within this hour.
  const taken=budget.observed[prey]-before;
  assert.ok(taken>0&&taken<=hourly+1e-12);
  close(opening-e.guilds[prey],taken);
  const loaded=new CoastalEcologySim(live);
  loaded.restore(JSON.parse(JSON.stringify(e.snapshot())));
  loaded.tide.effectiveDatumM=-.23;
  close(loaded.feedLocal(k,prey,key,.01),0);
  const local=loaded.foodAt(prey,key);
  feedWaders(loaded,k,.5,{tide:loaded.tide,daylight:1},birdYield,guanoShare(1));
  close(loaded.foodAt(prey,key),local);
  assert.ok(loaded.guilds[prey]<e.guilds[prey]);
  const count=loaded.guilds[k];
  loaded.recordDeath(k,'starvation',true,key,.2);
  assert.ok(loaded.guilds[k]<count);
  loaded.step(1,noon(154));
  check(loaded);
 });
}

test('a winter survey, revisit and restore leave absent plovers away, with no extra birds or meals',()=>{
 const e=beach(15),land=new Wetland(2187,noon(15),null,1,initialRunup);
 function survey(){
  const s=new CoastalFaunaSim(2187);
  s.habitatTravel=s.nestCare=s.speciesCare=true;s.ecology=e;
  return s;
 }
 const s=survey(),before=structuredClone(e.seabirdBudgets);
 function inspect(sim){
  const birds=sim.agents.filter(a=>a.guild===plover);
  assert.ok(birds.length&&birds.every(a=>!a.emerged&&!a.visibility));
  assert.ok(sim.agents.some(a=>a.guild===oyster&&a.emerged));
  assert.deepEqual(e.seabirdBudgets,before);
  // Resident identity in a saved sector is species + slot. The local
  // renderer assigns new numeric handles when rebuilding the scene.
  return birds.map(a=>[a.slot,a.sex,a.rank,a.age,a.energy,a.satiation]);
 }
 s.spawnSector(0,land);s.syncCalendar(land);
 const roster=inspect(s);
 const rec=s.sectorRecords.get(here);
 // Even with maximum settlement pressure the winter absence should
 // not remove both representatives or refill their places with new birds.
 exchange(s,here,{...rec,habitat:new Map([['wilsons-plover',rec.habitat.get('wilsons-plover')]]),random:()=>0},120);
 assert.deepEqual(inspect(s),roster);
 archiveSector(s,here);
 s.sectorRecords.delete(here);s.loadedSectors.delete(here);
 s.agents=s.agents.filter(a=>a.sectorKey!==here);
 s.spawnSector(0,land);
 assert.deepEqual(inspect(s),roster);
 const copy=survey();
 copy.restorePopulation(JSON.parse(JSON.stringify(s.populationSnapshot())),land,e);
 assert.deepEqual(inspect(copy),roster);
 land.climate.dayOfYear=135;
 copy.syncCalendar(land);
 const nest=copy.sectorRecords.get(here).nurseries.find(n=>n.parent.guild===plover);
 assert.equal(nest.remaining,0);
});
