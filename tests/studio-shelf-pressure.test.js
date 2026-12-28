import test from 'node:test';
import assert from 'node:assert/strict';
import {Pools,CELL,AREA,key} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {shelfFixture,shelfSurge} from '../tools/asset-studio/shelf-pressure.mjs';
import {clearance,survey} from '../tools/asset-studio/shelf-clearance.mjs';

function channel(p,n,depth,turn=false,row=0){
 const strip=new Map();
 for(let index=-n;index<=n;index++){
  const [i,j]=turn?[row,index]:[index,row],k=key(i,j),bed=-depth(index);
  strip.set(k,{k,x:i*CELL,z:j*CELL,bed,h:bed});
 }
 p.seat(strip,0);
 return [...strip.keys()].map(k=>p.cells.get(k));
}

function tank(){
 const p=new Pools({openHeight:()=>0},()=>1);
 p.setTransport(new FaceMomentum());
 return p;
}

// For a small excess at rest the linear shallow-water equation gives
// d²<r²>/dt² = 2gh along one axis. The staggered velocity starts at
// zero, so the first N full velocity updates sum to N(N+1)/2.
function pulse(h,hz,turn){
 const n=96,p=tank(),cells=channel(p,n,()=>h,turn);
 const excess=.0001,steps=10;
 cells[n].carried=excess;
 cells[n].d+=excess;
 const state=()=>{
  let moment=0,energy=0,dye=0;
  for(let j=0;j<cells.length;j++){
   const c=cells[j];
   moment+=(c.d-h)*((j-n)*CELL)**2;
   energy+=(c.d-h)**2+(c.qx**2+c.qz**2)/(9.81*h);
   dye+=c.carried;
  }
  assert.ok(Math.abs(p.volume()-p.initial-excess*AREA)<1e-10&&Math.abs(dye-excess)<1e-12);
  assert.ok(energy<=excess**2*1.0001);
  return moment/excess;
 };
 let moment;
 for(let i=0;i<steps;i++){
  p.advance(1/hz);
  moment=state();
 }
 return Math.sqrt(moment/(steps*(steps+1)))*hz;
}

test('small pulses travel at the depth-dependent speed even across several cells per update',()=>{
 for(const h of [1,3,8,18])for(const hz of [24,30,60]){
  const speed=pulse(h,hz,false);
  assert.ok(Math.abs(speed/Math.sqrt(9.81*h)-1)<.001);
  assert.ok(Math.abs(pulse(h,hz,true)-speed)<1e-8);
 }
});

test('separate channels evolve independently across pressure grid rebuilds',()=>{
 const a=tank(),b=tank(),c=tank();
 const bed=i=>i<0?.25:9;
 const strips=[a,b,c].map(p=>channel(p,24,bed));
 const deep=[b,c].map(p=>channel(p,132,()=>12,false,5));
 for(const line of [...strips,...deep])for(const [i,c] of line.entries())c.d+=(i%2?1:-1)*.0001;
 const sample=line=>line.map(c=>[c.d,c.qx,c.qz,c.vx,c.vz]);
 const energy=line=>line.reduce((e,c,i)=>{
  const depth=i+1<line.length?Math.min(-c.bed,-line[i+1].bed):-c.bed;
  return e+(c.d+c.bed)**2+c.qx**2/(9.81*depth);
 },0);
 const e0=energy(strips[0]);
 for(let i=0;i<60;i++){
  if(i%5===0)c.setTransport(new FaceMomentum());
  for(const p of [a,b,c])p.advance(1/24);
  assert.deepEqual(sample(strips[0]),sample(strips[1]));
  assert.deepEqual(sample(strips[1]),sample(strips[2]));
  assert.deepEqual(sample(deep[0]),sample(deep[1]));
  assert.ok(energy(strips[0])<e0);
 }
 assert.ok(energy(strips[0])<.01*e0);
});

