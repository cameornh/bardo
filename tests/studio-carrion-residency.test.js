import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';
import {carrionBins} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {addRemains,advanceRemains,prioritizeRemains,takeBite} from '../src/asset-studio/coastal-carrion.js';

const site='gulf:0',other='bay:4';
const guilds=['hermitCrabs','beachHoppers','laughingGulls','kelpFlies','ghostCrabs'];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`);
function setup(){
 const sim=new CoastalFaunaSim(788);
 sim.land=new Wetland(788);
 sim.ecology=world(788,145);
 return sim;
}
function save(sim){
 const copy=setup();
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),copy.land,copy.ecology);
 return copy;
}
function death(sim,foodSector=site,guild='ghostCrabs',request=.6){
 const nutrition=sim.ecology.recordDeath(guild,'age',true,foodSector,request);
 assert.ok(nutrition>0);
 const car={foodSector,nutrition:request,unitMass:.008*nutrition/request,ttl:120};
 addRemains(sim,car);
 return car;
}
function balance(sim){
 const e=sim.ecology,f=e.energyFlow;
 for(const v of Object.values(residuals(e)))close(v,0);
 close(f.withdrawn,f.assimilated+f.exported+f.recycled+f.carrion);
 close(f.carrion,[...sim.carcasses,...sim.hiddenRemains].reduce((s,c)=>s+c.nutrition*c.unitMass,0));
}
test('a small bird funds competing bites only once, including after a mid-meal reload',()=>{
 let sim=setup(),car=death(sim,site,'laughingGulls');
 assert.ok(car.unitMass<.008);
 const first=takeBite(sim.ecology,car,'ghostCrabs',1);
 assert.ok(first>0);
 advanceRemains(sim,.4,0);
 sim=save(sim);
 car=sim.carcasses[0];
 close(takeBite(sim.ecology,car,'ghostCrabs',1),0);
 assert.ok(takeBite(sim.ecology,car,'hermitCrabs',1)>0);
 advanceRemains(sim,.6,.08);
 close(car.ttl,119);
 close(sim.ecology.ghostCrabBudget.observed.carrion,first*car.unitMass);
 balance(sim);
 advanceRemains(sim,0,15);
 close(car.nutrition,0);
 close(takeBite(sim.ecology,car,'ghostCrabs',1),0);
 balance(sim);
});

test('visible, occasional and absent scavengers share the same local food and decay schedule',t=>{
 function run(period){
  const sim=setup(),e=sim.ecology;
  death(sim);death(sim,other,'laughingGulls');
  const before=e.energyFlow.carrion;
  for(let i=0;i<120;i++){
   if(period && i%period===0)for(const car of sim.carcasses)for(const guild of guilds)takeBite(e,car,guild,.01);
   advanceRemains(sim,1,.08);
   if(i%5===4)advance(e,145,i*.08,.4);
   balance(sim);
  }
  assert.equal(sim.carcasses.length,0);
  const eaten=[e.ghostCrabBudget.observed.carrion,e.hopperBudget.scavenged,e.seabirdBudgets.laughingGulls.observed.carrion,
   e.flierBudgets.kelpFlies.observed.carrion,e.shoreCrabBudgets.hermitCrabs.observed.carrion];
  assert.ok(eaten.every(x=>x>0));
  t.diagnostic(`visit interval ${period}, scavenged fraction ${eaten.reduce((a,b)=>a+b,0)/before}`);
  const b=e.carrionBudget;
  assert.ok(b.input>0 && b.eaten>0);
  return [...eaten,b.input,b.eaten,b.expired,b.decayed,e.cycles.detritusPool,
   ...[site,other].flatMap(k=>[...guilds,...carrionBins].map(g=>e.foodAt(g,k)))];
 }
 const absent=run(0);
 for(const period of [8,1])run(period).forEach((x,i)=>close(x,absent[i]));
});

test('hidden remains age, reload, return to view and settle at expiry even without consumers',()=>{
 let sim=setup();
 for(let i=0;i<24;i++)death(sim,other,'laughingGulls');
 death(sim);
 assert.equal(sim.carcasses.length,24);
 assert.equal(sim.hiddenRemains.length,1);
 advanceRemains(sim,2,.16);
 assert.ok(sim.hiddenRemains[0].nutrition<.6-.008);
 sim=save(sim);
 sim.loadedSectors.add(site);
 prioritizeRemains(sim);
 const local=sim.carcasses.find(c=>c.foodSector===site);
 close(local.ttl,118);
 balance(sim);
 advanceRemains(sim,0,10);
 assert.equal(sim.carcasses.length+sim.hiddenRemains.length,0);
 balance(sim);
 const empty=setup(),car=death(empty,site,'laughingGulls',.8);
 for(const g of guilds)empty.ecology.guilds[g]=.02;
 const f=empty.ecology.energyFlow,stock=f.carrion,waste=f.recycled;
 advanceRemains(empty,119,0);
 close(car.nutrition,.8-119*.004);
 advanceRemains(empty,1,0);
 close(f.recycled-waste,stock);
 close(f.carrion,0);
});

test('a mass loss stays bounded without orphaning tissue',()=>{
 const sim=setup();
 sim.loadedSectors.add('gulf:0');
 sim.loadedSectors.add('gulf:129');
 const deaths=Array.from({length:130},(_,i)=>death(sim,'gulf:'+i,'laughingGulls'));
 assert.ok(deaths.slice(0,10).every(c=>c.nutrition===0));
 assert.ok(deaths.slice(10).every(c=>c.nutrition>0));
 assert.ok(sim.carcasses.includes(deaths[129]));
 assert.equal(sim.carcasses.length,24);
 assert.equal(sim.hiddenRemains.length,96);
 balance(sim);
 advanceRemains(sim,0,12);
 balance(sim);
 close(sim.ecology.energyFlow.carrion,0);
});

test('flooding takes only unpaid tissue, including hidden remains, once',()=>{
 const sim=setup(),e=sim.ecology;
 sim.land={height:x=>x===0?.15:1.2};
 const low=Object.assign(death(sim),{x:0,z:0});
 for(let i=0;i<23;i++)Object.assign(death(sim,other),{x:1,z:0});
 const hidden=Object.assign(death(sim),{x:0,z:1});
 assert.ok(sim.hiddenRemains.includes(hidden));
 assert.ok(takeBite(e,low,'ghostCrabs',1)>0);
 advanceRemains(sim,4,.32,.1);
 const rest=low.nutrition*low.unitMass+hidden.nutrition*hidden.unitMass;
 const bed=e.resources.sedimentFood,remote=e.foodAt('sedimentFood',other);
 advanceRemains(sim,0,0,.2);
 close(e.energyFlow.washedCarrion,rest);
 close(e.resources.sedimentFood-bed,rest);
 close(e.foodAt('sedimentFood',other),remote);
 assert.equal(sim.carcasses.length,23);
 for(const car of [low,hidden])close(takeBite(e,car,'ghostCrabs',1),0);
 for(const level of [.1,.2,.2])advanceRemains(sim,0,0,level);
 close(e.energyFlow.washedCarrion,rest);
 balance(sim);
});

test('a storm between visits survives reload and settles earlier meals first',()=>{
 let sim=setup();
 sim.spawnSector(0,sim.land);
 const {x,z}=sim.agents.find(a=>sim.land.height(a.x,a.z)>.55 && sim.land.height(a.x,a.z)<.9);
 Object.assign(death(sim),{x,z});
 sim.ensureSectorsAround(1500,1500);
 assert.ok(sim.archive.has(site) && !sim.loadedSectors.has(site));
 const opening=sim.ecology.energyFlow.carrion;
 advance(sim.ecology,152,0,1);
 advance(sim.ecology,152,1,1,true);
 advance(sim.ecology,152,2,1);
 assert.ok(sim.ecology.tide.effectiveDatumM<sim.land.height(x,z));
 sim=save(sim);
 advanceRemains(sim,0,3);
 const f=sim.ecology.energyFlow;
 assert.ok(f.washedCarrion>0 && f.washedCarrion<opening);
 assert.ok(sim.ecology.hopperBudget.scavenged>0);
 assert.equal(sim.carcasses.length,0);
 assert.equal(sim.ecology.carrionBudget.peaks.length,0);
 balance(sim);
});
