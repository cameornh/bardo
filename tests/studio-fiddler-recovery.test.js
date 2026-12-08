import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';

const target='bay:0',source='bay:1',guild='fiddlerCrabs',id='fiddler-crab';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(connected=true,dayOfYear=30){
 const land=new Wetland(2187,{dayOfYear}),s=new CoastalFaunaSim(2187);
 s.ecology=new CoastalEcologySim();
 s.spawnSector(0,land,'bay');
 if(connected)s.spawnSector(1,land,'bay');
 // Only the low entrances are occupied on the target flat.
 s.agents=s.agents.filter(a=>a.guild===guild && (a.sectorKey===target?a.burrowY<.11:a.slot<4));
 for(const a of s.agents)Object.assign(a,{age:100,energy:.85,lifeStage:'adult',growth:1,sizeScale:1});
 for(const rec of s.sectorRecords.values())rec.nurseries=[];
 assert.equal(s.agents.length,connected?6:2);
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
function group(s,key){
 return s.fiddlerColonies.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key);
}
function census(s,key){
 const g=group(s,key);
 assert.equal(new Set(g.map(a=>a.slot)).size,g.length);
 return g.map(a=>[a.slot,a.age,a.energy,a.sex,a.clawRight,a.width,a.lifeStage,a.floodHours??0]).sort((a,b)=>a[0]-b[0]);
}
function advance(s,water,surge=0,h=.5){
 s.ecology.tide={effectiveDatumM:water,stormSurgeM:surge};
 s.bioHours+=h;
 for(const a of s.agents)a.age+=h;
 s.exchangeFiddlers(h);
 close(s.ecology.shoreCrabBalance(guild));
 for(const v of Object.values(s.ecology.shoreBalance()))close(v);
}

test('flooded burrows close, then only neighboring survivors recolonize after washout',t=>{
 for(const connected of [false,true]){
  let reference;
  for(const away of connected?[[],[source],[target],[target,source]]:[[],[target]]){
   let s=setup(connected);
   for(const key of away)leave(s,key);
   const history=[];
   for(let i=1;i<=96;i++){
    const before=s.ecology.guilds[guild];
    advance(s,i<=48?.58:0,i<=48?.34:0);
    const here=census(s,target),there=census(s,source);
    if(i<=24)assert.equal(here.length,2);
    if(i>=48){
     assert.equal(here.length+there.length,connected?4:0);
     if(i===48||!connected)close(s.ecology.foodAt(guild,target),.02);
     if(i>48)close(s.ecology.guilds[guild],before);
    }
    history.push([here,there,s.ecology.foodAt(guild,target)]);
    if(i===20||i===66)s=reload(s);
   }
   assert.equal(s.ecology.energyFlow.births,0);
   assert.equal(s.ecology.energyFlow.deaths,2);
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)s.spawnSector(Number(key.split(':')[1]),s.land,'bay');
   assert.deepEqual(census(s,target),history.at(-1)[0]);
   const sites=s.sectorRecords.get(target).habitat.get(id);
   for(const a of group(s,target)){
    close(a.burrowX,sites[a.slot].burrowX);
    close(a.burrowZ,sites[a.slot].burrowZ);
   }
  }
  const first=reference.slice(48).findIndex(r=>r[0].length);
  assert.equal(first>=0,connected);
  t.diagnostic(JSON.stringify({connected,hoursAfterEbb:first<0?null:(first+1)/2,final:reference.at(-1).slice(0,2).map(g=>g.length)}));
 }
});

test('ordinary high water protects residents and excludes migrants from flooded slots',()=>{
 const s=setup();
 for(let i=0;i<64;i++)advance(s,.51);
 assert.equal(group(s,target).length,2);
 assert.equal(s.ecology.energyFlow.deaths,0);
 assert.equal(s.ecology.energyFlow.immigrants,0);
});

