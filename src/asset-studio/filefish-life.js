import {randomSequence} from './family.js';
import {PATCH_COUNT,localStock,changeFood,reserve} from './coastal-food.js';
import {admit,biomass,capacity,visitorAccount} from './raft-feeding.js';
import {obscured} from './animal-attention.js';

export const planehead={id:'planehead-filefish',name:'Planehead filefish',scientific:'Stephanolepis hispida',
 // Resident juvenile inlet class. Smaller pelagic young also arrive during recruitment.
 min:.046,max:.074,width:.155,height:.465,pace:2.45};

const {log,exp,expm1,min,max,sqrt,hypot}=Math;
export const year=365*24;
const K=.4/year;
const eggDiameter=.00047;
export const eggMass=1000*Math.PI/6*eggDiameter**3/PATCH_COUNT;
const yolk=.05;
// Short, shallow-bodied hatchlings deepen into the characteristic kite.
// Solve length from the same volume used for mass, food and contact.
const hatchDepth=.56;
export function depthRatio(L){
 const t=max(0,min(1,(L-.0016)/.008));
 return hatchDepth+(1-hatchDepth)*t*t*(3-2*t);
}
const hatchLength=eggDiameter/Math.cbrt(planehead.width*planehead.height*hatchDepth*(1+yolk));
const oxygen=(eco,key)=>max(0,localStock(eco,'marineOxygen',key)-reserve('marineOxygen'));
const thermal=eco=>1.45**(((eco.waterTempC??25)-25)/10);
const warm=eco=>max(0,min(1,((eco.waterTempC??25)-20)/6))*min(1,2*(eco.season?.summerPeak??1));
const lengthAt=(limit,h)=>limit-(limit-hatchLength)*exp(-K*h);

// Earlier cohorts can reach the same weed. Weight the small, plankton-
// feeding fraction by the offshore spawning season. The regional source
// is open, so local clutch losses cannot shut off immigration.
export function pelagicLength(sample,phase,eco){
 const pulse=eco.barrierWildlife ? .42*warm(eco) : 0;
 const earlier=randomSequence((phase*1e8)^0x731dc)()<pulse;
 const lo=earlier ? .006 : planehead.min,hi=earlier?planehead.min:planehead.max;
 return lo+sample*(hi-lo);
}

function classify(a){
 a.stage=a.lifeStage=a.len<.013?'larva':a.len<a.file.mature?'juvenile':'adult';
 a.file.settled=a.len>=a.file.settle;
}

// Adult growth and length at maturity use the Atlantic fits in SOURCES.
// The early transition, survival curve and individual spread are estimates.
// Sample the remaining hazard conditional on having reached the inlet alive.
export function developFilefish(a,history=0,settler=false){
 if(a.file)return;
 const rng=randomSequence((a.phase*1e8)^0x127ac1);
 a.sex=rng()<.5?'F':'M';
 const female=a.sex==='F',limit=(female ? .257 : .274)*(.95+.1*rng());
 const mature=(female ? .139 : .149)+.026*(rng()-.5);
 const settle=.076+.029*rng();
 if(settler)resize(a,max(a.len,settle));
 a.height=a.len*planehead.height*depthRatio(a.len);
 const age=-Math.log1p((hatchLength-a.len)/(limit-hatchLength))/K;
 // Finite support at six years permits exact lookback of surviving entrants.
 const span=2.65*year,tail=exp(-((6*year)**2-age*age)/span**2);
 const lifespan=sqrt(age*age-span**2*log(1-rng()*(1-tail)));
 a.age=age+history;
 a.file={limit,mature,settle,lifespan,roe:0,stress:0,broods:0,counted:false};
 if(history>0)resize(a,lengthAt(limit,a.age));
 classify(a);
}

function resize(a,length){
 const scale=length/a.len;
 a.len=length;a.width*=scale;a.height=length*planehead.height*depthRatio(length);a.pace*=scale;
}

