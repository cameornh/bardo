import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3,PerspectiveCamera,Ray} from 'three';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {initialRunup,barrierCell,inletOffset} from '../src/asset-studio/barrier-geology.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {meadow} from '../src/asset-studio/coastal-benthos.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {meadowSite} from '../src/asset-studio/submerged-cover.js';
import {drainageAxis,tidalPlatform,seepPotential} from '../src/asset-studio/tidal-landforms.js';

function survey(seed=2187){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 const origin=land.x*.906308-land.z*.422618;
 const station=(a,d)=>worldAtShore(land,d,a-origin);
 const pitch=land.coastProfile[3],{inlet}=barrierCell(origin,pitch);
 return {land,origin,station,pitch,inlet};
}

test('pond, dry divide, paired tributaries and widening cove share a continuous survey',()=>{
 const {land,station,origin,pitch}=survey();
 const v=land.regionalView('tidal-flats');
 const mid=origin+.906308*v.target[0]-.422618*v.target[2]-drainageAxis(231);
 const id=Math.floor(mid/(pitch/3.2));
 const axis=d=>mid+drainageAxis(d)+6.4*Math.sin(1.72*id+d*.081);
 const bed=(offset,d)=>land.height(...station(axis(d)+offset,d));
 assert.ok(bed(0,156)<-.5&&bed(0,183)>.7);
 assert.ok(bed(0,217)>.2&&bed(-9,217)<0&&bed(9,217)<0);
 assert.ok(bed(0,236)<-.4&&bed(0,275)<-1);
 assert.ok(bed(12,275)<bed(12,236)-.3);
 const branch=station(axis(236),236);
 const flow=(rate)=>{const u={x:0,z:0};land.addTidalCurrent(u,...branch,rate);return u;};
 const flood=flow(.1),ebb=flow(-.1);
 assert.ok(flood.x*.422618+flood.z*.906308<-.12);
 assert.equal(flood.x,-ebb.x);assert.equal(flood.z,-ebb.z);
 assert.deepEqual(flow(0),{x:0,z:0});
 for(const d of [116,151,185,211,236,296,319]){
  const a=id*pitch/3.2+drainageAxis(d);
  assert.ok(Math.abs(tidalPlatform(2,a-.001,d,pitch)-tidalPlatform(2,a+.001,d,pitch))<.001);
 }
 assert.equal(new Wetland(2187).regionalView('tidal-flats'),null);
});

test('delta deposits flank an open jet and only some beds allow strong upward seepage',()=>{
 for(const seed of [2187,8143]){
  const {land,inlet,station}=survey(seed);
  for(const d of [-35,260]){
   const axis=inlet+inletOffset(d);
   assert.ok(land.height(...station(axis,d))<-1.3);
   for(const side of [-1,1]){
    const p=station(axis+side*31,d);
    assert.equal(land.coreAt(...p)[0].name,'Tidal delta sand');
    assert.ok(land.height(...p)>land.height(...station(axis,d)));
   }
  }
  let candidate=0;
  for(let d=225;d<304;d+=3)for(let da=-62;da<62;da+=3){
   const p=station(inlet+da,d);
   if(land.seepSite(...p,-.18)>.25){
    candidate++;assert.equal(land.seepSite(...p,.6),0);
   }
  }
  assert.ok(candidate>8&&candidate<500);
 }
 const s={waterTable:.35,elevation:.03,slope:.05};
 const sand={sheet:.23,shoal:0,cut:0};
 assert.ok(seepPotential(s,sand,.02)>.8);
 assert.equal(seepPotential({...s,waterTable:0},sand,.02),0);
 assert.equal(seepPotential(s,{...sand,sheet:0},.02),0);
 assert.equal(seepPotential(s,{...sand,cut:.8},.02),0);
});

test('ramets fill swales and low marsh, with a salinity transition and open, flooded flats',()=>{
 const {land}=survey();
 const counts=new Map(),keys=new Set();
 for(let a=-80;a<=80;a+=17)for(let d=35;d<=301;d+=16){
  const tile=worldAtShore(land,d,a).map(t=>Math.floor(t/REED_TILE));
  const key=tile.join(',');
  if(keys.has(key))continue;
  keys.add(key);
  for(const p of land.crowns(...tile)){
   if(!p.id.includes('/rhizome-'))continue;
   const n=counts.get(p.speciesId)??{total:0,salt:0};
   counts.set(p.speciesId,n);
   n.total++;n.salt+=land.environment(p.x,p.z).salinity;
   assert.ok(p.y>-.61);
  }
 }
 const reeds=counts.get('coastal-reed'),cord=counts.get('smooth-cordgrass');
 assert.ok(reeds.total>700&&cord.total>800);
 assert.ok(reeds.salt/reeds.total+.23<cord.salt/cord.total);
 assert.ok(counts.get('saw-palmetto').total>60);
 assert.ok(counts.get('sea-oats').total>250);
 assert.ok(counts.get('bitter-panic').total>120);
 assert.deepEqual(land.crowns(0,0),survey().land.crowns(0,0));
 assert.ok(!new Wetland(2187,undefined,null,1).crowns(0,0).some(p=>p.id.includes('/rhizome-')));
});

