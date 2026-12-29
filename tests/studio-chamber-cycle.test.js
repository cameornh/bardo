import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {pressureForces} from '../src/asset-studio/chamber-load.js';
import {LooseMatter} from '../src/asset-studio/loose-matter.js';
import {heat,react,surfaceState,ventLiquid,WATER_LATENT} from '../src/asset-studio/material-reactions.js';

const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const sum=(values,f)=>[...values].reduce((a,x)=>a+f(x),0);
const sites=r=>[...r.sim.bodies.values()].flatMap(b=>b.field.sites);
async function rig(t,hz=120){
 const r=await vesselRig();
 t.after(()=>r.sim.world.free());
 r.dt=r.sim.world.timestep=1/hz;
 return r;
}

function guide(r,body,mass,travel,damping=0){
 const {R,world}=r.sim;
 const base=r.sim.bodies.values().next().value.body;
 const zero={x:0,y:0,z:0},axis={...zero,y:1};
 const anchor={...zero,y:body.translation().y-base.translation().y};
 body.setBodyType(R.RigidBodyType.Dynamic,true);
 body.setEnabledRotations(false,false,false,true);
 body.collider(0).setMass(mass);
 body.recomputeMassPropertiesFromColliders();
 body.setLinearDamping(damping);
 world.createImpulseJoint(R.JointData.prismatic(anchor,zero,axis),base,body,true).setLimits(0,travel);
}

// Isolate the gas, liquid, wall and rigid solvers from outdoor weather.
// Only the thermal boundaries are driven. Measure the work separately
// from the actual force on the moving body and its displacement.
function cycle(r,body,water){
 const {solver,sim,liquids,dt,w}=r,b=solver.budget,walls=sites(r);
 const total=()=>sum(solver.pockets,p=>p.energy)+sum([...walls,...water],s=>s.h*s.mass);
 const inventory=()=>sum(walls,s=>s.water)+sum(water,s=>s.mass)+
  sum(solver.pockets,p=>p.steam+sum(p.bubbles,b=>b.water));
 const air=sum(solver.pockets,p=>p.air),mass=inventory(),energy=total();
 let supplied=0,work=0,residual=0;
 const supply=(s,j)=>{supplied+=j;heat(s,j);};
 return {
  boil(s,j){
   liquids.condition(sim,s);
   supply(s,(s.boilK*s.material.heatCapacity+s.material.latentHeat-s.h)*s.mass+j);
   const kg=ventLiquid(s,w.air.at(s.position));
   liquids.finish(sim,s,kg,dt);
   return kg;
  },
  bath(T){
   for(const s of walls)supply(s,(T-s.t)*s.material.heatCapacity*s.mass);
   for(const s of water)supply(s,(T*s.material.heatCapacity+s.material.latentHeat-s.h)*s.mass);
  },
  step(){
   body.resetForces(false);body.resetTorques(false);
   solver.advance(sim,liquids,dt,pressureForces);
   residual=Math.max(residual,Math.abs(total()+b.workJ-energy-supplied));
   near(residual,0,1e-6);
   near(inventory(),mass,1e-12);
   near(sum(solver.pockets,p=>p.air),air,1e-12);
   assert.equal(b.exhaustJ+b.intakeJ,0);
   assert.equal(solver.pockets.size,2);
   const y=body.translation().y;
   sim.world.step();
   work+=body.userForce().y*(body.translation().y-y);
  },
  get work(){return work;},
  get error(){return residual;}
 };
}

