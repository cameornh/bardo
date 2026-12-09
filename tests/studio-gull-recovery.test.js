import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {hourlyLocalMeal,foodSupply} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT,changeFood,reserve,carrionBins} from '../src/asset-studio/coastal-food.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const guild='laughingGulls',key='gulf:0',next='gulf:1',seed=2187;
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
const birds=(s,k=key)=>s.gullFlocks.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>birds(s,k).map(a=>[a.slot,a.age,a.len,a.energy,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild)a.age+=h;
 const births=s.ecology.energyFlow.births;
 s.exchangeGulls(h);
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
const shore=['moleCrabs','ghostCrabs','hermitCrabs','coquinaClams','marshPeriwinkles'];
function strip(e,k=key,keep){
 if(keep!=='carrion')for(const bin of carrionBins){
  const moved=-changeFood(e,bin,k,-5);
  close(changeFood(e,bin,'gulf:3',moved),moved);
 }
 for(const id of [...shore,'beachHoppers','wrack','baitfish'])if(id!==keep)remove(e,id,k);
}
const supply=e=>foodSupply(e,guild,'laughing-gull',key);
test('alternative meals support a depleted strand only where food is available',t=>{
 for(const id of ['wrack','beachHoppers','baitfish','carrion','none']){
  const e=setup().ecology;
  strip(e,key,id);
  t.diagnostic(id+' '+supply(e));
  assert.equal(supply(e)>.14,id!=='none');
  if(id==='baitfish')assert.ok(hourlyLocalMeal(e,guild,id,key)>0);
 }
});
test('a gull can take shallow fish after a shortage and pays the local school once',()=>{
 for(const mode of ['normal','shallow','deep']){
  const s=setup(),a=s.agents[0],land=s.land,ecology=s.ecology;
  for(const id of shore){
   if(mode==='normal')changeFood(ecology,id,key,.01);
   else remove(ecology,id);
  }
  Object.assign(a,{energy:.15,satiation:.1,fear:0,foodSector:key,activity:1,state:'searching'});
  a.cyber.activeDrive='forage';
  const prey={id:9876,speciesId:'baitfish',guild:'baitfish',x:a.x+.1,z:a.z,foodSector:key,alive:true};
  prey.y=land.height(prey.x,prey.z)+.02;
  const ctx={land,ecology,time:1,seaLevel:0,windSpd:1,windX:1,windZ:0,forageFish:[prey],carcasses:[],
   alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,
   waterHeightAtFn:(_,l,x,z)=>l.height(x,z)+(x===prey.x?(mode==='deep'?.4:.05):-.1)};
  const stock=k=>ecology.foodAt('baitfish',k),before=stock(key),other=stock(next);
  updateAgentAI(a,.05,ctx);
  assert.equal(prey.alive,mode!=='shallow',mode+' '+a.stateLabel);
  const paid=ecology.seabirdBudgets[guild].observed.baitfish??0;
  assert.equal(paid>0,mode==='shallow');
  close(before-stock(key),paid*PATCH_COUNT);
  close(other,stock(next));
  close(reload(s).ecology.seabirdBudgets[guild].observed.baitfish??0,paid);
 }
});
test('surviving gulls recolonize richer stretches consistently across visits',t=>{
 for(const mode of ['richer','empty','no donor']){
  let reference;
  for(const away of [[],[key],[next],[key,next]]){
   let s=setup(true);
   remove(s.ecology,guild);
   if(mode==='no donor')remove(s.ecology,guild,next);
   if(mode==='empty')strip(s.ecology);
   for(const k of away)leave(s,k);
   const history=[];
   for(let i=1;i<=120;i++){
    if(i===25)strip(s.ecology,next,'baitfish');
    const sum=()=>s.ecology.foodAt(guild,key)+s.ecology.foodAt(guild,next),before=sum();
    tick(s);
    close(sum(),before);
    history.push([census(s,key),census(s,next),s.ecology.foodAt(guild,key)]);
    if(away.length && (i===18||i===80))s=reload(s);
   }
   if(!reference)reference=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,reference[i]);
   for(const k of away)s.spawnSector(k===key?0:1,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
  }
  const first=(reference.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(JSON.stringify({mode,first}));
  assert.equal(first>0,mode==='richer');
 }
});
test('dependent chicks hatch once, and a sustained food shortage costs the brood',()=>{
 for(const hungry of [true,false])for(const away of [false,true]){
  let s=setup();
  const site=s.agents.find(a=>a.brood).brood,start=site.start;
  site.parent.energy=.95;
  s.land.climate.dayOfYear=start;s.syncCalendar();
  assert.equal(site.phase,'eggs');
  if(away){leave(s,key);s=reload(s);}
  s.land.climate.dayOfYear=start+25;s.syncCalendar();
  const chicks=()=>birds(s).filter(a=>a.dependent||a.natalSite);
  assert.equal(chicks().length,3);
  if(hungry)strip(s.ecology);
  for(let i=0;i<80;i++){
   tick(s);
   if(i===16)s=reload(s);
  }
  if(away)s.spawnSector(0,s.land);
  s.syncCalendar();
  assert.equal(chicks().length,hungry?0:3);
  assert.equal(s.ecology.energyFlow.deaths,hungry?3:0);
 }
});

test('a fed parent incubates and a brief interruption does not erase the brood',()=>{
 const s=setup(),land=s.land,a=s.agents.find(b=>b.brood),site=a.brood;
 Object.assign(a,{x:site.x,z:site.z,energy:.96,satiation:.9,fear:0,activity:1});
 land.climate.dayOfYear=site.start;s.syncCalendar();
 a.cyber.activeDrive='forage';
 updateAgentAI(a,.05,{land,ecology:s.ecology,time:1,seaLevel:0,windSpd:1,windX:1,windZ:0,carcasses:[],
  alongWorldFn:()=>a.homeAlong,worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>0});
 assert.equal(a.state,'incubating');
 land.climate.dayOfYear=site.start+25;s.syncCalendar();
 a.carried=true;
 tick(s,2);
 assert.equal(birds(s).filter(b=>b.natalSite).length,3);
 assert.ok(site.children.every(b=>b.shortageHours===2));
 a.carried=false;
 tick(s,3);
 assert.ok(site.children.every(b=>b.shortageHours===0));
});

test('a local food gap reduces nesting even with a well-fed regional population',()=>{
 const e=world(seed,145);
 strip(e);
 e.step(.25,{dayOfYear:145});
 const eggs=k=>e.foodAt(guild+'.eggs',k);
 assert.ok(eggs(key)<eggs(next));
 for(const err of Object.values(e.seabirdBalance(guild)))close(err);
});

test('an adult with eggs stays even when an adjacent stretch has better food',()=>{
 for(const away of [false,true]){
  let s=setup(true);
  const site=s.agents.find(a=>a.brood && a.sectorKey===key).brood;
  site.parent.energy=.96;
  s.land.climate.dayOfYear=site.start;s.syncCalendar();
  strip(s.ecology,key,'baitfish');
  remove(s.ecology,guild,next);
  if(away){leave(s,key);leave(s,next);}
  for(let i=0;i<120;i++){
   tick(s);
   if(i===44)s=reload(s);
  }
  const parent=birds(s).find(a=>a.brood||a.pouch);
  assert.equal((parent.brood??parent.pouch).remaining,3);
  assert.equal(birds(s,next).length,1);
 }
});

test('an exhausted coast loses adult residents once and stays empty after reload',()=>{
 for(const away of [false,true]){
  let s=setup();
  const initial=birds(s).length;
  strip(s.ecology);
  if(away)leave(s,key);
  for(let i=0;i<300;i++){
   tick(s);
   if(i===100)s=reload(s);
  }
  if(away)s.spawnSector(0,s.land);
  s=reload(s);
  assert.equal(birds(s).length,0);
  assert.equal(s.ecology.energyFlow.deaths,initial);
  close(s.ecology.foodAt(guild,key),.02);
 }
});
