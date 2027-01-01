import {advanceReserves,packReserves,reserveRates} from './wildlife-metabolism.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {mealInterval,mealGain} from './coastal-bed-stocks.js';

const {min,max}=Math;
// Condition the individual on recent meals at the local feeding rate.
// The regional history has already paid for those bites.
export function surveyMeals(a,ctx,ration,gaitRate=0,historyHours=24){
 if(!(a.age>0))return;
 const row=[],rates=[],state=[];
 const seconds=min(historyHours,a.age)/ecologyHoursPerSecond,n=Math.ceil(seconds/.05),dt=seconds/n;
 packReserves(a,dt,ctx,0,row);
 reserveRates(row,0,rates,0);
 let timer=0,portion=0,slot;
 for(let i=n-1;i>=0;i--){
  const ago=i*dt,hours=ago*ecologyHoursPerSecond;
  const band=Math.floor(4*hours);
  if(band!==slot){
   slot=band;
   portion=ration((band+.5)/4);
  }
  advanceReserves(row,rates,state);
  row[1]=state[0];row[2]=state[1];row[3]=state[2];
  timer=max(0,timer-dt);
  if(!timer&&portion>0&&row[2]<.72){
   row[2]=min(1,row[2]+portion*mealGain);
   timer=mealInterval(a,a.phase-ago*(2.5+4*(a.activity??1)+gaitRate));
  }
 }
 a.energy=row[1];a.satiation=row[2];a.stamina=row[3];a.fatigue=1-a.stamina;
 a.hunger=a._calcHunger=1-(.65*a.energy+.35*a.satiation);
 a.feedTimer=timer;
}
