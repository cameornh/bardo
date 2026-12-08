import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {crossingHeight} from '../src/asset-studio/coastal-swales.js';

const target='gulf:2',source='gulf:3',guild='sheepsheadMinnows';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(){
 const land=new Wetland(2187,{dayOfYear:30}),s=new CoastalFaunaSim(2187);
 s.ecology=new CoastalEcologySim();
 s.ecology.cycles.swaleDO=.95;
 s.spawnSector(2,land);s.spawnSector(3,land);
 s.agents=s.agents.filter(a=>a.guild===guild && a.slot%2===0 && a.slot<(a.sectorKey===target?4:8));
 for(const a of s.agents)Object.assign(a,{age:100,energy:.85,lifeStage:'adult',growth:1,sizeScale:1,
  sex:'M',foodSector:a.sectorKey,brood:null});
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
const group=(s,key)=>s.minnowColonies.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key);
function advance(s,water){
 s.swaleLevel=water;
 s.bioHours+=.5;
 for(const a of s.agents)a.age+=.5;
 s.exchangeMinnows(.5);
}

test('refilling a pool only enables recovery after the separating ridge floods',t=>{
 for(const condition of ['isolated','connected','no donors','hypoxic']){
  let reference;
  for(const away of [[],[target],[source],[source,target]]){
   let s=setup();
   const history=[];
   for(const key of away)leave(s,key);
   let stock;
   for(let i=0;i<144;i++){
    if(i===1 || i===80)s=reload(s);
    if(i===48 && condition==='hypoxic')s.ecology.cycles.swaleDO=.18;
    const dry=condition==='no donors'?-.8:-.33;
    advance(s,i<2?dry:i<48 || condition==='isolated'?-.09:.3);
    const e=s.ecology;
    close(e.foodAt('swaleLarvae',target),1);
    const total=e.foodAt(guild,target)+e.foodAt(guild,source);
    if(i===1)stock=total;
    if(i>1)close(total,stock);
    close(e.fishBalance(guild));
    const census=[target,source].map(key=>group(s,key).map(a=>[a.slot,a.age,a.len,a.basinX,a.basinZ,a.energy]).sort((a,b)=>a[0]-b[0]));
    if(i===0)assert.equal(census.flat().length,6);
    else {
     assert.equal(census.flat().length,condition==='no donors'?0:4);
     if(i<48 || condition!=='connected'){
      assert.equal(census[0].length,0);
      close(e.foodAt(guild,target),.02);
     }
    }
    history.push(census);
   }
   assert.equal(s.ecology.energyFlow.deaths,condition==='no donors'?6:2);
   assert.equal(s.ecology.energyFlow.births,0);
   assert.equal(s.ecology.energyFlow.immigrants,s.ecology.energyFlow.emigrants);
   if(reference)assert.deepEqual(history,reference);
   else reference=history;
   for(const key of away)s.spawnSector(Number(key.split(':')[1]),s.land);
   assert.equal(group(s,target).length,history.at(-1)[0].length);
   for(const a of group(s,target))assert.ok(s.land.height(a.basinX,a.basinZ)<.2);
  }
  const first=reference.findIndex(([g],i)=>i>=48 && g.length);
  assert.equal(first>=0,condition==='connected');
  t.diagnostic(JSON.stringify({condition,hoursAfterFlood:first<0?null:(first-47)/2,final:reference.at(-1).map(g=>g.length)}));
 }
});

test('a low detour bypasses a sand hump but a continuous bank blocks all paths',()=>{
 const a={x:0,z:0},b={x:10,z:0};
 const land={height:(x,z)=>Math.abs(x-5)<1&&Math.abs(z)<1?.4:-.25};
 close(crossingHeight(land,a,b,new Map()),-.25);
 land.height=x=>Math.abs(x-5)<1?.4:-.25;
 close(crossingHeight(land,a,b,new Map()),.4);
});

test('a returning minnow surfaces under oxygen stress, feeds on recovery and funds one tern meal',()=>{
 let s=setup();
 advance(s,-.33);advance(s,-.33);
 leave(s,target);
 for(let i=0;i<96;i++)advance(s,.3);
 s=reload(s);s.spawnSector(2,s.land);
 const a=group(s,target)[0],e=s.ecology;
 assert.ok(a);
 Object.assign(a,{fear:0,energy:.45,satiation:.2});
 const ctx={land:s.land,ecology:e,windSpd:0,windX:0,windZ:0,time:0,elapsedHours:.001,
  seaLevel:.3,waterHeightAtFn:()=>ctx.seaLevel};
 const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
 e.cycles.swaleDO=.18;
 for(let i=0;i<200;i++)tick();
 assert.equal(a.state,'surface-gulping');
 assert.ok(a.y<.3 && a.y>.17);
 assert.deepEqual(e.fishBudgets[guild].observed,{});
 e.cycles.swaleDO=.95;
 for(let i=0;i<30;i++)tick();
 assert.ok(e.fishBudgets[guild].observed.swaleLarvae>0);
 const tern={guild:'royalTerns',speciesId:'royal-tern',x:a.x,y:.31,z:a.z,energy:.4};
 const before=e.foodAt(guild,source),count=group(s,target).length;
 assert.ok(consumePrey(tern,a,.38,ctx));
 assert.equal(consumePrey(tern,a,.38,ctx),false);
 leave(s,target);s=reload(s);s.spawnSector(2,s.land);
 assert.equal(group(s,target).length,count-1);
 close(s.ecology.foodAt(guild,source),before);
 close(s.ecology.fishBudgets[guild].predators.royalTerns,s.ecology.seabirdBudgets.royalTerns.observed[guild]);
 close(s.ecology.fishBalance(guild));
});

