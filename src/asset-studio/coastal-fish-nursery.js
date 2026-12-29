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

function feed(row,h,temp,b,marine,share){
 const micro=Math.max(0,row[4]-.02),zoo=Math.max(0,row[5]-.02),o=row[6];
 const air=oxygenFactor(o);
 const effort=h*temp*feedingRate;
 const a=preyResponse(stages[0].length,micro,zoo,o);
 const c=preyResponse(stages[1].length,micro,zoo,o);
 const wantMicro=effort*(row[1]*a.small+row[2]*c.small);
 const wantZoo=effort*(row[1]*a.large+row[2]*c.large);
 const oxygenCost=.12;
 const available=Math.min(micro,wantMicro)+Math.min(zoo,wantZoo);
 const breath=available>0?clamp((o-.02)/(oxygenCost*available)):0;
 const m=wantMicro>0?breath*Math.min(1,micro/wantMicro):0;
 const z=wantZoo>0?breath*Math.min(1,zoo/wantZoo):0;
 const eaten=m*wantMicro+z*wantZoo;
 const n=b.young;
 row[4]-=m*wantMicro;row[5]-=z*wantZoo;row[6]-=oxygenCost*eaten;
 n.protists+=share*m*wantMicro;n.plankton+=share*z*wantZoo;
 n.assimilated+=share*assimilation*eaten;
 n.respiration+=share*feedingCost*eaten;
 n.oxygen+=share*oxygenCost*eaten;
 marine.meals+=share*eaten;
 marine.oxygenUse+=share*oxygenCost*eaten;
 const waste=eaten*(1-assimilation-feedingCost);
 n.waste+=share*waste;
 let deaths=0;
 // Oldest first, so a survivor cannot cross both boundaries in one step.
 for(let i=2;i>=1;i--){
  const r=i===1?a:c,opening=row[i],ration=m*r.small+z*r.large;
  const loss=opening*-Math.expm1(-h*(.0009+.034*(1-air)+.025*clamp(1-ration/.32)));
  const next=(opening-loss)*-Math.expm1(-h*temp*development(ration)/(24*stages[i-1].days));
  row[i]+=opening*effort*ration*assimilation-loss-next;
  row[i+1]+=next;
  n[i===1?'advanced':'recruited']+=share*next;
  deaths+=loss;
 }
 n.mortality+=share*deaths;
 const returned=Math.min(waste+deaths,Math.max(0,5-row[7]));
 row[7]+=returned;
 marine.biodeposits+=share*returned;
 n.sediment+=share*returned;
 n.overflow+=share*(waste+deaths-returned);
}

// One pass over disjoint 48 m stretches and their pooled remainder. Adults
// fund eggs where they live. Eggs cannot feed or hatch on the spawning step.
export function progressNursery(eco,h,temp,spawn,school){
 const b=eco.baitfishBudget;
 if(!spawn&&!b.eggs&&!b.early&&!b.late)return;
 const fraction=spawn>0?clamp(spawn/(eco.guilds.baitfish-.02)):0;
 const ready=-Math.expm1(-h/24);
 advanceHabitat(eco,water,(row,key,share)=>{
  const laid=(row[3]-.02)*fraction;
  if(school)browse(row,key,share,eco,h,school);
  const developed=row[0]*ready,hatched=developed*oxygenFactor(row[6]);
  const failed=developed-hatched;
  if(row[1]+row[2]>0)feed(row,h,temp,b,eco.marineBudget,share);
  const returned=Math.min(failed,Math.max(0,5-row[7]));
  row[7]+=returned;
  eco.marineBudget.biodeposits+=share*returned;
  b.overflow+=share*(failed-returned);
  row[3]-=laid;
  row[0]+=laid-developed;
  row[1]+=hatched;
  b.spawn+=share*laid;b.hatch+=share*hatched;b.failed+=share*failed;
 });
}
