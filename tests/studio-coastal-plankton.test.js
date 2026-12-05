import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';
import {marineStocks,advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const site='gulf:2',away='bay:2';
function trial(stocks={},solarHour=12){
 const e=new CoastalEcologySim();
 Object.assign(e.resources,stocks);
 e.marineBudget=marineBudget(e);
 advancePlankton(e,.25,e.forcing({solarHour}),0);
 close(e.marineBalance());
 return e;
}

test('photosynthesis needs both light and available nutrient, grazing transfers biomass to animals',()=>{
 const day=trial(),dark=trial({},0),starved=trial({marineNutrients:.02}),ungrazed=trial({plankton:.02});
 assert.ok(day.marineBudget.production>0);
 close(dark.marineBudget.production);close(starved.marineBudget.production);
 close(ungrazed.marineBudget.grazing);
 assert.ok(ungrazed.resources.phytoplankton>day.resources.phytoplankton);
 assert.ok(day.resources.marineOxygen>dark.resources.marineOxygen);
 assert.ok(day.resources.marineNutrients<dark.resources.marineNutrients);
 assert.ok(day.resources.plankton>trial({phytoplankton:.02}).resources.plankton);
});

test('settling feeds local microbes, oxygen demand and nutrient return',()=>{
 const e=new CoastalEcologySim();
 e.depositFood('phytoplankton',site,.015);
 e.step(.25,{solarHour:12});
 assert.ok(e.foodAt('sedimentFood',site)>e.foodAt('sedimentFood',away));
 e.step(.5,{solarHour:0});
 assert.ok(e.foodAt('microbes',site)>e.foodAt('microbes',away));
 close(e.marineBalance());
 const fed=trial({sedimentFood:3},0),empty=trial({sedimentFood:.02},0);
 assert.ok(fed.marineBudget.decomposition>empty.marineBudget.decomposition);
 assert.ok(fed.resources.marineOxygen<empty.resources.marineOxygen);
 assert.ok(fed.resources.marineNutrients>empty.resources.marineNutrients);
 close(trial({marineOxygen:.02}).marineBudget.decomposition);
});

test('local filter feeders and baitfish can experience distinct shortages',()=>{
 const e=new CoastalEcologySim();
 const clam=()=>foodSupply(e,'benthicMollusks','coquina-clam',site);
 const fish=()=>foodSupply(e,'baitfish',null,site);
 e.transfer('phytoplankton','benthicMollusks',1,.28,undefined,site);
 close(clam());close(fish(),1);
 close(foodSupply(e,'benthicMollusks','bay-scallop',away),1);
 e.transfer('plankton','baitfish',1,.28,undefined,site);
 close(fish());close(e.marineBudget.meals,1.96/PATCH_COUNT);
 close(e.transfer('marineOxygen','baitfish',1,.28),0);
 e.step(.25);
 assert.ok(e.energyFlow.replacedFeeding>0);
 close(e.marineBalance());
});

test('marine budget closes through mixed weather, patch eviction, reload and legacy migration',()=>{
 const e=new CoastalEcologySim();
 for(let i=0;i<90;i++)e.depositFood(marineStocks[i%5],'gulf:'+i,.0003);
 for(let i=0;i<24*30;i++){
  e.step(1,{solarHour:i%24,dayOfYear:120+Math.floor(i/24)},{speed:i%144<24?24:5,heading:65});
  close(e.marineBalance());
  for(const k of [...marineStocks,'marineOxygen'])assert.ok(e.resources[k]>=.02&&e.resources[k]<=5);
 }
 close(e.marineBudget.runoff,e.shoreBudget.washedOut);
 for(const k of ['imports','exports','drifterIntake','filterFeeding','burial','recycling','oxygenUse'])assert.ok(e.marineBudget[k]>0,k);
 const copy=new CoastalEcologySim(),save=JSON.parse(JSON.stringify(e.snapshot()));
 copy.restore(save);copy.step(.25);e.step(.25);
 assert.deepEqual(copy.snapshot(),e.snapshot());
 delete save.marineBudget;delete save.grazerExposure;
 for(const k of [...marineStocks,'marineOxygen'])if(k!=='plankton')delete save.resources[k];
 copy.restore(save);close(copy.resources.plankton,save.resources.plankton);
 copy.step(1);close(copy.marineBalance());
 copy.resources.microbes+=.1;close(copy.marineBalance(),.1);
});

test('burial follows fresh inputs and offshore losses follow wave lift and shelter',()=>{
 function bed(waveEnergy,grass,runoff=0,stock=3){
  const e=new CoastalEcologySim();
  e.resources.sedimentFood=stock;
  e.cycles.seagrassHealth=grass;
  e.marineBudget=marineBudget(e);
  advancePlankton(e,.25,{...e.forcing({solarHour:12}),waveEnergy,waterDisturbance:0},runoff);
  close(e.marineBalance());
  return e.marineBudget;
 }
 const calm=bed(0,.15),open=bed(2,.15),sheltered=bed(2,1.5),empty=bed(8,.15,1,.02);
 close(calm.sedimentExport);
 close(empty.sedimentExport);
 close(empty.burial);
 assert.ok(open.sedimentExport>sheltered.sedimentExport && sheltered.sedimentExport>0);
 assert.ok(open.exports>=open.sedimentExport);
 assert.ok(bed(0,.15,1).burial>calm.burial);
 assert.ok(bed(0,.15,30).sedimentOverflow>0);
});

test('pre-export saves resume with separate sediment counters and unchanged total exports',()=>{
 const e=new CoastalEcologySim();
 e.step(2);
 const save=e.snapshot();
 delete save.marineBudget.sedimentExport;
 delete save.marineBudget.sedimentOverflow;
 e.restore(save);
 close(e.marineBudget.sedimentExport);
 close(e.marineBudget.sedimentOverflow);
 close(e.marineBudget.exports,save.marineBudget.exports);
 e.step(1);
 assert.ok(e.marineBudget.sedimentExport>0);
 close(e.marineBalance());
});
