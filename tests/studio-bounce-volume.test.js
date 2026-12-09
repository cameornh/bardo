import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Vector3} from 'three';
import {bakeFast} from '../src/asset-studio/sculpt-fast.js';
import {indirectShadowBench} from '../src/asset-studio/studio-equipment.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {bounceUniforms,updateBounce} from '../src/asset-studio/optic-bounce.js';

function setup(){
 const library=indirectShadowBench();
 validateLibrary(library);
 const group=new Group(),surfaces=new Map(),bounceParts=[];
 for(const key of ['vermilion','shade']){
  const object=new Group();group.add(object);
  const a=library.assets.find(a=>a.id===key),stamps=a.parts[0].stamps;
  if(key==='vermilion')surfaces.set(key,bakeFast(stamps,a.spacing));
  else object.position.set(2,1,0);
  bounceParts.push({object,key,stamp:stamps.length===1?stamps[0]:null});
 }
 const view={library,surfaces,bounceParts,materialIndices:new Map(library.materials.map((m,i)=>[m.id,i])),
  controls:{target:new Vector3()},camera:{position:new Vector3()},indirectOptics:true,
  activeLamps:[],raySolids:[],uniforms:{sunDirection:{value:new Vector3(0,1,0)},sunColor:{value:new Color(1,1,1)}},
  shadowUniforms:bounceUniforms()};
 updateBounce(view);
 return view;
}

test('a carved donor emits from actual material and preserves the opening when offscreen',()=>{
 const view=setup(),u=view.shadowUniforms,v=view.bounceVolume;
 assert.ok(u.bounceCount.value>0);
 assert.ok(u.bounceFlux.value[0].x>u.bounceFlux.value[0].z);
 assert.equal(v.blocked(new Vector3(0,-1,0),new Vector3(0,1,0)),false);
 assert.equal(v.blocked(new Vector3(.5,-1,0),new Vector3(.5,1,0)),true);
 const version=v.texture.version;
 view.camera.position.set(0,0,-30);updateBounce(view);
 assert.equal(v.texture.version,version);
 assert.ok(u.bounceCount.value>0);
 v.dispose();
});

test('moving a thin blocker updates visibility and hides indirect donors from the sun',()=>{
 const view=setup(),v=view.bounceVolume;
 const a=new Vector3(0,.5,0),b=new Vector3(0,2,0);
 assert.equal(v.blocked(a,b),false);
 const shelf=view.bounceParts[1].object;
 shelf.position.x=0;shelf.rotation.z=.12;updateBounce(view);
 assert.equal(v.blocked(a,b),true);
 assert.equal(view.shadowUniforms.bounceCount.value,0);
 shelf.visible=false;updateBounce(view);
 assert.equal(v.blocked(a,b),false);
 assert.ok(view.shadowUniforms.bounceCount.value>0);
 v.dispose();
});
