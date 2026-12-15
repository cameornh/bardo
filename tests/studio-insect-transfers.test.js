import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {advanceInsects,stepInsects,canSing} from '../src/asset-studio/coastal-insects.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {Ray,Vector3} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const cricket='sand-field-cricket',cone='marsh-conehead',day=220;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function actor(kind){
 return {kind,x:0,z:0,y:kind===cone?1.7:1.007,bed:1,perch:.7,rank:.01,voice:0,
  homeX:0,homeZ:0,phase:0,yaw:0,alarm:0,hop:0,travel:0,rest:10};
}
function visit(e,sites,time,windSpeed=2,seaLevel=0){
 stepInsects(sites,.04,{land:{height:()=>1},ecology:e,stimuli:{},foodSector:site,time,windSpeed,seaLevel});
}
const tick=(e,windSpeed=2)=>advanceInsects(e,.25,day,{airTemperature:27,windSpeed});

test('actors only graze paid local rations, including during a litter-only recovery',()=>{
 const e=world(2187,day),a=actor(cricket),b=actor(cone);
 visit(e,[a,b],0);
 assert.ok(!a.feeding&&!b.feeding);
 for(const food of ['duneFloraVigor','swaleFloraVigor','detritusPool'])changeFood(e,food,site,-5);
 e.startShoreBudget();
 tick(e);
 visit(e,[a,b],0);
 assert.ok(!a.feeding&&!b.present);
 assert.equal(e.insectBudgets[cricket].rations[site].fraction,0);
 assert.ok(e.insectBudgets[cone].rations.rest.fraction>0);
 changeFood(e,'detritusPool',site,1.7/PATCH_COUNT);
 changeFood(e,'swaleFloraVigor',site,1/PATCH_COUNT);
 e.startShoreBudget();
 const before=e.cycles.swaleFloraVigor;
 tick(e);
 const paid=e.snapshot();
 visit(e,[a,b],0);
 assert.equal(a.feeding,'detritusPool');
 assert.equal(b.feeding,'swaleFloraVigor');
 assert.ok(!canSing(a)&&!canSing(b));
 close(before-e.cycles.swaleFloraVigor,e.insectBudgets[cone].leaves);
 close(e.insectBudgets[cricket].litter,e.shoreBudget.insectMeals);
 for(let i=0;i<120;i++)visit(e,[a,b],i*.04);
 assert.ok(canSing(a)&&canSing(b));
 assert.deepEqual(e.snapshot(),paid);
 changeFood(e,'detritusPool',site,-5);
 visit(e,[a,b],0);
 assert.equal(a.feeding,null);
 visit(e,[a,b],0,2,1.3);
 assert.ok(!a.present&&!b.present);
});

test('wind cover protects both cohorts, with height, jumping and swash checked again at contact',()=>{
 const e=world(2187,day),calm=reload(e);
 const a=actor(cricket),b=actor(cone);
 tick(e,16);tick(calm);
 for(const kind of [cricket,cone]){
  assert.ok((e.insectBudgets[kind].background.tigerBeetles??0)<calm.insectBudgets[kind].background.tigerBeetles);
 }
 visit(e,[a,b],3,16);
 assert.ok(a.sheltered&&b.sheltered&&!canSing(a)&&!canSing(b));
 const ctx={ecology:e,seaLevel:0};
 const beetle={x:0,y:1.015,z:0,guild:'tigerBeetles',energy:.3,satiation:.1};
 a.adult=false;
 const tryBite=()=>consumePrey(beetle,a,.01,ctx);
 assert.equal(tryBite(),false);
 a.sheltered=false;a.hop=.01;
 assert.equal(tryBite(),false);
 a.hop=0;ctx.seaLevel=1.1;
 assert.equal(tryBite(),false);
 ctx.seaLevel=0;beetle.y=1.3;
 assert.equal(tryBite(),false);
 beetle.y=1.015;
 assert.ok(tryBite());
 assert.equal(tryBite(),false);
 close(insectTransferError(e,cricket));
});

test('a paid beetle catch stays with its stretch when unspent neighbors are pooled',()=>{
 const e=world(2187,day),source=cricket+'.nymphs';
 assert.ok(e.recordPredation('tigerBeetles',cricket,.001,'nymphs',site));
 for(let i=3;i<120;i+=3)changeFood(e,source,'gulf:'+i,.1/PATCH_COUNT);
 const copy=reload(e);
 assert.ok(copy.foodPatches[source].cells[site]?.beetleHunts?.paid>0);
 tick(copy);
 assert.ok(copy.energyFlow.replacedFeeding>0);
 assert.equal(copy.foodPatches[source].cells[site].beetleHunts.paid,0);
});

