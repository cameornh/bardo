import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Mesh,Vector3} from 'three';
import {MarchingCubes} from 'three/examples/jsm/objects/MarchingCubes.js';
import {ParcelSurface} from '../src/asset-studio/island-shore/parcel-surface.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {bedRevision} from '../src/asset-studio/fauna-contact.js';
import {WindSea,scoopProfile} from '../src/asset-studio/ocean.js';
import {CapillarySand} from '../src/asset-studio/capillary-sand.js';
import {LooseMatter} from '../src/asset-studio/loose-matter.js';
import {Pools,key} from '../src/asset-studio/island-shore/pools.js';

const sand={density:1600,friction:.6,moisture:.4,cohesion:1,adhesion:1};

test('shared sand vertices reproduce the same ordered triangles and normals across extractions',()=>{
 for(const n of [13,26]){
  const surface=new ParcelSurface(n),mesh=new Mesh(new BufferGeometry());
  const reference=new MarchingCubes(n,{flatShading:false},false,false,14000);
  reference.isolation=surface.isolation;
  for(const phase of [0,1,2,3]){
   reference.reset();
   for(let z=1;z<n-1;z++)for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
    const d=(x-n*.4)**2+(y-n*.62)**2+(z-n*.54)**2;
    reference.field[x+n*(y+n*z)]=phase===2?0:Math.exp(-8*d/(n*n))*(1+.36*Math.sin(x+y*1.5+phase-z));
   }
   reference.update();
   surface.field.set(reference.field);
   surface.upload(mesh);
   const g=mesh.geometry,count=reference.geometry.drawRange.count;
   assert.equal(g.drawRange.count,count);
   if(count)assert.ok(surface.vertices<count/3);
   for(const name of ['position','normal']){
    const src=reference.geometry.attributes[name].array,dst=g.attributes[name].array;
    let max=0;
    for(let i=0;i<count;i++)for(let j=0;j<3;j++)
     max=Math.max(max,Math.abs(src[3*i+j]-dst[3*g.index.array[i]+j]));
    assert.ok(max<=1e-7,name+' error '+max);
   }
  }
  mesh.geometry.dispose();reference.geometry.dispose();
 }
});

test('wind shelter and foot stamps distinguish distant scoops, upwind edits and moving piles',()=>{
 const land=new Wetland(2187),st=new SandTerrain({version:0},sand);
 land._sandTerrainRef=st;
 land.windDirX=1;land.windDirZ=0;
 const at=()=>bedRevision(land,0,0,.1),foot=at();
 const sheltered=()=>land.windEditRevision(0,0,.65);
 st.change(-85,42,.3);
 assert.equal(at(),foot);assert.equal(sheltered(),0);
 st.change(Math.round(-58/CELL),1,-.2);
 assert.ok(sheltered()>0);assert.equal(at(),foot);
 st.shoreBed={islands:[{}],version:1,bounds:{x0:.08,x1:.23,z0:0,z1:.16}};
 assert.notEqual(at(),foot);
 st.shoreBed={islands:[],version:2};
 assert.equal(at(),foot);
 st.base.version++;
 assert.notEqual(at(),foot);
 st.change(0,0,-.4);
 assert.equal(at(),bedRevision(land));
});

test('terrain interpolation agrees with all three original nodal weights across positive and negative tiles',()=>{
 const st=new SandTerrain({height:()=>0},sand);
 for(const i of [-65,-33,-32,-1,0,3,31,32])for(const j of [-33,-32,-31,0,32,33])st.change(i,j,Math.sin(i+j));
 for(let i=-68;i<=35;i++)for(let j=-36;j<=35;j++){
  const x=(i+.27)*CELL,z=(j+(i%2?.87:.12))*CELL,u=x/CELL-i,v=z/CELL-j;
  const expected=st.node(i+1,j)*Math.min(u,1-v)+st.node(i,j+1)*Math.min(v,1-u)
   +(u+v<=1?st.node(i,j)*(1-u-v):st.node(i+1,j+1)*(u+v-1));
  assert.equal(st.offset(x,z),expected);
 }
});

