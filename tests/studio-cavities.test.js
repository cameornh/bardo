import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {vesselRig} from './studio-cavity-fixture.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Pools} from '../src/asset-studio/island-shore/pools.js';
import {changed,filled,voids} from '../src/asset-studio/vessel-geometry.js';
import {heat,ventLiquid} from '../src/asset-studio/material-reactions.js';

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const sum=(ps,f)=>[...ps].reduce((x,p)=>x+f(p),0);
const mass=p=>p.mass,energy=p=>p.energy;
const volume=.16*.16*.1;

async function rig(t,rotation){
 const setup=await vesselRig(rotation);
 t.after(()=>setup.sim.world.free());
 return setup;
}

test('stacked cavities share an offset throat, a solid layer anywhere on the path blocks it',async t=>{
 for(const blocked of [false,true]){
  const {box,plate,walls,drop,connect,solver,advance,liquids}=await rig(t);
  walls(.224);box(0,.234,0,.1,.01,.1);
  for(const sign of [-1,0,1])plate(.112+sign*.008,sign*.007,sign*.007);
  if(blocked)box(0,.112,0,.006,.004,.006);
  const lower=drop(.03);
  connect();
  const p=lower.pocket,q=solver.at(new Vector3(0,1.16,0));
  assert.ok(p);
  assert.equal(p.g.leak,0);
  assert.equal(solver.pockets.size,blocked?1:2);
  if(!blocked)assert.ok(q&&p!==q&&!q.members.length);
  p.receive(.00001,.000002,240,385,4e6);
  const before=sum(solver.pockets,energy),kg=sum(solver.pockets,mass),pressure=p.pressure;
  for(let i=0;i<5;i++)advance();
  assert.equal(liquids.exhaustKg,0);
  close(sum(solver.pockets,energy)-solver.budget.heatJ,before,1e-7);
  close(sum(solver.pockets,mass)+solver.budget.condensedKg,kg);
  if(blocked)assert.equal(p.other,.000002);
  else{
   assert.ok(q.steam>0&&q.other>0&&p.pressure<pressure);
   close(q.other+p.other,.000002,1e-12);
   assert.ok(p.pressure>=q.pressure-.01);
  }
 }
});

test('a tilted stepped flask retains its neck, free surface and pressure in its wall frame',async t=>{
 const q=new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),1.16);
 const {walls,plate,drop,box,connect,solver,point,advance}=await rig(t,q);
 walls(.1);
 plate(.104,0,0,.024);
 // A second, smaller aperture at the end of the neck.
 plate(.112,0,0,.004);
 const s=drop(.03);
 connect();
 const p=s.pocket;
 assert.ok(p);
 close(p.g.volume,volume+.008*.048**2,2e-8);
 close(p.g.leak,.008**2);
 close(filled(p.g,p.level),s.mass/1000,1e-9);
 assert.equal(solver.at(point(.06,.08,.06)),p);
 assert.ok(!solver.at(point(.06,.104,.06)));
 const plug=box(0,.112,0,.004,.004,.004);
 connect();assert.equal(p.g.leak,0);
 p.receive(.000001,0,287,380,4e6);
 const kg=p.air;
 advance();close(p.air,kg);
 plug.setTranslation(point(.4,.112,0),true);
 connect();advance();
 assert.ok(p.g.leak>0&&p.air<kg);
});

test('a porous path leaks in proportion to permeability and a backing plate seals it',async t=>{
 const lost=[];
 for(const [k,back] of [[0,false],[1e-12,false],[2e-12,false],[2e-12,true]]){
  const {walls,plate,drop,box,connect,advance,solver}=await rig(t);
  walls(.1);plate(.104);
  box(0,.104,0,.006,.004,.006,{porosity:.8,permeability:k});
  if(back)box(0,.112,0,.012,.004,.012);
  const s=drop(.03);connect();
  const p=s.pocket;
  assert.ok(p);assert.equal(p.g.leak,0);
  p.receive(.000025,0,287,380,4e6);
  const before=p.energy;
  advance();
  close(p.energy+solver.budget.exhaustJ-solver.budget.heatJ,before,1e-7);
  lost.push(solver.budget.exhaustAirKg);
 }
 assert.ok(lost[1]>0);
 close(lost[0],0,1e-16);close(lost[2]/lost[1],2);close(lost[3],0,1e-16);
});

