import test from 'node:test';
import assert from 'node:assert/strict';
import {growCoastalPalm} from '../src/asset-studio/coastal-flora.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,reedPartMatrix} from '../src/asset-studio/reed-stand.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {Vector3} from 'three';

const species=['cabbage-palm','saw-palmetto','dwarf-palmetto','needle-palm'];
const garden=exampleWorlds.find(t=>t.id==='wetland');
const parts=(a,prefix)=>a.parts.filter(p=>p.id.startsWith(prefix));
const marks=(a,prefix)=>a.parts.flatMap(p=>p.marks).filter(m=>m.id.startsWith(prefix));
const top=p=>new Vector3(0,2*p.stamps[0].size[1],0).applyMatrix4(reedPartMatrix(p)).y;

test('fan architecture, crown position, seedling shape and reproductive sex survive regeneration',()=>{
 for(const s of species){
  const adult=growCoastalPalm(s,39,{sex:'female'}),young=growCoastalPalm(s,39,{maturity:.075});
  assert.deepEqual(adult,growCoastalPalm(s,39,{sex:'female'}));assert.notDeepEqual(adult,growCoastalPalm(s,84,{sex:'female'}));
  assert.ok(instancedReed(adult)&&instancedReed(young));
  assert.equal(marks(young,'fold-').length,3);assert.equal(parts(young,'spadix').length,0);
  assert.ok(marks(adult,'fold-').length>65||s==='needle-palm');
  assert.equal(parts(adult,'trunk-').length,s==='cabbage-palm'?2:0);
  assert.equal(parts(adult,'offset').length,['needle-palm','saw-palmetto'].includes(s)?1:0);
  assert.equal(marks(adult,'tooth-').length>0,s==='saw-palmetto');
  assert.equal(marks(adult,'spine-').length>0,s==='needle-palm');
  assert.ok(marks(adult,'fruit-').length>=12);
  const y=top(parts(adult,'spadix')[0]),petioles=parts(adult,'petiole-').map(top);
  if(s==='needle-palm')assert.ok(y<.6);
  if(s==='dwarf-palmetto')assert.ok(y>Math.max(...petioles)+.35);
  const f=plantWindow(s,'bloom-1'),b=plantWindow(s,'fruit-green-1'),ripe=plantWindow(s,'fruit-ripe-1');
  assert.ok(marks(adult,'fruit-green-').length===marks(adult,'fruit-ripe-').length);
  const ripens=Math.floor(ripe/512);
  assert.equal(growthOnDay(b,ripens-12),1);assert.equal(growthOnDay(ripe,ripens-12),0);
  assert.equal(growthOnDay(b,ripens+15),0);assert.equal(growthOnDay(ripe,ripens+15),1);
  assert.ok(f&&b&&f!==b);
  assert.equal(growthOnDay(f,265),0);
 }
 const sabalHeight=m=>Math.max(...growCoastalPalm('cabbage-palm',39,{maturity:m}).parts.filter(p=>p.id==='caudex'||p.id.startsWith('trunk-')).map(top));
 assert.ok(sabalHeight(.42)<.3);
 assert.ok(sabalHeight(.52)>sabalHeight(.42)&&sabalHeight(.64)>sabalHeight(.52)&&sabalHeight(.95)>sabalHeight(.64));
 const male=growCoastalPalm('needle-palm',39,{sex:'male'});
 assert.ok(marks(male,'bloom-').length);assert.equal(marks(male,'fruit-').length,0);
});

test('coastal palm cohorts survive streaming and regional palms enter physics on placement only',()=>{
 const lib=garden.create(null,2187),family=lib.families.find(f=>f.id==='example-panhandle-palms');
 assert.equal(new Set(family.members.map(m=>m.assetId)).size,9);
 const assets=reedFamily(lib);
 assert.ok(assets.every(a=>a.ecology?.palmRole!=='regional'));
 const regional=lib.assets.find(a=>a.speciesId==='needle-palm');
 lib.world.instances.push({id:'placed-needle',assetId:regional.id});
 const placed=reedFamily(lib);assert.ok(placed.includes(regional));
 for(const seed of [2187,1729]){
  const land=new Wetland(seed),origin=land.transectViewpoints().scrub.target;
  assert.ok(land.palmView(placed,origin));
  const counts=new Map();
  for(let z=-4;z<7;z++)for(let x=-4;x<7;x++){
   const sites=land.crowns(x,z,placed);
   if(!x&&!z)assert.deepEqual(sites,land.crowns(x,z,placed));
   for(const site of sites){
    const a=placed[site.variant];assert.notEqual(a.ecology?.palmRole,'regional');
    if(!a.palm)continue;
    assert.ok(land.shoreDistance(site.x,site.z)>48);
    counts.set(a.id,(counts.get(a.id)??0)+1);
   }
  }
  for(const id of ['saw-palmetto','cabbage-palm'])for(const age of ['','-young'])assert.ok(counts.get('example-'+id+age)>0,id+age);
 }
});