test('far ring rejection preserves the full double precision signal including zero crossings',()=>{
 const sea=new WindSea();
 sea.time=2.65;
 sea.ripples=[{x:0,z:.1,t:.34,a:.35,attenuation:0},{x:2,z:1,t:1,a:.04,attenuation:.2},
  {x:-2,z:-2,t:2.55,scoop:true,volume:.035},{x:3,z:0,t:1.8,a:-.015,attenuation:1.1}];
 for(let i=0;i<10000;i++){
  const x=28*Math.sin(5.8*i),z=9*Math.sin(.531*i),base=i%3===0?0:i%3===1?1e-8:.23;
  let h=base;
  for(const r of sea.ripples){
   const d=Math.hypot(x-r.x,z-r.z),age=sea.time-r.t,q=d-2*age;
   if(r.scoop){
    const {width2,depth}=scoopProfile(r,sea.time);
    h-=depth*Math.max(0,1-d*d/width2)**2;
   }else h+=r.a*Math.cos(6*q)*Math.exp(-3*q*q-1.3*age-d*r.attenuation);
  }
  assert.equal(sea.ringHeight(x,z,base),h);
 }
});

test('a sleeping span wakes at an actual contact but leaves room under the bridge',()=>{
 const sim=new CapillarySand(),group={capillary:true,wet:.5};
 const grain=(x,y)=>({position:new Vector3(x,y,0),resting:true,group,radius:.1,lastWet:.5});
 const a=grain(-.5,.1),b=grain(.5,.1),c=grain(0,.65),p=grain(0,.1);
 const island={bounds:{x0:-.5,x1:.5,y0:.1,y1:.65,z0:0,z1:0},radius:.1,support:a,supportHeight:0,packets:[a,b,c],population:3};
 for(const q of island.packets)q.island=island;
 p.body={translation:()=>p.position};
 group.packets=[a,b,c,p];
 assert.equal(sim.restingIslands([group],()=>0).length,1);
 p.position.x=.29;
 assert.equal(sim.restingIslands([group],()=>0).length,0);
});

test('rebuilding sleeping pile colliders respects holes and swept contact distance',()=>{
 const matter=new LooseMatter(),pos=new Vector3(0,.1,0),speed=new Vector3();
 const body={linvel:()=>speed,translation:()=>pos};
 const sim={bodies:new Map(),chunks:new Map([['probe',{body,radius:.05}]]),wind:{speed:0},shore:{grainStrength:true}};
 const group={groundTool:true,material:sand};
 const packets=[[-.6,.1],[.6,.1],[0,.7]].map(([x,y])=>({group,position:new Vector3(x,y,0),radius:.1}));
 let wakes=0;
 matter.capillary.islands=[{bounds:{x0:-.6,x1:.6,y0:.1,y1:.7,z0:0,z1:0},support:packets[0],radius:.1,
  cached:true,packets,restore(){wakes++;}}];
 matter.pagePiles(sim,1/120);
 assert.equal(wakes,0);
 speed.x=22;
 matter.pagePiles(sim,1/120);
 assert.equal(wakes,1);
});

test('new neighbours and retired pool cells exchange exactly the same flux as fresh lookups',()=>{
 let time=0;
 const sea={openHeight:(x,z)=>.3+.06*Math.sin(x*3+time)*Math.cos(z-time)};
 const a=new Pools(sea,()=>0),b=new Pools(sea,()=>0);
 for(let i=0;i<125;i++){
  if(i%41===0)for(const p of [a,b]){
   const x=i%2?.625:0;
   p.activate(x,0,.2);
   const c=p.get(x,0);
   c.d+=.01;c.du=-.2;
  }
  // Remove the private neighbour links on one side to exercise the
  // reference lookup. Map entries and the insertion order stay intact.
  for(const c of b.cells.values())for(const s of Object.getOwnPropertySymbols(c))c[s]=null;
  time+=1/24;
  a.advance(1/24);b.advance(1/24);
  assert.equal([...a.blocks.values()].reduce((n,s)=>n+s.count,0),a.cells.size);
  assert.equal(a.volume(),b.volume());
  assert.equal(a.exchange,b.exchange);
  assert.equal(a.cells.size,b.cells.size);
  assert.equal(a.cells.get(key(2,1))?.vx,b.cells.get(key(2,1))?.vx);
 }
});
