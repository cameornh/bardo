import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {heat} from '../src/asset-studio/material-reactions.js';
import {CurrentGrid} from '../src/asset-studio/current-grid.js';
import {GasTransport,dryAir} from '../src/asset-studio/gas-transport.js';

const near=(x,y,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const sum=(grid,q)=>grid.cells.reduce((s,k)=>s+q[k],0);

async function boxRig(t,angle=0){
 const r=await vesselRig(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle));
 t.after(()=>r.sim.world.free());
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const sites=Array.from(r.sim.bodies.values(),b=>b.field.sites);
 const warm=(i,dT)=>{for(const s of sites[i])heat(s,dT*s.mass*s.material.heatCapacity);};
 return {...r,sites,warm};
}
test('side heating alone circulates gas in a sealed dry vessel, also in a rotated wall frame',async t=>{
 for(const yaw of [0,1.17]){
  const {point,warm,sites,solver,advance,connect}=await boxRig(t,yaw);
  warm(1,150);connect();
  const p=solver.at(point(0,.08,0)),gas=p.mass;
  const total=()=>p.energy+sites.flat().reduce((a,s)=>a+s.mass*s.h,0),initial=total();
  for(let i=0;i<160;i++)advance();
  const {flow:f}=p;
  const a=f.sample(point(-.068,.08,0)),b=f.sample(point(.068,.08,0));
  assert.ok(a.temperature>b.temperature&&a.velocity.y>.09&&b.velocity.y<-.05);
  assert.ok(p.pressure>p.ambient);
  assert.equal(p.g.leak,0);assert.equal(solver.budget.exhaustJ,0);
  near(p.mass,gas,1e-14);near(total(),initial,1e-7);
  near(sum(f.grid,f.air),p.air,1e-14);near(sum(f.grid,f.energy),p.T*p.capacity());
  assert.equal(f.sample(point(.14,.08,0)),undefined);
 }
});

test('no circulation without buoyancy, and a warm jet still conducts to cooler walls',async t=>{
 const {point,warm,solver,sim,advance,connect}=await boxRig(t);
 sim.world.gravity={x:0,y:0,z:0};
 warm(1,140);connect();
 const p=solver.at(point(0,.08,0));
 for(let i=0;i<36;i++)advance();
 assert.ok(p.T>293.15);
 for(const field of p.flow.grid.v)for(const v of field)near(v,0);
});

test('vapour enters locally, rises in the gas, and returns heat and water at cold surfaces',async t=>{
 const {point,drop,solver,advance,connect}=await boxRig(t);
 const s=drop(.02,.024);
 connect();
 const p=s.pocket,source=point(-.05,.02,0);
 p.receive(.00005,0,287,390,3e6,source);
 const total=p.energy;
 assert.ok(p.flow.sample(source).steamFraction>.5);
 assert.equal(p.flow.sample(point(.05,.14,0)).steamFraction,0);
 assert.equal(p.flow.sample(point(0,.0001,0)),undefined);
 for(let i=0;i<96;i++)advance();
 const {flow:f}=p;
 assert.ok(f.sample(point(-.05,.11,0)).steamFraction>1e-5);
 assert.ok(solver.budget.condensedKg>0);
 near(sum(f.grid,f.steam)+solver.budget.condensedKg,.00005,1e-12);
 near(total+solver.budget.heatJ,p.energy,1e-7);
});

test('an upstream vapour patch at the orifice enriches the exhaust without creating energy',async t=>{
 async function discharge(y){
  const {plate,walls,drop,point,advance,connect,liquids,solver,sim}=await vesselRig();
  t.after(()=>sim.world.free());
  walls(.16);plate(.164,0,0,.003);
  const s=drop(.02);connect();
  const p=s.pocket;
  p.receive(0,1e-5,240,385,1e6,point(0,y,0));
  const E=p.energy;advance(.001);
  near(p.other+liquids.exhaustKg,1e-5,1e-13);
  near(E+solver.budget.heatJ-solver.budget.exhaustJ,p.energy,1e-7);
  return liquids.exhaustKg;
 }
 const high=await discharge(.155),low=await discharge(.015);
 assert.ok(high>low*2,high+' vs '+low);
});

test('impermeable partition blocks species and heat, even with a large transport step',()=>{
 const g=new CurrentGrid(9,6,4,.025,dryAir,{open:[false,false,false]});
 g.configure(x=>x===4);
 const q=new Float64Array(g.p.length),J=q.slice();
 q[g.index(0,2,1)]=1;J[g.index(0,2,1)]=850;
 for(const k of g.faces[0])g.v[0][k]=3;
 const carrier=new GasTransport(g,[q,J]);
 for(let i=0;i<12;i++)carrier.transfer(.05);
 near(sum(g,q),1);near(sum(g,J),850);
 for(const k of g.cells){
  assert.ok(q[k]>=-1e-14);
  if(k%11>=6)near(q[k],0);
  near(J[k],850*q[k]);
 }
});

test('a 2 mm fin obstructs the lower half of a 20 mm grid without sealing the space above it',async t=>{
 const {point,box,warm,solver,advance,connect}=await boxRig(t);
 box(0,.04,0,.001,.04,.08);
 warm(1,80);connect();advance();
 const p=solver.at(point(-.04,.04,0));
 assert.equal(p,solver.at(point(.04,.04,0)));
 const g=p.flow.grid;
 near(g.h,.02,1e-7);
 assert.equal(p.flow.sample(point(0,.04,0)),undefined);
 // A pair face cannot jump the fin even when neither centre is in it.
 for(const k of g.faces[0]){
  const a=p.flow.centres[k],b=p.flow.centres[k+1];
  if(a.x<0&&b.x>0)assert.ok(p.g.grid.world(a.clone()).y>1.08);
 }
 assert.ok(g.faces[0].some(k=>p.flow.centres[k].x<0&&p.flow.centres[k+1].x>0));
});
