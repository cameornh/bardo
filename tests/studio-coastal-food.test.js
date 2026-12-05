import {carcassPortions} from '../src/asset-studio/coastal-carrion.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {exchange} from '../src/asset-studio/coastal-population.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim,RESOURCE_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {advanceInsects,stepInsects} from '../src/asset-studio/coastal-insects.js';
import {advanceDrifters} from '../src/asset-studio/gulf-recruitment.js';
import {drawVisitors,stepVisitors,resolveDrifterMeals} from '../src/asset-studio/gulf-visitors.js';
import {PATCH_COUNT,changeFood,reserve} from '../src/asset-studio/coastal-food.js';
import {feedingRates,foodSupply} from '../src/asset-studio/coastal-diets.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const here='gulf:0',next='gulf:1',bay='bay:0';
function balance(eco,key){
 const f=eco.foodPatches[key];
 assert.ok(f.keys.length<=PATCH_COUNT/2);
 let total=(PATCH_COUNT-f.keys.length)*eco.foodAt(key,'bay:99999');
 for(const k of f.keys){
  assert.ok(eco.foodAt(key,k)>=reserve(key));
  total+=eco.foodAt(key,k);
 }
 close(total/PATCH_COUNT,eco.foodAt(key));
}

test('local depletion, finite recycling, isolated coasts and recovery',()=>{
 for(const key of RESOURCE_KEYS){
  const eco=new CoastalEcologySim();
  close(eco.transfer(key,'beachHoppers',1,.28,undefined,here),.98/PATCH_COUNT);
  close(eco.foodAt(key,here),.02);
  close(eco.foodAt(key,next),1);
  close(eco.foodAt(key,bay),1);
  close(eco.transfer(key,'beachHoppers',1,.28,undefined,here),0);
  const f=eco.energyFlow;
  close(f.withdrawn,f.assimilated+f.recycled+f.exported);
  if(key==='wrack')close(foodSupply(eco,'beachHoppers',null,here),0);
  balance(eco,key);
  eco.step(.25);
  assert.ok(eco.foodAt(key,here)>.02);
  balance(eco,key);
 }
});

test('a pulse travels preferentially to adjacent habitat and survives a save',()=>{
 const eco=new CoastalEcologySim();
 close(eco.depositFood('plankton',here,.01),.01);
 close(eco.foodAt('plankton',here),2.28);
 close(eco.foodAt('plankton',next),1);
 eco.transfer('plankton','baitfish',.001,.28,undefined,here);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 eco.step(.25);
 copy.step(.25);
 assert.deepEqual(copy.snapshot(),eco.snapshot());
 assert.ok(eco.foodAt('plankton',next)>eco.foodAt('plankton',bay));
 balance(eco,'plankton');
});

test('live meals offset matching background loss and intake once, even with two solver evaluations',()=>{
 const eco=new CoastalEcologySim();
 eco.transfer('wrack','beachHoppers',.001,.28,undefined,here);
 const {resources:R,guilds:N}=eco;
 const before=feedingRates(R,N),after=feedingRates(R,N,eco,.1);
 close((before.removed.wrack-after.removed.wrack)*.1,.001);
 close((before.hopperIntake-after.hopperIntake)*.1,.001);
 close(before.intake.kelpFlies,after.intake.kelpFlies);
 close(eco.energyFlow.replacedFeeding,0);
 eco.step(.1);
 close(eco.energyFlow.replacedFeeding,.001);
 eco.step(.1);
 close(eco.energyFlow.replacedFeeding,.001);
 eco.recordPredation('seabirds','baitfish',.1);
 eco.step(.25);
 close(eco.energyFlow.replacedFeeding,.0028);
});