// A matched inlet and outlet carry a uniform current. In the linear
// limit only bed stress, viscosity and advection should slow it.
test('reservoir flux balances a weak through-current on both axes',()=>{
 const h=.2,amplitude=1e-6,n=4;
 for(const hz of [24,60,120])for(const turn of [false,true])for(const sign of [-1,1]){
  const q=sign*amplitude*Math.sqrt(9.81*h);
  const sea={openHeight:(x,z)=>-sign*amplitude*(turn?z:x)/(CELL*(n+1))};
  const p=new Pools(sea,(x,z)=>(turn?x:z)===0?-h:1);
  p.setTransport(new FaceMomentum());
  const cells=channel(p,n,()=>h,turn);
  const discharge=turn?'qz':'qx';
  for(const c of cells){
   c.d=h;
   if(c!==cells.at(-1))c[discharge]=q;
   c[turn?'vz':'vx']=q/h;
  }
  const volume=p.volume();
  p.advance(1/hz);
  assert.ok(Math.abs(p.volume()-volume-p.exchange)<1e-12);
  for(const c of cells){
   assert.ok(Math.abs(c.d-h)<amplitude*.0001);
   if(c!==cells.at(-1))assert.ok(Math.abs(c[discharge]/q-1)<.0001);
  }
 }
});

test('a spill draws from upstream while its sheet is still in flight',()=>{
 for(const turn of [false,true])for(const sign of [-1,1])for(const shut of [false,true]){
  const p=tank(),line=channel(p,1,i=>i===0?.08:sign*i<0?.2:.45,turn);
  const source=line[1-sign],lip=line[1],basin=line[1+sign];
  basin.d=.04;
  lip.carried=.02;
  if(shut)p.screens(new Map([[basin.k,{k:basin.k,x:basin.x,z:basin.z,weight:1,spans:[[-.08,0]]}]]));
  const start=p.volume();
  p.advance(1/24);
  assert.equal(basin.d,.04);
  assert.equal(basin.carried,0);
  assert.ok(Math.abs(p.volume()+p.transit-start)<1e-12);
  assert.ok(Math.abs(lip.carried+p.falls.reduce((sum,s)=>sum+s.tracer,0)-.02)<1e-12);
  if(shut){
   assert.equal(source.d,.2);
   assert.equal(p.transit,0);
   assert.ok(sign*(turn?p.bedImpulse.z:p.bedImpulse.x)>0);
  }else{
   assert.ok(source.d<.2&&lip.d<.08&&p.transit>0);
   assert.equal(p.falls[0].into,basin);
  }
 }
});

test('the narrowest wet cross section controls a passage even at a bend',()=>{
 const n=21;
 for(const turn of [false,true])for(const width of [1,2,3,5]){
  const bed=new Float64Array(n*n).fill(1);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   if(i>=4&&i<14&&j>=4&&(j<4+width||i>=14-width))
    bed[turn?i*n+j:j*n+i]=.2;
  }
  assert.equal(clearance(bed,n,4,4,.2),0);
  assert.equal(clearance(bed,n,4,4,.21),width);
  assert.equal(clearance(bed,n,4,4,1.1),n);
 }
});

test('the generated shelf has a narrower outlet than a single live column near its sill',()=>{
 const fixture=shelfFixture(),levels=[.36,.38,.41];
 const a=survey(fixture,1,levels),b=survey(fixture,4,levels);
 assert.deepEqual(a.source,b.source);
 assert.equal(a.sill,fixture.largest[0].sill);
 assert.ok(b.sill>.36&&b.sill<a.sill);
 for(const r of [a,b]){
  assert.equal(r.widths[0],0);
  assert.ok(r.widths[2]>r.widths[1]);
 }
 assert.equal(a.widths[1],CELL);
 assert.ok(b.widths[1]>0&&b.widths[1]<CELL);
});

// Compare only new water. Including the initial 444 L of trapped water
// in the denominator would hide errors near the overtopping threshold.
test('weak surges agree on additional fill across 24, 30 and 120 Hz',t=>{
 const run=shelfSurge();
 for(const [height,hz,tolerance] of [[.41,24,.1],[.54,30,.05]]){
  const a=run(height,hz),b=run(height,120);
  const added=r=>1000*(r.peak-r.initial);
  t.diagnostic(JSON.stringify({height,hz,litres:added(a),fineLitres:added(b)}));
  assert.equal(a.initial,b.initial);
  assert.ok(a.residual<1e-9&&b.residual<1e-9);
  assert.ok(added(b)>1&&Math.abs(added(a)/added(b)-1)<tolerance);
 }
});
