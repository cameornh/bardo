import assert from 'node:assert/strict';
import test from 'node:test';
import {refractiveIndex,finishResponse,finishes,integrateSpectrum,spectralBands,materialBands,gratingResponse} from '../src/asset-studio/spectral-optics.js';
import {phaseResponse,airyDisk,bowAngle,haloAngle,phaseTexture} from '../src/asset-studio/photometeors.js';
import {prismPath,prismReceiver} from '../src/asset-studio/spectral-prism.js';
import {installSpectralPresets} from '../src/asset-studio/spectral-presets.js';
import {newStudioLibrary,validateLibrary} from '../src/asset-studio/model.js';
const dense=spectralBands(340);
test('clear glass matches its reference index, Abbe spread and prism order',()=>{
 const n=nm=>refractiveIndex(1.5164,64.06,nm);
 assert.equal(n(587.56),1.5164);
 assert.ok(Math.abs((n(486.13)-n(656.27))*64.06-.5164)<1e-12);
 assert.ok(prismPath(54,440).angle>prismPath(54,650).angle);
 assert.equal(prismPath(24,550),null);
 assert.equal(prismPath(54,440,0).angle,prismPath(54,650,0).angle);
 const sparse=prismReceiver(54,20),ref=prismReceiver(54,340);
 assert.ok(sparse.power>.80&&sparse.power<.90&&Math.abs(sparse.power-ref.power)<.0001);
 assert.deepEqual(prismReceiver(54,3,true),prismReceiver(54,340,true));
});
test('soap cancels at zero thickness and the film on water recovers the bare substrate',()=>{
 for(const nm of [410,540,675]){
  assert.ok(Math.abs(finishResponse(1,.8,0,nm))<1e-12);
  assert.ok(Math.abs(finishResponse(2,1,0,nm)-((1-1.333)/(1+1.333))**2)<1e-12);
 }
});
test('twenty-band structural reflectances agree with dense integration and respond to angle',()=>{
 for(let id=1;id<=8;id++)for(const cosine of [.19,.68,1])for(const scale of [.65,.96,1.4]){
  const f=nm=>finishResponse(id,cosine,scale,nm);
  const a=integrateSpectrum(materialBands,f),b=integrateSpectrum(dense,f);
  assert.ok(a.every((v,c)=>Math.abs(v-b[c])<.012),JSON.stringify({id,cosine,scale,a,b}));
 }
 const peak=c=>Array.from({length:301},(_,i)=>400+i).reduce((a,nm)=>finishResponse(4,c,1,nm)>finishResponse(4,c,1,a)?nm:a,400);
 assert.ok(peak(1)>peak(.65)+45);
 assert.ok(gratingResponse(480,480)>gratingResponse(480,620)*100);
 assert.ok(gratingResponse(960,480)>.22);
});
test('droplet and ice geometry, angular order, dark band and wider fogbow',()=>{
 assert.ok(Math.abs(bowAngle(590)-42)<.6&&Math.abs(bowAngle(590,2)-51)<1.2);
 assert.ok(bowAngle(630)>bowAngle(450));assert.ok(bowAngle(630,2)<bowAngle(450,2));
 assert.ok(Math.abs(haloAngle(550)-22)<.8&&haloAngle(630)<haloAngle(450));
 assert.ok(phaseResponse(0,46,550)<.001&&phaseResponse(0,37,550)>.04);
 assert.ok(phaseResponse(1,36,550)>phaseResponse(0,36,550));
 assert.equal(airyDisk(0),1);assert.ok(airyDisk(3.8317)<1e-8);
 assert.ok(Math.abs(airyDisk(8.9999)-airyDisk(9.0001))<.0001);
 const map=phaseTexture();assert.equal(map,phaseTexture());assert.equal(map.image.data.length,512*4*4);
});
test('live swatches round-trip and preserve custom settings on reentry',()=>{
 const lib=installSpectralPresets(newStudioLibrary());
 const soap=lib.materials.find(m=>m.id==='spectral-soap');soap.opticalScale=.74;
 const length=lib.materials.length;installSpectralPresets(lib);
 assert.equal(lib.materials.length,length);assert.equal(soap.opticalScale,.74);
 assert.equal(soap.opacity,.05);
 const copy=validateLibrary(JSON.parse(JSON.stringify(lib)));
 assert.equal(copy.materials.filter(m=>m.structuralFinish).length,finishes.length-1);
 soap.abbeNumber=-5;assert.throws(()=>validateLibrary(lib));
});

test('a live lens deposits three finite spectral footprints and respects a narrow source',async()=>{
 const {lightPathBench}=await import('../src/asset-studio/studio-equipment.js');
 const {polishedShape,transformedOptic}=await import('../src/asset-studio/polished-shapes.js');
 const {partMatrix}=await import('../src/asset-studio/view.js');
 const {groundFocus}=await import('../src/asset-studio/ground-caustics.js');
 const {Vector3,Color}=await import('three');
 const lib=installSpectralPresets(lightPathBench()),id='equipment-optical-glass-convex';
 const stamp=lib.assets.find(a=>a.id===id).parts[0],instance=lib.world.instances.find(i=>i.assetId===id);
 const lens=transformedOptic(polishedShape(stamp.stamps),partMatrix(instance.transform,[0,0,0]));
 const glass=lib.materials.find(m=>m.id==='optical-glass'),sun={direction:new Vector3(.12,-1,.02).normalize(),color:new Color(1,1,1)};
 const patches=groundFocus(lens,glass,sun);
 assert.equal(patches.length,6);
 assert.ok(patches.every(p=>[p.light.x,p.light.y,p.light.z].filter(v=>v>0).length===1));
 assert.ok(Math.abs(patches[0].shape.z-patches[4].shape.z)>.01);
 const monochrome=groundFocus(lens,glass,{...sun,color:new Color(0,1,0)});
 assert.equal(monochrome.length,2);assert.ok(monochrome.every(p=>p.light.x===0&&p.light.z===0));
});

test('the prism disperses its receiver deposit in world space and loses it under internal reflection',async()=>{
 const {prismFootprints}=await import('../src/asset-studio/prism-study.js');
 const wide=prismFootprints(54,20),rgb=prismFootprints(54,3,false,true);
 assert.equal(wide.length,20);assert.ok(wide.at(-1).x-wide[0].x>.05);
 assert.deepEqual(rgb.map(p=>p.nm),[610,550,460]);
 assert.equal(prismFootprints(24,20).length,0);
 assert.equal(prismFootprints(54,20,true).length,1);
});
