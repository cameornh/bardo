import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {carcassPortions} from '../src/asset-studio/coastal-carrion.js';

const target='gulf:0',source='gulf:1',guild='hermitCrabs';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(connected=false,dayOfYear=195){
 const land=new Wetland(2187,{dayOfYear}),s=new CoastalFaunaSim(2187);
 s.ecology=new CoastalEcologySim();
 s.spawnSector(0,land,'gulf');
 if(connected)s.spawnSector(1,land,'gulf');
 s.agents=s.agents.filter(a=>a.guild===guild && a.slot<(a.sectorKey===target?2:4));
 for(const a of s.agents)Object.assign(a,{age:100,energy:.85,lifeStage:'adult',growth:1,sizeScale:1,
  sex:a.slot?'M':'F',shellFit:a.len*1.06});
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
const group=(s,key)=>s.hermitColonies.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key);
const pool=(s,key)=>(s.hermitColonies.get(key)??s.sectorRecords.get(key))?.vacantShells??[];
function inventory(s){
 return [target,source].flatMap(key=>pool(s,key).concat(group(s,key).map(a=>a.shellFit))).sort((a,b)=>a-b);
}
function advance(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)a.age+=h;
 s.exchangeHermits(h);
}
function meal(s,a){
 const nutrition=s.ecology.recordDeath('ghostCrabs','age',true,target,.5);
 s.carcasses.push({x:a.x,y:a.y,z:a.z,ttl:10,...carcassPortions(.5,nutrition),foodSector:target});
}

test('a stripped shore needs actual neighbours even with wrack and carrion',t=>{
 for(const connected of [false,true]){
  let reference;
  for(const away of connected?[[],[target],[source],[source,target]]:[[],[target]]){
   let s=setup(connected,30);
   meal(s,s.agents[0]);
   close(s.ecology.foodAt('wrack',target),1);
   assert.ok(s.carcasses[0].nutrition>0);
   s.ecology.transfer(guild,null,5,0,undefined,target);
   close(s.ecology.foodAt(guild,target),.02);
   const shells=inventory(s),history=[];
   for(const key of away)leave(s,key);
   for(let i=0;i<96;i++){
    if(i===48)s=reload(s);
    advance(s);
    assert.deepEqual(inventory(s),shells);
    history.push([target,source].map(key=>{
     const g=group(s,key);
     assert.equal(new Set(g.map(a=>a.slot)).size,g.length);
     return g.map(a=>[a.slot,a.age,a.sex,a.shellFit,a.energy]).sort((a,b)=>a[0]-b[0]);
    }));
   }
   assert.equal(s.ecology.energyFlow.births,0);
   assert.equal(s.ecology.energyFlow.immigrants,s.ecology.energyFlow.emigrants);
   if(reference)assert.deepEqual(history,reference);
   else reference=history;
   for(const key of away)s.spawnSector(Number(key.split(':')[1]),s.land,'gulf');
   assert.deepEqual(inventory(s),shells);
   assert.equal(s.agents.filter(a=>a.guild===guild).length,connected?4:0);
  }
  const first=reference.findIndex(([g])=>g.length);
  assert.equal(first>=0,connected);
  t.diagnostic(JSON.stringify({connected,firstHour:first<0?null:(first+1)/2,final:reference.at(-1).map(g=>g.length)}));
 }
});

test('only a funded pair with a suitably sized vacancy can settle a juvenile',()=>{
 for(const condition of ['fit','empty','tiny','huge','alone','hungry']){
  for(const away of [false,true]){
   let s=setup();
   s.sectorRecords.get(target).vacantShells=condition==='empty'?[]:[condition==='tiny'?.009:condition==='huge'?.06:.024];
   if(condition==='alone')s.agents[1].sex='F';
   if(condition==='hungry')s.agents[0].energy=.2;
   const shells=inventory(s);
   if(away)leave(s,target);
   for(let i=0;i<160 && !s.ecology.energyFlow.births;i++)advance(s,3);
   const n=Number(condition==='fit');
   assert.equal(s.ecology.energyFlow.births,n,condition);
   close(s.ecology.energyFlow.breedingCost,.32*n);
   s=reload(s);
   if(away)s.spawnSector(0,s.land,'gulf');
   assert.equal(group(s,target).filter(a=>a.lifeStage==='juvenile').length,n);
   assert.deepEqual(inventory(s),shells);
  }
 }
});

