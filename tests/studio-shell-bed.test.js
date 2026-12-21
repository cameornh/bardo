import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {axes,cutCell,facePlanes,rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {ledgeFringe,turf} from '../src/asset-studio/island-shore/shell-bed.js';

const land=new Wetland(2187,undefined,null,1,initialRunup);
const tileAt=(x,z)=>coastalPropsForTile(land,Math.floor(x/REED_TILE),Math.floor(z/REED_TILE),null,true,true);
const bank=tile=>tile.groups.find(g=>g.outcrop);

test('two kilometres of shoreline keep occasional bed exposures separated by sand',()=>{
 const seen=new Set();
 let outcrops=0,nearWater=0,wide=0,maxInterval=0,last=-1000;
 for(let a=-1000;a<1000;a+=8)for(const d of [-9,0,10]){
  const [x,z]=worldAtShore(land,d,a);
  const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
  if(seen.has(key))continue;
  seen.add(key);
  const tile=tileAt(x,z),g=bank(tile);
  if(!g)continue;
  outcrops++;
  maxInterval=Math.max(maxInterval,a-last);last=a;
  assert.ok(g.fixed&&g.mass>0&&g.formation);
  // Offshore cobbles use the same lithology. Only the apron blocks belong to this bed.
  const apron=tile.items.filter(s=>s.label==='Loose coquina block');
  assert.equal(apron.length,2);
  assert.ok(apron.every(s=>!s.anchor.fixed&&s.anchor.grain.stone==='coquina-rock'));
  if(Math.abs(g.baseH)<.3)nearWater++;
  for(const i of g.indices){
   const e=tile.ellipsoids[i],[a,b,c]=axes(e);
   assert.ok(e.planes&&e.bedding&&c.y>0);
   if(Math.max(a.length(),b.length())>2*c.length())wide++;
  }
 }
 assert.ok(outcrops>=10&&outcrops<40&&outcrops/seen.size<.17);
 assert.ok(maxInterval>100&&nearWater>4&&wide>outcrops*3);
});

test('broken beds leave exposed windows, water-facing relief and bare tops',()=>{
 const tile=tileAt(-584,186),g=bank(tile);
 const top=g.indices.map(i=>rockTop(tile.ellipsoids[i]));
 let hollow=0,ledge=0;
 for(let u=-10;u<=10;u++)for(let v=-10;v<=10;v++){
  const x=g.x+.04*u,z=g.z+.04*v;
  const levels=top.map(s=>s.height(x,z)).filter(Number.isFinite);
  if(!levels.length)hollow++;
  if(levels.length>1&&Math.max(...levels)-Math.min(...levels)>.08)ledge++;
 }
 assert.ok(hollow>0&&ledge>0);
 assert.equal(turf(g.x,1,g.z),0);
 assert.equal(turf(g.x,-1,g.z),0);
});

test('tile reload applies a saved spall to its original joint layout',()=>{
 const tx=Math.floor(-584/REED_TILE),tz=Math.floor(186/REED_TILE),key=tx+','+tz;
 const tile=tileAt(-584,186),g=bank(tile),index=g.indices[0];
 const source=tile.ellipsoids[index];
 // The original journal detached a complete lobe. Its neighbours should
 // retain their old coordinates even after rebuilding the live tile.
 const cut={rock:true,id:g.id,index,flake:{x:source.cx,z:source.cz,r:.1,
  baseH:source.cy,mass:1,grain:{stone:'coquina-rock',length:.1,thickness:.05}}};
 const load=journal=>CoastalPropsView.prototype._loadTile.call({
  view:{islandShore:{},spectralOptics:true},tiles:new Map(),settledEdits:new Map(),
  cuts:new Map([[key,structuredClone(journal)]]),_travelBed(){}
 },key,land);
 const legacy=load([cut]);
 const surviving=g.indices[1];
 assert.equal(bank(legacy).formation,undefined);
 assert.equal(legacy.ellipsoids[surviving].bedding,undefined);
 assert.ok(!bank(legacy).indices.includes(index));
 assert.equal(legacy.ellipsoids[index].anchor.grain.stone,'coquina-rock');
 const current=load([{...cut,formation:g.formation}]);
 assert.deepEqual(current.ellipsoids[surviving].planes,tile.ellipsoids[surviving].planes);
 assert.deepEqual(current.ellipsoids[surviving].bedding,tile.ellipsoids[surviving].bedding);
 assert.equal(bank(current).mass,g.mass-1);
});

test('fringe roots lie on surviving old faces and all segments follow the same holdfast',()=>{
 const tile=tileAt(-832,299),g=bank(tile);
 const candidates=g.indices.map(i=>tile.ellipsoids[i]);
 const e=candidates.sort((a,b)=>ledgeFringe(b,tile).length-ledgeFringe(a,tile).length)[0];
 function inspect(rows){
  const faces=facePlanes(e);
  assert.ok(rows.length%3===0);
  for(let i=0;i<rows.length;i+=3){
   const roots=rows.slice(i,i+3).map(r=>new Vector3(r.cx-e.cx,r.cy-e.cy,r.cz-e.cz)
    .sub(new Vector3(...r.benthic)));
   for(let j=0;j<3;j++){
    const r=rows[i+j];
    assert.ok(roots[0].distanceTo(roots[j])<1e-10);
    assert.equal(r.benthic[3],rows[i].benthic[3]);
    assert.equal(r.anchor.carrier,e);
    assert.ok(Number.isFinite(r.holdfastHeight));
   }
   const distances=faces.map(({n,d})=>n.dot(roots[0])-d);
   assert.ok(Math.abs(Math.max(...distances))<1e-8);
   assert.ok(distances.some((s,k)=>s> -1e-8&&!e.planes[k][4]));
  }
 }
 const previous=ledgeFringe(e,tile);
 assert.ok(previous.length>0);
 inspect(previous);
 const cut=cutCell(e,new Vector3(1,0,0));
 assert.ok(cut);
 e.planes=cut.a.planes;
 const remaining=ledgeFringe(e,tile);
 assert.notEqual(remaining,previous);
 assert.ok(remaining.length>0&&remaining.length<previous.length);
 inspect(remaining);
});