test('inserting, moving and removing a divider preserves mixture and accounts for pressure work',async t=>{
 const {walls,box,drop,connect,solver,point}=await rig(t);
 walls(.224);box(0,.234,0,.1,.01,.1);
 const a=drop(.03),b=drop(.15,.032);
 connect();
 const p=a.pocket;
 assert.ok(p&&p===b.pocket);
 p.receive(.00003,.00002,215,410,4e6);
 const E=p.energy,m=p.mass,v=p.V;
 const panel=box(0,.112,0,.08,.012,.08);
 const check=()=>{
  close(sum(solver.pockets,energy)+solver.budget.workJ,E,1e-7);
  close(sum(solver.pockets,mass),m,1e-12);
  close(sum(solver.pockets,p=>p.steam),.00003,1e-12);
  close(sum(solver.pockets,p=>p.otherRT),.00002*215,1e-12);
 };
 connect();check();
 assert.ok(a.pocket&&b.pocket&&a.pocket!==b.pocket);
 assert.ok(solver.budget.workJ<0);
 close(a.pocket.pressure,b.pocket.pressure,.01);
 close(a.pocket.V+b.pocket.V,v-.024*.16**2);
 const before=a.pocket.pressure;
 panel.setTranslation(point(0,.09,0),true);connect();check();
 assert.ok(a.pocket.pressure>before&&b.pocket.pressure<before);
 panel.setTranslation(point(.4,.09,0),true);connect();check();
 assert.equal(a.pocket,b.pocket);close(a.pocket.V,v);
});

test('submerged opening transports liquid water with its heat and volume between levels',async t=>{
 const {walls,box,plate,drop,connect,solver,advance,sea}=await rig(t);
 walls(.208);box(0,.218,0,.1,.01,.1);
 plate(.104,.02);
 const lower=drop(.03),upper=drop(.14,.032);
 heat(upper,upper.mass*4184*18);
 connect();
 const a=lower.pocket,b=upper.pocket;
 assert.ok(a&&b&&a!==b);
 const m=lower.mass+upper.mass,h=lower.mass*lower.h+upper.mass*upper.h;
 const wallsJ=()=>sum(solver.grids[0].entries,e=>sum(e.record.field.sites,s=>s.mass*s.h));
 const before=lower.mass,E=a.energy+b.energy,H=wallsJ();
 advance();
 assert.ok(lower.mass>before&&upper.mass<m-before);
 close(lower.mass+upper.mass,m,1e-12);
 close(sea.drops.reduce((s,d)=>s+4*Math.PI/3*d.r**3,0),m/1000,1e-12);
 close(a.energy+b.energy+solver.budget.workJ-solver.budget.heatJ,E,1e-7);
 close(lower.mass*lower.h+upper.mass*upper.h+wallsJ()-H+solver.budget.heatJ,h,1e-5);
 assert.ok(a.level<b.level);
});

