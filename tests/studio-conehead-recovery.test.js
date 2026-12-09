import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceInsects,stepInsects,chorus,canSing} from '../src/asset-studio/coastal-insects.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';

const kind='marsh-conehead',next='gulf:1',other='bay:0',plants='swaleFloraVigor';
const stages=['eggs','nymphs','adults'].map(k=>kind+'.'+k);
const night={dayOfYear:220,solarHour:23,airTemperature:27};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const stocks=(e,k=site)=>stages.map(p=>e.foodAt(p,k));
function setup(stage=0,k=site){
 const e=world(2187,220);
 Object.assign(e.insects[kind],{eggs:0,nymphs:0,adults:0});
 for(const p of stages)for(const key of [site,next,other])trackHabitat(e,p,key);
 changeFood(e,stages[stage],k,.8/PATCH_COUNT);
 e.cycles.swaleFloraVigor=.15;
 e.cycles.swaleSalinity=.12;
 e.startShoreBudget();
 return e;
}
function tick(e,day,pressure=1){
 advanceInsects(e,6,day,{airTemperature:27,duneActivity:{racerunners:pressure,tigerBeetles:pressure}});
 close(e.insectBalance(kind));
 close(e.duneHunterBalance('racerunners'));
 close(e.duneHunterBalance('tigerBeetles'));
 close(e.shoreBalance().litterError);
}
test('a stripped or saline swale cannot receive adult founders, and neighbouring eggs stay put',()=>{
 const e=setup(2,next);
 changeFood(e,plants,next,1/PATCH_COUNT);
 tick(e,220);
 close(stocks(e)[2]);
 changeFood(e,plants,site,1/PATCH_COUNT);
 changeFood(e,plants,other,1/PATCH_COUNT);
 changeFood(e,plants,'gulf:-1',1/PATCH_COUNT);
 e.cycles.swaleSalinity=.65;
 tick(e,220);
 close(stocks(e)[2]);
 e.cycles.swaleSalinity=.12;
 tick(e,50);
 close(stocks(e)[2]);
 const before=stocks(e,next)[2];
 tick(e,220);
 const arrived=stocks(e)[2];
 assert.ok(arrived>0 && stocks(e,next)[2]<before-arrived);
 close(stocks(e)[1]);
 close(stocks(e,'gulf:-1')[2]);
 for(const n of stocks(e,other))close(n);
 const isolated=world(2187,125);
 for(const p of stages)for(const k of ['gulf:-1',site,next])changeFood(isolated,p,k,-5);
 isolated.startShoreBudget();
 advance(isolated,125,0,12);
 for(const n of stocks(isolated))close(n);
 close(isolated.insectBalance(kind));
});

test('overwintered eggs recover through spring and summer across absences and reloads',t=>{
 const land=new Wetland(2187,night),sim=new CoastalFaunaSim(2187);
 sim.spawnSector(0,land);
 const sites=sim.sectorRecords.get(site).callSites.filter(a=>a.kind===kind).sort((a,b)=>a.rank-b.rank);
 function trial(restored,fresh,pressure,away=false){
  let e=setup();
  const history=[],singers=structuredClone(sites);
  let first=0;
  for(let day=1;day<=220;day++){
   if(day===105 && restored)changeFood(e,plants,site,1.2/PATCH_COUNT);
   e.cycles.swaleSalinity=day<fresh ? .65 : .12;
   for(let i=0;i<4;i++)tick(e,day,pressure);
   history.push(stocks(e));
   close(stocks(e,next)[0]);
   close(stocks(e,next)[1]);
   if(away && (day===90||day===170)){
    const copy=world();
    copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
    e=copy;
   }
   if(away && day<220)continue;
   // Sample a ten-second listening window. Newly molted adults climb
   // from the blade base before they can start a phrase.
   const ctx={land,ecology:e,foodSector:site,stimuli:{},seaLevel:0};
   for(let frame=0;frame<250;frame++){
    ctx.time=day*10+frame*.04;
    stepInsects(singers,.04,ctx);
   }
   const drive=chorus(e,{...night,dayOfYear:day},2,0,site)[kind];
   if(!first && singers.some(a=>canSing(a)&&drive>a.rank))first=day;
  }
  return {history,first,e,singers};
 }
 const bare=trial(false,105,0),salty=trial(true,221,0),late=trial(true,145,0);
 const fed=trial(true,105,0),hunted=trial(true,105,1),away=trial(true,105,0,true);
 assert.deepEqual(away.history,fed.history);
 const adults=x=>x.history.at(-1)[2];
 t.diagnostic(JSON.stringify([bare,salty,late,fed,hunted].map(x=>({first:x.first,adults:adults(x)}))));
 assert.ok(fed.history[70][0]>0);
 close(fed.history[70][1]);
 assert.ok(fed.history[120][1]>0);
 close(fed.history[120][2]);
 assert.ok(fed.first>171 && !bare.first && !salty.first);
 assert.ok(late.first>fed.first && hunted.first>fed.first);
 assert.deepEqual(away.singers.map(canSing),fed.singers.map(canSing));
 assert.ok(adults(fed)>adults(late) && adults(fed)>adults(hunted));
 assert.ok(hunted.e.insectBudgets[kind].background.tigerBeetles>0);
 const a=away.singers.find(canSing);
 assert.ok(a);
 assert.equal(chorus(away.e,night,2,0,other)[kind],0);
 assert.equal(chorus(away.e,{...night,solarHour:12},2,0,site)[kind],0);
 assert.equal(chorus(away.e,{...night,dayOfYear:340},2,0,site)[kind],0);
 sim.ecology=away.e;
 sim.sectorRecords.get(site).callSites=away.singers;
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
 const restored=copy.sectorRecords.get(site).callSites.find(b=>b.rank===a.rank);
 const heard=[],sound={view:{garden:{}},random:()=>0,callTimes:new WeakMap(),play:(...args)=>heard.push(args)};
 const listener=new Vector3(a.x,a.y+1,a.z);
 StudioSound.prototype.updateInsects.call(sound,copy,listener,1,2);
 assert.equal(heard[0]?.[1],restored);
 changeFood(copy.ecology,plants,site,-5);
 let stopped=false;
 sound.voices=[{caller:restored,stop(){stopped=true;}}];
 StudioSound.prototype.updateInsects.call(sound,copy,listener,30,2);
 assert.ok(stopped);
 assert.equal(heard.length,1);
});

test('stem height protects a perched adult while a low nymph is accessible',()=>{
 const open=setup(2),covered=setup(2);
 changeFood(covered,plants,site,1/PATCH_COUNT);
 for(const trial of [open,covered])tick(trial,220);
 assert.ok(open.insectBudgets[kind].background.racerunners>0);
 close(covered.insectBudgets[kind].background.racerunners);
 const e=world(2187,220),hunter={guild:'racerunners',energy:.3,satiation:.2};
 const a={kind,foodSector:site,bed:0,y:.65,rank:.1,adult:true,present:true};
 assert.equal(consumePrey(hunter,a,.01,{ecology:e}),false);
 const before=stocks(e);
 Object.assign(a,{adult:false,y:.065});
 assert.ok(consumePrey(hunter,a,.01,{ecology:e}));
 assert.ok(stocks(e)[1]<before[1]);
 close(stocks(e)[2],before[2]);
 close(e.insectBalance(kind));
});
