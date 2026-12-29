import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,duneMeal,linkDuneFamilies,seedCacheErrors} from '../src/asset-studio/coastal-dunes.js';
import {changeFood,localStock,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';

const live=()=>new CoastalEcologySim({naturalOrigins:true});
const mild={season:{day:10},airTemperature:26,windSpeed:3,solarHour:12,marineLight:.75,
 rainRecharge:1,evapDemand:1,overwashFlux:0,sandPotential:0};
const winter={...mild,airTemperature:5};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const site='gulf:0';
function plot(grain={}){
 const e=live();
 e.dunes.seeds=e.dunes.fruit=e.dunes.mice=e.dunes.bees=0;
 e.cycles.soilSalinity=.05;
 Object.assign(e.seedLots,grain);
 Object.assign(e.succession.background,{pioneer:0,foredune:0,scrub:0});
 e.startShoreBudget();
 return e;
}
function step(e,f,days=1){
 for(let i=0;i<4*days;i++)advanceDunes(e,6,f);
 for(const k of ['fruit','seeds','mice'])close(e.duneBalance(k));
 for(const x of seedCacheErrors(e))close(x);
 close(e.shoreBalance().litterError);
 for(const v of Object.values(e.seedLots))assert.ok(v>=0);
 return e.seedLots;
}

test('cool moist sand releases sea oats and moving sand wears hard coats, with distinct seedlings',t=>{
 const chilled=plot({seedsCold:1}),warm=plot({seedsCold:1}),dry=plot({seedsCold:1});
 const l=step(chilled,winter,30);
 const survival=chilled.dunes.seeds;
 const fraction=l.seedsOats/chilled.dunes.seeds;
 assert.ok(fraction>.85&&fraction<.92);
 close(chilled.duneBudgets.seeds.germinated);
 close(step(warm,mild,30).seedsOats);
 close(step(dry,{...winter,rainRecharge:0},30).seedsOats);
 close(warm.duneBudgets.seeds.germinated);
 assert.ok(dry.dunes.seeds>chilled.dunes.seeds);
 step(chilled,mild,7);
 assert.ok(chilled.duneBudgets.seeds.germinated>0&&chilled.succession.cover.foredune>0);
 close(chilled.succession.cover.pioneer);close(chilled.succession.cover.scrub);
 const vine=plot({seedsHard:1}),intact=plot({seedsHard:1});
 step(intact,winter,30);step(intact,mild,7);
 close(intact.duneBudgets.seeds.germinated);close(intact.seedLots.seedsVine);
 assert.ok(intact.dunes.seeds>chilled.dunes.seeds);
 step(vine,{...mild,sandPotential:1.45},30);
 assert.ok(vine.seedLots.seedsVine>0&&vine.succession.cover.pioneer>0);
 close(vine.succession.cover.foredune);close(vine.succession.cover.scrub);
 t.diagnostic(JSON.stringify({fraction,coldSurvival:survival,
  drySurvival:dry.dunes.seeds,grassSprouts:chilled.duneBudgets.seeds.germinated/.03,
  vineSprouts:vine.duneBudgets.seeds.germinated/.03}));
});

test('local wind, caches and a real mouse meal conserve each dormant lot through restore',()=>{
 const e=plot();
 e.dunes.mice=.5;
 for(const [name,amount] of [['seedsCold',.004],['seedsHard',.002]])
  changeFood(e,'seedLots.'+name,site,amount);
 e.startShoreBudget();
 close(localStock(e,'dune.seeds',site),.006*PATCH_COUNT);
 const eaten=duneMeal(e,site,'mice',10);
 assert.ok(eaten>0&&e.seedLots.carriedCold>0);
 close(e.dunes.seeds+eaten/.03,.006);
 close(e.seedLots.carriedCold,2*e.seedLots.carriedHard);
 close(duneMeal(e,site,'mice',10));
 const copy=live();copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const sim of [e,copy]){
  // After this first step, drift past the neighbours enters the
  // unresolved coast and is no longer confined to these three cells.
  step(sim,{...mild,alongWind:6},.25);
  for(const k of ['seedsCold','seedsHard']){
   const source='seedLots.'+k;
   assert.ok(sim.foodAt(source,'gulf:1')>sim.foodAt(source,'gulf:-1'));
   close(sim.foodAt(source,'bay:0'));
  }
  assert.ok(sim.seedLots.buriedCold>0&&sim.seedLots.buriedHard>0);
  step(sim,{...mild,alongWind:6},1);
  close(sim.duneBudgets.seeds.germinated);
 }
 assert.deepEqual(copy.seedLots,e.seedLots);
 assert.deepEqual(copy.duneBudgets.seeds,e.duneBudgets.seeds);
});