test('stacked sealed water stays separate from a higher outdoor pool in the ocean step',async t=>{
 const {sim,walls,box,drop,connect,solver,sea:dummy}=await rig(t);
 const sea=sim.pondSea=new WindSea();
 sea.seaLevel=1.3;
 sea.pools=new Pools(sea,()=>.92);
 walls(.224);box(0,.234,0,.1,.01,.1);box(0,.112,0,.08,.012,.08);
 const a=drop(.04),b=drop(.16,.027);
 sea.drops.push(...dummy.drops);
 for(const d of sea.drops)d.poolVolume=4*Math.PI/3*d.r**3;
 sea.pools.transit=sum(sea.drops,d=>d.poolVolume);
 const v=sea.pools.transit;
 connect();
 assert.equal(solver.pockets.size,2);
 assert.ok(a.pocket.level<b.pocket.level);
 close(sea.pools.surfaceAt(a.position),a.pocket.level);
 close(sea.pools.surfaceAt(b.position),b.pocket.level);
 assert.ok(!sea.pools.lift(a.position,.02));
 sea.advance(1/120);
 assert.equal(sea.drops.length,2);close(sea.pools.transit,v);
 const d=sea.drops[0];d.x=.4;
 sea.advance(1/120);
 assert.equal(sea.drops.length,1);
 close(sea.pools.returned,a.mass/1000);
 close(sea.pools.transit+sea.pools.returned,v);
});

test('an immersed aperture draws a finite volume from the open pool, with no simultaneous gas leak',async t=>{
 const {walls,plate,drop,connect,advance,solver,sea}=await rig(t);
 sea.openHeight=sea.height=()=>1.15;
 sea.pools=new Pools(sea,()=>.95);
 sea.pools.activate(0,0);
 walls(.1);plate(.104);
 const s=drop(.04);
 connect();
 const p=s.pocket;
 assert.ok(p.g.leak>0);
 const v=sea.pools.volume(),V=p.V,air=p.air;
 advance();
 const taken=v-sea.pools.volume();
 assert.ok(taken>0);
 close(air,p.air);close(V-p.V,taken,1e-12);
 close(sea.pools.transit,taken,1e-12);
 close(solver.budget.liquidInKg,1000*taken,1e-12);
 close(solver.budget.liquidInJ,1000*taken*p.members[1].h,1e-7);
 close(sea.pools.volume()+sea.pools.transit,sea.pools.initial);
 assert.equal(solver.budget.exhaustJ,0);
 assert.equal(sea.drops.length,2);
 assert.ok(p.members.every(s=>solver.at(s.position)===p));
});

test('water enters an initially dry submerged chamber and sufficient excess pressure vents through the water',async t=>{
 const {walls,plate,connect,advance,solver,sea,point}=await rig(t);
 sea.openHeight=sea.height=()=>1.16;
 sea.pools=new Pools(sea,()=>.95);
 sea.pools.activate(0,0);
 walls(.10);plate(.104);
 connect();
 const p=solver.at(point(0,.04,0));
 assert.ok(p&&!p.fill);
 advance();assert.ok(p.fill>0);assert.equal(sea.drops.length,1);
 const water=p.fill;
 p.receive(.00004,0,287,380,4e6);
 advance();
 assert.ok(solver.budget.exhaustAirKg>0);
 close(p.fill,water,1e-12);
});

test('a partial stroke can reuse clearance without masking a later leak, even beside unrelated clutter',async t=>{
 const {walls,box,drop,point,solver,connect,advance,sim}=await rig(t);
 walls(.10);
 const lid=box(0,.106,0,.1,.01,.1);
 const a=drop(.03);
 for(let i=0;i<60;i++)box(.5+i*.015,.05,.02,.002,.003,.007);
 connect();
 const p=a.pocket;
 assert.ok(p&&!p.g.leak);
 const label=p.g.grid.label,initial=p.V;
 lid.setTranslation(point(0,.10601,0),true);sim.world.step();advance();
 assert.equal(p.g.grid.label,label);
 assert.ok(p.V>initial);
 lid.setTranslation(point(0,.1104,0),true);sim.world.step();advance();
 assert.notEqual(p.g.grid.label,label);
 close(p.g.leak,4*.16*.0004,1e-7);
 assert.equal(solver.pockets.size,1);
});

