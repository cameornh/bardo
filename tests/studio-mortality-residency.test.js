import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim,GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {submergedShare,advanceCarrion,reserveCarrion} from '../src/asset-studio/coastal-carrion.js';
import {changeFood,carrionBins} from '../src/asset-studio/coastal-food.js';
import {openSector} from '../src/asset-studio/coastal-population.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const litter=new Set(['ghostCrabs','beachHoppers','fiddlerCrabs','hermitCrabs',
 'tigerBeetles','racerunners','kelpFlies','sandGnats','dragonlets','shorebirds','laughingGulls','royalTerns']);
const destination=k=>litter.has(k)?'detritusPool':k==='sheepsheadMinnows'?'swaleNutrients':'sedimentFood';
const close=(a,b,k)=>assert.ok(Math.abs(a-b)<1e-10,`${k}: ${a} vs ${b}`);

function mortality(e,k){
 const budget=e._residentBudget(k)??e.seabirdBudgets[k]??e.hunterBudgets[k]??
  (k==='beachHoppers'?e.hopperBudget:e.baitfishBudget);
 return budget.mortality;
}

test('regional deaths feed scavengers before recycling without creating visible remains',t=>{
 const e=world(788,145);
 const opening=GUILD_KEYS.map(k=>mortality(e,k));
 for(let hour=0;hour<24;hour++)advance(e,145,hour,1);
 const gross={detritusPool:0,swaleNutrients:0,sedimentFood:0};
 GUILD_KEYS.forEach((k,i)=>gross[destination(k)]+=mortality(e,k)-opening[i]);
 for(const mass of Object.values(gross))assert.ok(mass>0);
 assert.equal(e.energyFlow.carrion,0);
 for(const [key,error] of Object.entries(residuals(e)))close(error,0,key);
 const b=e.carrionBudget;
 assert.ok(b.input>0 && b.input<gross.detritusPool);
 assert.ok(b.eaten>0 && b.decayed>0 && b.expired>0);
 close(meals(e),b.eaten,'total intake');
 t.diagnostic(JSON.stringify({gross,...b}));
});

// Compare identical stocks after a local death. Remove only the prepayment
// from the control, so differences cannot come from density or feeding.
function rates(e){
 return e._derivatives(e.resources,e.guilds,e.cycles,e.forcing(),.25,true);
}
function returns(q,k){
 const f=q.fluxes;
 const separate=f.birds[k]??f.hunters[k]??(k==='baitfish'?f.bait:null);
 if(separate)return separate.mortality;
 return q.dC[destination(k)]??q.dR[destination(k)];
}
test('a local death replaces both the background loss and its deposit after reload',()=>{
 for(const k of GUILD_KEYS){
  const e=new CoastalEcologySim();
  const pool=destination(k),stock=e.cycles[pool]===undefined?e.resources:e.cycles;
  const before=stock[pool],remote=e.foodAt(k,'bay:4');
  e.recordDeath(k,'age',litter.has(k),site,.6);
  const mass=e.energyFlow.withdrawn;
  assert.ok(mass>0,k);
  close(e.foodAt(k,'bay:4'),remote,k);
  close(stock[pool]-before+e.energyFlow.carrion,mass,k);
  const saved=JSON.stringify(e.snapshot());
  const copy=new CoastalEcologySim();
  copy.restore(JSON.parse(saved));
  const cell=e.foodPatches[k].cells[site];
  for(const key of Object.keys(cell))if(key.endsWith('Loss'))delete cell[key];
  const control=rates(e),paid=rates(copy);
  const offset=copy.energyFlow.replacedMortality;
  assert.ok(offset>0 && offset<=mass+1e-12,k);
  close(.25*(paid.dN[k]-control.dN[k]),offset,k);
  close(.25*(returns(control,k)-returns(paid,k)),offset,k);
  if(litter.has(k)){
   const physical=copy.energyFlow.carrion;
   reserveCarrion(e,.25,control.fluxes);
   reserveCarrion(copy,.25,paid.fluxes);
   const exposure=copy.seabirdBudgets[k] ? .8 : k==='beachHoppers'?.25:
    ['ghostCrabs','hermitCrabs','fiddlerCrabs'].includes(k)?.3:0;
   close(e.carrionBudget.input-copy.carrionBudget.input,offset*exposure*(1-submergedShare(k,e.tide)),k);
   close(copy.energyFlow.carrion,physical,k);
  }
  copy.restore(JSON.parse(saved));
  copy.step(2);
  close(copy.energyFlow.replacedMortality,mass,k);
 }
});

test('returning to expired archived animals does not debit their populations again',()=>{
 const ecology=new CoastalEcologySim();
 ecology.step(3);
 const before=ecology.snapshot();
 const sim={ecology,bioHours:3,agents:[],sectorRecords:new Map([[site,{}]]),
  archive:new Map([[site,{hour:0,rows:[['ghost-crab',0,1,2]],sites:[]}]])};
 const random=()=>1;
 random.restore=()=>{};
 openSector(sim,site,new Map([['ghost-crab',[{guild:'ghostCrabs',len:.07}]]]),assert.fail,random);
 assert.equal(sim.agents.length,0);
 assert.deepEqual(ecology.guilds,before.guilds);
 assert.deepEqual(ecology.energyFlow,before.energyFlow);
});

