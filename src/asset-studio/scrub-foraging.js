import {dimensions} from './wildlife-anatomy.js';
import {insectMass} from './coastal-insect-audit.js';
import {remainingLoss,takeStage,PATCH_COUNT} from './coastal-food.js';

import {scrubFruit} from './woodland-edge.js';

const sat=x=>Math.max(0,Math.min(1,x));

// Short woodland visits from an open flyway. Taper both ends of the
// winter season in the same way for the local and regional surveys.
export const warblerPassage=day=>sat((124-day)/38)+sat((day-266)/49);

// Approximate the temperature of a small basking animal. Sun warms the
// body above air temperature, with a smaller gain in a strong breeze.
export function baskingTemperature(air,light,wind){
 return air+9*light/(1+.23*Math.max(0,wind));
}
export const huntingWindow=(temp,light)=>sat((light-.09)/.23)*sat((temp-17)/9)*sat((42-temp)/7);
export function scrubAccess(eco,key){
 if(!eco?.succession)return 0;
 const p=eco.succession.patches[key]??eco.succession.background;
 return sat((p.scrub+.14*p.foredune)*4);
}

// A visitor takes its meal out of the island inventory. Keep the endpoint
// separate from death and recycling of insect remains on the beach.
function carryOut(eco,kind,stage,amount,path,hunter){
 if(!(amount>0))return;
 const b=eco.insectBudgets[kind];
 const book=hunter==='anole'?'departures':'songbirdDepartures';
 const loss=b.audit[book]??={observed:{nymphs:0,adults:0},background:{nymphs:0,adults:0}};
 loss[path][stage]+=amount;
 const name=hunter==='anole'?'anoles':'songbirds';
 b[path][name]=(b[path][name]??0)+amount;
 eco.energyFlow.insectPredation+=amount;
 eco.energyFlow.stageExported+=amount;
}

// Approximate handling limit of two jaw widths. The regional calculation
// samples a typical adult, the encounter uses both individuals' sizes.
export function smallPrey(prey,length=.166){
 return dimensions(prey).l<=.16*length;
}

export function searchScrub(eco,kind,key,hours,share,f,exposure,young,adults){
 if(!eco.origins||!eco.barrierWildlife)return;
 const light=f.daylight??0,body=baskingTemperature(f.airTemperature,light,f.windSpeed??0);
 const accessible=exposure*scrubAccess(eco,key);
 const effort=huntingWindow(body,light)*accessible;
 // Small birds can handle larger prey and forage on cooler days.
 // Their insect encounters fall as alternative fruit ripens.
 const day=f.season?.day??155;
 const birds=sat((light-.09)/.24)*accessible*(1-.69*scrubFruit(day));
 // Exposure to a passing hunter is shared by successive cohorts at
 // this edge. Observed strikes replace the hazard for this stage only.
 const lizard=-Math.expm1(-.009*effort*hours/24);
 // Add winter effort only on prey small enough for the second
 // bill. Both rates act on the same survivors and share meal credit.
 const pressure=.004*birds*hours/24;
 const bird=-Math.expm1(-pressure);
 const mixed=-Math.expm1(-pressure*(1+.46*warblerPassage(day)));
 function take(stage,stock,canSwallow){
  const units=insectMass[stage];
  const loss=(hunter,demand)=>{
   const lost=remainingLoss(eco,kind+'.'+stage,key,hours,demand,units,hunter);
   carryOut(eco,kind,stage,lost*units*share,'background',hunter);
   return lost;
  };
  const first=canSwallow?loss('anole',stock*lizard):0;
  const size={kind,adult:stage==='adults',voice:1};
  const hazard=smallPrey(size,.141)?mixed:bird;
  return first+(smallPrey(size,.242)?loss('songbird',(stock-first)*hazard):0);
 }
 return {young:take('nymphs',young,smallPrey({kind,adult:false,voice:1})),adults:take('adults',adults,smallPrey({kind,adult:true,voice:1}))};
}

export function catchInsect(eco,a,prey,key,hour,hunter='anole'){
 if(!eco?.origins||!key||!prey.present||prey.alive===false||prey.carried||prey.sheltered||
    !smallPrey(prey,a.len*(a.sizeScale??1))||!eco.insects[prey.kind])return 0;
 const stage=prey.adult?'adults':'nymphs',units=insectMass[stage];
 const amount=takeStage(eco,prey.kind+'.'+stage,key,.012*units/PATCH_COUNT,units,hunter);
 if(amount>0){
  carryOut(eco,prey.kind,stage,amount,'observed',hunter);
  prey.present=false;prey.vacantUntil=hour+6;
  a.intake=(a.intake??0)+amount;
 }
 return amount;
}
