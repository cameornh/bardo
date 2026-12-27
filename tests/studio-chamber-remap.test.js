import assert from 'node:assert/strict';
import test from 'node:test';
import {Quaternion,Vector3} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {heat} from '../src/asset-studio/material-reactions.js';
import {chamberFlow} from '../src/asset-studio/chamber-flow.js';
import {possibleChamber,voids} from '../src/asset-studio/vessel-geometry.js';

const near=(a,b,e=1e-11)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);
const rotation=a=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a);
const sum=(list,f)=>Array.from(list).reduce((s,x)=>s+f(x),0);

test('a rolling layer has an escape direction independent of wall frame, spacing or scale',()=>{
 const normal=new Vector3(1,3,-2).normalize();
 for(const angle of [0,.37,1.17,2.8])for(const scale of [.25,1,3]){
  const row=[];
  for(let i=0;i<16;i++){
   const center=new Vector3(.36*(i%8),.008*Math.sin(i),.36*(i>>3))
    .multiplyScalar(scale).applyAxisAngle(normal,angle);
   const radius=.144*scale;
   row.push({center,radius,bounds:center.toArray().map(x=>[x-radius,x+radius])});
  }
  assert.equal(possibleChamber(row),false);
  assert.equal(possibleChamber(row.reverse()),false);
 }
});

test('the screen retains a cavity inside six rounded walls and tests the full axes of capsules',async t=>{
 const {sim,point}=await vesselRig();
 t.after(()=>sim.world.free());
 const {R,world}=sim,entries=[];
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
  const p=point(0,0,0).add(new Vector3().setComponent(i,sign*.1));
  const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...p.toArray()));
  const c=world.createCollider(R.ColliderDesc.ball(.086),body),record={body};
  entries.push({c,record});
 }
 world.step();
 const g=voids(sim,entries,null,true),reference=voids(sim,entries);
 const centre=point(0,0,0);
 assert.ok(g.at(centre).volume>0);
 near(g.at(centre).volume,reference.at(centre).volume);
 assert.equal(g.at(centre).leak,0);
 // Four overlapping shafts. The cheap screen must defer to the
 // full grid when only their midpoints lie in the plane.
 const rods=vertical=>Array.from({length:4},(_,i)=>{
  const axis=new Vector3(+!vertical,+vertical,0),height=.12,radius=.02;
  const center=new Vector3((i%2)*.02,0,(i>>1)*.02);
  const bounds=center.toArray().map((x,k)=>{
   const h=radius+axis.getComponent(k)*height;
   return [x-h,x+h];
  });
  return {center,axis,height,radius,bounds};
 });
 assert.equal(possibleChamber(rods(false)),false);
 assert.equal(possibleChamber(rods(true)),true);
});

async function vessel(t,angle=0){
 const r=await vesselRig(rotation(angle));
 t.after(()=>r.sim.world.free());
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const hot=[...r.sim.bodies.values()][1].field.sites;
 for(const s of hot)heat(s,s.mass*s.material.heatCapacity*140);
 return r;
}

function inventory(solver){
 const ps=solver.pockets,b=solver.budget;
 return {
  mass:sum(ps,p=>p.mass)+b.condensedKg,
  oxygen:sum(ps,p=>p.oxygen)+b.consumedOxygenKg,
  fuel:sum(ps,p=>p.fuel)+b.reactedKg,
  steam:sum(ps,p=>p.steam)+b.condensedKg,
  energy:sum(ps,p=>p.energy+p.chemical)+b.workJ-b.heatJ+b.sootChemicalJ
 };
}

function check(solver,before){
 const after=inventory(solver);
 for(const k in before)near(after[k],before[k],k==='energy'?1e-7:1e-12);
 for(const p of solver.pockets){
  const f=p.flow;
  assert.equal(f.region,p.g);
  for(const key of ['air','steam','other','oxygen','chemical','fuel','soot','onset'])
   near(sum(f.grid.cells,k=>f[key][k]),p[key],1e-9);
  near(sum(f.grid.cells,k=>f.energy[k]),p.T*p.capacity(),1e-8);
  for(const k of f.grid.cells)assert.ok(f.capacity(k)>0&&Number.isFinite(f.temperature(k)));
 }
}

function circulation(solver){
 return sum(solver.pockets,p=>{
  const q=p.flow.grid;
  let energy=0;
  for(let a=0;a<3;a++){
   for(const k of q.faces[a])energy+=q.v[a][k]**2;
   for(const k of q.cells){
    if(!q.fluid[k+q.stride[a]])near(q.v[a][k],0);
    if(!q.fluid[k-q.stride[a]])near(q.v[a][k-q.stride[a]],0);
   }
  }
  return energy*p.V/q.cells.length;
 });
}

