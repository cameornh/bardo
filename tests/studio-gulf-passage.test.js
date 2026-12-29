import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceMigration,briefSquidSurvey,catchBriefSquid,passageError,removeVisitor,schoolShare} from '../src/asset-studio/coastal-migration.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {visitorPresent} from '../src/asset-studio/wildlife-presence.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const fish='spanish-mackerel',squid='brief-squid',ray='cownose-ray';
const summer={season:{day:155},waterTempC:26},winter={season:{day:12},waterTempC:12};
const ids=[ray,fish,squid],site='gulf:0',other='gulf:8';
const live=()=>new CoastalEcologySim({naturalOrigins:true,briefSquid:true,barrierWildlife:true});
const close=(x,y=0,eps=1e-11)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const stock=(e,id,key)=>e.migration[id].mass*schoolShare(e.migration[id],key);
function reload(e){
 const copy=live();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function check(e){
 close(passageError(e));
 for(const c of Object.values(e.migration)){
  if(!c.mass)continue;
  const w=Object.values(c.schools??{});
  assert.ok(w.length<=PATCH_COUNT/2&&w.every(s=>s>=0));
  close(w.reduce((a,b)=>a+b,0)+(PATCH_COUNT-w.length)*(c.pooled??1),PATCH_COUNT);
 }
}
function wait(e,hours,forcing,step=.25){
 for(let h=0;h<hours;h+=step)advanceMigration(e,step,forcing);
 check(e);
}

test('a winter departure returns the surviving mass and the next visit spends that same shelf',()=>{
 const e=live();
 wait(e,24,summer);
 for(const id of ids){
  const c=e.migration[id];
  assert.ok(c.mass>0&&c.meals>0);
  const v={speciesId:id,visit:c.visits,foodSector:site,schoolSize:3};
  const opening=stock(e,id,site),far=stock(e,id,other);
  assert.ok(removeVisitor(e,v));
  assert.ok(!removeVisitor(e,v));
  close(stock(e,id,site),opening*2/3);
  close(stock(e,id,other),far);
 }
 const total=ids.map(id=>e.migration[id].mass+e.migration[id].shelf.mass);
 advanceMigration(e,0,winter);
 check(e);
 for(const [i,id] of ids.entries()){
  const c=e.migration[id];
  close(c.mass);close(c.shelf.mass,total[i]);
  assert.equal(c.schools,undefined);
 }
 wait(e,24*12,winter);
 const copy=reload(e);
 for(const w of [e,copy]){
  const before=ids.map(id=>w.migration[id].shelf.mass);
  advanceMigration(w,0,summer);
  for(const [i,id] of ids.entries()){
   const c=w.migration[id];
   assert.ok(c.mass>0&&c.visits===2);
   close(c.mass+c.shelf.mass,before[i]);
  }
  wait(w,8,summer);
 }
 assert.deepEqual(e.migration,copy.migration);
});

test('offshore food, survival and lack of donors independently limit summer arrivals',t=>{
 const base=live();
 advanceMigration(base,0,winter);
 const rows={},slots={};
 for(const mode of ['fed','hungry','empty']){
  let e=reload(base);
  for(const {shelf:s} of Object.values(e.migration)){
   if(mode==='hungry')s.supply=0;
   if(mode==='empty'){s.deaths+=s.mass;s.mass=0;}
  }
  wait(e,24*45,winter);
  e=reload(e);
  wait(e,24*45,winter);
  advanceMigration(e,0,summer);
  rows[mode]=ids.map(id=>e.migration[id].mass);
  slots[mode]=ids.map(id=>{
   // Identical encounter slots on a submerged stretch. A supply loss
   // should be visible even if the local prey and temperature are ideal.
   return Array.from({length:100},(_,i)=>visitorPresent({speciesId:id,x:0,z:0,
    visit:e.migration[id].visits,rank:(i+.5)/100,bed:-3,surface:0,size:.2},e)).filter(Boolean).length;
  });
  if(mode==='empty'){
   assert.match(briefSquidSurvey(e),/No brief squid/);
   wait(e,24*90,summer);
   for(const c of Object.values(e.migration)){
    close(c.mass);close(c.shelf.mass);
    assert.equal(c.visits,1);
   }
  }
  check(e);
 }
 for(const i of ids.keys()){
  assert.ok(rows.fed[i]>rows.hungry[i]&&rows.hungry[i]>0);
  assert.ok(slots.fed[i]>slots.hungry[i]&&slots.hungry[i]>0);
  assert.equal(slots.empty[i],0);
  close(rows.empty[i]);
 }
 t.diagnostic(JSON.stringify({rows,slots}));
});

test('offshore recovery converges under smaller time steps and retains a loss into the next visit',()=>{
 const e=live();
 advanceMigration(e,0,winter);
 const hit=reload(e);
 for(const {shelf:s} of Object.values(hit.migration)){
  s.deaths+=s.mass*.5;s.mass*=.5;
 }
 const hour=reload(hit),fine=reload(hit);
 for(const w of [e,hit,hour,fine]){
  wait(w,24*30,winter,w===hour?1:w===fine?.125:.25);
  advanceMigration(w,0,summer);
 }
 for(const id of ids){
  const full=e.migration[id].mass,back=hit.migration[id].mass;
  assert.ok(back>full*.5&&back<full);
  const reference=fine.migration[id].mass;
  assert.ok(Math.abs(reference-back)<Math.abs(reference-hour.migration[id].mass));
  close(back/reference,1,.0001);
 }
});

test('a squid taken across a sector boundary repays only that stretch and cannot be taken twice',()=>{
 const e=live();
 const swimmer=(id,d,size)=>({speciesId:id,guild:id,x:d*ALONG_DIR_X,z:d*ALONG_DIR_Z,y:-1,
  homeX:0,homeZ:0,route:0,phase:0,size,yaw:0,visibility:1,presence:1,rank:0,
  visit:e.migration[id].visits,bed:-2,surface:0,satiation:.1,digestUntil:0});
 const prey=swimmer(squid,.06,.065),predator=swimmer(fish,-.06,.25);
 const ctx={ecology:e,land:{height:()=>-2},time:1,seaLevel:0,habitatTravel:true};
 const near=stock(e,squid,site),far=stock(e,squid,'gulf:-1');
 const before=e.migration[fish].mass;
 stepGulfHunters([predator],.01,ctx,[prey]);
 const row=e.migration[squid].audit.rows[fish];
 assert.ok(row.observed>0&&prey.consumedVisit===prey.visit&&!visitorPresent(prey,e));
 close(near-stock(e,squid,site),row.observed*PATCH_COUNT);
 close(far,stock(e,squid,'gulf:-1'));
 close(e.migration[fish].mass-before,row.gain);
 assert.ok(!removeVisitor(e,prey));
 assert.equal(catchBriefSquid(e,1,site),0);
 assert.equal(catchBriefSquid(e,1,'bay:2'),0);
 assert.ok(catchBriefSquid(e,1,other)>0);
 const copy=reload(e);
 for(const w of [e,copy]){
  const payment=w.foodPatches.baitfish.cells[site].squidCatch.paid;
  wait(w,.25,summer);
  assert.ok(w.foodPatches.baitfish.cells[site].squidCatch.paid<payment);
  wait(w,.25,summer);
  assert.equal(w.foodPatches.baitfish.cells[site].squidCatch,undefined);
  assert.ok(w.energyFlow.replacedFeeding>0);
  assert.ok(w.migration[squid].audit.rows[fish].background>0);
  assert.ok(catchBriefSquid(w,1,site)>0);
  advanceMigration(w,0,winter);
  assert.equal(w.foodPatches.baitfish.cells[site].squidCatch,undefined);
  check(w);
 }
 assert.deepEqual(copy.migration,e.migration);
});

test('no encounter between disjoint schools, even when both predators are abundant regionally',()=>{
 const e=live();
 trackHabitat(e,'baitfish',site);
 trackHabitat(e,'baitfish',other);
 for(const [id,where] of [[fish,site],[squid,other]]){
  const c=e.migration[id];
  c.schools=Object.fromEntries(e.foodPatches.baitfish.keys.map(k=>[k,k===where?PATCH_COUNT:0]));
  c.remainder=c.pooled=0;
 }
 assert.equal(catchBriefSquid(e,1,site),0);
 assert.equal(catchBriefSquid(e,1),0);
 wait(e,2,summer);
 close(e.migration[fish].squidMeals??0);
 assert.ok(e.migration[fish].meals>0&&e.migration[squid].meals>0);
 const w=reload(e),c=w.migration[squid];
 c.schools={...w.migration[fish].schools};
 wait(w,2,summer);
 assert.ok(c.predation>0);
 close(c.predation,w.migration[fish].squidMeals);
});

test('crossing the map limit pools distant schools without diluting a local catch or inventing stock',()=>{
 const e=live();
 const b=e.migration[squid],start=b.mass;
 let loss=0;
 for(let i=0;i<PATCH_COUNT+4;i++){
  const key='gulf:'+i;
  const before=stock(e,squid,key);
  assert.ok(removeVisitor(e,{speciesId:squid,foodSector:key,visit:b.visits,schoolSize:3}));
  close(stock(e,squid,key),before*2/3);
  loss+=before/(3*PATCH_COUNT);
  check(e);
 }
 close(start-b.mass,loss);
 close(b.audit.external,loss);
 const copy=reload(e);
 for(const w of [e,copy]){
  trackHabitat(w,'baitfish','bay:1');
  wait(w,2,summer);
  close(stock(w,squid,'bay:1'));
  assert.ok(w.migration[fish].squidMeals>0);
 }
 assert.deepEqual(copy.migration,e.migration);
});

test('a visible catch leaves distant feeding unchanged through the next search',()=>{
 const a=live(),b=live();
 for(const w of [a,b]){
  for(const k of [site,other])trackHabitat(w,'baitfish',k);
  advanceMigration(w,0,summer);
 }
 const paid=catchBriefSquid(a,1,site);
 assert.ok(paid>0);
 for(const w of [a,b])wait(w,.5,summer);
 // The paid school can still move and feed on baitfish. Across a gap
 // there is no route by which this catch can reduce the distant hunt.
 for(const id of [fish,squid])close(stock(a,id,other),stock(b,id,other));
 close(a.energyFlow.replacedFeeding,paid,paid*.001);
 close(a.migration[fish].squidMeals,b.migration[fish].squidMeals,paid*.001);
 for(const w of [a,b])for(const v of Object.values(residuals(w)))close(v,0,1e-9);
});

test('a full sediment pool exports the uneaten share and the transfer check detects broken counter-entries',()=>{
 const e=live();
 e.resources.sedimentFood=5;
 const cost=catchBriefSquid(e,1,site);
 const row=e.migration[squid].audit.rows[fish];
 close(row.recycled);close(row.overflow,cost-row.gain);
 close(residuals(e).migration);
 row.overflow+=.001;
 close(residuals(e).migration,.001);
 row.overflow-=.001;
 e.migration[squid].audit.external+=.01;
 close(passageError(e),.01);
 e.migration[squid].audit.external-=.01;
 e.migration[fish].shelf.mass-=.003;
 close(passageError(e),.003);
});

test('an older save keeps its live visit, previous catches and unused payment across migration',()=>{
 const old=new CoastalEcologySim({briefSquid:true});
 assert.ok(catchBriefSquid(old,.000001,site)>0);
 const e=reload(old);
 for(const id of ids){
  const {shelf,audit,...existing}=e.migration[id];
  assert.ok(shelf.mass>0);
  assert.deepEqual(existing,old.migration[id]);
 }
 const copy=reload(e);
 for(const w of [e,copy]){
  wait(w,1,summer);
  close(w.migration[fish].squidCredit);
  wait(w,24,winter);
 }
 assert.deepEqual(copy.migration,e.migration);
});