test('a real hopper eats more after a local landing than after the same landing across the bay',t=>{
 function trial(where){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
  sim.spawnSector(0,land,'gulf');
  const a=sim.agents.find(x=>x.guild==='beachHoppers');
  sim.agents=[a];
  Object.assign(a,{airY:0,jumpCooldown:5,alertTimer:0,satiation:.2,fear:0});
  eco.depositFood('wrack',where,.015);
  sim.step(.05,land,null,null,eco);
  assert.equal(a.foodSector,here);
  assert.equal(a.state,'feeding');
  return {intake:eco.energyFlow.withdrawn,sat:a.satiation};
 }
 const local=trial(here),remote=trial(bay);
 t.diagnostic(JSON.stringify({local,remote}));
 assert.ok(local.intake>remote.intake && local.sat>remote.sat);
});

test('travel and read-only queries cannot mint biomass or grow storage indefinitely',()=>{
 const eco=new CoastalEcologySim();
 for(let i=-120;i<120;i++){
  eco.foodAt('wrack','gulf:'+i);
  eco.depositFood('benthicAlgae','gulf:'+i,.001);
  balance(eco,'benthicAlgae');
 }
 assert.equal(eco.foodPatches.wrack,undefined);
 close(eco.resources.benthicAlgae,1.24);
 close(eco.energyFlow.deposited,.24);
});

test('moving the same wrack pulse between coasts changes recolonization of a vacant beach',t=>{
 function count(where){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
  sim.spawnSector(0,land,'gulf');
  const rec=sim.sectorRecords.get(here);
  rec.habitat=new Map([...rec.habitat].filter(([,sites])=>sites[0].guild==='beachHoppers'));
  sim.spawnSector(1,land,'gulf');
  sim.agents=sim.agents.filter(a=>a.sectorKey===next && a.guild==='beachHoppers');
  sim.ecology=new CoastalEcologySim();
  sim.ecology.resources.wrack=.09;
  sim.ecology.depositFood('wrack',where,.015);
  exchange(sim,here,rec,6);
  return sim.agents.filter(a=>a.sectorKey===here).length;
 }
 const gulf=count(here),across=count(bay);
 t.diagnostic(JSON.stringify({gulf,across}));
 assert.ok(gulf>across,gulf+' vs '+across);
});

function checkMeals(eco){
 const f=eco.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
 for(const source in eco.foodPatches)balance(eco,source);
}

test('a tern spends the prey patch once and leaves nutrients at the feeding site',()=>{
 const eco=new CoastalEcologySim();
 const hunt=sector=>consumePrey({guild:'seabirds',speciesId:'royal-tern',foodSector:next,energy:.5},
  {guild:'baitfish',foodSector:sector,sectorKey:next},.2,{ecology:eco});
 assert.ok(hunt(here));
 close(eco.foodAt('baitfish',here),1-.018*.2*PATCH_COUNT);
 close(eco.foodAt('seabirds',here),1+.35*.018*.2*PATCH_COUNT);
 close(eco.foodAt('duneNutrients',here),1+eco.energyFlow.guano*PATCH_COUNT);
 for(const key of ['baitfish','seabirds','duneNutrients','detritusPool'])close(eco.foodAt(key,bay),1);
 assert.ok(eco.energyFlow.guano>0);
 assert.ok(hunt(here)&&hunt(here));
 assert.equal(hunt(here),false);
 assert.ok(hunt(bay));
 checkMeals(eco);
 eco.step(.25);
 assert.ok(hunt(here));
 checkMeals(eco);
});

test('scavenging, save and decay spend one carcass even without resident animals',()=>{
 const eco=new CoastalEcologySim(),land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.ecology=eco;
 sim.land=land;
 const car={foodSector:here,...carcassPortions(.8,eco.recordDeath('ghostCrabs','senescence',true,here,.8)),ttl:.01};
 sim.carcasses.push(car);
 close(eco.energyFlow.carrion,car.unitMass*car.nutrition);
 close(eco.consumeRemains(car,.15,'hermitCrabs'),.15);
 close(eco.foodAt('hermitCrabs',bay),1);
 close(eco.foodAt('hermitCrabs',here),1+.15*car.unitMass*.32*PATCH_COUNT);
 checkMeals(eco);
 const copy=new CoastalFaunaSim(2187),restored=new CoastalEcologySim();
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,restored);
 const saved=copy.carcasses[0];
 close(saved.nutrition,car.nutrition);
 copy.step(.05,land,null,null,restored);
 assert.equal(copy.carcasses.length,0);
 close(restored.energyFlow.carrion,0);
 close(restored.consumeRemains(saved,1,'hermitCrabs'),0);
 close(restored.foodAt('detritusPool',bay),1);
 close(restored.cycles.detritusPool-1,restored.energyFlow.recycled);
 checkMeals(restored);
});

