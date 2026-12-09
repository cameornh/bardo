import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {FAUNA_SPECIES} from '../src/asset-studio/coastal-fauna.js';
import {advance,world} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const k of Object.keys(e.seabirdBudgets))
  for(const v of Object.values(e.seabirdBalance(k)))close(v);
 for(const v of Object.values(e.shoreBalance()))close(v);
}

test('visible birds, meals and losses belong to independent populations',()=>{
 const e=new CoastalEcologySim();
 for(const [id,k] of [['laughing-gull','laughingGulls'],['royal-tern','royalTerns']])
  assert.equal(FAUNA_SPECIES.find(a=>a.id===id).guild,k);
 const {laughingGulls:g,royalTerns:t}=e.guilds;
 e.recordPredation('royalTerns','surfFish',.03,undefined,'gulf:1');
 close(e.guilds.laughingGulls,g);
 assert.ok(e.guilds.royalTerns>t);
 close(e.foodAt('royalTerns','bay:1'),t);
 const after=e.guilds.royalTerns;
 e.recordDeath('laughingGulls','senescence',true,'gulf:0',.2);
 assert.ok(e.guilds.laughingGulls<g);
 close(e.guilds.royalTerns,after);
 check(e);
 e.guilds.royalTerns=.02;
 e.step(24,{dayOfYear:140});
 close(e.guilds.royalTerns,.02);
 assert.equal(e.targetCount('royalTerns',100),0);
 assert.equal(e.recordPredation('royalTerns','baitfish',.1),0);
 assert.ok(e.targetCount('laughingGulls',100)>0);
});

test('visible and background tern catches reconcile with both prey ledgers',()=>{
 const e=new CoastalEcologySim();
 for(const k of ['surfFish','baitfish'])e.recordPredation('royalTerns',k,.001);
 const t=e.seabirdBudgets.royalTerns;
 const unpaid=feedingRates(e.resources,e.guilds,e,.25);
 const full=feedingRates(e.resources,e.guilds,undefined,.25,false,e.cycles.seagrassHealth,e.cycles.waterTurbidity);
 for(const k of ['surfFish','baitfish']){
  close((full.birdMeals.royalTerns[k]-unpaid.birdMeals.royalTerns[k])*.25,t.observed[k]);
  assert.ok(t.observed[k]>0);
 }
 e.step(24);
 const surf=e.hunterBudgets.surfFish;
 close(t.observed.surfFish,surf.predators.royalTerns);
 close(t.background.surfFish,surf.catches.royalTerns);
 close(surf.predation,t.observed.surfFish+t.background.surfFish+
  e.hunterBudgets.spottedSeatrout.background.surfFish+e.hunterBudgets.southernFlounder.background.surfFish);
 close(t.observed.baitfish,e.baitfishBudget.visibleMeals);
 close(t.background.baitfish+(e.seabirdBudgets.laughingGulls.background.baitfish??0)+Object.values(e.hunterBudgets).reduce((s,b)=>s+b.background.baitfish,0),e.baitfishBudget.residentMeals);
 check(e);
});

test('nest season, food shortage and raids affect only the corresponding cohort',()=>{
 const e=new CoastalEcologySim();
 e.step(24,{dayOfYear:125});
 const {laughingGulls:g,royalTerns:t}=e.seabirdBudgets;
 assert.ok(g.laid>0 && g.eggs>0 && g.chicks>0);
 close(t.laid);
 const stock=e.guilds.laughingGulls;
 for(const egg of [true,false]){
  const key=egg?'eggs':'chicks',before=g[key];
  close(e.recordNestRaid('ghostCrabs','laughingGulls',egg,.0001,'gulf:2'),1);
  assert.ok(g[key]<before);
 }
 close(e.guilds.laughingGulls,stock);
 check(e);
 for(const k of ['baitfish','surfFish','reefSwaleFish','seagrassShrimp'])e.guilds[k]=.02;
 e.step(.25,{dayOfYear:140});
 close(t.laid);
 assert.ok(g.background.wrack>0);
});

