import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {bedAnimals} from '../src/asset-studio/coastal-bed-stocks.js';
import archive from '../src/asset-studio/island-shore/coastal-history.json' with {type:'json'};

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
function bed({oxygen=.6,temperature=1,grass=.7,stocks={}}={}){
 const e=new CoastalEcologySim({naturalOrigins:true});
 Object.assign(e.resources,{marineOxygen:oxygen},stocks);
 e.cycles.seagrassHealth=grass;
 e.marineBudget=marineBudget(e);
 const before=e.resources.variegatedUrchins;
 advancePlankton(e,.25,{...e.forcing({solarHour:0}),waterTempFactor:temperature},0);
 close(e.marineBalance());
 const b=e.marineBudget;
 return {loss:before+.35*b.urchinGrazing-e.resources.variegatedUrchins,
  grazing:b.urchinGrazing,film:b.cerithGrazing+b.isopodBrowsing,probe:b.horseshoeFeeding};
}

test('food intake falls before resting oxygen demand goes unmet',()=>{
 const air=bed(),less=bed({oxygen:.14}),starved=bed({oxygen:.02});
 assert.ok(air.grazing>less.grazing&&less.grazing>0);
 close(starved.grazing);
 close(air.loss,less.loss);
 assert.ok(starved.loss>less.loss);
 // At the same oxygen supply, warm animals can run short while cool ones survive.
 const warm=bed({oxygen:.14,temperature:1.4}),warmAir=bed({temperature:1.4});
 assert.ok(warm.loss>warmAir.loss);
});

test('blade area dilutes the same film and screens the grazers from searches',()=>{
 const thin=bed({grass:.4}),thick=bed({grass:1.2}),bare=bed({grass:.15});
 close(bare.film);
 assert.ok(thin.film>thick.film&&thick.film>0);
 assert.ok(thin.probe>thick.probe);
 // With only sediment prey the canopy no longer screens any of this meal.
 const stocks={grassCeriths:.02,grassIsopods:.02};
 close(bed({grass:.4,stocks}).probe,bed({grass:1.2,stocks}).probe);
});

test('scattered prey are missed more often than concentrated prey',()=>{
 const probe=x=>bed({stocks:{sandAmphipods:.02,grassCeriths:.02,grassIsopods:.02,
  ghostShrimp:.02,clamWorms:.02+x}}).probe;
 close(probe(0));
 assert.ok(probe(.0001)>0&&probe(.0001)/.0001<probe(.01)/.01);
 assert.ok(probe(.5)<.5);
});

test('a vacant grazer site does not redraw the other residents of the flat',()=>{
 function survey(empty){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
  const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
  ecology.reset(2187,land.climate);
  if(empty)ecology.resources.grassCeriths=.02;
  Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,ecology});
  sim.spawnSector(0,land,'gulf');
  const residents=sim.agents.filter(a=>a.bedAnimal);
  assert.equal(residents.some(a=>a.guild==='grassCeriths'),!empty);
  assert.ok(residents.some(a=>a.guild==='grassIsopods'));
  assert.ok(residents.some(a=>a.guild==='horseshoeCrabs'));
  return residents.filter(a=>a.guild!=='grassCeriths').map(a=>[a.speciesId,a.phase,a.energy,a.yaw]);
 }
 assert.deepEqual(survey(true),survey(false));
});

test('long regional histories support occupied meadows and different grazer densities',t=>{
 const grazing=bedAnimals.filter(s=>s.meadow);
 for(const [i,row] of archive.samples.entries()){
  const series=row.map(v=>JSON.parse(gunzipSync(Buffer.from(v,'base64'))).resources);
  const ranges={};
  for(const {pool} of grazing){
   const stocks=series.map(r=>r[pool]-.02);
   const low=Math.min(...stocks),high=Math.max(...stocks);
   assert.ok(low>0&&high>low&&high>.00001,archive.seeds[i]+' '+pool);
   ranges[pool]=[low,high];
  }
  t.diagnostic(JSON.stringify({seed:archive.seeds[i],ranges}));
 }
});
