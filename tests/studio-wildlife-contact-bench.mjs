// CPU time, separate from the renderer. Run with node tests/studio-wildlife-contact-bench.mjs.
import {Scene,Vector3,Ray} from 'three';
import {collectHand,pickAnimal} from '../src/asset-studio/island-shore/animal-contact.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';

const seed=2187,land=new Wetland(seed,undefined,null,1,1.65);
const sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
eco.reset(seed,land.climate);
const physics={},wind={speed:2,x:1,z:1};
const props=new CoastalPropsView({scene:new Scene(),uniforms:{},spectralOptics:true,
 islandShore:true,sketchWildlife:true,activePhysics:physics},'');
props.land=land;physics.shore={props};
sim.assignSupport=(...args)=>props.assignSupport(...args);
sim.smallBedWildlife=sim.speciesCare=sim.sketchWildlife=sim.spectralWildlife=sim.habitatTravel=true;
sim.spawn(land,eco);

// Repeat the same reaches over a fixed population. Undo reservations
// after each query so the second pass measures reuse of geometry.
sim.step(.05,land,wind,null,eco,physics);
const cases=sim.agents.filter(a=>a.emerged&&a.alive&&!a.refuge&&a.y>land.height(a.x,a.z)).slice(0,480).map(a=>{
 const p=new Vector3(a.x,a.y,a.z);
 return [p,new Ray(p.clone().add(new Vector3(0,.4,0)),new Vector3(0,-1,0))];
});
console.log('population',sim.agents.length, 'probes',cases.length);
for(const pass of ['first','repeat'])for(const type of ['ray','hand']){
 let hits=0,rows=[];
 for(const [p,ray] of cases){
  const grip=[],t=performance.now();
  if(type==='hand')collectHand(sim,p,.08,grip,null,physics);
  else if(pickAnimal(sim,ray,null,18,physics))hits++;
  rows.push(performance.now()-t);
  if(grip.length)hits++;
  for(const i of grip)i.animal.carried=false;
 }
 rows.sort((a,b)=>a-b);
 console.log(pass,type,hits,'median/p95/worst ms',[.5,.95,1].map(x=>rows[Math.floor(x*(rows.length-1))].toFixed(3)));
}
props.dispose();
