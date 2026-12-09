import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {advanceMigration,visitorMeal} from '../src/asset-studio/coastal-migration.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {residuals,site} from '../tools/coastal-recovery.mjs';

const visitor='cownose-ray',prey='bayScallops',neighbor='gulf:1';
const radii={rays:.36,swimmingCrabs:.22,[visitor]:.46};
const summer={season:{day:245},waterTempC:26};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function reload(save){
 const e=new CoastalEcologySim();
 e.restore(JSON.parse(JSON.stringify(save)));
 return e;
}
function strike(e,guild,distance=0,bedCanopy=1){
 const shell={guild:prey,x:0,y:.01,z:0,bedY:0,bedCanopy,foodSector:site,alive:true};
 const hunter={guild,x:distance,y:.04,z:0,energy:.4,size:radii[guild]};
 const before=e.foodAt(prey,site),next=e.foodAt(prey,neighbor),regional=e.guilds[prey];
 const caught=consumePrey(hunter,shell,.25,{ecology:e,seaLevel:1});
 close(before-e.foodAt(prey,site),(regional-e.guilds[prey])*PATCH_COUNT);
 close(e.foodAt(prey,neighbor),next);
 assert.equal(caught,!shell.alive);
 assert.equal(caught,e.guilds[prey]<regional);
 return caught;
}

test('residents and visitors share one bed across reloads and departure',t=>{
 const control=new CoastalEcologySim();
 let copy=reload(control.snapshot()),peak=0;
 for(let i=0;i<48;i++){
  for(const e of [control,copy]){
   for(const id of Object.keys(radii))assert.ok(strike(e,id),id);
   e.step(.25);
   for(const [k,v] of Object.entries(residuals(e)))assert.ok(v<1e-9,k+' '+v);
   peak=Math.max(peak,residuals(e).scallopTransfers);
  }
  if(i===6||i===29)copy=reload(copy.snapshot());
  assert.deepEqual(copy.molluskBudgets[prey],control.molluskBudgets[prey]);
 }
 const rows=copy.molluskBudgets[prey].audit.rows;
 for(const id of Object.keys(radii)){
  const row=rows[id];
  assert.ok(row.observed>0 && row.background>0 && row.recycled>0);
  close(row.observed+row.background,row.gain+row.respiration+row.recycled+row.overflow);
 }
 const c=copy.migration[visitor];
 advanceMigration(copy,.25,{season:{day:10},waterTempC:12});
 close(c.mass);
 close(c.exports,c.imports+rows[visitor].gain);
 close(residuals(copy).scallopTransfers);
 t.diagnostic(JSON.stringify({peak,exportedGain:c.exports-c.imports,rows}));
 c.exports+=.001;
 close(residuals(copy).scallopTransfers,.001);
 const old=control.snapshot();
 delete old.molluskBudgets[prey].audit;
 const legacy=reload(old);
 legacy.step(.25);
 close(residuals(legacy).scallopTransfers);
});

test('blade cover reduces contact range and feeding demand at equal shell density',t=>{
 for(const [id,radius] of Object.entries(radii)){
  const e=new CoastalEcologySim();
  assert.equal(strike(e,id,.9*radius,1),false);
  assert.ok(strike(e,id,.9*radius,.15));
  assert.ok(strike(e,id,.5*radius,1));
 }
 const rates=[.15,1].map(grass=>{
  const e=new CoastalEcologySim();
  changeFood(e,'seagrassHealth',site,(grass-e.canopyAt(site))/PATCH_COUNT);
  const resident=['rays','swimmingCrabs'].map(id=>hourlyLocalMeal(e,id,prey,site));
  const start=e.foodAt(prey,site);
  advanceMigration(e,.25,summer);
  return [...resident,start-e.foodAt(prey,site)];
 });
 for(let i=0;i<3;i++)assert.ok(rates[0][i]>rates[1][i] && rates[1][i]>0);
 t.diagnostic(JSON.stringify(rates));
});

test('a whole school can exhaust one bed without feeding another predator or filtering again',()=>{
 const e=new CoastalEcologySim();
 assert.ok(visitorMeal(e,visitor,prey,.018,site)>0);
 close(e.foodAt(prey,site),.02);
 for(const id of Object.keys(radii))assert.equal(strike(e,id),false);
 close(e.feedLocal(prey,'phytoplankton',site,.00001));
 assert.ok(e.foodAt(prey,neighbor)>.02);
 close(residuals(e).scallopTransfers);
});

test('a spawned scallop filters only when covered and oxygenated, paying for its meal once',()=>{
 const land=new Wetland(788),sim=new CoastalFaunaSim(788);
 sim.spawnSector(0,land,'gulf');
 const shell=sim.agents.find(a=>a.guild===prey);
 Object.assign(shell,{fear:0,foodSector:site,satiation:.1,fatigue:0});
 const bed=land.height(shell.x,shell.z);
 for(const [depth,oxygen] of [[-.02,1],[.5,.02],[.5,1]]){
  const e=new CoastalEcologySim();
  e.resources.marineOxygen=oxygen;
  const r={...e.resources},stock=e.guilds[prey];
  const ctx={land,ecology:e,time:1,windSpd:3,windX:3,windZ:0,seaLevel:bed+depth,
   waterHeightAtFn:()=>bed+depth,elapsedHours:.01};
  updateAgentAI(shell,.05,ctx);
  const meal=r.phytoplankton-e.resources.phytoplankton;
  assert.equal(meal>0,depth>0 && oxygen>.02);
  close(e.guilds[prey]-stock,.52*meal);
  close(oxygen-e.resources.marineOxygen,.16*meal);
  close(e.resources.sedimentFood-r.sedimentFood,.32*meal);
  const copy=reload(e.snapshot());
  copy.step(.25);
  close(copy.energyFlow.replacedFeeding,meal);
 }
});

test('a full school circuit intersects generated meadows without staging prey',t=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),ecology=new CoastalEcologySim();
 for(let i=0;i<12;i++)sim.spawnSector(i,land,'gulf');
 const rays=[...sim.sectorRecords.values()].flatMap(r=>r.visitors).filter(v=>v.speciesId===visitor);
 const scallops=sim.agents.filter(a=>a.guild===prey);
 const ctx={land,seaLevel:0,ecology,scallops};
 // Isolate route geometry by holding shells at their generated positions.
 let closest=Infinity;
 for(let i=0;i<1350;i++){
  ctx.time=i*.1;
  stepVisitors(rays,.1,ctx);
  for(const v of rays){
   assert.ok(Math.hypot(v.seekX,v.seekZ)<=2.500001);
   for(const a of scallops)closest=Math.min(closest,Math.hypot(v.x-a.x,v.z-a.z));
  }
 }
 const catches=rays.reduce((n,v)=>n+(v.captures??0),0);
 assert.ok(catches>0);
 assert.equal(catches,scallops.filter(a=>a.alive===false).length);
 close(residuals(ecology).scallopTransfers);
 t.diagnostic(JSON.stringify({rays:rays.length,shells:scallops.length,closest,catches}));
});
