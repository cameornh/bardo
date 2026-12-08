import {changeFood,PATCH_COUNT} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';
import {spendReserve} from './coastal-reproduction.js';

// Accelerated model parameters. One cohort represents one future juvenile.
// Its tissue is held outside the edible swash stock until it settles or leaves.
const guild='moleCrabs',id='mole-crab',driftHours=30*24,windowHours=48;

export function cycleMoleLarvae(sim,coast,hours,randomFor){
 const eco=sim.ecology,budget=eco?.moleCrabBudget;
 if(!budget)return;
 const now=sim.bioHours;
 const pending=budget.larvae??=[];
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  if(pending.length>=PATCH_COUNT || !c.residents.length)continue;
  const random=randomFor(c.sectorIdx+1000003);
  const females=c.residents.filter(a=>a.sex==='F' && ready(a));
  if(!females.length || !c.residents.some(a=>a.sex==='M' && ready(a)))continue;
  const parent=females[Math.floor(random()*females.length)];
  if(random()>=-Math.expm1(-hours*12*females.length/parent.maxAge))continue;
  const share=(eco.foodAt(guild,key)-.02)/c.residents.length;
  const mass=-changeFood(eco,guild,key,-.12*share/PATCH_COUNT);
  if(!(mass>0))continue;
  spendReserve(parent,.24,eco);
  pending.push({band:c.band,index:c.sectorIdx,readyAt:now+driftHours,mass,maxAge:parent.maxAge,rank:random()});
 }
 budget.larvae=pending.filter(cohort=>{
  if(now<cohort.readyAt)return true;
  if(now>=cohort.readyAt+windowHours){
   budget.exports+=cohort.mass;
   return false;
  }
  // Resolve nearby swash habitat even when both shores are off camera.
  // Prefer vacant, well-fed beds, with a penalty for longer drift.
  let best,score=0;
  for(let offset=-2;offset<=2;offset++){
   const key=cohort.band+':'+(cohort.index+offset),c=coast.get(key);
   if(!c || c.residents.length>=c.sites.length)continue;
   const supply=foodSupply(eco,guild,id,key);
   const value=(supply-c.residents.length/c.sites.length)/(1+.2*Math.abs(offset));
   if(value>score){best={key,c};score=value;}
  }
  if(!best || eco.guilds[guild]+cohort.mass>5)return true;
  const {key,c}=best;
  const site=c.sites.find(s=>!c.residents.some(a=>a.slot===s.slot));
  if(!site)return true;
  changeFood(eco,guild,key,cohort.mass);
  c.residents.push({speciesId:id,guild,band:c.band,sectorKey:key,sectorIdx:c.sectorIdx,
   slot:site.slot,homeAlong:site.homeAlong,len:site.len,width:site.width,height:site.height,
   color:site.color,accent:site.accent,sex:site.sex,rank:cohort.rank,age:0,maxAge:cohort.maxAge,
   lifeStage:'juvenile',growth:.25,sizeScale:.7,energy:.65,satiation:.6,movedHour:now});
  eco.recordBirth(guild,true);
  return false;
 });
 function ready(a){
  return a.lifeStage==='adult' && a.energy>.5 && !a.carried && !a.isPlaced && a.movedHour!==now;
 }
}
