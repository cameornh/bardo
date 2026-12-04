// Normalized tissue equivalents on the accelerated shore clock. The protected
// reserve is bookkeeping only. No recruitment without surviving consumers.
import {reserve} from './coastal-food.js';
const floor=reserve('beachHoppers');
export const strandMouths={beachHoppers:18,ghostCrabs:6,moleCrabs:18,shorebirds:2.2};
export const hopperYield=.55,feedingCost=.15;

export function startHoppers(eco){
 return {opening:eco.guilds.beachHoppers-floor,wrack:0,observedFood:0,scavenged:0,
  waste:0,respiration:0,mortality:0,background:{},observed:{},exports:0};
}

export function hopperRates(N,tf,feeding,catches){
 const stock=Math.max(0,N.beachHoppers-floor);
 const waste=(1-hopperYield-feedingCost)*feeding;
 const respiration=feedingCost*feeding+.012*tf*stock;
 const mortality=.072*stock*stock;
 // The shared prey loop subtracts catches once after all guild rates are known.
 return {feeding,catches,assimilation:hopperYield*feeding,waste,respiration,mortality,growth:feeding-waste-respiration-mortality};
}

export function settleHoppers(eco,h,q){
 const b=eco.hopperBudget;
 b.wrack+=h*q.feeding;
 b.waste+=h*q.waste;
 b.respiration+=h*q.respiration;
 b.mortality+=h*q.mortality;
 for(const k in q.catches)b.background[k]=(b.background[k]??0)+h*q.catches[k];
}

export function hopperBalance(eco){
 const b=eco.hopperBudget;
 let remaining=b.opening+b.wrack+b.observedFood+(b.scavenged??0)+(b.backgroundScavenged??0)-b.waste-b.respiration-b.mortality-b.exports;
 for(const meals of [b.background,b.observed])for(const k in meals)remaining-=meals[k];
 return eco.guilds.beachHoppers-floor-remaining;
}
