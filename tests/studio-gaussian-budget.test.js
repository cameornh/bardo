import test from 'node:test';
import assert from 'node:assert/strict';
import {gaussianBudget,pixelScale,reduceActors,reduceGaussians,reduceProps} from '../src/asset-studio/gaussian-budget.js';
import {crownSource,crownCut} from '../src/asset-studio/crown-budget.js';
import {fitStands} from '../src/asset-studio/stand-lod.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {eigenSymmetric3} from '../src/asset-studio/coastal-lod.js';

test('diagonal covariance keeps stable ties and right-handed axes in every size order',()=>{
 for(const x of [0,1,2])for(const y of [0,1,2])for(const z of [0,1,2]){
  const sizes=[x,y,z].map(x=>Math.max(1e-6,x));
  const order=[0,1,2].sort((a,b)=>sizes[b]-sizes[a]);
  const {values,vectors:[u,v,w]}=eigenSymmetric3(x,0,0,y,0,z);
  assert.deepEqual(values,order.map(i=>sizes[i]));
  assert.equal(u[order[0]],1);
  assert.equal(v[order[1]],1);
  const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  assert.ok(w.every((x,i)=>x===cross[i]));
 }
});

const anchor={};
const row=i=>({cx:i*.02,cy:0,cz:0,ax:.01,ay:0,az:0,bx:0,by:.01,bz:0,nx:0,ny:0,nz:.01,
 r:i/20,g:.2,b:.2,rough:.4,anchor});
test('fractional splits preserve a centred covariance and reach every sample count',()=>{
 const rows=Array.from({length:17},(_,i)=>row(i));
 const one=[];
 reduceGaussians(rows,1,one);
 assert.ok(Math.abs(one[0].cx-.16)<1e-9);
 assert.ok(Math.abs(one[0].ax**2-(.0001+24*.02**2))<1e-9);
 for(let b=1;b<=17;b+=.125){
  const out=[];
  reduceGaussians(rows,b,out);
  assert.equal(out.length,Math.ceil(b));
  for(const e of out)assert.ok(Number.isFinite(e.cx+e.r+e.ax+e.by+e.nz));
 }
 assert.equal(gaussianBudget(17,.99),1);
 assert.equal(gaussianBudget(17,400),17);
 assert.equal(pixelScale({beachDetail:{distance:40},uniforms:{viewport:{value:{y:800}}}},{projectionMatrix:{elements:{5:2}}}),800);
});

test('fauna owners, swash loads and static source strokes survive reduction',()=>{
 const rows=Array.from({length:20},(_,i)=>row(i));
 const owners=rows.map((_,i)=>i<10?anchor:rows);
 const actors=rows.map(e=>({...e,sx:0,sy:.01,sz:0,soft:.1,density:.8}));
 const near={x:0,y:0,z:.5},far={x:0,y:0,z:500};
 const original=structuredClone(actors);
 assert.equal(reduceActors(actors,owners,near,700,[]).length,20);
 assert.equal(reduceActors(actors,owners,far,700,[]).length,2);
 assert.deepEqual(actors,original);
 assert.equal(reduceProps(rows,far,700).length,1);
 const moving=rows.map(source=>({source,load:anchor}));
 const result=reduceProps(moving,far,700,true);
 assert.equal(result.length,1);
 assert.equal(result[0].load,anchor);
 assert.ok(result[0].proxy);
 assert.equal(moving[0].source.cx,0);
});

test('all beach plant templates converge to one Gaussian and nearby variants share a stand',()=>{
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 for(const asset of reedFamily(lib)){
  const geo=crownGeometry(asset,lib.materials,0,null,true);
  const source=crownSource(geo);
  assert.ok(source.length,asset.id);
  let last=Infinity;
  for(const px of [1000,80,40,25,16,8,4,1,0]){
   const cut=crownCut(source,px,.2);
   assert.ok(cut.length<=last);
   for(const e of cut)assert.ok(Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.by+e.nz+e.density+e.rough),asset.id);
   last=cut.length;
  }
  assert.equal(last,1);
  geo.dispose();
 }
 const meta=[[0,0,1],[1,0,0]].map(rgb=>({specMax:60,footprint:{hh:.1,rr:.1,area:1,y:.4,rgb,ao:.6}}));
 const stands=fitStands([0,1].map(variant=>({x:variant,y:0,z:0,size:1,variant})),meta);
 assert.equal(stands.length,1);
 assert.deepEqual(stands[0].rgb,[.5,0,.5]);
});

import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three';
import {PlacedBudget} from '../src/asset-studio/placed-budget.js';
import {studioGeometry} from '../src/asset-studio/surface-attributes.js';

test('two placements sharing a sculpt use independent cuts, then restore the source for picking',()=>{
 const surface={positions:[],normals:[],materials:[],spacing:.02};
 for(let i=0;i<64;i++){
  surface.positions.push((i%8)*.02,Math.floor(i/8)*.02,0);
  surface.normals.push(0,0,1);
  surface.materials.push('stone');
 }
 const g=studioGeometry(surface,[{id:'stone',color:'#aaaaaa',phase:'solid',opacity:1,roughness:.4,metallic:0,emission:0}]);
 const material=new MeshBasicMaterial(),near=new Mesh(g,material),far=new Mesh(g,material);
 near.position.z=-.4;far.position.z=-1000;
 const root=new Group();root.add(near,far);
 const camera=new PerspectiveCamera(45,1,.01,5000);
 const paintView={scene:new Scene(),batches:[],tufts:[],budgetMaterial:()=>new MeshBasicMaterial()};
 const budget=new PlacedBudget(paintView);
 try{
  budget.begin({material,root,camera,paintView,beachDetail:{distance:40}});
  assert.equal(near.visible,true);
  assert.equal(far.visible,false);
  assert.equal(budget.entries.get(far).proxy.geometry.instanceCount,1);
  budget.end();
  assert.ok(far.visible&&near.visible);
  assert.equal(far.geometry,g);
  assert.equal(g.instanceCount,64);
 }finally{budget.dispose();g.dispose();material.dispose();}
});
