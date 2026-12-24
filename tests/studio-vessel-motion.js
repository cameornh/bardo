import {vesselRig} from './studio-cavity-fixture.js';
import {heat,conditionLiquid,ventLiquid} from '../src/asset-studio/material-reactions.js';

export async function tank({gas=false,starved=false,ignite=true,refinement}={}){
 const r=await vesselRig();
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const s=r.drop(.021,gas ? .02 : .078);
 r.connect();
 const p=s.pocket;
 const walls=[...r.sim.bodies.values()].map(x=>x.field.sites);
 const wallEnergy=()=>walls.flat().reduce((sum,b)=>sum+b.mass*b.h,0);
 const dt=1/120;
 if(gas){
  p.refinement=refinement;
  const oil=r.w.palette.get('oil');
  if(starved)p.oxygen=0;
  // Initially well-mixed vapour. A single heated wall supplies ignition.
  p.receive(0,.00023,225,300,2e6,undefined,oil);
  p.T=oil.ignitionTemperature-42-45;p.update();
  if(ignite)for(const a of walls[1])heat(a,a.mass*a.material.heatCapacity*(1070-a.t));
 }else{
  for(const {body} of r.sim.bodies.values())body.setBodyType(r.sim.R.RigidBodyType.KinematicVelocityBased,true);
  r.sim.world.timestep=dt;
  r.advance(dt);
 }
 const drive=(x,z=0)=>{
  for(const {body} of r.sim.bodies.values())body.setLinvel({x,y:0,z},true);
  r.sim.world.step();
  s.drop.x+=x*dt;s.drop.z+=z*dt;
  r.advance(dt);
 };
 function boil(joules,preheat=true){
  conditionLiquid(s,p.pressure);
  const m=s.material;
  heat(s,(preheat?s.mass*(s.boilK*m.heatCapacity+m.latentHeat-s.h):0)+joules);
  const kg=ventLiquid(s,r.w.air.at(s.position));
  r.liquids.finish(r.sim,s,kg,dt);
  return kg;
 }
 return {...r,p,s,walls,wallEnergy,drive,boil};
}