test('a wet partition returns steam to the same side, without supplying the other chamber or outdoor air',async t=>{
 const r=await rig(t);
 const {walls,box,connect,solver,point,liquids,advance,w}=r;
 walls(.188);
 const plate=box(0,.094,0,.08,.006,.08);
 box(0,.198,0,.1,.01,.1);
 const cold=liquids.vessels.get(plate.handle).field.sites;
 const warm=s=>heat(s,(350-s.t)*s.material.heatCapacity*s.mass);
 for(const s of sites(r))if(!cold.includes(s))warm(s);
 connect();
 const a=solver.at(point(0,.05,0)),b=solver.at(point(0,.135,0));
 const joules=()=>sum(sites(r),s=>s.h*s.mass)+a.energy+b.energy;
 a.receive(.00009,0,287,340,3.9e6);
 const start=joules();
 for(let i=0;i<100;i++)advance();
 const film=sum(cold,s=>s.water);
 assert.ok(film>5e-6);
 near(sum(a.films.values(),x=>x.kg),film,1e-12);
 near(a.steam+film,.00009,1e-12);
 near(joules(),start,1e-6);
 for(const s of cold){
  const cell=w.air.at(s.position);
  w.air.humidity=0;
  react(s,w.air,cell,.125,10);
  near(cell.water,0,1e-14);
  warm(s);
 }
 const hot=joules();
 for(let i=0;i<80;i++)advance();
 near(b.steam,0,1e-14);
 near(a.steam,.00009,1e-12);
 near(sum(cold,s=>s.water),0,1e-12);
 near(solver.budget.reevaporatedKg,film,1e-12);
 assert.ok(solver.budget.reevaporationJ>film*WATER_LATENT);
 near(joules(),hot,1e-6);
});

test('a damp grain can leave an unchanged chamber and dry into outdoor air exactly once',async t=>{
 const r=await rig(t);
 const {walls,box,connect,solver,sim,point,liquids,advance,w}=r;
 walls(.12);box(0,.13,0,.1,.01,.1);
 const grain=surfaceState(w.palette.get('stone'),'grain',point(0,.06,0),.002,.01);
 for(const s of sites(r))heat(s,60*s.mass*s.material.heatCapacity);
 connect();
 solver.connect(sim,liquids,[],[grain]);
 const p=solver.at(grain.position),grid=p.g.grid;
 p.receive(.00009,0,287,340,3.9e6);
 for(let i=0;i<20;i++)advance();
 const water=grain.water;
 assert.ok(water>0);
 near(grain.condensateKg,water,1e-14);
 grain.position.copy(point(.24,.06,0));
 solver.connect(sim,liquids,[],[grain]);
 assert.equal(p.g.grid,grid);
 near(grain.condensateKg,0,1e-14);
 const cell=w.air.at(grain.position);
 w.air.humidity=0;
 react(grain,w.air,cell,.125,10);
 assert.ok(cell.water>0);
 near(grain.water+cell.water,water,1e-14);
 near(p.steam+water,.00009,1e-12);
});

test('gravity holds a heavy valve shut while the same two heat pulses lift and reseat a lighter plate',async t=>{
 for(const mass of [.035,.35]){
  const r=await rig(t);
  const {walls,box,plate,drop,connect,solver}=r;
  walls(.18);box(0,.19,0,.1,.01,.1);
  plate(.084,0,0,.008);
  const valve=box(0,.091,0,.012,.003,.012);
  const a=drop(.03),b=drop(.14,.002);
  connect();
  const seat=valve.translation().y;
  guide(r,valve,mass,.002,30);
  const run=cycle(r,valve,[a,b]);
  for(let j=0;j<2;j++){
   let open=0,peak=0;
   const initial=b.pocket.air;
   for(let i=0;i<40;i++){
    if(i===10)run.boil(a,320);
    const lift=valve.translation().y-seat;
    run.step();
    const area=sum(solver.pockets,p=>sum(p.g.ports,port=>port.area));
    if(area){
     assert.ok(i>10&&lift>0);
     near(area,4*.016*lift,2e-8);
     open++;
    }
    peak=Math.max(peak,lift);
   }
   near(valve.translation().y,seat,1e-5);
   assert.equal(sum(solver.pockets,p=>p.g.ports.length),0);
   t.diagnostic(JSON.stringify({mass,pulse:j+1,openSteps:open,peak,steam:b.pocket.steam}));
   if(mass===.035){
    assert.ok(peak>.001&&open>0&&open<10);
    assert.ok(b.pocket.air>initial&&b.pocket.steam>0);
   }else{
    assert.ok(a.pocket.pressure>b.pocket.pressure+2000);
    assert.equal(open,0);
    near(b.pocket.air,initial,1e-13);near(b.pocket.steam,0,1e-14);
   }
  }
 }
});

