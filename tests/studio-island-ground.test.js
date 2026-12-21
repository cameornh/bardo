import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {createHabitat,habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {AeolianBed,rippleBed,STEP,prepareAeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {PITCH,RADIUS,islandGrid,gridPoint,gridVertex,gridHeight} from '../src/asset-studio/island-shore/terrain-grid.js';
import {advanceFilm} from '../src/asset-studio/island-shore/swash.js';
import {DataUtils} from 'three';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {AeolianView} from '../src/asset-studio/island-shore/aeolian-view.js';
import {bindWetlandSurfaceUniforms} from '../src/asset-studio/wetland-surface.js';
import {side} from '../src/asset-studio/island-shore/terrain-survey.js';
import {PoolView} from '../src/asset-studio/island-shore/pool-view.js';
import {Pools,AREA} from '../src/asset-studio/island-shore/pools.js';
import {thermalContrast} from '../src/asset-studio/coastal-heat.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {surfaceWater,retainedWater,react} from '../src/asset-studio/material-reactions.js';
import {seedLibrary} from '../src/asset-studio/model.js';

const sum=a=>a.reduce((m,v)=>m+v,0);
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
const dry=(heading=0,speed=9,h=2)=>new AeolianBed({
 seed:17,hydrology:{lensHeight:0,capillaryFringe:.4},shoreDistance:()=>30,
 setClimate(){},height:()=>h
},{prevailingWindHeading:heading,prevailingWindSpeed:speed,seaLevelOffset:0},4,
 (i,j)=>i||j?[]:[{x:0,z:0,speciesId:'sea-oats',size:1.6}]);

test('impact ripples grow from small bed roughness without supplying new grains',()=>{
 const h=rippleBed(17),initial=rippleBed(17,0);
 close(sum(h),sum(initial));
 const range=Math.max(...h)-Math.min(...h);
 assert.ok(range>.01&&range<.055);
 let cross=0,along=0;
 for(let i=0;i<h.length-256;i++){
  along+=Math.abs(h[i+1]-h[i]);cross+=Math.abs(h[i+256]-h[i]);
 }
 assert.ok(along>cross*2);
});

test('a root on four page boundaries intercepts transport, reverses with wind and conserves sand',()=>{
 for(const angle of [0,180,51]){
  const bed=dry(angle);
  let balance=0,moved=0;
  for(const j of [-1,0])for(const i of [-1,0]){
   const p=bed.page(i,j);
   balance+=sum(p.relief);moved+=sum(p.relief.map(Math.abs));
  }
  assert.ok(moved>.08);close(balance*STEP**2,0,1e-8);
  const read=d=>bed.sample(d*bed.wx,d*bed.wz,1,0);
  const lee=Array.from({length:12},(_,i)=>read((1+i)*STEP));
  assert.ok(read(-STEP)>.002&&Math.min(...lee)<-.004);
  assert.equal(read(5),0);
  close(read(-1e-7),read(1e-7),1e-6);
  const a=bed.sample(-.071,.082);
  bed.pages.clear();bed.sources.clear();
  assert.equal(bed.sample(-.071,.082),a);
 }
 for(const bed of [dry(0,1),dry(0,9,0)]){
  assert.equal(bed.sample(-STEP,0),0);
  assert.equal(sum(bed.page(0,0).mobile),0);
 }
});

const surface=(x,z)=>Math.sin(x*4-.31)*Math.cos(z*7)+x*.02;
const probe=(x,z,ex,ez)=>gridHeight(x,z,ex,ez,(i,j,s)=>gridVertex(i*s,j*s,s,ex,ez,surface));
test('nested terrain covers every ring once and matches contact heights across the stitched triangles',()=>{
 const mesh=islandGrid(),pos=mesh.attributes.position,steps=mesh.attributes.gridStep,ix=mesh.index.array;
 for(const [ex,ez] of [[-.002,.063],[.017,-.013],[-.009,-.019],[.017,.019]]){
  const nodes=[];
  for(let i=0;i<pos.count;i++){
   const s=steps.getX(i);
   const [x,z]=gridPoint(pos.getX(i)/s,pos.getZ(i)/s,s,ex,ez);
   nodes.push([x,z,gridVertex(x,z,s,ex,ez,surface)]);
  }
  let area=0,tri=0;
  for(const [l,ring] of mesh.userData.rings.entries()){
   for(;tri<ring.count;tri+=3){
    const [x,z,h]=nodes[ix[tri]],[u,v,a]=nodes[ix[tri+1]],[r,w,b]=nodes[ix[tri+2]];
    const twiceArea=(r-x)*(v-z)-(u-x)*(w-z);
    if(!twiceArea)continue;
    assert.ok(twiceArea>0);
    area+=twiceArea/2;
    close(probe((x+u+r)/3,(z+v+w)/3,ex,ez),(h+a+b)/3,1e-8);
   }
   assert.equal(area,(2*RADIUS*PITCH*2**l)**2);
  }
 }
 mesh.dispose();
});

test('stepping over snap boundaries cannot move the bed at a fixed world point',()=>{
 for(let i=-100;i<=100;i++)for(const sign of [-1,1]){
  const x=i*.038,z=sign*i*.014;
  close(probe(x,z,-1e-8,0),probe(x,z,1e-8,0),1e-6);
  close(probe(x,z,.31,-1e-8),probe(x,z,.31,1e-8),1e-6);
 }
 assert.equal(thermalContrast(0,0,0),0);
 assert.ok(thermalContrast(0,10,9)<thermalContrast(0,10,0));
});

test('a dry activation leaves the film alone and overlapping surveys keep the same world history',()=>{
 const pools=new Pools({openHeight:x=>x},()=>0);
 pools.activate(4,0,.21);pools.activate(-4,0,.21);
 assert.equal(pools.focus.x,-4);assert.equal(pools.wetFocus.x,4);
 const n=16,m=5,forcing=new Float32Array(m*m*4),state=new Float32Array(n*n*4);
 for(let k=0;k<forcing.length;k+=4)forcing[k]=1;
 state[4*(6+n*7)+1]=.7;
 state[4*(6+n*7)+2]=.5;
 state[4*(6+n*7)+3]=.002;
 for(const [dx,dz] of [[-4,3],[3,-2],[0,0],[17,0],[0,-20]]){
  const next=new Float32Array(state.length);
  advanceFilm(state,next,forcing,n,m,dx,dz);
  const inside=Math.abs(dx)<n&&Math.abs(dz)<n;
  for(let i=1;i<next.length;i+=4)if(next[i]){
   assert.ok(inside);
   const k=(i-1)/4;
   assert.ok(Math.abs(k%n+dx-6)+Math.abs(Math.floor(k/n)+dz-7)<=1);
  }
  if(inside)assert.ok(next[4*(6-dx+n*(7-dz))+1]>.69);
 }
});

test('moisture held in dry pores does not paint a reflective rectangle when a ground site wakes',()=>{
 const sand=seedLibrary().materials.find(m=>m.id==='sand');
 const world=new MaterialWorld([sand]),sim={shore:{},groundMaterial:sand,matter:{beds:new Map(),groundHeight:()=>2}};
 const t=world.ground(sim,0,0),air=world.air,cell=air.at(t.position);
 t.water=retainedWater(t)*.85;
 assert.ok(t.water>t.mass*sand.moisture);
 react(t,air,cell,.01,1);
 assert.equal(surfaceWater(t),0);assert.equal(t.finish,0);
 t.water=retainedWater(t)+.06*t.area;
 react(t,air,cell,.01,1);
 assert.ok(surfaceWater(t)>0&&t.finish>.05);
});

test('only infiltrated water leaves a damp trace after a free column retires',()=>{
 const sand=seedLibrary().materials.find(m=>m.id==='sand');
 const pools=new Pools({openHeight:()=>0,ripple(){}},(x,z)=>1+Math.hypot(x,z),sand);
 const view=new PoolView({}),here={x:0,z:0};
 pools.activate(0,0,.1);
 view.update(pools,here);
 assert.equal(view.active.value,false);
 const c=pools.get(0,0);
 c.d=c.carried=.0008;
 pools.initial+=c.d*AREA;
 for(let i=0;i<150;i++)pools.advance(1/24);
 assert.equal(pools.cells.size,0);
 close(pools.infiltration,pools.initial+pools.exchange,1e-10);
 const wet=pools.saturation(0,0);
 assert.ok(wet>.2&&wet<1);
 view.update(pools,{x:123,z:0});
 assert.equal(view.active.value,false);
 view.update(pools,here);
 assert.equal(view.active.value,true);
 const data=view.tex.image.data;
 close(data[4*(1+view.tex.image.width)+1],wet,1e-6);
 assert.equal(pools.surface(0,0,0),0);
 pools.advance(300);
 view.update(pools,here);
 assert.equal(view.active.value,false);
 assert.equal(pools.pores.size,0);
 view.tex.dispose();
});

test('ground and contact shaders share the signed cell even between survey refreshes',()=>{
 const u={},contact={},view=new AeolianView(u),land={height:surface};
 bindWetlandSurfaceUniforms(contact,u);
 const sample=(x,z)=>{
  view.update(null,{x,z},land);
  assert.deepEqual([...contact.landCell.value],[Math.floor(x/PITCH),Math.floor(z/PITCH)]);
  return u.sandBed.value.version;
 };
 // These positions round to the same GPU coordinates, on opposite sides
 // of both a mesh edge and a transport page boundary.
 const e=1e-7;
 assert.equal(Math.fround(18-e),Math.fround(18+e));
 const a=sample(18-e,-18-e);
 const b=sample(18+e,-18+e);
 assert.ok(b>a);
 assert.equal(sample(18+PITCH,-18+PITCH),b);
 assert.ok(sample(18+2*PITCH,-18+2*PITCH)>b);
 view.dispose();
});

test('CPU fallback packs transport and world heights together and invalidates on land edits',()=>{
 const u={},view=new AeolianView(u),wind=new WindSand(),land={height:surface,barrierRevision:0};
 wind.aeolian=dry();
 const tex=u.sandBed.value,read=DataUtils.fromHalfFloat;
 const data=tex.image.data,r=RADIUS+3,k=4*((side+r)*side+r);
 for(const x of [-.031,0,.18,18.5]){
  const eye={x,z:-.015};
  view.update(wind,eye,land);
  const s=2*PITCH,h=surface(s*Math.floor(x/s),-s);
  close(read(data[k])+read(data[k+1]),h,.0001);
  close(read(data[2]),wind.aeolian.ripples[0],.00005);
  const v=tex.version;
  view.update(wind,eye,land);
  assert.equal(tex.version,v);
 }
 land.barrierRevision++;
 land.height=()=>-.001;
 view.update(wind,{x:18.5,z:-.015},land);
 close(read(data[k])+read(data[k+1]),-.001,.0001);
 view.dispose();
});

test('original wind deposits survive a moved plant, storm and cache eviction in both worlds',()=>{
 const mat=seedLibrary().materials.find(m=>m.id==='sand');
 const land=new Wetland(2187,undefined,mat,1,.6),wind=new WindSand(land);
 const assets=[{speciesId:'sea-oats'}],placed=[{x:-8,z:-15,variant:0,size:1.5}];
 prepareAeolianBed(wind,land,{assets,placed});
 const bed=wind.aeolian;
 const before=bed.page(-1,-1);
 assert.ok(before.relief.some(x=>Math.abs(x)>.001));
 placed[0].x+=20;
 land.setBarrierRunup(1.2);
 bed.pages.clear();bed.sources.clear();
 assert.deepEqual(bed.page(-1,-1),before);
 const planting=structuredClone(habitatPlanting({land,view:{sand:wind},fauna:{sim:{marshAssets:assets}},props:{},reeds:{placed}}));
 const worker=createHabitat(2187,land.climate,mat,planting,1,1.2);
 worker.apply({climate:land.climate,barrierRunup:1.2,sand:{bed:wind.bed},perches:[],broken:[],edits:[],bodies:[]},{agents:[]},{});
 assert.deepEqual(worker.sand.base.aeolian.page(-1,-1),before);
 assert.equal(worker.sand.base.height(-8.051,-15.061),wind.height(-8.051,-15.061));
});
