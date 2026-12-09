import {PerspectiveCamera} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBeachDetail,chooseDistance} from '../src/asset-studio/beach-detail.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {crownGeometry,WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {crownFootprint,fitStands} from '../src/asset-studio/stand-lod.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';

test('initial frame calibration finishes once and respects manual overrides',()=>{
 const controls={},get=id=>controls[id]??={};
 const settings=bindBeachDetail(get,{garden:{reeds:{}},balancedBeach:true});
 const previous=globalThis.document;
 globalThis.document={hidden:false};
 try{
  for(let i=0;i<100;i++)settings.sample(i*50);
  assert.equal(settings.automatic,false);
  assert.ok(chooseDistance(4,100)<chooseDistance(12,25));
  assert.equal(settings.ratio(1000,800,.75),.75);
  get('lod-auto').onclick();
  get('lod').value=80;get('lod').oninput();
  get('resolution').value=50;get('resolution').oninput();
  assert.equal(settings.ratio(1000,800,.75),.5);
  assert.equal(get('pixels').textContent,'50% · 500 × 400');
  assert.equal(settings.distance,80);
  assert.equal(settings.automatic,false);
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('fitted beach crowns retain finite geometry, and stands conserve weighted centre and area',()=>{
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const plants=reedFamily(lib);
 for(const asset of plants){
  const geo=crownGeometry(asset,lib.materials,2,null,'fitted');
  const footprint=crownFootprint(geo);
  assert.ok(footprint?.area>0,asset.id);
  assert.ok(footprint.rgb.every(Number.isFinite));
  const meta=[{footprint,specMax:80}];
  const rows=[1,2].map(x=>({x,z:5,y:2,yaw:0,variant:0,size:x}));
  const [stand]=fitStands(rows,meta);
  assert.ok(Math.abs(stand.x-1.8)<1e-6);
  assert.ok(Math.abs(stand.area-5*footprint.area)<1e-6);
  assert.ok(stand.halfH>0&&stand.radXZ>0&&stand.density>0);
  assert.equal(fitStands([...rows,{...rows[0],x:7}],meta).length,2);
  assert.equal(fitStands(rows,[{footprint,specMax:380}]).length,0);
  geo.dispose();
 }
});

test('the former bare band contains fitted colonies and overlaps the horizon at every detail setting',()=>{
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const land=new Wetland(2187,lib.world.climate,lib.materials.find(m=>m.id==='sand'));
 const view={balancedBeach:true,beachDetail:{distance:25},oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}}};
 const reeds=new WetlandReeds(view,'');
 const camera=new PerspectiveCamera(48,1.5,.4,10000);
 camera.position.set(-8,28,-18);
 camera.lookAt(84,0,-55);
 try{
  reeds.configure(reedFamily(lib),lib.materials,[]);
  for(const distance of [25,40,100]){
   view.beachDetail.distance=distance;
   reeds.update(land,camera,lib.world.wind,1,view);
   const g=reeds.group.children.find(m=>m.userData.horizon).geometry;
   const {site,rootDelta}=g.attributes;
   const bins=new Set();
   for(let i=0;i<g.instanceCount;i++){
    const d=Math.hypot(site.getX(i)+8,site.getY(i)-28,site.getZ(i)+18);
    if(rootDelta.getX(i)>0)bins.add(Math.floor(d/20));
    else if(d>210&&d<290)bins.add('overlap');
   }
   for(let i=6;i<15;i++)assert.ok(bins.has(i),'missing stand at '+20*i+' m');
   assert.ok(bins.has('overlap'));
   assert.equal(reeds.uniforms.lodSpeedScale.value,100/distance);
  }
 }finally{reeds.dispose();}
});
