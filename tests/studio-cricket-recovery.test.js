import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceInsects,stepInsects,chorus,canSing} from '../src/asset-studio/coastal-insects.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const kind='sand-field-cricket',next='gulf:1',other='bay:0';
const stages=['eggs','nymphs','adults'].map(k=>kind+'.'+k);
const night={dayOfYear:220,solarHour:23,airTemperature:27};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const stocks=(e,k)=>stages.map(p=>e.foodAt(p,k));
function setup(stage=0,k=site){
 const e=world(2187,220);
 Object.assign(e.insects[kind],{eggs:0,nymphs:0,adults:0});
 for(const p of stages)for(const key of [site,next,other])trackHabitat(e,p,key);
 changeFood(e,stages[stage],k,.8/PATCH_COUNT);
 e.startShoreBudget();
 return e;
}
function tick(e,level=0,pressure=1,hours=6){
 advanceInsects(e,hours,220,{airTemperature:27,tide:{effectiveDatumM:level},
  duneActivity:{racerunners:pressure,tigerBeetles:pressure}});
 close(e.insectBalance(kind));
 close(e.duneHunterBalance('racerunners'));
 close(e.duneHunterBalance('tigerBeetles'));
}
test('adult immigration debits a neighbour and cannot carry a new generation across two boundaries',()=>{
 const e=setup(2,next);
 tick(e,3);
 close(stocks(e,site)[2]);
 const before=stocks(e,next)[2];
 tick(e);
 const arrived=stocks(e,site)[2];
 assert.ok(arrived>0 && stocks(e,next)[2]<before-arrived);
 close(stocks(e,'gulf:-1')[2]);
 for(const n of stocks(e,other))close(n);
 // Even an intact regional background cannot move eggs into a vacant patch.
 const isolated=world(2187,220);
 for(const p of stages)for(const k of ['gulf:-1',site,next])changeFood(isolated,p,k,-5);
 isolated.startShoreBudget();
 // The production solver takes quarter-hour steps. The two outer donors
 // can supply the neighbours on step one and reach the centre on step two.
 advance(isolated,220,0,.25);
 assert.ok(stocks(isolated,next)[2]>0);
 for(const n of stocks(isolated,site))close(n);
 advance(isolated,220,.25,.25);
 assert.ok(stocks(isolated,site)[2]>0);
 close(stocks(isolated,site)[1]);
 close(isolated.insectBalance(kind));
});

test('inundation interrupts recruitment and recycles losses without moving the eggs',()=>{
 const e=setup(),dry=setup();
 for(let i=0;i<4;i++){tick(e,3);tick(dry);}
 assert.ok(stocks(e,site)[0]<stocks(dry,site)[0]);
 close(stocks(e,site)[1]);
 assert.ok(stocks(dry,site)[1]>0);
 tick(e);
 assert.ok(stocks(e,site)[1]>0);
 close(stocks(e,next)[0]);
 close(stocks(e,next)[1]);
 assert.ok(e.insectBudgets[kind].mortality>dry.insectBudgets[kind].mortality);
 close(e.shoreBalance().litterError);
});

test('litter and predation shape the return of calling adults across absences and saves',t=>{
 const land=new Wetland(2187,night),sim=new CoastalFaunaSim(2187);
 sim.spawnSector(0,land);
 const sites=sim.sectorRecords.get(site).callSites.filter(a=>a.kind===kind).sort((a,b)=>a.rank-b.rank);
 const a=sites[0];
 assert.ok(a);
 function trial(restore,pressure,away){
  let e=setup();
  e.cycles.duneFloraVigor=.15;
  e.cycles.detritusPool=.05;
  e.startShoreBudget();
  const history=[];
  let first=0;
  for(let i=1;i<=360;i++){
   if(i===41 && restore){
    e.cycles.detritusPool+=1.65;
    e.shoreBudget.plantLitter+=1.65;
   }
   tick(e,i<=4?3:0,pressure);
   close(e.shoreBalance().litterError);
   history.push(stocks(e,site));
   if(away && (i===30||i===180)){
    const copy=world();
    copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
    e=copy;
   }
   if(away && i<360)continue;
   stepInsects(sites,.01,{land,ecology:e,foodSector:site,stimuli:{},time:i,seaLevel:i<=4?3:0});
   if(!first && canSing(a) && chorus(e,night,2,0,site)[kind]>a.rank)first=i/4;
  }
  return {history,first,e};
 }
 const bare=trial(false,0,false),fed=trial(true,0,false),hunted=trial(true,1,false);
 const away=trial(true,0,true);
 assert.deepEqual(away.history,fed.history);
 const adults=x=>x.history.at(-1)[2];
 t.diagnostic(JSON.stringify([bare,fed,hunted].map(x=>({first:x.first,adults:adults(x)}))));
 assert.ok(adults(fed)>adults(hunted) && adults(hunted)>adults(bare));
 assert.ok(fed.first>10 && !bare.first);
 assert.ok(canSing(a));
 assert.equal(chorus(away.e,night,2,0,other)[kind],0);
 assert.ok(chorus(away.e,night,2,0,site)[kind]>a.rank);
 sim.ecology=away.e;
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
 const restored=copy.sectorRecords.get(site).callSites.find(b=>b.kind===kind && b.rank===a.rank);
 assert.ok(canSing(restored));
 assert.deepEqual(stocks(copy.ecology,site),stocks(away.e,site));
 const heard=[],sound={view:{garden:{}},random:()=>0,callTimes:new WeakMap(),play:(...args)=>heard.push(args)};
 const listener=new Vector3(a.x,a.y+1,a.z);
 StudioSound.prototype.updateInsects.call(sound,copy,listener,1,2);
 assert.equal(heard[0]?.[1],restored);
 stepInsects([a],.01,{land,ecology:away.e,foodSector:site,stimuli:{},time:361,seaLevel:a.bed+.1});
 assert.equal(canSing(a),false);
});
