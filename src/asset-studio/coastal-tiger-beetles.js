import {changeFood,PATCH_COUNT} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';
import {spendReserve} from './coastal-reproduction.js';

const guild='tigerBeetles',id='tiger-beetle';

// Adults can retreat to higher beach. A buried brood cannot move. Durations
// and food thresholds are accelerated simulation parameters.
export function cycleBeetles(sim,coast,hours,randomFor){
 const eco=sim.ecology,budget=eco?.duneHunterBudgets?.[guild];
 if(!budget)return;
 const water=eco.tide?.effectiveDatumM??sim.land?.climate?.seaLevelOffset??0;
 const pending=budget.larvae??=[];
 for(const [key,c] of coast){
  c.exposed=c.sites.filter(site=>site.bedY>water+.005);
  const count=c.residents.length,stock=eco.foodAt(guild,key)-.02;
  c.supply=foodSupply(eco,guild,id,key);
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   if(stock<=0)return false;
   a.floodHours=Math.max(0,(a.floodHours??0)+hours*(c.exposed.length?-2:1));
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*(c.supply<.08?1:-1));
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
  if(!c){budget.exports+=b.mass;return false;}
  const dry=c.exposed.some(s=>s.slot===b.slot);
  b.flood=Math.max(0,b.flood+hours*(dry?-2:1));
  b.age+=hours;
  if(dry)b.progress+=hours*Math.min(1,c.supply/.35);
  if(b.flood>=24 || b.age>=24*120){
   budget.mortality+=b.mass;
   eco.energyFlow.withdrawn+=b.mass;
   eco._distribute(b.mass,null,0,b.key,0,false,guild);
   return false;
  }
  if(!dry || b.progress<24*30 || c.supply<.08 || eco.guilds[guild]+b.mass>5)return true;
  const site=c.exposed.find(s=>!c.residents.some(a=>a.slot===s.slot));
  if(!site)return true;
  changeFood(eco,guild,b.key,b.mass);
  const {slot,homeAlong,len,width,height}=site;
  c.residents.push({speciesId:id,guild,slot,homeAlong,len,width,height,sectorKey:b.key,
   sectorIdx:c.sectorIdx,band:c.band,age:0,maxAge:b.maxAge,sex:b.sex,rank:b.rank,
   lifeStage:'adult',growth:1,sizeScale:1,energy:.65,satiation:.6,movedHour:sim.bioHours});
  eco.recordBirth(guild,true);
  return false;
 });
 if(!(hours>0))return;
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  if(!c.exposed.length || c.supply<.15 || budget.larvae.length>=PATCH_COUNT ||
     budget.larvae.some(b=>b.key===key))continue;
  const ready=a=>a.lifeStage==='adult' && !a.carried && a.energy>.5 && a.age>=24*7;
  const female=c.residents.find(a=>a.sex==='F' && ready(a));
  const male=c.residents.find(a=>a.sex==='M' && ready(a));
  if(!female||!male)continue;
  const random=randomFor(c.sectorIdx+1000003);
  const warmth=Math.max(0,Math.cos(2*Math.PI*((eco.season?.day??155)-190)/365));
  if(random()>=-Math.expm1(-hours*warmth*Math.min(1,c.supply/.4)/(24*14)))continue;
  const site=c.exposed[Math.floor(random()*c.exposed.length)];
  const share=(eco.foodAt(guild,key)-.02)/c.residents.length;
  const mass=-changeFood(eco,guild,key,-.12*share/PATCH_COUNT);
  if(!(mass>0))continue;
  spendReserve(female,.24,eco);
  spendReserve(male,.04,eco);
  budget.larvae.push({key,slot:site.slot,mass,age:0,flood:0,progress:0,
   rank:random(),sex:random()<.5?'M':'F',maxAge:female.maxAge});
 }
}
