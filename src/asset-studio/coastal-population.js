import {isFlier} from './coastal-fliers.js';
import {spendReserve,activeNest} from './coastal-reproduction.js';
import {foodSupply} from './coastal-diets.js';
import {calendarManaged, registerNursery} from './coastal-nurseries.js';
// Each species draws immigrants from the regional stock into suitable habitat.
// The generated sites describe habitat area, not a minimum resident count.
// The ledger stores demographic state, never rigs, meshes or target references.
// The regional reservoir takes over beyond the most recent 64 visited sectors.
export function rememberSector(sim, key) {
 const rows = [];
 for (const a of sim.agents) {
  if (a.sectorKey !== key || a.alive === false) continue;
  rows.push([a.speciesId,a.slot,a.age,a.maxAge,a.lifeStage,a.growth,a.energy,a.satiation,
   a.len,a.width,a.height,a.wingSpan,a.natalSite?.cycle,a.natalIndex,a.sizeScale,a.rank]);
 }
 const sites = (sim.sectorRecords.get(key).nurseries ?? []).map(s =>
  [s.parent.speciesId,s.start,s.cycle,s.hatched,s.phase,s.remaining]);
 return {hour:sim.bioHours, rows, sites, duneSites:sim.sectorRecords.get(key).duneSites, callSites:sim.sectorRecords.get(key).callSites, mackerel:sim.sectorRecords.get(key).mackerel, visitors:sim.sectorRecords.get(key).visitors, randomState:sim.sectorRecords.get(key).random.state()};
}

export function archiveSector(sim,key) {
 sim.archive.set(key,rememberSector(sim,key));
 if (sim.archive.size>64) sim.archive.delete(sim.archive.keys().next().value);
}

export function openSector(sim,key,habitat,create,random) {
 const rec=sim.sectorRecords.get(key);
 rec.habitat=habitat;
 rec.create=create;
 rec.random=random;
 const saved=sim.archive.get(key);
 if (!saved) return;
 sim.archive.delete(key);
 random.restore(saved.randomState);
 const elapsed=Math.max(0,sim.bioHours-saved.hour);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
 rec.nurseries=[];
 // Restore parents first. A year away invalidates last year's nesting window.
 const dependent=[];
 for (const row of saved.rows) {
  const [id,slot,age,maxAge,lifeStage,growth,energy,satiation,len,width,height,wingSpan,cycle,natalIndex,sizeScale,rank]=row;
  const sites=habitat.get(id);
  if (!sites?.length)continue;
  if(age+elapsed>=maxAge){
   // Regional bird mortality already ran while this stretch was unloaded.
   if(!sim.ecology?.seabirdBudgets?.[sites[0].guild])sim.ecology?.recordDeath(sites[0].guild,'senescence',false,key);
   continue;
  }
  const spec=sites[(slot??0)%sites.length];
  const a=create({...spec,slot,age:age+elapsed,maxAge,lifeStage,growth,energy,satiation,
   len,width,height,wingSpan,rank,hasNest:cycle==null && spec.hasNest},true);
  if(!isFlier(a.guild))Object.assign(a,{lifeStage,growth,sizeScale});
  Object.assign(a,{energy,satiation});
  a.hunger=a._calcHunger=1-(.65*energy+.35*satiation);
  if (cycle!=null) dependent.push({a,cycle,natalIndex});
 }
 if (elapsed<24*90) {
  for(const [id,start,cycle,hatched,phase,remaining] of saved.sites){
   const site=rec.nurseries.find(s=>s.parent.speciesId===id);
   if (!site) continue;
   Object.assign(site,{start,cycle,hatched,phase,remaining:remaining??site.plan.count});
   for(const child of dependent){
    if(child.a.speciesId!==id || child.cycle!==cycle)continue;
    Object.assign(child.a,{natalSite:site,natalIndex:child.natalIndex});
    site.children.push(child.a);
   }
  }
 }
 if(elapsed>0) exchange(sim,key,rec,elapsed);
}

