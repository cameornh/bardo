import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3,PerspectiveCamera} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {RockView} from '../src/asset-studio/island-shore/rock-view.js';
import {attachStoneFinish,markStones} from '../src/asset-studio/island-shore/finish.js';

function setup(t){
 const land=new Wetland(2187),sea=new WindSea(8,65);
 sea.coastal={land};
 const camera=new PerspectiveCamera(52,1.36,.01,500);
 const view={scene:new Scene(),camera,sea,uniforms:{},beachDetail:{distance:40,compactMidrange:true},
  spectralOptics:true,islandShore:{markStones}};
 const rocks=view.islandShore.rocks=new RockView(view);
 const props=new CoastalPropsView(view,'');
 t.after(()=>{props.dispose();rocks.dispose();});
 const pose=props.strandView(land,land.transectViewpoints().beach.target,'coquina');
 const aim=new Vector3(...pose.target),dir=new Vector3(...pose.position).sub(aim).normalize();
 const key=Math.floor(aim.x/REED_TILE)+','+Math.floor(aim.z/REED_TILE);
 const mesh=props.mesh.geometry;
 function at(distance,detail=40){
  view.beachDetail.distance=detail;
  camera.position.copy(aim).addScaledVector(dir,distance);
  camera.lookAt(aim);props.update(land,camera);
  assert.ok(props.uniforms.propEye.value.equals(camera.position));
  return mesh.userData.rows.filter(e=>e.anchor.outcrop&&e.anchor.x===aim.x&&e.anchor.z===aim.z);
 }
 return {props,mesh,key,at,rocks,land};
}

test('the live shelf, loose blocks and marked stones use local rays beyond the near projection switch',t=>{
 const {props,mesh,at,rocks}=setup(t);
 for(const mat of [props.renderMat,props.softMaterial]){
  attachStoneFinish(mat,{});
  const shader=mat.vertexShader;
  const branch=shader.indexOf('if(useRay){');
  // A stale injection once left the plane clipper with a zero direction.
  assert.match(shader.slice(0,branch),/useRay=useRay\|\|vBlock>=0\.\|\|vStone< -1\.5/);
  assert.match(shader.slice(branch),/vRayLocal=toLocal\*rayView/);
 }
 const shelf=at(12);
 assert.ok(shelf.length>5);
 let fixed=0,loose=0;
 const data=rocks.facets.value.image.data;
 for(const [i,row] of mesh.userData.rows.entries()){
  if(!row.planes)continue;
  const tag=mesh.attributes.propEco;
  assert.ok(tag.getY(i)<-.5);
  const index=-3-tag.getX(i);
  assert.ok(index>=0);
  assert.equal(data[4*index],row.planes.length);
  if(row.anchor.outcrop)fixed++;
  else if(row.movingPart)loose++;
 }
 assert.ok(fixed>=shelf.length&&loose>=2);
});

test('a shelf crosses the prop tile boundary once, coarsens, fades and returns without a distant physics tile',t=>{
 const {props,mesh,key,at}=setup(t);
 const signature=e=>[e.cx,e.cy,e.cz,e.ax,e.by,e.nz,e.deposit,e.planes];
 const near=at(5,200).map(signature);
 assert.ok(near.length>5);
 for(const d of [12,45,80,86,95,110,130,150]){
  const rows=at(d,200);
  assert.ok(rows.length>0&&rows.length<=near.length);
  if(d<=110)assert.deepEqual(rows.map(signature),near,'tile handoff at '+d+' m');
  assert.equal(new Set(rows.map(e=>e.anchor)).size,1);
  assert.ok(rows.every(e=>e.maxRange*.70>=d));
  assert.ok(mesh.userData.rows.every(e=>e.anchor.outcrop||e.maxRange<=86));
 }
 assert.deepEqual(props.distantShelves.get(key).tile.ellipsoids.map(signature),near);
 assert.equal(props.distantShelves.get(key).tile.groups.length,0);
 assert.equal(props.visibleItems.some(it=>it.anchor?.outcrop),false);
 const medium=at(130,25),far=at(195,25);
 assert.ok(medium.length>far.length&&medium.length<near.length);
 assert.equal(far.length,1);
 assert.ok(far[0].maxRange>195&&far[0].maxRange*.70<195);
 assert.equal(props.tiles.has(key),false);
 assert.equal(at(230,200).length,0);
 assert.deepEqual(at(5,200).map(signature),near);
});

test('distant geology respects chipped faces and never duplicates the detached piece',t=>{
 const {props,at,key}=setup(t);
 const near=at(5,200),bank=near[0].anchor;
 const planes=[...near[0].planes,[1,0,0,.31,1]];
 const cut={rock:true,id:bank.id,index:bank.indices[0],remainder:planes,
  row:{...near[0]},flake:{grain:{stone:'coquina-rock'},mass:.01}};
 at(150,200);
 props.cuts.set(key,[cut]);
 assert.ok(at(149,200).length);
 const remote=props.distantShelves.get(key).tile.ellipsoids;
 assert.equal(remote.length,near.length);
 assert.deepEqual(remote[0].planes,planes);
 assert.ok(remote.every(e=>e.anchor.fixed&&!e.movingPart));
 props.resetDisturbances();
 at(150,200);
 assert.deepEqual(props.distantShelves.get(key).tile.ellipsoids[0].planes,near[0].planes);
});

test('large driftwood fades with its shadow before the fine tile is evicted',t=>{
 const {props,mesh,at}=setup(t);
 at(40,200);
 const long=[];
 for(const tile of props.tiles.values())for(const e of tile.ellipsoids)
  if(e.anchor?.timber&&e.maxRange>86)long.push(e);
 assert.ok(long.length>0);
 assert.ok(mesh.userData.rows.some(row=>row.maxRange===86&&long.some(e=>e.anchor===row.anchor)));
 assert.ok(long.every(e=>e.maxRange>86),'authored geometry must stay intact');
 assert.ok(props.shadowMaterial.defines.SHORE_SHADOWS);
 assert.match(props.shadowMaterial.vertexShader,/propFade\(.*propEye-propCenter/);
});
