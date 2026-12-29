import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {bedById,meadowWalkers} from '../src/asset-studio/coastal-bed-stocks.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {changeFood,moveForagers,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';

const sites=['gulf:-1','gulf:0','gulf:1'],key=sites[1];
const grazers=[...meadowWalkers.keys()];
const coast=()=>new CoastalEcologySim({naturalOrigins:true});
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);

test('only feeding animals linger and only adjacent stretches supply the first arrivals',()=>{
 function trial(source,delta){
  const e=coast();
  for(const pool of grazers)trackHabitat(e,pool,key);
  changeFood(e,source,key,delta/PATCH_COUNT);
  e.marineBudget=marineBudget(e);
  const before={...e.resources};
  moveForagers(e,1,meadowWalkers);
  close(e.marineBalance());
  const gain={};
  for(const pool of grazers){
   const [left,here,right]=sites.map(k=>e.foodAt(pool,k)-before[pool]);
   close(left,right);close(left+here+right);
   close(e.foodAt(pool,'bay:3'),before[pool]);
   close(e.resources[pool],before[pool]);
   gain[pool]=here;
  }
  return gain;
 }
 const rich=trial('epiphytes',1),thick=trial('seagrassHealth',1);
 for(const pool of ['grassCeriths','grassIsopods']){
  assert.ok(rich[pool]>0);
  assert.ok(thick[pool]<0); // same coating spread over more leaf area
 }
 close(rich.variegatedUrchins);
 assert.ok(thick.variegatedUrchins>0);
 for(const gain of Object.values(trial('epiphytes',0)))close(gain);
});

test('sparse habitat cannot spend more than its pooled remainder or relay arrivals',()=>{
 const e=coast();
 for(const pool of grazers){
  // Each survey also resolves one neighbour on either side.
  for(let i=0;i<PATCH_COUNT/2-2;i++)trackHabitat(e,pool,'gulf:'+i);
  const f=e.foodPatches[pool];
  assert.equal(f.keys.length,PATCH_COUNT/2);
  assert.ok(f.cells['gulf:29']&&f.cells['gulf:31']);
  for(const k of f.keys)f.cells[k].weight=0;
  f.sum=0;
 }
 const opening={...e.resources};
 for(let step=0;step<5;step++){
  moveForagers(e,1000,meadowWalkers);
  for(const pool of grazers){
   const f=e.foodPatches[pool];
   assert.ok(f.sum>=0&&f.sum<=PATCH_COUNT);
   assert.ok(f.keys.every(k=>f.cells[k].weight>=0));
   const rest=e.foodAt(pool,'bay:7')-.02;
   const tracked=f.keys.reduce((n,k)=>n+(e.foodAt(pool,k)-.02),0);
   close(tracked+(PATCH_COUNT-f.keys.length)*rest,(opening[pool]-.02)*PATCH_COUNT);
   if(step===0)close(e.foodAt(pool,'gulf:30'),.02);
  }
 }
});

test('individuals divide active time between local bites and travel and cannot browse absent blades',()=>{
 function trial(s,film,grass,air=1){
  const e=coast();
  Object.assign(e.resources,{marineOxygen:air,epiphytes:film});
  e.cycles.seagrassHealth=grass;
  e.marineBudget=marineBudget(e);
  const len=s.span,height=s.height*len;
  const a={speciesId:s.id,guild:s.pool,len,width:s.width*len,height,sizeScale:1,
   x:0,y:-.4+height/2,z:0,bedY:-.4,yaw:0,stateTimer:5,gait:0,bearing:0,fear:0,
   phase:0,feedTimer:0,satiation:.2,foodSector:key,sectorKey:key};
  stepBedAnimal(a,.05,{land:{height:()=>-.4},seaLevel:0,time:0,ecology:e,alongWorldFn:()=>1});
  close(e.marineBalance());
  return {distance:Math.hypot(a.x,a.z),bite:e.marineBudget[s.flux]};
 }
 for(const id of ['grass-cerith','grass-isopod','variegated-urchin']){
  const s=bedById.get(id),rich=trial(s,1,1);
  const poor=s.food==='epiphytes'?trial(s,.03,1):trial(s,1,.18);
  assert.ok(rich.bite>poor.bite&&poor.bite>0,id);
  assert.ok(poor.distance>rich.distance&&rich.distance>0,id);
  const bare=trial(s,1,.15),anoxic=trial(s,1,1,.02);
  close(bare.bite);assert.ok(bare.distance>poor.distance);
  close(anoxic.bite);close(anoxic.distance);
 }
});

test('a local nutrient pulse concentrates grazers and the contrast subsides after runoff ends',()=>{
 function trial(amount,reload){
  let e=coast();
  e.reset(2187,{dayOfYear:170});
  trackHabitat(e,'marineNutrients',key);
  const history=[];
  for(let i=0;i<192;i++){
   if(i<96&&amount)e.depositFood('marineNutrients',key,amount);
   e.step(1,{dayOfYear:170+Math.floor(i/24),solarHour:i%24,airTemperature:27},
    {speed:4,heading:65},null,{dated:true});
   close(e.marineBalance());
   if(reload&&i===75){
    const save=JSON.parse(JSON.stringify(e.snapshot()));
    e=coast();e.restore(save);
   }
   if(i===47||i===95||i===191)history.push(Object.fromEntries(['epiphytes','seagrassHealth',...grazers].map(
    k=>[k,e.foodAt(k,key)-e.foodAt(k,sites[2])])));
  }
  return history;
 }
 const control=trial(0),pulse=trial(.02),resumed=trial(.02,true);
 for(const [i,row] of pulse.entries())for(const k in row)close(row[k],resumed[i][k]);
 const [early,end,later]=pulse;
 assert.ok(early.epiphytes>control[0].epiphytes&&early.seagrassHealth>control[0].seagrassHealth);
 // The extra film persists as the blades thin. Consumer numbers lag the change.
 assert.ok(end.epiphytes>0&&end.seagrassHealth<0);
 for(const k of grazers){
  assert.ok(early[k]>control[0][k]&&end[k]>control[1][k]);
  assert.ok(later[k]<end[k]);
 }
 assert.ok(later.variegatedUrchins<0&&later.seagrassHealth<0);
});
