import {dimensions} from './wildlife-anatomy.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {FAUNA_SECTOR_M,localStock} from './coastal-food.js';
import {gulfPassages,schoolShare} from './gulf-cohorts.js';

// Sectors own these slots. They must never be duplicated in the resident
// roster. Archived censuses have no position and are not contact candidates.
export const bankGroups=['coffeeSnails','marshIsopods'];
export const bottomGroups=['scaup','pinks','sardines','redheads'];
export const groups=['callSites','duneSites','visitors','mackerel','squid','grasshoppers','darklings','isopods','earwigs','roveBeetles','springtails','carrionBeetles','croakers','spots','gulfFlounders','bluefish','raccoons','mullet','menhaden','sweatBees','buckeyes','sandWasps','blueberryBees','miningBees','duneWings','teal',...bottomGroups,...bankGroups,'treefrogs','pondhawks','striders','backswimmers','pondHunters','anoles','mockingbirds','warblers'];
export const gulfSector=v=>'gulf:'+Math.floor((ALONG_DIR_X*v.x+ALONG_DIR_Z*v.z)/FAUNA_SECTOR_M);

export function shoreSector(land,a){
 const gulf=gulfSector(a);
 return land?.shoreDistance?.(a.x,a.z)>=175?'bay:'+gulf.slice(5):gulf;
}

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

export function surveySite({kind,commonName,scientific,site,seed,offset,interval,homeX,homeZ,branch,forage}){
 return {kind,commonName,scientific,site,seed,offset,interval,homeX,homeZ,...(branch?{branch}:{}),...(forage?{forage}:{}),present:false};
}

export const visitorGroups=['isopods','earwigs','roveBeetles','springtails','carrionBeetles','striders','backswimmers','pondHunters','anoles','mockingbirds','warblers','teal',...bottomGroups,...bankGroups,'treefrogs','pondhawks','sandWasps','blueberryBees','miningBees','duneWings'];

// Open surveys sample a staggered sequence of visits. Transfer the
// individual, never the source of future arrivals, between sites.
export function visitDue(a,ctx){
 if(a.carried)return;
 if(a.handMemory?.until<=ctx.time)delete a.handMemory;
 const visit=(ctx.bioHours??0)/a.interval+a.offset,cycle=Math.floor(visit);
 if(a.cycle!==cycle&&!a.releaseAlarm&&!a.handMemory&&!a.confined)
  return {cycle,age:(visit-cycle)*a.interval};
}

// A trip away from a feeding ground leaves a future sampling opportunity,
// not another animal in that sector's census. Return the site to the
// survey only when its next visit is due, including after an absence.
export function reopenVisits(rec,ctx){
 const pending=rec.pendingVisits;
 if(!pending)return;
 for(let i=pending.length-1;i>=0;i--){
  const {group,slot}=pending[i];
  if(!visitDue(slot,ctx))continue;
  (rec[group]??=[]).push(slot);
  pending.splice(i,1);
 }
 if(!pending.length)delete rec.pendingVisits;
}

// A carried visitor may reach another stretch before the next wildlife
// step. Move the individual once, leaving the original visit vacant.
// The destination gains no extra source of future arrivals.
export function transferVisitors(sim){
 for(const [key,source] of sim.sectorRecords)for(const group of visitorGroups){
  const sites=source[group];
  if(!sites)continue;
  for(let i=sites.length-1;i>=0;i--){
   const a=sites[i];
   if(!a.present||a.carried||a.alive===false)continue;
   const next=shoreSector(sim.land,a);
   if(key===next)continue;
   const target=sim.sectorRecords.get(next);
   if(!target)continue;
   if(a.transferred)sites.splice(i,1);
   else if(bottomGroups.includes(group)||bankGroups.includes(group)){
    (source.pendingVisits??=[]).push({group,slot:{...surveySite(a),cycle:a.cycle}});
    sites.splice(i,1);
   }
   else sites[i]={...surveySite(a),cycle:a.cycle,id:a.site+'/vacant',
    x:a.homeX,z:a.homeZ,y:a.surface??sim.land.height(a.homeX,a.homeZ),bed:sim.land.height(a.homeX,a.homeZ),surface:a.surface};
   a.transferred=true;
   (target[group]??=[]).push(a);
   if(a.confined)target.hasConfinedSites=true;
  }
 }
}
