import test from 'node:test';
import assert from 'node:assert/strict';
import {startBaitfish} from '../src/asset-studio/coastal-baitfish.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {world,site} from '../tools/coastal-recovery.mjs';
import {advanceMigration,passages,schoolShare} from '../src/asset-studio/coastal-migration.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {stepVisitors,stepMackerel} from '../src/asset-studio/gulf-visitors.js';

const summer={season:{day:155},waterTempC:26},near='gulf:1',far='gulf:8';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function setup(prey){
 const e=world(2187,155);
 for(const key of [site,near,far,'bay:0'])trackHabitat(e,prey,key);
 changeFood(e,prey,site,-1);
 e.startShoreBudget();
 e.baitfishBudget=startBaitfish(e,e.baitfishBudget.shelf,e.baitfishBudget.eggs);
 return e;
}
function check(e){
 for(const c of Object.values(e.migration)){
  close(c.imports+c.meals,c.mass+c.waste+c.exports);
  if(!c.mass)continue;
  const weights=Object.values(c.schools??{});
  close(weights.reduce((a,b)=>a+b,0)+(PATCH_COUNT-weights.length)*(c.pooled??1),PATCH_COUNT);
  assert.ok(weights.every(x=>x>=0));
 }
 close(e.molluskBalance('bayScallops'));
 close(e.baitfishBalance().fish);
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function encounter(e,id){
 const ray=id==='cownose-ray';
 const v={speciesId:id,guild:id,x:4,z:0,y:-1,homeX:4,homeZ:0,route:0,phase:0,
  size:ray?.52:.26,yaw:0,visibility:1,presence:1,rank:0};
 const prey={guild:passages[id].prey,foodSector:site,x:ray?4.45:4,y:ray?-2.95:-1,z:0,alive:true};
 const ctx={ecology:e,land:{height:()=>-3},time:1,seaLevel:0,scallops:[prey],fishNeighborhood:{closestBait:()=>prey}};
 if(ray){
  // Place a fixed scallop on the ray's school route and allow a full dive.
  v.homeX-=7*INLAND_DIR_X;
  v.homeZ-=7*INLAND_DIR_Z;
  for(let i=0;i<30 && prey.alive;i++){
   ctx.time+=.05;
   stepVisitors([v],.05,ctx);
  }
 }
 else stepMackerel([v],.01,ctx);
 return !prey.alive;
}

for(const [id,{prey,typical}] of Object.entries(passages)){
 test(id+' shifts feeding to neighbours and returns within the same passage',t=>{
  function trial(save){
   let e=setup(prey);
   const visits=e.migration[id].visits,history=[];
   assert.ok(!encounter(e,id));
   for(let i=0;i<144;i++){
    if(i===72){
     changeFood(e,prey,site,typical/PATCH_COUNT);
     e.startShoreBudget();
     e.baitfishBudget=startBaitfish(e,e.baitfishBudget.shelf,e.baitfishBudget.eggs);
    }
    const before=[site,near,far,'bay:0'].map(k=>e.foodAt(prey,k));
    advanceMigration(e,.25,summer);
    const c=e.migration[id];
    assert.equal(c.visits,visits);
    check(e);
    const loss=[site,near,far,'bay:0'].map((k,j)=>before[j]-e.foodAt(prey,k));
    close(loss[3]);
    if(i===0){
     close(loss[0]);
     assert.ok(loss[1]>loss[2] && loss[2]>0);
    }
    history.push([schoolShare(c,site),schoolShare(c,near),schoolShare(c,far),...loss,c.meals]);
    if(save&&(i===33||i===86))e=reload(e);
   }
   assert.ok(encounter(e,id));
   check(e);
   return history;
  }
  const run=trial(false);
  assert.deepEqual(run,trial(true));
  const low=run[71],back=run.at(-1);
  assert.ok(low[0]<.3 && low[1]>1 && back[0]>low[0] && back[3]>0);
  close(low[2],1);
  t.diagnostic(JSON.stringify({low:low.slice(0,3),back:back.slice(0,3)}));
 });
 test(id+' leaves after coast-wide exhaustion and waits before a new passage',()=>{
  const e=setup(prey),c=e.migration[id],visits=c.visits;
  e.guilds[prey]=.02;
  advanceMigration(e,.25,summer);
  assert.equal(c.mass,0);
  assert.equal(c.schools,undefined);
  close(c.exports,c.imports+.24*c.meals);
  e.guilds[prey]=.02+typical;
  advanceMigration(e,c.rest-.25,summer);
  close(c.mass);
  advanceMigration(e,.25,summer);
  assert.ok(c.mass>0 && c.visits===visits+1);
 });
}


test('tracking new stretches keeps the visiting population bounded and does not charge bay prey',()=>{
 const e=world(788,155);
 for(const {prey} of Object.values(passages)){
  for(let i=0;i<80;i++)trackHabitat(e,prey,'gulf:'+i);
  trackHabitat(e,prey,'bay:0');
 }
 const before=Object.values(passages).map(r=>e.foodAt(r.prey,'bay:0'));
 for(let i=0;i<32;i++){
  for(const {prey} of Object.values(passages))trackHabitat(e,prey,'gulf:'+(80+i));
  advanceMigration(e,.25,summer);
  check(e);
  for(const [j,[id,{prey}]] of Object.entries(passages).entries()){
   const c=e.migration[id];
   assert.ok(Object.keys(c.schools).length<=PATCH_COUNT/2);
   close(schoolShare(c,'bay:0'));
   if(e.foodPatches[prey].cells['bay:0'])close(e.foodAt(prey,'bay:0'),before[j]);
  }
 }
});
