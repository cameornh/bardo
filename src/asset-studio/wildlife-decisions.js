import {CoastalFaunaSim,resolveEffectiveLand} from './coastal-fauna.js';
import {alertNeighbors} from './island-shore/handling-memory.js';
import {StimulusField} from './coastal-ai.js';
import {bindReef} from './island-shore/reef-feeding.js';
import {CoastalEcologySim} from './coastal-ecology.js';
import {linkDuneFamilies} from './coastal-dunes.js';
import {linkSeabirds} from './coastal-seabirds.js';
import {linkMollusks} from './coastal-mollusks.js';
import {linkResidentFish} from './coastal-resident-fish.js';
import {createHabitat} from './wildlife-habitat.js';
import {WildlifeState} from './wildlife-state.js';

export class DecisionWorld {
 constructor(packet,graph=new WildlifeState()){
  this.graph=graph;
  this.root=this.graph.apply(packet.state);
  const {sim,eco}=this.root;
  Object.setPrototypeOf(sim,CoastalFaunaSim.prototype);
  Object.setPrototypeOf(eco,CoastalEcologySim.prototype);
  Object.setPrototypeOf(sim.stimuli,StimulusField.prototype);
  sim.stimuli._senseOut={};sim.ecology=eco;
  linkSeabirds(eco);linkMollusks(eco);linkResidentFish(eco);linkDuneFamilies(eco,eco);
  this.habitat=createHabitat(packet.seed,packet.climate,packet.material,packet.props,packet.coastVersion,packet.barrierRunup);
  sim.bindSectorRecruitment(this.habitat.land);
  this.habitat.bindPlanting(sim,packet.props);
  this.graph.encode(this.root);
 }
 step(input,loads){
  return advanceDecisionTick(this.root,this.habitat,input,loads);
 }
}

export function applyAnimalRipple(sea,event){
 if(!sea||sea.time-event.time>=3)return;
 const ring=sea.ripple(...event.args);
 if(ring)ring.t=event.time;
}

// The same event is applied at the same point in worker and replay ticks.
export function applyDisturbances({sim,eco},events){
 for(const {args,medium,grab} of events){
  if(grab){alertNeighbors(sim,grab,grab.radius,grab.caught);continue;}
  if(medium)eco.recordDisturbance(medium,args[4]);
  sim.stimuli.emit(...args);
 }
}

// Replaying an interrupted publication uses the same weather, bed, moving
// bodies and player position that the worker received for that physics tick.
export function advanceDecisionTick({sim,eco},habitat,input,loads=[]){
  const dt=input.dt;
  const {land,sea,physics}=habitat.apply(input,sim,eco);
  if(physics?.islandClock)physics.islandClock.wildlifeStride=Math.round(dt*120);
  if(input.disturbances)applyDisturbances({sim,eco},input.disturbances);
  bindReef(eco,land);
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(dt,input.climate,input.wind,input.weather);
  sim.stimuli.setPlayer(input.player,dt,input.aim);
  for(const a of sim.agents){a.prevSimX=a.x;a.prevSimY=a.y;a.prevSimZ=a.z;}
  if(input.stream){
   const localLand=sim._proxyBase===land&&sim._proxySand===physics?.sandTerrain
    ?sim._proxyLand:resolveEffectiveLand(land,physics);
   sim.ensureSectorsAround(input.stream.x,input.stream.z,localLand,physics);
  }
  const ripples=[];
  if(sea){
   const ripple=Object.getPrototypeOf(sea).ripple;
   // A queued water frame can predate the latest publication. Keep any
   // intervening animal splashes at their original time on that frame.
   sea.ripple=ripple;sea.ripples=sea.ripples.slice();
   habitat.ripples=(habitat.ripples??[]).filter(e=>e.tick>input.heardThrough&&sea.time-e.time<3);
   for(const event of habitat.ripples)applyAnimalRipple(sea,event);
   sea.ripple=(...args)=>{
    const ring=ripple.apply(sea,args);
    if(ring){
     const event={args,time:sea.time,tick:input.tick};
     ripples.push(event);habitat.ripples.push(event);
     if(habitat.ripples.length>12)habitat.ripples.shift();
    }
    return ring;
   };
  }
  const first=loads?.length;
  if(physics&&loads){
   physics.animalLoads=loads;
   physics.pendingWater=habitat.pendingWater=(habitat.pendingWater??[]).filter(p=>p.tick>input.heardThrough);
  }
  sim.step(dt,land,input.wind,sea,eco,physics,input.weather);
  if(physics&&loads)for(let i=first;i<loads.length;i++)if(loads[i].water){
   loads[i].tick=input.tick;habitat.pendingWater.push(loads[i]);
  }
  return ripples;
}
