import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,duneMeal,duneActivity} from '../src/asset-studio/coastal-dunes.js';
import {localStock,changeFood} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const day={season:{day:120},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.8,overwashFlux:0};
const night={...day,marineLight:0};
const patch='gulf:2';
const total=e=>e.cycles.duneFloraVigor+e.cycles.detritusPool+e.energyFlow.stageExported+
 Object.values(e.duneBudgets).reduce((sum,b)=>sum+b.respiration,0)+
 e.insects['sand-field-cricket'].adults*.025+e.dunes.nectar*.004+e.dunes.fruit*.02+
 e.dunes.seeds*.03+e.dunes.bees*.004+e.dunes.mice*.015+e.dunes.spiders*.003+e.dunes.snakes*.005;

test('removal experiments separate pollination, seed predation, grazing insects and hunting',()=>{
 const run=without=>{
  const e=new CoastalEcologySim();
  if(without)e.dunes[without]=0;
  e.startShoreBudget();
  const start=total(e);
  for(let i=0;i<60;i++){
   advanceDunes(e,12,day);advanceDunes(e,12,night);
  }
  assert.ok(Math.abs(total(e)-start)<1e-11);
  checkDunes(e);
  if(without)assert.equal(e.dunes[without],0);
  return e;
 };
 const intact=run(),bare=run('bees'),safe=run('snakes'),noMice=run('mice'),noSpiders=run('spiders');
 assert.ok(intact.dunes.fruit>bare.dunes.fruit);
 assert.ok(intact.dunes.seeds>bare.dunes.seeds);
 assert.ok(intact.energyFlow.germination>bare.energyFlow.germination);
 assert.ok(noMice.dunes.seeds>intact.dunes.seeds);
 assert.ok(safe.dunes.mice>intact.dunes.mice);
 assert.ok(noSpiders.dunes.bees>intact.dunes.bees);
 assert.ok(noSpiders.insects['sand-field-cricket'].adults>intact.insects['sand-field-cricket'].adults);

});

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function checkDunes(e){
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 close(e.shoreBalance().litterError);
 close(e.insectBalance('sand-field-cricket'));
}

test('visible and background meals agree with prey losses across a reload',()=>{
 const e=new CoastalEcologySim();
 e.reset(2187,{dayOfYear:150,airTemperature:26});
 const before=e.cycles.detritusPool;
 for(const kind of ['bees','mice','mouseCricket','spiders','cricket','snakes']){
  assert.ok(duneMeal(e,patch,kind,150)>0);
 }
 const b=e.duneBudgets;
 close(e.cycles.detritusPool-before,Object.values(b).reduce((s,v)=>s+v.waste,0));
 for(const animal of [b.bees,b.mice,b.spiders,b.snakes])assert.ok(animal.respiration>0 && animal.waste>0);
 assert.ok(b.fruit.allocated>0);
 assert.equal(e.sipNectar(patch,1e-8),1);
 checkDunes(e);
 const saved=JSON.parse(JSON.stringify(e.snapshot())),copy=new CoastalEcologySim();
 copy.restore(saved);
 for(const sim of [e,copy]){
  for(const solarHour of [6.5,12,23])sim.step(1,{dayOfYear:150,solarHour,airTemperature:26},{speed:3,heading:65});
  checkDunes(sim);
  const d=sim.duneBudgets;
  assert.ok(d.fruit.ripened>0 && d.seeds.germinated>0);
  close(d.fruit.ripened,d.seeds.ripened);
  close(d.seeds.germinated,sim.energyFlow.germination);
  for(const [income,loss] of [['observed','predators'],['background','catches']]){
   for(const [source,hunter] of [['nectar','bees'],['seeds','mice'],['bees','spiders'],['mice','snakes']]){
    assert.ok(d[source][loss][hunter]>0);
    close(d[source][loss][hunter],d[hunter][income]['dune.'+source]);
   }
   close(d.nectar[loss].sandGnats,sim.flierBudgets.sandGnats[income]['dune.nectar']);
   for(const hunter of ['mice','spiders']){
    const caught=sim.insectBudgets['sand-field-cricket'][income][hunter];
    assert.ok(caught>0);
    close(caught,d[hunter][income]['sand-field-cricket.adults']);
   }
  }
 }
 assert.deepEqual(copy.duneBudgets,e.duneBudgets);
 delete saved.duneBudgets;
 copy.restore(saved);
 assert.deepEqual(copy.dunes,saved.dunes);
 checkDunes(copy);
 advanceDunes(copy,.25,day);
 checkDunes(copy);
});

