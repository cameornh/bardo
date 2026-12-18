import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {attendClutch,defendNest} from '../src/asset-studio/coastal-nest-care.js';
import {broodTarget,raidBrood,fundBrood,provisionChick,activeNest} from '../src/asset-studio/coastal-reproduction.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {eatRaidMeal,raidFoodError} from '../src/asset-studio/coastal-raid-food.js';

const here='gulf:0',tern='royalTerns',gull='laughingGulls',crab='ghostCrabs';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function beach(day=153){
 const s=new CoastalFaunaSim(2187),land=new Wetland(2187,{dayOfYear:day,solarHour:12});
 s.nestCare=true;s.habitatTravel=true;s.ecology=world(2187,day);
 s.spawnSector(0,land);s.syncCalendar(land);
 return s;
}
const brood=(s,guild)=>s.sectorRecords.get(here).nurseries.find(b=>b.parent.guild===guild);
function load(s){
 const copy=new CoastalFaunaSim(2187);
 copy.nestCare=true;copy.habitatTravel=true;
 copy.restorePopulation(JSON.parse(JSON.stringify(s.populationSnapshot())),s.land,world(2187,s.land.climate.dayOfYear));
 return copy;
}
function leave(s){
 archiveSector(s,here);
 s.sectorRecords.delete(here);s.loadedSectors.delete(here);
 s.agents=s.agents.filter(a=>a.sectorKey!==here);
}
function approach(s,guild,raider=crab){
 const site=brood(s,guild),p=site.parent,land=s.land;
 const r=s.agents.find(a=>a.guild===raider&&a!==p&&!a.brood);
 assert.ok(r);
 Object.assign(p,{x:site.x,z:site.z,y:site.y+.12,airborne:false,emerged:true,energy:.8,stamina:.95,
  satiation:.68,yaw:0,fear:0,tucked:true,state:'incubating',visibility:1});
 Object.assign(r,{x:p.x+1.7,z:p.z,y:land.height(p.x+1.7,p.z)+.08,airborne:false,emerged:true,alertStage:0,
  hunger:.85,energy:.15,satiation:.15,visibility:1,lifeStage:'adult',fear:0});
 const ctx={time:0,nestCare:true,land,ecology:s.ecology,seaLevel:0,windSpd:0,windX:0,windZ:0,
  elapsedHours:0,waterHeightAtFn:()=>0,worldAtShoreFn:worldAtShore,alongWorldFn:()=>0,wrackDAt:()=>0,
  nests:[site],ghostCrabs:raider===crab?[r]:[],birds:raider===gull?[r]:[],fishSurface:[],shrimp:[],
  hoppers:[],snails:[],moleCrabs:[],carcasses:[],predatorsSea:[]};
 return {p,r,site,ctx};
}
for(const guild of [tern,gull])for(const raider of [crab,gull]){
 test(guild+' intercepts '+raider+' only after crossing the distance to the raider',()=>{
  const s=beach(),{p,r,site,ctx}=approach(s,guild,raider);
  for(const blocked of [{carried:true},{energy:.2},{fear:.75},{stamina:.1}]){
   assert.equal(defendNest({...p,...blocked},.05,ctx),false);
  }
  r.carried=true;assert.equal(defendNest(p,.05,ctx),false);r.carried=false;
  r.hunger=.15;assert.equal(defendNest(p,.05,ctx),false);r.hunger=.85;
  const eggs=site.remaining;
  updateAgentAI(p,.05,ctx);
  assert.equal(p.state,'nest-defense');
  assert.ok(p.x>site.x&&p.x<site.x+.25&&p.airborne&&!p.tucked);
  assert.equal(r.fear,0);
  for(let i=1;i<20&&!r.fear;i++){ctx.time+=.05;updateAgentAI(p,.05,ctx);}
  assert.equal(r.fear,1);
  if(raider===crab)assert.equal(r.alertStage,2);
  else assert.ok(r.releaseAlarm.fly);
  assert.equal(ctx.ecology.energyFlow.nestRepulses,1);
  assert.ok(ctx.ecology.energyFlow.careCost>0);
  r.x=site.x;
  assert.equal(raidBrood(r,site,ctx),false);
  assert.equal(site.remaining,eggs);
  assert.equal(r.captures??0,0);
  r.x+=20;
  for(let i=0;i<120&&p.state!=='incubating';i++){ctx.time+=.05;updateAgentAI(p,.05,ctx);}
  assert.equal(p.state,'incubating');
  assert.ok(!p.airborne&&Math.hypot(p.x-site.x,p.z-site.z)<.65);
 });
}

