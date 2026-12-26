import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {clearance} from '../src/asset-studio/chamber-clearance.js';
import {possibleChamber} from '../src/asset-studio/vessel-geometry.js';
import {strength,supportLoads} from '../src/asset-studio/island-shore/grain-bridges.js';
import {Pools,CELL,key} from '../src/asset-studio/island-shore/pools.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {FishNeighborhood} from '../src/asset-studio/fish-swimming.js';
import {applySimulationOptions,collapseControls} from '../src/asset-studio/performance-controls.js';

// Exhaust every box independently of the span and bit-mask implementation.
// Widths are physical distances. Empty boxes ending on a thin cell count.
function reference({n:[nx,ny,nz],cuts:[x,y,z],solid}){
 const rank=new Int16Array(solid.length).fill(-1);
 for(let u=0;u<nx;u++)for(let a=u+1;a<=nx;a++)
 for(let v=0;v<ny;v++)for(let b=v+1;b<=ny;b++)
 outer:for(let w=0;w<nz;w++)for(let c=w+1;c<=nz;c++){
  const width=Math.min(x[a]-x[u],y[b]-y[v],z[c]-z[w]);
  let r=0;
  while(r<=40&&width<2**(1-r/2))r++;
  if(r>40)continue;
  for(let k=w;k<c;k++)for(let j=v;j<b;j++)for(let i=u;i<a;i++)
   if(solid[i+nx*(j+k*ny)])continue outer;
  for(let k=w;k<c;k++)for(let j=v;j<b;j++)for(let i=u;i<a;i++){
   const idx=i+nx*(j+k*ny);
   if(rank[idx]<0||rank[idx]>r)rank[idx]=r;
  }
 }
 return rank;
}
test('every fitted chamber box agrees with exhaustive search across a word boundary',()=>{
 let seed=3089;
 const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(const n of [[7,5,6],[32,3,3],[33,3,3],[36,4,3]]){
  const cuts=n.map(m=>{
   const c=[-.3];
   while(c.length<=m)c.push(c.at(-1)+.00001+.15*draw()**3);
   return c;
  });
  for(const density of [0,.17,.58,1]){
   const solid=Array.from({length:n[0]*n[1]*n[2]},()=>draw()<density);
   const grid={n,cuts,solid};
   assert.deepEqual(clearance(grid),reference(grid));
  }
 }
});

test('wall screening retains a vessel and a concave solid and rejects a loose chain',()=>{
 const wall=(center,size)=>({aligned:true,bounds:center.map((v,i)=>[v-size[i],v+size[i]])});
 const walls=[];
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
  const p=[0,0,0],h=[1,1,1];p[i]=sign;h[i]=.01;
  walls.push(wall(p,h));
 }
 const row=Array.from({length:32},(_,i)=>({
  bounds:[[2*i-1,2*i+1],[-1,1],[-1,1]],center:new Vector3(2*i,0,0),radius:1
 }));
 assert.equal(possibleChamber(row),false);
 assert.equal(possibleChamber(walls.concat(row)),true);
 assert.equal(possibleChamber([{aligned:false,center:null}]),true);
 // A sub-grid port has to reach the hydraulic solver for a leak check.
 walls[0].bounds[0][1]-=.005;
 assert.equal(possibleChamber(walls),true);
});

function sandPile(n,x,v){
 const group={material:{porosity:.38,permeability:1e-12,waterAffinity:.5,density:1600,friction:.6},wet:1};
 const island={packets:[]},links=[];
 for(let i=0;i<n;i++){
  const r=.08,vel=new Vector3(i?v:0,0,0),spin=new Vector3();
  const p={island,radius:r,volume:(2*r)**3,shoreWet:1,position:new Vector3(x+.16*i,.08,0)};
  p.body={linvel:()=>vel,angvel:()=>spin,setAngvel:w=>spin.copy(w),isSleeping:()=>false,
   applyImpulse:j=>vel.addScaledVector(j,1/p.mass)};
  strength(p,group);
  if(i)links.push({a:island.packets[i-1],b:p,rest:.16});
  island.packets.push(p);
 }
 return {island,links};
}
test('independent wet piles converge separately with the same momentum as a fixed solve',()=>{
 function run(convergence){
  const quiet=sandPile(2,0,0),moving=sandPile(14,2,.1);
  const links=new Map([...quiet.links,...moving.links].map((l,i)=>[i,l]));
  const islands=[quiet.island,moving.island];
  const momentum=()=>moving.island.packets.reduce((s,p)=>s+p.mass*p.body.linvel().x,0);
  const before=momentum();
  supportLoads({islands,links,convergence},()=>0,-9.81,1/120);
  assert.ok(Math.abs(before-momentum())<1e-10);
  return islands;
 }
 const [idle,changing]=run(true),[base,reference]=run(false);
 assert.ok(idle.sweeps<changing.sweeps);
 assert.equal(base.sweeps,32);
 for(const [i,p] of changing.packets.entries())
  assert.ok(p.body.linvel().distanceTo(reference.packets[i].body.linvel())<1e-4);
});

