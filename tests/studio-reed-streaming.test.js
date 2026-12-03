import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';

test('drift and gusts match a full foredune rebuild without resending plant positions',t=>{
 const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
 const land=new Wetland(2187,lib.world.climate,lib.materials.find(m=>m.id==='sand'));
 const assets=reedFamily(lib);
 const view={oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}},activePhysics:null,
  sand:{version:0,transportHeight(){return .04*this.version;}}};
 const reeds=new WetlandReeds(view,'uniform vec3 sunDirection,sunColor; vec3 env(vec3 n,float d){return vec3(1.);}');
 t.after(()=>reeds.dispose());
 const placed=lib.world.instances.filter(i=>assets.some(a=>instancedReed(a)&&a.id===i.assetId));
 if(!placed.length)placed.push({id:'test-plant',assetId:assets.find(instancedReed).id,
  transform:{position:[0,0,0],scale:[1,1,1],rotation:[0,0,0]}});
 reeds.configure(assets,lib.materials,placed);
 const vp=land.transectViewpoints().foredune,cam=new PerspectiveCamera(48,1.5,.4,10000);
 cam.position.set(...vp.position);cam.lookAt(...vp.target);
 const update=()=>reeds.update(land,cam,lib.world.wind,1,view);
 update();
 const meshes=reeds.group.children.filter(m=>m.geometry.instanceCount>0&&!m.userData.horizon);
 const versions=()=>meshes.map(m=>m.geometry.attributes.site.version);
 const snapshot=()=>meshes.map(({geometry:g})=>['site','rootDelta','siteTrait','growthPose'].map(k=>{
  const a=g.attributes[k];
  return a.array.slice(0,g.instanceCount*a.itemSize);
 }));
 const initial=versions();
 view.sand.version++;
 lib.world.wind.speed+=3;
 const start=performance.now();
 update();
 const elapsed=performance.now()-start;
 assert.deepEqual(versions(),initial);
 const fast=snapshot();
 assert.ok(fast.some(([,roots])=>roots.some(h=>Math.abs(h-.04)<.0001)));
 reeds.signature=undefined;
 const full=performance.now();
 update();
 t.diagnostic('Drift and gust '+elapsed.toFixed(2)+' ms, rebuild '+(performance.now()-full).toFixed(2)+' ms');
 assert.deepEqual(snapshot(),fast);
 assert.notDeepEqual(versions(),initial);

 // Moving a planted crown should suppress its new neighbours and restore its old ones.
 const wild=()=>Array.from(reeds.tiles.values()).flat();
 const target=wild()[0],original=placed[0].transform.position;
 const horizon=new Map(reeds.horizonTiles);
 assert.ok(target&&horizon.size);
 placed[0].transform.position=[target.x,target.y,target.z];
 update();
 assert.ok(!wild().some(s=>s.id===target.id));
 placed[0].transform.position=original;
 update();
 assert.ok(wild().some(s=>s.id===target.id));
 for(const [key,tile] of horizon)assert.equal(reeds.horizonTiles.get(key),tile);
});
