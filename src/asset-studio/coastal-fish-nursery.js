import {advanceHabitat,changeFood,feedingResponse,localStock,mealChannel,paidIntake,stageKeys} from './coastal-food.js';
import {waterActivity} from './coastal-climate.js';

// All four sizes share the same nutrient equivalent. The first three have
// no protected stock. They can drift through an empty school patch.
const [eggs,early,late]=stageKeys('baitfish',['eggs','early','late'],.18,[]);
export const pelagicStages=[eggs,early,late];
const water=[...pelagicStages,'baitfish','protozoa','plankton','marineOxygen','sedimentFood'];
export const firstLength=.0027,schoolLength=.019,youngDays=17;
const switchLength=.007;
const perDay=(schoolLength-firstLength)/youngDays;
const stages=[
 {length:(firstLength+switchLength)*.5,days:(switchLength-firstLength)/perDay},
 {length:(schoolLength+switchLength)*.5,days:(schoolLength-switchLength)/perDay}
];
const clamp=x=>Math.max(0,Math.min(1,x));
export const fishLength=a=>a.len*(a.sizeScale??1);
export function youngStage(eco,a){
 if(a.guild!=='baitfish'||!eco?.baitfishBudget?.young)return;
 const length=fishLength(a);
 if(length>0 && length<schoolLength)return length<switchLength?early:late;
}

// On an old save every previous hatch entered the school immediately.
// At the end of spin-up, carry only living stocks into the new accounting period.
export function openNursery(b,prior){
 b.early=prior?.early??0;
 b.late=prior?.late??0;
 b.young={opening:b.early+b.late,recruited:b.hatch,protists:0,plankton:0,
  assimilated:0,respiration:0,waste:0,mortality:0,advanced:0,
  sediment:0,overflow:0,oxygen:0,caught:0,observedDeaths:0,eggPredation:0};
}

export function nurseryErrors(b){
 const n=b.young;
 return {
  nursery:b.early+b.late-(n.opening+b.hatch+n.assimilated-n.mortality-n.caught-n.observedDeaths-n.recruited),
  digestion:n.protists+n.plankton-n.assimilated-n.waste-n.respiration,
  recycling:n.waste+n.mortality-n.sediment-n.overflow
 };
}

// An observed bite enters the existing predator audit under its prey species.
// The young share is excluded from adult removals in baitfishBalance.
export function takeYoung(eco,stage,key,amount,death=false){
 if(!key||!(amount>0)||!pelagicStages.includes(stage)||(death&&stage===eggs))return 0;
 const taken=-changeFood(eco,stage,key,-amount);
 eco.baitfishBudget.young[death?'observedDeaths':stage===eggs?'eggPredation':'caught']+=taken;
 return taken;
}

const oxygenFactor=o=>clamp((o-.02)/.42);
export const schoolTurnover=.75;
// The projected width left for a prey centre goes to zero at the gape.
// Use the model's body depth for fry. Assumptions are a 1 mm egg, a gape
// of 4% of body length and infrequent overlap with drifting young. Plankton
// has first use of handling time. All smaller fish share what remains.
export function schoolRation(length,spawn,small,large,zoo,oxygen,remaining=1){
 const gape=.04*length;
 const access=depth=>gape>depth?1-depth/gape:0;
 const egg=spawn*access(.001);
 const first=small*access(.24*stages[0].length);
 const last=large*access(.24*stages[1].length);
 const prey=egg+first+last;
 const free=1-feedingResponse(Math.max(0,zoo-.02));
 const fraction=prey>0?Math.min(remaining,free*oxygenFactor(oxygen)*feedingResponse(.01*prey))/prey:0;
 return {egg:egg*fraction,first:first*fraction,last:last*fraction};
}

function browse(row,key,share,eco,h,school){
 // 64 mm is the midpoint of the 50–78 mm schools. Only the unobserved
 // cohort is integrated here. An actual bite has already removed its eggs.
 const ration=schoolRation(.064,row[0],row[1],row[2],row[5],row[6],school.remaining);
 const capacity=Math.max(0,row[3]-.02)*school.effort;
 const demand=Math.min(row[0],capacity*ration.egg);
 const spawn=demand-paidIntake(eco,eggs,key,h,demand,mealChannel('baitfish'));
 const first=Math.min(row[1],capacity*ration.first),last=Math.min(row[2],capacity*ration.last);
 row[0]-=spawn;row[1]-=first;row[2]-=last;
 const n=eco.baitfishBudget.young;
 n.eggPredation+=share*spawn;
 n.caught+=share*(first+last);
 const meal=spawn+first+last;
 if(!meal)return;
 const gain=meal*school.yield,waste=meal*(1-school.yield-school.cost);
 const returned=Math.min(waste,Math.max(0,5-row[7]));
 row[3]+=gain;
 row[7]+=returned;
 school.eaten+=share*meal;
 school.returned+=share*returned;
}

