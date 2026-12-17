import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Quaternion,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {bindBedload,bedloadPose} from '../src/asset-studio/shore-bedload.js';
import {lunules} from '../src/asset-studio/sand-dollar.js';

const land=new Wetland(2187,undefined,null,1);
const ids=['live-sand-dollar','sand-dollar'];
const discs=new Map();
for(let i=0;i<20&&discs.size<2;i++)for(const d of [-12,8]){
 const [tx,tz]=worldAtShore(land,d,i*REED_TILE).map(v=>Math.floor(v/REED_TILE));
 const tile=coastalPropsForTile(land,tx,tz,null,true,true,true);
 for(const it of tile.items)if(ids.includes(it.materialId)&&!discs.has(it.materialId)){
  discs.set(it.materialId,{it,tile,tx,tz});
 }
}

test('shallow animals and stranded tests have one seated covariance each, with stable sample sites',()=>{
 assert.equal(discs.size,2);
 for(const [id,{it,tile,tx,tz}] of discs){
  const {anchor:g,r}=it;
  assert.equal(g.origin,id);
  assert.equal(g.indices.length,1);
  const e=tile.ellipsoids[g.indices[0]];
  assert.equal(e.dollar,id==='sand-dollar'?5:6);
  const a=new Vector3(e.ax,e.ay,e.az),b=new Vector3(e.bx,e.by,e.bz),n=new Vector3(e.nx,e.ny,e.nz);
  assert.ok(Math.abs(a.length()-r)<1e-9);
  assert.ok(b.length()/r>.86&&b.length()/r<.94);
  assert.ok(n.length()/r>.12&&n.length()/r<.15);
  assert.ok(a.cross(b).normalize().dot(n.clone().normalize())>.99999);
  assert.ok(Math.abs(e.cy-n.length()/1.65-g.baseH)<.001);
  const snapshot=coastalPropsForTile(land,tx,tz,null,true,false);
  const old=snapshot.items.find(p=>p.materialId===id&&p.x===it.x&&p.z===it.z);
  assert.ok(old);
  const original=snapshot.ellipsoids[old.anchor.indices[0]];
  assert.equal(original.dollar,undefined);
  const h=Math.hypot(original.nx,original.ny,original.nz);
  assert.ok(Math.abs(h-(id==='sand-dollar'?.005:.008))<1e-10);
  assert.equal(old.anchor.id,g.id);
 }
});

test('five separated openings leave a continuous rim around the disc',()=>{
 const holes=lunules.flatMap(s=>s.x?[s,{...s,x:-s.x,dx:-s.dx}]:[s]);
 assert.equal(holes.length,5);
 assert.equal(holes.filter(s=>!s.x&&s.y<0).length,1);
 for(const h of holes){
  for(const other of holes)if(h!==other)
   assert.ok(Math.hypot(h.x-other.x,h.y-other.y)>h.length+other.length);
  for(let i=0;i<128;i++){
   const a=2*Math.PI*i/128,l=h.length*Math.cos(a),w=h.width*Math.sin(a);
   const x=h.x+l*h.dx-w*h.dy,y=h.y+l*h.dy+w*h.dx;
   assert.ok(Math.hypot(x,y)<.94 && y>-.89);
   assert.equal(Math.abs(x)<.245,h.x===0);
   if(h.x)assert.equal(y<-.18,h.y<0);
  }
 }
});

test('the stranded disc slides flat with deposited sand and still rotates with an active body',()=>{
 const {it,tile}=discs.get('sand-dollar'),g=it.anchor;
 const load=bindBedload(tile,g),part=load.parts[0],e=part.source;
 const sea={height:()=>-1,seaLevel:0,shoreDeposits:{displacement:()=>.25}};
 let p=bedloadPose(load,sea,land);
 assert.ok(p.travel>.1);
 assert.equal(p.angle,0);
 assert.ok(Math.abs(part.rotated[10]-e.ny)<1e-9);
 const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI);
 sea.stones={body:()=>({rotation,travel:.2,dx:.2,dz:0,lift:.1})};
 p=bedloadPose(load,sea,land);
 assert.equal(p.rotation,rotation);
 assert.ok(Math.abs(part.rotated[10]+e.ny)<1e-9);
 assert.equal(p.lift,.1);
});

test('both close-up transects find natural specimens and honor depleted stocks',t=>{
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true},'');
 t.after(()=>props.dispose());
 const views=land.transectViewpoints();
 for(const id of ids){
  const beach=id==='sand-dollar',origin=views[beach?'beach':'nearshore'].target;
  const shot=props.habitatView(land,origin,id);
  assert.ok(shot?.sample);
  const [x,y,z]=shot.target;
  assert.ok(Math.abs(land.height(x,z)-y)<.01);
  assert.ok(beach?y>.1:y<-.35);
  assert.ok(shot.position[1]>y+.06);
  const [tx,tz]=[x,z].map(v=>Math.floor(v/REED_TILE));
  const tile=coastalPropsForTile(land,tx,tz,null,true,true,true);
  assert.ok(tile.items.some(i=>i.materialId===id&&i.x===x&&i.z===z));
  if(beach){
   const moved={px:x+.12,pz:z-.05,lift:.03};
   props.view.sea={stones:{body:()=>moved}};
   const follow=props.habitatView(land,origin,id);
   assert.equal(follow.target[0],moved.px);
   assert.equal(follow.target[2],moved.pz);
   assert.ok(follow.target[1]>land.height(moved.px,moved.pz)+.03);
  }
  props.ecology={origins:{cover:{[id]:0}}};
  assert.equal(props.habitatView(land,origin,id),undefined);
 }
});
