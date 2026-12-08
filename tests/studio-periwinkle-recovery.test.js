import {Vector3} from 'three';
import {growCoastalSpecies} from '../src/asset-studio/coastal-flora.js';
import {crownTransform} from '../src/asset-studio/reed-stand.js';
import {anchorSnail,placeOnStem} from '../src/asset-studio/coastal-periwinkles.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {settleHermit} from '../src/asset-studio/coastal-hermits.js';

const target='bay:0',source='bay:1',guild='marshPeriwinkles',grass='swaleFloraVigor';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(connected=false,dayOfYear=30){
 const land=new Wetland(2187,{dayOfYear}),s=new CoastalFaunaSim(2187);
 s.ecology=new CoastalEcologySim();
 s.spawnSector(0,land,'bay');
 if(connected)s.spawnSector(1,land,'bay');
 s.agents=s.agents.filter(a=>a.guild===guild && a.slot<(a.sectorKey===target?2:4));
 for(const a of s.agents)Object.assign(a,{age:100,energy:.85,lifeStage:'adult',growth:1,sizeScale:1,
  sex:a.slot?'M':'F',foodSector:a.sectorKey});
 for(const rec of s.sectorRecords.values())rec.nurseries=[];
 return s;
}
function leave(s,key){
 archiveSector(s,key);
 s.sectorRecords.delete(key);
 s.loadedSectors.delete(key);
 s.agents=s.agents.filter(a=>a.sectorKey!==key);
}
function reload(s){
 const next=new CoastalFaunaSim(2187);
 next.restorePopulation(JSON.parse(JSON.stringify(s.populationSnapshot())),s.land,new CoastalEcologySim());
 return next;
}
const group=(s,key)=>s.snailColonies.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key);
function advance(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)a.age+=h;
 s.exchangePeriwinkles(h);
}

test('bare, overtopped and isolated marsh cannot recruit from regional food alone',t=>{
 for(const condition of ['isolated','bare','overtopped','restored']){
  const connected=condition!=='isolated';
  let reference;
  for(const away of connected?[[],[target],[source],[source,target]]:[[],[target]]){
   let s=setup(connected);
   const loss=changeFood(s.ecology,grass,target,-5);
   s.ecology.transfer(guild,null,5,0,undefined,target);
   close(s.ecology.foodAt(guild,target),.02);
   const algae=s.ecology.foodAt('benthicAlgae',target);
   for(const key of away)leave(s,key);
   const history=[];
   for(let i=0;i<144;i++){
    if(i===48 && condition!=='bare')changeFood(s.ecology,grass,target,-loss);
    if(i===36 || i===96)s=reload(s);
    s.ecology.tide={effectiveDatumM:condition==='overtopped'?2:0};
    advance(s);
    close(s.ecology.foodAt('benthicAlgae',target),algae);
    const census=[target,source].map(key=>group(s,key).map(a=>[a.slot,a.age,a.sex,a.energy]).sort((a,b)=>a[0]-b[0]));
    assert.equal(census.flat().length,connected?4:0);
    if(i<48 || condition!=='restored')assert.equal(census[0].length,0);
    history.push(census);
   }
   assert.equal(s.ecology.energyFlow.births,0);
   assert.equal(s.ecology.energyFlow.immigrants,s.ecology.energyFlow.emigrants);
   if(reference)assert.deepEqual(history,reference);
   else reference=history;
   if(away.includes(target))s.spawnSector(0,s.land,'bay');
   assert.equal(group(s,target).length,history.at(-1)[0].length);
   for(const a of group(s,target))assert.ok(a.stem);
  }
  const first=reference.findIndex(([g])=>g.length);
  assert.equal(first>=0,condition==='restored');
  t.diagnostic(JSON.stringify({condition,hoursAfterRestoration:first<0?null:(first-47)/2,final:reference.at(-1).map(g=>g.length)}));
 }
});

test('flooded stems protect snails until overtopped, ebb restores grazing',()=>{
 for(const away of [false,true]){
  let s=setup(),a=s.agents[0];
  assert.ok(a.stem);
  const water=a.bedY+.12;
  const ctx={land:s.land,ecology:s.ecology,windSpd:0,windX:0,windZ:0,time:0,elapsedHours:.001,
   seaLevel:water,waterHeightAtFn:()=>ctx.seaLevel};
  const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
  const strike=()=>consumePrey({guild:'swimmingCrabs',speciesId:'blue-crab',x:a.x,y:ctx.seaLevel,z:a.z,energy:.4},a,.25,ctx);
  for(let i=0;i<240;i++)tick();
  assert.ok(a.y>water+.025);
  assert.equal(strike(),false);
  assert.deepEqual(s.ecology.molluskBudgets[guild].observed,{});
  if(away)leave(s,target);
  s=reload(s);
  if(away)s.spawnSector(0,s.land,'bay');
  a=group(s,target)[0];ctx.ecology=s.ecology;
  assert.ok(a.y>water+.025);
  assert.equal(strike(),false);
  ctx.seaLevel=a.bedY-.2;
  for(let i=0;i<250;i++)tick();
  assert.equal(a.state,'grazing');
  assert.ok(s.ecology.molluskBudgets[guild].observed.benthicAlgae>0);
  assert.equal(strike(),false);
  ctx.seaLevel=a.bedY+a.stem.height+.05;
  for(let i=0;i<850;i++)tick();
  assert.ok(a.climb<=a.stem.height);
  assert.ok(strike());
  close(s.ecology.molluskBalance(guild));
  close(s.ecology.swimmingCrabBalance());
  const n=s.sectorRecords.get(target).vacantShells.length;
  s=reload(s);
  assert.equal(s.sectorRecords.get(target).vacantShells.length,n);
 }
});

