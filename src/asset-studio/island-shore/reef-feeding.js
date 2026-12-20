// Matching surveys run on the biology clock. Reading a render tile never
// changes abundance. Only surveyed 48 m food patches need an exact count.
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../coastal-climate.js';
import {FAUNA_SECTOR_M as span,trackHabitat} from '../coastal-food.js';
import {REED_TILE as size} from '../wetland.js';
import {randomSequence} from '../family.js';
import {coralSite} from './crown-coral.js';
import {mouths} from './crown-growth.js';

const reefs=new WeakMap();
const sector=(x,z)=>'gulf:'+Math.floor((x*ax+z*az)/span);

export function coralRandom(land,tx,tz,lamp){
 let n=(Math.imul(tx,1597334677)^Math.imul(tz,3812015801)^land.seed^(lamp?0x2741de:0xc09a1))>>>0;
 n=Math.imul(n^(n>>>16),2246822519);
 return randomSequence((n^(n>>>13))>>>0);
}

export function bindReef(eco,terrain){
 if(!eco?.sketchWildlife||!terrain?.shoreDistance)return;
 const land=terrain.depositionHabitat??terrain;
 if(reefs.get(eco)?.land!==land)reefs.set(eco,{land,beds:new Map()});
}

function survey(reef,key){
 const {beds,land}=reef;
 if(beds.has(key))return beds.get(key);
 const along=(Number(key.slice(5))+.5)*span;
 let x=ax*along,z=az*along;
 for(let i=0;i<3;i++){
  const d=-64-land.shoreDistance(x,z);x+=nx*d;z+=nz*d;
 }
 const sites=[];
 // Allow for shoreline meanders either side of the middle of the sector.
 for(let i=Math.floor((x-91)/size);i<=Math.floor((x+91)/size);i++){
  for(let j=Math.floor((z-91)/size);j<=Math.floor((z+91)/size);j++){
   if(Math.abs(((i+.5)*ax+(j+.5)*az)*size-along)>span/2+size*.71)continue;
   const random=coralRandom(land,i,j,false),s=coralSite(land,i*size,j*size,size,random,false);
   if(s&&sector(s.x,s.z)===key)sites.push({id:s.x+','+s.z,count:mouths(random)});
  }
 }
 if(beds.size>=128)beds.delete(beds.keys().next().value);
 beds.set(key,sites);
 return sites;
}

export function noteColony(props,g,remaining=g.sections){
 const eco=props.ecology;
 if(!eco?.sketchWildlife||!g.coral.attached)return;
 props.view.garden?.fauna?.sim.beforeWorldEdit?.('coral disturbance');
 const c=g.coral.colony,key=sector(c.x,c.z);
 trackHabitat(eco,'plankton',key);
 eco.reefEdits[c.id]={key,removed:c.mouths-remaining.filter(k=>k.mouth&&!k.spent&&!k.shed).length,
  closedUntil:g.manual?.held&&remaining.length?Infinity:eco.ecoHours+.08*Math.max(0,g.coral.retract??0)};
}

export function feedingMouths(eco,key){
 if(!eco.sketchWildlife)return 0;
 // Background includes the bay as well as Gulf habitat. Unresolved Gulf
 // sectors use an expected four colonies at the mean crown size.
 if(!key)return 31;
 if(!key.startsWith('gulf:'))return 0;
 const reef=reefs.get(eco);
 if(!reef)return 62;
 let count=0;
 for(const site of survey(reef,key)){
  const edit=eco.reefEdits?.[site.id];
  if(!edit||edit.closedUntil<=eco.ecoHours)count+=Math.max(0,site.count-(edit?.removed??0));
 }
 return count;
}

// Opening zooplankton only. Feeding saturates at high prey density.
// Respiration and rejected food return to the same water and sediment.
export function filterCoral(eco,key,row,h,share,prey,activity){
 const count=feedingMouths(eco,key);
 if(!(count>0&&prey>0))return 0;
 const meal=Math.min(prey,h*activity*count*.00036*prey/(.36+prey));
 const budget=eco.marineBudget;
 row[2]-=meal;row[0]+=.21*meal;row[4]+=.36*meal;
 budget.filterFeeding+=share*.43*meal;
 budget.coralFeeding=(budget.coralFeeding??0)+share*meal;
 return meal;
}