test('unloaded sectors pass a wrack pulse through decay, nutrients and plant growth in order',()=>{
 const eco=new CoastalEcologySim();
 // Isolate mineralization from direct guano deposits by wrack-feeding
 // gulls and from crickets switching from plants to litter.
 eco.guilds.laughingGulls=.02;
 eco.insects[cricket]={eggs:0,nymphs:0,adults:0};
 for(let i=100;i<180;i++)eco.depositFood('wrack','gulf:'+i,.0001);
 eco.depositFood('wrack',here,.015);
 const contrast=k=>eco.foodAt(k,here)-eco.foodAt(k,bay);
 for(const key of ['detritusPool','duneNutrients','duneFloraVigor']){
  close(contrast(key),0);
  eco.step(.25);
  assert.ok(contrast(key)>0,key);
  checkMeals(eco);
 }
});

test('saturated recycling pools export overflow and leave a finite food budget',()=>{
 const eco=new CoastalEcologySim();
 eco.cycles.detritusPool=eco.cycles.duneNutrients=3.2;
 eco.guilds.seabirds=5;
 eco.recordPredation('seabirds','baitfish',.2,undefined,here);
 close(eco.energyFlow.exported,.018*.2);
 checkMeals(eco);
});

const cricket='sand-field-cricket',moon='moon-jelly';
const summer={season:{day:220},daylight:1,airTemperature:26,onshoreWindMs:6};
function island(dayOfYear=220){
 const eco=new CoastalEcologySim();
 eco.reset(2187,{dayOfYear});
 return eco;
}

test('a local cricket catch replaces only adult predation and survives restore',()=>{
 const eco=island(),adult=cricket+'.adults',before=eco.foodAt(adult);
 const amount=.04*.00045;
 close(eco.recordPredation('racerunners',cricket,.04,'adults',here),1);
 close(eco.foodAt(adult,here),before-amount*PATCH_COUNT/.025);
 close(eco.foodAt(adult,next),before);
 close(eco.foodAt(cricket+'.nymphs',here),eco.foodAt(cricket+'.nymphs',bay));
 const unpaid=island();
 unpaid.restore(eco.snapshot());
 unpaid.foodPatches[adult].cells[here].paid=0;
 for(const e of [eco,unpaid])advanceInsects(e,.25,220,summer);
 const saved=eco.energyFlow.replacedFeeding;
 assert.ok(saved>0 && saved<=amount);
 close(eco.foodAt(adult)-unpaid.foodAt(adult),saved/.025);
 close(unpaid.energyFlow.insectPredation-eco.energyFlow.insectPredation,saved);
 close(eco.foodAt(cricket+'.nymphs'),unpaid.foodAt(cricket+'.nymphs'));
 advanceInsects(eco,.25,220,summer);
 close(eco.energyFlow.replacedFeeding,saved);
 checkMeals(eco);
});