// Gape and increasing search volume shift feeding from the smallest plankton
// toward larger copepods around 7 mm. Protists stand in for the smallest
// prey class. Zooplankton includes nauplii. These are relative model rates.
function preyResponse(length,micro,zoo,oxygen){
 const fraction=.82/(1+(length/switchLength)**4);
 const air=oxygenFactor(oxygen);
 const small=air*fraction*micro/(.028+micro);
 const large=air*(1-fraction)*zoo/(.22+zoo);
 return {small,large,air};
}
export function youngSupply(eco,key,length){
 const micro=Math.max(0,localStock(eco,'protozoa',key)-.02);
 const zoo=Math.max(0,localStock(eco,'plankton',key)-.02);
 const {small,large}=preyResponse(length,micro,zoo,localStock(eco,'marineOxygen',key));
 return clamp((small+large)/fullRation);
}

// Competing cohorts request from the opening stock. Scale by prey type and
// available oxygen before posting any growth, respiration or waste.
const feedingRate=.026,assimilation=.43,feedingCost=.25,fullRation=.68;
const development=ration=>clamp((ration-.12)/(fullRation-.12));
export function growFry(a,hours,supply,tempC){
 const old=fishLength(a);
 const length=Math.min(schoolLength,old+hours*waterActivity(tempC)*perDay/24*development(fullRation*supply));
 if(a.natalSite||a.dependent){
  a.width*=length/old;a.height*=length/old;
  a.len=length/(a.sizeScale??1);a.growth=(length-firstLength)/(schoolLength-firstLength);
 }else a.sizeScale=length/a.len;
}

// Three feeding sizes in the water between the spawning shelf and shore.
// Lengths are representative, in metres. As in the anchovy nursery they
// determine which share of the feeding effort can reach larger prey.
export const shelfNurseries={
 surfFish:{days:28,lengths:[.0032,.007,.014]},
 southernFlounder:{days:36,lengths:[.0034,.0055,.0085]}
};
const sizes=['early','middle','late'];
const sharedWater=[...water];
const pelagic=Object.entries(shelfNurseries).map(([guild,plan])=>{
 const start=sharedWater.length;
 sharedWater.push(...stageKeys(guild,sizes,.18,[]));
 const days=plan.days/plan.lengths.length;
 return {guild,start,days,lengths:plan.lengths,rate:.5/(24*days*assimilation*fullRation)};
});
export function openShelfNursery(guild,b,prior){
 if(!shelfNurseries[guild])return;
 // Keep known flounder stages. A legacy single pool has no age data.
 // Equal residence times give equal shares under steady throughflow.
 b.early=prior?.early??b.larvae/3;
 b.middle=prior?.middle??b.larvae/3;
 b.late=prior?.late??Math.max(0,b.larvae-b.early-b.middle);
 b.young={protists:0,plankton:0,assimilated:0,respiration:0,oxygen:0,
  mortality:0,waste:0,sediment:0,overflow:0};
}
export function shelfNurseryErrors(b){
 const n=b.young;
 return {stages:b.early+b.middle+b.late-b.larvae,
  larvalMeals:n.protists+n.plankton-n.assimilated-n.waste-n.respiration,
  larvalWaste:n.waste+n.mortality-n.sediment-n.overflow};
}

const oxygenCost=.12;
// Each age class competes for the same opening prey and oxygen. The shelf
// stages turn over in a third of their reference nursery time at full ration.
// Approximate half a unit of growth per stage. This bounds the amplification
// of long-lived cohorts even during continuous blooms.
function demand(groups,row,h,temp){
 const micro=Math.max(0,row[4]-.02),zoo=Math.max(0,row[5]-.02),o=row[6];
 let wantMicro=0,wantZoo=0;
 for(const g of groups){
  g.micro=g.zoo=0;
  const effort=h*temp*g.rate;
  for(let j=0;j<g.lengths.length;j++){
   const r=preyResponse(g.lengths[j],micro,zoo,o);
   g.response[j]=r;
   const exposure=row[g.start+j]*effort;
   g.micro+=exposure*r.small;
   g.zoo+=exposure*r.large;
  }
  wantMicro+=g.micro;
  wantZoo+=g.zoo;
 }
 const available=Math.min(micro,wantMicro)+Math.min(zoo,wantZoo);
 const breath=available>0?clamp((o-.02)/(oxygenCost*available)):0;
 return {m:wantMicro>0?breath*Math.min(1,micro/wantMicro):0,
  z:wantZoo>0?breath*Math.min(1,zoo/wantZoo):0};
}

