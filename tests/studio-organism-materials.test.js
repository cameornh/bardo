import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary,LIMITS,material} from '../src/asset-studio/model.js';
import {installOrganismMaterials,OrganismSurfaces} from '../src/asset-studio/organism-materials.js';
import {CoastalFaunaSim,collectFaunaEllipsoids,pushSegment,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {subtidal} from '../src/asset-studio/night-life/subtidal.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {StudioView} from '../src/asset-studio/view.js';
import {driftField,immerse,frondDensity,setFrondDensity} from '../src/asset-studio/pelagic-drift.js';
import {drawRafts} from '../src/asset-studio/shore-sources.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';

const samples=()=>installOrganismMaterials({materials:[]}).materials;
const get=(list,id)=>list.find(m=>m.id===id);

test('organism materials use normal library records and preserve existing edits and historical scenes',()=>{
 const create=live=>exampleWorlds.find(e=>e.id==='wetland').create(undefined,2187,{live});
 const old=create(false),live=create(true);
 assert.equal(get(old.materials,'bird-plumage').name,'Coastal plumage white');
 assert.equal(get(old.materials,'midnight-hide'),undefined);
 assert.equal(get(live.materials,'bird-plumage').name,'Feather');
 const m=get(live.materials,'burgundy-lining');
 Object.assign(m,{name:'Rose lining',color:'#dd6677',roughness:.61,density:1090});
 const saved=validateLibrary(JSON.parse(JSON.stringify(live)));
 const restored=installOrganismMaterials(structuredClone(saved));
 assert.deepEqual(restored,saved);
 for(const s of samples()){
  assert.equal(saved.materials.filter(m=>m.id===s.id).length,1);
  assert.ok(s.density>0&&s.tensileStrength>0&&s.youngModulus>0);
 }
 assert.equal(get(saved.materials,m.id).color,m.color);
 const full={materials:Array.from({length:LIMITS.materials},(_,i)=>material('m'+i,'Custom '+i,'#000000'))};
 assert.deepEqual(installOrganismMaterials(structuredClone(full)),full);
});

test('five live birds inherit one feather finish across color and season, leaving eyes and bills alone',()=>{
 const palette=new OrganismSurfaces(),library=samples();
 const feather=get(library,'bird-plumage');
 feather.color='#00e8df';feather.roughness=.73;
 for(const speciesId of ['sanderling','wilsons-plover','royal-tern','laughing-gull','american-oystercatcher']){
  for(const dayOfYear of [12,171]){
   const a={speciesId,len:.3,height:.1,width:.1,wingSpan:.76,sex:'M',x:0,y:.09,z:0,bedY:0,phase:0,yaw:0,state:'walking'};
   const sim={agents:[a],land:{height:()=>0,climate:{dayOfYear}},joinAnimals:true,shapedBeachBirds:true};
   const rows=collectFaunaEllipsoids(sim),initial=structuredClone(rows);
   palette.apply(library,rows);
   const feathers=rows.filter(e=>e.materialId==='bird-plumage');
   assert.ok(feathers.length>2);
   assert.ok(new Set(feathers.map(e=>e.g)).size>1);
   assert.ok(feathers.every(e=>e.rough===.73&&(e.proceduralPigment||e.r===0)));
   assert.equal(palette.uniforms.featherTint.value.r,0);
   const bare=rows.filter(e=>!e.materialId);
   assert.equal(bare.length,4);
   assert.deepEqual(bare,initial.filter(e=>!e.materialId));
   assert.ok(collectFaunaEllipsoids({...sim,shapedBeachBirds:false}).every(e=>!e.materialId));
  }
 }
});

test('the mask and its lining share a pick, with distinct finishes for the hide and every gold inlay',()=>{
 const s=get(subtidal,'giltjaw'),land={height:()=>-3};
 const a={id:12,speciesId:s.id,guild:'decomposers',color:s.color,alive:true,
  x:0,y:-1,z:0,bedY:-3,vx:0,vy:0,vz:0,phase:0,rank:.34,yaw:0,emerged:true,
  visibility:1,nightGrowth:1,pace:s.pace,decomposer:true,subtidal:true,
  height:s.height,width:s.width,len:s.length,sizeScale:1};
 driveWalker(a,0,{land,sea:{height:()=>0,seaLevel:0},time:0,seaLevel:0,carcasses:[],hiddenRemains:[]});
 const sim=Object.assign(new CoastalFaunaSim(2187),{agents:[a],land,swaleLevel:0,habitatTravel:true});
 const rows=collectFaunaEllipsoids(sim,{x:2,y:-1,z:0},36,[],null,null,1,550);
 const mask=rows.find(e=>e.materialId==='turquoise');
 assert.equal(mask.seaForm.tag[3],-14);
 assert.equal(mask.liningMaterialId,'burgundy-lining');
 const inlays=rows.filter(e=>e.materialId==='gold');
 assert.equal(inlays.length,2+rows.filter(e=>e.seaForm?.tag[3]===-17).length);
 const materials=samples(),palette=new OrganismSurfaces();
 get(materials,'gold').roughness=.18;
 get(materials,'midnight-hide').color='#003579';
 Object.assign(get(materials,'burgundy-lining'),{name:'Rose',color:'#870038',roughness:.39});
 palette.apply(materials,rows);
 assert.ok(inlays.every(e=>e.rough===.18&&e.metal===1));
 assert.ok(rows.some(e=>e.materialId==='midnight-hide'&&e.r===0&&e.b>0));
 assert.equal(palette.uniforms.liningTint.value.g,0);
 assert.equal(palette.uniforms.liningFinish.value.x,.39);
 assert.equal(mask.rough,.35);
 const hover=new WildlifeHover();
 hover.record(a,0,1);
 const ray=new Ray(new Vector3(mask.cx+1,mask.cy,mask.cz),new Vector3(-1,0,0));
 const hit=hover.pick(ray,[mask]);
 assert.equal(hit.animal,a);
 const label=StudioView.prototype.hoverLabelAtPointer.call({pick:()=>hit,garden:{land:{environment:()=>({})}},
  library:{materials},islandShore:true,materialIndices:new Map(materials.map((m,i)=>[m.id,i]))});
 assert.match(label,/Turquoise \+ Rose/);
});

test('editing tissue density changes buoyancy with fixed gas and pose, and can reverse terminal slip',()=>{
 const field=driftField(2187,1),p=field.parts[0];
 const materials=samples(),tissue=get(materials,'sargassum-tissue');
 assert.equal(tissue.density,frondDensity);
 Object.assign(p,{u:0,v:-20});
 const before={...p};
 const ecology={origins:{rafts:{field,along:0,inland:0,approach:1,offshore:1}}};
 const land={seed:2187,shoreDistance:(x,z)=>INLAND_DIR_X*x+INLAND_DIR_Z*z,height:()=>-5};
 const [x,z]=worldAtShore(land,-20,0),rows=[];
 drawRafts(land,{seaLevel:0},ecology,{x,y:1,z},worldAtShore,rows,pushSegment,()=>{});
 assert.ok(rows.length>0&&rows.every(e=>e.materialId===tissue.id));
 const set=rho=>{
  tissue.density=rho;
  setFrondDensity(field,tissue.density);
 };
 set(1200);
 assert.equal(p.depth,before.depth);
 assert.equal(p.gas,before.gas);
 assert.ok(before.rise>0&&p.rise<0&&immerse(p,0,1)>p.depth);
 const seeded=driftField(2187,1,1200).parts[0];
 assert.equal(p.weight,seeded.weight);
 assert.equal(p.rise,seeded.rise);
 set(980);
 assert.ok(immerse(p,0,1)<before.depth);
 set(frondDensity);
 assert.deepEqual(p,before);
});
