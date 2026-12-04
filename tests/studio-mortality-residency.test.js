import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim,GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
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

test('regional mortality over an unattended day goes directly to recycling',t=>{
 const e=world(788,145);
 const opening=GUILD_KEYS.map(k=>mortality(e,k));
 for(let hour=0;hour<24;hour++)advance(e,145,hour,1);
 const gross={detritusPool:0,swaleNutrients:0,sedimentFood:0};
 GUILD_KEYS.forEach((k,i)=>gross[destination(k)]+=mortality(e,k)-opening[i]);
 for(const mass of Object.values(gross))assert.ok(mass>0);
 assert.equal(e.energyFlow.carrion,0);
 for(const [key,error] of Object.entries(residuals(e)))close(error,0,key);
 t.diagnostic(JSON.stringify(gross));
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
