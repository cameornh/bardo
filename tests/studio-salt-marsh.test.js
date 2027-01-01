import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {instancedReed,reedFamily} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {inundation,marshPlants,marshById,marshSuitability} from '../src/asset-studio/salt-marsh.js';

const beach=exampleWorlds.find(t=>t.id==='wetland');
const library=beach.create(null,2187,{live:true});
const assets=reedFamily(library,true);

test('marsh flexures and seasonal organs survive a library round trip, with all marks on the shoot',()=>{
 const restored=JSON.parse(JSON.stringify(library));
 validateLibrary(restored);
 const palette=new Map(restored.materials.map(m=>[m.id,m]));
 const old=reedFamily(beach.create(null,2187),true);
 assert.deepEqual(assets.slice(0,old.length).map(a=>a.id),old.map(a=>a.id));
 assert.deepEqual(assets.slice(old.length).map(a=>a.speciesId),[...marshPlants.map(s=>s.id),'myrtle-oak','beach-bean','pickerelweed','coastal-groundcherry','seaside-goldenrod','gulf-coast-spikerush','gopher-apple','yaupon-holly','yaupon-holly','yaupon-holly','beach-croton','duck-potato','blanketflower','dune-blueberry','southern-cattail','seaside-spurge','beach-evening-primrose','maidencane','seabeach-amaranth','dune-sandspur','sand-cordgrass','sand-holly','sand-holly','sand-holly','chapman-oak','chapman-oak','woody-goldenrod','frostweed','red-bay','red-bay','sparkleberry','sparkleberry','sparkleberry','adams-needle','adams-needle','coastalplain-honeycombhead','southern-live-oak','southern-live-oak','southern-magnolia','southern-magnolia']);
 for(const {id} of marshPlants){
  const asset=reedFamily(restored,true).find(a=>a.speciesId===id);
  assert.ok(instancedReed(asset),id);
  const marks=asset.parts.flatMap(p=>p.marks);
  for(const part of asset.parts)for(const m of part.marks)assert.ok(supportedMark(part,m,palette),id+' '+m.id);
  assert.ok(marks.some(m=>growthOnDay(plantWindow(id,m.id),181)>0&&growthOnDay(plantWindow(id,m.id),25)===0),id);
  assert.ok(growthOnDay(plantWindow(id,'fruit-season'),291)>0);
 }
});

test('high and low marsh respond differently to flooding and exclude fresh, buried and permanently submerged sites',()=>{
 assert.equal(inundation(-1),1);assert.equal(inundation(1),0);
 assert.ok(inundation(.11)>inundation(.25));
 const soil={salinity:.68,moisture:.94,slope:.12,duneCover:1,sandMobility:.02};
 const bed=(id,y)=>marshSuitability(marshById.get(id),{...soil,elevation:y},0);
 assert.ok(bed('sea-oxeye',.48)>bed('sea-oxeye',.08));
 assert.ok(bed('perennial-glasswort',.08)>bed('perennial-glasswort',.48));
 for(const spec of marshPlants){
  const site={...soil,elevation:spec.flood[0]?.16:.38};
  const quality=marshSuitability(spec,site,0);
  assert.ok(quality>0,spec.id);
  assert.equal(marshSuitability(spec,site,.9),0);
  for(const change of [{salinity:.06},{moisture:0},{duneCover:0},{sandMobility:1}]){
   assert.equal(marshSuitability(spec,{...site,...change},0),0);
  }
  assert.equal(marshSuitability(spec,site,0),quality);
 }
});

test('flood-sorted colonies across the back barrier reproduce after travel, without displacing prior stands',()=>{
 const land=new Wetland(2187,undefined,null,1,1.65);land.regionalPalms=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const serialized=assets.map(({id,speciesId,name,ecology})=>({id,speciesId,name,ecology:{palmRole:ecology.palmRole}}));
 const old=reedFamily(beach.create(null,2187),true),tiles=new Map();
 const populations=new Map(marshPlants.map(s=>[s.id,[]]));
 for(let a=-145;a<145;a+=12)for(let d=198;d<310;d+=12){
  const [tx,tz]=worldAtShore(land,d,a).map(x=>Math.floor(x/REED_TILE));
  if(tiles.has(tx+','+tz))continue;
  const crowns=land.crowns(tx,tz,assets);
  tiles.set(tx+','+tz,{tx,tz,crowns});
  const prior=crowns.filter(p=>p.variant<old.length);
  assert.deepEqual(prior,land.crowns(tx,tz,old));
  for(const p of crowns){
   const spec=marshById.get(p.speciesId);
   if(!spec)continue;
   assert.equal(Math.floor(p.x/REED_TILE),tx);
   assert.equal(Math.floor(p.z/REED_TILE),tz);
   assert.ok(marshSuitability(spec,land.environment(p.x,p.z),land.climate.seaLevelOffset)>0);
   if(p.parent)assert.ok(crowns.some(q=>q.id===p.parent&&q.speciesId===p.speciesId&&!q.parent));
   assert.ok(prior.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>=spec.spacing));
   populations.get(spec.id).push(p);
  }
 }
 for(const {tx,tz,crowns} of [...tiles.values()].reverse()){
  assert.deepEqual(worker.crowns(tx,tz,serialized),crowns);
 }
 for(const [id,plants] of populations){
  assert.ok(plants.some(p=>p.parent)&&plants.some(p=>!p.parent),id);
  assert.ok(new Set(plants.map(p=>p.id.split('/').slice(1,3).join('/'))).size>=3,id);
 }
 const average=id=>populations.get(id).reduce((sum,p)=>sum+p.y,0)/populations.get(id).length;
 const order=['perennial-glasswort','saltwort','saltgrass','sea-oxeye'].map(average);
 assert.deepEqual(order,[...order].sort((a,b)=>a-b));
});
