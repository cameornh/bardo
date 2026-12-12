import {material,LIMITS} from './model.js';
import {finishes} from './spectral-optics.js';

// These are material swatches in the live editor. Assigning a coating never
// introduces a new species or deposits fuel in the beach simulation.
const swatches=[
 ['#f9ffff',.045,{opacity:.05,ior:1.333,absorption:0,scattering:0}],
 ['#799ea9',.085,{opacity:.12,ior:1.333,absorption:.18,scattering:.007}],
 ['#eee4d5',.28],['#302625',.47],['#6f5738',.24],['#708178',.25],
 ['#a48378',.3],['#a9a295',.21],['#abaeb3',.19,{metallic:.82}]
];
export function installSpectralPresets(library){
 const glass=library.materials.find(m=>m.id==='optical-glass');
 if(glass)glass.abbeNumber??=64;
 for(const [i,[color,roughness,props]] of swatches.entries()){
  const f=finishes[i+1],id='spectral-'+f.id;
  if(library.materials.length>=LIMITS.materials)break;
  if(library.materials.some(m=>m.id===id))continue;
  library.materials.push(material(id,f.name,color,{...props,roughness,grainDepth:0,fleckAmount:0,structuralFinish:f.id,opticalScale:1}));
 }
 return library;
}
