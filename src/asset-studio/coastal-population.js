import {PATCH_COUNT,relocateHopper} from './coastal-food.js';
import {isFlier} from './coastal-fliers.js';
import {spendReserve,activeNest} from './coastal-reproduction.js';
import {foodSupply} from './coastal-diets.js';
import {calendarManaged, registerNursery} from './coastal-nurseries.js';
// Most species draw immigrants from regional stock. Hoppers transfer between neighbours.
// The generated sites describe habitat area, not a minimum resident count.
// The ledger stores demographic state, never rigs, meshes or target references.
// The regional reservoir takes over beyond the most recent 64 visited sectors.
export function rememberSector(sim, key) {
 const rows = [];
 for (const a of sim.agents) {
  if (a.sectorKey !== key || a.alive === false) continue;
  rows.push([a.speciesId,a.slot,a.age,a.maxAge,a.lifeStage,a.growth,a.energy,a.satiation,
   a.len,a.width,a.height,a.wingSpan,a.natalSite?.cycle,a.natalIndex,a.sizeScale,a.rank,a.sex]);
 }
 const sites = (sim.sectorRecords.get(key).nurseries ?? []).map(s =>
  [s.parent.speciesId,s.start,s.cycle,s.hatched,s.phase,s.remaining]);
 return {hour:sim.bioHours, rows, sites, duneSites:sim.sectorRecords.get(key).duneSites, callSites:sim.sectorRecords.get(key).callSites, mackerel:sim.sectorRecords.get(key).mackerel, visitors:sim.sectorRecords.get(key).visitors, randomState:sim.sectorRecords.get(key).random.state()};
}

export function archiveSector(sim,key) {
 const saved=rememberSector(sim,key);
 const rec=sim.sectorRecords.get(key),sites=rec.habitat?.get('beach-hopper');
 if(sites?.length){
  // Retain one regional coast of lightweight colonies independently of
  // the full animal archive. Empty rosters are meaningful here.
  const residents=sim.agents.filter(a=>a.sectorKey===key && a.guild==='beachHoppers' && a.alive!==false).map(compact);
  sim.hopperColonies.set(key,{hour:sim.bioHours,band:rec.band,sectorIdx:rec.sectorIdx,
   sites:sites.map(({slot,homeAlong,len,width,height,sex,speciesId,guild})=>
    ({slot,homeAlong,len,width,height,sex,speciesId,guild})),residents});
  saved.rows=saved.rows.filter(row=>row[0]!=='beach-hopper');
  if(sim.hopperColonies.size>PATCH_COUNT){
   const fields=sim.ecology?.foodPatches;
   const keys=[...sim.hopperColonies.keys()].filter(k=>k!==key && !sim.archive.has(k));
   const pooled=keys.find(k=>!fields?.beachHoppers?.cells[k] && !fields?.wrack?.cells[k]);
   sim.hopperColonies.delete(pooled??keys[0]);
  }
 }
 sim.archive.set(key,saved);
 if (sim.archive.size>64) sim.archive.delete(sim.archive.keys().next().value);
}

