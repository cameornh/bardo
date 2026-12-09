import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {hourlyLocalMeal,foodSupply} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT,reserve} from '../src/asset-studio/coastal-food.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {walkChick} from '../src/asset-studio/shorebird-brood.js';
import {world} from '../tools/coastal-recovery.mjs';

const guild='royalTerns',key='gulf:0',next='gulf:1',seed=2187;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(pair=false){
 const land=new Wetland(seed,{dayOfYear:60,solarHour:12}),s=new CoastalFaunaSim(seed);
 s.ecology=world(seed,60);
 s.spawnSector(0,land);
 if(pair)s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)Object.assign(a,{age:10,energy:.55,airborne:false,airY:0});
 for(const rec of s.sectorRecords.values())rec.nurseries=rec.nurseries.filter(n=>n.parent.guild===guild);
 return s;
}
function leave(s,k){
 archiveSector(s,k);
 s.sectorRecords.delete(k);s.loadedSectors.delete(k);
 s.agents=s.agents.filter(a=>a.sectorKey!==k);
}
function reload(s){
 const copy=new CoastalFaunaSim(seed);
 copy.restorePopulation(JSON.parse(JSON.stringify(s.populationSnapshot())),s.land,world(seed,60));
 return copy;
}
const birds=(s,k=key)=>s.ternFlocks.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>birds(s,k).map(a=>[a.slot,a.age,a.len,a.energy,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild)a.age+=h;
 const births=s.ecology.energyFlow.births;
 s.exchangeTerns(h);
 assert.equal(s.ecology.energyFlow.births,births);
 const e=s.ecology;
 for(const err of Object.values(e.seabirdBalance(guild)))close(err);
 close(e.marineBalance());
 for(const err of Object.values(e.shoreBalance()))close(err);
}
function remove(e,id,k=key){
 e.transfer(id,null,5,0,undefined,k,0,false,true);
 close(e.foodAt(id,k),reserve(id));
}
const secondary=['surfFish','pinfish','sheepsheadMinnows','seagrassShrimp'];
function strip(e,k=key){
 for(const id of ['baitfish',...secondary])remove(e,id,k);
}
test('losing baitfish redirects search, but costs food and clouded water costs more',()=>{
 const e=setup().ecology,meal=id=>hourlyLocalMeal(e,guild,id,key);
 const food=()=>foodSupply(e,guild,'royal-tern',key);
 e.cycles.waterTurbidity=0;
 const full=food(),base=secondary.map(meal);
 remove(e,'baitfish');
 close(meal('baitfish'));
 for(const [i,id] of secondary.entries())assert.ok(meal(id)>base[i],id);
 const clear=food(),fish=meal('pinfish');
 e.cycles.waterTurbidity=.95;
 assert.ok(full>clear && clear>food() && food()>0 && meal('pinfish')<fish);
 strip(e);
 close(food());
});

test('only surviving terns relocate, with identical timing and reserves after reload',t=>{
 for(const mode of ['rich','bare','no donor']){
  let reference;
  for(const away of [[],[key],[next],[key,next]]){
   let s=setup(true);
   remove(s.ecology,guild);
   if(mode==='no donor')remove(s.ecology,guild,next);
   if(mode==='bare')strip(s.ecology);
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=240;i++){
    if(i===25)remove(s.ecology,'baitfish',next);
    const sum=()=>s.ecology.foodAt(guild,key)+s.ecology.foodAt(guild,next),before=sum();
    tick(s);
    close(sum(),before);
    history.push([census(s,key),census(s,next),s.ecology.foodAt(guild,key)]);
    if(away.length && (i===18||i===204))s=reload(s);
   }
   if(!reference)reference=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,reference[i]);
   for(const k of away)s.spawnSector(k===key?0:1,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
  }
  const first=(reference.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(mode+' first arrival '+first);
  assert.equal(first>12,mode==='rich');
  if(mode!=='rich')close(first);
 }
});

function brood(s){
 const a=birds(s)[0],site=a.brood;
 a.energy=.98;
 s.land.climate.dayOfYear=site.start;s.syncCalendar();
 assert.equal(site.remaining,1);
 return site;
}
test('single-egg brood, starvation and local extinction persist across absences',()=>{
 for(const hungry of [false,true])for(const away of [false,true]){
  let s=setup();
  const site=brood(s);
  if(away){leave(s,key);s=reload(s);}
  s.land.climate.dayOfYear=site.start+31;s.syncCalendar();
  assert.equal(birds(s).length,2);
  if(hungry)strip(s.ecology);
  for(let i=0;i<240;i++){
   tick(s);
   if(i===18 || i===104)s=reload(s);
   if(i===70)assert.equal(birds(s).length,hungry?1:2);
  }
  if(away)s.spawnSector(0,s.land);
  s.syncCalendar();
  assert.equal(birds(s).length,hungry?0:2);
  assert.equal(s.ecology.energyFlow.deaths,hungry?2:0);
  if(hungry)close(s.ecology.foodAt(guild,key),.02);
 }
});