test('save and reload preserve cohorts, local shares and prepaid meals including legacy snapshots',()=>{
 const e=world(2187,145),copy=new CoastalEcologySim();
 e.recordPredation('royalTerns','baitfish',.01,undefined,'gulf:1');
 const snapshot=e.snapshot();
 copy.restore(snapshot);
 for(const sim of [copy,e])sim.step(6,{dayOfYear:146});
 assert.deepEqual(copy.seabirdBudgets,e.seabirdBudgets);
 check(copy);
 delete snapshot.seabirdBudgets;
 delete snapshot.guilds.laughingGulls;
 delete snapshot.guilds.royalTerns;
 snapshot.guilds.seabirds=.88;
 for(const pool of [snapshot.foodPatches,snapshot.mealCredits]){
  pool.seabirds=pool.royalTerns;delete pool.royalTerns;
 }
 copy.restore(snapshot);
 close(copy.guilds.seabirds,.88);
 close(copy.guilds.royalTerns,.45);
 assert.ok(copy.foodAt('royalTerns','gulf:1')>.45);
 assert.ok(copy.mealCredits.royalTerns.baitfish.amount>0);
 copy.step(1);
 check(copy);
});

test('annual seabird balances close through breeding, food competition and storms',t=>{
 const e=world();
 let max=0,maxHopper=0,maxCrab=0,maxMole=0;
 for(let day=1;day<=365;day++){
  for(const hour of [0,12])advance(e,day,hour,12,day===145);
  maxMole=Math.max(maxMole,Math.abs(e.moleCrabBalance()));
  assert.ok(e.guilds.moleCrabs>.02 && e.guilds.moleCrabs<5);
  maxCrab=Math.max(maxCrab,Math.abs(e.ghostCrabBalance()));
  assert.ok(e.guilds.ghostCrabs>.02 && e.guilds.ghostCrabs<5);
  maxHopper=Math.max(maxHopper,Math.abs(e.hopperBalance()));
  for(const k in e.seabirdBudgets){
   assert.ok((k==='shorebirds'?e.guilds[k]>=.02:e.guilds[k]>.02) && e.guilds[k]<5);
   for(const v of Object.values(e.seabirdBalance(k)))max=Math.max(max,Math.abs(v));
  }
 }
 t.diagnostic('Maximum daily residual '+max+', hoppers '+maxHopper+', ghost crabs '+maxCrab+', mole crabs '+maxMole);
 close(maxHopper);
 close(maxCrab);
 close(maxMole);
 const catches=e.moleCrabBudget.catches;
 for(const k of ['swimmingCrabs','ghostCrabs','shorebirds','laughingGulls','surfFish','redDrum'])assert.ok(catches[k]>0,k);
 close(catches.ghostCrabs,e.ghostCrabBudget.background.moleCrabs);
 for(const k of ['surfFish','redDrum'])close(catches[k],e.hunterBudgets[k].background.moleCrabs);
 for(const k of ['shorebirds','laughingGulls'])close(catches[k],e.seabirdBudgets[k].background.moleCrabs);
 close(e.ghostCrabBudget.background.beachHoppers,e.hopperBudget.background.ghostCrabs);
 close(e.ghostCrabBudget.gullCatches,e.seabirdBudgets.laughingGulls.background.ghostCrabs);
 assert.ok(e.ghostCrabBudget.gullCatches>0);
 for(const k of ['ghostCrabs','racerunners','tigerBeetles','shorebirds','laughingGulls']){
  const eaten=e.hopperBudget.background[k];
  assert.ok(eaten>0,k);
  if(e.seabirdBudgets[k])close(eaten,e.seabirdBudgets[k].background.beachHoppers);
 }
 close(max);
 const {shorebirds,...breeders}=e.seabirdBudgets;
 assert.ok(shorebirds.departures>0 && shorebirds.arrivals>0 && shorebirds.awayLoss>0);
 close(shorebirds.laid);
 close(shorebirds.guano+shorebirds.litter+shorebirds.overflow+shorebirds.carcasses+shorebirds.sediment,shorebirds.waste+shorebirds.mortality);
 for(const b of Object.values(breeders)){
  for(const k of ['laid','hatched','fledged','respiration','mortality','guano','litter'])assert.ok(b[k]>0,k);
  close(b.guano+b.litter+b.overflow+b.carcasses+b.sediment,b.waste+b.mortality+b.eggLoss+b.chickLoss);
 }
 check(e);
});