test('active and archived callers retain paid feeding, shelter and vacancies on reload',()=>{
 for(const away of [false,true]){
  const land=new Wetland(2187,{dayOfYear:day,solarHour:22,airTemperature:26});
  const sim=new CoastalFaunaSim(2187),e=sim.ecology=world(2187,day);
  sim.spawnSector(0,land,'gulf');
  tick(e);
  const sites=sim.sectorRecords.get(site).callSites;
  const [a,b,c]=sites.filter(v=>v.kind===cricket).sort((u,v)=>u.rank-v.rank);
  const step=(v,time,windSpeed)=>stepInsects([v],.04,{land,time,windSpeed,seaLevel:0,stimuli:{},ecology:e,foodSector:site});
  for(let i=0;i<300&&!a.feeding;i++)step(a,i*.04,2);
  step(b,2,18);
  c.vacantUntil=6;step(c,2,2);
  assert.ok(a.feeding&&b.sheltered&&!c.present);
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(p=>p.sectorKey!==site);
  }
  const copy=new CoastalFaunaSim(2187);
  copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
  if(away)copy.spawnSector(0,land,'gulf');
  const restored=copy.sectorRecords.get(site).callSites;
  for(const v of [a,b,c]){
   const saved=restored.find(s=>s.rank===v.rank);
   for(const k of ['feeding','sheltered','vacantUntil','present','state'])assert.equal(saved[k],v[k]);
  }
  assert.deepEqual(copy.ecology.insectBudgets,e.insectBudgets);
 }
});

test('25 hours with four predators, two reloads and repeated visits match an unseen coast',t=>{
 const e=world(2187,day);
 for(const k of [cricket,cone]){
  for(const stage of ['nymphs','adults'])assert.ok(e.recordPredation('racerunners',k,.002,stage,site));
  assert.ok(e.recordPredation('tigerBeetles',k,.001,'nymphs',site));
  assert.ok(e.transfer(k,null,1e-7,0,'eggs',site,.25));
 }
 for(const meal of ['mouseCricket','cricket'])assert.ok(duneMeal(e,site,meal,day,27)>0);
 let copy=reload(e),peak=0,visits=0;
 const sites=[actor(cricket),actor(cone)];
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,day+Math.floor(i/96),i%96/4,.25);
   const errors=residuals(sim);
   for(const [key,x] of Object.entries(errors))assert.ok(Math.abs(x)<1e-9,key+' '+x);
   peak=Math.max(peak,errors.cricketTransfers,errors.coneheadTransfers);
  }
  visit(copy,sites,i*.39);
  if(sites.some(a=>a.feeding))visits++;
  if(i===46)copy=reload(copy);
 }
 assert.ok(visits>0);
 for(const k of ['insects','insectBudgets','duneBudgets','duneHunterBudgets','cycles','foodPatches'])assert.deepEqual(copy[k],e[k]);
 for(const k of [cricket,cone]){
  const {deaths,caught,returned}=e.insectBudgets[k].audit;
  assert.ok(Object.values(deaths).every(v=>v>0)&&returned>0);
  for(const path of Object.values(caught))assert.ok(path.racerunners.nymphs>0&&path.tigerBeetles.nymphs>0);
  delete copy.insectBudgets[k].audit;
 }
 const legacy=reload(copy);
 tick(legacy);
 for(const k of [cricket,cone])close(insectTransferError(legacy,k));
 // Equal and opposite errors shouldn't disappear in the aggregate balance.
 const receipts=legacy.duneHunterBudgets.racerunners.observed;
 receipts[cricket+'.nymphs']+=1e-6;receipts[cricket+'.adults']-=1e-6;
 close(insectTransferError(legacy,cricket),1e-6);
 t.diagnostic(JSON.stringify({peak,visits}));
});

test('a grazing cricket sits on the displayed slope and is picked there without changing its simulation bed',()=>{
 const a={...actor(cricket),adult:true,present:true,feeding:'detritusPool',state:'feeding on litter',voice:1};
 const original={...a},sim={agents:[],sectorRecords:new Map([[site,{callSites:[a]}]])};
 const groundContact={land:{},height:(x,z)=>1.08+.25*x-.18*z};
 const rows=collectFaunaEllipsoids(sim,new Vector3(.1,1.2,0),2,[],groundContact);
 assert.ok(rows.length>25&&rows.every(r=>r.bedAligned&&r.cy>1.06));
 close(rows[0].ay,.25*rows[0].ax);
 const ray=new Ray(new Vector3(0,1.087,.2),new Vector3(0,0,-1));
 const pick=CoastalFaunaView.prototype.pick.call({sim,groundContact},ray);
 assert.match(pick.propLabel,/feeding on litter/);
 close(pick.distance,.2);
 assert.deepEqual(a,original);
});
