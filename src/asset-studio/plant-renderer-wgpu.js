import {plantPass} from './plant-projection-wgpu.js';
import {plantMotion} from './plant-motion-wgpu.js';
import {plantEnvironment} from './plant-environment.js';

// One submission per view. Consume resolved before reusing the attachments.
// Physics, plant selection and the receiver grid stay on the host. Secondary
// cameras never advance time, change LOD selection or move the receiver grid.
export function plantRenderer(device,width,height,capacity,land){
 const pass=plantPass(device,width,height,capacity);
 const motion=plantMotion(device,pass),environment=plantEnvironment(land);
 let source,eye,lighting;
 return {
  pass,environment,backend:'Native wgpu vegetation · CPU physics and environment',
  prepare(reeds,camera,simulation,atmosphere,weather){
   source=reeds;eye=camera;
   const {direction:sun,color:light}=atmosphere.keyLight;
   environment.update(simulation,camera,sun,weather,atmosphere);
   lighting={sun,light,sh:Float32Array.from(atmosphere.environment.flatMap(v=>v.toArray())),environment};
  },
  encode(encoder,{camera=eye,mirror=false,side=mirror?1:0,shadows=true}={}){
   if(!source)throw Error('Prepare vegetation before drawing');
   const count=motion.encode(encoder,source,eye,environment.seaLevel,mirror);
   pass.encode(encoder,camera.matrixWorldInverse.elements,camera.projectionMatrix.elements,count,{...lighting,side,shadows});
   return count;
  },
  dispose(){motion.dispose();pass.dispose();}
 };
}