function feed(groups,row,h,temp,marine,share){
 const {m,z}=demand(groups,row,h,temp);
 let debris=0;
 for(const g of groups){
  const n=g.book.young;
  const eaten=m*g.micro+z*g.zoo;
  row[4]-=m*g.micro;row[5]-=z*g.zoo;row[6]-=oxygenCost*eaten;
  n.protists+=share*m*g.micro;n.plankton+=share*z*g.zoo;
  n.assimilated+=share*assimilation*eaten;
  n.respiration+=share*feedingCost*eaten;
  n.oxygen+=share*oxygenCost*eaten;
  marine.meals+=share*eaten;
  marine.oxygenUse+=share*oxygenCost*eaten;
  const waste=eaten*(1-assimilation-feedingCost);
  n.waste+=share*waste;
  let deaths=0;
  // Oldest first. No hatchling can also mature on this step.
  for(let j=g.lengths.length-1;j>=0;j--){
   const i=g.start+j,r=g.response[j],opening=row[i],ration=m*r.small+z*r.large;
   const loss=opening*-Math.expm1(-h*(.0009+.034*(1-r.air)+.025*clamp(1-ration/.32)));
   const days=g.days??stages[j].days;
   const next=(opening-loss)*-Math.expm1(-h*temp*development(ration)/(24*days));
   row[i]+=opening*h*temp*g.rate*ration*assimilation-loss-next;
   if(g.guild&&j===g.lengths.length-1)g.recruits+=share*next;
   else row[i+1]+=next;
   if(!g.guild)n[j===0?'advanced':'recruited']+=share*next;
   deaths+=loss;
  }
  n.mortality+=share*deaths;
  g.debris=waste+deaths;
  debris+=g.debris;
 }
 const kept=debris>0?clamp((5-row[7])/debris):0;
 for(const g of groups){
  const n=g.book.young;
  n.sediment+=share*g.debris*kept;
  n.overflow+=share*g.debris*(1-kept);
 }
 row[7]+=kept*debris;
 marine.biodeposits+=share*kept*debris;
}

const schoolSizes=stages.map(s=>s.length);
// Offshore eggs mix before entering the surveyed water. After hatch each
// stage has its own patch weights. Late survivors join the mobile pool
// sampled by the existing patrol and trough settlement models.
export function progressNursery(eco,h,temp,spawn,school){
 const b=eco.baitfishBudget;
 const groups=[{start:1,lengths:schoolSizes,rate:feedingRate,book:b,response:[]}];
 for(const plan of pelagic){
  const book=eco.hunterBudgets[plan.guild];
  if(!book?.young||!(book.eggs||book.larvae))continue;
  groups.push({...plan,book,response:[],recruits:0,ready:book.eggs*-Math.expm1(-h/48)});
 }
 if(groups.length===1&&!spawn&&!b.eggs&&!b.early&&!b.late)return;
 const fraction=spawn>0?clamp(spawn/(eco.guilds.baitfish-.02)):0;
 const ready=-Math.expm1(-h/24);
 advanceHabitat(eco,groups.length>1?sharedWater:water,(row,key,share)=>{
  const laid=(row[3]-.02)*fraction;
  if(school)browse(row,key,share,eco,h,school);
  const air=oxygenFactor(row[6]);
  if(groups.length>1||row[1]+row[2]>0)feed(groups,row,h,temp,eco.marineBudget,share);
  for(const g of groups){
   const book=g.book;
   const developed=g.guild?g.ready:row[0]*ready,hatched=developed*air;
   const failed=developed-hatched;
   const returned=Math.min(failed,Math.max(0,5-row[7]));
   row[7]+=returned;
   eco.marineBudget.biodeposits+=share*returned;
   book.overflow+=share*(failed-returned);
   if(g.guild)book.sediment+=share*returned;
   else row[0]+=laid-developed;
   row[g.start]+=hatched;
   book.hatch+=share*hatched;
   book.failed+=share*failed;
  }
  row[3]-=laid;
  b.spawn+=share*laid;
 });
 for(const g of groups)if(g.guild){
  const a=g.book;
  a.eggs-=g.ready;
  a.larvae=a.early+a.middle+a.late;
  a.recruits+=g.recruits;
  eco.guilds[g.guild]+=g.recruits;
 }
}