test('local recruitment spends both parents’ reserves and needs an exposed vacancy',()=>{
 for(const condition of ['paired','alone','hungry','submerged']){
  let reference;
  for(const away of [false,true]){
   let s=setup(false,195);
   const [mother,father]=s.agents;
   mother.sex='F';father.sex=condition==='alone'?'F':'M';
   if(condition==='hungry')mother.energy=.22;
   if(away)leave(s,target);
   for(let i=0;i<120 && !s.ecology.energyFlow.births;i++)advance(s,condition==='submerged'?.65:0,0,3);
   const n=Number(condition==='paired');
   assert.equal(s.ecology.energyFlow.births,n);
   assert.equal(s.ecology.energyFlow.immigrants,0);
   close(s.ecology.energyFlow.breedingCost,.32*n);
   if(away)s.spawnSector(0,s.land,'bay');
   assert.equal(group(s,target).filter(a=>a.lifeStage==='juvenile').length,n);
   if(reference)assert.deepEqual(census(s,target),reference);
   else reference=census(s,target);
  }
 }
});

test('a flooded fiddler reaches shelter, stops eating, and reappears on ebb',()=>{
 const s=setup(false),e=s.ecology,a=s.agents[0];
 s.land.height=()=>.08;
 Object.assign(a,{sex:'F',state:'feeding',x:a.burrowX+.24,z:a.burrowZ,energy:.4,satiation:.1,fear:0,alertStage:0});
 const ctx={land:s.land,ecology:e,time:0,elapsedHours:.001,seaLevel:.12,windSpd:0,windX:0,windZ:0};
 const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
 const strike=()=>consumePrey({guild:'swimmingCrabs',speciesId:'blue-crab',x:a.x,y:ctx.seaLevel,z:a.z,energy:.4},a,.25,ctx);
 e.tide={effectiveDatumM:.12,phaseLabel:'high slack'};
 for(let i=0;i<50;i++)tick();
 assert.equal(a.state,'burrowed');
 assert.ok(a.burrowDepth>0);
 assert.equal(strike(),false);
 assert.deepEqual(e.shoreCrabBudgets[guild].observed,{});
 ctx.seaLevel=0;
 e.tide={effectiveDatumM:0,phaseLabel:'ebb'};
 for(let i=0;i<20;i++)tick();
 assert.equal(a.state,'feeding');
 assert.ok(e.shoreCrabBudgets[guild].observed.wrack>0);
 assert.equal(strike(),false);
 ctx.seaLevel=.07;
 e.tide.effectiveDatumM=.07;
 assert.ok(strike());
 assert.ok(e.shoreCrabBudgets[guild].predators.swimmingCrabs>0);
 close(e.shoreCrabBalance(guild));
 close(e.swimmingCrabBalance());
});

test('unobserved feeding and blue crab catches peak at different tide heights',()=>{
 const e=new CoastalEcologySim();
 function rates(water){
  e.tide={effectiveDatumM:water};
  const q=feedingRates(e.resources,e.guilds,e,.1);
  return [q.shoreMeals[guild].wrack,q.shoreCatches[guild].swimmingCrabs];
 }
 const low=rates(-.25),edge=rates(.1),high=rates(.65);
 assert.ok(low[0]>high[0]);
 assert.ok(edge[1]>low[1] && edge[1]>high[1]);
});

test('a return visit cannot expose a sheltered crab to a free strike',()=>{
 for(const away of [false,true]){
  let s=setup(false);
  const [a]=s.agents;
  Object.assign(a,{alertStage:3,state:'burrowed',alertTimer:.35});
  if(away)leave(s,target);
  s=reload(s);
  if(away)s.spawnSector(0,s.land,'bay');
  const prey=group(s,target)[0];
  assert.equal(prey.state,'burrowed');
  const predator={guild:'swimmingCrabs',speciesId:'blue-crab',x:prey.x,y:prey.y,z:prey.z,energy:.4};
  const ctx={ecology:s.ecology,seaLevel:prey.burrowY+.01};
  s.ecology.tide={effectiveDatumM:ctx.seaLevel};
  assert.equal(consumePrey(predator,prey,.25,ctx),false);
  Object.assign(prey,{alertStage:0,burrowDepth:0,state:'feeding',bedY:prey.burrowY});
  assert.ok(consumePrey(predator,prey,.25,ctx));
  s=reload(s);
  assert.equal(group(s,target).length,1);
  assert.equal(s.ecology.energyFlow.captures,1);
  close(s.ecology.shoreCrabBalance(guild));
  close(s.ecology.swimmingCrabBalance());
 }
});
