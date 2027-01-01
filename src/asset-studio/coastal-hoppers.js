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
 return {feeding,meals:{wrack:feeding},yield:hopperYield,feedingCost,catches,assimilation:hopperYield*feeding,waste,respiration,mortality,growth:feeding-waste-respiration-mortality};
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

// Reach above sand, probing depth below the animal's crown, maximum
// wading depth and horizontal strike range, in metres (model estimates).
// A fifth measurement gives the body length at which reach was estimated.
const reach={
 tigerBeetles:[.014,0,.002,.15],
 racerunners:[.045,0,.005,.25],
 ghostCrabs:[.08,.005,.025,.26],
 ruddyTurnstones:[.035,0,.03825,.205,.225],
 semipalmatedPlovers:[.026,.002,.03168,.16,.176],
 snowyPlovers:[.026,.003,.033,.15,.158],
 wilsonsPlovers:[.04,.008,.052,.18,.18],
 shorebirds:[.055,.014,.016,.24],
 laughingGulls:[.12,.002,.09,.55],
};

function reachScale(hunter,limits){
 const reference=limits[4];
 return reference?(hunter.len??reference)*(hunter.sizeScale??1)/reference:1;
}

export function hopperAccessible(hunter,prey,waterDepth){
 const limits=reach[hunter.guild];
 if(!limits)return false;
 const [jump,probe,wade]=limits,scale=reachScale(hunter,limits);
 if(prey.state==='burrowed' && !probe)return false;
 const crown=1.3*(prey.height||.008)*(prey.sizeScale??1);
 return (prey.airY??0)<=jump*scale && (prey.burrowDepth??0)<=crown+probe*scale &&
  !(waterDepth>wade*scale);
}

// Hidden animals leave the visible fauna set. A probing bill or digging
// claw can still find a shallow refuge, subject to the same reach test.
export function probingHopper(hunter,p){
 return p.guild==='beachHoppers' && p.state==='burrowed' && p.emerged!==false &&
  p.burrowDepth>0 && (reach[hunter.guild]?.[1]??0)>0;
}

export function hopperContact(hunter,prey){
 const limits=reach[hunter.guild];
 // Aggregate encounters can lack positions. Live hunters must be within reach.
 if(!limits)return false;
 const range=limits[3]*reachScale(hunter,limits);
 if(Math.hypot(hunter.x-prey.x,hunter.z-prey.z)>range)return false;
 return !(Math.abs((hunter.bedY??hunter.y)-(prey.bedY??prey.y))>range*.55);
}

export function shelterHopper(a,depth,seconds){
 a.burrowDepth=depth;
 a.coverTime=seconds;
 a.state='burrowed';
 a.visibility=0;
 a.stateLabel='sheltering in sand beneath wrack';
 a.vx=a.vz=a.vy=a.speed=a.airY=0;
 a.y=a.bedY+(a.height||.008)*(a.sizeScale??1)*.72-depth;
}