test('a depleted seed bank and a full litter bed limit local feeding and recycling',()=>{
 const e=new CoastalEcologySim();
 e.cycles.detritusPool=3.2;
 changeFood(e,'dune.seeds',patch,-1);
 e.startShoreBudget();
 assert.equal(duneMeal(e,patch,'mice',120),0);
 assert.ok(duneMeal(e,'gulf:3','mice',120)>0);
 const b=e.duneBudgets.mice;
 close(e.energyFlow.stageExported,b.waste);
 close(e.energyFlow.stageRecycled);
 assert.ok(b.respiration>0 && b.waste>0);
 checkDunes(e);
});

test('wind pollination works without bees and strong wind grounds pollinators',()=>{
 const e=new CoastalEcologySim();
 e.dunes.fruit=0;
 advanceDunes(e,1,{...day,windSpeed:22});
 assert.equal(e.dunes.fruit,0);
 e.dunes.bees=0;
 advanceDunes(e,1,{...day,season:{day:180}});
 assert.ok(e.dunes.fruit>0);
});

test('visible meals conserve stocks, stay local and replace subsequent modeled loss',()=>{
 const e=new CoastalEcologySim(),start=total(e);
 const other=localStock(e,'dune.seeds','gulf:3');
 for(const kind of ['mice','bees','snakes','spiders'])assert.ok(duneMeal(e,patch,kind,120)>0);
 assert.ok(Math.abs(localStock(e,'dune.seeds','gulf:3')-other)<1e-12);
 assert.ok(localStock(e,'dune.seeds',patch)<other);
 assert.ok(Math.abs(total(e)-start)<1e-12);
 advanceDunes(e,.25,day);
 assert.ok(e.energyFlow.replacedFeeding>0);
 assert.ok(Math.abs(total(e)-start)<1e-12);
 assert.ok(Math.abs(e.shoreBalance().litterError)<1e-12);
 changeFood(e,'dune.seeds',patch,-1);
 assert.equal(duneMeal(e,patch,'mice',120),0);
});

test('the live island changes shifts, remembers residents and charges a witnessed capture once',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);sim.step(.04,land,null,null,eco);
 const sites=s=>[...s.sectorRecords.values()].flatMap(r=>r.duneSites);
 const all=sites(sim);
 for(const kind of ['bees','spiders','snakes','mice']){
  const a=all.find(v=>v.kind===kind);
  assert.ok(a);
  const rows=collectFaunaEllipsoids({sectorRecords:new Map([[patch,{duneSites:[{...a,present:true}]}]]),land});
  assert.ok(rows.length>5&&rows.every(r=>r.bedAligned&&Number.isFinite(r.cy)));
 }
 assert.ok(all.some(a=>a.present&&a.kind==='bees'));
 assert.ok(!all.some(a=>a.present&&a.kind==='mice'));
 land.climate={...land.climate,solarHour:23};
 sim.step(.04,land,null,null,eco);
 assert.ok(all.some(a=>a.present&&a.kind==='mice'));
 assert.ok(!all.some(a=>a.present&&a.kind==='bees'));
 const state=sim.populationSnapshot(),copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(state,new Wetland(2187),new CoastalEcologySim());
 assert.deepEqual(sites(copy),all);
 const pair=['mice','snakes'].map(kind=>({...all.find(v=>v.kind===kind),rank:0,rest:0,x:0,z:0,y:1,bed:1}));
 const ctx={ecology:eco,land:{climate:{solarHour:6.5},height:()=>1},seaLevel:0,foodSector:patch,bioHours:1};
 stepDuneSites(pair,.01,ctx);
 assert.equal(pair[0].present,false);
 const paid=eco.energyFlow.snakeMeals;
 assert.ok(paid>0);
 stepDuneSites(pair,.01,ctx);
 assert.equal(eco.energyFlow.snakeMeals,paid);
});

test('seasons, disturbance and recycling remain finite through ten annual cycles',()=>{
 const e=new CoastalEcologySim();
 for(let i=0;i<3650;i++){
  const season={day:1+i%365},airTemperature=21-9*Math.cos(i*2*Math.PI/365);
  for(const f of [day,night])advanceDunes(e,12,{...f,season,airTemperature,overwashFlux:i%365===216?1:0});
  for(const v of Object.values(e.dunes))assert.ok(v>=0&&v<5);
 }
 assert.ok(Math.abs(e.shoreBalance().litterError)<1e-10);
});