test('local plant loss reduces summer occupancy and recruitment, winter eggs do not graze',()=>{
 const eco=island(),winter=island(12);
 function present(e,foodSector){
  const site={kind:'marsh-conehead',rank:.8,bed:.2,y:.3,alarm:0,phase:0,voice:0,perch:.2};
  stepInsects([site],.05,{land:{height:()=>.2},ecology:e,seaLevel:0,time:1,stimuli:{},foodSector});
  return site.present;
 }
 changeFood(eco,'swaleFloraVigor',here,-1);
 assert.ok(!present(eco,here)&&present(eco,bay)&&!present(winter,bay));
 advanceInsects(eco,.25,220,summer);
 assert.ok(eco.foodAt('marsh-conehead.eggs',here)<eco.foodAt('marsh-conehead.eggs',bay));
 const before=winter.cycles.swaleFloraVigor;
 advanceInsects(winter,.25,12,summer);
 close(winter.cycles.swaleFloraVigor,before);
 checkMeals(eco);
});

test('drifter recruitment follows local prey and spends the weighted demand once',()=>{
 const eco=island();
 eco.depositFood('plankton',here,.01);
 const initial=eco.resources.plankton+eco.guilds.baitfish;
 advanceDrifters(eco,.25,summer);
 close(initial-eco.resources.plankton-eco.guilds.baitfish,eco.energyFlow.drifterFeeding);
 assert.ok(eco.foodAt(moon+'.adult',here)>eco.foodAt(moon+'.adult',bay));
 close(eco.foodAt('portuguese-man-o-war.adult',here),eco.foodAt('portuguese-man-o-war.adult',bay));
 checkMeals(eco);
});

test('a bell can refloat for free, but terminal drying pays for local litter and offsets modeled losses',()=>{
 const eco=island(),ctx={ecology:eco,land:{height:()=>1},seaLevel:0,windX:0,windZ:0};
 const v={speciesId:moon,x:0,z:0,homeX:0,homeZ:0,size:.1,phase:0,visibility:1,rank:0,presence:1,
  hand:1,dry:179,state:'stranded',surface:0,bed:1,vx:0,vz:0};
 const litter=eco.cycles.detritusPool;
 const start=eco.foodAt(moon+'.adult'),young=eco.foodAt(moon+'.young');
 stepVisitors([v],1,{...ctx,seaLevel:2});
 close(v.dry,0);
 close(eco.energyFlow.withdrawn,0);
 stepVisitors([v],1,ctx);
 v.dry=179;
 stepVisitors([v],1,ctx);
 close(eco.energyFlow.withdrawn,.00002);
 close(eco.foodAt('detritusPool',here),litter+.00002*PATCH_COUNT);
 close(eco.foodAt(moon+'.adult',here),start-.001*PATCH_COUNT);
 close(eco.foodAt(moon+'.adult',next),start);
 close(eco.foodAt(moon+'.young',here),young);
 advanceDrifters(eco,.25,summer);
 assert.ok(eco.energyFlow.replacedStranding>0 && eco.energyFlow.replacedStranding<=.00002);
 checkMeals(eco);
});

test('new prey patches still recruit after long travel without erasing distant litter',()=>{
 const eco=island();
 for(let i=100;i<190;i++)eco.depositFood('plankton','gulf:'+i,.0001);
 advanceDrifters(eco,.25,summer);
 changeFood(eco,'detritusPool',bay,.005);
 eco.depositFood('plankton',here,.008);
 advanceDrifters(eco,.25,summer);
 assert.ok(eco.foodAt(moon+'.adult',here)>eco.foodAt(moon+'.adult',next));
 assert.ok(eco.foodAt('detritusPool',bay)>eco.foodAt('detritusPool',here));
 checkMeals(eco);
});

test('background drifter mortality exports the excess when the litter pool is full',()=>{
 const full=island(),open=island();
 full.cycles.detritusPool=3.2;
 for(const eco of [full,open])advanceDrifters(eco,.25,summer);
 close(full.cycles.detritusPool,3.2);
 close(full.energyFlow.stageRecycled,0);
 assert.ok(full.energyFlow.stageExported>0);
 close(full.energyFlow.stageExported,open.energyFlow.stageRecycled);
});

