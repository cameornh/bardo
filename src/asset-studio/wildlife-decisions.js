import {CoastalFaunaSim} from './coastal-fauna.js';
import {StimulusField} from './coastal-ai.js';
import {CoastalEcologySim} from './coastal-ecology.js';
import {linkDuneFamilies} from './coastal-dunes.js';
import {linkSeabirds} from './coastal-seabirds.js';
import {linkMollusks} from './coastal-mollusks.js';
import {linkResidentFish} from './coastal-resident-fish.js';
import {createHabitat} from './wildlife-habitat.js';
import {WildlifeState} from './wildlife-state.js';

export class DecisionWorld {
 constructor(packet){
  this.graph=new WildlifeState();
  this.root=this.graph.apply(packet.state);
  const {sim,eco}=this.root;
  Object.setPrototypeOf(sim,CoastalFaunaSim.prototype);
  Object.setPrototypeOf(eco,CoastalEcologySim.prototype);
  Object.setPrototypeOf(sim.stimuli,StimulusField.prototype);
  sim.stimuli._senseOut={};sim.ecology=eco;
  linkSeabirds(eco);linkMollusks(eco);linkResidentFish(eco);linkDuneFamilies(eco,eco);
  this.habitat=createHabitat(packet.seed,packet.climate,packet.material,packet.props);
  this.graph.encode(this.root);
 }
 step(input){
  return advanceDecisionTick(this.root,this.habitat,input,false);
 }
}

export function applyAnimalRipple(sea,event){
 if(!sea||sea.time-event.time>=3)return;
 const ring=sea.ripple(...event.args);
 if(ring)ring.t=event.time;
}

// Replaying an interrupted publication uses the same weather, bed, moving
// bodies and player position that the worker received for that physics tick.
export function advanceDecisionTick({sim,eco},habitat,input,allowExchange){
  const dt=input.dt;
  const {land,sea,physics}=habitat.apply(input,sim,eco);
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(dt,input.climate,input.wind,input.weather);
  sim.stimuli.setPlayer(input.player,dt);
  for(const a of sim.agents){a.prevSimX=a.x;a.prevSimY=a.y;a.prevSimZ=a.z;}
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
  // Recruitment calls sector-owned creation and random-stream closures. The
  // main simulation handles that boundary from the latest committed state.
  if(!allowExchange&&sim._recruitClock+Math.max(0,eco.ecoHours-sim.bioHours)>=.5)throw Error('sector exchange');
  sim.step(dt,land,input.wind,sea,eco,physics,input.weather);
  return ripples;
}