function flight(s,mode){
 const a=birds(s)[0],land=s.land,ecology=s.ecology;
 const [x,z]=worldAtShore(land,-17,a.homeAlong);
 Object.assign(a,{x,z,y:3.8,yaw:0,speed:0,airborne:true,energy:.26,satiation:.14,fear:0,foodSector:key,diveCooldown:0});
 a.cyber.activeDrive='forage';
 remove(ecology,'baitfish');
 const prey={id:9876,speciesId:'pinfish',guild:'pinfish',x:x+1.15,y:-.36,z,foodSector:key,alive:true};
 ecology.cycles.waterTurbidity=mode==='murky'?.97:0;
 const ctx={land,ecology,time:0,seaLevel:0,windSpd:0,windX:0,windZ:0,fishSurface:[prey],
  alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>0};
 const step=()=>{ctx.time+=.025;updateAgentAI(a,.025,ctx);};
 const before=ecology.foodAt('pinfish',key),other=ecology.foodAt('pinfish',next);
 step();
 assert.equal(a.divePhase,mode==='murky'?'patrol':'diving');
 for(let i=0;i<50 && a.divePhase==='diving';i++){
  if(mode==='escape' && a.y<.85)prey.y=-1;
  step();
 }
 const paid=ecology.seabirdBudgets[guild].observed.pinfish??0;
 assert.equal(prey.alive,mode!=='clear',mode+' '+a.stateLabel);
 assert.equal(paid>0,mode==='clear');
 close(before-ecology.foodAt('pinfish',key),paid*PATCH_COUNT);
 close(other,ecology.foodAt('pinfish',next));
 return {step,paid};
}
test('poor visibility prevents a dive and a last-second escape prevents a charge',()=>{
 for(const mode of ['murky','escape'])flight(setup(),mode);
});
test('a successful dive feeds a hungry chick and its cost survives a save',()=>{
 const s=setup(),site=brood(s);
 s.land.climate.dayOfYear=site.start+31;s.syncCalendar();
 const chick=site.children[0];
 Object.assign(chick,{satiation:.15,hatchProgress:1,fear:0});
 const {step,paid}=flight(s,'clear');
 const parent=site.parent;
 assert.ok(parent.billMeal>0);
 const saved=reload(s);
 close(birds(saved).find(a=>a.brood).billMeal,parent.billMeal);
 const carried=parent.billMeal;
 for(let i=0;i<800 && parent.airborne;i++)step();
 assert.equal(parent.state,'brood-guard');
 for(let i=0;i<50;i++){
  step();
  walkChick(chick,.025,s.land,i*.025,null,0,s.ecology);
 }
 assert.ok(parent.billMeal<carried);
 assert.ok(chick.satiation>.15 && s.ecology.energyFlow.provisioned>0);
 const copy=reload(s);
 close(copy.ecology.seabirdBudgets[guild].observed.pinfish,paid);
 close(birds(copy).find(a=>a.natalSite).satiation,chick.satiation);
});

test('leaving during a return trip delivers the reserved fish once, without another catch',()=>{
 let s=setup();
 const site=brood(s);
 s.land.climate.dayOfYear=site.start+31;s.syncCalendar();
 const chick=site.children[0];
 Object.assign(chick,{satiation:.15,hatchProgress:1});
 const {paid}=flight(s,'clear'),carried=site.parent.billMeal;
 assert.ok(carried>0);
 leave(s,key);
 s=reload(s);
 tick(s);
 s=reload(s);
 tick(s);
 close(s.ecology.energyFlow.provisioned,carried);
 close(s.ecology.seabirdBudgets[guild].observed.pinfish,paid);
 s.spawnSector(0,s.land);
 close(birds(s).find(a=>a.natalSite).satiation,.15+carried/.38);
 close(birds(s).find(a=>a.brood).billMeal);
});

test('local prey loss reduces tern laying even with food elsewhere',()=>{
 const e=world(seed,145);
 strip(e);
 e.step(.25,{dayOfYear:145});
 assert.ok(e.foodAt(guild+'.eggs',key)<e.foodAt(guild+'.eggs',next));
 for(const err of Object.values(e.seabirdBalance(guild)))close(err);
});
