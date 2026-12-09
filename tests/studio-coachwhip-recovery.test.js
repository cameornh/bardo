import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceDunes,coachwhipReady} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';

const adult='dune.snakes',egg='coachwhipNest.eggs',young='coachwhipNest.young';
const prey='dune.mice',next='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const census=e=>[egg,young,adult,prey].map(k=>e.foodAt(k,site));
function setup(key=site){
 const e=world(2187,160);
 Object.assign(e.dunes,{snakes:0,mice:0,seeds:0,fruit:0});
 e.insects['sand-field-cricket'].adults=0;
 for(const k of [site,next,'bay:0'])trackHabitat(e,adult,k);
 changeFood(e,adult,key,.4/PATCH_COUNT);
 e.startShoreBudget();
 return e;
}
function tick(e,day=160,hour=9,temp=26){
 advanceDunes(e,6,{season:{day},airTemperature:temp,marineLight:hour>6&&hour<19?1:0,
  windSpeed:3,overwashFlux:0,rainRecharge:.55},hour);
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 close(e.shoreBalance().litterError);
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}

test('warm daylight dispersal requires nearby adults, mice and shelter',()=>{
 const e=setup(next);
 tick(e);
 close(e.foodAt(adult,site));
 changeFood(e,prey,site,.9/PATCH_COUNT);
 e.startShoreBudget();
 tick(e,160,3);
 tick(e,160,9,12);
 const p=e.succession.patches[site];
 p.burial=2;
 tick(e);
 close(e.foodAt(adult,site));
 p.burial=0;
 const before=e.foodAt(adult,next);
 tick(e);
 assert.ok(e.foodAt(adult,site)>0 && e.foodAt(adult,next)<before);
 close(e.foodAt(adult,'bay:0'));
 close(e.duneBudgets.snakes.recruited);
 const isolated=world(2187,160);
 for(const k of [site,'gulf:-1',next])for(const stage of [adult,egg,young])changeFood(isolated,stage,k,-5);
 isolated.startShoreBudget();
 advance(isolated,160,9,.25);
 close(isolated.foodAt(adult,site));
 close(isolated.duneBalance('snakes'));
});

test('summer clutches survive adult removal and need prey and refuge to recruit',t=>{
 const source=setup();
 changeFood(source,prey,site,1.2/PATCH_COUNT);
 source.startShoreBudget();
 for(let i=0;i<160;i++)tick(source,160+Math.floor(i/4),3+6*(i%4));
 const laid=source.foodAt(egg,site);
 assert.ok(laid>0);
 close(source.foodAt(young,site));
 source.coachwhipNest.snakes=0;
 source.startShoreBudget();
 function run(mode,save=false){
  let e=reload(source);
  if(mode==='empty')e.dunes.mice=0;
  if(mode==='removed')e.dunes.snakes=0;
  e.startShoreBudget();
  const history=[];
  for(let i=0;i<400;i++){
   if(mode==='bare'||(mode==='restored'&&i<40))e.succession.patches[site].burial=2;
   if(mode==='restored'&&i===40)e.succession.patches[site].burial=0;
   tick(e,200+Math.floor(i/4),3+6*(i%4));
   history.push(census(e));
   if(save&&(i===21||i===167))e=reload(e);
  }
  return history;
 }
 const control=run('covered'),bare=run('bare'),restored=run('restored'),empty=run('empty');
 assert.deepEqual(control,run('covered',true));
 assert.deepEqual(restored,run('restored',true));
 assert.ok(control[100][1]>0 && control.at(-1)[2]>restored.at(-1)[2] && restored.at(-1)[2]>0);
 for(const trial of [bare,empty,run('removed')])for(const row of trial)close(row[2]);
 t.diagnostic(JSON.stringify({laid,covered:control.at(-1),restored:restored.at(-1),bare:bare.at(-1)}));
});

test('one visible hunt funds eggs in summer only and remains paid across a save',()=>{
 for(const day of [90,170]){
  let e=setup();
  changeFood(e,prey,site,.8/PATCH_COUNT);
  e.startShoreBudget();
  const hunt=()=>{
   const pair=['snakes','mice'].map(kind=>({kind,x:0,z:0,homeX:0,homeZ:0,
    bed:1,y:1,rank:0,phase:0,yaw:0,visits:0,rest:0,vacantUntil:0}));
   stepDuneSites(pair,.01,{ecology:e,land:{climate:{solarHour:6.5,dayOfYear:day,airTemperature:26},
    height:()=>1},seaLevel:0,foodSector:site,bioHours:1});
   return pair[1].present;
  };
  assert.equal(hunt(),false);
  assert.ok(e.energyFlow.snakeMeals>0);
  assert.equal(e.foodAt(egg,site)>0,day===170);
  const before=census(e);
  e=reload(e);
  assert.equal(coachwhipReady(e,site),false);
  assert.equal(hunt(),true);
  assert.deepEqual(census(e),before);
  tick(e,day);
  assert.ok(e.energyFlow.replacedFeeding>0);
 }
});

test('older saves retain independent hunters without inventing offspring',()=>{
 const e=setup(),before=e.foodAt(adult,site),old=e.snapshot();
 delete old.coachwhipNest;
 delete old.foodPatches[egg];
 delete old.foodPatches[young];
 e.restore(old);
 close(e.foodAt(adult,site),before);
 close(e.coachwhipNest.eggs);
 close(e.coachwhipNest.young);
 tick(e);
});
