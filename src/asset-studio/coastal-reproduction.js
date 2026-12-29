import {raccoonHead} from './raccoon-form.js';
import {nightSearch} from './woodland-foraging.js';
import {covers} from './shorebird-families.js';
import {eatRaidMeal,spendRaidFood} from './coastal-raid-food.js';
import {visibleTarget} from './animal-attention.js';
import {billLandmarks} from './beach-birds.js';
import {plantBlocks} from './plant-sight.js';

// Energy is a fraction of an adult's reserve. Counts represent nursery cohorts
// for broadcast spawners, individual offspring for the bird scrapes.
const investment={nest:.059,nursery:.105,attached:.027,pelagic:.018,brooding:.044,pouch:.021,buried:.052};
export function spendReserve(parent,amount,eco){
 if(parent.raidFood)spendRaidFood(parent,amount,'breeding');
 parent.energy=Math.max(0,(parent.energy??1)-amount);
 if(eco?.energyFlow)eco.energyFlow.breedingCost+=amount;
}

export function fundBrood(site,eco){
 const {parent,plan}=site,unit=investment[plan.type];
 const available=Math.max(0,(parent.energy??1)-.19);
 const count=Math.min(plan.count,Math.floor(available/unit));
 spendReserve(parent,count*unit,eco);
 if(plan.type==='nest'&&eco?.energyFlow)eco.energyFlow.nestEggs+=count;
 return count;
}

export function activeNest(site){
 return site?.phase==='eggs' ? (site.remaining??site.plan.count)>0 :
  site?.phase==='young' && site.children.some(a=>a.alive!==false);
}

// Adult and chick reserves represent different body sizes. A fish reserved
// in the bill has already been withdrawn from the local school.
export function provisionChick(adult,chick,dt,eco,billOnly=false){
 const carried=adult.billMeal??0;
 const available=carried+(billOnly?0:.38*Math.max(0,(adult.satiation??0)-.24));
 const cost=Math.min(dt*.14*.38,available,.38*Math.max(0,1-chick.satiation));
 if(!(cost>0))return 0;
 const delivered=Math.min(carried,cost);
 if(delivered)adult.billMeal-=delivered;
 if(adult.raidFood)spendRaidFood(adult,cost-delivered,'shared');
 adult.satiation-=cost-delivered;
 chick.satiation+=cost/.38;
 if(eco?.energyFlow)eco.energyFlow.provisioned+=cost;
 return cost;
}

export function chickMetabolism(a,dt,ctx){
 if(dt<=0||a.alive===false)return;
 const digest=Math.min(a.satiation??.4,dt*.012);
 a.satiation=Math.max(0,(a.satiation??.4)-digest);
 a.energy=Math.min(1,(a.energy??.6)+digest*.88-dt*(.004+.002*(1-a.growth)));
 if(a.energy<=0){
  a.energy=0;a.alive=false;a.visibility=0;a.deathCause='starvation';
  ctx.onDeath?.(a,'starvation');
 }
}

// Only a nearby, unguarded scrape or a very young chick is accessible.
// Shelter shortens discovery distance. The adult has to actually be there.
function exposed(raider,site,p,ctx){
 if(raider.kind==='raccoon'&&!nightSearch(ctx.land.climate))return false;
 const adult=site.parent;
 if(adult===raider||raider.brood===site||!activeNest(site))return false;
 if(site.phase==='young'&&(raider.speciesId==='laughing-gull'||!p.downy||p.alive===false||
    p.carried||p.growth>.25||p.len>raider.len*3))return false;
 if(site.care)return !covers(adult,p)&&!covers(site.mate,p)&&ctx.land.height(p.x,p.z)>=(ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel)-.02;
 if(adult.alive!==false&&!adult.carried&&!adult.airborne&&adult.state!=='afloat'&&
    Math.hypot(adult.x-p.x,adult.z-p.z)<1.25)return false;
 return ctx.land.height(p.x,p.z)>=(ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel)-.02;
}

// The renderer and the brood ledger both retain the first N shells.
export function broodPoint(p,land,index){
 if(p.phase!=='eggs')return {x:p.x,y:p.y,z:p.z,radius:p.width*(p.sizeScale??1)/2};
 const i=index??(p.remaining??p.plan.count)-1;
 const shell=p.clutch?.[i*p.clutch.length/p.plan.count];
 const x=shell?shell[0]:p.x,z=shell?shell[2]:p.z;
 const radius=shell?Math.hypot(shell[6],shell[8]):.018;
 return {x,y:land.height(x,z)+.71*radius,z,radius};
}

