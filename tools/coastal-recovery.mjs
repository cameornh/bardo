// CPU reference experiments only. Use the production clock and food web without
// rendering or advancing the user's world. All stock units are normalized.
import {CoastalEcologySim,GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {originError} from '../src/asset-studio/coastal-origins.js';
import {passageError} from '../src/asset-studio/coastal-migration.js';
import {marshError} from '../src/asset-studio/coastal-marsh.js';
import {preyTransferError} from '../src/asset-studio/coastal-meal-audit.js';
import {seedCacheErrors} from '../src/asset-studio/coastal-dunes.js';
import {nestResiduals,raidResiduals} from '../src/asset-studio/coastal-nest-audit.js';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {baitTransferError} from '../src/asset-studio/coastal-baitfish.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {seasonalRegime} from '../src/asset-studio/coastal-climate.js';
import {lunarClockHours} from '../src/asset-studio/coastal-astronomy.js';
import {feedingRates,foodSupply} from '../src/asset-studio/coastal-diets.js';

export const site='gulf:0';
export function world(seed=2187,day=1){
 const e=new CoastalEcologySim();
 e.reset(seed,{dayOfYear:day,airTemperature:seasonalRegime(day).meanAirTempC});
 return e;
}
export function advance(e,day,hour,h,storm=0){
 const speed=storm===true?36:storm;
 const airTemperature=seasonalRegime(day).meanAirTempC;
 // These historical experiments advance the lunar clock twice per solar
 // hour (date + elapsed time). Keep their high/low-water comparison, but
 // integrate continuously instead of jumping at weather block boundaries.
 const lunarHours=lunarClockHours({dayOfYear:day,solarHour:hour})+e.ecoHours;
 e.step(h,{dayOfYear:day,solarHour:hour,airTemperature,lunarHours},
  {speed:speed||5+1.5*Math.cos(day*.12),heading:65},
  storm?{pressureHpa:965,surfaceWetness:1,stormDarkness:.85,rainRateMmHr:32,rainIntensity:1}:null,{dated:true,tideRate:2});
}
export function residuals(e){
 const {wrackError,litterError,carrionError}=e.shoreBalance();
 const worst=balance=>Math.max(...Object.values(balance).map(Math.abs));
 return {baitfish:worst(e.baitfishBalance()),baitTransfers:baitTransferError(e),shrimpTransfers:preyTransferError(e,'seagrassShrimp',e.shrimpBudget),
  marsh:marshError(e),
  ...(e.origins?{origins:originError(e.origins)}:{}),
  dragonletTransfers:preyTransferError(e,'dragonlets',e.flierBudgets.dragonlets),
  gnatTransfers:preyTransferError(e,'sandGnats',e.flierBudgets.sandGnats),
  kelpFlyTransfers:preyTransferError(e,'kelpFlies',e.flierBudgets.kelpFlies),
  racerunnerTransfers:preyTransferError(e,'racerunners',e.duneHunterBudgets.racerunners),
  ...(e.groundNest?{groundBeeTransfers:worst(nestResiduals(e,'sweatBees'))}:{}),
  beeTransfers:worst(nestResiduals(e,'bees')),spiderTransfers:worst(nestResiduals(e,'spiders')),
  seedStores:worst(seedCacheErrors(e)),mouseTransfers:worst(nestResiduals(e,'mice')),coachwhipTransfers:worst(nestResiduals(e,'snakes')),
  ...(e.insects?.['seaside-grasshopper']?{grasshopperTransfers:insectTransferError(e,'seaside-grasshopper')}:{}),
  cricketTransfers:insectTransferError(e,'sand-field-cricket'),
  coneheadTransfers:insectTransferError(e,'marsh-conehead'),
  beetleTransfers:preyTransferError(e,'tigerBeetles',e.duneHunterBudgets.tigerBeetles),
  ghostCrabTransfers:preyTransferError(e,'ghostCrabs',e.ghostCrabBudget),
  hopperTransfers:preyTransferError(e,'beachHoppers',e.hopperBudget),
  hermitTransfers:preyTransferError(e,'hermitCrabs',e.shoreCrabBudgets.hermitCrabs),
  fiddlerTransfers:preyTransferError(e,'fiddlerCrabs',e.shoreCrabBudgets.fiddlerCrabs),
  periwinkleTransfers:preyTransferError(e,'marshPeriwinkles',e.molluskBudgets.marshPeriwinkles),
  scallopTransfers:preyTransferError(e,'bayScallops',e.molluskBudgets.bayScallops),
  coquinaTransfers:preyTransferError(e,'coquinaClams',e.molluskBudgets.coquinaClams),
  moleTransfers:preyTransferError(e,'moleCrabs',e.moleCrabBudget),
  crabTransfers:preyTransferError(e,'swimmingCrabs',e.swimmingCrabBudget),
  hunters:Math.max(...Object.keys(e.hunterBudgets).map(k=>worst(e.hunterBalance(k)))),
  nestRaids:worst(raidResiduals(e)),
  seabirds:Math.max(...Object.keys(e.seabirdBudgets).map(k=>worst(e.seabirdBalance(k)))),
  carrion:Math.abs(carrionError),insects:Math.max(...Object.keys(e.insectBudgets).map(k=>Math.abs(e.insectBalance(k)))),
  dunes:Math.max(...Object.keys(e.duneBudgets).map(k=>Math.abs(e.duneBalance(k)))),
  duneHunters:Math.max(...Object.keys(e.duneHunterBudgets).map(k=>Math.abs(e.duneHunterBalance(k)))),
  fliers:Math.max(...Object.keys(e.flierBudgets).map(k=>Math.abs(e.flierBalance(k)))),
  shoreCrabs:Math.max(Math.abs(e.shoreCrabBalance('fiddlerCrabs')),Math.abs(e.shoreCrabBalance('hermitCrabs'))),
  residentFish:Math.max(...Object.keys(e.fishBudgets).map(k=>Math.abs(e.fishBalance(k)))),
  mollusks:Math.max(...Object.keys(e.molluskBudgets).map(k=>Math.abs(e.molluskBalance(k)))),shrimp:Math.abs(e.shrimpBalance()),swimmingCrabs:Math.abs(e.swimmingCrabBalance()),moleCrabs:Math.abs(e.moleCrabBalance()),ghostCrabs:Math.abs(e.ghostCrabBalance()),hoppers:Math.abs(e.hopperBalance()),wrack:Math.abs(wrackError),litter:Math.abs(litterError),marine:Math.abs(e.marineBalance()),
  migration:passageError(e)};
}
export function census(e){
 // Effective number of equally abundant guilds, not species richness.
 const total=GUILD_KEYS.reduce((sum,k)=>sum+e.guilds[k],0);
 let entropy=0;
 for(const k of GUILD_KEYS){
  const p=e.guilds[k]/total;
  if(p>0)entropy-=p*Math.log(p);
 }
 return {meadow:e.meadowCover,grass:e.cycles.seagrassHealth,shrimp:e.guilds.seagrassShrimp,
  turbidity:e.cycles.waterTurbidity,cover:Object.values(e.succession.cover).reduce((a,b)=>a+b,0),
  scrub:e.succession.cover.scrub,diversity:Math.exp(entropy),
  passages:Object.values(e.migration).reduce((sum,c)=>sum+c.visits,0)};
}
export function endurance(storms,years=20,seed=2187){
 const e=world(seed),errors={},ranges={},samples=[];
 let previous;
 for(let d=0;d<365*years;d++){
  const day=d%365+1;
  // A twelve-hour late summer storm every fifth year, followed by four
  // uninterrupted years. Both branches have identical daylight and tides.
  for(let hour=0;hour<24;hour+=6){
   const storm=storms && Math.floor(d/365)%5===0 && day===245 && hour<12;
   advance(e,day,hour,6,storm);
   const row=census(e);
   let change=0,total=0;
   for(const k of GUILD_KEYS){
    const n=e.guilds[k];
    if(previous){change+=Math.abs(n-previous[k]);total+=n+previous[k];}
   }
   previous={...e.guilds};
   row.turnover=total?change/total:0;
   for(const [k,v] of Object.entries({...row,...e.guilds})){
    if(!Number.isFinite(v))throw Error('Invalid '+k+' on day '+d);
    const range=ranges[k]??=[v,v];
    range[0]=Math.min(range[0],v);
    range[1]=Math.max(range[1],v);
   }
   for(const [k,v] of Object.entries(residuals(e)))errors[k]=Math.max(errors[k]??0,v);
   samples.push(row);
  }
 }
 return {years,storms,seed,errors,ranges,samples};
}

// Six-hour samples. Require an entire week inside the tolerance band to
// reject transient crossings. A missing response is not instant recovery.
export function recovery(control,trial,key,start,end,tolerance=.05){
 let peak=0,peakAt=start,run=0,recovered=null;
 for(let i=start;i<end;i++){
  const delta=trial[i][key]/control[i][key]-1;
  if(!Number.isFinite(delta))throw Error('Invalid ratio for '+key);
  if(Math.abs(delta)>Math.abs(peak)){peak=delta;peakAt=i;}
  if(Math.abs(delta)>tolerance){run=0;recovered=null;}
  else if(++run===29)recovered=(i-28-start+1)*6;
 }
 return {peak,peakHour:(peakAt-start+1)*6,recoveryHours:Math.abs(peak)>tolerance?recovered:null};
}

export function compareYears(control,trial){
 if(control.seed!==trial.seed||control.years!==trial.years||control.storms||!trial.storms)
  throw Error('Expected matching calm and disturbed runs');
 const events=[];
 for(let year=0;year<trial.years;year+=5){
  const start=(365*year+244)*4,end=Math.min(trial.samples.length,start+5*365*4);
  const row={year:year+1};
  for(const key of ['meadow','grass','shrimp','turbidity','cover','scrub','diversity'])
   row[key]=recovery(control.samples,trial.samples,key,start,end);
  events.push(row);
 }
 const summary=({samples,...info})=>({...info,final:samples.at(-1)});
 return {control:summary(control),storm:summary(trial),events};
}

// Feeding potential, not a count of attacks. Local substrate and regional
// populations are reported separately to expose differences in scale.
function measure(e){
 const {intake,crabMeals}=feedingRates(e.resources,e.guilds,e,.25);
 const effort=k=>(e.guilds[k]-.02)*foodSupply(e,k,undefined,site);
 return {wrack:e.foodAt('wrack',site),regionalWrack:e.resources.wrack,
  crabIntake:Object.values(crabMeals).reduce((a,b)=>a+b,0),crabHoppers:crabMeals.beachHoppers,crabMoleCrabs:crabMeals.moleCrabs,localCrabs:e.foodAt('ghostCrabs',site),birdIntake:intake.shorebirds*(e.guilds.shorebirds-.02),
  mineralization:e.fluxes.wrackMineralization,
  localHoppers:e.foodAt('beachHoppers',site),hoppers:e.guilds.beachHoppers,crabForaging:effort('ghostCrabs'),
  birdForaging:(e.guilds.shorebirds-.02)*foodSupply(e,'shorebirds',undefined,site),guano:e.fluxes.guanoInput,
  nutrients:e.foodAt('duneNutrients',site),vigor:e.foodAt('duneFloraVigor',site),
  cover:census(e).cover};
}

export function shoreTrial({seed=2187,pulse=0,exclude=false,shortage=false}={}){
 // Run the swash-feeding contrast while sanderlings winter on the Gulf.
 const day=60,e=world(seed,day),samples=[],errors={};
 // Give both arms the same patch history before the experimental landing.
 e.depositFood('wrack',site,.0001);
 e.step(1,{dayOfYear:day,solarHour:5});
 if(pulse)e.depositFood('wrack',site,pulse);
 let removed=0,exported=0;
 for(let i=0;i<=96*4;i++){
  const hour=i/4;
  if(hour<24){
   // Exclude consumers down to the solver's protected refuge. Remove
   // stranded material at the boundary without converting it into litter.
   if(exclude){
    const exportedHoppers=e.guilds.beachHoppers-.02;
    removed+=exportedHoppers;
    e.hopperBudget.exports+=exportedHoppers;
    e.guilds.beachHoppers=.02;
   }
   if(shortage){
    const wash=Math.max(0,e.resources.wrack-.08);
    e.resources.wrack-=wash;
    e.shoreBudget.remobilized+=wash;
    exported+=wash;
   }
  }
  samples.push({hour,...measure(e)});
  for(const [k,v] of Object.entries(residuals(e)))errors[k]=Math.max(errors[k]??0,v);
  if(hour<96)advance(e,day+Math.floor((hour+6)/24),(hour+6)%24,.25);
 }
 return {samples,errors,removed,exported};
}

export function contrasts(base,trial){
 const result={};
 for(const key of Object.keys(base.samples[0])){
  if(key==='hour')continue;
  let peak=0,peakHour=0,min=Infinity,max=-Infinity;
  for(const [i,row] of trial.samples.entries()){
   const delta=row[key]-base.samples[i][key];
   if(!Number.isFinite(delta))throw Error('Invalid response for '+key);
   if(Math.abs(delta)>Math.abs(peak)){peak=delta;peakHour=row.hour;}
   min=Math.min(min,row[key]);max=Math.max(max,row[key]);
  }
  result[key]={peak,peakHour,min,max};
 }
 return result;
}

export function residency(seed=2187){
 // Same total and location of deposits. Vary whether the largest
 // deposit arrives before or after the explicit habitat budget fills.
 const run=first=>{
  const e=world(seed,155);
  if(first)e.depositFood('wrack',site,.05);
  for(let i=10;i<80;i++)e.depositFood('wrack','gulf:'+i,.0001);
  if(!first)e.depositFood('wrack',site,.05);
  const before=measure(e);
  advance(e,155,6,6);
  return {before,after:measure(e),errors:residuals(e)};
 };
 return {first:run(true),last:run(false)};
}

// Vary wind while holding rain and pressure fixed between storm arms.
export function meadowTrial(seed,startDay,speed){
 const e=world(seed,startDay),samples=[],errors={};
 for(let d=0;d<365;d++){
  const day=(startDay-1+d)%365+1;
  for(let hour=0;hour<24;hour+=6){
   advance(e,day,hour,6,d===0 && hour<12?speed:0);
   if([12,96,336,2160,8760].includes(d*24+hour+6))
    samples.push({hours:d*24+hour+6,...census(e)});
  }
  for(const [key,v] of Object.entries(residuals(e)))errors[key]=Math.max(errors[key]??0,v);
 }
 return {seed,startDay,speed,samples,errors};
}

// Repeat the same seeded stretch under each treatment. Comparing neighbouring
// stretches directly confounds the treatment with natural wrack retention.
export function duneTrial(seed,treatment){
 const e=world(seed),samples=[],errors={};
 e.depositFood('wrack',site,.0001);
 for(let d=0;d<480;d++){
  if(treatment==='added')e.depositFood('wrack',site,.05);
  if(treatment==='removed'){
   const exported=-changeFood(e,'wrack',site,-e.resources.wrack);
   e.shoreBudget.remobilized+=exported;
  }
  for(let hour=0;hour<24;hour+=6)advance(e,d%365+1,hour,6);
  if((d+1)%90===0||d===479){
   const {pioneer,foredune,scrub}=e.succession.patches[site];
   samples.push({day:d+1,foredune,total:pioneer+foredune+scrub});
  }
  for(const [key,v] of Object.entries(residuals(e)))errors[key]=Math.max(errors[key]??0,v);
 }
 return {seed,treatment,samples,errors};
}