test('wolf spider catches debit local adults without replacing unrelated cricket losses',()=>{
 const eco=new CoastalEcologySim();
 const ctx={land:{climate:{solarHour:22},height:()=>1},ecology:eco,seaLevel:0,foodSector:patch,bioHours:1};
 const spider={kind:'spiders',rank:0,x:0,z:0,y:1,bed:1,rest:0,vacantUntil:0,visits:0};
 const cricket={kind:'sand-field-cricket',adult:true,present:true,x:.01,z:0,y:1.01,bed:1};
 const source='sand-field-cricket.adults',before=localStock(eco,source,patch);
 stepDuneSites([spider],.01,ctx,[cricket]);
 assert.equal(cricket.present,false);
 assert.ok(localStock(eco,source,patch)<before);
 assert.equal(eco.foodPatches[source].cells[patch].paid,undefined);
 advanceDunes(eco,.25,night);
 assert.ok(eco.energyFlow.replacedFeeding>0);
});

test('foredune flowers feed bees after pioneer loss, with spider access limited to low blooms',()=>{
 const run=(pioneer,foredune)=>{
  const e=new CoastalEcologySim();
  Object.assign(e.succession.background,{pioneer,foredune});
  e.dunes.nectar=0;
  e.dunes.seeds=0;
  e.startShoreBudget();
  advanceDunes(e,1,{...day,season:{day:150}});
  checkDunes(e);
  return e.duneBudgets;
 };
 const bare=run(0,0),ridge=run(0,.46),vine=run(.22,0),mixed=run(.22,.46);
 assert.equal(bare.nectar.allocated,0);
 assert.ok(ridge.nectar.allocated>0 && vine.nectar.allocated>0);
 assert.ok(mixed.nectar.allocated>ridge.nectar.allocated);
 assert.ok(ridge.bees.background['dune.nectar']>0);
 assert.equal(ridge.bees.catches.spiders??0,0);
 assert.ok(vine.bees.catches.spiders>mixed.bees.catches.spiders);
});

test('a warm night lets mice switch to crickets when the local seed bank runs out',()=>{
 const run=(seeds,adults)=>{
  const e=new CoastalEcologySim();
  e.dunes.seeds=seeds;
  e.dunes.fruit=0;
  e.insects['sand-field-cricket'].adults=adults;
  e.startShoreBudget();
  const start=total(e);
  advanceDunes(e,6,night);
  close(total(e),start);
  checkDunes(e);
  return e;
 };
 const empty=run(0,0),scarce=run(0,.6),rich=run(.6,.6);
 assert.equal(scarce.energyFlow.seedMeals,0);
 assert.ok(scarce.energyFlow.mouseInsects>5*rich.energyFlow.mouseInsects);
 assert.ok(rich.energyFlow.seedMeals>0 && rich.energyFlow.mouseInsects>0);
 assert.ok(scarce.dunes.mice>empty.dunes.mice && rich.dunes.mice>scarce.dunes.mice);
});

test('bee encounters follow flowering height and stop outside the bloom season',()=>{
 const run=seasonDay=>{
  const e=new CoastalEcologySim();
  e.dunes.nectar=.05;
  e.startShoreBudget();
  advanceDunes(e,1,{...day,season:{day:seasonDay}});
  checkDunes(e);
  return {visits:e.energyFlow.pollination,caught:e.duneBudgets.bees.catches.spiders??0};
 };
 assert.deepEqual(run(1),{visits:0,caught:0});
 const early=run(60),summer=run(150);
 assert.ok(early.visits>0 && summer.visits>0);
 assert.equal(early.caught,0);
 assert.ok(summer.caught>0);
});

test('wind shelter and time of day limit gnat competition for the same nectar',()=>{
 const meal=(solarHour,speed)=>{
  const e=new CoastalEcologySim();
  e.reset(2187,{dayOfYear:150,airTemperature:25});
  e.step(.25,{dayOfYear:150,solarHour,airTemperature:25},{speed,heading:65});
  checkDunes(e);
  return e.duneBudgets.nectar.catches.sandGnats;
 };
 const dawn=meal(6.3,2);
 assert.ok(dawn>meal(12,2)*2 && dawn>meal(6.3,16)*3);
});

