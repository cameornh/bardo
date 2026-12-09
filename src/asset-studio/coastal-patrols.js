import {predators} from './coastal-predators.js';
import {foodSupply,meadowEdge} from './coastal-diets.js';
import {assignRecruit,PATCH_COUNT} from './coastal-food.js';
import {spendReserve} from './coastal-reproduction.js';

// Normalize the same surviving canopy used by pinfish and shrimp. Adults
// can hunt open shoals, but young trout rely more heavily on structural cover.
export function patrolCover(eco,guild,key){
 if(guild==='southernFlounder'){
  const grass=eco?.canopyAt?.(key)??1;
  return .55+.45*meadowEdge(grass);
 }
 if(guild!=='spottedSeatrout')return 1;
 return Math.max(0,Math.min(1,((eco?.canopyAt?.(key)??1)-.15)/.85));
}
export function patrolQuality(eco,guild,key,supply){
 return supply*(.6+.4*patrolCover(eco,guild,key));
}

// The regional budget already contains the arrivals and hatches. Accumulate
// only the share produced while this patrol is known, never an old season.
export function newPatrol(eco,guild){
 const b=eco?.hunterBudgets?.[guild];
 return {recruits:b?.recruits??0,arrivals:b?.arrivals??0,spawn:b?.spawn??0,hatch:b?.hatch??0,failed:b?.failed??0,
  offshore:0,eggs:0,young:0,returned:0,settled:0};
}

function enter(sim,key,c,scale,random){
 const site=c.sites[0],slot=c.residents.some(a=>a.slot===0)?1:0;
 const {len,width,height,speciesId,guild,color,accent}=site;
 c.residents.push({speciesId,guild,sectorKey:key,band:c.band,sectorIdx:c.sectorIdx,
  slot,homeAlong:site.homeAlong,color,accent,len,width,height,
  age:0,maxAge:(guild==='rays'?3650:guild==='coastalSharks'?4380:predators[speciesId].lifespan)*24,rank:.15+.7*random(),lifeStage:scale<1||guild==='coastalSharks'?'juvenile':'adult',
  growth:scale<1?0:1,sizeScale:scale,energy:.65,satiation:.6,sex:random()<.5?'F':'M',
  shortageHours:0,movedHour:sim.bioHours});
}

// A representative juvenile is one tenth the reference length. Patrol and
// nursery thresholds are model weights in units of the local biomass index.
const juvenileMass=.001,returnMass=.05;
export function updatePatrols(sim,coast,hours,randomFor,guild,{id,patrol}){
 const eco=sim.ecology,b=eco?.hunterBudgets?.[guild];
 if(!b)return;
 const ordered=[...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx||a[1].band.localeCompare(b[1].band));
 const ready=a=>a.lifeStage==='adult' && !a.carried && a.energy>.45;
 // Resolve all losses before selecting mates, independent of load order.
 for(const [key,c] of ordered){
  const stock=eco.foodAt(guild,key),count=c.residents.length;
  const food=foodSupply(eco,guild,id,key),cover=patrolCover(eco,guild,key);
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   if(stock<=.02)return false;
   const shelter=a.lifeStage==='juvenile' ? .18+.82*cover : .6+.4*cover;
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*Math.max(-2,1-food*shelter/.12));
   return a.shortageHours<(a.lifeStage==='juvenile'?36:72)*(1+a.rank);
  });
  const lost=count-c.residents.length;
  if(lost && stock>.02){
   eco.transfer(guild,null,(stock-.02)*lost/count/PATCH_COUNT,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
 }
 for(const [key,c] of ordered){
  const p=(c.rec??c)[patrol],random=randomFor(c.sectorIdx);
  const incoming=Math.max(0,b.arrivals-p.arrivals),spawn=Math.max(0,b.spawn-p.spawn),hatch=Math.max(0,b.hatch-p.hatch);
  const failed=Math.max(0,b.failed-p.failed);
  p.failed=b.failed;
  p.arrivals=b.arrivals;p.spawn=b.spawn;p.hatch=b.hatch;
  const supply=foodSupply(eco,guild,id,key);
  const habitat=Math.min(1,supply/.4),cover=patrolCover(eco,guild,key);
  if(guild==='southernFlounder'){
   // Spawning was paid offshore. A vacant bed can receive drifting young
   // even without a resident pair. Never replay a pulse on a later visit.
   const flux=Math.max(0,b.recruits-(p.recruits??b.recruits));
   p.recruits=b.recruits;
   p.young+=flux*habitat*cover;
  }
  const female=c.residents.find(a=>ready(a)&&a.sex==='F');
  // A single patrol covers one stretch. Adjacent adults can meet at its edge.
  if(guild!=='southernFlounder' && spawn && female && c.residents.length<2){
   for(const i of [c.sectorIdx,c.sectorIdx-1,c.sectorIdx+1]){
    const mate=coast.get(c.band+':'+i)?.residents.find(a=>ready(a)&&a.sex==='M');
    if(!mate)continue;
    const funded=Math.min(2*juvenileMass-p.eggs-p.young,spawn*habitat);
    if(funded>0){
     p.eggs+=funded;
     spendReserve(female,.09*funded/juvenileMass,eco);
     spendReserve(mate,.03*funded/juvenileMass,eco);
    }
    break;
   }
  }
  // Follow the fraction of the regional clutch that finished incubation.
  // Failed eggs cannot hatch when oxygen or plankton later recovers.
  const total=b.eggs+hatch+failed;
  if(total>0){
   // Only the sheltered fraction settles here. Unassigned recruits
   // remain in the regional stock, never banked for a later bed recovery.
   p.young+=p.eggs*hatch/total*cover;
   p.eggs*=b.eggs/total;
  }
  if(!habitat || c.residents.length>=2){p.eggs=0;p.young=0;}
  if(p.young>=juvenileMass-1e-12 && assignRecruit(eco,guild,key,juvenileMass)){
   enter(sim,key,c,.1,random);
   p.young=0;p.eggs=0;p.settled++;
   eco.recordBirth(guild,true);
  }
  p.offshore=c.residents.length||!habitat||c.sites[0].transit?0:p.offshore+patrolQuality(eco,guild,key,incoming*habitat);
  if(p.offshore>=returnMass && assignRecruit(eco,guild,key,returnMass)){
   enter(sim,key,c,1,random);
   p.offshore=0;p.returned++;
   eco.energyFlow.immigrants++;
  }
 }
}
