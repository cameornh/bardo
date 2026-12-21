import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';

test('individual traits survive a change of regional flora and canopy worker transfer',()=>{
 const lib=exampleWorlds.find(x=>x.id==='wetland').create(null,2187);
 const land=new Wetland(2187,undefined,null,1);
 const withPalms=reedFamily(lib,true),original=reedFamily(lib);
 const before=land.crowns(-11,5,original);
 land.varyPlantTraits=true;
 const varied=land.crowns(-11,5,original);
 land.regionalPalms=true;
 const sites=land.crowns(-11,5,withPalms);
 assert.ok(sites.some(p=>p.origin));
 assert.notDeepEqual(varied,before);
 assert.deepEqual(sites.filter(p=>!p.origin),varied);
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 assert.deepEqual(worker.crowns(-11,5,withPalms),sites);
});

test('a live reef and spawning school use identical local food supplies in the wildlife worker and on the main thread',()=>{
 const land=new Wetland(2187,{dayOfYear:155,airTemperature:26,solarHour:9});
 const eco=new CoastalEcologySim({naturalOrigins:true,briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true});
 eco.reset(2187,land.climate);
 const sim=new CoastalFaunaSim();
 sim.smallBedWildlife=true;
 sim.spawn(land,eco);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed:2187,climate:land.climate,state});
 const input={dt:1/15,wind:{speed:2,x:1,z:1},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(world.root.eco.baitfishBudget,eco.baitfishBudget);
  assert.deepEqual(world.root.eco.marineBudget,eco.marineBudget);
 }
 assert.ok(eco.baitfishBudget.young.assimilated>0);
});