test('attached eggs need a mate in the same basin and survive neither drying nor oxygen starvation',()=>{
 for(const condition of ['paired','separate','dry','hypoxic']){
  let reference;
  for(const away of [false,true]){
   const land=new Wetland(2187,{dayOfYear:30});
   let s=new CoastalFaunaSim(2187);
   s.ecology=new CoastalEcologySim();
   s.swaleLevel=.1;
   s.spawnSector(2,land);
   const rec=s.sectorRecords.get(target);
   const site=rec.nurseries.find(b=>b.parent.guild===guild);
   const parent=site.parent;
   const male=group(s,target).find(a=>a.sex==='M' && (a.basinX===parent.basinX)===(condition!=='separate'));
   assert.ok(male);
   s.agents=[parent,male];rec.nurseries=[site];
   for(const a of s.agents)Object.assign(a,{age:1,energy:.95,lifeStage:'adult'});
   if(away)leave(s,target);
   const visit=day=>{land.climate.dayOfYear=day;s.syncCalendar(land);};
   visit(site.start);
   if(condition==='dry')advance(s,-.8);
   s.swaleLevel=.1;
   s=reload(s);
   if(condition==='hypoxic')s.ecology.cycles.swaleDO=.18;
   visit(site.start+site.plan.eggs);
   s.ecology.cycles.swaleDO=.95;
   visit(site.start+site.plan.eggs+1);
   if(away)s.spawnSector(2,land);
   s=reload(s);
   const fish=group(s,target),fry=fish.filter(a=>a.lifeStage==='juvenile');
   assert.equal(fry.length,condition==='paired'?2:0,condition);
   assert.equal(s.ecology.energyFlow.births,fry.length);
   assert.equal(new Set(fish.map(a=>a.slot)).size,fish.length);
   for(const a of fry){
    assert.equal(a.basinX,parent.basinX);
    assert.ok(a.natalSite);
   }
   const result=fish.map(a=>[a.slot,a.age,a.energy,a.len,a.sex]).sort((a,b)=>a[0]-b[0]);
   if(reference)assert.deepEqual(result,reference);
   else reference=result;
  }
 }
});

test('free-swimming fry keep their size and grow after a tern takes the adult',()=>{
 for(const away of [false,true]){
  const land=new Wetland(2187,{dayOfYear:30});
  let s=new CoastalFaunaSim(2187);
  s.ecology=new CoastalEcologySim();
  s.swaleLevel=.1;
  s.spawnSector(2,land);
  const rec=s.sectorRecords.get(target),site=rec.nurseries.find(b=>b.parent.guild===guild);
  s.agents=group(s,target);
  rec.nurseries=[site];
  land.climate.dayOfYear=site.start;
  s.syncCalendar();
  land.climate.dayOfYear+=site.plan.eggs;
  s.syncCalendar();
  const fry=site.children[0],size=fry.len;
  const a=site.parent;
  a.foodSector=target;
  assert.ok(consumePrey({guild:'royalTerns',speciesId:'royal-tern',x:a.x,y:.12,z:a.z,energy:.4},a,.38,{ecology:s.ecology}));
  if(away)leave(s,target);
  s=reload(s);
  if(away)s.spawnSector(2,land);
  const young=group(s,target).find(b=>b.slot===fry.slot);
  assert.ok(!young.natalSite);
  close(young.len*young.sizeScale,size);
  s.ecology.ecoHours=.5;
  s.step(.05,land,null,{seaLevel:.1},s.ecology);
  assert.ok(young.len*young.sizeScale>size && young.len*young.sizeScale<size+.001);
 }
});

test('a raised sand bank closes a previously sampled route until excavated',()=>{
 const s=setup();
 advance(s,-.33);advance(s,-.33);
 const bed=s.land.height.bind(s.land),edit={version:0};
 const pond=group(s,source)[0];
 let blocked=true;
 s.land._sandTerrainRef=edit;
 s.land.height=(x,z)=>blocked && Math.abs(Math.hypot(x-pond.basinX,z-pond.basinZ)-4)<.6?1:bed(x,z);
 for(let i=0;i<48;i++)advance(s,.3);
 assert.equal(group(s,target).length,0);
 assert.ok(s.swaleRoutes.cache.size>0);
 blocked=false;
 edit.version++;
 for(let i=0;i<48;i++)advance(s,.3);
 assert.ok(group(s,target).length>0);
 assert.equal(group(s,target).length+group(s,source).length,4);
});
