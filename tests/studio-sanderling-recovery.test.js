import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {hourlyLocalMeal,foodSupply} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT,relocateResident} from '../src/asset-studio/coastal-food.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const guild='shorebirds',key='gulf:0',next='gulf:1',seed=2187;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(pair=false){
 const land=new Wetland(seed,{dayOfYear:60,solarHour:12}),s=new CoastalFaunaSim(seed);
 s.ecology=world(seed,60);
 s.spawnSector(0,land);
 if(pair)s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)Object.assign(a,{age:10,energy:.55,airborne:false,airY:0});
 for(const rec of s.sectorRecords.values())rec.nurseries=[];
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
const birds=(s,k=key)=>s.sanderlingFlocks.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>birds(s,k).map(a=>[a.slot,a.age,a.len,a.energy,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild)a.age+=h;
 const births=s.ecology.energyFlow.births;
 s.exchangeSanderlings(h);
 assert.equal(s.ecology.energyFlow.births,births);
 const e=s.ecology;
 for(const err of Object.values(e.seabirdBalance(guild)))close(err);
 close(e.marineBalance());
 for(const err of Object.values(e.shoreBalance()))close(err);
}
function remove(e,id,k=key){
 e.transfer(id,null,5,0,undefined,k,0,false,true);
 close(e.foodAt(id,k),.02);
}
const buried=['moleCrabs','coquinaClams','bedWorms'];
test('ebb exposes buried prey, hoppers buffer the flood until overwash',()=>{
 const e=setup().ecology;
 const meals=(rate,overwashRisk=0)=>{
  e.tide={tideRateMPerHr:rate,overwashRisk};
  return [...buried,'beachHoppers'].map(id=>hourlyLocalMeal(e,guild,id,key));
 };
 const ebb=meals(-.08),flood=meals(.08);
 for(let i=0;i<3;i++)assert.ok(ebb[i]>flood[i]);
 close(ebb[3],flood[3]);
 for(const id of buried.slice(0,2))remove(e,id);
 assert.ok(meals(.08)[3]>flood[3]);
 assert.ok(meals(.08,1)[3]<flood[3]);
});
test('nearby survivors move to a richer wrack line without creating birds or biomass',t=>{
 for(const mode of ['wrack','equal','no donor']){
  let reference;
  for(const away of [[],[key],[next],[key,next]]){
   let s=setup(true);
   remove(s.ecology,guild);
   if(mode==='no donor')remove(s.ecology,guild,next);
   for(const k of [key,next])for(const id of buried.slice(0,2))remove(s.ecology,id,k);
   const initial=mode==='no donor'?0:birds(s,next).length;
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=192;i++){
    const e=s.ecology;
    if(i===49 && mode!=='equal')remove(e,'beachHoppers',next);
    if(i===73 && mode!=='equal')assert.ok(relocateResident(e,'beachHoppers','gulf:2',next,2)>0);
    const sum=()=>e.foodAt(guild,key)+e.foodAt(guild,next),before=sum();
    tick(s);
    close(sum(),before);
    const here=census(s,key),there=census(s,next);
    assert.equal(here.length+there.length,initial);
    if(i<=48)assert.equal(here.length,0);
    history.push([here,there,e.foodAt(guild,key)]);
    if(away.length && (i===36||i===80))s=reload(s);
   }
   if(!reference)reference=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,reference[i]);
   for(const k of away)s.spawnSector(k===key?0:1,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
  }
  const first=(reference.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(JSON.stringify({mode,first}));
  assert.equal(first>0,mode==='wrack');
 }
});
test('shortages persist through a reload, hoppers sustain the flock and an empty shore cannot',()=>{
 for(const wrack of [true,false])for(const away of [true,false]){
  let s=setup();
  const count=s.agents.length;
  for(const id of buried)remove(s.ecology,id);
  if(!wrack)remove(s.ecology,'beachHoppers');
  assert.equal(foodSupply(s.ecology,guild,'sanderling',key)>.18,wrack);
  if(away)leave(s,key);
  for(let i=0;i<160;i++){
   tick(s);
   if(i===49)s=reload(s);
  }
  assert.equal(birds(s).length,wrack?count:0);
  assert.equal(s.ecology.energyFlow.deaths,wrack?0:count);
 }
});
test('seasonal vacancies fill only from surviving migrants, once across absences and saves',t=>{
 for(const extinct of [false,true]){
  let reference;
  for(const away of [false,true]){
   let s=setup();
   if(extinct)s.ecology.transfer(guild,null,5,0);
   if(away)leave(s,key);
   const history=[];
   for(let h=1;h<=360;h++){
    const e=s.ecology;
    e.step(1,{dayOfYear:h<=180?175:280});
    const before=e.guilds[guild];
    tick(s,1);
    close(before,e.guilds[guild]);
    history.push([census(s,key),e.foodAt(guild,key),e.seabirdBudgets[guild].away]);
    if(away && (h===120||h===210||h===280))s=reload(s);
   }
   if(!reference)reference=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,reference[i]);
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
  }
  assert.equal(reference[179][0].length,0);
  const first=reference.slice(180).findIndex(row=>row[0].length)+1;
  t.diagnostic(JSON.stringify({extinct,first}));
  assert.equal(first>0,!extinct);
 }
});
test('a live sanderling catches a hopper on dry wrack and charges the prey stretch once',()=>{
 const s=setup(),e=s.ecology,a=s.agents[0],land=s.land;
 Object.assign(a,{energy:.18,satiation:.1,fear:0,foodSector:key,activity:1});
 a.cyber.activeDrive='forage';
 const prey={id:9876,speciesId:'beach-hopper',guild:'beachHoppers',x:a.x+.08,y:a.y,z:a.z,foodSector:next,alive:true};
 const ctx={land,ecology:e,time:1,seaLevel:0,windSpd:1,windX:1,windZ:0,hoppers:[prey],
  alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>land.height(a.x,a.z)-.2};
 const stock=k=>e.foodAt(prey.guild,k),before=stock(next),here=stock(key);
 updateAgentAI(a,.05,ctx);
 assert.equal(prey.alive,false);
 updateAgentAI(a,.05,ctx);
 const paid=e.seabirdBudgets[guild].observed.beachHoppers;
 assert.ok(paid>0);
 close(before-stock(next),paid*PATCH_COUNT);
 close(here,stock(key));
});

test('a shortage widens the live search on dry sand, but a flooded hopper is out of reach',()=>{
 for(const mode of ['normal','scarce','flooded']){
  const s=setup(),ecology=s.ecology,a=s.agents[0],land=s.land;
  if(mode!=='normal')for(const id of buried.slice(0,2))remove(ecology,id);
  Object.assign(a,{energy:.18,satiation:.1,fear:0,foodSector:key,activity:1});
  a.cyber.activeDrive='forage';
  const prey={id:9876,speciesId:'beach-hopper',guild:'beachHoppers',x:a.x+.95,y:a.y,z:a.z,foodSector:key,alive:true};
  updateAgentAI(a,.05,{land,ecology,time:1,seaLevel:0,windSpd:1,windX:1,windZ:0,hoppers:[prey],
   alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,
   waterHeightAtFn:(_,l,x,z)=>l.height(x,z)+(mode==='flooded' && x===prey.x?.05:-.2)});
  assert.equal(a.state==='probing',mode==='scarce');
  assert.ok(prey.alive);
 }
});
