import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {smallBed,bedPools,bedFluxes} from '../src/asset-studio/coastal-bed-stocks.js';
import {marineBudget,advancePlankton} from '../src/asset-studio/coastal-plankton.js';
import {sampleView,waterSites} from '../src/asset-studio/coastal-microhabitat.js';
import {drawMicroLife} from '../src/asset-studio/coastal-microlife.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';

const live=()=>new CoastalEcologySim({naturalOrigins:true,briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true});
const land=new Wetland(2187,undefined,null,1),views=land.transectViewpoints();
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const save=e=>JSON.parse(JSON.stringify(e.snapshot()));
function trial(stocks={},light=1){
 const e=live();
 Object.assign(e.resources,stocks);
 e.marineBudget=marineBudget(e);
 advancePlankton(e,.25,{...e.forcing(land.climate),marineLight:light},0);
 close(e.marineBalance());
 return e;
}

test('light, food, oxygen and prey limit distinct transfers without same-step regrazing',()=>{
 const fed=trial(),b=fed.marineBudget;
 for(const k in bedFluxes)assert.ok(b[k]>0,k);
 close(trial({},0).marineBudget.diatomGrowth);
 close(trial({marineNutrients:.02}).marineBudget.diatomGrowth);
 close(trial({epiphytes:.02}).marineBudget.cerithGrazing);
 close(trial({epiphytes:.02}).marineBudget.isopodBrowsing);
 const barren=trial({sedimentFood:.02}).marineBudget;
 close(barren.cucumberSifting);
 close(barren.shrimpSorting);close(barren.clamProbing);
 const noBurrows=trial({ghostShrimp:.02}).marineBudget;
 assert.ok(b.decomposition>noBurrows.decomposition&&b.oxygenUse>noBurrows.oxygenUse);
 close(trial({phytoplankton:.02}).marineBudget.amphipodFeeding);
 close(trial({sandAmphipods:.02}).marineBudget.wormPredation);
 close(trial({bedDiatoms:.02,sedimentFood:.02}).marineBudget.starGathering);
 const hypoxic=trial({marineOxygen:.02}).marineBudget;
 for(const k in bedFluxes)if(k!=='diatomGrowth')close(hypoxic[k]);
 const uncut=trial({variegatedUrchins:.02});
 close(uncut.cycles.seagrassHealth-fed.cycles.seagrassHealth,b.urchinGrazing);
 const undisturbed=trial({seaCucumbers:.02});
 close(undisturbed.resources.sedimentFood-fed.resources.sedimentFood,
  fed.resources.seaCucumbers-live().resources.seaCucumbers);
 const alternate=trial({clamWorms:.02}).marineBudget.horseshoeFeeding;
 assert.ok(alternate>0&&alternate<b.horseshoeFeeding);
 const prey=Object.keys(smallBed.find(s=>s.walker).prey);
 close(trial(Object.fromEntries(prey.map(k=>[k,.02]))).marineBudget.horseshoeFeeding);
 const intact=trial({horseshoeCrabs:.02});
 const consumed=prey.map(k=>intact.resources[k]-fed.resources[k]);
 assert.ok(consumed.every(n=>n>0));
 close(consumed.reduce((a,b)=>a+b),b.horseshoeFeeding);
 // Isolate the worm while the two predators compete for amphipods.
 const safe=trial({ribbonWorms:.02,horseshoeCrabs:.02});
 close(safe.resources.sandAmphipods-intact.resources.sandAmphipods,intact.marineBudget.wormPredation);
 const ungrazed=trial({grassCeriths:.02,grassIsopods:.02});
 close(ungrazed.resources.epiphytes-fed.resources.epiphytes,b.cerithGrazing+b.isopodBrowsing);
});

test('a local prey pulse feeds local hunters and survives a round trip without new biomass',()=>{
 const e=live(),here='bay:8',away='gulf:2';
 const amount=e.depositFood('sandAmphipods',here,.008);
 close(e.marineBudget.deposits,amount);
 e.step(.5,land.climate);
 assert.ok(e.foodAt('ribbonWorms',here)>e.foodAt('ribbonWorms',away));
 const copy=live();copy.restore(save(e));
 for(const sim of [e,copy]){
  sim.step(6,land.climate);
  close(sim.marineBalance());
 }
 assert.deepEqual(copy.resources,e.resources);
 assert.deepEqual(copy.marineBudget,e.marineBudget);
 assert.deepEqual(copy.foodPatches,e.foodPatches);
});

test('the pre-expansion save funds newcomers from older pools and legacy scenes retain their inventory',()=>{
 const old=new CoastalEcologySim(),e=live();
 old.step(2,land.climate);
 for(const k of bedPools)assert.equal(old.resources[k],undefined);
 e.restore(save(old));
 close(e.marineBudget.opening-old.marineBudget.opening,.02*bedPools.length);
 close(e.marineBalance());
 for(const k of bedPools)assert.ok(e.resources[k]>.02);
 const copy=live();copy.restore(save(e));
 assert.deepEqual(copy.resources,e.resources);
 close(copy.marineBalance());
});

test('all seabed populations persist through startup and a month of day and night',t=>{
 const e=live();e.reset(2187,land.climate);
 let peak=0;
 for(let day=0;day<30;day++){
  for(let hour=0;hour<24;hour++)e.step(1,{...land.climate,solarHour:hour,dayOfYear:155+day});
  for(const k of bedPools)assert.ok(e.resources[k]>.0201&&e.resources[k]<5,k+' day '+day);
  peak=Math.max(peak,Math.abs(e.marineBalance()));
 }
 t.diagnostic('Peak marine residual '+peak);
 close(peak);
});

test('the diatom transect resolves the same occupied, rendered site across LOD and camera moves',()=>{
 const e=live();e.reset(2187,land.climate);
 const prior=save(e);
 for(const s of smallBed.filter(s=>s.aggregate)){
  assert.equal(inventory.find(r=>r.id===s.id).status,s.aggregate?'Aggregate':'Beach');
  const v=sampleView(s,land,e,views,null,null,0);
  assert.ok(v,s.id);
  const eye=new Vector3(...v.position),sites=[];
  waterSites(land,e,eye,0,p=>sites.push(p));
  const found=sites.find(p=>p.id===v.sample);
  assert.ok(found&&found.y<-.14);
  const moved=[];
  waterSites(land,e,eye.clone().addScalar(.011),4,p=>moved.push(p),s);
  assert.deepEqual(moved.find(p=>p.id===v.sample),found);
  function draw(pixels){
   const out=[],counts=[];
   drawMicroLife({land,eco:e,eye,time:1,bed:land,pixels,level:0},out,(rows,...args)=>{
    assert.ok(args.every(Number.isFinite));
    const row={};rows.push(row);return row;
   },(a,start,end)=>{if(a.speciesId===s.id)counts.push(end-start)});
   return Math.max(0,...counts);
  }
  assert.ok(draw(1800)>draw(8),s.id);
 }
 assert.deepEqual(save(e),prior);
 for(const s of smallBed){
  e.resources[s.pool]=.02;
  assert.equal(sampleView(s,land,e,views,null,null,0),null);
 }

});
