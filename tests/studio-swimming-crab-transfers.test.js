import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,residuals,world,site} from '../tools/coastal-recovery.mjs';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {patrolDiet,hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT,mealChannel} from '../src/asset-studio/coastal-food.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';

const hunters=['redDrum','rays','coastalSharks'];
const crabs='swimmingCrabs',blue='blue-crab',speckled='speckled-crab',neighbor='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function reload(save){
 const e=new CoastalEcologySim();
 e.restore(save);
 return e;
}
function strike(e,guild,speciesId,key){
 const at={x:0,y:0,z:0,bedY:0,foodSector:key};
 const other=speciesId===blue?speckled:blue;
 const untouched=e.foodAt(other,key),local=e.foodAt(speciesId,key);
 const stock=e.guilds[crabs],mass=e.guilds[guild];
 const prey={...at,guild:crabs,speciesId,alive:true};
 assert.ok(consumePrey({...at,guild,energy:.5},prey,.1,{ecology:e}),guild);
 assert.equal(prey.alive,false);
 const eaten=stock-e.guilds[crabs];
 assert.ok(eaten>0);
 close(local-e.foodAt(speciesId,key),eaten*PATCH_COUNT);
 close(e.foodAt(other,key),untouched);
 close(e.guilds[guild]-mass,.35*eaten);
}

test('three hunters share two crab species through visible and background meals and two reloads',t=>{
 const control=world(2187,155);
 let copy=reload(control.snapshot()),peak=0;
 for(let tick=0;tick<96;tick++){
  for(const e of [control,copy]){
   if(tick%4===0)for(const id of hunters){
    strike(e,id,blue,tick%8?site:neighbor);
    strike(e,id,speckled,tick%8?neighbor:site);
   }
   advance(e,155,tick/4,.25);
   const errors=residuals(e);
   for(const [k,v] of Object.entries(errors))assert.ok(v<1e-9,k+' '+v);
   peak=Math.max(peak,errors.crabTransfers);
  }
  if(tick===16||tick===65)copy=reload(copy.snapshot());
  assert.deepEqual(copy.swimmingCrabBudget,control.swimmingCrabBudget);
 }
 const {species,rows}=control.swimmingCrabBudget.audit,totals={};
 for(const id of hunters){
  for(const mix of [species[id].observed,species[id].background])assert.ok(mix.blue>0 && mix.speckled>0);
  close(species[id].observed.unresolved);
  assert.ok(species[id].background.unresolved>0);
  for(const [k,v] of Object.entries(rows[id]))totals[k]=(totals[k]??0)+v;
 }
 t.diagnostic(JSON.stringify({peak,...totals}));
 copy.swimmingCrabBudget.audit.species.redDrum.observed.blue+=.001;
 close(residuals(copy).crabTransfers,.001);
 const old=control.snapshot();
 delete old.swimmingCrabBudget.audit;
 const restored=reload(old);
 close(residuals(restored).crabTransfers);
 strike(restored,'rays',blue,site);
 advance(restored,156,0,.25);
 close(residuals(restored).crabTransfers);
});

test('both naming paths spend the same local allowance and require a site',()=>{
 for(const id of hunters){
  const e=new CoastalEcologySim();
  close(e.recordPredation(id,crabs,.1,undefined,undefined,.1,blue));
  close(e.recordPredation(id,blue,.1));
  close(e.recordPredation(id,speckled,.1,undefined,'bay:0',.1));
  const limit=hourlyLocalMeal(e,id,crabs,site);
  const before=e.guilds[crabs];
  assert.ok(e.recordPredation(id,blue,1,undefined,site,.1));
  close(before-e.guilds[crabs],.1*limit);
  for(let i=0;i<20;i++)e.recordPredation(id,crabs,1,undefined,site,.1,speckled);
  // Declining prey can reduce the ration below its opening ceiling.
  const total=before-e.guilds[crabs];
  assert.ok(total>.1*limit && total<=limit+1e-12);
  close(e.foodPatches[crabs].cells[site][mealChannel(id)].paid,total*PATCH_COUNT);
  close(e.recordPredation(id,blue,1,undefined,site));
  assert.ok(e.recordPredation(id,blue,1,undefined,neighbor));
 }
});

test('a depleted species cannot be spent twice and hunters switch to shrimp as the bed empties',()=>{
 const e=new CoastalEcologySim(),other=e.foodAt(crabs,neighbor);
 const prior=hunters.map(k=>patrolDiet(k,e,site).seagrassShrimp);
 e.transfer(blue,'redDrum',1,.35,undefined,site);
 for(const id of hunters)close(e.recordPredation(id,blue,.1,undefined,site));
 strike(e,'rays',speckled,site);
 e.transfer(speckled,'coastalSharks',1,.35,undefined,site);
 close(e.foodAt(crabs,site),.02);
 close(e.foodAt(crabs,neighbor),other);
 for(const [i,id] of hunters.entries()){
  assert.ok(patrolDiet(id,e,site).seagrassShrimp>prior[i]);
  close(hourlyLocalMeal(e,id,crabs,site));
  assert.ok(e.recordPredation(id,'seagrassShrimp',.1,undefined,site,.1));
 }
 close(residuals(e).crabTransfers);
});

test('bay background hunting consumes only blue crabs in tracked beds and exports excess waste',()=>{
 const e=new CoastalEcologySim();
 e.resources.sedimentFood=5;
 e.marineBudget=marineBudget(e);
 for(const id of hunters)strike(e,id,blue,'bay:0');
 for(const r of Object.values(e.swimmingCrabBudget.audit.rows)){
  close(r.overflow,.65*r.observed);
  close(r.recycled);
 }
 e.step(.25);
 for(const {background} of Object.values(e.swimmingCrabBudget.audit.species)){
  close(background.speckled);
  assert.ok(background.blue>0);
 }
 for(const v of Object.values(residuals(e)))close(v);
});

test('background hunting follows the surviving species after local depletion',()=>{
 const e=new CoastalEcologySim();
 e.transfer(blue,null,1,0,undefined,site);
 close(e.foodAt(blue,site),.02);
 const keys=['gulf:-1',site,neighbor];
 const share=id=>keys.reduce((s,k)=>s+e.foodAt(id,k)-.02,0)/((e.guilds[crabs]-.02)*PATCH_COUNT);
 const blueFraction=share(blue),speckledFraction=share(speckled);
 e.step(.25);
 for(const id of hunters){
  const b=e.swimmingCrabBudget,mix=b.audit.species[id].background;
  close(mix.blue/b.catches[id],blueFraction);
  close(mix.speckled/b.catches[id],speckledFraction);
  close(mix.unresolved/b.catches[id],1-blueFraction-speckledFraction);
 }
});