function encounter(speciesId,len=.005){
 const ecology=island(),fish=[];
 const ctx={ecology,land:{height:()=>-2},seaLevel:0,time:1,nearList:kind=>kind==='forageFish'?fish:[]};
 const v={speciesId,x:0,z:0,homeX:0,homeZ:0,size:.12,phase:0,visibility:1,rank:0,presence:1,
  hand:1,dry:0,state:'drifting',surface:0,bed:-2,vx:0,vz:0,yaw:0};
 stepVisitors([v],.01,ctx);
 // Sample an actual rendered strand well away from the bell or sail.
 const segments=[];
 drawVisitors([v],v,20,segments,ctx.land,()=>{},(out,...segment)=>out.push(segment));
 const [x,y,z]=segments[10];
 const prey={speciesId:'baitfish',emerged:true,alive:true,visibility:1,len,x,y,z,foodSector:here};
 fish.push(prey);
 return {ecology,v,ctx,prey,fish};
}

test('live filaments intercept passing larvae once and local feeding credit survives a save',()=>{
 for(const id of [moon,'sea-nettle','portuguese-man-o-war']){
  const {ecology:e,v,ctx,prey,fish}=encounter(id);
  const stock=e.foodAt(id+'.adult',here),before=e.guilds.baitfish;
  const other={...prey};
  fish.push(other);
  prey.swimFromZ=prey.z-.04;
  prey.z+=.04;
  stepVisitors([v],.001,ctx);
  assert.equal(prey.deathCause,'predation',id);
  assert.equal(prey.alive,false);
  assert.ok(e.foodAt(id+'.adult',here)>stock);
  assert.ok(e.foodAt('sedimentFood',here)>e.foodAt('sedimentFood',bay));
  close(e.foodAt('baitfish',bay),before);
  close(before-e.guilds.baitfish,e.energyFlow.drifterFeeding);
  stepVisitors([v],.001,ctx);
  assert.ok(other.alive);
  assert.equal(e.energyFlow.captures,1);
  const copy=new CoastalEcologySim();
  copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
  advanceDrifters(copy,.25,summer);
  close(copy.energyFlow.replacedFeeding,before-e.guilds.baitfish);
  advanceDrifters(copy,.25,summer);
  close(copy.energyFlow.replacedFeeding,before-e.guilds.baitfish);
  checkMeals(copy);
 }
});

test('only live, wet, size-compatible contacts with available prey pay for a meal',()=>{
 for(const condition of ['dry','absent','gap','oversize','paused','empty','placed','above']){
  const {ecology:e,v,ctx,prey}=encounter('sea-nettle');
  if(condition==='dry')ctx.land.height=()=>1;
  if(condition==='absent')v.presence=0;
  if(condition==='gap'){prey.x=0;prey.z=0;}
  if(condition==='oversize')prey.len=.06;
  if(condition==='paused')ctx.paused=true;
  if(condition==='empty')changeFood(e,'baitfish',here,-1);
  if(condition==='placed')prey.isPlaced=true;
  if(condition==='above')prey.y=.02;
  stepVisitors([v],.001,ctx);
  assert.ok(prey.alive,condition);
  close(e.energyFlow.withdrawn,0);
  if(condition==='dry'){
   ctx.land.height=()=>-2;
   stepVisitors([v],.001,ctx);
   assert.equal(prey.alive,false);
  }
 }
 const {v,ctx,prey}=encounter('portuguese-man-o-war',.06);
 stepVisitors([v],.001,ctx);
 assert.equal(prey.alive,false);
});

test('drifter biomass balances across encounters, lean seasons, strandings and overflow',()=>{
 const e=island();
 function total(){
  const f=e.energyFlow;
  return e.resources.plankton+e.guilds.baitfish+e.cycles.detritusPool+e.resources.sedimentFood+
   Object.values(e.drifters).reduce((sum,d)=>sum+.006*d.young+.02*d.adult,0)+
   f.stageExported+f.exported+f.drifterRespiration+f.drifterEmigration-f.drifterArrivals;
 }
 e.cycles.detritusPool=3.199;
 e.drifters[moon].adult=1;
 e.drifters[moon].young=1;
 const start=total();
 for(let day=0;day<365;day++){
  if(day%7===0)e.recordDrifterCapture(moon,'young',here,.000002);
  if(day%19===0)e.recordStranding('sea-nettle','adult',next,1);
  for(const daylight of [1,0])advanceDrifters(e,12,{...summer,daylight,season:{day},onshoreWindMs:day%13===0?24:0});
  close(total(),start);
 }
 assert.ok(e.energyFlow.drifterRespiration>0 && e.energyFlow.stageExported>0);
 checkMeals(e);
});

