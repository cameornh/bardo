import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,FAUNA_SPECIES} from '../src/asset-studio/coastal-fauna.js';
import {dietFor,feedingRates,foodSupply} from '../src/asset-studio/coastal-diets.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('every resident diet contributes both regional intake and a matching food loss',()=>{
 const eco=new CoastalEcologySim(),N=eco.guilds,R=eco.resources;
 const before=feedingRates(R,N);
 assert.deepEqual(Object.keys(before.intake).sort(),Object.keys(N).sort());
 for(const {guild,id} of FAUNA_SPECIES){
  const diet=dietFor(guild,id);
  assert.ok(Math.abs(Object.values(diet).reduce((s,v)=>s+v,0)-1)<1e-8,id);
  const fewer=feedingRates(R,{...N,[guild]:N[guild]*.5});
  for(const key of Object.keys(diet)){
   assert.ok(fewer.removed[key]<before.removed[key],id+' eats '+key);
   const pool=key in R?R:N,original=pool[key],supply=foodSupply(eco,guild,id);
   pool[key]=.02;
   assert.ok(foodSupply(eco,guild,id)<supply,id+' responds to '+key);
   assert.ok(feedingRates(R,N).intake[guild]<before.intake[guild],guild+' responds to '+key);
   pool[key]=original;
  }
 }
});

test('a depleted or ineligible catch never kills, feeds or starts a digestion delay',()=>{
 const ecology=new CoastalEcologySim(),ctx={ecology};
 const shark={guild:'coastalSharks',energy:.4,satiation:.2},fish={guild:'baitfish'},crab={guild:'swimmingCrabs'};
 assert.equal(consumePrey(shark,fish,.3,ctx),false);
 ecology.guilds.swimmingCrabs=.02;
 assert.equal(consumePrey(shark,crab,.3,ctx),false);
 assert.equal(ecology.energyFlow.captures,0);
 assert.equal(shark.satiation,.2);
 assert.equal(shark.digestUntil,undefined);
 ecology.guilds.swimmingCrabs=.021;
 const start=ecology.guilds.coastalSharks;
 assert.ok(consumePrey(shark,crab,.3,ctx));
 assert.ok(shark.satiation>.2 && shark.satiation<.5);
 assert.ok(ecology.guilds.coastalSharks>start);
 assert.equal(ecology.guilds.swimmingCrabs,.02);
 assert.equal(crab.alive,false);
 assert.equal(consumePrey(shark,crab,.3,{ecology,time:100}),false);
 assert.equal(ecology.energyFlow.captures,1);
});

test('gulls and terns share a stock but respond to different shortages',()=>{
 const eco=new CoastalEcologySim();
 const gull=()=>foodSupply(eco,'seabirds','laughing-gull');
 const tern=()=>foodSupply(eco,'seabirds','royal-tern');
 const g=gull(),t=tern();
 eco.guilds.baitfish=.02;
 assert.equal(gull(),g);
 assert.ok(tern()<t*.4);
 eco.resources.wrack=.02;
 assert.ok(gull()<g);
});

test('live racerunner capture empties a cricket site and debits its adult stock only once',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 land.setClimate({...land.climate,dayOfYear:210,solarHour:13,airTemperature:28});
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(x=>x.speciesId==='racerunner');
 const p=sim.sectorRecords.get('gulf:0').callSites.find(v=>v.kind==='sand-field-cricket');
 Object.assign(a,{x:p.x,z:p.z,y:p.y,energy:.25,satiation:.01,hunger:.99,fear:0,activity:1});
 sim.agents=[a];p.rank=.01;
 const stock=eco.insects[p.kind],before=stock.adults,young=stock.nymphs;
 sim.step(.05,land,null,null,eco);
 assert.ok(stock.adults<before && !p.present && p.vacantUntil>0);
 assert.equal(stock.nymphs,young);
 assert.equal(a.captures,1);
 const after=stock.adults;
 sim.step(.05,land,null,null,eco);
 assert.equal(stock.adults,after);
 assert.equal(p.present,false);
 eco.ecoHours=p.vacantUntil+.1;
 sim.step(.05,land,null,null,eco);
 assert.ok(p.present && p.alive);
});

test('visiting rays descend before taking an actual scallop',()=>{
 const ecology=new CoastalEcologySim(),scallop={x:0,z:0,y:-1.95,guild:'benthicMollusks'};
 const ray={speciesId:'cownose-ray',homeX:0,homeZ:0,route:0,phase:0,size:.5,rank:0,presence:1};
 const ctx={land:{height:()=>-2},seaLevel:0,ecology,scallops:[scallop]};
 for(let i=0;i<30;i++){
  scallop.x=ray.x??0;scallop.z=ray.z??0;
  ctx.time=i*.05;
  stepVisitors([ray],.05,ctx);
  if(!i)assert.equal(ray.captures,undefined);
 }
 assert.equal(ray.captures,1);
 assert.equal(scallop.alive,false);
});

test('a shortage at hatching limits the brood once, even if the food returns',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);
 sim.ecology=eco;
 const visit=dayOfYear=>{
  land.setClimate({...land.climate,dayOfYear});
  sim.syncCalendar();
 };
 visit(1);
 const site=[...sim.sectorRecords.values()].flatMap(r=>r.nurseries??[]).find(s=>s.parent.speciesId==='laughing-gull');
 const day=site.start+site.plan.eggs;
 const stocks=Object.keys(dietFor('seabirds','laughing-gull')).map(k=>[k in eco.resources?eco.resources:eco.guilds,k]);
 for(const [pool,key] of stocks)pool[key]=.02;
 visit(day);
 assert.equal(site.hatched,true);
 assert.equal(site.children.length,0);
 for(const [pool,key] of stocks)pool[key]=1;
 visit(day+1);
 assert.equal(site.children.length,0);
 visit(1);
 visit(day);
 assert.ok(site.children.length>0);
});