test('a larger shell starts a chain of two upgrades, each old shell released once',()=>{
 for(const away of [false,true]){
  let s=setup(false,30);
  const [big,small]=s.agents;
  for(const a of s.agents)Object.assign(a,{lifeStage:'juvenile',sizeScale:.8,growth:.5,maxAge:1000});
  Object.assign(big,{len:.03,shellFit:.024});
  Object.assign(small,{len:.025,shellFit:.020});
  s.sectorRecords.get(target).vacantShells=[];
  if(away)leave(s,target);
  advance(s,30);
  for(const a of group(s,target))close(a.growth,.5);
  pool(s,target).push(.031);
  const shells=inventory(s);
  advance(s,30);
  s=reload(s);
  if(away)s.spawnSector(0,s.land,'gulf');
  assert.deepEqual(inventory(s),shells);
  assert.deepEqual(pool(s,target),[.020]);
  assert.deepEqual(group(s,target).map(a=>a.shellFit),[.031,.024]);
  for(const a of group(s,target))close(a.growth,.7);
  group(s,target)[0].age=999;
  if(away)leave(s,target);
  s.ecology.ecoHours=s.bioHours+2;
  s.step(.05,s.land,null,null,s.ecology);
  assert.deepEqual(inventory(s),shells);
  assert.equal(group(s,target).length,1);
 }
});

test('scavenging and predator strikes survive repeat visits without duplicating shells',()=>{
 let s=setup();
 const shells=inventory(s);
 for(let i=0;i<2;i++){
  const a=s.agents[0],e=s.ecology;
  Object.assign(a,{rank:0,alertStage:0,hunger:.85,energy:.35,satiation:.15,fatigue:0,fear:0});
  meal(s,a);
  const before=e.shoreCrabBudgets[guild].observed.carrion??0;
  s.step(.05,s.land,null,null,e);
  assert.ok(e.shoreCrabBudgets[guild].observed.carrion>before);
  const hunter={guild:'swimmingCrabs',speciesId:'blue-crab',x:a.x,y:a.y,z:a.z,energy:.4};
  assert.ok(consumePrey(hunter,a,.25,{ecology:e,seaLevel:a.y+.1}));
  if(i)leave(s,target);
  s=reload(s);
  if(i)s.spawnSector(0,s.land,'gulf');
  assert.equal(group(s,target).length,1-i);
  assert.equal(s.ecology.energyFlow.captures,i+1);
  assert.deepEqual(inventory(s),shells);
  close(s.ecology.shoreCrabBalance(guild));
  close(s.ecology.swimmingCrabBalance());
 }
});

test('older saves acquire shell records once, and an empty pool stays empty',()=>{
 const s=setup(),old=JSON.parse(JSON.stringify(s.populationSnapshot()));
 delete old.hermitColonies;
 const saved=old.active[0][1];
 delete saved.vacantShells;
 for(const row of saved.rows)row.length=17;
 s.restorePopulation(old,s.land,new CoastalEcologySim());
 assert.ok(pool(s,target).length>0);
 for(const a of group(s,target))assert.ok(a.shellFit>=a.len*a.sizeScale);
 pool(s,target).length=0;
 const shells=inventory(s);
 leave(s,target);
 const copy=reload(s);
 copy.spawnSector(0,copy.land,'gulf');
 assert.deepEqual(inventory(copy),shells);
 assert.deepEqual(pool(copy,target),[]);
});
