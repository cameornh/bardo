import {AIR_OXYGEN,OXYGEN_ENERGY} from './material-air.js';
import {dryAir} from './gas-transport.js';

// Tags on existing gas mass. Spent oxygen stays in the carrier as
// product, and spent fuel stays in the vapour inventory as product/soot.
// The effective gas constants and specific heats are frozen on reaction.
export const oxygenShare=AIR_OXYGEN/dryAir.density;
export const tags=['oxygen','fuel','chemical','onset','soot'];
export const sootYield=.043,activationRange=245,reactionTime=.07;
export const sootOpacity=(kg,h)=>-Math.expm1(-240*kg/(h*h));
export function reactionFraction(K,start,dt){
 const hot=Math.max(0,Math.min(1,(K-start)/activationRange));
 return -Math.expm1(-dt*hot*hot/reactionTime);
}

export function vapourTags(kg,m){
 if(!(kg>0&&m?.fuelEnergy>0&&m.burnRate>0))return;
 return {fuel:kg,chemical:m.fuelEnergy*kg,onset:kg*(m.ignitionTemperature-42)};
}

// Temperature-limited oxidation in a closed volume. The consumption of
// either reactant can stop the front. Cold fuel retains its chemical energy.
export function combust(p,flow,dt,budget){
 p.power=0;
 if(!p.chemical||!p.oxygen)return;
 // A hot boundary can ignite the thin film touching it before the
 // whole cell reaches ignition. Estimate the heated fraction from
 // diffusion depth and exposed area, bounded by the available gas.
 if(flow){
  const h=flow.grid.h,depth=Math.sqrt(2*flow.grid.nu*dt);
  if(flow.film?.length!==flow.energy.length)flow.film=new Float64Array(flow.energy.length);
  flow.film.fill(0);
  for(const {k,s,area} of flow.walls)if(flow.fuel[k]>0)
   flow.film[k]+=area*depth/h**3*reactionFraction(s.t,flow.onset[k]/flow.fuel[k],dt);
 }
 const release=cell=>{
  const {fuel,chemical,oxygen,onset}=cell;
  if(!(chemical>0&&fuel>0&&oxygen>0))return 0;
  const progress=Math.max(reactionFraction(cell.T,onset/fuel,dt),Math.min(1,flow?.film[cell.k]??0));
  const fraction=progress*Math.min(1,oxygen*OXYGEN_ENERGY/(chemical*(1-sootYield)));
  if(!fraction)return 0;
  const mass=fraction*fuel,J=fraction*chemical*(1-sootYield),used=J/OXYGEN_ENERGY;
  budget.reactedKg+=mass;budget.consumedOxygenKg+=used;
  budget.combustionJ+=J;budget.sootChemicalJ+=fraction*chemical*sootYield;
  p.oxygen=Math.max(0,p.oxygen-used);p.fuel=Math.max(0,p.fuel-mass);
  p.chemical=Math.max(0,p.chemical-fraction*chemical);p.onset=Math.max(0,p.onset-fraction*onset);
  p.soot+=mass*sootYield;
  if(flow){
   const k=cell.k;
   if(flow.released)flow.released[k]+=J;
   flow.oxygen[k]=Math.max(0,oxygen-used);flow.fuel[k]*=1-fraction;flow.chemical[k]*=1-fraction;
   flow.onset[k]*=1-fraction;flow.soot[k]+=mass*sootYield;flow.energy[k]+=J;
  }
  return J;
 };
 let J=0;
 if(flow){
  for(const k of flow.grid.cells)if(flow.fuel[k]>0&&flow.oxygen[k]>0){
   J+=release({k,T:flow.temperature(k),fuel:flow.fuel[k],chemical:flow.chemical[k],oxygen:flow.oxygen[k],onset:flow.onset[k]});
  }
 }else J=release(p);
 p.power=J/dt;p.T+=J/p.capacity();
}