test('the live Gulf neighborhood delivers a catch and removes the fish without a second carcass',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=island();
 sim.spawnSector(0,land,'gulf');
 const sector=sim.sectorRecords.get(here);
 const v=sector.visitors.find(x=>x.speciesId===moon);
 const f=sim.agents.find(a=>a.speciesId==='baitfish');
 Object.assign(v,{rank:0,presence:1});
 sector.visitors=[v];
 sim.agents=[f];
 sim.step(.01,land,null,null,e);
 const segments=[];
 drawVisitors([v],v,20,segments,land,()=>{},(out,...segment)=>out.push(segment));
 const [x,y,z]=segments[10];
 Object.assign(f,{x,y,z,len:.004,rank:0,visibility:1,swimFromX:x,swimFromY:y,swimFromZ:z});
 sim.step(.001,land,null,null,e);
 assert.equal(v.captures,1);
 assert.equal(f.alive,false);
 assert.ok(!sim.agents.includes(f));
 assert.equal(sim.carcasses.length,0);
});

test('baitfish sense a near miss, but only contact stings and repeated frames cost no extra energy',()=>{
 const {v,ctx,prey,ecology:e}=encounter('sea-nettle',.06);
 const x=prey.x;
 prey.energy=.8;
 prey.x+=.22;
 stepVisitors([v],.001,ctx);
 assert.ok(prey.jellyRisk>0 && prey.jellyRisk<1 && prey.jellyX>0);
 assert.equal(prey.stingUntil,undefined);
 close(prey.energy,.8);
 prey.x=x;
 stepVisitors([v],.001,ctx);
 const remaining=prey.energy;
 assert.ok(remaining<.8 && prey.alive && prey.stingUntil>ctx.time);
 stepVisitors([v],.001,ctx);
 close(prey.energy,remaining);
 ctx.time+=2;
 stepVisitors([v],.001,ctx);
 assert.ok(prey.energy<remaining);
 close(e.energyFlow.withdrawn,0);
});

test('sea nettles intercept smaller moon jellies once, with a gap before a new arrival',()=>{
 const {v,ctx,prey,ecology:e}=encounter('sea-nettle');
 const m={...encounter(moon).v,x:prey.x,y:prey.y,z:prey.z,size:.14,foodSector:next};
 const before=e.drifters[moon].adult;
 const group=[m,v];
 ctx.nearList=()=>group;
 resolveDrifterMeals(group,ctx);
 assert.equal(m.state,'drifting');
 m.size=.055;
 resolveDrifterMeals(group,ctx);
 assert.equal(m.state,'consumed');
 close((before-e.drifters[moon].adult)*.02,e.energyFlow.drifterPredation);
 assert.ok(e.energyFlow.drifterPredation>0);
 const copy=structuredClone(m);
 stepVisitors([copy],.1,ctx);
 assert.equal(copy.visibility,0);
 assert.equal(e.recordStranding(moon,m.stage,next,copy.presence),0);
 resolveDrifterMeals(group,ctx);
 assert.equal(e.energyFlow.captures,1);
 checkMeals(e);
 e.ecoHours=copy.consumedUntil;
 stepVisitors([copy],.1,ctx);
 assert.equal(copy.state,'drifting');
 assert.ok(copy.visibility>0);
});