test('only a vulnerable chick draws a defensive pass and a raid can beat a distant parent',()=>{
 const s=beach(),{site,p,r,ctx}=approach(s,tern);
 const chick={x:site.x,z:site.z,len:.06,downy:true,growth:.15,natalSite:site};
 site.phase='young';site.children=[chick];
 assert.equal(defendNest(p,.05,ctx),true);
 chick.growth=.45;assert.equal(defendNest(p,.05,ctx),false);
 chick.growth=.15;chick.carried=true;assert.equal(defendNest(p,.05,ctx),false);
 chick.carried=false;p.x=site.x+6;r.x=site.x;
 assert.ok(!defendNest(p,.05,ctx)&&raidBrood(r,chick,ctx));
 assert.equal(chick.alive,false);
 assert.ok(!activeNest(site));
 close(r.raidFood.input,.48);
 close(raidFoodError(r.raidFood));
});

test('a live tern turns a moving crab back toward its burrow via the beach neighbor index',()=>{
 const s=beach(),{p,r,site}=approach(s,tern);
 p.rank=r.rank=.01;
 s.agents=[p,r];
 Object.assign(r,{burrowX:r.x+1.5,burrowZ:r.z,burrowY:s.land.height(r.x+1.5,r.z),vx:0,vz:0});
 const before=r.x;
 for(let i=0;i<50;i++)s.step(.05,s.land,null,null,s.ecology);
 assert.equal(s.ecology.energyFlow.nestRepulses,1);
 assert.ok(r.x>before+.4,r.state+' at '+(r.x-before));
 assert.equal(site.remaining,1);
 assert.equal(p.state,'incubating');
});

test('the same unattended scrape is harder to locate in cover and needs food to hatch',()=>{
 for(const rich of [true,false]){
  const s=beach(),{site,p,r,ctx}=approach(s,tern);
  const search=cover=>broodTarget(r,{...ctx,ecology:{foodAt:()=>cover}},36);
  r.x=site.x+3;
  assert.equal(search(0),undefined);
  p.x+=5;
  assert.equal(search(0),site);
  assert.equal(search(1),undefined);
  r.x=site.x+1;
  assert.equal(search(1),site);
  if(!rich)for(const id of ['baitfish','surfFish','pinfish','sheepsheadMinnows','seagrassShrimp'])
   s.ecology.transfer(id,null,5,0,undefined,here,0,false,true);
  s.land.setClimate({...s.land.climate,dayOfYear:site.start+site.plan.eggs+1});
  s.syncCalendar(s.land);
  assert.equal(site.phase,'young');
  assert.equal(site.children.length,rich?1:0);
 }
});

test('the beach clock advances disruption once and an absent colony retains it',()=>{
 let s=beach(),site=brood(s,tern);
 site.parent.carried=true;
 for(let i=0;i<4;i++){
  advance(s.ecology,153,12+i*.25,.25);
  s.step(.05,s.land,null,null,s.ecology);
 }
 close(site.exposureHours,1);
 s.step(.05,s.land,null,null,s.ecology);
 close(site.exposureHours,1);
 site.parent.carried=false;
 leave(s);s=load(s);s.spawnSector(0,s.land);
 site=brood(s,tern);
 close(site.exposureHours,1);
 assert.equal(site.remaining,1);
});

test('a short flush recovers, repeated disturbance loses only remaining eggs once across saves',()=>{
 let s=beach(),site=brood(s,gull);
 const parent=site.parent;
 Object.assign(parent,{x:site.x,z:site.z,airborne:false,carried:true});
 attendClutch(site,1,s.ecology);
 parent.carried=false;parent.fear=0;
 attendClutch(site,.5,s.ecology);
 close(site.exposureHours);
 parent.x+=5;
 attendClutch(site,8,s.ecology);
 close(site.exposureHours);
 parent.fear=.7;
 attendClutch(site,2,s.ecology);
 s=load(s);site=brood(s,gull);
 close(site.exposureHours,2);
 const e=s.ecology;
 const {r,ctx}=approach(s,gull);
 r.x=site.x;site.parent.x+=4;
 assert.ok(raidBrood(r,site,ctx));
 const neighbor=e.foodAt(gull+'.eggs','gulf:1'),before=e.seabirdBudgets[gull].eggLoss;
 site.parent.carried=true;
 attendClutch(site,1.1,e);
 attendClutch(site,4,e);
 site.parent.carried=false;
 assert.equal(e.energyFlow.abandonedEggs,2);
 assert.equal(site.remaining,0);
 assert.ok(e.seabirdBudgets[gull].eggLoss>before);
 close(neighbor,e.foodAt(gull+'.eggs','gulf:1'));
 assert.equal(raidBrood(r,site,{...ctx,time:100}),false);
 for(let i=0;i<8;i++)advance(e,153,12+i*.25,.25,true);
 assert.ok(e.energyFlow.replacedMortality>0);
 for(const value of Object.values(residuals(e)))close(value);
 s=load(s);
 s.land.setClimate({...s.land.climate,dayOfYear:160});
 s.syncCalendar(s.land);
 assert.equal(brood(s,gull).phase,'young');
 assert.equal(brood(s,gull).children.length,0);
});

