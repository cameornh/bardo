import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {finishResponse,finishIndex} from '../src/asset-studio/spectral-optics.js';

test('veilfin optics are blue at normal incidence, with a translucent margin and round pupils',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{land,sketchWildlife:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 const v=sim.agents.find(a=>a.speciesId==='blue-veilfin');
 sim.agents=[v];sim.sectorRecords.clear();
 const rows=(distance=0)=>collectFaunaEllipsoids(sim,{x:v.x+distance,y:v.y,z:v.z});
 for(const distance of [0,6]){
  const portrait=rows(distance),layers=portrait.filter(e=>e.veil);
  assert.equal(layers.length,2);
  const [core,wall]=layers;
  const radius=e=>Math.hypot(e.sx,e.sy,e.sz);
  assert.ok(radius(core)<radius(wall)&&core.soft<.21&&!core.squidIridophore);
  const reflective=portrait.filter(e=>e.squidIridophore);
  assert.ok(reflective.length>20&&reflective.includes(wall));
  assert.ok(reflective.every(e=>e.soft>.42&&e.density>0&&e.density<core.density&&e.coverage<.3));
  const response=(cos,wavelength)=>finishResponse(finishIndex('squid'),cos,wall.spacing,wavelength);
  assert.ok(response(1,470)>.9&&response(1,530)<.38&&response(1,610)<.01);
  assert.ok(response(.7,470)<response(1,470));
  const eyes=portrait.filter(e=>e.iris);
  assert.deepEqual(eyes.map(e=>e.iris.side),[-1,1]);
  assert.ok(eyes.every(e=>e.iris.round&&e.soft<.2));
 }
 Object.assign(v,{gazeWeight:1,gazeYaw:.32});
 const eyes=rows().filter(e=>e.iris);
 assert.ok(eyes[0].iris.f<eyes[1].iris.f);
 sim.smallBedWildlife=false;
 assert.ok(rows().every(e=>!e.iris&&!e.squidIridophore));
});