test('local crops pay for distinct lots, with no seed or spontaneous spread in barren sand',()=>{
 const e=plot();
 step(e,mild,20);
 close(e.dunes.seeds);
 for(const v of Object.values(e.succession.cover))close(v);
 e.succession.background.pioneer=.18;
 step(e,mild,10);
 assert.ok(e.succession.cover.pioneer>.18);
 close(e.dunes.seeds);
 e.succession.background.foredune=.28;
 e.dunes.bees=.5;e.dunes.nectar=.55;
 e.startShoreBudget();
 const summer={...mild,season:{day:170}};
 const lots=step(e,summer,5);
 assert.ok(lots.fruitOats>0&&lots.fruitVine>0&&lots.seedsHard>0&&lots.seedsCold>0);
 close(lots.seedsOats);close(lots.seedsVine);
 const old=e.snapshot();
 delete old.seedLots;
 const restored=live();restored.restore(old);
 close(restored.dunes.seeds,e.dunes.seeds);close(restored.dunes.fruit,e.dunes.fruit);
 close(restored.seedLots.seedsCold);close(restored.seedLots.seedsHard);
 step(restored,summer);
});

test('a rooted ridge reduces partial overwash inland, with no protection from complete inundation',()=>{
 // Same occupied area, same scrub, no warm growth during the pulse.
 function surviving(foredune,overwashFlux){
  const e=plot();
  Object.assign(e.succession.background,{pioneer:.45-foredune,foredune,scrub:.21});
  step(e,{...winter,overwashFlux},.25);
  return e.succession.cover.scrub;
 }
 close(surviving(0,0),surviving(.45,0));
 close(surviving(0,1.5),surviving(.45,1.5));
 assert.ok(surviving(.45,.6)>surviving(.2,.6));
 assert.ok(surviving(.2,.6)>surviving(0,.6));
 assert.ok(surviving(.45,.6)<surviving(.45,0));
});

test('a cache shelters a hard coat from moving sand, then both stores can establish',()=>{
 const e=plot({seedsHard:.5,buriedHard:.5});
 const grain=step(e,{...mild,sandPotential:1.45},.25);
 assert.ok(grain.seedsVine/grain.seedsHard>grain.buriedVine/grain.buriedHard);
 assert.ok(grain.buriedVine>0);
 close(e.duneBudgets.seeds.germinated);
 step(e,mild,4);
 assert.ok(e.duneBudgets.seeds.cache.sprouted>0);
 assert.ok(e.duneBudgets.seeds.germinated>e.duneBudgets.seeds.cache.sprouted);
});

test('the worker receives the same grain after ripening and a new coast already carries both histories',()=>{
 const e=live();
 e.restore(regionalSample(2187,151).state);
 assert.ok(e.seedLots.seedsOats>0&&e.seedLots.seedsHard>0);
 const graph=new WildlifeState(),other=new WildlifeState();
 const worker=other.apply(structuredClone(graph.encode(e)));
 linkDuneFamilies(worker,worker);
 close(worker.dunes.seeds,e.dunes.seeds);close(worker.dunes.fruit,e.dunes.fruit);
 close(worker.seedBank.buried,e.seedBank.buried);
 assert.deepEqual(worker.seedLots,e.seedLots);
});

test('the four regional trajectories retain a seasonal seed mixture through all 100 checkpoints',t=>{
 const seasons=[];
 for(const seed of [2187,9031,1,6]){
  const series=[];
  for(let date=1;date<=361;date+=15){
   const {state}=regionalSample(seed,date);
   const l=state.seedLots;
   const total=k=>l['seeds'+k]+l['buried'+k]+l['carried'+k];
   close(l.fruit+l.fruitOats+l.fruitVine,state.dunes.fruit);
   close(total('')+total('Oats')+total('Cold')+total('Vine')+total('Hard'),state.dunes.seeds);
   for(const v of Object.values(l))assert.ok(v>=0);
   // Checkpoints are 30 days earlier than these arrival dates.
   if(date===151||date===331){
    const oats=total('Oats')/(total('Oats')+total('Cold'));
    const vine=total('Vine')/(total('Vine')+total('Hard'));
    assert.ok(oats>0&&oats<1&&vine>0&&vine<1);
    series.push({seed:state.seed,day:date-30,oats,vine,seeds:state.dunes.seeds,mice:state.dunes.mice});
   }
  }
  const [spring,autumn]=series;
  assert.ok(spring.oats>autumn.oats&&spring.seeds<autumn.seeds);
  seasons.push(...series);
 }
 assert.equal(new Set(seasons.map(s=>s.seed)).size,4);
 t.diagnostic(JSON.stringify(seasons));
});