test('seeded dune residents pollinate nearby flowers only where bees survive',()=>{
 for(const seed of [2187,511,788]){
  const land=new Wetland(seed),sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim();
  land.climate={...land.climate,dayOfYear:150,solarHour:12,airTemperature:26};
  eco.reset(seed,land.climate);
  for(let i=-3;i<=3;i++)sim.spawnSector(i,land,'gulf');
  const sites=[...sim.sectorRecords.values()].filter(r=>r.duneSites?.some(a=>a.kind==='bees'));
  assert.ok(sites.length>1);
  const start=eco.energyFlow.pollination;
  changeFood(eco,'dune.bees','gulf:0',-1);
  eco.startShoreBudget();
  for(let i=0;i<120;i++)for(const [key,record] of sim.sectorRecords){
   stepDuneSites(record.duneSites,.05,{land,windSpeed:3,ecology:eco,seaLevel:0,foodSector:key,bioHours:1});
  }
  assert.ok(eco.energyFlow.pollination>start);
  assert.equal(localStock(eco,'dune.bees','gulf:0'),0);
  assert.equal(duneMeal(eco,'gulf:0','bees',150),0);
  checkDunes(eco);
 }
});

test('coachwhip search integrates only warm dawn and dusk even across midnight',()=>{
 for(const step of [.25,1,6,24,48]){
  let search=0,mouse=0;
  for(let t=-4;t<44;t+=step){
   const a=duneActivity(t+step/2,26,step);
   search+=step*a.overlap;
   mouse+=step*a.mice;
  }
  close(search,4);
  close(mouse,26);
 }
 const meals=(solarHour,airTemperature=26,h=1,clock)=>{
  const e=new CoastalEcologySim();
  e.step(h,{dayOfYear:150,solarHour,airTemperature},null,null,clock);
  checkDunes(e);
  return e.energyFlow.snakeMeals;
 };
 for(const hour of [6.5,18.5]){
  assert.ok(meals(hour)>0);
  assert.equal(meals(hour,15),0);
 }
 for(const hour of [0,4,12,21])assert.equal(meals(hour),0);
 assert.ok(meals(9,26,6)>0);
 assert.equal(meals(9,26,6,{fixed:true}),0);
 assert.equal(meals(9,26,6,{endHour:6}),0);
 assert.ok(meals(9,26,6,{endHour:7})>0);
});

test('open runs permit a chase, cover shortens it and ridges block it',()=>{
 function encounter(distance,cover,height=()=>1,hour=18.5){
  const e=new CoastalEcologySim();
  Object.assign(e.succession.background,{foredune:0,pioneer:0,scrub:cover});
  e.cycles.duneFloraVigor=1.15;
  e.startShoreBudget();
  const site=(kind,x)=>({kind,x,z:0,homeX:x,homeZ:0,bed:1,y:1,rank:0,phase:0,yaw:0,
   visits:0,rest:0,present:true,vacantUntil:0});
  const snake=site('snakes',0),mouse=site('mice',distance);
  mouse.rest=2;
  const ctx={ecology:e,land:{climate:{solarHour:hour,airTemperature:26},height},seaLevel:0,foodSector:patch,bioHours:1};
  stepDuneSites([snake,mouse],.02,ctx);
  advanceDunes(e,.25,{...day,solarHour:hour});
  checkDunes(e);
  return {snake,mouse,caught:e.energyFlow.snakeMeals};
 }
 const open=encounter(2,0),covered=encounter(2,1);
 assert.equal(open.snake.state,'stalking');
 assert.equal(covered.snake.state,'searching');
 assert.ok(open.caught>covered.caught && covered.caught>0);
 const fleeing=encounter(.8,0);
 assert.equal(fleeing.mouse.state,'escaping');
 assert.ok(fleeing.mouse.x>.8);
 for(const bed of [1.2,0]){
  const blocked=encounter(.8,0,x=>Math.abs(x-.4)<.1?bed:1);
  assert.equal(blocked.snake.state,'searching');
  assert.equal(blocked.mouse.rest,1.98);
 }
 const noon=encounter(.01,0,()=>1,12);
 assert.equal(noon.mouse.present,false);
 assert.equal(noon.snake.state,'searching');
 assert.equal(noon.caught,0);
});
