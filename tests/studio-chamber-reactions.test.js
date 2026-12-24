import assert from 'node:assert/strict';
import test from 'node:test';
import {Quaternion,Vector3} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {heat,react,ventLiquid,conditionLiquid,surfaceState} from '../src/asset-studio/material-reactions.js';
import {OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const sum=(f,q)=>f.grid.cells.reduce((s,k)=>s+q[k],0);
async function chamber(t,yaw=0){
 const r=await vesselRig(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw));
 t.after(()=>r.sim.world.free());
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const sites=Array.from(r.sim.bodies.values(),b=>b.field.sites);
 const walls=()=>sites.flat().reduce((a,s)=>a+s.mass*s.h,0);
 const warm=(j,d)=>{for(const s of sites[j])heat(s,d*s.mass*s.material.heatCapacity);};
 return {...r,warm,sites,walls};
}

test('a wall drives liquid below a separate gas roll and pays for its heat, even after yaw',async t=>{
 for(const yaw of [0,1.23]){
  const {point,drop,warm,walls,connect,advance}=await chamber(t,yaw);
  const s=drop(.05,.078);
  warm(1,85);connect();
  const p=s.pocket,total=()=>walls()+s.mass*s.h+p.energy,start=total();
  for(let i=0;i<196;i++)advance();
  const hot=p.bath.sample(point(-.07,.04,0)),cold=p.bath.sample(point(.061,.04,0));
  assert.ok(hot.temperature>cold.temperature&&hot.velocity.y>5e-5&&cold.velocity.y<0);
  assert.equal(p.bath.sample(point(0,.12,0)),undefined);
  assert.equal(p.flow.sample(point(0,.02,0)),undefined);
  close(total(),start,1e-5);
 }
});

test('a volume of finite water exchanges heat between parcels without inventing buoyancy in zero gravity',async t=>{
 const {drop,sim,connect,advance,point,walls}=await chamber(t);
 const a=drop(.04,.061,-.04),b=drop(.04,.061,.04);
 heat(a,40*a.mass*a.material.heatCapacity);
 sim.world.gravity={x:0,y:0,z:0};
 connect();
 const p=a.pocket,total=()=>walls()+a.mass*a.h+b.mass*b.h+p.energy,E=total();
 for(let i=0;i<40;i++)advance();
 assert.ok(b.t>293.15&&a.t<333.15);
 close(p.bath.sample(point(.05,.02,0)).velocity.length(),0);
 close(total(),E,1e-5);
});

test('hot combustible vapour spends only trapped oxygen, cold or inert vapour cannot burn',async t=>{
 for(const [hot,reactive] of [[true,true],[false,true],[true,false]]){
  const {connect,point,advance,w,drop,solver}=await chamber(t);
  const s=drop(.02,.018);connect();
  const p=s.pocket,b=solver.budget;
  const T=hot?880:330;
  p.receive(0,.0002,225,T,2e6,point(0,.08,0),reactive?w.palette.get('oil'):null);
  const mass=p.mass,E=p.energy+p.chemical,oxygen=p.oxygen;
  for(let i=0;i<90;i++)advance();
  if(hot&&reactive){
   assert.ok(b.combustionJ>10&&p.soot>0&&p.oxygen<oxygen);
   assert.ok(p.pressure>p.ambient);
  }else close(b.combustionJ,0);
  close(p.mass+b.condensedKg,mass,1e-12);
  close(p.energy+p.chemical+b.sootChemicalJ,E+b.heatJ,1e-6);
  close(b.combustionJ,(oxygen-p.oxygen)*OXYGEN_ENERGY,1e-7);
  close(sum(p.flow,p.flow.oxygen),p.oxygen,1e-13);
  close(sum(p.flow,p.flow.fuel),p.fuel,1e-13);
  close(sum(p.flow,p.flow.chemical),p.chemical);
  close(b.intakeOxygenKg+b.exhaustOxygenKg,0);
 }
});

test('boiling a flammable bath conveys its actual material, including its latent energy',async t=>{
 const {connect,drop,w}=await chamber(t);
 const s=drop(.01,.02),oil=w.palette.get('oil');
 s.material=oil;s.bulkWater=0;s.fuel=1;
 connect();
 const p=s.pocket;
 conditionLiquid(s,p.pressure);
 heat(s,s.mass*(s.boilK*oil.heatCapacity+oil.latentHeat+1000-s.h));
 const E=p.energy+s.h*s.mass;
 const kg=ventLiquid(s,w.air.at(s.position));
 assert.ok(kg>0);
 close(kg,p.fuel,1e-12);close(kg*oil.fuelEnergy,p.chemical);
 close(p.energy+(1-s.lost)*s.mass*s.h,E);
});