function grow(a,desired,available,mass){
 if(!(available>0&&desired>0))return 0;
 const maxVolume=a.len**3*depthRatio(a.len)*(1+available/mass);
 let length=min(a.len+desired,Math.cbrt(maxVolume/depthRatio(a.len)));
 if(depthRatio(length)>depthRatio(a.len)&&length**3*depthRatio(length)>maxVolume){
  // Only the early change in body proportions makes this non-cubic.
  let lo=a.len,hi=length;
  for(let i=0;i<24;i++){
   const mid=(lo+hi)/2;
   if(mid**3*depthRatio(mid)>maxVolume)hi=mid;
   else lo=mid;
  }
  length=lo;
 }
 if(length<=a.len)return 0;
 resize(a,length);
 classify(a);
 return biomass(a)-mass;
}

const clutch=a=>Math.floor(.006*biomass(a)/eggMass);
const ready=a=>a.sex==='F'&&a.file.roe>=clutch(a)*eggMass;
const receptive=a=>a.stage==='adult'&&a.alive&&!a.carried&&!a.releaseAlarm&&a.state!=='escaping'&&a.nutrition?.fill>.32&&
 a.y<a.level&&a.y>=a.bedY&&a.y-a.bedY<2*a.len;

// Both pursuit and fertilisation need a clear path through the water.
// Look across sector edges. A remembered sighting alone cannot fertilise.
export function partner(a,neighbours,ctx,range=2.4){
 if(!receptive(a)||!warm(ctx.ecology)||a.sex==='F'&&!ready(a))return;
 let found;
 for(const p of neighbours){
  if(p.sex===a.sex||!receptive(p)||p.sex==='F'&&!ready(p))continue;
  const d=hypot(p.x-a.x,p.y-a.y,p.z-a.z);
  if(d>=range||obscured(ctx.land,a,p.x,p.y,p.z))continue;
  range=d;found=p;
 }
 return found;
}

function spawn(a,rec,ctx,b){
 const count=clutch(a),amount=count*eggMass;
 const seed=(a.phase*1e8)^Math.imul(++a.file.broods,1955371);
 a.file.roe-=amount;
 b.tissue-=amount;b.eggs+=amount;
 (rec.filefishEggs??=[]).push({count,x:a.x,z:a.z,radius:a.width,seed,sector:a.foodSector,
  id:'brood/'+a.id+'/'+a.file.broods,development:0,loss:0});
}

// A limiting, well-fed adult population enters with asynchronous ovaries.
// Reconstruct any clutch still incubating from the preceding thermal interval.
// A brood laid before the survey enters the ledger with its parent.
export function priorReproduction(a,rec,ctx){
 if(a.stage!=='adult'||a.sex!=='F')return;
 const eco=ctx.ecology;
 const rng=randomSequence(a.phase*1e8^0x74ca);
 const rate=warm(eco)*thermal(eco)/(24*14);
 const matureFor=log((a.file.limit-a.file.mature)/(a.file.limit-a.len))/K;
 const cycles=min(rng(),rate*matureFor);
 const mass=clutch(a)*eggMass;
 a.file.roe=cycles*mass;
 if(!(rate>0)||cycles/rate>=48/thermal(eco)||matureFor*rate<1||
    !partner({...a,file:{...a.file,roe:mass}},rec.raftAnimals,ctx,2*a.len))return;
 const b=admit(a,eco);
 a.file.roe+=mass;b.tissue+=mass;b.imports+=mass;
 spawn(a,rec,ctx,b);
 incubate(rec.filefishEggs.at(-1),ctx,cycles/rate);
}

function deposit(eco,b,key,amount){
 const kept=changeFood(eco,'sedimentFood',key,amount);
 eco.marineBudget.biodeposits+=kept;
 b.waste+=kept;b.overflow+=amount-kept;
}

