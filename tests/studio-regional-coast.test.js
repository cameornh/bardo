import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland, REED_TILE} from '../src/asset-studio/wetland.js';
import {backshoreExtension, strandCenter, lagoonFloor} from '../src/asset-studio/coastal-morphology.js';
import {ALONG_DIR_X as ax, ALONG_DIR_Z as az, INLAND_DIR_X as ix, INLAND_DIR_Z as iz} from '../src/asset-studio/coastal-climate.js';
import {COASTAL_SPECIES} from '../src/asset-studio/coastal-flora.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {createHabitat} from '../src/asset-studio/wildlife-habitat.js';
import {validateLibrary} from '../src/asset-studio/model.js';

function station(land,along,d) {
 const x=ax*along-land.x, z=az*along-land.z, shift=d-land.shoreDistance(x,z);
 return [x+ix*shift,z+iz*shift];
}

test('regional surveys widen the dry beach, resolve two submerged bars and keep a berm lip',()=>{
 for(const seed of [0,1,22,2187,765,0xffffffff]){
  const land=new Wetland(seed,undefined,null,1),legacy=new Wetland(seed);
  const along=ax*land.x+az*land.z, extra=backshoreExtension(land.coastProfile,along);
  function transect(l,start,end){
   return Array.from({length:1+4*(end-start)},(_,i)=>l.height(...station(l,along,start+i/4)));
  }
  const surf=transect(land,-78,-5);
  const peaks=surf.flatMap((v,i)=>v>surf[i-1] && v>surf[i+1]?[i]:[]);
  assert.equal(peaks.length,2);
  const trough=Math.min(...surf.slice(peaks[0],peaks[1]));
  for(const i of peaks)assert.ok(surf[i]<0 && surf[i]>trough+.12);
  const lip=Math.max(...transect(land,5,14));
  assert.ok(lip>Math.min(...transect(land,14,19))+.06);
  function crest(l,lo,hi){
   const h=transect(l,lo,hi);
   return lo+h.indexOf(Math.max(...h))/4;
  }
  assert.ok(Math.abs(crest(land,21+Math.floor(extra),46+Math.ceil(extra))-crest(legacy,21,46)-extra)<1.5);
 }
});

test('older traces carry loose debris and isolated pioneers, with a denser dune behind them',()=>{
 const land=new Wetland(2187,undefined,null,1),profile=land.coastProfile;
 const rows=[0,0],cover=[0,0],tiles=new Set();
 for(let a=-120;a<=120;a+=8)for(let d=8;d<=69;d+=8){
  const [x,z]=station(land,ax*land.x+az*land.z+a,d);
  tiles.add(Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE));
 }
 for(const key of tiles){
  const [tx,tz]=key.split(',').map(Number);
  for(const item of coastalPropsForTile(land,tx,tz).items){
   if(item.source!=='storm line')continue;
   const a=ax*(item.x+land.x)+az*(item.z+land.z),d=land.shoreDistance(item.x,item.z);
   for(let i=0;i<2;i++)if(Math.abs(d-strandCenter(a,backshoreExtension(profile,a),i===1))<1.1)rows[i]++;
  }
  for(const c of land.crowns(tx,tz,COASTAL_SPECIES.length)){
   const a=ax*(c.x+land.x)+az*(c.z+land.z),d=land.shoreDistance(c.x,c.z);
   const toe=backshoreExtension(profile,a)+20;
   if(d>toe-20 && d<toe)cover[0]++;
   if(d>toe && d<toe+20)cover[1]++;
  }
 }
 assert.ok(rows.every(n=>n>15),rows.join(','));
 assert.ok(cover[0]>0 && cover[1]>3*cover[0],cover.join(','));
});

test('lagoon floors pinch out alongshore, influence salinity, and use the same habitat in the worker',()=>{
 const land=new Wetland(2187,undefined,null,1);
 const worker=createHabitat(land.seed,land.climate,null,null,1).land;
 const period=land.coastProfile[3],center=period*.5,axis=220+7*Math.sin(center/79);
 assert.ok(lagoonFloor(center,axis,period)<-2);
 assert.ok(Math.abs(lagoonFloor(period,axis,period))<1e-8);
 const {target}=land.regionalView('lagoon'),[x,,z]=target;
 const env=land.environment(x,z);
 assert.ok(env.elevation<land.climate.seaLevelOffset-.4 && env.salinity>.40);
 assert.ok(Math.abs(worker.height(x,z)-env.elevation)<.002);
 assert.deepEqual(worker.coastProfile,land.coastProfile);
 assert.deepEqual(worker.climate,new Wetland(land.seed).climate);
});

test('fresh live worlds export the regional profile version and historical worlds retain their survey',()=>{
 const world=exampleWorlds.find(t=>t.id==='wetland');
 for(const live of [false,true]){
  const library=world.create(undefined,2187,{live});
  const saved=JSON.parse(JSON.stringify(library));validateLibrary(saved);
  assert.equal(saved.world.coastVersion,live?1:undefined);
  const bed=new Wetland(saved.world.wetlandSeed,saved.world.climate,null,saved.world.coastVersion);
  for(const placement of saved.world.instances){
   const [x,y,z]=placement.transform.position;
   assert.ok(Math.abs(y-bed.height(x,z))<.001);
  }
 }
});
