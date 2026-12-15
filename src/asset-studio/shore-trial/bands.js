import {DataArrayTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three';
import {OCEAN_SIZE as N,WAVE_BANDS} from '../ocean.js';

// Keep the live sea's exact packed samples, rotations, bracketing frames
// and mip chains. One array replaces six samplers on the two trial surfaces.
export class SurfBands{
 constructor(){
  this.texture=new DataArrayTexture(new Uint8Array(N*N*4*WAVE_BANDS.length*2),N,N,WAVE_BANDS.length*2);
  this.texture.wrapS=this.texture.wrapT=RepeatWrapping;
  this.texture.generateMipmaps=true;this.texture.anisotropy=4;
  this.texture.minFilter=LinearMipmapLinearFilter;this.texture.magFilter=LinearFilter;
  this.versions=[];
 }
 update(bands){
  for(let i=0;i<bands.length;i++){
   const {height,slope}=bands[i];
   if(this.versions[i]===height.version)continue;
   this.versions[i]=height.version;
   this.texture.image.data.set(height.image.data,N*N*4*i);
   this.texture.image.data.set(slope.image.data,N*N*4*(i+bands.length));
   this.texture.needsUpdate=true;
  }
 }
}

export function sampleBands(source){
 if(!source.includes('uniform sampler2D height0;'))return source;
 for(let i=0;i<WAVE_BANDS.length;i++){
  source=source.replace('uniform sampler2D height'+i+';','')
   .replace('uniform sampler2D slope'+i+';','')
   .replaceAll('textureLod(height'+i+',uv'+i+'(p),','textureLod(surfBands,vec3(uv'+i+'(p),'+i+'.),')
   .replaceAll('textureLod(height'+i+',uv'+i+'(surface.xz),','textureLod(surfBands,vec3(uv'+i+'(surface.xz),'+i+'.),')
   .replaceAll('texture2D(slope'+i+',uv'+i+'(p))','texture(surfBands,vec3(uv'+i+'(p),'+(i+WAVE_BANDS.length)+'.))');
 }
 return 'uniform highp sampler2DArray surfBands;\n'+source;
}
