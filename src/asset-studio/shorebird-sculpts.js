import {Color} from 'three';
import {sameValue} from './asset-package.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from './coastal-fauna-assets.js';
import {birdMaterials,installOrganismMaterials} from './organism-materials.js';
import {shorebirdForms} from './shorebird-form.js';

// The original templates used finish swatches for several different parts.
// Compare the actual strokes before assigning anatomical roles. A user can
// have their own bill, extra paint, or a different use for the same swatch.
export function bindShorebirdSculpts(library){
 if(library.world?.coastVersion!==1||!library.assets)return library;
 const materials=new Map(library.materials.map(m=>[m.id,m]));
 const birds=library.assets.filter(a=>Object.hasOwn(shorebirdForms,a.fauna?.speciesId)&&
  a.id==='fauna-'+a.fauna.speciesId&&a.parts.length===1&&!a.parts[0].stamps.some(s=>s.pigment));
 if(!birds.length)return library;
 const reference={materials:[]};
 installCoastalFaunaMaterials(reference);
 installOrganismMaterials(reference);
 const stock=new Map(reference.materials.map(m=>[m.id,m]));
 const original=id=>materials.has(id)&&sameValue({surfaceMode:'auto',...stock.get(id)},
  {surfaceMode:'auto',...materials.get(id)});
 if(!Object.values(birdMaterials).every(original))return library;
 for(const a of birds){
  const part=a.parts[0],template=growCoastalFaunaAsset(a.fauna.speciesId,library.world.wetlandSeed,true).parts[0];
  if(!sameValue(part.stamps,template.stamps)||!sameValue(part.marks,template.marks))continue;
  const strokes=[...part.stamps,...part.marks];
  if(![...new Set(strokes.map(s=>s.materialId))].every(original))continue;
  for(const stroke of strokes){
   // Eyes are volumes on the two close-up sculpts and dabs on the others.
   // The tern also borrowed the eye swatch for its legs.
   const role=stroke.id?.split('-')[0];
   const id=role==='leg'?birdMaterials.leg:role==='bill'?birdMaterials.bill:
    stroke.materialId===birdMaterials.eye?birdMaterials.eye:birdMaterials.feather;
   if(id===stroke.materialId)continue;
   const from=new Color(stock.get(stroke.materialId).color).toArray();
   const base=new Color(stock.get(id).color).toArray();
   stroke.pigment=from.map((v,i)=>v/base[i]);
   stroke.materialId=id;
  }
 }
 return library;
}
