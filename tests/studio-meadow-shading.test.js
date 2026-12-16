import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site} from '../tools/coastal-recovery.mjs';
import {bladeCover} from '../src/asset-studio/coastal-bed-life.js';
import {advancePlankton} from '../src/asset-studio/coastal-plankton.js';
import {shrimpExposure} from '../src/asset-studio/coastal-diets.js';

function restore(e){
 const copy=world(2187,170);
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function step(e,i){
 e.step(1,{dayOfYear:170+Math.floor(i/24),solarHour:i%24,airTemperature:27},
  {speed:4,heading:65},null,{dated:true});
 for(const error of [e.marineBalance(),e.shrimpBalance(),e.fishBalance('pinfish')])
  assert.ok(Math.abs(error)<1e-9,error);
}
function sample(e){
 const canopy=e.canopyAt(site);
 const shrimp=e.foodAt('seagrassShrimp',site),film=bladeCover(e,site);
 return {canopy,shrimp,film,pinfish:e.foodAt('pinfish',site),
  exposure:shrimpExposure(.25,canopy,'swimmingCrabs'),grazing:e.shrimpBudget.background.epiphytes};
}

test('sustained enrichment shades leaves, thins shelter and reduces grazing before recovery',t=>{
 function trial(days,reload=false){
  let e=world(2187,170);
  const history=[];
  for(let i=0;i<24*35;i++){
   // Broad source over the whole coast. Charge the external input once.
   if(i<24*days){
    const added=Math.min(.35,5-e.resources.marineNutrients);
    e.resources.marineNutrients+=added;
    e.marineBudget.deposits+=added;
   }
   step(e,i);
   if(reload&&(i===170||i===550))e=restore(e);
   if(i%24===12)history.push(sample(e));
  }
  return history;
 }
 const control=trial(0),pulse=trial(1),fed=trial(20);
 assert.deepEqual(trial(20,true),fed);
 assert.ok(fed[0].film>control[0].film+.1&&fed[0].canopy>control[0].canopy);
 assert.ok(Math.abs(pulse[19].canopy-control[19].canopy)<.03);
 const late=fed[19],reference=control[19],recovered=fed[34];
 assert.ok(late.canopy<.9*reference.canopy&&late.exposure>reference.exposure);
 assert.ok(late.shrimp<reference.shrimp*.8&&late.pinfish<reference.pinfish*.9);
 // Compare actual algae eaten during a week, excluding the initial bloom.
 const grazed=h=>h[19].grazing-h[12].grazing;
 assert.ok(grazed(fed)<.9*grazed(control));
 assert.ok(recovered.canopy>.95*control[34].canopy&&recovered.shrimp>1.5*late.shrimp);
 assert.ok(recovered.shrimp<control[34].shrimp);
 t.diagnostic(JSON.stringify({reference,late,recovered,grazed:[grazed(control),grazed(fed)]}));
});

test('local shade follows daylight and stays with the bed through save and reload',()=>{
 const e=world(2187,170);
 for(let i=0;i<240;i++){
  e.depositFood('marineNutrients',site,.03);
  step(e,i);
 }
 const away='bay:3';
 const shade=model=>model.foodPatches.seagrassHealth.cells[site].shade;
 assert.ok(shade(e)>e.meadowShade+.2&&e.canopyAt(site)<e.canopyAt(away));
 const before=shade(e),copy=restore(e);
 for(const model of [e,copy]){
  advancePlankton(model,.25,{...model.forcing({solarHour:0}),marineLight:0},0);
  assert.equal(shade(model),before);
  for(let i=240;i<288;i++)step(model,i);
  assert.ok(shade(model)<before);
 }
 assert.deepEqual(sample(copy),sample(e));
 const old=e.snapshot();
 delete old.meadowShade;
 for(const cell of Object.values(old.foodPatches.seagrassHealth.cells))delete cell.shade;
 const canopy=e.canopyAt(site);
 copy.restore(old);
 assert.equal(copy.canopyAt(site),canopy);
 step(copy,288);
 assert.ok(Number.isFinite(shade(copy)));
});

test('cloudy water over clean leaves limits photosynthesis without adding a second film penalty',()=>{
 const e=world(2187,170);
 e.cycles.waterTurbidity=.96;
 const before=e.meadowShade;
 assert.ok(bladeCover(e,site)<.5);
 advancePlankton(e,.25,{...e.forcing({solarHour:12}),marineLight:1},0);
 assert.ok(e.meadowShade<=before);
 assert.ok(Math.abs(e.marineBalance())<1e-9);
});
