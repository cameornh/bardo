import {changeFood,PATCH_COUNT} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';
import {spendReserve} from './coastal-reproduction.js';

// Accelerated model parameters. One cohort represents one future juvenile.
// Its tissue is held outside the edible adult stock until it settles or leaves.
const windowHours=48;

export function cycleLarvae(sim,coast,hours,randomFor,guild,{id,driftDays,attachedDays}){
 const eco=sim.ecology,budget=eco?._residentBudget?.(guild);
 if(!budget)return;
 const now=sim.bioHours;
 const pending=budget.larvae??=[];
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  if(pending.length>=PATCH_COUNT || !c.residents.length)continue;
  const random=randomFor(c.sectorIdx+1000003);
  // Bay scallops produce both eggs and sperm. Require two distinct adults
  // in the bed and concentrate spawning in the fall without a date cutoff.
  const parents=c.residents.filter(a=>ready(a) && (attachedDays || a.sex==='F'));
  if(attachedDays ? parents.length<2 : !parents.length || !c.residents.some(a=>a.sex==='M' && ready(a)))continue;
  const parent=parents[Math.floor(random()*parents.length)];
  const season=attachedDays?Math.exp(1.8*Math.cos(2*Math.PI*(eco.season.day-290)/365))*.5:1;
  if(random()>=-Math.expm1(-hours*12*parents.length*season/parent.maxAge))continue;
  const share=(eco.foodAt(guild,key)-.02)/c.residents.length;
  const mass=-changeFood(eco,guild,key,-.12*share/PATCH_COUNT);
  if(!(mass>0))continue;
  if(attachedDays){
   spendReserve(parent,.12,eco);
   spendReserve(parents.find(a=>a!==parent),.12,eco);
  }else spendReserve(parent,.24,eco);
  pending.push({band:c.band,index:c.sectorIdx,readyAt:now+driftDays*24,mass,maxAge:parent.maxAge,rank:random()});
 }
 budget.larvae=pending.filter(cohort=>{
  if(now<cohort.readyAt)return true;
  if(cohort.bed){
   const c=coast.get(cohort.bed);
   if(!c){
    budget.exports+=cohort.mass;
    return false;
   }
   const end=Math.min(now,cohort.detachAt);
   const elapsed=end-cohort.checkedAt;
   cohort.checkedAt=end;
   const cover=meadow(eco,cohort.bed);
   // FWC reports roughly 90% loss in six weeks. Model tissue continuously
   // so returning to a bed never rerolls survival or counts the loss twice.
   const supply=foodSupply(eco,guild,id,cohort.bed);
   const hazard=Math.LN10*(1+2*(1-cover)+Math.max(0,1-supply))/(attachedDays*24);
   const loss=cover>0 ? -cohort.mass*Math.expm1(-hazard*elapsed) : cohort.mass;
   if(loss>0){
    cohort.mass-=loss;
    budget.mortality+=loss;
    eco.energyFlow.withdrawn+=loss;
    eco._distribute(loss,null,0,cohort.bed,0,true,guild);
   }
   if(!cohort.mass)return false;
   if(now<cohort.detachAt)return true;
   return recruit(cohort,cohort.bed,c,cohort.slot);
  }
  if(now>=cohort.readyAt+windowHours){
   budget.exports+=cohort.mass;
   return false;
  }
  // Resolve nearby habitat even when both shores are off camera.
  // Prefer vacant, well-fed beds, with a penalty for longer drift.
  let best,score=0;
  for(let offset=-2;offset<=2;offset++){
   const key=cohort.band+':'+(cohort.index+offset),c=coast.get(key);
   if(!c || c.residents.length>=c.sites.length)continue;
   const supply=foodSupply(eco,guild,id,key);
   const cover=attachedDays?meadow(eco,key):1;
   const value=(supply*cover-c.residents.length/c.sites.length)/(1+.2*Math.abs(offset));
   if(attachedDays && !freeSite(c,key))continue;
   if(value>score){best={key,c};score=value;}
  }
  if(!best || eco.guilds[guild]+cohort.mass>5)return true;
  const {key,c}=best;
  const site=freeSite(c,key);
  if(!site)return true;
  if(attachedDays){
   Object.assign(cohort,{bed:key,slot:site.slot,checkedAt:now,detachAt:now+attachedDays*24});
   return true;
  }
  return recruit(cohort,key,c,site.slot);
 });
 function freeSite(c,key){
  return c.sites.find(s=>!c.residents.some(a=>a.slot===s.slot) &&
   (!attachedDays || !pending.some(p=>p.bed===key && p.slot===s.slot)));
 }
 function recruit(cohort,key,c,slot){
  const site=c.sites.find(s=>s.slot===slot);
  if(!site || c.residents.some(a=>a.slot===slot) || eco.guilds[guild]+cohort.mass>5){
   budget.exports+=cohort.mass;
   return false;
  }
  changeFood(eco,guild,key,cohort.mass);
  c.residents.push({speciesId:id,guild,band:c.band,sectorKey:key,sectorIdx:c.sectorIdx,
   slot:site.slot,homeAlong:site.homeAlong,len:site.len,width:site.width,height:site.height,
   color:site.color,accent:site.accent,sex:site.sex,rank:cohort.rank,age:0,maxAge:cohort.maxAge,
   lifeStage:'juvenile',growth:.25,sizeScale:.7,energy:.65,satiation:.6,movedHour:now});
  eco.recordBirth(guild,true);
  return false;
 }
 function ready(a){
  return a.lifeStage==='adult' && a.energy>.5 && !a.carried && !a.isPlaced && a.movedHour!==now;
 }
}

// The seagrass solver keeps a nonliving numerical reserve of .15.
function meadow(eco,key){
 return Math.min(1,Math.max(0,(eco.canopyAt(key)-.15)/.85));
}
