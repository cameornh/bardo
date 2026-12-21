import {foodSupply} from './coastal-diets.js';
import {PATCH_COUNT,relocateResident} from './coastal-food.js';
import {feedingCapacity} from './coastal-resident-fish.js';
import {youngStage} from './coastal-fish-nursery.js';

const guild='sheepsheadMinnows';
export const swaleWater=sim=>sim.swaleLevel??sim.ecology?.tide?.effectiveDatumM??sim.land?.climate?.seaLevelOffset??0;

// Test a direct crossing and two curved detours. Cache terrain, never
// connectivity. A falling waterline can close a route on the next sweep.
export function crossingHeight(land,a,b,cache){
 const key=[a.x,a.z,b.x,b.z].join(',');
 if(cache.has(key))return cache.get(key);
 const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
 let best=Infinity;
 for(const bend of [0,.18,-.18]){
  const steps=Math.max(2,Math.ceil(length*2.5));
  let crest=-Infinity;
  for(let i=0;i<=steps;i++){
   const t=i/steps,f=4*t*(1-t)*bend;
   crest=Math.max(crest,land.height(a.x+dx*t-dz*f,a.z+dz*t+dx*f));
   if(crest>=best)break;
  }
  best=Math.min(best,crest);
 }
 if(cache.size>=1024)cache.clear();
 cache.set(key,best);
 return best;
}

// A free-swimming fry can outlive the adult used to schedule its clutch.
// Keep its actual length as it changes from calendar to individual growth.
export function releaseMinnow(a,adultLength=.052){
 const ratio=a.len/adultLength;
 a.len=adultLength;
 a.width/=ratio;
 a.height/=ratio;
 a.sizeScale=ratio;
 a.growth=0;
 a.dependent=false;
 a.natalSite=null;
}
export function growJuvenile(a,hours,eco){
 if(!(hours>0)||youngStage(eco,a))return;
 // Size tracks growth of the existing stock. Meals already pay for tissue.
 if(a.guild==='racerunners' && eco){
  const supply=foodSupply(eco,a.guild,a.speciesId,a.sectorKey);
  hours*=Math.max(0,Math.min(1,(supply-.08)/.27));
 }
 const old=a.growth;
 a.growth=Math.min(1,old+hours/(.15*a.maxAge));
 a.sizeScale=a.guild===guild||a.guild==='rays'||a.guild==='coastalSharks'||a.guild==='baitfish'||a.guild==='surfFish'||a.guild==='redDrum'||a.guild==='spottedSeatrout'||a.guild==='southernFlounder'?1-(1-a.sizeScale)*(1-a.growth)/(1-old):.6+.4*a.growth;
 if(a.growth===1 && a.guild!=='surfFish' && a.guild!=='coastalSharks')a.lifeStage='adult';
}

function poolsFor(sim,key,c,hours,water){
 const pools=new Map(),eco=sim.ecology;
 for(const site of c.sites){
  const x=site.basinX,z=site.basinZ,id=x+','+z;
  if(!pools.has(id)){
   const bed=sim.land.height(x,z);
   pools.set(id,{key,c,x,z,bed,depth:water-bed,sites:[],fish:[]});
  }
  pools.get(id).sites.push(site);
 }
 const stock=eco.foodAt(guild,key),before=c.residents.length;
 const present=new Set(c.residents);
 let lost=0;
 c.residents=c.residents.filter(a=>{
  if(a.carried || a.isPlaced)return true;
  if(stock<=.02)return false;
  if(a.natalSite && !present.has(a.natalSite.parent))releaseMinnow(a);
  const p=pools.get(a.basinX+','+a.basinZ);
  if(!p)return true;
  // Brief drawdown can leave fish in shallow pockets. A sustained
  // dry bed removes the residents and the corresponding tissue once.
  a.dryHours=p.depth<.02?(a.dryHours??0)+hours:0;
  const brood=a.brood??a.pouch;
  if(p.depth<.02 && brood?.phase==='eggs')brood.remaining=0;
  if(a.dryHours>=1){lost++;return false;}
  p.fish.push(a);
  return true;
 });
 if(lost){
  eco.transfer(guild,null,(stock-.02)*lost/before/PATCH_COUNT,0,undefined,key);
  eco.energyFlow.deaths+=lost;
 }
 return [...pools.values()];
}

export function cycleSwales(sim,coast,hours,randomFor){
 const eco=sim.ecology;
 if(!eco?.foodAt || !(hours>0))return;
 const water=swaleWater(sim),land=sim.land,version=land._sandTerrainRef?.version;
 if(sim.swaleRoutes?.land!==land || sim.swaleRoutes.version!==version || sim.swaleRoutes.height!==land.height)
  sim.swaleRoutes={land,version,height:land.height,cache:new Map()};
 const ordered=[...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx);
 const groups=new Map(ordered.map(([key,c])=>[key,poolsFor(sim,key,c,hours,water)]));
 const oxygen=feedingCapacity(guild,eco.cycles.swaleDO);
 if(!oxygen)return;
 for(const [key,c] of ordered){
  const random=randomFor(c.sectorIdx);
  const food=Math.max(0,eco.foodAt('swaleLarvae',key)-.02);
  const quality=oxygen*food/(food+.2);
  const nearby=[-1,0,1].flatMap(i=>groups.get(c.band+':'+(c.sectorIdx+i))??[]);
  for(const p of groups.get(key)){
   if(p.depth<.1)continue;
   const free=p.sites.find(site=>!c.residents.some(a=>a.slot===site.slot));
   const vacancy=1-p.fish.length/p.sites.length;
   if(!free || random()>=-Math.expm1(-hours*quality*vacancy/4))continue;
   let donor,fish;
   for(const q of nearby){
    if(q===p || q.depth<.1 || q.fish.length<=p.fish.length+1 || q.fish.length<=(donor?.fish.length??0))continue;
    const candidate=q.fish.find(a=>!a.pocket && !a.confined && !a.dependent && !a.natalSite && !a.brood && !a.pouch && a.movedHour!==sim.bioHours);
    if(!candidate || crossingHeight(land,q,p,sim.swaleRoutes.cache)>water-.06)continue;
    donor=q;fish=candidate;
   }
   if(!fish)continue;
   if(key!==donor.key){
    if(!relocateResident(eco,guild,donor.key,key,donor.c.residents.length))continue;
    donor.c.residents.splice(donor.c.residents.indexOf(fish),1);
    c.residents.push(fish);
    eco.energyFlow.emigrants++;eco.energyFlow.immigrants++;
   }
   donor.fish.splice(donor.fish.indexOf(fish),1);
   p.fish.push(fish);
   Object.assign(fish,{slot:free.slot,sectorKey:key,sectorIdx:c.sectorIdx,foodSector:key,
    basinX:p.x,basinZ:p.z,homeX:p.x,homeZ:p.z,x:p.x,z:p.z,y:p.bed+.04,bedY:p.bed,
    vx:0,vy:0,vz:0,speed:0,movedHour:sim.bioHours,dryHours:0});
  }
 }
}
