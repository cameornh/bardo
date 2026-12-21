import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3,PerspectiveCamera,Ray} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {ledgeFringe} from '../src/asset-studio/island-shore/shell-bed.js';
import {poseFrond} from '../src/asset-studio/island-shore/fronds.js';

function fixture(t){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sea={time:0,height:()=>2,flow:()=>new Vector3()};
 const sim={shore:{},world:{gravity:new Vector3(0,-9.81,0)},matter:{groundHeight:()=>-.3},pondSea:sea};
 const view={scene:new Scene(),camera:new PerspectiveCamera(),sea,uniforms:{},spectralOptics:true,islandShore:{},activePhysics:sim};
 const props=new CoastalPropsView(view,'');
 t.after(()=>props.dispose());
 props.land=land;
 const key='-47,16',tile=props._loadTile(key,land);
 const rows=tile=>tile.ellipsoids.filter(e=>e.bedding).flatMap(e=>ledgeFringe(e,tile));
 const all=rows(tile);
 const g=all.map(e=>e.anchor).sort((a,b)=>b.r-a.r)[0];
 assert.ok(all.some(e=>e.anchor.pigment>.7)&&all.some(e=>e.anchor.pigment<.25));
 const tip=g.rows.reduce((a,e)=>e.cy<a.cy?e:a);
 const point=new Vector3(tip.cx,tip.cy,tip.cz);
 const grip=sim.sphereGrip={bounded:true,forceLimit:825,target:point.clone(),carrier:{position:point.clone(),velocity:new Vector3()},mass:.1};
 function grab(){
  const ray=new Ray(point.clone().add(new Vector3(0,-.012,0)),new Vector3(0,1,0));
  const hit=props.pick(ray,null,true);
  assert.equal(hit?.materialId,'algal-crust');
  assert.ok(props.beginGrab(point,.012,g)>0);
  const item=props.hand.find(h=>h.st.g===g);
  assert.ok(item?.st.holdfast.pins.length);
  return item.st;
 }
 function pull(offset){
  const p=grip.carrier.position.copy(point).add(offset);
  grip.strandForce(new Vector3(),grip.carrier,1/90);
  props.moveGrab(p);
 }
 return {props,land,key,sea,g,tip,grab,pull,rows};
}
test('surge deflects the picked material about its own root and withdrawal leaves it attached',t=>{
 const {sea,g,tip,grab,pull,props}=fixture(t);
 const before=new Vector3(tip.cx,tip.cy,tip.cz);
 const axis=new Vector3(g.x-g.carrier.cx,0,g.z-g.carrier.cz).normalize();
 sea.flow=()=>axis;sea.time++;
 poseFrond(g,sea);
 assert.ok(before.distanceTo(new Vector3(tip.cx,tip.cy,tip.cz))>.02);
 const head=g.rows[0];
 assert.ok(Math.abs(Math.hypot(head.cx-g.x,head.cy-g.baseH,head.cz-g.z)-Math.hypot(...head.benthic.slice(0,3)))<1e-9);
 sea.height=()=>-1;sea.time++;
 poseFrond(g,sea);
 assert.ok(before.distanceTo(new Vector3(tip.cx,tip.cy,tip.cz))<1e-9);
 const st=grab();
 for(let i=0;i<10;i++)pull(new Vector3());
 assert.ok(!st.torn);
 props.endGrab();
 assert.equal(props.cuts.size,0);
});
test('root failure transfers the same mass and strokes to free wrack, once across streaming',t=>{
 const {props,land,key,g,grab,pull,rows}=fixture(t);
 const st=grab();
 for(let i=0;i<65;i++)pull(new Vector3(i*.011,i*.004,0));
 assert.ok(st.torn);
 props.endGrab();
 const loose=tile=>tile.groups.filter(h=>h.detachedAlgae);
 const count=loose(st.owner).length;
 assert.ok(count>0);
 const body=loose(st.owner).find(h=>h.mass===g.mass);
 assert.equal(body.load.parts.length,g.rows.length);
 props.view.sea.height=()=>-1;
 const peak=()=>Math.max(...body.load.parts.map(p=>p.source.cy));
 const lifted=peak();
 assert.ok(body.manual.falling);
 for(let i=0;i<68;i++)props.stepDynamic(1/24,land);
 assert.ok(peak()<lifted-.12);
 assert.ok(peak()<-.15);
 assert.ok(!body.manual.falling);
 assert.ok(!rows(st.owner).some(e=>e.anchor.frond===g.frond));
 props.tiles.clear();props.dynamicGroups.clear();
 props.cuts=new Map(JSON.parse(JSON.stringify([...props.cuts])));
 const back=props._loadTile(key,land);
 assert.equal(loose(back).length,count);
 assert.ok(!rows(back).some(e=>e.anchor.frond===g.frond));
});
