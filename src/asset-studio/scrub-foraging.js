import {dimensions} from './wildlife-anatomy.js';
import {insectMass} from './coastal-insect-audit.js';
import {remainingLoss,takeStage,PATCH_COUNT} from './coastal-food.js';

const sat=x=>Math.max(0,Math.min(1,x));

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
function carryOut(eco,kind,stage,amount,path){
 if(!(amount>0))return;
 const b=eco.insectBudgets[kind];
 const loss=b.audit.departures??={observed:{nymphs:0,adults:0},background:{nymphs:0,adults:0}};
 loss[path][stage]+=amount;
 b[path].anoles=(b[path].anoles??0)+amount;
 eco.energyFlow.insectPredation+=amount;
 eco.energyFlow.stageExported+=amount;
}

// Approximate handling limit of two jaw widths. The regional calculation
// samples a typical adult, the encounter uses both individuals' sizes.
export function smallPrey(prey,length=.166){
 return dimensions(prey).l<=.16*length;
}

export function searchScrub(eco,kind,key,hours,share,f,exposure,young,adults){
 if(!eco.origins||!eco.barrierWildlife||!smallPrey({kind,adult:false,voice:1}))return;
 const light=f.daylight??0,body=baskingTemperature(f.airTemperature,light,f.windSpeed??0);
 const effort=huntingWindow(body,light)*exposure*scrubAccess(eco,key);
 // Exposure to a passing hunter is shared by successive cohorts at
 // this edge. Observed strikes replace the hazard for this stage only.
 const fraction=-Math.expm1(-.009*effort*hours/24);
 function take(stage,stock){
  const units=insectMass[stage];
  const lost=remainingLoss(eco,kind+'.'+stage,key,hours,stock*fraction,units,'anole');
  carryOut(eco,kind,stage,lost*units*share,'background');
  return lost;
 }
 return {young:take('nymphs',young),adults:smallPrey({kind,adult:true,voice:1})?take('adults',adults):0};
}

export function catchInsect(eco,a,prey,key,hour){
 if(!eco?.origins||!key||!prey.present||prey.alive===false||prey.carried||prey.sheltered||
    !smallPrey(prey,a.len*(a.sizeScale??1))||!eco.insects[prey.kind])return 0;
 const stage=prey.adult?'adults':'nymphs',units=insectMass[stage];
 const amount=takeStage(eco,prey.kind+'.'+stage,key,.012*units/PATCH_COUNT,units,'anole');
 if(amount>0){
  carryOut(eco,prey.kind,stage,amount,'observed');
  prey.present=false;prey.vacantUntil=hour+6;
  a.intake=(a.intake??0)+amount;
 }
 return amount;
}