test('full stores reject excess raid food without increasing either reserve past capacity',()=>{
 const a={energy:.99,satiation:.97};
 eatRaidMeal(a,.32);
 close(a.energy,1);close(a.satiation,1);close(a.raidFood.overflow,.28);
 close(raidFoodError(a.raidFood));
});

test('a raid pays once and the raider spends the same reserves on maintenance and breeding',t=>{
 for(const guild of [crab,gull]){
  let s=beach();
  const {site,p,r,ctx}=approach(s,tern,guild);
  r.x=site.x;p.x+=5;
  r.energy=.72;r.satiation=.28;
  const before=r.energy+r.satiation;
  assert.ok(raidBrood(r,site,ctx));
  close(r.energy+r.satiation-before,.32);
  const original=structuredClone(r.raidFood);
  s=load(s);
  const a=s.agents.find(x=>x.raidFood);
  assert.equal(a.guild,guild);
  assert.deepEqual(a.raidFood,original);
  assert.ok(a.digestUntil>s.time);
  Object.assign(ctx,{ecology:s.ecology,land:s.land,nests:[],ghostCrabs:[],birds:[]});
  if(guild===gull)assert.ok(provisionChick(a,{satiation:.32},1,s.ecology)>0);
  for(let i=0;i<8;i++){
   ctx.time+=.05;
   updateAgentAI(a,.05,ctx);
  }
  assert.ok(a.raidFood.maintenance>0&&a.raidFood.digestion>0);
  if(guild===gull)assert.ok(fundBrood({parent:a,plan:site.plan},s.ecology)>0);
  else{
   a.reproEnergy=.999;a.stamina=1;
   let births=0;
   updateAgentAI(a,.05,{...ctx,onBirth:()=>++births});
   assert.equal(births,1);
  }
  assert.ok(a.raidFood.breeding>0);
  if(guild===gull)assert.ok(a.raidFood.shared>0);
  close(raidFoodError(a.raidFood));
  t.diagnostic(guild+' '+JSON.stringify(a.raidFood));
  const checkpoint=structuredClone(a.raidFood);
  leave(s);
  s.spawnSector(0,s.land);
  assert.deepEqual(s.agents.find(x=>x.raidFood)?.raidFood,checkpoint);
 }
});

test('isolated gulls, terns and ghost crabs cannot regenerate from food alone',()=>{
 const species=[gull,tern,crab];
 for(const away of [false,true]){
  // Before nesting season, no eggs, chicks or adjoining colonies to repopulate the beach.
  let s=beach(60);
  for(const guild of species){
   assert.ok(s.agents.some(a=>a.guild===guild));
   s.ecology.transfer(guild,null,5,0,undefined,here,0,false,true);
  }
  s.agents=s.agents.filter(a=>!species.includes(a.guild));
  const rec=s.sectorRecords.get(here);
  rec.nurseries=rec.nurseries.filter(site=>!species.includes(site.parent.guild));
  if(away)leave(s);
  for(let i=0;i<96;i++){
   advance(s.ecology,60+Math.floor(i/48),i%48/2,.5);
   s.bioHours+=.5;
   s.exchangeGulls(.5);s.exchangeTerns(.5);s.exchangeGhostCrabs(.5);
   if(i===47)s=load(s);
   for(const guild of species)close(s.ecology.foodAt(guild,here),.02);
  }
  if(away)s.spawnSector(0,s.land);
  assert.ok(!s.agents.some(a=>species.includes(a.guild)));
  for(const value of Object.values(residuals(s.ecology)))close(value);
 }
});
