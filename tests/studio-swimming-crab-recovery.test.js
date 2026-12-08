import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const blue='blue-crab',speckled='speckled-crab',guild='swimmingCrabs';
const target='gulf:0',source='gulf:1';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 for(const key of [target,source]){
  close(e.foodAt(blue,key)+e.foodAt(speckled,key)-.02,e.foodAt(guild,key));
 }
 close(e.swimmingCrabBalance());
 close(e.marineBalance());
}
function setup(day=30){
 const land=new Wetland(2187,{dayOfYear:day}),s=new CoastalFaunaSim(2187);
 s.ecology=new CoastalEcologySim();
 s.spawnSector(0,land);
 s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)Object.assign(a,{age:100,lifeStage:'adult',energy:.85,growth:1,sizeScale:1});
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
function group(s,id,key){
 const ledger=id===blue?s.blueColonies:s.speckledColonies;
 return ledger.get(key)?.residents??s.agents.filter(a=>a.speciesId===id && a.sectorKey===key);
}
function census(s){
 return [blue,speckled].flatMap(id=>[target,source].map(key=>group(s,id,key)
  .map(a=>[a.slot,a.age,a.sex,a.energy,a.lifeStage,a.width]).sort((a,b)=>a[0]-b[0])));
}
function advance(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)a.age+=h;
 s.exchangeSwimmingCrabs(h);
 check(s.ecology);
}
function cover(e,key,x){
 const change=changeFood(e,'seagrassHealth',key,(x-e.canopyAt(key))/PATCH_COUNT);
 if(change<0)e.marineBudget.exports-=change;
 else e.marineBudget.imports+=change;
 close(e.canopyAt(key),x);
}

test('named strikes, feeding and local extinction keep the other species intact',()=>{
 for(const id of [blue,speckled]){
  let s=setup();
  const other=id===blue?speckled:blue;
  const before=s.ecology.foodAt(other,target);
  assert.ok(s.ecology.feedLocal(guild,'benthicAlgae',target,.001,.1,id)>0);
  close(s.ecology.foodAt(other,target),before);
  for(const key of [target,source])s.ecology.transfer(id,null,5,0,undefined,key);
  close(s.ecology.foodAt(other,target),before);
  advance(s);
  leave(s,target);
  s=reload(s);
  for(let i=0;i<48;i++){
   s.ecology.step(.5);
   advance(s);
   close(s.ecology.foodAt(id,target),.02);
   assert.equal(group(s,id,target).length,0);
  }
  s.spawnSector(0,s.land);
  assert.equal(group(s,id,target).length,0);
  assert.ok(group(s,other,target).length);
  assert.equal(s.ecology.recordPredation('redDrum',guild,.2,undefined,target,.1,id),0);
  assert.equal(s.ecology.feedLocal(guild,'benthicAlgae',target,.001,.1,id),0);
 }
});

test('only neighboring survivors restore vacant beds, with matching offscreen movement',t=>{
 for(const grass of [.15,1]){
  let reference;
  for(const away of [[],[target],[source],[source,target]]){
   let s=setup();
   s.ecology.transfer(guild,null,5,0,undefined,target);
   cover(s.ecology,target,grass);
   const totals=[blue,speckled].map(id=>s.ecology.foodAt(id,source)+.02);
   for(const key of away)leave(s,key);
   const history=[];
   for(let i=1;i<=144;i++){
    advance(s);
    const c=census(s);
    for(const [j,id] of [blue,speckled].entries()){
     close(s.ecology.foodAt(id,target)+s.ecology.foodAt(id,source),totals[j]);
     assert.equal(c[2*j].length+c[2*j+1].length,3-j);
    }
    history.push(c);
    if(i===72 && away.length)s=reload(s);
   }
   assert.equal(s.ecology.energyFlow.births,0);
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)s.spawnSector(Number(key.split(':')[1]),s.land);
   assert.deepEqual(census(s),history.at(-1));
  }
  const hours=[0,2].map(j=>(reference.findIndex(c=>c[j].length)+1)/2||null);
  t.diagnostic(JSON.stringify({grass,hours}));
  assert.ok(hours[1]);
  if(grass===1)assert.ok(hours[0]);
 }
});

test('recruitment requires a funded pair of the same species and survives a visit',()=>{
 for(const id of [blue,speckled]){
  for(const paired of [false,true]){
   let reference;
   for(const away of [false,true]){
    let s=setup(195);
    s.sectorRecords.delete(source);
    s.loadedSectors.delete(source);
    s.agents=s.agents.filter(a=>a.sectorKey===target && a.slot<2);
    for(const a of s.agents)a.sex=a.speciesId!==id?'M':paired&&a.slot===1?'M':'F';
    if(away)leave(s,target);
    for(let i=0;i<60;i++){
     advance(s,24);
     if(i===25)s=reload(s);
    }
    if(away)s.spawnSector(0,s.land);
    const n=Number(paired);
    assert.equal(s.ecology.energyFlow.births,n,JSON.stringify({id,away,paired,agents:census(s)}));
    close(s.ecology.energyFlow.breedingCost,.32*n);
    assert.equal(group(s,id,target).filter(a=>a.lifeStage==='juvenile').length,n);
    if(reference)assert.deepEqual(census(s),reference);
    else reference=census(s);
   }
  }
 }
});

test('red drum, stingrays and bonnetheads encounter species-specific shelter across saves',()=>{
 for(const hunter of ['redDrum','rays','coastalSharks']){
  let s=setup();
  for(let visit=0;visit<3;visit++){
   const e=s.ecology;
   const strike=(id,grass,state='foraging')=>consumePrey({guild:hunter,x:0,z:0,energy:.4,len:.6},
    {speciesId:id,guild,x:hunter==='rays'?.3:.4,y:.04,z:0,bedY:0,bedCanopy:grass,
     lifeStage:'juvenile',state,foodSector:target},.2,{ecology:e});
   const before=e.foodAt(speckled,target);
   assert.equal(strike(blue,1),false);
   assert.ok(strike(blue,.15));
   close(e.foodAt(speckled,target),before);
   const blueLeft=e.foodAt(blue,target);
   assert.equal(strike(speckled,.15,'hiding'),false);
   assert.ok(strike(speckled,1));
   close(e.foodAt(blue,target),blueLeft);
   assert.ok(e.foodAt(speckled,target)<before);
   assert.equal(e.energyFlow.captures,2*(visit+1));
   check(e);
   s=reload(s);
  }
  s.ecology.step(.5);
  check(s.ecology);
 }
});

test('an empty stretch cannot borrow from beyond its immediate neighbors in one step',()=>{
 const e=new CoastalEcologySim();
 for(const key of ['gulf:-1',target,source])e.transfer(guild,null,5,0,undefined,key);
 e.step(.1);
 close(e.foodAt(guild,target),.02);
 assert.ok(e.foodAt(guild,source)>.02);
 check(e);
 e.step(.1);
 assert.ok(e.foodAt(guild,target)>.02);
 check(e);
});

test('individual exchange prevents background arrivals even after a save',()=>{
 let s=setup();
 for(const key of [target,source])s.ecology.transfer(guild,null,5,0,undefined,key);
 for(let i=0;i<48;i++){
  if(i===24)s=reload(s);
  s.ecology.step(.5);
  advance(s);
  close(s.ecology.foodAt(guild,target),.02);
  close(s.ecology.foodAt(guild,source),.02);
  assert.deepEqual(census(s),[[],[],[],[]]);
 }
});
