import {Color,Vector2} from 'three';
import {cuticleStack} from './layered-cuticle.js';
import {finishIndex} from './spectral-optics.js';
import {LIMITS,material} from './model.js';
import {frondDensity,frondMaterial} from './pelagic-drift.js';

// Standard studio solids. Mechanical values describe bulk samples at the
// studio's resolution, not the mass of the whole animal or a gas-filled raft.
export const featherProperties={roughness:.56,porosity:.08,density:620,youngModulus:1.2e8,
 tensileStrength:5.5e6,yieldStress:8.5e6,cohesion:3e5,adhesion:2e5};
export const eyeProperties={roughness:.10,porosity:.01,density:1100,youngModulus:1.2e8,
 tensileStrength:3e6,yieldStress:4e6,cohesion:3e5,adhesion:2e5};
export const keratinProperties={roughness:.24,porosity:.03,density:1200,youngModulus:2.4e9,
 tensileStrength:1e7,yieldStress:1.5e7,cohesion:5e5,adhesion:3e5};
export const birdMaterials=Object.freeze({
 feather:'bird-plumage',bill:'keratin',eye:'fauna-eye-gloss',leg:'scaled-skin'
});
const wet={heatCapacity:3500,thermalConductivity:.5,porosity:.04,waterContent:.75};
export const pearlProperties={density:2720,porosity:.003,roughness:.16,youngModulus:6e10,
 tensileStrength:4e6,yieldStress:2.5e7,heatCapacity:820,thermalConductivity:2.2};
export const mantleProperties={...wet,density:1050,roughness:.31,youngModulus:1.4e5,tensileStrength:8e4,yieldStress:4e4};
export const greenShell='spectral-'+cuticleStack.id;
export const greenShellFinish={structuralFinish:cuticleStack.id,opticalScale:1,
 roughness:.26,porosity:.08,density:1180,youngModulus:3.5e9,tensileStrength:1.2e7,grainDepth:0,fleckAmount:0};
export const greenShellBase='#2a2616';
const definitions=[
 [greenShell,cuticleStack.name,greenShellBase,greenShellFinish],
 ['smooth-hide','Smooth hide','#927553',{...wet,density:1043,roughness:.32,
  youngModulus:1.6e6,tensileStrength:1.2e6,yieldStress:8e5}],
 ['fin-web','Fin web','#bba887',{...wet,density:1030,roughness:.29,
  youngModulus:3.2e6,tensileStrength:1.3e6,yieldStress:9e5}],
 ['clam-mantle','Clam mantle','#317f9d',mantleProperties],
 ['porcelain-pearl','Porcelain pearl','#fff4df',pearlProperties],
 ['bird-plumage','Feather','#ece8df',{...featherProperties,waterContent:.35}],
 ['midnight-hide','Midnight hide','#483579',{...wet,density:1160,roughness:.54,
  youngModulus:2e6,tensileStrength:1.2e6,yieldStress:8e5}],
 ['burgundy-lining','Cinnabar','#873438',{...wet,density:1040,roughness:.35,
  youngModulus:1.8e5,tensileStrength:1.1e5,yieldStress:7e4}],
 ['turquoise','Turquoise','#53c9c1',{density:2700,roughness:.35,youngModulus:4e10,
  tensileStrength:7e6,yieldStress:9e7,porosity:.025}],
 ['gold','Gold','#fbe5ab',{density:19300,roughness:.248,metallic:1,porosity:0,
  youngModulus:7.9e10,tensileStrength:1.2e8,yieldStress:3e7,heatCapacity:129,
  thermalConductivity:318,electricalConductivity:4.1e7,meltingPoint:1337,boilingPoint:3129}],
 [frondMaterial,'Sargassum tissue','#b88c3d',{...wet,density:frondDensity,roughness:.65,
  youngModulus:4e6,tensileStrength:1e6,yieldStress:6e5,waterContent:.84}],
 // Reuse the old eye record, tern bill sample and bulk leg properties.
 [birdMaterials.eye,'Glossy animal eye','#0d0e11',{...eyeProperties,waterContent:.35}],
 [birdMaterials.bill,'Bill','#fae8ce',{...keratinProperties,waterContent:.35}],
 [birdMaterials.leg,'Scales','#d4ac8d',{...wet,roughness:.42,density:1090,
  youngModulus:4.5e7,tensileStrength:2e6,yieldStress:3e6,cohesion:3e5,adhesion:2e5}]
].map(args=>material(...args));

