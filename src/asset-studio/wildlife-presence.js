import {dimensions} from './wildlife-anatomy.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {FAUNA_SECTOR_M,localStock} from './coastal-food.js';
import {gulfPassages,schoolShare} from './gulf-cohorts.js';

// Sectors own these slots. They must never be duplicated in the resident
// roster. Archived censuses have no position and are not contact candidates.
export const groups=['callSites','duneSites','visitors','mackerel','squid','grasshoppers','darklings','croakers','raccoons','mullet','menhaden','sweatBees','buckeyes','striders'];
export const gulfSector=v=>'gulf:'+Math.floor((ALONG_DIR_X*v.x+ALONG_DIR_Z*v.z)/FAUNA_SECTOR_M);

export function passageSupply(eco,v,key){
 const c=eco?.migration?.[v.speciesId],passage=gulfPassages[v.speciesId];
 return c?.mass&&passage?schoolShare(c,key)*Math.min(1,c.mass/passage.size):0;
}

export function drifterSupply(eco,v,key){
 const adult=localStock(eco,v.speciesId+'.adult',key);
 const young=localStock(eco,v.speciesId+'.young',key);
 return {adult,young,supply:adult+.55*young};
}

// The population funds ranks up to its local share. The soft transition on
// either side of a rank and the approach to that opacity belong to drawing.
// A query must never admit a new school, reset its history or spend stock.
export const funded=(supply,rank)=>supply>0&&rank<=supply;
export function visitorPresent(v,eco){
 if(v.state==='dried'||v.state==='consumed'||v.consumedVisit&&v.consumedVisit===v.visit)return false;
 if(!eco)return v.present===true;
 const key=gulfSector(v);
 if(eco.drifters?.[v.speciesId]){
  return funded(drifterSupply(eco,v,key).supply,v.rank);
 }
 const cohort=eco.migration?.[v.speciesId];
 if(!cohort||v.visit!==cohort.visits||!funded(passageSupply(eco,v,key),v.rank))return false;
 // Visiting swimmers need a water column. Stranded drifters remain
 // physical until a loss is recorded, even when the tide has receded.
 return v.state==='stranded'||v.surface==null||v.bed==null||v.surface-v.bed>=dimensions(v).h;
}

export function occupied(a,eco){
 if(a.alive===false||a.outOfHabitat||a.hidden>0||a.vacantUntil>eco?.ecoHours)return false;
 if(a.kind)return !!a.present;
 if(a.len!=null)return !!a.emerged;
 return visitorPresent(a,eco);
}

export const available=(a,eco)=>!a.carried&&!a.sessile&&occupied(a,eco);

export function forEachAnimal(sim,visit){
 for(const a of sim.agents)visit(a,a.sectorKey);
 for(const [key,rec] of sim.sectorRecords){
  if(rec.raftAnimals)for(const a of rec.raftAnimals)visit(a,key);
  if(rec.shellBed)for(const a of rec.shellBed)visit(a,key);
  // A cemented base is an exact site even in an archived census.
  if(rec.encrusters)for(const a of rec.encrusters)visit(a,key);
  for(const group of groups){
   const list=rec[group];
   if(list)for(const a of list)visit(a,key);
  }
 }
}
