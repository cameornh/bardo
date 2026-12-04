import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {settleSeabirds} from '../src/asset-studio/coastal-seabirds.js';
import {world} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function balanced(e){
 for(const error of Object.values(e.seabirdBalance('shorebirds')))close(error);
 for(const error of Object.values(e.shoreBalance()))close(error);
 close(e.marineBalance());
}

test('sanderlings leave the swash, survive offsite and return from the same saved reserve',()=>{
 const e=world(2187,60),land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 // Seasonal return is regional. A single 48 m territory can remain vacant.
 for(let i=-2;i<=2;i++)sim.spawnSector(i,land,'gulf');
 const visible=day=>{
  land.setClimate({...land.climate,dayOfYear:day,solarHour:12});
  sim.step(0,land,null,null,e);
  return sim.agents.filter(a=>a.speciesId==='sanderling' && a.emerged).length;
 };
 assert.ok(visible(60)>0);
 e.step(180,{dayOfYear:175});
 const b=e.seabirdBudgets.shorebirds;
 assert.ok(b.departures>0 && b.away>0);
 assert.equal(visible(175),0);
 const copy=new CoastalEcologySim(),snapshot=e.snapshot();
 copy.restore(snapshot);
 for(const x of [copy,e])x.step(120,{dayOfYear:280});
 assert.deepEqual(b,copy.seabirdBudgets.shorebirds);
 assert.ok(b.arrivals>0 && b.arrivals<=b.departures);
 assert.ok(visible(280)>0);
 balanced(e);
 delete snapshot.seabirdBudgets.shorebirds;
 copy.restore(snapshot);
 close(copy.guilds.shorebirds,snapshot.guilds.shorebirds);
 close(copy.seabirdBudgets.shorebirds.away);
 balanced(copy);
});

test('an empty flyway cannot repopulate or feed from seasonal forcing alone',()=>{
 const e=world(2187,60);
 e.transfer('shorebirds',null,5,0);
 for(const dayOfYear of [150,200,240,300,1]){
  e.step(48,{dayOfYear});
  close(e.guilds.shorebirds,.02);
  close(e.targetCount('shorebirds',100));
  close(e.recordPredation('shorebirds','moleCrabs'));
 }
 const b=e.seabirdBudgets.shorebirds;
 close(b.guano);close(b.waste);close(b.away);
 balanced(e);
});

test('visible swash meals offset only matching prey and transfer worm waste ashore once',()=>{
 const e=new CoastalEcologySim(),b=e.seabirdBudgets.shorebirds;
 const bird={speciesId:'sanderling',guild:'shorebirds',foodSector:'gulf:1'};
 const prey={guild:'beachHoppers',foodSector:'gulf:1'};
 assert.ok(consumePrey(bird,prey,.01,{ecology:e}));
 assert.equal(prey.alive,false);
 e.transfer('bedWorms','shorebirds',.0001,.28,undefined,'gulf:1');
 const full=feedingRates(e.resources,e.guilds),paid=feedingRates(e.resources,e.guilds,e,.25);
 for(const k of ['bedWorms','beachHoppers','moleCrabs','benthicMollusks']){
  close(.25*(full.removed[k]-paid.removed[k]),b.observed[k]??0);
 }
 assert.ok(b.guano>0 && b.litter>0);
 close(b.guano+b.litter,b.waste);
 const f=e.forcing({dayOfYear:45});
 const flux=N=>e._derivatives(e.resources,N,e.cycles,f,.25).fluxes;
 const withBirds=flux(e.guilds),without=flux({...e.guilds,shorebirds:.02});
 close(withBirds.bedMeals-without.bedMeals,withBirds.birds.shorebirds.meals.bedWorms);
 close(withBirds.biodeposits,without.biodeposits);
 close(withBirds.excretion,without.excretion);
 e.step(1,{dayOfYear:45});
 assert.ok(b.background.bedWorms>0);
 balanced(e);
});

test('no available invertebrates means no sanderling guano even with live birds',()=>{
 const e=new CoastalEcologySim();
 for(const k of ['moleCrabs','beachHoppers','benthicMollusks'])e.guilds[k]=.02;
 e.resources.bedWorms=.02;
 const b=e.seabirdBudgets.shorebirds;
 // Isolate settlement before prey can regrow during the midpoint step.
 const f=e.forcing({dayOfYear:45});
 const {fluxes}=e._derivatives(e.resources,e.guilds,e.cycles,f,.25);
 settleSeabirds(e,.25,f,fluxes);
 assert.ok(e.guilds.shorebirds>.02 && b.respiration>0);
 close(b.guano);
});

test('a surviving sanderling can occupy a vacant swash slot only while the regional flock is present',()=>{
 const e=world(2187,60),land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 land.setClimate({...land.climate,dayOfYear:60,solarHour:12});
 sim.spawnSector(0,land,'gulf');
 const birds=sim.agents.filter(a=>a.speciesId==='sanderling');
 assert.ok(birds.length>=2);
 const survivor=birds.at(-1);
 sim.agents=[survivor];
 sim.step(0,land,null,null,e);
 assert.ok(survivor.rank>sim._guildFraction.get('shorebirds'));
 assert.equal(survivor.emerged,true);
 e.transfer('shorebirds',null,5,0);
 sim.step(0,land,null,null,e);
 assert.equal(survivor.emerged,false);
});
