import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {drifterSpecies} from '../src/asset-studio/gulf-offshore.js';
import {advanceDrifters} from '../src/asset-studio/gulf-recruitment.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';

const sail='portuguese-man-o-war';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const weather={season:{day:155},waterTempC:26,daylight:1,onshoreWindMs:0};
function empty(){
 const e=world(2187,155);
 for(const id of drifterSpecies){
  e.drifters[id]={young:0,adult:0};
  Object.assign(e.offshore[id],{larvae:0,polyps:0,young:0,adult:0});
  for(const stage of ['young','adult'])trackHabitat(e,id+'.'+stage,site);
 }
 return e;
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function balance(e){
 const f=e.energyFlow;
 let total=e.resources.plankton+e.guilds.baitfish+e.cycles.detritusPool+e.resources.sedimentFood+
  f.stageExported+f.exported+f.drifterRespiration+f.drifterEmigration-f.drifterArrivals;
 for(const id of drifterSpecies){
  const d=e.drifters[id],s=e.offshore[id];
  total+=.006*d.young+.02*d.adult;
  total+=s.larvae+s.polyps+s.young+s.adult+s.loss-s.foodGain+s.landward-s.seaward;
 }
 return total;
}

test('wind redistributes finite cohorts along one coast without skipping a stretch',t=>{
 function run(wind){
  const e=empty();
  for(const id of drifterSpecies)for(const stage of ['young','adult']){
   const k=id+'.'+stage;
   trackHabitat(e,k,'gulf:1');
   trackHabitat(e,k,'bay:0');
   changeFood(e,k,site,.6/PATCH_COUNT);
  }
  const start=balance(e);
  advanceDrifters(e,1,{...weather,alongWind:wind});
  close(balance(e),start);
  for(const id of drifterSpecies)for(const stage of ['young','adult']){
   const k=id+'.'+stage;
   close(e.foodAt(k,'gulf:2'));
   close(e.foodAt(k,'bay:0'));
   close(e.foodAt(k,'gulf:-1')+e.foodAt(k,site)+e.foodAt(k,'gulf:1'),e.foodAt(k)*PATCH_COUNT);
   assert.ok(e.foodAt(k,site)<.6);
  }
  close(e.energyFlow.drifterArrivals);
  return e;
 }
 const east=run(8),west=run(-8),calm=run(0);
 for(const id of drifterSpecies){
  const k=id+'.adult';
  const down=east.foodAt(k,'gulf:1'),up=east.foodAt(k,'gulf:-1');
  close(down,west.foodAt(k,'gulf:-1'));
  close(up,west.foodAt(k,'gulf:1'));
  close(calm.foodAt(k,'gulf:1'),calm.foodAt(k,'gulf:-1'));
  assert.ok(down>up && up>0);
  t.diagnostic(JSON.stringify({id,down,up}));
 }
 assert.ok(east.foodAt(sail+'.adult','gulf:1')>east.foodAt('moon-jelly.adult','gulf:1'));
});

test('an unresolved population cannot refill an isolated gap through regional mixing',()=>{
 const e=empty();
 for(const id of drifterSpecies){
  e.drifters[id].young=.6;
  for(const k of [site,'gulf:1','gulf:-1'])changeFood(e,id+'.young',k,-1);
 }
 e.startShoreBudget();
 advance(e,155,12,.05);
 for(const id of drifterSpecies){
  assert.ok(e.drifters[id].young>0);
  close(e.foodAt(id+'.young',site));
  close(e.foodAt(id+'.adult',site));
 }
});

test('shelf polyps and open-water larvae rebuild depleted stocks after food returns',t=>{
 function trial(feed,save=false,donors=true){
  let e=empty();
  if(donors)for(const id of drifterSpecies)e.offshore[id][id===sail?'larvae':'polyps']=.015;
  e.resources.plankton=e.guilds.baitfish=.02;
  const opening=drifterSpecies.map(id=>e.offshore[id].landward);
  let start=balance(e);
  const history=[];
  for(let i=0;i<120;i++){
   if(i===16 && feed){
    e.resources.plankton=e.guilds.baitfish=.55;
    start+=1.06;
   }
   advanceDrifters(e,6,{...weather,onshoreWindMs:6,season:{day:155+Math.floor(i/4)}});
   close(balance(e),start);
   close(e.offshore[sail].polyps);
   history.push(drifterSpecies.map((id,j)=>[e.foodAt(id+'.young',site),e.foodAt(id+'.adult',site),e.offshore[id].landward-opening[j]]));
   if(save&&(i===10||i===65))e=reload(e);
  }
  return history;
 }
 const fed=trial(true),lean=trial(false),gone=trial(true,false,false);
 assert.deepEqual(fed,trial(true,true));
 for(const row of gone)for(const stocks of row)for(const n of stocks)close(n);
 for(const [i,id] of drifterSpecies.entries()){
  if(id!==sail)close(fed[15][i][0]);
  else assert.ok(fed[15][i][0]>0);
  assert.ok(fed.at(-1)[i][1]>lean.at(-1)[i][1] && fed.at(-1)[i][2]>0);
  t.diagnostic(JSON.stringify({id,fed:fed.at(-1)[i],lean:lean.at(-1)[i]}));
 }
});

test('refloating is free, terminal drying retires a slot once, and absence survives a save',()=>{
 for(const id of drifterSpecies){
  let e=empty();
  const k=id+'.adult';
  changeFood(e,k,site,.128/PATCH_COUNT);
  let v={speciesId:id,x:0,z:0,homeX:0,homeZ:0,size:.1,phase:0,visibility:1,rank:0,presence:1,
   yaw:0,hand:1,dry:179,state:'stranded',surface:0,bed:1,vx:0,vz:0};
  const step=level=>stepVisitors([v],1,{ecology:e,land:{height:()=>1},seaLevel:level});
  step(2);
  assert.equal(v.state,'drifting');
  close(e.energyFlow.drifterStranding);
  step(0);
  v.dry=179;
  step(0);
  assert.equal(v.state,'dried');
  close(e.foodAt(k,site));
  close(e.energyFlow.drifterStranding,.00002);
  e=reload(e);
  v=JSON.parse(JSON.stringify(v));
  step(2);
  assert.equal(v.state,'dried');
  e.ecoHours+=7;
  step(2);
  close(v.presence);
  assert.equal(v.state,'dried');
  close(e.energyFlow.drifterStranding,.00002);
  // A living donor to the west repopulates the gap without a shelf.
  changeFood(e,k,'gulf:-1',.6/PATCH_COUNT);
  advanceDrifters(e,3,{...weather,alongWind:12});
  close(e.energyFlow.drifterArrivals);
  assert.ok(e.foodAt(k,site)>0 && e.foodAt(k,'gulf:-1')<.6);
  // A partly visible slot beyond the adult rank cannot use an empty young cohort.
  v.rank=e.foodAt(k,site)+.01;
  step(0);
  assert.equal(v.state,'dried');
  step(2);
  assert.equal(v.state,'drifting');
  assert.ok(v.presence>0);
  assert.equal(v.stage,'adult');
 }
});
