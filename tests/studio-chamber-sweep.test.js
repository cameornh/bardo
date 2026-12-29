import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3,Quaternion} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {chamberFlow} from '../src/asset-studio/chamber-flow.js';
import {bathFlow} from '../src/asset-studio/bath-flow.js';
import {sectionAt} from '../src/asset-studio/vessel-surface.js';
import {tank} from './studio-vessel-motion.js';
import {tags} from '../src/asset-studio/gas-combustion.js';

const near=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const sum=(cells,value)=>cells.reduce((s,k)=>s+value(k),0);
const turn=yaw=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw);

async function closed(t,yaw=0){
 const r=await vesselRig(turn(yaw));
 t.after(()=>r.sim.world.free());
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const s=r.drop(.021,.078);
 r.connect();
 const p=s.pocket;
 chamberFlow(p);bathFlow(p);
 const slope=(x,z=0)=>{
  const v=new Vector3(x,0,z).applyQuaternion(turn(yaw));
  p.surface={x:v.x,z:v.z,changed:true};
  sectionAt(p,p.fill);
  chamberFlow(p);bathFlow(p);
 };
 return {...r,s,p,slope};
}

function check(p){
 const f=p.flow,{cells}=f.grid;
 for(const name of ['air','steam','other',...tags]){
  near(sum(cells,k=>f[name][k]),p[name],name==='chemical'?1e-8:1e-13);
  for(const k of cells)assert.ok(f[name][k]>=0);
 }
 near(sum(cells,k=>f.energy[k]),p.T*p.capacity(),1e-8);
 for(const k of cells){
  assert.ok(f.capacity(k)>0&&Number.isFinite(f.temperature(k)));
  assert.ok(f.fuel[k]<=f.other[k]+1e-15&&f.oxygen[k]<=f.air[k]+1e-15);
 }
}

test('tilting liquid lifts a warm gas patch locally, including in a rotated chamber',async t=>{
 for(const [sign,yaw] of [[-1,0],[1,0],[-1,.85],[1,1.57]]){
  const {p,point,w,slope}=await closed(t,yaw);
  const f=p.flow,V=p.V;
  const pos=point(.07*sign,.09,.03);
  p.receive(.00001,.00003,225,380,2e6,pos,w.palette.get('oil'));
  const E=p.energy;
  const hot=f.sample(pos).temperature;
  for(const x of [.31,0]){
   slope(x*sign);
   check(p);near(p.energy,E);near(p.V,V);
   const cells=f.grid.cells;
   near(sum(cells,k=>sign*f.centres[k].x<0?f.other[k]:0),0,1e-14);
   const temps=cells.map(k=>f.temperature(k));
   assert.ok(Math.min(...temps)>293.149&&Math.max(...temps)<=hot+1e-8&&Math.max(...temps)>330);
   if(x)assert.equal(f.sample(pos),undefined);
   for(const k of cells){
    near(f.steam[k],f.other[k]/3);
    near(f.chemical[k],p.chemical*f.other[k]/p.other,1e-8);
   }
  }
 }
});

test('changing fill preserves a lateral patch and accounts for compression once',async t=>{
 const {p,s,w,point,solver,connect}=await closed(t);
 const f=p.flow,mass=s.mass;
 const pos=point(-.07,.09,.03);
 p.receive(0,.00003,225,293.15,2e6,pos,w.palette.get('oil'));
 const E=p.energy,work=solver.budget.workJ;
 const X=()=>sum(f.grid.cells,k=>f.centres[k].x*f.other[k])/p.other;
 const start=X();
 for(const ratio of [1.35,.74,1.15,1]){
  s.mass=mass*ratio;
  connect();
  near(f.level,p.level);
  near(p.bath.level,p.level);
  check(p);
  near(X(),start);
  near(p.energy+solver.budget.workJ,E+work,1e-8);
  for(const k of f.grid.cells)near(f.temperature(k),p.T,1e-8);
 }
 near(p.energy,E,1e-8);
 near(solver.budget.workJ,work,1e-8);
});

test('a liquid boundary layer follows the moving surface and conserves parcel enthalpy',async t=>{
 const {s,p,slope}=await closed(t);
 const f=p.bath,E=s.h*s.mass;
 for(const k of f.grid.cells)near(f.temperature(k),s.t);
 // One warm row, three cooler ones. No intervening heat step.
 for(const k of f.grid.cells)f.temperatureK[k]+=f.centres[k].y>.07?30:-10;
 for(const x of [-.32,.32,0]){
  slope(x);
  const cells=f.grid.cells,temperatures=cells.map(k=>f.temperature(k));
  near(sum(cells,k=>f.temperature(k))/cells.length,s.t,1e-8);
  near(s.h*s.mass,E);
  assert.ok(Math.min(...temperatures)>=s.t-10-1e-8);
  assert.ok(Math.max(...temperatures)>s.t+15&&Math.max(...temperatures)<=s.t+30+1e-8);
 }
});

