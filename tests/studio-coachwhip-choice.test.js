import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,coachwhipReady,pursuitCost} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {reserve} from '../src/asset-studio/coastal-food.js';

const site='gulf:0';
const live=()=>new CoastalEcologySim({naturalOrigins:true});
const warm={season:{day:170},airTemperature:26,sandTempC:30,marineLight:.35,windSpeed:3,
 rainRecharge:.6,overwashFlux:0,duneActivity:{racerunners:.85}};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-11,a+' vs '+b);
function balanced(e){
 for(const k of ['mice','snakes'])close(e.duneBalance(k));
 close(e.duneHunterBalance('racerunners'));
 close(e.shoreBalance().litterError);
}

function census(hour,mice=true,lizards=true,duration=.25){
 const e=live();
 if(!mice)e.dunes.mice=0;
 if(!lizards)e.guilds.racerunners=reserve('racerunners');
 e.startShoreBudget();
 advanceDunes(e,.25,warm,hour,duration);
 balanced(e);
 const meals=e.duneBudgets.snakes.background;
 return {mouse:meals['dune.mice']??0,lizard:meals.racerunners??0};
}

test('the shared search agrees with pursuit costs sampled across equal visible ground',()=>{
 // Stratify squared radii to give equal area. The smaller meal must be
 // nearer, but both prey should win some encounters.
 let runners=0;
 for(let i=0;i<100;i++)for(let j=0;j<100;j++){
  if(pursuitCost(Math.sqrt(i+.5),true)<pursuitCost(Math.sqrt(j+.5),false))runners++;
 }
 const both=census(6.5),mouse=census(6.5,true,false),lizard=census(6.5,false,true);
 const missedMice=mouse.mouse-both.mouse,missedRunners=2*(lizard.lizard-both.lizard);
 assert.ok(missedMice>0&&missedRunners>0);
 close(missedMice/(missedMice+missedRunners),runners/10000);
 assert.equal(census(12).mouse,0);
 assert.deepEqual(census(12),census(12,false));
 assert.deepEqual(census(23),{mouse:0,lizard:0});
 // One of two hours is shared. Match the mouse-only control to the
 // same two hours because the mice themselves gain tissue while active.
 const mixed=census(7,true,true,2),alone=census(7,true,false,2);
 close(mixed.mouse/alone.mouse,both.mouse/mouse.mouse);
 close(mixed.lizard,lizard.lizard-(alone.mouse-mixed.mouse)*7/2);
 assert.ok(mixed.lizard>both.lizard&&mixed.lizard<lizard.lizard);
});

function encounter(mx,lx,overrides={}){
 const eco=live();
 const base={z:0,bed:1,y:1,rank:0,yaw:0,phase:0,homeZ:0,visits:0,rest:0,vacantUntil:0,sizeScale:1};
 const snake={...base,id:1,kind:'snakes',x:0,homeX:0,size:1.1};
 const mouse={...base,id:2,kind:'mice',x:mx,homeX:mx,size:.09};
 const runner={id:3,alive:true,guild:'racerunners',speciesId:'racerunner',len:.15,emerged:true,
  foodSector:site,activity:1,bedY:1,x:lx,y:1.019,z:0,yaw:0,...overrides};
 const land={height:()=>1,climate:{solarHour:6.5,airTemperature:26,dayOfYear:170}};
 stepDuneSites([snake,mouse],1/60,{ecology:eco,time:1,bioHours:1,land,seaLevel:0,foodSector:site,
  habitatTravel:true,drivenSpines:true,runners:[runner]});
 return {eco,runner,mouse,snake};
}

test('an exposed larger meal can beat a closer one, but a short intercept or shelter changes the choice',()=>{
 assert.equal(encounter(.9,.65).snake.attention.id,2);
 assert.equal(encounter(.9,.35).snake.attention.id,3);
 assert.equal(encounter(.9,.35,{state:'sheltered'}).snake.attention.id,2);
 const {eco,runner}=encounter(.06,.05);
 assert.ok(runner.alive);
 const paid=eco.duneBudgets.snakes.observed['dune.mice'];
 assert.ok(paid>0&&!coachwhipReady(eco,site));
 assert.equal(eco.duneBudgets.snakes.observed.racerunners,undefined);
 const other=live();
 other.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 for(const e of [eco,other]){
  for(let h=0;h<8;h++)advanceDunes(e,1,warm,7+h);
  close(e.energyFlow.replacedFeeding,paid);
  balanced(e);
 }
 assert.deepEqual(eco.duneBudgets,other.duneBudgets);
});