test('a wild ghost crab approaches a stranded float, loses access on refloat and feeds on rebeaching',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=island();
 sim.spawnSector(0,land,'gulf');
 const sector=sim.sectorRecords.get(here);
 const crab=sim.agents.find(a=>a.speciesId==='ghost-crab');
 Object.assign(crab,{rank:0,alertStage:0,hunger:.85,energy:.35,satiation:.15,fatigue:0,fear:0});
 const v=encounter('portuguese-man-o-war').v;
 const {x,z}=crab;
 Object.assign(v,{x:x+.55,z,homeX:x+.55,homeZ:z});
 sector.visitors=[v];
 sim.agents=[crab];
 const sea={height:()=>land.height(x,z)-2};
 const step=()=>sim.step(.01,land,null,sea,e);
 step();
 assert.match(crab.stateLabel,/approaching stranded man/);
 assert.ok(crab.vx>0);
 v.x=crab.x;
 sea.height=()=>land.height(x,z)+1;
 step();
 assert.equal(v.state,'drifting');
 assert.doesNotMatch(crab.stateLabel,/man o/);
 close(e.energyFlow.drifterPredation,0);
 sea.height=()=>land.height(x,z)-2;
 step();
 assert.equal(v.state,'consumed');
 assert.match(crab.stateLabel,/scavenging stranded man/);
 assert.ok(e.energyFlow.drifterPredation>0 && crab.satiation>.15);
 assert.equal(e.consumeDrifter(v,crab),0);
 close(e.ghostCrabBudget.observed[v.speciesId+'.'+v.stage],e.energyFlow.drifterPredation);
 close(e.ghostCrabBalance(),0);
 checkMeals(e);
});

test('a surviving baitfish changes course and resumes normal swimming after the encounter',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=island();
 sim.spawnSector(0,land,'gulf');
 const sector=sim.sectorRecords.get(here);
 const v=sector.visitors.find(x=>x.speciesId===moon);
 const f=sim.agents.find(a=>a.speciesId==='baitfish');
 Object.assign(v,{rank:0,presence:1});
 sector.visitors=[v];
 sim.agents=[f];
 sim.step(.01,land,null,null,e);
 const segments=[];
 drawVisitors([v],v,20,segments,land,()=>{},(out,...segment)=>out.push(segment));
 const [x,y,z]=segments[10];
 Object.assign(f,{x,y,z,len:.06,rank:0,visibility:1,swimFromX:x,swimFromY:y,swimFromZ:z});
 sim.step(.001,land,null,null,e);
 assert.match(f.stateLabel,/sting/);
 const yaw=f.yaw;
 sector.visitors=[];
 for(let i=0;i<12;i++)sim.step(.015,land,null,null,e);
 assert.ok(Math.abs(f.yaw-yaw)>.001);
 for(let i=0;i<120;i++)sim.step(.015,land,null,null,e);
 assert.doesNotMatch(f.stateLabel,/sting|tentacles/);
 assert.ok(f.alive && f.speed>.25);
});

test('a hungry ghost crab changes pursuit when nearby hoppers become scarce',()=>{
 for(const scarce of [false,true]){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=island();
  sim.spawnSector(0,land,'gulf');
  const find=id=>sim.agents.find(a=>a.speciesId===id);
  const crab=find('ghost-crab'),hopper=find('beach-hopper'),mole=find('mole-crab');
  Object.assign(crab,{rank:0,alertStage:0,hunger:.85,energy:.35,satiation:.15,fatigue:0,fear:0});
  const {x,z}=crab;
  Object.assign(hopper,{rank:0,x:x+.55,z,airY:0});
  Object.assign(mole,{rank:0,x:x-.6,z});
  sim.agents=[crab,hopper,mole];
  sim.sectorRecords.get(here).visitors=[];
  if(scarce)e.transfer('beachHoppers',null,.93/PATCH_COUNT,0,undefined,here);
  sim.step(.01,land,null,{height:()=>land.height(x,z)-2},e);
  assert.ok(scarce?crab.vx<0:crab.vx>0,crab.stateLabel);
 }
});
