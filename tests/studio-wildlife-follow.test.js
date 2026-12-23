import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {smallWildlifeView,wildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {followWildlife} from '../src/asset-studio/wildlife-follow.js';

const land={height:()=>0,climate:{dayOfYear:150,seaLevelOffset:0}};
const plover=(x=0)=>({speciesId:'wilsons-plover',x,y:.07,z:0,yaw:.4,len:.18});
function scene(sim,shot){
 const camera={position:new Vector3(...shot.position)};
 const controls={target:new Vector3(...shot.target),update(){}};
 const view={camera,controls,garden:{land,fauna:{sim,groundContact:{land,height:()=>0}}}};
 return {view,camera,controls,step:followWildlife(view,shot)};
}

test('a camera cut follows the same resident through a turn, interpolation and a crossing',()=>{
 const a=plover(),b=plover(.04),sim={agents:[a,b],land,sectorRecords:new Map()};
 const shot=smallWildlifeView(sim,land,'wilsons-plover',a);
 const {step,camera,controls,view}=scene(sim,shot);
 const offset=camera.position.clone().sub(controls.target);
 sim.agents.reverse();
 Object.assign(a,{x:.3,z:.4,yaw:3.1,prevSimX:0,prevSimZ:0,prevSimY:.07});
 sim.poseLag=.5;
 view.garden.fauna.groundContact.height=()=>.03;
 const before=structuredClone(a);
 assert.ok(step());
 assert.ok(controls.target.distanceTo(new Vector3(.15,.10,.2))<1e-8);
 assert.ok(camera.position.clone().sub(controls.target).distanceTo(offset)<1e-8);
 assert.deepEqual(a,before);
 sim.poseLag=0;
 assert.ok(step());
 assert.equal(controls.target.x,.3);
 sim.agents=[b];
 assert.equal(step(),false);
 assert.equal(controls.target.x,.3);
});

test('orbit, pan, wheel, flying and walking each relinquish the camera without a snap',()=>{
 for(const move of [
  v=>v.camera.position.applyAxisAngle(new Vector3(0,1,0),.1),
  v=>v.controls.target.x+=.1,
  v=>v.camera.position.multiplyScalar(.95),
  v=>{v.camera.position.z+=.5;v.controls.target.z+=.5;},
  v=>v.firstPerson=true
 ]){
  const a=plover(),sim={agents:[a],land};
  const {view,step,camera,controls}=scene(sim,smallWildlifeView(sim,land,a.speciesId,a));
  assert.ok(step());
  move(view);
  const at=camera.position.clone(),aim=controls.target.clone();
  a.x=2;
  assert.equal(step(),false);
  assert.deepEqual(camera.position,at);
  assert.deepEqual(controls.target,aim);
 }
});

test('a squid visit ends tracking on departure, and a landscape without an animal stays free',()=>{
 const a={speciesId:'brief-squid',x:0,y:.3,z:0,size:.12,yaw:.8,visit:3,presence:1};
 const sim={agents:[],sectorRecords:new Map([[1,{squid:[a]}]])};
 const {step,controls}=scene(sim,smallWildlifeView(sim,land,'squid',a));
 a.z=.38;
 assert.ok(step());
 assert.equal(controls.target.z,.38);
 a.visit++;
 assert.equal(step(),false);
 const fallback={target:[0,0,0],position:[1,1,1]};
 assert.equal(scene(sim,wildlifeView([],land,fallback)).step,null);
});

test('live seabed transects follow the same animal when its survey tile loads and when carried',t=>{
 const coast=new Wetland(2187,undefined,null,1);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true},'');
 t.after(()=>props.dispose());
 const origin=coast.transectViewpoints().nearshore.target;
 for(const id of ['live-sand-dollar','live-sea-star']){
  props.tiles.clear();
  const shot=props.habitatView(coast,origin,id);
  assert.ok(shot?.track);
  const {step,controls}=scene({agents:[]},shot);
  assert.ok(step());
  const [x,,z]=shot.target;
  const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE);
  const tile=coastalPropsForTile(coast,tx,tz,null,true,true,true);
  props.tiles.set(tx+','+tz,tile);
  const item=tile.items.find(it=>it.materialId===id&&it.x===x&&it.z===z);
  assert.ok(item);
  item.x+=.23;item.y+=.3;
  assert.ok(step());
  assert.ok(controls.target.distanceTo(item)<1e-7);
  tile.groups[item.anchor.id]={...item.anchor};
  assert.equal(step(),false);
 }
});