test('a dry enclosed solid devolatilizes into the chamber even without oxygen and cannot use outdoor air',async t=>{
 for(const starved of [false,true]){
  const {sim,w,box,point,connect,solver,advance}=await chamber(t);
  const fire=w.fire=new FireDynamics(w);
  box(0,.062,0,.037,.012,.026);
  const sites=[...sim.bodies.values()].at(-1).field.sites;
  for(const s of sites){
   s.material=w.palette.get('wood');s.fuel=1;s.water=0;
   heat(s,720*s.mass*s.material.heatCapacity);
  }
  connect();
  const p=solver.at(point(-.05,.1,0)),b=solver.budget;
  if(starved)p.oxygen=0;
  const mass=p.mass,start=p.oxygen;
  for(let i=0;i<180;i++){
   if(i%15===0)for(const s of sites)react(s,w.air,w.air.at(s.position),.125,10,fire);
   advance();
  }
  const consumed=sites.reduce((a,s)=>a+(1-s.fuel)*s.mass,0);
  assert.ok(consumed>0);
  close(p.mass,mass+consumed,1e-11);
  close(start-p.oxygen,b.consumedOxygenKg+fire.totals.oxygenKg,1e-13);
  if(starved){close(b.combustionJ,0);close(p.fuel,consumed);}
  else assert.ok(b.combustionJ>1&&p.oxygen<start);
  for(const c of w.air.cells.values())close(c.smoke+c.oxygenUsed+c.heat+c.vapour,0);
  assert.equal(fire.flux.length,0);
 }
});

test('a small opening passes unburned fuel outward and restores oxygen under reverse pressure',async t=>{
 const r=await vesselRig();
 t.after(()=>r.sim.world.free());
 r.walls(.16);r.plate(.164,0,0,.003);
 const s=r.drop(.02);
 r.connect();
 const p=s.pocket,b=r.solver.budget;
 p.oxygen=0;
 p.receive(0,.0003,225,300,2e6,r.point(0,.15,0),r.w.palette.get('oil'));
 const E=p.chemical;
 for(let i=0;i<18;i++)r.advance();
 assert.ok(b.exhaustFuelJ>0);
 close(p.chemical+b.exhaustFuelJ,E);
 p.T*=.85;p.update();
 for(let i=0;i<25;i++)r.advance();
 assert.ok(p.oxygen>0);
 close(p.oxygen+b.exhaustOxygenKg,b.intakeOxygenKg,1e-12);
 close(p.chemical+b.exhaustFuelJ,E);
 close(b.combustionJ,0);
});

test('a wall exposed to outside air is distinct from a solid wholly inside',async t=>{
 const r=await chamber(t);
 r.box(0,.061,0,.026,.01,.021);
 const fuel=[...r.sim.bodies.values()].at(-1).field.sites;
 for(const s of [...fuel,...r.sites[0]])s.material=r.w.palette.get('wood');
 r.warm(0,120);r.connect();
 for(const s of fuel)assert.ok(r.solver.chamber(s));
 for(const s of r.sites[0])assert.ok(!r.solver.chamber(s));
});

test('partitioning a reacting mixture never refills oxygen or loses the remaining fuel',async t=>{
 const {connect,point,box,drop,advance,w,solver}=await chamber(t);
 const a=drop(.02,.012,-.047),b=drop(.02,.012,.047);
 connect();
 const p=a.pocket;
 p.receive(0,.00013,225,900,2e6,point(-.047,.12,0),w.palette.get('oil'));
 for(let j=0;j<5;j++)advance();
 assert.ok(p.soot>0&&p.chemical>0);
 const budget=solver.budget,mass=p.mass,energy=p.energy+p.chemical,work=budget.workJ,
  heat=budget.heatJ,residue=budget.sootChemicalJ,oxygen=p.oxygen,spent=budget.consumedOxygenKg;
 const total=f=>Array.from(solver.pockets).reduce((s,v)=>s+f(v),0);
 function check(){
  close(mass,total(v=>v.mass),1e-12);
  close(oxygen,total(v=>v.oxygen)+budget.consumedOxygenKg-spent,1e-12);
  close(energy,total(v=>v.energy+v.chemical)+budget.sootChemicalJ-residue+
   budget.workJ-work-(budget.heatJ-heat),1e-6);
 }
 const panel=box(0,.08,0,.006,.08,.08);
 connect();assert.notEqual(a.pocket,b.pocket);
 for(let j=0;j<10;j++)advance();
 check();
 panel.setTranslation(point(.35,.08,0),true);
 connect();assert.equal(a.pocket,b.pocket);
 for(let j=0;j<10;j++)advance();
 check();
});

test('inert solids and loose grains inside a sealed vessel heat the trapped gas without heating outdoor air',async t=>{
 const {connect,point,box,advance,w,solver,sim,liquids}=await chamber(t);
 const fire=w.fire=new FireDynamics(w);
 box(0,.045,0,.027,.01,.02);
 const block=[...sim.bodies.values()].at(-1).field.sites;
 const grain=surfaceState(w.palette.get('stone'),'grain',point(-.056,.067,0),.002,.01);
 for(const s of [...block,grain]){
  s.water=0;
  heat(s,160*s.mass*s.material.heatCapacity);
 }
 connect();
 solver.connect(sim,liquids,[],[...block,grain]);
 const p=solver.at(grain.position);
 const before=block[0].t,T=grain.t,gas=p.T;
 for(const s of [...block,grain])react(s,w.air,w.air.at(s.position),.125,5,fire);
 for(let i=0;i<30;i++)advance();
 assert.ok(block[0].t<before&&grain.t<T&&p.T>gas);
 for(const c of w.air.cells.values())close(c.heat,0);
});
