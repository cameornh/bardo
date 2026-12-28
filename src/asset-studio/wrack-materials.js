import {Vector2,Vector4} from 'three';
import {SurfaceSample} from './organism-materials.js';
import {frondMaterial} from './pelagic-drift.js';

// Dry bulk samples have their own packing, finish and fuel properties.
// Only Sargassum has a single resolved parent tissue. Storm-sheared
// grass is still pooled across the meadow's different species.
export const wrackMaterials=[
 {id:'sargassum-wrack',name:'Sargassum seaweed wrack',color:'#7a6228',tissue:frondMaterial,
  properties:{density:420,roughness:.68,moisture:.34,fuelEnergy:1.2e7,burnRate:.018}},
 {id:'seagrass-wrack',name:'Seagrass wrack',color:'#4d5232',
  properties:{density:360,roughness:.78,moisture:.22,fuelEnergy:1.35e7,burnRate:.025}}
];

export class WrackSurfaces {
 constructor(uniforms){
  this.samples=wrackMaterials.map(({id,color,tissue,properties})=>({
   dry:new SurfaceSample({id,color,...properties}),
   tissue:tissue&&new SurfaceSample(tissue)
  }));
  this.tint=wrackMaterials.map(()=>new Vector4(1,1,1,0));
  this.metal=new Vector2();
  uniforms.wrackTint={value:this.tint};
  uniforms.wrackMetal={value:this.metal};
 }
 update(materials=[]){
  for(let i=0;i<this.samples.length;i++){
   const {dry,tissue}=this.samples[i];
   dry.read(materials);
   // Multiplying reflectance ratios preserves the original variation
   // between ribbons and lobes. Geometry never depends on library edits.
   const {r,g,b}=dry.tint,source=tissue?.read(materials).tint;
   this.tint[i].set(r*(source?.r??1),g*(source?.g??1),b*(source?.b??1),
    dry.finish.x-dry.preset.roughness);
   this.metal.setComponent(i,dry.finish.y);
  }
 }
}