test('a sealed divider keeps vapour, fuel, oxygen and heat local through repeated splitting and reunion',async t=>{
 for(const yaw of [0,1.13]){
  const {box,point,solver,connect,advance,w}=await vessel(t,yaw);
  connect();
  const a=point(-.067,.127,.011),b=point(.067,.127,.011),p=solver.at(a);
  for(let j=0;j<80;j++)advance();
  p.receive(.00001,.00003,225,380,2e6,a,w.palette.get('oil'));
  const before=inventory(solver);
  const wall=box(0,.08,0,.005,.08,.08);
  for(let i=0;i<3;i++){
   const roll=circulation(solver);
   wall.setTranslation(point(.007*i,.08,0),true);
   connect();
   assert.equal(solver.pockets.size,2);
   const left=solver.at(a),right=solver.at(b);
   assert.ok(left.T>right.T+3);
   if(i===0){
    near(left.other,.00003);near(right.other,0);near(right.steam,0);
    near(right.chemical,0);near(right.otherRef,0);near(left.otherRT,225*.00003);
   }
   // Diffusion can reach the far side during each intervening open step.
   assert.ok(right.other<left.other*.001&&right.chemical<left.chemical*.001);
   const split=circulation(solver);
   assert.ok(split>0&&split<=roll+1e-14);
   check(solver,before);
   advance();check(solver,before);
   const separated=circulation(solver);
   wall.setTranslation(point(.32,.08,0),true);
   connect();
   assert.equal(solver.pockets.size,1);
   check(solver,before);
   const joined=circulation(solver);
   assert.ok(joined>0&&joined<=separated+1e-14);
   const {flow}=solver.at(a);
   const hot=flow.sample(a),cold=flow.sample(b);
   assert.ok(hot.temperature>cold.temperature+10);
   assert.ok(hot.fuelFraction>.01&&cold.fuelFraction<1e-8);
   advance();check(solver,before);
  }
 }
});

test('opening two compartments before their first flow step keeps each bulk inventory local',async t=>{
 const {sim,point,solver,box,connect}=await vessel(t);
 // The floor reaches both rooms. Discover them without taking a heat step.
 const floor=[...sim.bodies.values()][0];
 for(const s of floor.field.sites)heat(s,s.mass*s.material.heatCapacity*20);
 const panel=box(.01,.08,0,.005,.08,.08);
 const a=point(-.06,.08,0),b=point(.06,.08,0);
 connect();
 assert.equal(solver.pockets.size,2);
 const left=solver.at(a),right=solver.at(b);
 left.receive(.00003,0,287,350,3e6);
 assert.ok(!left.flow&&!right.flow);
 const before=inventory(solver);
 panel.setTranslation(point(.32,.08,0),true);
 connect();
 assert.equal(solver.pockets.size,1);
 const {flow}=solver.at(a);
 assert.ok(flow.sample(a).steamFraction>0);
 near(flow.sample(b).steamFraction,0);
 check(solver,before);
});

test('three unequal compartments split a uniform gas in proportion to actual free volume',async t=>{
 const {point,solver,box,connect}=await vessel(t);
 connect();
 const p=solver.at(point(0,.05,0));
 p.receive(.00001,.00002,225,345,2e6);
 chamberFlow(p);
 const before=inventory(solver);
 box(-.049,.08,0,.002,.08,.08);
 box(.018,.08,0,.004,.08,.08);
 connect();
 assert.equal(solver.pockets.size,3);
 check(solver,before);
 const first=[...solver.pockets][0];
 for(const q of solver.pockets){
  near(q.pressure,first.pressure,1e-6);
  near(q.steam/q.mass,before.steam/before.mass);
 }
 near(circulation(solver),0);
});

test('a change in flow resolution under a moving lid preserves a local vapour patch',async t=>{
 const {sim,point,solver,connect,walls,box,drop}=await vesselRig();
 t.after(()=>sim.world.free());
 walls(.21);
 const lid=box(0,.1602,0,.1,.01,.1);
 const s=drop(.02,.012);
 connect();
 const a=point(-.067,.049,.01),b=point(.067,.049,.01);
 s.pocket.receive(.00002,0,287,395,3e6,a);
 const before=inventory(solver),height=s.pocket.flow.grid.shape[1],label=s.pocket.g.grid.label;
 lid.setTranslation(point(0,.1598,0),true);
 connect();
 const {flow}=s.pocket;
 assert.equal(s.pocket.g.grid.label,label);
 assert.notEqual(flow.grid.shape[1],height);
 assert.ok(flow.sample(a).steamFraction>.1);
 near(flow.sample(b).steamFraction,0);
 check(solver,before);
});

test('editing a lid before the rigid step accounts for the stroke once, without a one-frame lag',async t=>{
 const r=await vesselRig();
 t.after(()=>r.sim.world.free());
 r.walls(.16);
 const lid=r.box(0,.17,0,.1,.01,.1);
 const d=r.drop(.03,.01);
 r.connect();
 const p=d.pocket,V=p.V,pressure=p.pressure,b=r.solver.budget;
 const start=lid.translation();
 lid.setTranslation(r.point(0,.164,0),true);
 r.advance();
 near(V-p.V,.16**2*.006,4e-9);
 assert.ok(b.workJ<0&&p.pressure>pressure);
 const compressed=b.workJ;
 r.sim.world.step();r.advance();
 near(b.workJ,compressed);
 lid.setTranslation(start,true);
 r.advance();
 near(p.V,V);
 assert.ok(b.workJ>compressed);
});

test('a split and reunion retain the heated liquid boundary layer and parcel enthalpy',async t=>{
 const {point,solver,drop,advance,connect,box}=await vessel(t,.8);
 const a=drop(.035,.061,-.04),b=drop(.035,.061,.04);
 connect();
 for(let i=0;i<140;i++)advance();
 const panel=box(0,.08,0,.003,.08,.08);
 const hot=point(-.07,.03,0),middle=point(-.03,.03,0);
 for(const x of [0,.32]){
  panel.setTranslation(point(x,.08,0),true);
  const enthalpy=a.h*a.mass+b.h*b.mass;
  connect();
  near(a.h*a.mass+b.h*b.mass,enthalpy,1e-8);
  assert.equal(solver.pockets.size,x?1:2);
  const bath=solver.at(hot).bath;
  assert.ok(bath.sample(hot).temperature>bath.sample(middle).temperature);
  advance();
  assert.ok(bath.sample(hot).temperature>bath.sample(middle).temperature);
 }
});