function meals(e){
 return (e.hopperBudget.backgroundScavenged??0)+[e.ghostCrabBudget,e.shoreCrabBudgets.hermitCrabs,
  e.flierBudgets.kelpFlies,e.seabirdBudgets.laughingGulls].reduce((s,b)=>s+(b.background.carrion??0),0);
}

test('competition stays local, survives reload and stops when tissue runs out',()=>{
 const e=new CoastalEcologySim(),other='bay:4',bin=carrionBins[0];
 changeFood(e,'ghostCrabs',site,-1);
 const remote=e.foodAt('ghostCrabs',other),hopper=e.foodAt('beachHoppers',other);
 e.carrionBudget.input=changeFood(e,bin,site,.001);
 for(let i=0;i<13;i++)advanceCarrion(e,.25,0);
 close(e.foodAt('ghostCrabs',other),remote,'remote crabs');
 close(e.foodAt('beachHoppers',other),hopper,'remote hoppers');
 close(e.ghostCrabBudget.background.carrion??0,0,'absent crabs');
 assert.ok(e.hopperBudget.backgroundScavenged>0);
 assert.ok(e.foodAt(bin,site)>0);
 close(e.foodAt(bin,other),0,'remote remains');
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const sim of [e,copy]){
  for(let i=0;i<27;i++)advanceCarrion(sim,.25,0);
  close(sim.carrionBudget[bin],0,'expiry');
  const before=meals(sim);
  advanceCarrion(sim,.25,0);
  close(meals(sim),before,'empty patch');
  close(sim.carrionBudget.eaten,before,'intake');
  close(sim.shoreBalance().carrionError,0,'mass');
 }
 assert.deepEqual(copy.carrionBudget,e.carrionBudget);
});

test('without scavengers even the last scraps recycle or leave a saturated patch',()=>{
 const e=new CoastalEcologySim();
 for(const g of ['ghostCrabs','beachHoppers','kelpFlies','hermitCrabs','laughingGulls'])e.guilds[g]=.02;
 e.cycles.detritusPool=3.2;
 const b=e.carrionBudget;
 b.input=b[carrionBins[0]]=.1;
 for(let i=0;i<40;i++)advanceCarrion(e,.25,0);
 close(b.eaten,0,'no consumers');
 close(b.overflow,.1,'export');
 assert.ok(b.decayed>0 && b.expired>0);
 close(e.shoreBalance().carrionError,0,'mass');
});

test('a month of shoreline turnover balances through storms and a restart',t=>{
 let e=world(788,145),peak=0;
 for(let day=0;day<30;day++){
  if(day===15){
   const saved=JSON.parse(JSON.stringify(e.snapshot()));
   e=new CoastalEcologySim();
   e.restore(saved);
  }
  advance(e,145+day,0,24,day===9);
  const errors=Object.values(residuals(e));
  for(const k in e.seabirdBudgets)errors.push(...Object.values(e.seabirdBalance(k)));
  peak=Math.max(peak,...errors.map(Math.abs),Math.abs(meals(e)-e.carrionBudget.eaten));
 }
 assert.ok(peak<1e-9,String(peak));
 t.diagnostic(JSON.stringify({peak,...e.carrionBudget}));
});

test('regional strandings follow elevation, retain high ground and never pay twice',()=>{
 const e=new CoastalEcologySim(),b=e.carrionBudget;
 const dry={effectiveDatumM:-.4},high={effectiveDatumM:.55};
 const q=rates(e).fluxes;
 reserveCarrion(e,.25,q,dry);
 const stock=()=>carrionBins.reduce((s,k)=>s+b[k],0);
 const opening=stock();
 advanceCarrion(e,.25,0,dry);
 assert.ok(stock()<opening && b.washed===0);
 const remaining=stock(),bed=e.resources.sedimentFood;
 advanceCarrion(e,.25,0,high);
 const first=b.washed;
 assert.ok(first>0 && first<remaining);
 close(e.resources.sedimentFood-bed,first,'transfer');
 const saved=e.snapshot();
 for(const tide of [high,dry,high])advanceCarrion(e,.25,0,tide);
 close(b.washed,first,'no repeat');
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(saved)));
 for(const tide of [high,dry,high])advanceCarrion(copy,.25,0,tide);
 assert.deepEqual(copy.carrionBudget,b);
 const rest=stock();
 advanceCarrion(e,.25,0,{effectiveDatumM:1.8});
 close(b.washed-first,rest,'storm');
 close(stock(),0,'empty');
 close(e.shoreBalance().carrionError,0,'balance');
 close(e.marineBalance(),0,'marine');
});

test('a full seabed exports washed tissue and legacy remains keep aging',()=>{
 const e=new CoastalEcologySim();
 const old=e.snapshot(),bin=carrionBins[0];
 delete old.carrionBudget.elevations;
 delete old.carrionBudget.washed;
 delete old.carrionBudget.peaks;
 old.carrionBudget.input=old.carrionBudget[bin]=.1;
 e.restore(old);
 const b=e.carrionBudget;
 e.resources.sedimentFood=5;
 const q=rates(e).fluxes;
 reserveCarrion(e,.25,q,{effectiveDatumM:-.4});
 const fresh=b.input-.1;
 assert.ok(fresh>0);
 advanceCarrion(e,.25,0,{effectiveDatumM:1.8});
 close(b.washed,fresh,'fresh only');
 close(b.overflow,fresh,'capacity');
 close(e.resources.sedimentFood,5,'no excess');
 assert.ok(b[bin]>0 && b[bin]<.1);
 close(e.shoreBalance().carrionError,0,'balance');
});
