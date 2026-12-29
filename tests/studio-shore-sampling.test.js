import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {GroundCuts,CELL as CUT} from '../src/asset-studio/ground-tools.js';
import {BedGrid,solidBed} from '../src/asset-studio/island-shore/structure.js';
import {CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';
import {CPUFilm} from '../src/asset-studio/island-shore/swash.js';
import {SwashHistory} from '../src/asset-studio/island-shore/swash-history.js';
import {HZ,M,METRES} from '../src/asset-studio/island-shore/film-grid.js';
import {WakeField,S} from '../src/asset-studio/island-shore/wake.js';

test('cut strips follow the direct triangular basis across gaps, recovery and replacement',()=>{
 const cuts=new GroundCuts();
 const check=()=>{
  for(let i=-28;i<=28;i++)for(let j=-10;j<=10;j++){
   const x=i*CELL,z=j*CELL;
   assert.equal(cuts.surveyOffset(x,z)||0,cuts.offset(x,z)||0);
  }
 };
 for(const i of [-7,-6,3,4])for(const j of [-2,-1,1]){
  cuts.displace(i*CUT,j*CUT,.03+Math.abs(i*j)*.005,i<0?1:.35);
 }
 check();
 cuts.relax(2);
 check();
 const n=cuts.node(-4*CUT,0);
 check();
 n.bearing=.06;n.compaction=.02;
 check();
 cuts.nodes=new Map([['1,0',{i:1,j:0,depth:.11,elastic:.03}]]);
 check();
});

test('projected piles match direct sections through motion, changed support and restore',()=>{
 const field=(shift,version=1)=>{
  const packets=Array.from({length:27},(_,i)=>({
   position:{x:shift-.4+.09*(i%5),z:-.08+.074*(i%3),y:.25-.009*i},
   radius:i%3===0?.082:.045
  }));
  return {version,islands:[{bounds:{x0:shift-.4,x1:shift,z0:-.08,z1:.08},radius:.082,packets}]};
 };
 for(const [pitch,width] of [[CELL,.44*CELL],[METRES/(M-1),0],[CELL/2,.02]]){
  const grid=new BedGrid(pitch,width),st={shoreBed:field(0)};
  function check(){
   let raised=0;
   for(let i=-9;i<=8;i++)for(let j=-3;j<=3;j++)for(const floor of [-.4,0,.05,.18,.37]){
    const x=i*pitch,z=j*pitch,direct=solidBed(st,x,z,floor,width);
    assert.equal(grid.sample(st,x,z,floor),direct);
    if(direct>floor)raised++;
   }
   assert.equal(grid.sample(st,-.368,.017,.04),solidBed(st,-.368,.017,.04,width));
   return raised;
  }
  assert.ok(check()>0);
  Object.assign(st.shoreBed,field(.4,2));
  assert.ok(check()>0);
  st.shoreBed=field(0,2);
  assert.ok(check()>0);
  delete st.shoreBed.version;
  st.shoreBed.islands=field(.4).islands;
  assert.ok(check()>0);
  delete st.shoreBed;
  assert.equal(check(),0);
 }
});

test('a moving sparse column affects every copy of its stencil, including after a snapshot',t=>{
 const land={height:()=>-.1},sea=new WindSea(),direct=Object.create(sea);
 direct.surveyHeight=undefined;
 const histories=[sea,direct].map(()=>new SwashHistory(new CPUFilm()));
 t.after(()=>histories.forEach(h=>h.film.dispose()));
 const water=new Pools(sea,land.height);
 sea.pools=water;
 let tested=0,skipped=0;
 const surface=water.surface;
 water.surface=function(x,z,open,point,empty){
  if(point){tested++;if(empty)skipped++;}
  return surface.call(this,x,z,open,point,empty);
 };
 const path=[[-32,-32],[0,0],[-1,0],[1,1],[3,-3],[2,-2],[-31,32],[32,32]];
 for(const [tick,[i,j]] of path.entries()){
  water.cells.clear();
  // Disconnected columns make the outside bounding box a poor guide.
  for(const [u,v] of [[-40,-40],[40,40],[i,j]]){
   const x=u*CELL,z=v*CELL,k=key(u,v);
   water.include(x,z);
   water.cells.set(k,{x,z,k,d:.4,blend:1,bias:.315,vx:0,vz:0,finite:1});
  }
  if(tick===path.length-1)sea.pools=Pools.fromSnapshot(water.snapshot());
  sea.sampleTime(tick/HZ);
  for(const [n,h] of histories.entries()){
   h.advance(n?direct:sea,land);
  }
  const [a,b]=histories;
  assert.deepEqual(a.film.forcing.image.data,b.film.forcing.image.data);
  assert.deepEqual(a.texture.image.data,b.texture.image.data);
 }
 assert.ok(skipped>tested*.9&&tested>skipped);
});

test('vertical wake transport uses the current common depth through rising and falling beds',()=>{
 for(const axis of [0,1]){
  const k=key(1-axis,axis),wake=new WakeField(),dt=1/24;
  const a={k:0,bed:0,d:4*S},b={k,bed:0,d:4*S};
  const cells=new Map([[0,a],[k,b]]);
  const sea={flow:()=>({x:0,y:.3,z:0})};
  wake.receive([k*8192+axis,0,2*S,.04,.01,.003]);
  for(const bed of [0,.375*S,.25*S,0]){
   b.bed=bed;a.d=3*S-bed;
   const energy=wake.energy();
   wake.advance({cells,sea},dt);
   assert.ok(wake.energy()<energy&&wake.rows.size>=2);
   for(const r of wake.rows.values()){
    assert.equal(r.lo,Math.max(r.l*S,bed));
    assert.equal(r.hi,Math.min((r.l+2)*S,a.d));
   }
  }
  b.d=0;
  wake.advance({cells,sea},dt);
  assert.equal(wake.energy(),0);
 }
});