test('equal algae, less plant cover means less grazing and greater blue crab access in high water',()=>{
 const s=setup(),e=s.ecology;
 e.tide={effectiveDatumM:.3};
 const rates=()=>[hourlyLocalMeal(e,guild,'benthicAlgae',target),hourlyLocalMeal(e,'swimmingCrabs',guild,target)];
 const intact=rates();
 changeFood(e,grass,target,-5);
 const bare=rates();
 assert.ok(bare[0]<intact[0] && bare[1]>intact[1]);
 e.tide.effectiveDatumM=-.2;
 const ebb=rates();
 assert.ok(ebb[0]>bare[0] && ebb[1]<bare[1]);
});

test('one natural death leaves one reusable shell, including during an absence',()=>{
 for(const away of [false,true]){
  let s=setup();
  const a=s.agents[0],fit=a.len;
  a.age=a.maxAge-.1;
  s.sectorRecords.get(target).vacantShells=[];
  if(away)leave(s,target);
  s.ecology.ecoHours=.5;
  s.step(.05,s.land,null,null,s.ecology);
  s=reload(s);
  if(away)s.spawnSector(0,s.land,'bay');
  s=reload(s);
  const shells=s.sectorRecords.get(target).vacantShells;
  assert.deepEqual(shells,[fit]);
  const sites=[{slot:0,len:fit/.75}];
  assert.equal(settleHermit(sites,new Set(),shells).shellFit,fit);
  assert.equal(settleHermit(sites,new Set(),shells),undefined);
 }
});

test('severed lower stems cease to provide refuge while active or parked',()=>{
 for(const parked of [false,true]){
  const s=setup(),a=s.agents[0],id=a.stem.id;
  const rec={part:{id:'base-0'},jointBroken:true};
  const marshStand=parked?{parked:new Map([[id,{saved:new Map([['base-0',rec]])}]])}
   :{active:new Map([[id,{records:[rec]}]])};
  const ctx={land:s.land,ecology:s.ecology,time:0,seaLevel:a.bedY+.1,
   waterHeightAtFn:()=>ctx.seaLevel,windSpd:0,windX:0,windZ:0,elapsedHours:.001,marshStand};
  a.climb=.18;
  updateAgentAI(a,.05,ctx);
  assert.equal(a.climb,0);
  assert.ok(consumePrey({guild:'swimmingCrabs',speciesId:'blue-crab',x:a.x,y:a.y,z:a.z,energy:.4},a,.25,ctx));
 }
});

test('seasonal settlement requires two fed parents and a vacant stem',()=>{
 for(const condition of ['pair','alone','hungry','bare']){
  const s=setup(false,195);
  if(condition==='alone')s.agents[1].sex='F';
  if(condition==='hungry')s.agents[0].energy=.2;
  if(condition==='bare')changeFood(s.ecology,grass,target,-5);
  for(let i=0;i<160 && !s.ecology.energyFlow.births;i++)advance(s,3);
  const n=Number(condition==='pair');
  assert.equal(s.ecology.energyFlow.births,n,condition);
  close(s.ecology.energyFlow.breedingCost,.32*n);
  assert.equal(s.agents.filter(a=>a.lifeStage==='juvenile' && a.stem).length,n);
 }
});

test('climbing follows the rotated and scaled cordgrass asset between its lower joints',()=>{
 const plant=growCoastalSpecies('smooth-cordgrass',2187);
 const crown={speciesId:plant.speciesId,id:'stand',x:1,y:0,z:2,size:.62,yaw:1.36,variant:0};
 const a={x:1,z:2,height:.015,sizeScale:1};
 anchorSnail(a,{height:()=>0,crowns:()=>[crown]},new Map(),{marshAssets:[plant]});
 const joint=id=>new Vector3(...plant.parts.find(p=>p.id===id).transform.position).applyMatrix4(crownTransform(crown));
 const base=joint('base-0'),tip=joint('tip-0');
 for(const t of [.1,.5,1]){
  a.climb=(tip.y-base.y)*t;
  placeOnStem(a);
  const expected=base.clone().lerp(tip,t);
  close(a.x,expected.x);close(a.z,expected.z);
  close(a.y,expected.y-base.y+a.height*.62);
 }
});
