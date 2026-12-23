import {changeFood,PATCH_COUNT} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';
import {spendReserve} from './coastal-reproduction.js';

import {REED_TILE} from './wetland.js';
import {SPECIES_BY_ID} from './coastal-flora.js';

export const racerunnerHatchling={lifeStage:'juvenile',growth:.2,sizeScale:.68};

// Keep a compact root location, never a reference to a rendered plant.
export function findDuneRefuge(land,x,z,tiles){
 if(!land.crowns)return null;
 const radius=6;
 let best=radius**2,root=null;
 // Search the entire circle, including a closer plant across a tile edge.
 for(let tx=Math.floor((x-radius)/REED_TILE);tx<=Math.floor((x+radius)/REED_TILE);tx++){
  for(let tz=Math.floor((z-radius)/REED_TILE);tz<=Math.floor((z+radius)/REED_TILE);tz++){
   const key='dune/'+tx+'/'+tz;
   if(!tiles.has(key))tiles.set(key,land.crowns(tx,tz));
   for(const p of tiles.get(key)){
    const d=(p.x-x)**2+(p.z-z)**2;
    if(d>=best || p.y<=(land.climate?.seaLevelOffset??0)+.08)continue;
    const species=SPECIES_BY_ID.get(p.speciesId);
    if(!species || species.guild==='wetland' || p.size*species.minClearance*p.vitality<.12)continue;
    root={x:p.x,z:p.z,y:p.y};
    best=d;
   }
  }
 }
 return root;
}

export function usableRefuge(eco,key,root,water){
 return !!root && root.y>water+.04 && (eco?.foodAt?.('duneFloraVigor',key)??1)>.28;
}

// Adults can retreat to higher beach. A buried brood cannot move. Durations
// and food thresholds are accelerated simulation parameters.
export function cycleDuneBroods(sim,coast,hours,randomFor,guild){
 const lizard=guild==='racerunners',id=lizard?'racerunner':'tiger-beetle';
 const eco=sim.ecology,budget=eco?.duneHunterBudgets?.[guild];
 if(!budget)return;
 const clutch=budget.audit?.clutch;
 const water=eco.tide?.effectiveDatumM??sim.land?.climate?.seaLevelOffset??0;
 const pending=budget.larvae??=[];
 for(const [key,c] of coast){
  const dry=c.sites.filter(site=>site.bedY>water+.005);
  c.exposed=lizard?dry.filter(site=>usableRefuge(eco,key,site.refuge,water)):dry;
  const count=c.residents.length,stock=eco.foodAt(guild,key)-.02;
  c.supply=foodSupply(eco,guild,id,key);
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   if(stock<=0)return false;
   a.floodHours=Math.max(0,(a.floodHours??0)+hours*(dry.length?-2:1));
   const deprived=c.supply<.08 || (lizard && !c.exposed.length);
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*(deprived?1:-1));
   if(lizard)return a.floodHours<6+6*a.rank && a.shortageHours<(a.lifeStage==='juvenile'?48:96)*(1+a.rank);
   return a.floodHours<8+8*a.rank && a.shortageHours<48+48*a.rank;
  });
  const lost=count-c.residents.length;
  if(lost && stock>0){
   // Let the local withdrawal clamp the final loss exactly. Subtracting
   // the reserve here can otherwise leave a tiny, still fertile weight.
   const loss=lost===count?eco.guilds[guild]:stock*lost/count/PATCH_COUNT;
   eco.transfer(guild,null,loss,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
 }
 // Keep the tissue off the adult menu until emergence. Flooded burrows
 // pause development, then recycle their contents if inundation persists.
 budget.larvae=pending.filter(b=>{
  const c=coast.get(b.key);
  if(!c){budget.exports+=b.mass;if(clutch)clutch.exported+=b.mass;return false;}
  const nest=c.sites.find(s=>s.slot===b.slot);
  const dry=nest && nest.bedY>water+.005;
  const covered=!lizard || usableRefuge(eco,b.key,nest?.refuge,water);
  b.flood=Math.max(0,b.flood+hours*(dry?-2:1));
  b.age+=hours;
  // Eggs develop on yolk. Burrowing beetle larvae need local prey.
  const heat=Math.max(0,Math.min(1,((eco.sandTempC??28)-16)/12));
  if(dry)b.progress+=hours*(lizard?heat:Math.min(1,c.supply/.35));
  if(b.flood>=24 || b.age>=24*120){
   if(clutch)clutch.lost+=b.mass;
   budget.mortality+=b.mass;
   eco.energyFlow.withdrawn+=b.mass;
   eco._distribute(b.mass,null,0,b.key,0,false,guild);
   return false;
  }
  if(!dry || !covered || b.progress<24*(lizard?48:30) || c.supply<.08 || eco.guilds[guild]+b.mass>5)return true;
  let site=c.exposed.find(s=>!c.residents.some(a=>a.slot===s.slot));
  // A hatchling can share its parents' refuge before dispersal.
  if(!site && lizard && !c.residents.some(a=>a.slot>=c.sites.length))
   site={...nest,slot:nest.slot+c.sites.length};
  if(!site)return true;
  changeFood(eco,guild,b.key,b.mass);
  if(clutch)clutch.hatched+=b.mass;
  const {slot,homeAlong,len,width,height}=site;
  c.residents.push({speciesId:id,guild,slot,homeAlong,len,width,height,sectorKey:b.key,
   sectorIdx:c.sectorIdx,band:c.band,age:0,maxAge:b.maxAge,sex:b.sex,rank:b.rank,
   ...(lizard?racerunnerHatchling:{lifeStage:'adult',growth:1,sizeScale:1}),energy:.65,satiation:.6,movedHour:sim.bioHours});
  eco.recordBirth(guild,true);
  return false;
 });
 if(!(hours>0))return;
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  if(!c.exposed.length || c.supply<.15 || budget.larvae.length>=PATCH_COUNT ||
     budget.larvae.some(b=>b.key===key))continue;
  const ready=a=>a.lifeStage==='adult' && !a.carried && a.energy>.5 && a.age>=24*(lizard?180:7);
  const female=c.residents.find(a=>a.sex==='F' && ready(a));
  const male=c.residents.find(a=>a.sex==='M' && ready(a));
  if(!female||!male)continue;
  const random=randomFor(c.sectorIdx+1000003);
  const warmth=Math.max(0,Math.cos(2*Math.PI*((eco.season?.day??155)-190)/365));
  if(random()>=-Math.expm1(-hours*warmth*Math.min(1,c.supply/.4)/(24*(lizard?35:14))))continue;
  const site=c.exposed[Math.floor(random()*c.exposed.length)];
  const share=(eco.foodAt(guild,key)-.02)/c.residents.length;
  const mass=-changeFood(eco,guild,key,-.12*share/PATCH_COUNT);
  if(!(mass>0))continue;
  if(clutch)clutch.laid+=mass;
  spendReserve(female,.24,eco);
  spendReserve(male,.04,eco);
  budget.larvae.push({key,slot:site.slot,mass,age:0,flood:0,progress:0,
   rank:random(),sex:random()<.5?'M':'F',maxAge:female.maxAge});
 }
}
