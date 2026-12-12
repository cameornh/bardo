import * as T from 'three';
import {CoastalCloudVolume} from '../src/asset-studio/coastal-clouds.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

// Exercise the production sky pass with the same column on each exposure.
// Pixel differences isolate the atmospheric contribution even at the horizon.
export function checkCoastalOptics(renderer){
 const vec=(...args)=>({value:new T.Vector3(...args)});
 const light=vec(1,.25,0);light.value.normalize();
 const sky={sunDirection:light,sunColor:vec(.78,.75,.70),skyHorizon:vec(.38,.48,.61),skyZenith:vec(.10,.21,.4),
  moonDir:vec(0,-1,0),moonParams:{value:new T.Vector4()}};
 const clouds=new CoastalCloudVolume(renderer,sky);clouds.enablePhotometeors();
 clouds.skyMaterial.defines.ISLAND_TWILIGHT=1;
 const width=512,height=128,output=new T.WebGLRenderTarget(width,height);
 const prior=renderer.getRenderTarget(),u=clouds.u;
 try{
  const climate={...DEFAULT_COASTAL_CLIMATE,cloudCover:0,relativeHumidity:.48};
  const weather={mode:'auto',rainIntensity:.6,airXKm:0,airZKm:0,cloudCover:0,windSpeed:4,pressureHpa:1014};
  clouds.update({seed:2187},{solar:{sunDirection:light.value.toArray(),elevationDeg:14},climate},{speed:4,heading:0},weather,0,new T.Vector3(0,1.6,0),0);
  if(u.rainOptics.value!==.6)throw Error('Weather did not reach the coastal optics shader');
  u.cloudLayer.value.set(.8,1.2,0,0);u.upperDecks.value.z=u.upperDecks.value.w=0;
  u.marineAir.value.y=0;clouds.mesh.material=clouds.skyMaterial;
  const capture=rain=>{
   u.rainOptics.value=rain;renderer.setRenderTarget(output);
   renderer.render(clouds.scene,clouds.camera);
   const pixels=new Uint8Array(width*height*4);renderer.readRenderTargetPixels(output,0,0,width,height,pixels);return pixels;
  };
  const diff=(a,b)=>{
   let primary=0,secondary=0,elsewhere=0;
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=4*(y*width+x);
    if(Math.max(...[0,1,2].map(c=>Math.abs(a[i+c]-b[i+c])))<=2)continue;
    const el=(.5*Math.PI)*((y+.5)/height)**2,az=2*Math.PI*((x+.5)/width-.5);
    const mu=-(light.value.x*Math.cos(el)*Math.cos(az)+light.value.y*Math.sin(el));
    const angle=Math.acos(Math.min(1,Math.max(-1,mu)))*180/Math.PI;
    if(angle>=38&&angle<=44)primary++;else if(angle>=49&&angle<=55)secondary++;
    else if(angle<26||angle>62)elsewhere++;
   }
   return {primary,secondary,elsewhere};
  };
  const sunlit=diff(capture(0),capture(.6));sky.sunColor.value.set(0,0,0);
  const darkA=capture(0),darkB=capture(.6),darkPixels=darkA.reduce((sum,v,i)=>sum+Number(darkB[i]!==v),0);
  return {...sunlit,darkPixels,pass:sunlit.primary>10&&sunlit.secondary>10&&!sunlit.elsewhere&&!darkPixels};
 }finally{renderer.setRenderTarget(prior);output.dispose();clouds.dispose();}
}
