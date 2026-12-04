import {crabRates,startCrabBudget} from './coastal-crab-budget.js';

// Equal shares preserve the edible biomass and feeding mix of pooled saves.
export const mollusks=['bayScallops','coquinaClams','marshPeriwinkles'];
export const isMollusk=k=>mollusks.includes(k);
export const isBivalve=k=>k==='bayScallops'||k==='coquinaClams';
export const filtrationCapacity=oxygen=>Math.min(1,Math.max(0,oxygen-.02)/.42);
// Approximate the fraction of accessible habitat across an uneven shore.
// Assume a quarter of the regional ration varies with tide as the wet
// edge migrates over uneven terrain. Individual animals still need access.
export function intertidalAccess(guild,tide){
 if(!tide || (guild!=='coquinaClams' && guild!=='marshPeriwinkles'))return 1;
 const height=tide.effectiveDatumM??0,runup=tide.waveRunupM??.08;
 return guild==='coquinaClams'
  ? 1+.25*Math.tanh((height+.5*(runup-.08))/(.24+runup))
  : 1-.25*Math.tanh(height/.36);
}
export const molluskYield=.52;
export const molluskCost=.16;
export const startMollusks=eco=>Object.fromEntries(mollusks.map(k=>[k,startCrabBudget(eco,k)]));

export function molluskRates(k,N,temp,grass,meals,catches){
 // Estimated hourly crowding loss. Scallops compete for meadow space,
 // while the swash and marsh populations have independent habitat.
 const crowding=k==='bayScallops'?.32/(.3+.7*grass):k==='coquinaClams'?.34:.42;
 return crabRates(k,N,temp,meals,catches,molluskYield,molluskCost,.022,crowding);
}

export function linkMollusks(eco){
 const n=eco.guilds,old=n.benthicMollusks;
 delete n.benthicMollusks;
 Object.defineProperty(n,'benthicMollusks',{
  get(){return .02+mollusks.reduce((s,k)=>s+(this[k]-.02),0);},
  set(value){
   const total=this.benthicMollusks-.02;
   for(const k of mollusks)this[k]=.02+Math.max(0,value-.02)*(total>0?(this[k]-.02)/total:1/3);
  }
 });
 if(old===undefined)return;
 for(const k of mollusks){
  n[k]=.02+Math.max(0,old-.02)/3;
  if(eco.foodPatches.benthicMollusks)eco.foodPatches[k]=structuredClone(eco.foodPatches.benthicMollusks);
 }
 delete eco.foodPatches.benthicMollusks;
 // Existing feeding credits are already paid. Divide each once among
 // compatible mouths and prey, without replaying the old withdrawal.
 const credits=eco.mealCredits;
 for(const [food,credit] of Object.entries(credits.benthicMollusks??{})){
  const group=mollusks.filter(k=>isBivalve(k)===(food==='phytoplankton'));
  for(const k of group)(credits[k]??={})[food]={...credit,amount:credit.amount/group.length};
 }
 delete credits.benthicMollusks;
}
