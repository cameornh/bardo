import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {coastalPropsForTile,CoastalPropsView,wrackSize} from '../src/asset-studio/coastal-props.js';

const key='gulf:0';
const drain=eco=>eco.transfer('wrack','beachHoppers',1,.28,undefined,key);
const groups=land=>coastalPropsForTile(land,-1,-3).groups.filter(g=>g.wrackSector===key);

test('wrack recovers offscreen in the same places, with separate Gulf and bay supplies',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim(),local=groups(land);
 const size=(sim,sites)=>sites.map(g=>wrackSize(g,sim));
 assert.ok(local.length>5);
 const before=eco.snapshot();
 assert.ok(size(eco,local).every(s=>s===1));
 assert.deepEqual(eco.snapshot(),before);
 drain(eco);
 assert.ok(size(eco,local).every(s=>s===0));
 for(const wrackSector of ['bay:0','gulf:-1','gulf:1']){
  assert.ok(size(eco,local.map(g=>({...g,wrackSector}))).every(s=>Math.abs(s-1)<1e-10));
 }
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 for(let i=0;i<4;i++){
  eco.step(.25);copy.step(.25);
  assert.deepEqual(size(eco,local),size(copy,groups(land)));
 }
 const recovering=size(copy,local);
 assert.ok(recovering.some(s=>s>0)&&recovering.some(s=>s===0));
 copy.depositFood('wrack',key,.015);
 assert.ok(size(copy,local).every(s=>s>1));
});

test('stationary camera sees depletion and fresh landings on the same mesh, including fronds and picking',()=>{
 const land=new Wetland(2187),sea=new WindSea(8,65),eco=new CoastalEcologySim();
 sea.coastal={land};
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{},sea},'');
 props.ecology=eco;
 const camera=new T.PerspectiveCamera(65,1.5,.01,150);
 const g=groups(land).find(g=>g.wrackBank);
 camera.position.set(g.x+1,g.baseH+1,g.z+1);camera.lookAt(g.x,g.baseH,g.z);
 const draw=()=>props.update(land,camera,0);
 draw();
 const geo=props.mesh.geometry,rows=props.movingRows,start=geo.instanceCount-rows.length;
 const indices=rows.flatMap((p,i)=>p.load.group.wrackSector===key?[i]:[]);
 assert.ok(indices.some(i=>rows[i].frond));
 const visible=()=>indices.filter(i=>geo.attributes.propCenter.getW(start+i)!==0).length;
 assert.equal(visible(),indices.length);
 const it=props.visibleItems.find(it=>it.anchor?.wrackBank&&it.anchor.wrackSector===key);
 const {dx,dy,dz}=it.load.pose;
 const ray=new T.Ray(new T.Vector3(it.x+dx,it.y+dy+1,it.z+dz),new T.Vector3(0,-1,0));
 const pick=()=>{
  const all=props.visibleItems;props.visibleItems=[it];
  const hit=props.pick(ray,null);props.visibleItems=all;return hit;
 };
 assert.ok(pick());
 drain(eco);draw();
 assert.equal(visible(),0);
 assert.equal(pick(),null);
 assert.equal(props.beginGrab(new T.Vector3(g.x,g.baseH,g.z),.001),0);
 eco.depositFood('wrack',key,.015);draw();
 assert.equal(props.movingRows,rows);
 assert.equal(visible(),indices.length);
 assert.ok(pick());
 for(const i of indices){
  const part=rows[i],s=wrackSize(part.load.group,eco);
  assert.ok(Math.abs(geo.attributes.propAxisA.getX(start+i)-part.source.ax*s)<1e-6);
 }
 props.dispose();
});
