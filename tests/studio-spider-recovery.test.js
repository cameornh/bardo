import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';

const adult='dune.spiders',eggs='spiderBrood.eggs',young='spiderBrood.spiderlings';
const cricket='sand-field-cricket.adults',bee='dune.bees',next='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const census=e=>[eggs,young,adult,cricket,bee].map(k=>e.foodAt(k,site));
function setup(key=site){
 const e=world(2187,150);
 Object.assign(e.dunes,{spiders:0,mice:0,bees:0,seeds:0,fruit:0});
 e.insects['sand-field-cricket'].adults=0;
 for(const k of [site,next,'bay:0'])trackHabitat(e,adult,k);
 changeFood(e,adult,key,.6/PATCH_COUNT);
 e.startShoreBudget();
 return e;
}
function tick(e,light=0){
 advanceDunes(e,6,{season:{day:150},airTemperature:26,marineLight:light,windSpeed:3,
  overwashFlux:0,rainRecharge:.55},light?12:0);
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 close(e.shoreBalance().litterError);
 close(e.insectBalance('sand-field-cricket'));
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
test('recolonization needs a neighbouring adult, ground cover and accessible prey',()=>{
 const e=setup(next);
 tick(e);
 close(e.foodAt(adult,site));
 changeFood(e,cricket,site,1/PATCH_COUNT);
 e.startShoreBudget();
 const p=e.succession.patches[site];
 p.burial=2;
 tick(e);
 close(e.foodAt(adult,site));
 p.burial=0;
 const before=e.foodAt(adult,next);
 tick(e);
 assert.ok(e.foodAt(adult,site)>0 && e.foodAt(adult,next)<before);
 close(e.foodAt(adult,'bay:0'));
 close(e.duneBudgets.spiders.recruited);
 const isolated=world(2187,150);
 for(const k of [site,'gulf:-1',next])for(const stage of [adult,eggs,young])changeFood(isolated,stage,k,-5);
 isolated.startShoreBudget();
 advance(isolated,150,22,.25);
 close(isolated.foodAt(adult,site));
 close(isolated.duneBalance('spiders'));
});

test('local spiderlings survive adult loss, carried eggs require care, and bare sand limits recovery',t=>{
 const source=setup();
 changeFood(source,cricket,site,1/PATCH_COUNT);
 source.startShoreBudget();
 for(let i=0;i<120;i++)tick(source,i%4===1||i%4===2?1:0);
 const [carried,free]=census(source);
 assert.ok(carried>0 && free>0);
 source.spiderBrood.spiders=0;
 source.startShoreBudget();
 function trial(mode,save){
  let e=reload(source);
  if(mode==='hungry')e.insects['sand-field-cricket'].adults=0;
  e.startShoreBudget();
  const history=[];
  for(let i=0;i<160;i++){
   if(mode==='restored' && i===12)Object.assign(e.succession.patches[site],{pioneer:.22,foredune:.46,scrub:.2});
   if(mode==='bare'||(mode==='restored' && i<12))Object.assign(e.succession.patches[site],{pioneer:0,foredune:0,scrub:0});
   tick(e,i%4===1||i%4===2?1:0);
   history.push(census(e));
   if(save&&(i===8||i===100))e=reload(e);
  }
  return history;
 }
 const dry=trial('covered',false),bare=trial('bare',false),hungry=trial('hungry',false);
 assert.deepEqual(dry,trial('covered',true));
 assert.deepEqual(bare,trial('bare',true));
 assert.ok(dry[0][0]<carried*.01);
 const recovered=dry.at(-1)[2];
 assert.ok(recovered>0 && bare.at(-1)[2]<recovered*.1);
 close(hungry.at(-1)[2]);
 const restored=trial('restored',false).at(-1)[2];
 assert.ok(restored>bare.at(-1)[2] && restored<recovered);
 t.diagnostic(JSON.stringify({carried,free,recovered,restored,bare:bare.at(-1)[2]}));
});

test('only low blooms expose bees, while crickets sustain hunters after flower loss',t=>{
 function trial(low,bees,bugs){
  const e=setup();
  if(bees)changeFood(e,bee,site,.8/PATCH_COUNT);
  if(bugs)changeFood(e,cricket,site,.8/PATCH_COUNT);
  e.startShoreBudget();
  for(let i=0;i<120;i++){
   Object.assign(e.succession.patches[site]??e.succession.background,
    {pioneer:low?.25:0,foredune:low?.45:.7,scrub:.2});
   tick(e,i%4===1||i%4===2?1:0);
  }
  return e;
 }
 const high=trial(false,true,false),low=trial(true,true,false),bugs=trial(false,false,true);
 close(high.duneBudgets.bees.catches.spiders??0);
 assert.ok(low.duneBudgets.bees.catches.spiders>0 && low.dunes.spiders>high.dunes.spiders);
 assert.ok(bugs.duneBudgets.spiders.background[cricket]>0 && bugs.dunes.spiders>high.dunes.spiders);
 t.diagnostic(JSON.stringify([high,low,bugs].map(e=>e.dunes.spiders*PATCH_COUNT)));
});

test('a visible cricket catch funds eggs and survives a save without a second debit',()=>{
 let e=setup();
 changeFood(e,cricket,site,.8/PATCH_COUNT);
 e.startShoreBudget();
 const hunter={kind:'spiders',rank:0,x:0,z:0,y:1,bed:1,rest:0,vacantUntil:0,visits:0};
 const bug={kind:'sand-field-cricket',adult:true,present:true,x:.01,z:0,y:1.01,bed:1};
 const ctx={land:{climate:{solarHour:22,dayOfYear:150},height:()=>1},seaLevel:0,foodSector:site,bioHours:1};
 stepDuneSites([hunter],.01,{...ctx,ecology:e},[bug]);
 assert.equal(hunter.state,'feeding');
 assert.ok(!bug.present && e.foodAt(eggs,site)>0);
 const before=census(e);
 e=reload(e);
 stepDuneSites([{...hunter,rest:0}],.01,{...ctx,ecology:e},[{...bug,present:true}]);
 assert.deepEqual(census(e),before);
 tick(e);
});

test('older saves keep their adult stock without creating a brood',()=>{
 const e=setup();
 const old=e.snapshot(),before=e.foodAt(adult,site);
 delete old.spiderBrood;
 delete old.foodPatches[eggs];
 delete old.foodPatches[young];
 e.restore(old);
 close(e.foodAt(adult,site),before);
 close(e.spiderBrood.eggs);
 close(e.spiderBrood.spiderlings);
 tick(e);
});