test('switching water stencils preserves liquid state and rebuilds slots after edits',()=>{
 const pools=new Pools({openHeight:()=>-.7},()=>0);
 function patch(start){
  const tiles=new Map();
  for(let i=start;i<start+6;i++)for(let j=0;j<6;j++){
   const k=key(i,j);
   tiles.set(k,{x:i*CELL,z:j*CELL,k,bed:0,h:0,sill:.21});
  }
  pools.seat(tiles,.21);
 }
 patch(0);
 const sim={shore:{pools},matter:{capillary:{}},islandClock:{decisions:{}}};
 function use(water){
  const state=()=>[pools.volume(),pools.exchange,pools.infiltration,...Array.from(pools.cells.values(),c=>[c.k,c.qx,c.qz,c.d])];
  const old=state();
  applySimulationOptions(sim,{water,sweeps:20,settle:true,publication:125});
  assert.deepEqual(state(),old);
  assert.equal(sim.matter.capillary.maxSweeps,20);
  assert.equal(sim.islandClock.decisions.publicationMs,125);
  if(water==='shared')assert.equal(pools.momentum.slots.length,pools.cells.size+1);
  pools.advance(1/30);
  for(const c of pools.cells.values())assert.ok(c.d>=0&&Number.isFinite(c.vx+c.vz));
 }
 assert.ok(pools.cells.size>0);
 pools.cells.values().next().value.qx=.001;
 use('shared');use('original');
 patch(6);
 use('centered');use('shared');use('shared');
});

test('dense numeric patches keep signed zero, reference updates, deletions and recycled IDs',()=>{
 const source=new WildlifeState(),target=new WildlifeState();
 const a={name:'a',pos:new Float64Array([-.5,NaN,0])},b={value:1};
 const data={items:[a,b,a,2],same:b};
 const send=()=>target.apply(structuredClone(source.encode(data)));
 const first=send();
 assert.equal(first.same,first.items[1]);
 a.pos[2]=-0;b.value=3;
 data.items[1]=1;data.items.length--;
 const second=send();
 assert.ok(Object.is(second.items[0].pos[2],-0));
 assert.ok(Number.isNaN(second.items[0].pos[1]));
 assert.equal(second.same.value,3);
 assert.equal(second.items[0],second.items[2]);
 delete data.same;
 send();
 data.items[1]={value:7};
 assert.deepEqual(send(),data);
});


test('dense schools retain the full search result across cell edges, ties and predation',()=>{
 const accelerated=new FishNeighborhood(),reference=new FishNeighborhood();
 reference.readDense=()=>false;
 const fish=Array.from({length:300},(_,id)=>({
  id,speciesId:id%11?'a':'b',carried:id%31===0,len:.06,
  x:(id%16-8)*.0625,y:(id%3)*.03125,z:((id>>4)-8)*.0625,yaw:0
 }));
 const read=(grid,a)=>{
  const {nearest,distances}=grid.observe(a,1);
  return [nearest.map(p=>p.agent.id),distances.slice()];
 };
 for(const school of [fish,fish.slice(0,29),fish.slice().reverse()]){
  for(const grid of [accelerated,reference]){
   grid.clear();
   for(const a of school)grid.add(a);
   grid.ensureCells();
  }
  assert.equal(accelerated.crowded,school.length>32);
  school[7].alive=false;
  for(const a of school)assert.deepEqual(read(accelerated,a),read(reference,a));
  school[7].alive=true;
 }
});

test('live sections retain identity, handlers and existing nested controls when collapsed',async()=>{
 const {parseHTML}=await import('linkedom');
 const {document,Event}=parseHTML('<aside><fieldset hidden><legend id="title">Light</legend><details open><summary>Foam</summary><input></details></fieldset><details open><summary>Water</summary></details></aside>');
 const panel=document.querySelector('aside'),input=panel.querySelector('input');
 let changed=0;
 input.addEventListener('input',()=>changed++);
 collapseControls(panel);
 collapseControls(panel);
 const sections=panel.querySelectorAll('details');
 assert.equal(sections.length,3);
 for(const section of sections)assert.equal(section.hasAttribute('open'),false);
 assert.equal(panel.querySelector('fieldset').hidden,true);
 assert.equal(panel.querySelector('summary#title').textContent,'Light');
 assert.equal(panel.querySelector('input'),input);
 input.dispatchEvent(new Event('input'));
 assert.equal(changed,1);
});

test('projection reuse handles only four-vertex Gaussian quads in a mixed plant view',async()=>{
 const {PlantProjection}=await import('../src/asset-studio/plant-projection.js');
 const T=await import('three');
 const material=new T.ShaderMaterial(),group=new T.Group();
 const cache=new PlantProjection({uniforms:{},rangeMaterials:[material],layerMaterials:[material]});
 const renderer={setRenderTarget(){},setClearColor(){},clear(){},render(){}};
 function plant(vertices,curves){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(vertices*3),3));
  g.setIndex([0,1,2,0,2,3]);
  g.instanceCount=8192;
  g.userData.curves=curves;
  const m=new T.Mesh(g,material);m.userData.lod=0;group.add(m);
  return m;
 }
 const blades=plant(4,0),swept=plant(8,1),mixed=plant(7,0);
 assert.ok(cache.prepare(renderer,null,group));
 assert.equal(cache.count,8192);
 cache.bind(group,true);
 assert.equal(blades.material,cache.depth[0]);
 assert.equal(swept.material,material);
 assert.equal(mixed.material,material);
 cache.restore();
 blades.geometry.instanceCount=256;
 assert.equal(cache.prepare(renderer,null,group),false);
 assert.equal(cache.prepare(renderer,null,group,1),true);
 assert.equal(cache.count,256);
 blades.visible=false;
 assert.equal(cache.prepare(renderer,null,group),false);
 cache.dispose();
});
