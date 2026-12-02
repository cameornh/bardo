import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {coastalPropsForTile,CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {swashTravel,looseGrain} from '../src/asset-studio/shore-bedload.js';

test('rising and draining swash overcomes submerged weight and loses purchase in a thin film',()=>{
 const n={nx:-.08,ny:1,nz:0};
 const shell=looseGrain(.042,.008,1.5,n,false),cobble=looseGrain(.20,.07,2.35,n,false);
 const run=(grain,bed,water)=>swashTravel(grain,bed,water,0);
 assert.equal(run(shell,.25,.15),0);
 assert.equal(run(shell,.02,.024),0);
 assert.equal(run(cobble,-.16,0),0);
 assert.ok(run(shell,.02,.14)>.25);
 assert.equal(run(cobble,.02,.11),0);
 assert.ok(run(cobble,.02,.35)>0&&run(cobble,.02,.35)<run(shell,.02,.35));
 assert.ok(run(shell,-.10,-.19)<0);
 assert.equal(run(shell,-.10,-.19),run(shell,-.10,-.39));
 assert.ok(looseGrain(.04,.008,1.5,n,true).uz<0);
});

test('natural Shell Island swash rolls a complete shell, including its shadow geometry and pickup location',()=>{
 const land=new Wetland(2187),sea=new WindSea(8,65);
 sea.coastal={land};
 let g,tile;
 for(let z=-4;z<=4&&!g;z++)for(let x=-4;x<=4&&!g;x++){
  tile=coastalPropsForTile(land,x,z);
  g=tile.groups?.find(p=>p.grain&&p.indices.length===2&&p.itemIndices.length&&p.baseH>=0&&p.baseH<.18);
 }
 assert.ok(g,'A generated spiral shell sits in reach of the wash');
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{},sea},'');
 const camera=new T.PerspectiveCamera(65,1.5,.01,150);
 camera.position.set(g.x+1.5,g.baseH+1.9,g.z+1.5);camera.lookAt(g.x,g.baseH,g.z);
 const key=Math.floor(g.x/REED_TILE)+','+Math.floor(g.z/REED_TILE);
 // The shell could have been placed just across a tile boundary by its parent.
 const actualKey=(()=>{for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
  const [tx,tz]=key.split(',').map(Number),p=coastalPropsForTile(land,tx+dx,tz+dz);
  if(p.groups?.[g.id]?.x===g.x)return (tx+dx)+','+(tz+dz);
 }})();
 assert.ok(actualKey);
 props.tiles.set(actualKey,tile);props.lastSeed=land.seed;props.lastSea=0;
 let peak=0,peakTime,returned=false,changedAxes=false,prev;
 for(let i=0;i<=180;i++){
  sea.sampleTime(i/12);props.update(land,camera,0);
  const p=g.load.pose;
  if(prev&&p.travel<prev-.01&&peak>.15)returned=true;
  prev=p.travel;
  if(p.travel>peak){peak=p.travel;peakTime=sea.time;}
  const geom=props.mesh.geometry,first=geom.instanceCount-props.movingRows.length;
  const rows=g.load.parts.map(part=>first+props.movingRows.indexOf(part));
  if(!rows.every(i=>i>=first))continue;
  const xyz=idx=>new T.Vector3().fromBufferAttribute(geom.attributes.propCenter,idx);
  const a=xyz(rows[0]),b=xyz(rows[1]),[e,f]=g.indices.map(i=>tile.ellipsoids[i]);
  assert.ok(Math.abs(a.distanceTo(b)-Math.hypot(e.cx-f.cx,e.cy-f.cy,e.cz-f.cz))<.00003);
  if(Math.abs(p.angle)>.2&&Math.abs(geom.attributes.propAxisC.getY(rows[0])-e.ny)>.002)changedAxes=true;
 }
 assert.ok(peak>.2&&returned&&changedAxes);
 sea.sampleTime(peakTime);props.update(land,camera,0);
 const before={...g.load.pose},local=g.load.parts[0].source;
 const item=tile.items[g.itemIndices[0]];
 const above=new T.Vector3(item.x+before.dx,item.y+before.dy+.2,item.z+before.dz);
 const hit=props.pick(new T.Ray(above,new T.Vector3(0,-1,0)));
 assert.ok(hit&&hit.materialId==='shell-calc');
 // Leaving and revisiting the site at the same ocean time has no effect.
 camera.position.addScalar(600);camera.updateMatrixWorld();props.update(land,camera,0);
 camera.position.set(g.x+1.5,g.baseH+1.9,g.z+1.5);camera.lookAt(g.x,g.baseH,g.z);props.update(land,camera,0);
 const loaded=props.tiles.get(actualKey).groups[g.id];
 assert.ok(Math.abs(loaded.load.pose.travel-before.travel)<1e-8);
 const hand=new T.Vector3(g.x+before.dx,g.baseH+before.dy,g.z+before.dz);
 assert.ok(props.beginGrab(hand,.015)>0);
 assert.ok(props.hand.some(h=>h.st.g===loaded));
 props.moveGrab(hand.clone().add(new T.Vector3(0,1,0)));
 sea.sampleTime(peakTime+1);
 const sand={version:0,offset:()=>0};
 props.update(land,camera,0,sand);
 assert.equal(loaded.load.pose.travel,before.travel);
 assert.ok(loaded.load.parts[0].source.cy>local.cy+.9);
 props.endGrab();props.dispose();
});
