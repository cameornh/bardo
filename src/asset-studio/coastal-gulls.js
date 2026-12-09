import {carrionBins} from './coastal-food.js';

export const strandDiet={beachHoppers:.19,moleCrabs:.18,coquinaClams:.12,marshPeriwinkles:.04,hermitCrabs:.07,ghostCrabs:.15,wrack:.25};

// Only a fraction of failed searches can be redirected to fish trapped
// against the strand. A deep school is unavailable to a wading gull.
export function gullDiet(eco,key,R=eco?.resources,N=eco?.guilds){
 let missed=0;
 for(const prey in strandDiet){
  if(prey==='wrack'||prey==='beachHoppers')continue;
  const stock=(key?eco?.foodAt?.(prey,key):undefined)??N?.[prey]??R?.[prey]??1;
  missed+=strandDiet[prey]*Math.max(0,1-(stock-.02)/.24);
 }
 if(!missed)return strandDiet;
 const diet={...strandDiet,baitfish:.34*missed};
 for(const prey in strandDiet)if(prey!=='wrack' && prey!=='beachHoppers')diet[prey]*=1-missed;
 diet.wrack+=.09*missed;
 diet.beachHoppers+=.13*missed;
 return diet;
}

// This is an availability signal only. Actual scavenging is already paid
// through the decaying shore bins and individual carcasses.
export function gullCarrion(eco,key){
 if(!eco?.carrionBudget)return 0;
 let stock=0;
 for(const id of carrionBins)stock+=eco.foodAt(id,key);
 return .32*stock/(stock+.12);
}

export function nestSupply(eco,key){
 const diet=gullDiet(eco,key);
 let supply=gullCarrion(eco,key);
 for(const id in diet){
  const x=Math.max(0,eco.foodAt(id,key)-.02);
  supply+=diet[id]*x/(x+.32);
 }
 return Math.min(1,supply/.55);
}