// A clutch is one food target. Sample its remaining shells individually,
// from the midpoint of the eye stalks or the current bird head pose.
function sightFraction(raider,site,p,ctx){
 const length=(raider.len??0)*(raider.sizeScale??1),yaw=raider.yaw??0;
 const eye=raider.kind==='raccoon'?raccoonHead(raider).eye:raider.speciesId==='laughing-gull'?billLandmarks(raider).eye:{
  x:raider.x+.34*length*Math.cos(yaw),z:raider.z+.34*length*Math.sin(yaw),
  y:raider.y+.56*(raider.height??0)*(raider.sizeScale??1)*(raider.alertStage===1?1.55:1.22+.24*(raider.gazeWeight||0))};
 const eggs=site===p,count=eggs?(site.remaining??site.plan.count):1;
 const dx=p.x-eye.x,dz=p.z-eye.z,d=Math.hypot(dx,dz)||1;
 let visible=0;
 for(let i=0;i<count;i++){
  const {x,y,z,radius}=broodPoint(p,ctx.land,i);
  for(const offset of [-.6,0,.6]){
   const target={x:x-offset*radius*dz/d,y,z:z+offset*radius*dx/d};
   if(visibleTarget(ctx.land,eye,target)&&!plantBlocks(ctx,eye,target))visible++;
  }
 }
 return visible/(3*count);
}

const detailedSight=ctx=>ctx.nestCare&&ctx.plantSites&&ctx.plantAssets;
export function broodTarget(raider,ctx,limit2){
 if(!ctx.nests||ctx.paused||raider.isPlaced||raider.hunger<.34||ctx.time<(raider.digestUntil??0))return;
 let best;
 for(const site of ctx.nests){
  const eggs=site.phase==='eggs';
  if(!activeNest(site))continue;
  const adult=site.parent;
  for(const p of eggs?[site]:site.children){
   const d2=(raider.x-p.x)**2+(raider.z-p.z)**2;
   if(d2>=limit2||d2>36)continue;
   const reach=(.6+5.4*raider.hunger)*(eggs?1:1-3*p.growth);
   if(d2>=reach*reach||!exposed(raider,site,p,ctx))continue;
   if(detailedSight(ctx)){
    // Apparent area falls as distance squared. Meteorological range
    // describes the distance at which only 2% contrast remains.
    const contrast=ctx.weather?.visibilityM>0?.02**(Math.sqrt(d2)/ctx.weather.visibilityM):1;
    if(d2>=reach*reach*contrast*sightFraction(raider,site,p,ctx))continue;
   }else{
    const cover=ctx.ecology?.foodAt?.('duneFloraVigor',adult.sectorKey)??1;
    if(d2>=(reach*Math.exp(-.78*cover))**2)continue;
   }
   limit2=d2;best=p;
  }
 }
 return best;
}

export function raidBrood(raider,target,ctx){
 if(ctx.nestCare&&(raider.alive===false||raider.carried||raider.airborne||raider.releaseAlarm||raider.alertStage>=2))return false;
 if(ctx.paused||raider.isPlaced||ctx.time<(raider.digestUntil??0))return false;
 if(raider.kind==='raccoon'){
  const tip=raccoonHead(raider).nose,p=broodPoint(target,ctx.land);
  if(!raider.stride?.contacts||!(tip.distanceTo(p)<=p.radius+.035*raider.len*(raider.sizeScale??1)))return false;
 }else if(Math.hypot(raider.x-target.x,raider.z-target.z)>.26)return false;
 const egg=target.phase==='eggs',site=egg?target:target.natalSite;
 if(!site||raider.hunger<.34||(!egg&&(site.phase!=='young'||!site.children.includes(target)))||!exposed(raider,site,target,ctx))return false;
 if(detailedSight(ctx)&&!sightFraction(raider,site,target,ctx))return false;
 const gain=egg?.32:.48,eco=ctx.ecology;
 const fraction=eco?.recordNestRaid?.(raider.guild,site.parent.guild,egg,gain,site.parent.sectorKey,site)
  ??eco?.recordPredation?.(raider.guild,site.parent.guild,gain,undefined,site.parent.sectorKey)??1;
 if(!(fraction>0))return false;
 if(egg)site.remaining--;
 else {target.alive=false;target.visibility=0;target.deathCause='predation';}
 if(eco?.energyFlow)eco.energyFlow[egg?'eggsTaken':'chicksTaken']++;
 raider.digestUntil=ctx.time+9+gain*12;
 if(ctx.nestCare)eatRaidMeal(raider,gain*fraction);
 else{
  raider.satiation=Math.min(1,raider.satiation+gain*fraction);
  raider.energy=Math.min(1,raider.energy+.35*gain*fraction);
 }
 raider.captures=(raider.captures??0)+1;
 raider.feedTimer=1.3;raider.state='feeding';raider.stateLabel=egg?'feeding on a nest egg':'feeding on a hatchling';
 return true;
}
