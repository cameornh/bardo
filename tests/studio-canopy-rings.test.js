import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {beachControls,bindBeachDetail,chooseDistance} from '../src/asset-studio/beach-detail.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {crownGeometry,WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {crownCut,crownSource} from '../src/asset-studio/crown-budget.js';
import {crownFootprint,fitStands} from '../src/asset-studio/stand-lod.js';
import {growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {canopyRings} from '../src/asset-studio/canopy-rings.js';

const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
test('maximum manual detail survives calibration and retains a conservative automatic range',()=>{
 assert.match(beachControls,/id="studio-lod"[^>]+max="500"/);
 const controls={},get=id=>controls[id]??={};
 const settings=bindBeachDetail(get,{balancedBeach:true});
 get('lod').value='500';get('lod').oninput();
 assert.equal(settings.distance,500);
 assert.equal(get('lod-value').textContent,'500%');
 assert.equal(settings.automatic,false);
 assert.equal(chooseDistance(32,1),100);
});

test('dormant organs cannot tint persistent blades even at the smallest cut',()=>{
 let seasonal=0;
 for(const asset of reedFamily(lib)){
  const geo=crownGeometry(asset,lib.materials,0,null,true);
  const source=crownSource(geo,true);
  const cut=crownCut(source,0,1);
  const footprints=source.layers.map(group=>crownFootprint(geo,true,group[0].season));
  const row={x:0,y:0,z:0,variant:0,size:1,hueShift:.1};
  const stands=fitStands([row],[{specMax:90,footprints}]);
  assert.equal(stands.length,source.layers.length);
  for(const [i,layer] of (cut.layers??[cut]).entries()){
   const f=footprints[i],s=stands[i];
   assert.equal(layer.length,1);
   assert.equal(layer[0].season,f.season);
   assert.equal(s.season,f.season);
   assert.ok(Math.abs(s.rgb[0]-f.rgb[0]*1.055)<1e-6);
   if(f.season){
    seasonal++;
    const start=Math.floor(f.season/512);
    assert.equal(growthOnDay(f.season,start-1),0);
    assert.ok(growthOnDay(f.season,start+15)>0);
   }
  }
  geo.dispose();
 }
 assert.ok(seasonal>0);
});

test('seed 2187 has overlapping crowns across both handoffs and under high cameras',()=>{
 const land=new Wetland(2187,lib.world.climate,lib.materials.find(m=>m.id==='sand'));
 const view={balancedBeach:true,beachDetail:{distance:500},oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}}};
 const reeds=new WetlandReeds(view,''),eye=new PerspectiveCamera(48,1.5,.4,10000);
 try{
  reeds.configure(reedFamily(lib),lib.materials,[]);
  for(const h of [105,1800,3400]){
   eye.position.set(0,h,0);eye.lookAt(-360,0,168);
   reeds.update(land,eye,lib.world.wind,1,view);
   const g=reeds.group.children.find(m=>m.userData.horizon).geometry;
   const {site,rootDelta,skin}=g.attributes;
   const overlap=[new Set(),new Set()];
   let far=0,under=0,heads=0;
   for(let i=0;i<g.instanceCount;i++){
    const horizontal=Math.hypot(site.getX(i),site.getZ(i));
    const d=Math.hypot(horizontal,site.getY(i)-h);
    const stride=-rootDelta.getX(i);
    if(skin.getX(i)<0)heads++;
    if(d>4000&&stride===9)far++;
    if(horizontal<300&&stride>0)under++;
    for(const [j,set] of overlap.entries()){
     const {fade,end}=canopyRings[j];
     if(d>fade+15&&d<end-15)set.add(stride);
    }
   }
   assert.ok(heads>0,'missing grass heads at '+h);
   if(h===105||h===3400)assert.ok(far>0,'missing far stands at '+h);
   if(h===105){
    assert.ok(reeds.uniforms.lodSpeedScale.value<1);
    assert.deepEqual(overlap,[new Set([1,3]),new Set([3,9])]);
   }else assert.ok(under>0);
  }
 }finally{reeds.dispose();}
});