// Debit food before changing dimensions. The cohort curve is an upper
// bound, never a source of free tissue. Eggs grow from the same surplus.
export function ageFilefish(a,rec,ctx,neighbours){
 const h=ctx.elapsedHours,eco=ctx.ecology,f=a.file;
 if(!f||!(h>0)||!a.alive||!a.nutrition)return;
 const b=admit(a,eco),mass=biomass(a),cap=capacity(a),store=a.nutrition;
 const wet=a.y<(ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel)&&a.y>=a.bedY;
 const air=wet?min(1,oxygen(eco,a.foodSector)/.18):0;
 a.age+=h;
 const deficit=max(0,1-store.fill/.12);
 f.stress=max(0,f.stress+h*((1-air)/3+deficit/48-air*min(.05,store.fill*.12)));
 if((f.stress>=1||a.age>=f.lifespan)&&!a.carried){
  a.alive=false;
  a.deathCause=f.stress>=1?(air<.5?'asphyxia':'starvation'):'senescence';
  const food=cap*store.fill,total=food+mass+f.roe;
  b.stored-=food;b.tissue-=mass+f.roe;
  if(ctx.leaveFish){
   b.carrion+=total;
   ctx.leaveFish(a,total);
  }else deposit(eco,b,a.foodSector,total);
  return;
 }
 const warmHours=h*thermal(eco)*air;
 const desired=(f.limit-a.len)*-expm1(-K*warmHours);
 const gain=grow(a,desired,cap*(store.fill-.2),mass);
 let left=cap*store.fill-gain;
 if(a.sex==='F'&&a.stage==='adult'){
  const target=clutch(a)*eggMass;
  const provision=min(max(0,left-.45*capacity(a)),max(0,target-f.roe),target*warm(eco)*warmHours/(24*14));
  f.roe+=provision;left-=provision;
 }
 const spent=cap*store.fill-left;
 b.stored-=spent;b.tissue+=spent;
 store.fill=left/capacity(a);
 if(air>.5&&ready(a)&&partner(a,neighbours,ctx,2*a.len))spawn(a,rec,ctx,b);
}

// Egg attachment is unknown. Resolve a small patch of oxygenated bottom
// water, with provisional two-day development and open pelagic dispersal.
function incubate(eggs,ctx,h){
 const eco=ctx.ecology;
 const level=ctx.sea?.height?.(eggs.x,eggs.z)??ctx.seaLevel;
 const supply=level>ctx.land.height(eggs.x,eggs.z)?min(1,oxygen(eco,eggs.sector)/.18):0;
 eggs.development+=h*thermal(eco)*supply/48;
 eggs.loss+=h*((1-supply)/4+.005);
}

export function advanceEggs(rec,ctx,birth){
 if(!rec.filefishEggs?.length||!(ctx.elapsedHours>0))return;
 const eco=ctx.ecology,b=visitorAccount(eco,planehead.id);
 for(let i=rec.filefishEggs.length-1;i>=0;i--){
  const eggs=rec.filefishEggs[i];
  incubate(eggs,ctx,ctx.elapsedHours);
  const viable=Math.round(eggs.count*exp(-eggs.loss));
  if(viable&&eggs.development<1)continue;
  rec.filefishEggs.splice(i,1);
  b.eggs-=eggs.count*eggMass;
  if(viable<eggs.count)deposit(eco,b,eggs.sector,(eggs.count-viable)*eggMass);
  // Geometric skips sample a binomial fraction retained in one 48 m
  // coastal cell. All other viable hatchlings enter the open Gulf.
  const random=randomSequence(eggs.seed),step=()=>1+Math.floor(Math.log1p(-random())/Math.log1p(-.00008));
  let count=0;
  for(let n=step();n<=viable;n+=step()){
   const a=birth(eggs,n,hatchLength,randomSequence(eggs.seed^Math.imul(n,230821)));
   a.nutrition={fill:yolk/.08,counted:true};
   a.file.counted=true;
   b.tissue+=biomass(a);b.stored+=capacity(a)*a.nutrition.fill;
   count++;
  }
  b.departures+=(viable-count)*eggMass;
 }
}

export function exportEggs(rec,eco){
 if(!rec.filefishEggs?.length)return;
 const b=visitorAccount(eco,planehead.id);
 for(const eggs of rec.filefishEggs){
  b.eggs-=eggs.count*eggMass;
  b.departures+=eggs.count*eggMass;
 }
}