// Only the live studio upgrades stock labels. Keep saved IDs, custom names
// and finishes, including when comparing an incoming asset with the library.
const labelChanges=new Map([
 [birdMaterials.feather,'Coastal plumage white'],
 [birdMaterials.bill,'Keratin'],
 [birdMaterials.leg,'Scaled skin'],
 ['burgundy-lining','Burgundy lining'],
 ['shark-skin','Bonnethead shark skin','Bonnethead gray']
].map(([id,from,to])=>[id,{from,to:to??definitions.find(p=>p.id===id).name}]));
export function upgradeOrganismLabels(materials){
 for(const m of materials){
  const change=labelChanges.get(m?.id);
  if(change&&m.name===change.from)m.name=change.to;
 }
}

export function installOrganismMaterials(library){
 upgradeOrganismLabels(library.materials);
 for(const preset of definitions){
  if(library.materials.length>=LIMITS.materials)break;
  if(!library.materials.some(m=>m.id===preset.id))library.materials.push({...preset});
 }
 return library;
}

// A part carries a material ID and a pigment variation, which may also
// encode age, individual markings or a conductor's surrounding medium.
// Store the variation relative to the reference sample in linear light.
// Resolve before visual compaction. Procedural pigments finish on the GPU.
export class SurfaceSample {
 constructor(preset){
  this.preset=typeof preset==='string'?definitions.find(p=>p.id===preset):preset;
  this.reference=new Color(this.preset.color);
  this.tint=new Color();
  this.finish=new Vector2(this.preset.roughness,this.preset.metallic??0);
 }
 read(materials){
  const {preset,reference,tint,finish}=this;
  const m=materials.find(x=>x.id===preset.id)??preset;
  if(this.color!==m.color){
   this.color=m.color;
   tint.set(m.color);
   tint.setRGB(tint.r/reference.r,tint.g/reference.g,tint.b/reference.b);
  }
  finish.set(m.roughness,m.metallic??0);
  if(preset.structuralFinish){
   this.coating=finishIndex(m.structuralFinish);
   this.scale=m.opticalScale??1;
  }
  return this;
 }
}

export class OrganismSurfaces {
 constructor(){
  this.samples=new Map(definitions.map(p=>[p.id,new SurfaceSample(p)]));
  this.samples.set('shell-calc',new SurfaceSample({id:'shell-calc',color:'#ebe5d8',roughness:.42}));
  const lining=this.samples.get('burgundy-lining');
  this.uniforms={
   liningTint:{value:lining.tint},liningFinish:{value:lining.finish},
   turquoiseTint:{value:this.samples.get('turquoise').tint},
   featherTint:{value:this.samples.get('bird-plumage').tint}
  };
 }
 apply(materials,rows){
  for(const sample of this.samples.values())sample.read(materials);
  for(const e of rows){
   if(!e.materialId)continue;
   const sample=this.samples.get(e.materialId);
   if(!sample)continue;
   const {tint,finish}=sample;
   if(!e.proceduralPigment){
    e.r*=tint.r;
    e.g*=tint.g;
    e.b*=tint.b;
   }
   if(e.poreSpacing){
    e.coating=sample.coating;
    e.opticalScale=sample.scale;
   }
   e.rough=finish.x;
   e.metal=finish.y;
  }
 }
}
