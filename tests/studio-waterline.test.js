import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Pools,CELL,key,samplePool} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {restingSurface} from '../src/asset-studio/island-shore/waterline.js';
import {PoolView} from '../src/asset-studio/island-shore/pool-view.js';
const near=(v,w,eps=1e-10)=>assert.ok(Math.abs(v-w)<eps,`${v} vs ${w}`);
function lake(floor,stage=.36,datum=-.5){
 const sea={openHeight:()=>datum};
 const p=new Pools(sea,floor);
 p.momentum=new FaceMomentum();
 const patch=new Map();
 for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){
  const k=key(i,j),x=CELL*i,z=CELL*j,bed=floor(x,z);
  patch.set(k,{x,z,k,bed,h:bed,sill:Math.max(bed,stage)});
 }
 p.seat(patch,stage);
 return {p,patch};
}
test('a flat lake intersects a sloping bank between samples in all directions and across worker handoff',()=>{
 const floor=(x,z)=>.13+.36*Math.hypot(x,z);
 const {p,patch}=lake(floor),v=p.volume();
 for(let tick=0;tick<24;tick++)p.advance(1/24);
 const idle=restingSurface(patch,.36),copy=Pools.fromSnapshot(p.snapshot());
 const view=new PoolView({});
 view.update(p,{x:0,z:0});
 const {data,width}=view.tex.image;
 const gpu=new Map();
 for(const c of p.cells.values()){
  const i=(c.x-view.origin.x)/CELL,j=(c.z-view.origin.y)/CELL;
  const k=4*(i+width*j);
  gpu.set(c.k,{blend:data[k+3],bias:data[k]});
 }
 for(let i=0;i<91;i++){
  const a=i*2*Math.PI/91,x=Math.cos(a)*.63,z=Math.sin(a)*.63;
  assert.ok(floor(x,z)<.36);
  near(p.surface(x,z,-.5),.36);
  near(copy.surface(x,z,-.5),.36);
  near(samplePool(idle,x,z,-.5),.36);
  near(samplePool(gpu,x,z,-.5),.36,1e-6);
  assert.ok(p.surface(x*1.1,z*1.1,-.5)<floor(x*1.1,z*1.1));
 }
 view.tex.dispose();
 near(v,p.volume());
 near(p.exchange,0);
 for(const c of p.cells.values())if(c.bed>.36)assert.equal(c.d,0);
});

test('opposing banks do not connect through a thin high ridge or extend over a descending step',()=>{
 const {p}=lake((x,z)=>x===0||Math.abs(x)>.85||Math.abs(z)>.85?1:0);
 for(const c of p.cells.values())if(c.x>0&&c.d)c.d=.16;
 const v=p.volume();
 for(let tick=0;tick<48;tick++)p.advance(1/24);
 near(v,p.volume());
 for(const c of p.cells.values())near(c.d,c.bed>0?0:c.x>0?.16:.36);
 assert.ok(p.surface(0,0,-.5)<=.16);
 const shore=p.get(0,0);
 shore.bed=0;shore.rock=0;
 p.advance(1/24);
 assert.ok(shore.d>0);
 near(p.volume()+p.transit+p.infiltration,v);
});

test('a below-datum excavation behind a dry rim feels no exterior wave gradient until overtopping',()=>{
 let t=0;
 const sea={openHeight:(x,z)=>.3+.05*Math.sin(t+3*x+z)};
 const p=new Pools(sea,()=>1);
 p.momentum=new FaceMomentum();
 p.activate(0,0,1);
 for(const c of p.cells.values())if(Math.hypot(c.x,c.z)<.64){
  c.bed=c.rock=.05;c.d=.19;
 }
 const v=p.volume();
 for(let i=0;i<96;i++){t+=.14;p.advance(1/24);}
 near(p.volume(),v);near(p.exchange,0);near(p.surface(.1,.16,.3),.24);
 for(const c of p.cells.values())near(Math.hypot(c.vx,c.vz),0);
 const ocean=new WindSea(7);
 assert.ok(Math.hypot(...Object.values(ocean.flow(0,0)))>0);
 for(const pools of [p,Pools.fromSnapshot(p.snapshot())]){
  ocean.pools=pools;
  assert.deepEqual(ocean.flow(0,0),{x:0,y:0,z:0});
 }
 sea.openHeight=()=>1.15;
 for(let i=0;i<4;i++)p.advance(1/24);
 assert.ok(p.volume()>v);
 near(p.volume()+p.infiltration+p.transit-p.exchange,v);
});

test('a stationary wave survey retains both spectral time slices, edits and transient rings',()=>{
 const sea=new WindSea(6,18,.25);
 sea.coastal={land:{shoreDistance:(x,z)=>x+z,seed:3,height:()=>-.5},waveDecayLen:10};
 const probes=[[0,0],[-.29,.06],[16,-18.5],[28.8,.041]].map(([x,z])=>sea.survey(x,z));
 sea.ripple(.04,.03,.12);
 for(let t=0;t<30;t++){
  sea.sampleTime(t/24);
  if(t===8){
   const pool=sea.pools=new Pools(sea,()=>-.4);
   pool.momentum=new FaceMomentum();pool.activate(0,0,.35);
   pool.get(0,0).d+=.03;
  }
  sea.pools?.advance(1/24);
  for(const p of probes)near(sea.surveyHeight(p),sea.height(p.x,p.z));
 }
});

test('a disturbed lake relaxes to level without a volume correction for axis and oblique slopes',()=>{
 for(const angle of [0,.43]){
  const {p}=lake((x,z)=>.13+.36*Math.hypot(x,z));
  for(const c of p.cells.values())c.d*=1+.8*(Math.cos(angle)*c.x+Math.sin(angle)*c.z);
  const v=p.volume();
  const error=()=>Math.max(...Array.from(p.cells.values(),c=>c.d>.012?Math.abs(c.bed+c.d-.36):0));
  assert.ok(error()>.028);
  for(let tick=0;tick<480;tick++)p.advance(1/24);
  assert.ok(error()<.0002);
  near(p.volume(),v);near(p.exchange,0);
 }
});

test('fixed sounding stencils follow the wind bed even across negative and periodic coordinates',async()=>{
 const {WindSand}=await import('../src/asset-studio/wind-sand.js');
 const sand=Object.create(WindSand.prototype);
 sand.bed=new Float32Array(32*32);
 for(const landscape of [null,{}]){
  sand.landscape=landscape;
  for(const x of [-94.32,-.1,0,4.568,11.99,23.8]){
   const z=-x*.712,point=sand.driftSite(x,z);
   for(let t=0;t<3;t++){
    for(let j=0;j<sand.bed.length;j++)sand.bed[j]=.35+.2*Math.sin(t+j*.47);
    assert.equal(sand.driftAt(point),sand.driftLayer(x,z));
   }
  }
 }
});
