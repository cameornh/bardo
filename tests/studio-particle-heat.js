import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {AIR_OXYGEN} from '../src/asset-studio/material-air.js';
import {contactSkin,depositHeat} from '../src/asset-studio/particle-heat.js';
import {react} from '../src/asset-studio/material-reactions.js';

const library=seedLibrary();
installCoastalMaterials(library,true);
export const wood=library.materials.find(m=>m.id==='driftwood');
export const fibre={...wood,id:'test-fibre',name:'Unregistered fibre'};
export const defaults={energy:.0065,footprint:4e-8,seconds:.08,thin:.00015,moisture:.04,wet:.38};

// Use the same mass and material on every run. Exposed area is the
// lateral area of the twig or the total area of the faces of the shavings.
export function sample({material=wood,depth=defaults.thin,water=defaults.moisture,oxygen=1,
 energy=defaults.energy,seconds=defaults.seconds,footprint=defaults.footprint,mass=.005,steps=32}={}){
 const w=new MaterialWorld([material]);
 w.lightning=new LightningHeat({});
 const fire=w.fire=new FireDynamics(w);
 const sim={materialWorld:w,wind:{speed:1,heading:0},time:0,matter:{groundHeight:()=>0}};
 const area=mass/(material.density*depth);
 const s=fire.admit({key:'sample',material,mass,area,position:new Vector3(.5,.2,.5),r:Math.sqrt(area/Math.PI)});
 s.water=mass*water;
 const skin=contactSkin(s,footprint,seconds);
 depositHeat(s,energy,footprint,seconds);
 let peakW=0,firstW=0;
 for(let i=0;i<steps;i++){
  const dt=.125;
  sim.time+=dt;
  const cell=w.air.at(s.position);
  // Fixed external atmosphere. No incoming fuel, liquid or heat pulse.
  cell.oxygenUsed=AIR_OXYGEN*(1-oxygen);
  fire.prepare(sim);
  react(s,w.air,cell,dt,sim.wind.speed,fire);
  fire.transfer(sim,[s],dt);
  if(!i)firstW=s.flameW;
  peakW=Math.max(peakW,s.flameW);
 }
 return {skin,peakW,firstW,site:s,totals:fire.totals};
}

export function trials(p=defaults){
 const thin={...p,water:p.moisture,depth:p.thin};
 return [
  ['Intact twig',sample({...thin,depth:.003})],
  ['Shavings',sample(thin)],
  ['Wet shavings',sample({...thin,water:p.wet})],
  ['Unregistered fibre',sample({...thin,material:fibre})],
  ['Shavings without oxygen',sample({...thin,oxygen:0})],
 ];
}