test('heating, venting and condensing balance the source, wall, vapor and exhaust energies',async t=>{
 const {walls,plate,drop,connect,solver,advance,liquids,w,sim}=await rig(t);
 walls(.1);plate(.104,0,0,.0015);
 const s=drop(.03);
 connect();
 liquids.condition(sim,s);
 const p=s.pocket,b=solver.budget;
 const total=()=>p.energy+s.mass*s.h+sum(sim.bodies.values(),r=>sum(r.field.sites,s=>s.h*s.mass))
  +b.exhaustJ-b.intakeJ+b.workJ;
 const E=total(),m=s.mass;
 const supplied=(s.boilK-s.t)*4184*s.mass+500;
 heat(s,supplied);
 for(let i=0;i<120;i++){
  const kg=ventLiquid(s,w.air.at(s.position));
  liquids.finish(sim,s,kg,1/120);advance();
 }
 assert.ok(b.condensedKg>0&&liquids.exhaustKg>0);
 close(total(),E+supplied,1e-5);
 close(s.mass+p.steam+b.condensedKg+liquids.exhaustKg,m,1e-12);
});

test('a stationary seal responds to changed permeability without moving the plug',async t=>{
 const {walls,plate,box,drop,connect,advance,liquids,solver}=await rig(t);
 walls(.1);plate(.104);
 const plug=box(0,.104,0,.006,.004,.006,{porosity:.8,permeability:0});
 const s=drop(.03);connect();
 const p=s.pocket;
 p.receive(.00004,0,287,380,4e6);
 advance();close(solver.budget.exhaustAirKg,0);
 const sites=liquids.vessels.get(plug.handle).field.sites;
 for(const s of sites)s.material.permeability=1e-11;
 advance();assert.ok(solver.budget.exhaustAirKg>0);
 const remaining=p.air;
 for(const s of sites)s.material.permeability=0;
 advance();close(p.air,remaining,1e-12);
});

test('carrying a compound reuses only local cavity geometry and refreshes force points and water levels',async t=>{
 const {sim}=await rig(t);
 const {R,world}=sim;
 const body=world.createRigidBody(R.RigidBodyDesc.fixed());
 const record={body},entries=[];
 const wall=(x,y,z,a,b,c)=>{
  const desc=R.ColliderDesc.cuboid(a,b,c).setTranslation(x,y,z);
  entries.push({c:world.createCollider(desc,body),record});
 };
 for(const sign of [-1,1]){
  wall(sign*.09,0,0,.01,.05,.1);
  wall(0,0,sign*.09,.08,.05,.01);
  wall(0,sign*.06,0,.1,.01,.1);
 }
 world.step();
 const old=voids(sim,entries),g=old.at(new Vector3());
 close(g.volume,volume);
 const pos=new Vector3(5,2,-1);
 const q=new Quaternion().setFromAxisAngle(new Vector3(1,3,2).normalize(),.87);
 body.setTranslation(pos,true);body.setRotation(q,true);
 world.step();
 assert.ok(changed(old));
 const next=voids(sim,entries,old),moved=next.at(pos),direct=voids(sim,entries).at(pos);
 assert.equal(next.label,old.label);
 assert.ok(!changed(next));
 close(moved.volume,volume);
 close(moved.volume,direct.volume,1e-6);
 close(moved.center.distanceTo(pos),0,1e-6);
 close(filled(moved,2.02),filled(direct,2.02),1e-6);
 close(g.center.length(),0);
 assert.equal(moved.faces.length,6);
 for(const face of moved.faces){
  const expected=g.faces.find(f=>f.normal.clone().applyQuaternion(q).dot(face.normal)>.99999);
  close(expected.area,face.area);
  close(expected.point.clone().applyQuaternion(q).add(pos).distanceTo(face.point),0,1e-6);
 }
 entries.at(-1).c.setTranslationWrtParent(new Vector3(0,.07,0));
 world.step();
 assert.ok(changed(next));
 const lifted=voids(sim,entries,next);
 assert.notEqual(lifted.cuts,next.cuts);
 entries[0].c.setHalfExtents(new Vector3(.015,.05,.1));
 assert.ok(changed(lifted));
 assert.notEqual(voids(sim,entries,lifted).cuts,lifted.cuts);
});