test('two strokes from one steam charge, with condensation, wall reheating, noncondensable air and measured pressure work',async t=>{
 const runs=[];
 for(const hz of [120,240]){
  const r=await rig(t,hz);
  const {walls,plate,box,drop,connect,solver}=r;
  walls(.192);plate(.084,0,0,.006);
  const lid=box(0,.178,0,.08,.01,.08),s=drop(.03);
  connect();
  const seat=lid.translation().y,load=6.4;
  guide(r,lid,load,.02,28);
  const run=cycle(r,lid,[s]),b=solver.budget;
  const charge=run.boil(s,480);
  assert.ok(charge>0);
  const liquid=s.mass,strokes=[];
  function phase(T,n){
   run.bath(T);
   for(let i=0;i<n;i++)run.step();
   near(s.mass,liquid,1e-12);
   near(sum(solver.pockets,p=>p.steam)+b.condensedKg,charge,1e-12);
  }
  phase(283,2*hz);
  near(lid.translation().y,seat,1e-5);
  const startup=run.work;
  const condensing=[];
  for(let j=0;j<2;j++){
   const cold=b.condensedKg,prior=run.work;
   phase(321,hz);
   const lift=lid.translation().y-seat,hot=b.condensedKg,expanded=run.work;
   condensing.push({cold,hot,returnedJ:(cold-hot)*WATER_LATENT});
   assert.ok(lift>.001&&lift<.01&&cold-hot>20e-6);
   near(expanded-prior,load*9.81*lift,.012);
   phase(283,2*hz);
   near(lid.translation().y,seat,1e-5);
   assert.ok(b.condensedKg-hot>20e-6&&run.work<expanded);
   assert.ok(run.work>prior);
   near(b.workJ-b.ambientWorkJ,run.work,1e-5);
   near(b.boundaryJ,run.work,1e-6);
   strokes.push(lift);
  }
  assert.ok(b.condensationJ>0&&b.reevaporationJ>0);
  runs.push(strokes);
  t.diagnostic(JSON.stringify({hz,charge,strokes,condensing,startup,work:run.work,
   boundary:b.boundaryJ,error:run.error}));
 }
 for(let i=0;i<2;i++)near(runs[0][i],runs[1][i],.00005);
});

test('a balanced piston stays put on the live rigid clock and a light piston expands without hitting either stop',async t=>{
 const r=await rig(t);
 const {sim,walls,box,drop,connect,dt}=r;
 walls(.165);
 const lid=box(0,.11,0,.08,.01,.08),s=drop(.03);
 connect();
 const p=s.pocket,seat=lid.translation().y;
 sim.pondSea=null;sim.matter=new LooseMatter();sim.flatFloor=true;sim.wind={speed:0,heading:0};
 for(const record of sim.bodies.values())record.matrix=new Matrix4();
 guide(r,lid,1,.04);
 const fill=pressure=>{
  const ratio=(p.ambient+pressure)/p.pressure;
  p.air*=ratio;p.oxygen*=ratio;p.update();
 };
 fill(9.81/.0256);
 for(let i=0;i<4;i++){
  sim.step(dt);
  near(lid.translation().y,seat,1e-6);
  near(lid.linvel().y,0,1e-5);
 }
 fill(10350);
 for(let i=0;i<10;i++){
  sim.step(dt);
  const lift=lid.translation().y-seat;
  assert.ok(lift>.001&&lift<.02);
 }
});
