import {installOrganismMaterials} from './organism-materials.js';
import {bindShorebirdSculpts} from './shorebird-sculpts.js';
import {asset,material,part,stamp,LIMITS} from './model.js';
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
 // Ordinary editable library assets. Nothing is placed into an existing world.
 const specimens=[
  ['soap','Soap bubble',[.30,.30,.30]],
  ['gasoline','Gasoline sheen on water',[.65,.032,.48]],
  ['pearl','Baroque pearl',[.14,.125,.118]]
 ];
 for(const [finish,name,size] of specimens){
  const id='specimen-'+finish, materialId='spectral-'+finish;
  if(library.assets.length>=LIMITS.assets || library.assets.some(a=>a.id===id) ||
     !library.materials.some(m=>m.id===materialId))continue;
  const a=asset(name);
  a.id=id;
  a.parts=[part(name,[stamp('sphere','add',[0,size[1],0],size,materialId,0)])];
  if(finish==='gasoline' && library.materials.some(m=>m.id==='graphite')){
   a.parts[0].stamps[0].position[1]+=.060;
   a.parts.push(part('Dark sample backing',[stamp('box','add',[0,.03,0],[.70,.03,.53],'graphite',0)]));
  }
  a.spacing=.05;
  library.assets.push(a);
 }
 return library;
}

// Substrate and reflective layer are independently editable. The beach uses
// these same definitions when an animal asset or loose shell enters the editor.
export function installIslandFinishes(library){
 for(const [id,name,color,finish,scale,density,roughness] of [
  ['pen-nacre','Pen shell mother-of-pearl','#c8b9a3','pearl',.98,2720,.23],
  ['beach-beetle-cuticle','Bronze-green beach beetle cuticle','#776441','tiger-beetle',.98,1310,.26]
 ]){
  if(library.materials.length>=LIMITS.materials||library.materials.some(m=>m.id===id))continue;
  library.materials.push(material(id,name,color,{structuralFinish:finish,opticalScale:scale,
   density,roughness,fleckAmount:0,grainDepth:0}));
 }
 return bindShorebirdSculpts(installOrganismMaterials(library));
}
