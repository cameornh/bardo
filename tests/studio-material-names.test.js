import test from 'node:test';
import assert from 'node:assert/strict';
import {newStudioLibrary,validateLibrary} from '../src/asset-studio/model.js';
import {exportAsset,exportFamily,importAsset,importFamily} from '../src/asset-studio/asset-package.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {birdMaterials,upgradeOrganismLabels} from '../src/asset-studio/organism-materials.js';
import {installIslandFinishes} from '../src/asset-studio/spectral-presets.js';

const sample=(library,id)=>library.materials.find(m=>m.id===id);
function coast(){
 const library=newStudioLibrary();
 library.world.coastVersion=1;
 installCoastalFaunaMaterials(library);
 return library;
}

test('live stock names survive reload without changing custom names, IDs or finishes',()=>{
 const library=coast();
 assert.equal(sample(library,'shark-skin').name,'Bonnethead shark skin');
 installIslandFinishes(library);
 const scales=sample(library,birdMaterials.leg),bill=sample(library,birdMaterials.bill);
 assert.equal(scales.name,'Scales');
 assert.equal(bill.name,'Bill');
 assert.equal(sample(library,'shark-skin').name,'Bonnethead gray');
 scales.color='#202021';
 bill.name='Ochre';
 const saved=JSON.parse(JSON.stringify(library));
 sample(saved,birdMaterials.leg).name='Scaled skin';
 sample(saved,'shark-skin').name='Bonnethead shark skin';
 const restored=installIslandFinishes(validateLibrary(saved));
 assert.deepEqual(restored,library);
 assert.deepEqual(installIslandFinishes(restored),library);
});

test('old asset and family labels resolve to existing samples, while edited pigments stay separate',()=>{
 const source=coast();
 const tern=growCoastalFaunaAsset('royal-tern',172,true);
 source.assets.push(tern);
 installIslandFinishes(source);
 source.families=[{id:'birds',name:'Birds',members:[{assetId:tern.id,weight:1}]}];
 sample(source,birdMaterials.leg).name='Scaled skin';
 sample(source,birdMaterials.bill).name='Keratin';
 const destination=installIslandFinishes(coast());
 for(const [file,read] of [[exportAsset(source,tern.id),importAsset],[exportFamily(source,'birds'),importFamily]]){
  upgradeOrganismLabels(file.materials);
  assert.deepEqual(read(destination,file).library.materials,destination.materials);
  sample(file,birdMaterials.leg).color='#214442';
  const copy=read(destination,file).library;
  assert.equal(copy.materials.length,destination.materials.length+1);
  assert.equal(copy.materials.at(-1).color,'#214442');
  assert.notEqual(copy.materials.at(-1).id,birdMaterials.leg);
 }
});
