import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {wildlifeView} from '../src/asset-studio/wildlife-camera.js';

test('shore and underwater views frame living residents at their real scale across island seeds',()=>{
 for(const seed of [2187,43,1901]){
  const land=new Wetland(seed),sim=new CoastalFaunaSim(seed);
  sim.spawn(land);
  for(const [preset,underwater] of [['wildlife',false],['nearshore',true]]){
   const fallback=land.transectViewpoints()[preset],vp=wildlifeView(sim.agents,land,fallback,underwater);
   const animal=sim.agents.find(a=>a.x===vp.target[0]&&a.y===vp.target[1]&&a.z===vp.target[2]);
   assert.ok(animal,`resident for ${preset}, seed ${seed}`);
   assert.ok(animal.emerged && animal.visibility>.5);
   assert.equal(animal.y<0,underwater);
   const [x,y,z]=vp.position;
   assert.ok(y>land.height(x,z),'camera clears the bed');
   if(underwater)assert.ok(y<0,'fish seen from within the water');
   assert.ok(Math.hypot(x-animal.x,z-animal.z)<5);
   assert.equal(wildlifeView([],land,fallback,underwater),fallback);
  }
 }
});

test('feather silhouettes articulate and share a trunk at the roots; distant wildlife stays bounded',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const bird=sim.agents.find(a=>a.speciesId==='laughing-gull');
 const subject={...bird,airborne:true,visibility:1};
 const pose=(angle,distance)=>{
  subject.bipedRig={...bird.bipedRig,wingFlap:angle,wingOuterFlap:angle*.9};
  return collectFaunaEllipsoids({agents:[subject]},{x:bird.x+distance,y:bird.y,z:bird.z});
 };
 const up=pose(.8,1),down=pose(-.8,1);
 const primaries=rows=>rows.filter(e=>e.plumage&&e.soft===.09&&e.rough===.5);
 assert.equal(primaries(up).length,10);
 assert.ok(primaries(up).every((e,i)=>e.trunk && e.cy>primaries(down)[i].cy));
 assert.ok(up.some(e=>e.rough<=.28&&!e.trunk),'bill and eyes keep separate surface response');
 const middle=pose(.8,32),far=pose(.8,85);
 assert.equal(primaries(middle).length,0);
 assert.ok(far.length>0 && far.every(e=>!e.trunk));
 assert.equal(pose(.8,210).length,0);
});
