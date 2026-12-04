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

test('mouse shelter blocks pursuit, survives a reload and fails under flooding',()=>{
 const eco=new CoastalEcologySim();
 const ctx={land:{height:()=>1,climate:{solarHour:6.5}},seaLevel:0,foodSector:patch,ecology:eco,bioHours:1};
 const base={rank:0,z:0,homeZ:0,bed:1,y:1,visits:0,yaw:0,phase:0,vacantUntil:0,rest:0};
 const mouse={...base,kind:'mice',x:0,homeX:.2,burrow:{x:.2,z:0},cover:[{x:-.4,z:0,radius:.2}]};
 const snake={...base,kind:'snakes',x:-.8,homeX:-.8};
 stepDuneSites([mouse,snake],0,ctx);
 assert.equal(snake.state,'searching');
 mouse.cover[0].z=.5;
 stepDuneSites([mouse,snake],.05,ctx);
 assert.equal(snake.state,'stalking');
 assert.ok(mouse.x>0&&mouse.x<.2);
 for(let i=0;i<8;i++)stepDuneSites([mouse,snake],.05,ctx);
 assert.equal(mouse.state,'sheltering');
 assert.equal(mouse.present,false);
 assert.equal(eco.energyFlow.snakeMeals,0);
 const saved=JSON.parse(JSON.stringify(mouse));
 for(let i=0;i<50;i++)stepDuneSites([saved],.05,ctx);
 assert.ok(saved.present);
 ctx.land.height=x=>x>.1?0:1;
 stepDuneSites([mouse],.05,ctx);
 assert.equal(mouse.hidden,0);
 assert.equal(mouse.present,false);
 const stranded={...mouse,x:0,bed:1,y:1,retreat:0,yaw:Math.PI/2};
 ctx.stimuli={player:{x:0,y:1,z:-.5}};
 stepDuneSites([stranded],.05,ctx);
 assert.ok(stranded.z>0&&stranded.present);
 close(stranded.x,0);
});

test('seeded coachwhip encounters compare patch estimates, plant screening and burrows',t=>{
 for(const seed of [2187,511,788]){
  const land=new Wetland(seed),sim=new CoastalFaunaSim(seed);
  land.climate={...land.climate,dayOfYear:150,solarHour:6.5,airTemperature:26};
  for(let i=-3;i<=3;i++)sim.spawnSector(i,land,'gulf');
  const results={};
  for(const mode of ['estimate','plants','refuge']){
   let trials=0,seen=0,caught=0,hidden=0;

   for(const [foodSector,r] of sim.sectorRecords)for(const m of r.duneSites.filter(a=>a.kind==='mice')){
    const template=r.duneSites.find(a=>a.kind==='snakes');
    if(!template)continue;
    // Same starting positions and eight approach bearings per home in every treatment.
    for(let i=0;i<8;i++){
     const theta=i*Math.PI/4,dx=Math.cos(theta),dz=Math.sin(theta);
     const radius=.3+1.5*m.rank,angle=m.phase;
     const mouse={...m,rank:0,yaw:angle,x:m.x+radius*Math.cos(angle),z:m.z+radius*Math.sin(angle)};
     if(mode!=='refuge')delete mouse.burrow;
     if(mode==='estimate')delete mouse.cover;
     const range=.6+3*((template.rank+i*.618034)%1);
     const snake={...template,rank:0,x:mouse.x+range*dx,z:mouse.z+range*dz,yaw:theta+Math.PI};
     snake.homeX=snake.x;snake.homeZ=snake.z;
     for(const a of [mouse,snake])a.bed=a.y=land.height(a.x,a.z);
     if(Math.min(mouse.bed,snake.bed)<=.08)continue;
     trials++;
     const ctx={land,ecology:new CoastalEcologySim(),seaLevel:0,foodSector,bioHours:1};
     stepDuneSites([mouse,snake],0,ctx);
     if(snake.state==='stalking')seen++;
     for(let j=0;j<120;j++){
      stepDuneSites([mouse,snake],.05,ctx);
      if(mouse.hidden>0){hidden++;break;}
      if(mouse.vacantUntil>1){caught++;break;}
     }
    }
   }
   results[mode]={trials,seen,caught,hidden};
  }

  t.diagnostic(JSON.stringify({seed,...results}));
  const {estimate,plants,refuge}=results;
  assert.ok(estimate.trials>100&&estimate.trials===refuge.trials);
  assert.equal(plants.seen,refuge.seen);
  assert.ok(plants.seen>0&&plants.seen<plants.trials);
  assert.ok(refuge.hidden>0&&refuge.caught>0&&refuge.caught<plants.caught);
 }
});

test('local mouse meals survive daytime rest and reload, then offset only their own diet',()=>{
 const e=new CoastalEcologySim();
 const grain=duneMeal(e,patch,'mice',155),insect=duneMeal(e,patch,'mouseCricket',155);
 assert.ok(grain>0&&insect>0);
 advanceDunes(e,11,day,12.5);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const model of [e,copy]){
  for(let i=0;i<50;i++){
   assert.equal(duneMeal(model,patch,'mice',155),0);
   assert.equal(duneMeal(model,patch,'mouseCricket',155),0);
  }
  assert.ok(duneMeal(model,'gulf:3','mice',155)>0);
  assert.ok(duneMeal(model,'gulf:3','mouseCricket',155)>0);
  const paid={mice:0,mouseCricket:0};
  model.onDuneFeeding=(kind,key,share,amount,offset)=>{
   if(key===patch&&kind in paid)paid[kind]+=offset;
  };
  for(let i=0;i<8;i++)advanceDunes(model,.25,night,19);
  close(paid.mice,grain);
  close(paid.mouseCricket,insect);
  assert.ok(duneMeal(model,patch,'mice',155)>0);
  assert.ok(duneMeal(model,patch,'mouseCricket',155)>0);
  checkDunes(model);
 }
 assert.deepEqual(copy.duneBudgets,e.duneBudgets);
});

test('mouse feeding expires without accumulated extra meals when activity stops',()=>{
 const e=new CoastalEcologySim();
 for(const kind of ['mice','mouseCricket'])assert.ok(duneMeal(e,patch,kind,155)>0);
 for(let i=0;i<96;i++)advanceDunes(e,.25,day,12,0);
 assert.equal(duneMeal(e,patch,'mouseCricket',155,8),0);
 for(const kind of ['mice','mouseCricket']){
  assert.ok(duneMeal(e,patch,kind,155)>0);
  assert.equal(duneMeal(e,patch,kind,155),0);
 }
 checkDunes(e);
});