export function exchange(sim,key,rec,hours) {
 const groups=new Map();
 for(const a of sim.agents) {
  if(a.sectorKey!==key || a.alive===false || a.natalSite)continue;
  if(!groups.has(a.speciesId))groups.set(a.speciesId,[]);
  groups.get(a.speciesId).push(a);
 }
 const flow=sim.ecology?.energyFlow;
 const departures=new Set();
 for(const [id,sites] of rec.habitat){
  const guild=sites[0].guild;
  const stock=sim.ecology?.foodAt?.(guild,key)??sim.ecology?.guilds[guild]??1;
  const quality=Math.min(1.4,Math.sqrt(Math.max(0,stock-.02))*foodSupply(sim.ecology,guild,id,key));
  const capacity=sites.length * Math.min(1.35,Math.sqrt(quality));
  const residents=groups.get(id)??[];
  const n=residents.length;
  const adults=residents.filter(a=>a.lifeStage==='adult' && a.energy>.45);
  // Vacant territories can be taken by surviving adults, including former young.
  if (adults.length && calendarManaged(id) && !rec.nurseries?.some(s=>s.parent.speciesId===id)){
   const territory=sites.find(site=>site.hasNest);
   for(const adult of adults){
    if(territory)Object.assign(adult,{hasNest:true,nestX:territory.nestX,nestZ:territory.nestZ});
    registerNursery(rec,adult,sim.land);
    if(adult.brood)break;
   }
  }
  // Exchange is faster for small planktonic recruits than long-lived residents.
  const timeScale=4+Math.min(144,sites[0].len*170);
  const chance=-Math.expm1(-hours/timeScale);
  if(n>capacity*1.35){
   const probability=chance*(1-capacity*1.35/n);
   for(const a of residents){
    if(!a.carried &&
       !activeNest(a.brood) && !a.brood?.children.length && rec.random()<probability) departures.add(a);
   }
  }else if(n<capacity){
   // Integrate short-lived cohorts between AI ticks. Only independent,
   // reproductive adults contribute. Calendar breeders use their own clutches.
   const vacancy=1-n/capacity;
   const breeders=calendarManaged(id)||isFlier(guild) ? 0 : adults.length;
   // Emerging insects already paid for development in the regional solver.
   const emerging=sim.ecology?.fluxes?.flight?.rates[guild]?.emerged??0;
   const emergence=-Math.expm1(-hours*emerging/Math.max(.02,stock));
   const local=breeders ? -Math.expm1(-hours*12*breeders/(sites.length*adults[0].maxAge)) : 0;
   const migration=breeders ? Math.min(chance*.32, hours/adults[0].maxAge) : chance*.65;
   const arrival=migration*quality*vacancy;
   const birth=(local+emergence)*quality*vacancy;
   for(let i=0;i<sites.length && sim.agents.length<1800;i++){
    const roll=rec.random();
    if(roll>=arrival+birth)continue;
    const spec=sites[Math.floor(rec.random()*sites.length)];
    if(roll<birth && isFlier(guild)){
     rec.create({...spec,rank:rec.random(),age:0,lifeStage:'adult',growth:1},true);
     sim.ecology.recordBirth(guild);
    }else if(roll<birth){
     const parent=adults.find(a=>a.energy>.45);
     if(!parent)continue;
     spendReserve(parent,.28,sim.ecology);
     rec.create({...spec,rank:rec.random(),age:0,lifeStage:'juvenile',growth:.3},true);
     sim.ecology?.recordBirth(spec.guild);
    }else{
     rec.create({...spec,rank:rec.random()},true);
     if(flow)flow.immigrants++;
    }
   }
  }
 }
 if(departures.size){
  if(flow)flow.emigrants+=departures.size;
  sim.agents=sim.agents.filter(a=>!departures.has(a));
 }
}
