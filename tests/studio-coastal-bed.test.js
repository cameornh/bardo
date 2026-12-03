import test from 'node:test';
import assert from 'node:assert/strict';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {feedingRates,foodSupply} from '../src/asset-studio/coastal-diets.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const site='gulf:4',away='bay:4';
const calm={speed:4,heading:65};

test('worms consume deposits locally, work sediment for decomposers and become exhaustible prey',()=>{
 const e=new CoastalEcologySim();
 e.depositFood('sedimentFood',site,.012);
 advancePlankton(e,.25,e.forcing({solarHour:10}),0);
 assert.ok(e.foodAt('bedWorms',site)>e.foodAt('bedWorms',away));
 assert.ok(e.foodAt('microbes',site)>e.foodAt('microbes',away));
 const supply=key=>foodSupply(e,'shorebirds','sanderling',key);
 const before=supply(site),other=supply(away);
 e.transfer('bedWorms','shorebirds',1,.28,undefined,site);
 close(e.foodAt('bedWorms',site),.02);
 assert.ok(supply(site)<before);
 close(supply(away),other);
 close(e.transfer('bedWorms','rays',1,.28,undefined,site),0);
 close(e.marineBalance());
 const bare=new CoastalEcologySim();
 bare.resources.bedWorms=.02;
 bare.depositFood('sedimentFood',site,.012);
 advancePlankton(bare,.25,bare.forcing({solarHour:10}),0);
 close(bare.marineBudget.wormFeeding);
 assert.ok(bare.marineBudget.decomposition<e.marineBudget.decomposition);
});

test('filtering depends on food and oxygen and deposits waste where the animal fed',()=>{
 const e=new CoastalEcologySim();
 const before=e.cycles.waterTurbidity;
 e.transfer('phytoplankton','benthicMollusks',.001,.28,undefined,site);
 assert.ok(e.cycles.waterTurbidity<before);
 close(e.foodAt('sedimentFood',away),1);
 close(e.foodAt('sedimentFood',site),1+.00072*PATCH_COUNT);
 close(e.shoreBudget.mealWaste);
 e.step(.25);
 close(e.energyFlow.replacedFeeding,.001);
 close(e.marineBalance());
 const rate=overrides=>feedingRates({...e.resources,...overrides},e.guilds).filtered;
 assert.ok(rate({})>0);
 close(rate({phytoplankton:.02}));
 close(rate({marineOxygen:.02}));
});

test('grazers reduce blade shading and grass shelters shrimp during actual strikes',()=>{
 const bed=shrimp=>{
  const e=new CoastalEcologySim();
  for(let i=0;i<24;i++){
   e.guilds.seagrassShrimp=shrimp;
   e.step(.25,{solarHour:12},calm);
  }
  close(e.marineBalance());
  return e;
 };
 const grazed=bed(1),excluded=bed(.02);
 assert.ok(grazed.resources.epiphytes<excluded.resources.epiphytes);
 assert.ok(grazed.cycles.seagrassHealth>excluded.cycles.seagrassHealth);
 const prey={guild:'seagrassShrimp',x:.19,z:0,y:-1.9,bedY:-2,foodSector:site};
 const crab={guild:'swimmingCrabs',x:0,z:0,energy:.1,satiation:.1};
 assert.equal(consumePrey(crab,prey,.2,{ecology:grazed}),false);
 const exposed=new CoastalEcologySim();
 exposed.cycles.seagrassHealth=.15;
 exposed.marineBudget=marineBudget(exposed);
 assert.ok(consumePrey(crab,prey,.2,{ecology:exposed}));
 close(exposed.marineBalance());
});

test('paired storm, bed loss and recovery follow light, shelter and clearing',t=>{
 const a=new CoastalEcologySim(),b=new CoastalEcologySim();
 const checkpoints=[];
 for(let hour=0;hour<=168;hour++){
  for(const e of [a,b]){
   const gale=e===a&&hour>=72&&hour<82;
   e.step(1,{solarHour:hour%24},gale?{speed:24,heading:65}:calm);
   close(e.marineBalance());
   close(e.shoreBalance().wrackError);
   close(e.marineBudget.grassStranded,e.shoreBudget.seagrass);
  }
  if([71,81,95,168].includes(hour)){
   checkpoints.push([hour,a.cycles.seagrassHealth,b.cycles.seagrassHealth,a.guilds.seagrassShrimp,b.guilds.seagrassShrimp]);
  }
  if(hour===81){
   assert.ok(a.cycles.seagrassHealth<b.cycles.seagrassHealth*.5);
   assert.ok(a.cycles.waterTurbidity>b.cycles.waterTurbidity+.35);
   assert.ok(a.shoreBudget.seagrass>0);
  }
  if(hour===95)assert.ok(a.guilds.seagrassShrimp<b.guilds.seagrassShrimp*.75);
 }
 t.diagnostic(JSON.stringify(checkpoints));
 assert.ok(a.cycles.waterTurbidity<b.cycles.waterTurbidity+.05);
 assert.ok(a.meadowCover<.95 && a.cycles.seagrassHealth<b.cycles.seagrassHealth*.96);
 assert.ok(a.guilds.seagrassShrimp<b.guilds.seagrassShrimp*.97);
});

test('older marine saves keep the local food history and rebase the expanded budget',()=>{
 const e=new CoastalEcologySim();
 e.depositFood('sedimentFood',site,.01);
 const save=e.snapshot();
 delete save.resources.bedWorms;
 delete save.resources.epiphytes;
 delete save.marineBudget.bedMeals;
 e.restore(save);
 close(e.foodAt('sedimentFood',site),1+.01*PATCH_COUNT);
 e.step(1);
 close(e.marineBalance());
});

// Opt in to the longer run with BARDO_BED_ENDURANCE=1.
if(process.env.BARDO_BED_ENDURANCE==='1')test('twenty seasonal cycles with recurring storms conserve marine and stranded stocks',t=>{
 const e=new CoastalEcologySim();
 let error=0,low=Infinity,high=0;
 for(let day=0;day<365*20;day++){
  const speed=day%119===0?29:4+2*Math.sin(day*.12);
  for(let hour=0;hour<24;hour+=4){
   e.step(4,{dayOfYear:day%365+1,solarHour:hour+2},{speed,heading:65});
   error=Math.max(error,Math.abs(e.marineBalance()),Math.abs(e.shoreBalance().wrackError));
   low=Math.min(low,e.cycles.seagrassHealth);
   high=Math.max(high,e.cycles.seagrassHealth);
  }
 }
 t.diagnostic(JSON.stringify({error,low,high}));
 assert.ok(error<1e-7);
 assert.ok(low>.15 && high<1.85);
 assert.ok(e.cycles.seagrassHealth>.5);
});