test('short internodes carry more blades for the same length of buried runner',()=>{
 const count=(grass,runnerLength)=>{
  const roots=new Set();
  const habitat={shoal:0,turtle:0,manatee:0,[grass]:1,cover:1,runnerLength};
  meadow({height:()=>-1},0,0,0,habitat,randomSequence(18),(...row)=>roots.add(row[7]),true);
  return roots.size;
 };
 assert.equal(count('turtle',.51),5);
 assert.equal(count('manatee',.51),5);
 assert.equal(count('shoal',.51),9);
 assert.equal(count('shoal',.27),5);
});

test('contiguous mixed grass meadows on both shores leave gaps and exclude dark, steep and fresh bottoms',()=>{
 const {land}=survey();
 for(const d of [-37,325]){
  let longest=0,run=0,open=0;
  for(let a=-189;a<189;a+=.5){
   const [x,z]=worldAtShore(land,d,a);
   const {cover}=meadowSite(land,x,z);
   if(cover<.12)open++;
   run=cover>.48?run+.5:0;
   longest=Math.max(longest,run);
  }
  assert.ok(longest>9&&open>20);
 }
 const [x,z]=worldAtShore(land,-37,-24);
 assert.ok(meadowSite(land,x,z).cover>.85);
 assert.equal(meadowSite(land,x,z,-4,0).cover,0);
 assert.equal(meadowSite(land,x,z,-1,.49).cover,0);
 assert.equal(meadowSite(land,...worldAtShore(land,152,-30),-.7,0).cover,0);
});

test('the same shoot can be picked, lifted once, carried and restored after streaming',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sea={time:0,height:()=>0,flow:()=>new Vector3()};
 const camera=new PerspectiveCamera(55,1.42,.01,120);
 const view={scene:new Scene(),camera,sea,uniforms:{},spectralOptics:true,islandShore:{}};
 const props=new CoastalPropsView(view,'');
 const [x,z]=worldAtShore(land,-37,-24);
 const y=land.height(x,z);
 const draw=()=>{
  camera.updateMatrixWorld(true);
  props.update(land,camera,0,{version:0,offset:()=>0,height:(x,z)=>land.height(x,z)});
 };
 camera.position.set(x,y+.42,z+.5);camera.lookAt(x,y+.1,z);
 draw();
 const entry=[...props.tiles].sort((a,b)=>(b[1].canopy?.size??0)-(a[1].canopy?.size??0))[0];
 const [key,tile]=entry;
 const g=[...tile.canopy].sort((a,b)=>camera.position.distanceToSquared(a.item)-camera.position.distanceToSquared(b.item))[0];
 const tip=g.rows[2],point=new Vector3(tip.cx,tip.cy,tip.cz);

 t.after(()=>props.dispose());
 const ray=new Ray(point.clone().add(new Vector3(0,.002,0)),new Vector3(0,-1,0));
 const hit=props.pick(ray,null,true);
 assert.equal(hit?.propGroup===g,true);
 const {cell}=g.site;
 const original=g.rows.length;
 assert.ok(props.beginGrab(point,.01,g));
 const destination=point.clone().add(new Vector3(.45,.7,0));
 props.moveGrab(destination);props.endGrab();
 assert.ok(Math.abs(tip.cy-destination.y)<.001);
 assert.ok(tile.liftedRoots.has(cell));
 assert.equal(tile.canopy.has(g),false);
 const count=tile.groups.length;
 const records=JSON.parse(JSON.stringify([...props.cuts]));
 props.cuts=new Map(records);
 props.tiles.clear();props.dynamicGroups.clear();
 const restored=props._loadTile(key,land);
 const copy=restored.groups[g.id];
 assert.equal(restored.groups.length,count);
 assert.equal(copy.indices.length,original);
 assert.ok(restored.liftedRoots.has(cell));
 assert.ok(Math.abs(restored.ellipsoids[copy.indices[2]].cy-destination.y)<.001);
 props.signature=undefined;draw();
 assert.equal([...restored.canopy].some(s=>s.site.cell===cell),false);
});