export function openSector(sim,key,habitat,create,random) {
 const rec=sim.sectorRecords.get(key);
 rec.habitat=habitat;
 rec.create=create;
 rec.random=random;
 // Site generation and archive replay must also respect local extinction.
 const vacant=sim.ecology?.foodAt?.('beachHoppers',key)<=.02;
 if(vacant || sim.hopperColonies?.has(key))rec.nurseries=rec.nurseries?.filter(s=>s.parent.guild!=='beachHoppers');
 if(vacant)sim.agents=sim.agents.filter(a=>a.sectorKey!==key || a.guild!=='beachHoppers');
 const saved=sim.archive.get(key);
 const colony=sim.hopperColonies?.get(key);
 if(colony){
  sim.hopperColonies.delete(key);
  advanceColony(colony,sim.bioHours);
  sim.agents=sim.agents.filter(a=>a.sectorKey!==key || a.guild!=='beachHoppers');
 }
 if (!saved){
  if(colony && !vacant)restoreColony(rec,colony);
  return;
 }
 sim.archive.delete(key);
 random.restore(saved.randomState);
 const elapsed=Math.max(0,sim.bioHours-saved.hour);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
 rec.nurseries=[];
 // Restore parents first. A year away invalidates last year's nesting window.
 const dependent=[];
 for (const row of saved.rows) {
  const [id,slot,age,maxAge,lifeStage,growth,energy,satiation,len,width,height,wingSpan,cycle,natalIndex,sizeScale,rank,sex]=row;
  const sites=habitat.get(id);
  if (!sites?.length || (vacant && sites[0].guild==='beachHoppers'))continue;
  // The regional solver already settled mortality during the absence.
  // Expire the saved identity without charging the returning viewer again.
  if(age+elapsed>=maxAge)continue;
  const spec=sites[(slot??0)%sites.length];
  const a=create({...spec,sex:sex??spec.sex,slot,age:age+elapsed,maxAge,lifeStage,growth,energy,satiation,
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
 if(colony && !vacant)restoreColony(rec,colony);
 if(elapsed>0) exchange(sim,key,rec,elapsed,true);
}

// Pick the closest available immigrant on the more populated side.
// Move the existing animal once per sweep, retaining its age and reserves.
function moveHopper(sim,key,rec,sites,donors,n,occupied){
 let source;
 for(const group of donors.values()){
  if(group.count<=(n ? n+1 : 0) || !group.available.length)continue;
  if(!source || group.count>source.count)source=group;
 }
 if(!source)return false;
 const side=Math.sign(source.index-rec.sectorIdx);
 let site;
 for(const s of sites){
  if(!occupied.has(s.slot) && (!site || side*(s.homeAlong-site.homeAlong)>0))site=s;
 }
 if(!site)return false;
 const a=source.available.pop();
 if(!relocateHopper(sim.ecology,a.sectorKey,key,source.count))return false;
 source.count--;
 occupied.add(site.slot);
 Object.assign(a,{sectorKey:key,sectorIdx:rec.sectorIdx,foodSector:key,slot:site.slot,
  homeAlong:site.homeAlong,movedHour:sim.bioHours});
 if(site.x!=null)Object.assign(a,{x:site.x,z:site.z,bedY:site.bedY,y:site.bedY+a.height*.72,
  homeX:site.x,homeZ:site.z,homeD:site.homeD,vx:0,vy:0,vz:0,speed:0});
 a.brood=null;
 a.pouch=null;
 return true;
}

function compact(a){
 const {sectorKey,sectorIdx,band,speciesId,guild,slot,homeAlong,age,maxAge,energy,satiation,
  growth,lifeStage,sizeScale,len,width,height,sex,rank,movedHour,natalIndex}=a;
 const pouch=a.brood && {start:a.brood.start,cycle:a.brood.cycle,hatched:a.brood.hatched,
  phase:a.brood.phase,remaining:a.brood.remaining};
 return {pouch,dependent:!!a.natalSite,sectorKey,sectorIdx,band,speciesId,guild,slot,homeAlong,age,maxAge,energy,satiation,
  growth,lifeStage,sizeScale,len,width,height,sex,rank,movedHour,natalIndex};
}

function restoreColony(rec,colony){
 const parent=colony.residents.find(a=>a.pouch);
 const site=parent && materialize(rec,parent)?.brood;
 if(site)Object.assign(site,parent.pouch);
 for(const a of colony.residents){
  if(a===parent)continue;
  const live=materialize(rec,a);
  if(live && a.dependent && site){
   live.natalSite=site;
   site.children.push(live);
  }
 }
}

function materialize(rec,a){
 const sites=rec.habitat.get(a.speciesId);
 if(!sites?.length)return;
 const site=sites[a.slot%sites.length];
 const {pouch,dependent,...traits}=compact(a);
 const live=rec.create({...site,...traits,foodSector:a.sectorKey},true);
 Object.assign(live,traits);
 live.hunger=live._calcHunger=1-(.65*a.energy+.35*a.satiation);
 return live;
}

function advanceColony(c,hour){
 const elapsed=Math.max(0,hour-c.hour);
 c.hour=hour;
 for(const a of c.residents){
  a.age+=elapsed;
  if(!a.dependent && a.lifeStage==='juvenile' && a.growth<1 && a.energy>.5){
   a.growth=Math.min(1,a.growth+elapsed/(.15*a.maxAge));
   a.sizeScale=.6+.4*a.growth;
   if(a.growth===1)a.lifeStage='adult';
  }
 }
 c.residents=c.residents.filter(a=>a.age<a.maxAge);
}

// Visit each known destination once in geographic order. Only its two
// immediate neighbours can donate. Their updated rosters feed the next visit.
export function exchangeHoppers(sim,hours,randomFor){
 const coast=new Map(sim.hopperColonies);
 for(const c of coast.values())advanceColony(c,sim.bioHours);
 for(const [key,rec] of sim.sectorRecords){
  const sites=rec.habitat?.get('beach-hopper');
  if(sites?.length)coast.set(key,{band:rec.band,sectorIdx:rec.sectorIdx,sites,residents:[],rec});
 }
 if(!coast.size)return;
 const live=new Set();
 for(const a of sim.agents){
  if(a.guild!=='beachHoppers'||!coast.get(a.sectorKey)?.rec)continue;
  live.add(a);
  if(a.alive!==false)coast.get(a.sectorKey).residents.push(a);
 }
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  const {band,sectorIdx,sites}=c,random=randomFor(sectorIdx);
  const adjacent=[coast.get(band+':'+(sectorIdx-1)),coast.get(band+':'+(sectorIdx+1))].filter(Boolean);
  const local={bioHours:sim.bioHours,ecology:sim.ecology,agents:c.residents.concat(...adjacent.map(d=>d.residents))};
  exchange(local,key,{band,sectorIdx,random,habitat:new Map([['beach-hopper',sites]])},hours);
  c.residents=local.agents.filter(a=>a.sectorKey===key);
  for(const d of adjacent)d.residents=d.residents.filter(a=>a.sectorKey!==key);
 }
 const retain=new Set();
 for(const c of coast.values()){
  if(!c.rec){
   c.residents=c.residents.map(a=>live.has(a)?compact(a):a);
   continue;
  }
  const rec=c.rec;
  if(rec.nurseries)rec.nurseries=rec.nurseries.filter(s=>s.parent.guild!=='beachHoppers'||c.residents.includes(s.parent));
  for(const a of c.residents){
   if(live.has(a))retain.add(a);
   else materialize(rec,a);
  }
  if(!rec.nurseries?.some(s=>s.parent.guild==='beachHoppers')){
   const parent=c.residents.find(a=>live.has(a) && a.sex==='F' && a.lifeStage==='adult');
   if(parent)registerNursery(rec,parent,sim.land);
  }
 }
 if(retain.size!==live.size)sim.agents=sim.agents.filter(a=>!live.has(a)||retain.has(a));
}

export function exchange(sim,key,rec,hours,skipHoppers=false) {
 const groups=new Map(),donors=new Map();
 for(const a of sim.agents) {
  if(a.alive===false || a.natalSite || a.dependent || (skipHoppers && a.guild==='beachHoppers'))continue;
  if(a.sectorKey!==key){
   if(a.guild==='beachHoppers' && sim.ecology?.foodAt && a.band===rec.band && Math.abs(a.sectorIdx-rec.sectorIdx)===1){
    let group=donors.get(a.sectorKey);
    if(!group){
     group={index:a.sectorIdx,count:0,available:[],stock:sim.ecology.foodAt(a.guild,a.sectorKey)};
     donors.set(a.sectorKey,group);
    }
    group.count++;
    if(group.stock>.02 && (a.brood?.phase??a.pouch?.phase??'inactive')==='inactive' && !a.carried && !a.isPlaced && !(a.airY>0) && a.movedHour!==sim.bioHours)group.available.push(a);
   }
   continue;
  }
  if(!groups.has(a.speciesId))groups.set(a.speciesId,[]);
  groups.get(a.speciesId).push(a);
 }
 const flow=sim.ecology?.energyFlow;
 const departures=new Set();
 let depleted;
 for(const [id,sites] of rec.habitat){
  const guild=sites[0].guild;
  if(skipHoppers && guild==='beachHoppers')continue;
  const localStock=sim.ecology?.foodAt?.(guild,key)??sim.ecology?.guilds[guild]??1;
  const hopper=guild==='beachHoppers';
  let stock=localStock;
  if(hopper){
   for(const group of donors.values()){
    group.available.sort((a,b)=>(a.homeAlong-b.homeAlong)*Math.sign(group.index-rec.sectorIdx));
    if(localStock<=.02 && group.available.length)stock=Math.max(stock,group.stock);
   }
  }
  const quality=Math.min(1.4,Math.sqrt(Math.max(0,stock-.02))*foodSupply(sim.ecology,guild,id,key));
  const capacity=sites.length * Math.min(1.35,Math.sqrt(quality));
  let residents=groups.get(id)??[];
  // Predation can exhaust the tissue pool before every representative
  // disappears. Retire stale residents without charging a second death.
  if(hopper && localStock<=.02 && residents.length){
   depleted=new Set(residents.filter(a=>!a.carried));
   residents=residents.filter(a=>a.carried);
  }
  const n=residents.length;
  const adults=residents.filter(a=>a.lifeStage==='adult' && a.energy>.45);
  // Vacant territories can be taken by surviving adults, including former young.
  if (rec.create && adults.length && calendarManaged(id) && !rec.nurseries?.some(s=>s.parent.speciesId===id)){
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
   // Hopper departures are charged by the destination during migration.
   if(hopper)continue;
   const probability=chance*(1-capacity*1.35/n);
   for(const a of residents){
    if(!a.carried &&
       !activeNest(a.brood) && !a.brood?.children.length && rec.random()<probability) departures.add(a);
   }
  }else if(n<capacity){
   // Integrate short-lived cohorts between AI ticks. Only independent,
   // reproductive adults contribute. Calendar breeders use their own clutches.
   const vacancy=1-n/capacity;
   const breeders=(hopper && localStock<=.02)||calendarManaged(id)||isFlier(guild) ? 0 : adults.length;
   // Emerging insects already paid for development in the regional solver.
   const emerging=sim.ecology?.fluxes?.flight?.rates[guild]?.emerged??0;
   const emergence=-Math.expm1(-hours*emerging/Math.max(.02,stock));
   const local=breeders ? -Math.expm1(-hours*12*breeders/(sites.length*adults[0].maxAge)) : 0;
   const migration=breeders ? Math.min(chance*.32, hours/adults[0].maxAge) : chance*.65;
   const arrival=migration*quality*vacancy;
   const birth=(local+emergence)*quality*vacancy;
   const occupied=hopper ? new Set(residents.map(a=>a.slot)) : null;
   let moved=0;
   for(let i=0;i<sites.length && (hopper || sim.agents.length<1800);i++){
    const roll=rec.random();
    if(roll>=arrival+birth)continue;
    if(hopper && roll>=birth){
     if(n+moved<capacity && moveHopper(sim,key,rec,sites,donors,n+moved,occupied)){
      moved++;
      if(flow){flow.emigrants++;flow.immigrants++;}
     }
     continue;
    }
    if(sim.agents.length>=1800)continue;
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
 if(depleted?.size)sim.agents=sim.agents.filter(a=>!depleted.has(a));
 if(departures.size){
  if(flow)flow.emigrants+=departures.size;
  sim.agents=sim.agents.filter(a=>!departures.has(a));
 }
}
