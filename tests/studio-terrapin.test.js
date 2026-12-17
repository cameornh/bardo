import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {collectFaunaEllipsoids,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {LIMITS} from '../src/asset-studio/model.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';

const speciesId='diamondback-terrapin';
const flat={height:()=>0};
const animal={speciesId,guild:'terrapins',len:.2,width:.128,height:.072,x:0,y:.038,z:0,bedY:0,
 phase:0,yaw:0,state:'basking',visibility:1};
const scene=a=>({agents:[a],land:flat,swaleLevel:0,joinAnimals:true,shapedTerrapin:true});
const part=(rows,name)=>rows.filter(e=>e.terrapin.name===name);
const close=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);

test('the terrapin plants four webbed feet on the visible bank and leaves its simulation pose alone',()=>{
 const a={...animal,yaw:.82};
 const original={...a};
 const bed={land:flat,height:(x,z)=>.037+.21*x-.17*z};
 const rows=collectFaunaEllipsoids(scene(a),null,68,[],bed);
 assert.deepEqual(a,original);
 assert.equal(part(rows,'shell').length,1);
 assert.equal(part(rows,'web').length,4);
 assert.equal(part(rows,'toe').length,18);
 assert.equal(part(rows,'claw').length,18);
 for(const e of rows){
  assert.ok(e.bedAligned);
  close(e.ax*e.sx+e.ay*e.sy+e.az*e.sz,0);
  assert.ok([e.cx,e.cy,e.cz,e.thirdRatio,...e.terrapin.tag].every(Number.isFinite));
 }
 const n=new Vector3(-.21,1,.17).normalize();
 for(const e of part(rows,'web')){
  const h=Math.hypot(e.sx,e.sy,e.sz);
  close((e.cy-bed.height(e.cx,e.cz))*n.y,h,.00035);
 }
 const shell=rows[0];
 close(shell.ay,.21*shell.ax-.17*shell.az);
 assert.deepEqual(rows,collectFaunaEllipsoids(scene({...a,phase:3}),null,68,[],bed));
});

test('diagonal steps, broader swimming strokes and withdrawn limbs use one shell and stable markings',()=>{
 const pose=(a,phase)=>collectFaunaEllipsoids(scene({...animal,...a,phase}));
 const paddling={y:-.13,bedY:-.58,state:'grazing'};
 const walk=pose({state:'walking'},0);
 const lift=part(walk,'web').map(e=>e.cy);
 assert.ok(lift[0]>lift[1]&&lift[3]>lift[2]);
 close(lift[0],lift[3]);
 const paddle=pose(paddling,Math.PI/2),reverse=pose(paddling,Math.PI*1.5);
 assert.ok(Math.abs(part(paddle,'web')[1].cx-part(reverse,'web')[1].cx)>.03);
 close(paddle[0].cy,paddling.y+.004*animal.len);
 assert.equal(paddle[0].underwater,1);
 const held=pose({carried:true,y:.8},1.8);
 close(held[0].cy,.8+.004*animal.len);
 assert.ok(part(held,'head')[0].cx<part(walk,'head')[0].cx);
 assert.deepEqual(walk[0].terrapin.tag,held[0].terrapin.tag);
 assert.deepEqual(paddle[0].terrapin.tag,walk[0].terrapin.tag);
});

test('posed shell survives distance reduction, hover and upload while previous scenes retain their old form',t=>{
 const fauna=new CoastalFaunaView({scene:new Scene(),uniforms:{},islandShore:true},'');
 t.after(()=>fauna.dispose());
 assert.ok(fauna.sim.shapedTerrapin);
 const a={...animal};
 fauna.sim=scene(a);
 const near=collectFaunaEllipsoids(fauna.sim);
 const far=collectFaunaEllipsoids(fauna.sim,{x:26,y:1,z:0});
 assert.equal(far.length,1);
 assert.deepEqual(far[0].terrapin,near[0].terrapin);
 assert.deepEqual(reduceActors(near,near.map(()=>a),a,150,[]),near);
 const camera=new PerspectiveCamera();
 camera.position.set(0,.3,1);
 fauna.update(flat,camera,null,null,0,null,null,null,true);
 assert.equal(fauna.geometry.instanceCount,near.length);
 assert.deepEqual(new Set(fauna.hover.owners),new Set([a]));
 for(const [i,e] of near.entries()){
  for(const [j,v] of e.terrapin.tag.entries())close(fauna.skinBuffers.core[4*i+j],v);
 }
 const old=collectFaunaEllipsoids({...scene(a),shapedTerrapin:false});
 assert.ok(old.length>0&&old.every(e=>!e.terrapin));
});

test('editable terrapin fits the stamp budget, includes both eyes and keeps the original placement scale',()=>{
 const live=growCoastalFaunaAsset(speciesId,2187,true),old=growCoastalFaunaAsset(speciesId);
 assert.deepEqual(live.fauna,old.fauna);
 const library={materials:[]};
 installCoastalFaunaMaterials(library);
 const b=live.parts[0],materials=new Set(library.materials.map(m=>m.id));
 assert.ok(b.stamps.length<=LIMITS.stamps);
 assert.ok(b.stamps.every(s=>materials.has(s.materialId)&&s.size.every(v=>v>=.025)));
 assert.equal(b.stamps.filter(s=>s.materialId==='fauna-eye-gloss').length,2);
 assert.ok(b.stamps.filter(s=>s.mode==='paint').length>=39);
 close(old.parts[0].transform.scale[0],1);
});
