import test from 'node:test';
import assert from 'node:assert/strict';
import {InstancedBufferGeometry,Float32BufferAttribute} from 'three';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {ReedStand,reedPartMatrix,crownTransform,instancedReed} from '../src/asset-studio/reed-stand.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {crownCut,crownSource,writeCrownCuts} from '../src/asset-studio/crown-budget.js';

const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
const stand=new ReedStand({},lib);
test('playback starts at authored crown height for local and shared plants',()=>{
 let checked=0;
 for(const [variant,asset] of stand.assets.entries()){
  if(!instancedReed(asset))continue;
  for(const size of [.6,1,1.4]){
   const site={x:28,y:3,z:-13,yaw:1.3,size,variant};
   const transform=crownTransform(site);
   const records=asset.parts.map(part=>({part,matrix:transform.clone().multiply(reedPartMatrix(part))}));
   const local=stand.summarizeCrownDamage(records,site,null,true);
   assert.ok(Math.abs(local.heightScale-1)<1e-6,asset.id+' '+local.heightScale);
   if(size===1){
    const sample=stand.summarizeCrownDamage(records,site,transform.invert(),true);
    assert.ok(Math.abs(sample.heightScale-1)<1e-6,asset.id);
    records[0].jointBroken=true;
    assert.ok(stand.summarizeCrownDamage(records,site,null,true).intactFrac<1);
   }
   checked++;
  }
 }
 assert.ok(checked>=78);
});

test('fractional crown cuts keep site-specific pose rows through play, contact and reset',()=>{
 let splits=0;
 for(const asset of stand.assets.filter(instancedReed)){
  const full=crownGeometry(asset,lib.materials,0,null,true),source=crownSource(full,true);
  const g=new InstancedBufferGeometry();
  g.setAttribute('skin',new Float32BufferAttribute([],4));
  for(const pixels of [0,4,12,50]){
   const cut=crownCut(source,pixels,.1);
   const sites=[{_windBase:0},{_windBase:300,_worldPose:true},{}];
   for(const site of sites)site._cut=cut;
   writeCrownCuts(g,sites.flatMap(s=>Array(cut.length).fill(s)));
   const {skin,leafRoot}=g.attributes;
   for(let i=0;i<cut.length;i++){
    const row=skin.getZ(i);
    assert.ok(row>=1&&row<=asset.parts.length);
    assert.equal(skin.getZ(i+cut.length),-300-row);
    assert.equal(skin.getZ(i+2*cut.length),0);
    if(leafRoot.getW(i)>=0){
     assert.ok(leafRoot.getW(i)<asset.parts.length);
     assert.ok(skin.getW(i)>=-2&&skin.getW(i)<=-1);
     assert.equal(leafRoot.getW(i+cut.length),leafRoot.getW(i)+300);
     splits++;
    }
   }
  }
  full.dispose();g.dispose();
 }
 assert.ok(splits>0);
});
