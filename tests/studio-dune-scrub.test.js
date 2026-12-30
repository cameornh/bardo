import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {instancedReed,reedFamily,ReedStand} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {myrtleOak,scrubSeedbed} from '../src/asset-studio/dune-scrub.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';

const beach=exampleWorlds.find(t=>t.id==='wetland');
const library=beach.create(null,2187,{live:true});
const assets=reedFamily(library,true),id=myrtleOak.id;

test('articulated scrub has supported leaves, seasonal acorns, collision and a wind sample',async()=>{
 const restored=JSON.parse(JSON.stringify(library));
 validateLibrary(restored);
 const stand=new ReedStand({sand:{landscape:{regionalPalms:true}}},restored);
 const variant=stand.assets.findIndex(a=>a.speciesId===id);
 const a=stand.assets[variant];
 assert.ok(instancedReed(a)&&a.parts.length>3);
 for(const part of a.parts){
  assert.equal(part.joint.parentId,'ground');
  assert.ok(part.marks.every(m=>supportedMark(part,m,stand.materials)));
  const fruit=seasonalMarks(id,part).find(m=>m.id.startsWith('fruit-season-'));
  const code=plantWindow(id,fruit.id);
  assert.ok(growthOnDay(code,290)>0&&growthOnDay(code,140)===0);
 }
 assert.ok(stand.proxies[variant].every(p=>p.shapes.length));
 await stand.prepareWind(async world=>world);
 for(const [i,s] of stand.assets.entries())if(instancedReed(s))assert.ok(stand.exposures[i].length,s.name);
 assert.ok(stand.windWorld.instances.some(s=>s.assetId===a.id));
 assert.ok(!reedFamily(beach.create(null,2187),true).some(s=>s.speciesId===id));
});

test('stable backdunes recruit thickets across tiles without resampling the old stands',()=>{
 const land=new Wetland(2187,undefined,null,1,library.world.barrierRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 // Leave later surveys (including other scrub) in their saved slots.
 const old=assets.map(a=>a.speciesId===id?null:a);
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const scrub=land.transectViewpoints().scrub.target;
 const shot=land.crownView(assets,scrub,id);
 assert.ok(shot&&shot.position.every(Number.isFinite));
 let occupied=0,young=0,founders=0,largest=0,close=0;
 for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
  const x=Math.floor(scrub[0]/REED_TILE)+dx,z=Math.floor(scrub[2]/REED_TILE)+dz;
  const sites=land.crowns(x,z,assets);
  const oaks=sites.filter(s=>s.speciesId===id);
  if(!oaks.length)continue;
  occupied++;
  largest=Math.max(largest,oaks.length);
  founders+=oaks.filter(o=>!o.id.includes('-',o.id.lastIndexOf('/'))).length;
  close+=oaks.filter(o=>oaks.filter(b=>b!==o&&Math.hypot(o.x-b.x,o.z-b.z)<1.8).length>=3).length;
  assert.deepEqual(sites.filter(s=>s.speciesId!==id),land.crowns(x,z,old));
  assert.deepEqual(worker.crowns(x,z,meta),sites);
  for(const p of oaks){
   assert.equal(assets[p.variant].speciesId,id);
   const e=land.environment(p.x,p.z);
   assert.ok(scrubSeedbed(e)>0);
   for(const change of [{waterTable:e.elevation},{salinity:.9},{sandMobility:.9},{duneCover:0}])
    assert.equal(scrubSeedbed({...e,...change}),0);
   if(p.parent){
    young++;
    assert.ok(oaks.some(q=>q.id===p.parent&&Math.hypot(q.x-p.x,q.z-p.z)<2.6));
   }
  }
 }
 // Abundance increases by filling the stands and leaving unsuitable ground open.
 assert.ok(occupied>=5&&occupied<41&&young>0);
 assert.ok(largest>=30&&founders>0&&close>founders);
});
