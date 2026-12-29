import {foodSupply} from './coastal-diets.js';
import {troughFish} from './coastal-crab-budget.js';
import {PATCH_COUNT,assignRecruit} from './coastal-food.js';

const guild='surfFish';
// A new settler is about a fifth of the usual juvenile length. Scale its
// share of the four-fish reference stock by volume, not by head count.
const scale=.2,settlerMass=.98/troughFish[guild]*scale**3;

export function surfCapacity(supply){
 // Alternative prey can sustain a few residents after the mole crabs go.
 return Math.min(1,Math.max(0,(supply-.15)/.6));
}

// Integrate the accepted regional nursery flux once per known Gulf stretch.
// The balance is a sampling threshold, not a second pool of larval tissue.
export function updateTrough(sim,key,c,hours){
 const eco=sim.ecology,b=eco?.hunterBudgets?.surfFish;
 if(!b)return;
 const state=(c.rec??c).surf;
 const stock=eco.foodAt(guild,key),count=c.residents.length;
 const supply=foodSupply(eco,guild,'pompano',key);
 const deficit=Math.max(-2,1-supply/.18);
 c.residents=c.residents.filter(a=>{
  if(a.carried)return true;
  if(stock<=.02)return false;
  a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*deficit);
  return a.shortageHours<(24+24*a.sizeScale)*(1+a.rank);
 });
 const lost=count-c.residents.length;
 if(lost && stock>.02){
  eco.transfer(guild,null,(stock-.02)*lost/count/PATCH_COUNT,0,undefined,key,0,false,true);
  eco.energyFlow.deaths+=lost;
 }
 const flux=Math.max(0,b.recruits-state.seen);
 state.seen=b.recruits;
 const habitat=surfCapacity(supply);
 const capacity=Math.floor(c.sites.length*habitat);
 if(c.residents.length>=capacity){state.credit=0;return;}
 state.credit+=flux*habitat;
 while(state.credit>=settlerMass && c.residents.length<capacity){
  const site=c.sites.find(s=>!c.residents.some(a=>a.slot===s.slot));
  if(!site || !assignRecruit(eco,guild,key,settlerMass))break;
  state.credit-=settlerMass;
  state.settled++;
  c.residents.push({speciesId:'pompano',guild,sectorKey:key,band:c.band,sectorIdx:c.sectorIdx,
   slot:site.slot,homeAlong:site.homeAlong,len:site.len,width:site.width,height:site.height,
   age:0,maxAge:1080*24,rank:(site.slot+.3)/c.sites.length,lifeStage:'juvenile',
   growth:0,sizeScale:scale,energy:.65,satiation:.6,shortageHours:0,movedHour:sim.bioHours});
  eco.recordBirth(guild,true);
 }
 if(c.residents.length>=capacity)state.credit=0;
}
