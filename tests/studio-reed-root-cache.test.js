import test from 'node:test';
import assert from 'node:assert/strict';
import {reedRootCache} from '../src/asset-studio/reed-root-cache.js';
import {reedRootSampler} from '../src/asset-studio/wetland-reeds.js';

test('cached crown contact follows the rendered triangles across grid motion, sand transport and uprooting',()=>{
 const land={height:(x,z)=>.001*x*x-.002*z*z+.03*Math.sin(.8*x+z)};
 const sites=Array.from({length:200},(_,i)=>({x:i*.95-93,z:38*Math.sin(i*.21)}));
 for(const [ex,ez] of [[0,0],[.61,-.17],[32,8]]){
  const cache=reedRootCache(land,ex,ez);
  for(let t=0;t<5;t++){
   const wind=t?{transportHeight:(x,z)=>.1*Math.cos(x+z+t)}:null;
   const sample=cache.refresh(wind),reference=reedRootSampler(land,wind,ex,ez);
   const moved=sites[40];moved.x+=.1;moved.terrainY=land.height(moved.x,moved.z)+.05*t;
   for(const site of sites)for(const lod of [0,1,2]){
    assert.equal(sample(site,lod),reference(site,lod));
    assert.equal(sample.outsideDrift(site),reference.outsideDrift(site));
   }
  }
 }
});