test('braking and reversing an isothermal wet vessel never produces a cold pocket',async t=>{
 const {p,s,w,point,sim,solver,wallEnergy,drive}=await tank();
 t.after(()=>sim.world.free());
 const T=p.T;
 p.receive(0,.00001,225,T,2e6,point(-.07,.09,.03),w.palette.get('oil'));
 const energy=()=>p.energy+p.chemical+s.mass*s.h+wallEnergy()+solver.budget.workJ;
 const start=energy();
 let peak=0;
 for(let i=0;i<96;i++){
  const speed=i%48<12||i%48>=36?.36:-.36;
  drive(speed,.3*speed);
  peak=Math.max(peak,Math.abs(p.surface.x));
  check(p);
  near(p.other,.00001,1e-14);
  near(energy(),start,1e-6);
  for(const k of p.flow.grid.cells)near(p.flow.temperature(k),T,.001);
 }
 assert.ok(peak>.8);
});

function kinetic(f){
 const q=f.grid;
 let E=0;
 for(const [a,d] of q.stride.entries()){
  for(const k of q.cells){
   if(!q.fluid[k+d])near(q.v[a][k],0);
   if(!q.fluid[k-d])near(q.v[a][k-d],0);
  }
  E+=sum(q.faces[a],k=>q.v[a][k]**2);
 }
 return E*(f.liquid?f.pocket.fill:f.pocket.V)/q.cells.length;
}

test('both fluids keep circulation through a moving contact without a kinetic gain',async t=>{
 const {p,slope}=await closed(t);
 const fluids=[p.flow,p.bath];
 for(const f of fluids){
  const q=f.grid;
  // Closed horizontal circulation at each level, initially solenoidal.
  for(const k of q.cells){
   const x=k+q.stride[0],z=k+q.stride[2];
   if(!q.fluid[x]||!q.fluid[z]||!q.fluid[x+q.stride[2]])continue;
   q.v[0][k]+=.1;q.v[2][x]+=.1;
   q.v[0][z]-=.1;q.v[2][k]-=.1;
  }
 }
 const initial=fluids.map(kinetic);
 for(const [x,z] of [[0,0],[.32,.17],[-.4,0],[0,0]]){
  const before=fluids.map(kinetic);
  slope(x,z);
  for(const [i,f] of fluids.entries()){
   const E=kinetic(f);
   assert.ok(E>0&&E<=before[i]+1e-14);
   if(x===0&&z===0&&initial[i]===before[i])near(E,initial[i],1e-16);
  }
 }
});

test('a vanished headspace returns with its bulk inventory once',async t=>{
 const {p,s,w,point,solver}=await closed(t);
 p.receive(.00001,.00003,225,380,2e6,point(-.07,.09,.03),w.palette.get('oil'));
 const E=p.energy,original=s.mass;
 s.mass=.97*p.g.volume*s.material.density;
 p.resize(p.V,solver.budget);
 assert.equal(chamberFlow(p),null);
 s.mass=original;
 p.resize(p.V,solver.budget);
 const f=chamberFlow(p);
 check(p);
 near(p.energy,E,1e-8);
 for(const k of f.grid.cells)near(f.other[k],.00003/f.grid.cells.length,1e-14);
});

test('a hanging baffle separates the air on both sides of a shared bath',async t=>{
 const {w,solver,sim,point,box,walls,connect,drop}=await vesselRig();
 t.after(()=>sim.world.free());
 walls(.16);box(0,.17,0,.1,.01,.1);
 box(0,.105,0,.003,.055,.08);
 const s=drop(.02,.078,-.03);
 connect();
 const p=s.pocket;
 assert.equal(solver.pockets.size,1);
 p.receive(.00001,.00003,225,380,2e6,point(-.03,.09,.01),w.palette.get('oil'));
 const across=f=>f.grid.faces[0].some(k=>f.centres[k].x<0&&f.centres[k+1].x>0);
 for(const x of [0,-.24,.24,-.32,.32,0]){
  p.surface={x,z:.1,changed:true};sectionAt(p,p.fill);
  const f=chamberFlow(p);
  assert.equal(across(f),false);
  assert.ok(across(bathFlow(p)));
  check(p);
  near(sum(f.grid.cells,k=>f.centres[k].x>0?f.other[k]:0),0,1e-14);
 }
});
