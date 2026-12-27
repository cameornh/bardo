import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {changeFood,reserve} from '../src/asset-studio/coastal-food.js';
import {coachwhipReady,advanceDunes,duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {nestResiduals} from '../src/asset-studio/coastal-nest-audit.js';
import {preyTransferError} from '../src/asset-studio/coastal-meal-audit.js';

const site='gulf:0',next='gulf:1';
const live=()=>new CoastalEcologySim({naturalOrigins:true});
const noon={season:{day:170},airTemperature:26,sandTempC:31,solarHour:12,marineLight:.8,
 windSpeed:3,rainRecharge:.6,overwashFlux:0,duneActivity:{racerunners:.85}};
const close=(value,expected=0)=>assert.ok(Math.abs(value-expected)<1e-11,value+' vs '+expected);
function copy(e){
 const other=live();
 other.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return other;
}
function balanced(e){
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 for(const name of ['bees','mice','snakes','spiders']){
  for(const value of Object.values(nestResiduals(e,name)))close(value);
 }
 close(e.duneHunterBalance('racerunners'));
 close(preyTransferError(e,'racerunners',e.duneHunterBudgets.racerunners));
 close(e.shoreBalance().litterError);
}
// Closed dune step, including lizards, crickets and material exported
// after the local litter pool fills. Development moves existing tissue.
function stock(e){
 const d=e.dunes,c=e.cycles;
 return d.nectar*.004+d.fruit*.02+d.seeds*.03+d.bees*.004+d.mice*.015+d.spiders*.003+
  d.snakes*.005+c.duneFloraVigor+c.detritusPool+e.guilds.racerunners+
  e.insects['sand-field-cricket'].adults*.025+e.energyFlow.stageExported+
  Object.values(e.duneBudgets).reduce((s,b)=>s+b.respiration,0);
}

test('successful visits draw finite provisions from the local flowers and pay for fruit separately',()=>{
 for(const green of [1,.150001,.15]){
  const e=live();
  e.cycles.duneFloraVigor=green;
  e.startShoreBudget();
  const opening=stock(e);
  const meal=duneMeal(e,site,'bees',150);
  assert.ok(meal>0);
  const {bees,fruit}=e.duneBudgets;
  const pollen=bees.observed.duneFloraVigor??0;
  assert.equal(pollen>0,green>.15);
  assert.ok(pollen<=meal && e.beeNest.provisions>0);
  close(green-e.cycles.duneFloraVigor,pollen+fruit.allocated);
  close(e.foodAt('duneFloraVigor',next),green);
  assert.equal(duneMeal(e,site,'bees',150),0);
  close(stock(e),opening);
  balanced(e);
  const saved=copy(e);
  for(const sim of [e,saved]){
   advanceDunes(sim,1,noon);
   close(stock(sim),opening);
   balanced(sim);
  }
  assert.deepEqual(e.beeNest,saved.beeNest);
 }
});

test('short days retain provisioned larvae in standing stems through leaf loss. Burial removes them',()=>{
 const e=live();
 e.dunes.bees=0;
 e.beeNest.provisions=.13;
 e.cycles.duneFloraVigor=.15;
 e.startShoreBudget();
 const buried=copy(e),flooded=copy(e);
 buried.succession.background.burial=2;
 for(const sim of [e,buried,flooded]){
  const winter={...noon,season:{day:8},overwashFlux:.08,tide:{effectiveDatumM:sim===flooded?3:.2}};
  for(let i=0;i<90;i++)advanceDunes(sim,6,winter);
  close(sim.beeNest.bees);
  close(sim.beeNest.pupae);
  balanced(sim);
 }
 assert.ok(e.beeNest.provisions>.12&&flooded.beeNest.provisions<e.beeNest.provisions*.4);
 close(buried.dunes.bees);
 const chilled=copy(e);
 for(let i=0;i<120;i++){
  advanceDunes(e,6,noon);
  advanceDunes(chilled,6,{...noon,airTemperature:8});
  advanceDunes(buried,6,noon);
 }
 assert.ok(e.beeNest.bees>0);
 close(chilled.beeNest.bees);
 close(buried.dunes.bees);
 for(const sim of [e,buried,chilled])balanced(sim);
});

test('a daytime hunt can fund clutches without mice only while prey is accessible',()=>{
 for(const mode of ['warm','cold','hot','dark','absent','overflow','no hunter']){
  const e=live();
  e.dunes.mice=0;
  if(mode==='no hunter')e.dunes.snakes=0;
  if(mode==='absent')e.guilds.racerunners=reserve('racerunners');
  if(mode==='overflow')e.cycles.detritusPool=3.2;
  e.startShoreBudget();
  const f={...noon};
  if(mode==='cold')f.airTemperature=16;
  if(mode==='hot')f.sandTempC=48;
  if(mode==='dark')f.solarHour=1;
  const before=stock(e),prey=e.guilds.racerunners;
  for(let i=0;i<32;i++)advanceDunes(e,3,f);
  const meal=e.duneBudgets.snakes.background.racerunners??0;
  close(prey-e.guilds.racerunners,meal);
  assert.equal(meal>0,mode==='warm'||mode==='overflow');
  assert.equal(e.coachwhipNest.eggs>0,meal>0);
  if(mode==='overflow')assert.ok(e.duneHunterBudgets.racerunners.audit.rows.snakes.overflow>0);
  if(mode==='no hunter')close(e.dunes.snakes);
  close(stock(e),before);
  balanced(e);
 }
});

test('a visible lizard can see a hunting coachwhip, flee, shelter or be intercepted by its head',()=>{
 const e=live();
 const hunt=(eco,x,runner={},wall=false)=>{
  const snake={kind:'snakes',size:1.1,sizeScale:1,x:0,y:1,z:0,bed:1,yaw:0,phase:0,
   visits:0,rest:0,rank:0,homeX:0,homeZ:0,vacantUntil:0};
  const prey={id:2,guild:'racerunners',speciesId:'racerunner',len:.15,x,y:1.019,z:0,bedY:1,yaw:0,
   alive:true,emerged:true,activity:1,foodSector:site,...runner};
  const land={climate:{solarHour:12,dayOfYear:170,airTemperature:26},
   height:u=>wall&&u>.15&&u<.45?2:1};
  stepDuneSites([snake],1/60,{land,ecology:eco,foodSector:site,seaLevel:0,time:1,bioHours:1,
   habitatTravel:true,drivenSpines:true,runners:[prey]});
  return {snake,prey};
 };
 assert.equal(hunt(e,.6,{},true).snake.state,'searching');
 const {snake,prey}=hunt(e,.6);
 assert.equal(snake.state,'stalking');
 assert.equal(prey.attention.kind,'predator');
 assert.ok(prey.releaseAlarm);
 for(const check of [{state:'sheltered'},{carried:true},{foodSector:next},{alive:false},{activity:.12},{y:2}]){
  assert.equal(hunt(e,.05,check).snake.state,'searching');
 }
 const previous=e.foodAt('racerunners',next),before=stock(e);
 assert.equal(hunt(e,.05).prey.deathCause,'predation');
 const eaten=e.duneBudgets.snakes.observed.racerunners;
 assert.ok(eaten>0&&e.coachwhipNest.eggs>0);
 close(previous,e.foodAt('racerunners',next));
 close(eaten,e.duneHunterBudgets.racerunners.predators.snakes);
 balanced(e);
 const saved=copy(e);
 for(const sim of [e,saved]){
  assert.equal(hunt(sim,.05).prey.alive,true);
  assert.equal(duneMeal(sim,site,'snakes',170),0);
  assert.ok(!coachwhipReady(sim,site)&&coachwhipReady(sim,next));
  for(let i=0;i<32;i++)advanceDunes(sim,.25,noon);
  assert.ok(coachwhipReady(sim,site));
  close(sim.energyFlow.replacedFeeding,eaten);
  close(stock(sim),before);
  balanced(sim);
 }
 assert.deepEqual(e.duneBudgets,saved.duneBudgets);
 changeFood(e,'racerunners',site,-10);
 assert.equal(hunt(e,.05).prey.alive,true);
});

test('available flowers and prey alone cannot repopulate a dune with no adults or surviving brood',()=>{
 const e=live();
 e.dunes.bees=e.dunes.snakes=0;
 e.startShoreBudget();
 const opening=stock(e);
 for(let i=0;i<96;i++)advanceDunes(e,3,noon);
 assert.ok(e.dunes.nectar>0&&e.guilds.racerunners>reserve('racerunners'));
 close(e.dunes.bees);
 close(e.dunes.snakes);
 close(stock(e),opening);
 balanced(e);
});

test('removing shelter exposes mice during the shared foraging window, never at noon',()=>{
 const e=live();
 e.guilds.racerunners=reserve('racerunners');
 e.startShoreBudget();
 const exposed=copy(e),later=copy(e);
 exposed.succession.background.burial=2;
 for(const sim of [e,exposed,later]){
  const opening=stock(sim);
  advanceDunes(sim,.25,noon,sim===later?12:6.5);
  close(stock(sim),opening);
  balanced(sim);
 }
 const eaten=sim=>sim.duneBudgets.snakes.background['dune.mice']??0;
 assert.ok(eaten(exposed)>eaten(e)&&eaten(e)>0);
 close(eaten(later));
});
