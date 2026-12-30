import test from 'node:test';
import assert from 'node:assert/strict';
import {cuticleStack,layerReflectance} from '../src/asset-studio/layered-cuticle.js';
import {finishIndex,finishResponse,integrateSpectrum,materialBands,spectralBands} from '../src/asset-studio/spectral-optics.js';
import {installSpectralPresets,installIslandFinishes} from '../src/asset-studio/spectral-presets.js';
import {birdMaterials,greenShell,OrganismSurfaces} from '../src/asset-studio/organism-materials.js';
import {newStudioLibrary,validateLibrary} from '../src/asset-studio/model.js';
import {pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {beePose,drawSweatBees} from '../src/asset-studio/sweat-bee.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const index=finishIndex(cuticleStack.id);
const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,JSON.stringify({x,y,tol}));
const separation=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));

test('the reflection peak shifts with incidence and optical path, with a neutral bare-interface limit',()=>{
 const {peak,n,high,pairs}=cuticleStack;
 const air=((1-n)/(1+n))**2;
 // Exact constructive interference for a quarter-wave reflector.
 const R=Math.tanh(pairs*Math.log(high/n))**2;
 near(finishResponse(index,1,1,peak),air+(1-air)**2*R/(1-air*R));
 function maximum(c,s){
  let max=-1,result;
  for(let nm=380;nm<=720;nm++){
   const v=finishResponse(index,c,s,nm);
   if(v>max){max=v;result=nm;}
  }
  return result;
 }
 assert.equal(maximum(1,1),peak);
 near(maximum(1,1.08),peak*1.08,1);
 assert.ok(maximum(.5,1)<maximum(.8,1)&&maximum(.8,1)<peak);
 for(const c of [.05,.35,.77,1]){
  const bare=layerReflectance({...cuticleStack,pairs:0},c,1,peak);
  for(const nm of [412,480,peak,630,690]){
   near(layerReflectance({...cuticleStack,high:n},c,1,nm),bare);
   near(finishResponse(index,c,0,nm),bare);
  }
 }
 near(layerReflectance(cuticleStack,0,1,peak),1);
});

test('the 20-band response stays close to a 1 nm spectrum across the green and blue lobes',()=>{
 const dense=spectralBands(340);
 for(const s of [.85,.95,1,1.05,1.15])for(let i=0;i<=20;i++){
  const response=nm=>{
   const r=finishResponse(index,i/20,s,nm);
   assert.ok(r>=0&&r<=1);
   return r;
  };
  const rgb=integrateSpectrum(materialBands,response);
  integrateSpectrum(dense,response).forEach((v,c)=>near(v,rgb[c],.002));
 }
 const [r,g,b]=integrateSpectrum(materialBands,nm=>finishResponse(index,1,1,nm));
 assert.ok(g>r&&g>b);
 const [,,blue]=integrateSpectrum(materialBands,nm=>finishResponse(index,.5,1,nm));
 assert.ok(blue>b+.2);
});

const resident=()=>({kind:'sweat-bee',present:true,x:.01,y:.21,z:-.03,bed:0,
 size:.008,rank:.3,yaw:.61,buzz:{amplitude:.69,phase:.8,tilt:.08}});
function draw(a,focal=7000){
 const rows=[];
 drawSweatBees([a],{x:a.x,y:a.y,z:a.z+.12},8,rows,pushSegment,null,null,focal);
 return rows;
}
const shell=e=>e.materialId===greenShell;
const lens=e=>e.materialId===birdMaterials.eye;
const wing=e=>e.materialId==='insect-wing';

test('only the plates receive the editable stack, which persists through library reload',()=>{
 const lib=installIslandFinishes(installSpectralPresets(newStudioLibrary()));
 const material=lib.materials.find(m=>m.id===greenShell);
 assert.equal(material.structuralFinish,cuticleStack.id);
 material.opticalScale=1.09;material.roughness=.32;
 const {materials}=installIslandFinishes(installSpectralPresets(validateLibrary(JSON.parse(JSON.stringify(lib)))));
 assert.equal(materials.filter(m=>m.id===greenShell).length,1);
 const surfaces=new OrganismSurfaces(),a=resident(),rows=draw(a);
 surfaces.apply(materials,rows);
 assert.ok(rows.filter(shell).length>=9);
 assert.ok(rows.filter(shell).every(e=>e.coating===index&&e.opticalScale===1.09&&e.rough===.32&&e.metal===0));
 assert.ok(rows.filter(e=>!shell(e)).every(e=>e.coating===undefined));
 assert.equal(rows.filter(lens).length,5);
 assert.equal(rows.filter(wing).length,4);
 assert.ok(rows.filter(wing).every(e=>e.soft>=.42&&e.density<1&&e.trans>0));
 materials.find(m=>m.id===greenShell).structuralFinish='none';
 const plain=draw(a);surfaces.apply(materials,plain);
 assert.ok(plain.filter(shell).every(e=>e.coating===0));
 assert.deepEqual(plain.filter(lens),rows.filter(lens));
});

test('camera, scale and display detail preserve pose, while wings beat and eyes turn with the head',()=>{
 const a=resident(),before=structuredClone(a);
 const sim={sectorRecords:new Map([['a',{sweatBees:[{...a,carried:true},{...a,present:false},a]}]])};
 const find=()=>smallWildlifeView(sim,{},'sweat-bee',{x:0,z:0});
 assert.equal(find().subject,a);
 const rows=draw(a),small=draw(a,300);
 assert.ok(rows.length>small.length);
 assert.deepEqual(small.filter(shell),rows.filter(shell));
 assert.ok(draw(a,25).length<small.length);
 assert.deepEqual(a,before);
 assert.deepEqual(draw(JSON.parse(JSON.stringify(a))),rows);
 for(const e of rows){
  assert.ok(e.micro);
  assert.ok(Object.values(e).every(v=>typeof v!=='number'||Number.isFinite(v)));
  near(e.ax*e.sx+e.ay*e.sy+e.az*e.sz,0,1e-14);
 }
 const span=e=>Math.hypot(e.ax,e.ay,e.az);
 const large=draw({...a,sizeScale:1.5});
 rows.filter(shell).forEach((e,i)=>near(large.filter(shell)[i].poreSpacing,1.5*e.poreSpacing));
 const later=draw({...a,buzz:{...a.buzz,phase:2.2}});
 assert.notDeepEqual(rows.filter(wing),later.filter(wing));
 rows.filter(wing).forEach((e,i)=>near(span(later.filter(wing)[i]),span(e)));
 const turned=draw({...a,gazeYaw:.57,gazeWeight:1});
 assert.notDeepEqual(rows.filter(lens),turned.filter(lens));
 assert.deepEqual(rows.filter(wing),turned.filter(wing));
 a.present=false;assert.equal(find(),null);assert.deepEqual(draw(a),[]);
});

test('the folded hind brushes stay on constant length links during landing and takeoff',()=>{
 const a=resident();
 for(const amplitude of [0,.25,.73,1]){
  a.buzz.amplitude=amplitude;
  const {legs}=beePose(a);
  assert.equal(legs.length,6);
  for(const {knee,ankle,foot,hind} of legs)if(hind){
   near(separation(knee,ankle),.292*.76*a.size);
   near(separation(ankle,foot),.292*.76*.428*a.size);
  }
 }
});
