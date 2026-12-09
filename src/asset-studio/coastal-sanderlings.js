import {assignRecruit,PATCH_COUNT} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';

const guild='shorebirds';
export function newFlock(eco){
 const b=eco?.seabirdBudgets?.shorebirds;
 return {arrivals:b?.arrivals??0,departures:b?.departures??0,remaining:1,credit:0};
}

// Migration already moved the regional biomass. Follow the surviving fraction
// on departure and allocate returning birds from the unresolved coast only.
// These thresholds are representative weights, not measured body masses.
export function updateFlocks(sim,coast,hours){
 const eco=sim.ecology,b=eco?.seabirdBudgets?.shorebirds;
 if(!b)return;
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  const f=(c.rec??c).flock,stock=eco.foodAt(guild,key);
  const out=Math.max(0,b.departures-f.departures),back=Math.max(0,b.arrivals-f.arrivals);
  f.departures=b.departures;f.arrivals=b.arrivals;
  if(out){
   const local=Math.max(0,eco.guilds[guild]-.02);
   f.remaining*=local/(local+out);
   f.credit=0;
  }
  if(back)f.remaining=1;
  const supply=foodSupply(eco,guild,'sanderling',key);
  // Migration is a transfer, never a second mortality charge.
  c.residents=c.residents.filter(a=>a.carried || (stock>.02 && (!out || a.rank<f.remaining)));
  const count=c.residents.length;
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*Math.max(-2,1-supply/.18));
   return a.shortageHours<36*(1+a.rank);
  });
  const lost=count-c.residents.length;
  if(lost){
   eco.transfer(guild,null,(stock-.02)*lost/count/PATCH_COUNT,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
  const capacity=flockCapacity(c.sites.length,supply);
  if(c.residents.length>=capacity){f.credit=0;continue;}
  // Use the same first visible rank (.3 / slots) and regional biomass
  // scale as the display census. Food-poor stretches intercept fewer birds.
  f.credit+=back*Math.min(1,supply/.35);
  const mass=.65*.3/c.sites.length;
  while(back && f.credit>=mass && c.residents.length<capacity){
   const site=c.sites.find(s=>!c.residents.some(a=>a.slot===s.slot));
   if(!site || !assignRecruit(eco,guild,key,mass)){f.credit=0;break;}
   const {slot,homeAlong,len,width,height,speciesId,color,accent}=site;
   c.residents.push({slot,homeAlong,len,width,height,speciesId,color,accent,guild,sectorKey:key,
    sectorIdx:c.sectorIdx,band:c.band,rank:(slot+.3)/c.sites.length,age:0,maxAge:2920*24,
    lifeStage:'adult',growth:1,sizeScale:1,energy:.58,satiation:.45,shortageHours:0,movedHour:sim.bioHours});
   f.credit-=mass;
   eco.energyFlow.immigrants++;
  }
  if(c.residents.length>=capacity)f.credit=0;
 }
}

export const flockCapacity=(slots,supply)=>supply<.18?0:Math.min(slots,Math.ceil(slots*supply));
