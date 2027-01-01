import {lunarClockHours} from './coastal-astronomy.js';
import {broodState} from './horseshoe-life.js';
import {splitBenthos,bedFluxes,meadowWalkers} from './coastal-bed-stocks.js';
import {openNursery,openShelfNursery,takeYoung} from './coastal-fish-nursery.js';
import {startDeposits,advanceDeposits,production,rebaseDeposits} from './coastal-deposits.js';
import {advanceDrift} from './pelagic-drift.js';
import {startOrigins,advanceOrigins,landingRate,ecologyHoursPerSecond} from './coastal-origins.js';
import {shoreSketches,sketchDiets} from './sketch-fauna/residents.js';
import {activityClimate,guildActivity} from './wildlife-activity.js';
import {advanceMarsh,startMarsh,restoreMarsh,noteScrapes} from './coastal-marsh.js';
import {strandBudget,recordMeal,recordSwashMeal,recordCrabMix,startPreyAudit,auditBedMeals} from './coastal-meal-audit.js';
import {duneHunters,isDuneHunter,startDuneHunters,duneRates,duneCost,duneYield,migrateDuneHunters} from './coastal-dune-hunters.js';
import {fliers,adultCrowding,gnatsPerSector,fliesPerSector,dragonletsPerSector,isFlier,startFliers,distributeFliers,flightHabitats,flightRates,settleFliers,flightCost,flightYield,flightBalance} from './coastal-fliers.js';
import {residentFish,isResidentFish,linkResidentFish,startFish,residentFishRates,fishCost,fishYield} from './coastal-resident-fish.js';
import {isBivalve,isMollusk,linkMollusks,mollusks,molluskRates,molluskCost,molluskYield,startMollusks} from './coastal-mollusks.js';
import {bedCrowding,bedMouths,troughFish,shoreMouths,shoreCrabs,isShoreCrab,shoreYield,startShoreCrabs,shoreCrabRates,shoreCost,grassShrimpRates,shrimpYield,shrimpDissolvedShare,shrimpFeedingCost,startCrabBudget,settleCrabs,crabBalance,swimmingCrabRates,swimmerYield,swimmerFeedingCost} from './coastal-crab-budget.js';
import {swashClearing,moleYield,moleFeedingCost,moleCrabRates} from './coastal-mole-crabs.js';
import {crabFeedingCost,crabYield,startGhostCrabs,ghostCrabRates,settleGhostCrabs,ghostCrabBalance} from './coastal-ghost-crabs.js';
import {strandMouths,hopperYield,feedingCost,startHoppers,hopperRates,settleHoppers,hopperBalance} from './coastal-hoppers.js';
import {woodlandMeal} from './woodland-foraging.js';
import {birdMortality,birdYield,guanoShare,isSeabird,legacyConsumer,linkSeabirds,seabirdBalance,seabirdRates,settleSeabirds,startSeabirds} from './coastal-seabirds.js';
import {waders,waderGuilds,waderLoss,localShare,waderRation} from './coastal-waders.js';
import {hunterBalance,hunterMortality,hunterRates,hunterYield,isHunter,settleHunters,startHunters} from './coastal-hunter-budget.js';
import {recordBaitMeal,startBaitAudit,drifterFeedingCost,baitMortality,baitFeedingCost,baitYield,baitfishBalance,baitfishRates,settleBaitfish,startBaitfish} from './coastal-baitfish.js';
import {initialMeadow,meadowAt,suspensionAt} from './coastal-meadow.js';
import {bedSuspension,advancePlankton,stocksFor,marineBudget,marineBalance} from './coastal-plankton.js';
import {noteShoreLevel,exposedShare,startCarrion,reserveCarrion,advanceCarrion,carrionBalance} from './coastal-carrion.js';
import {crabStock,swimmingSpecies,finiteColony,changeFood,creditMeal,mealChannel,localStock,mixFood,openingWrack,PATCH_COUNT,takeStage} from './coastal-food.js';
import {changeWrack,restoreWrackBudget} from './wrack-stock.js';
import {blueOnlyPrey,acceptsPrey,localOffset,bedMeal,dietFor,feedingRates,hourlyLocalMeal,hourlyNectar,splitPreyCredits} from './coastal-diets.js';
import {advanceMigration,initialMigration,visitorStrike,openPassages} from './coastal-migration.js';
import {initialOffshore,drifterUnits} from './gulf-offshore.js';
import {advanceDrifters,initialDrifters} from './gulf-recruitment.js';
import {initialSuccession} from './coastal-succession.js';
import {linkDuneFamilies,advanceDunes,initialDunes,nectarMass,startDuneBudgets,duneBalance,duneWithdrawal,ensureNestAudits} from './coastal-dunes.js';
import {startInsectAudit} from './coastal-insect-audit.js';
import {advanceBottomHunt,advanceMeadowVisits} from './bottom-forage.js';
import {advanceBankLitter} from './bank-litter.js';
import {advanceWrackHunt} from './wrack-hunt.js';
import {advanceSurfaceHunt} from './swale-emergence.js';
import {advanceInsects,initialInsects,insectMass,insectCatch,startInsectBudgets,insectBalance,seaside,darkling,birdHopper} from './coastal-insects.js';
// Self-balancing macroscopic Gulf Coast barrier-island ecosystem solver calibrated to
// St. Andrews State Park / Shell Island, Florida (30.13°N, 85.73°W).
// Couples:
// - NOAA diurnal microtidal harmonics, Ekman wind setup & wave-runup overwash pulses
// - Marine-to-terrestrial allochthonous wrack, seabird guano & lupine N fixation -> soil nutrients
// - Ghyben-Herzberg freshwater lens recharge vs storm overwash salinity
// - Nearshore wave resuspension <-> benthic bivalve & seagrass clarity feedback
// - Interdunal swale photosynthesis / reaeration / warm-night respiration dissolved oxygen (DO)
// - Aeolian sand mobility <-> dune grass stabilization & moderate burial stimulation
// - Seasonal phenology & multi-trophic food web integrated via bounded RK2.
import {
 DEFAULT_COASTAL_CLIMATE,
 ALONG_DIR_X, ALONG_DIR_Z, INLAND_DIR_X,
 INLAND_DIR_Z,
 climateHydrology,
 coastalDatum,gulfTideState,stationPressure,
 seasonalRegime,waterActivity,
 nightLight,nightFraction,solarGeometry
} from './coastal-climate.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function intervalClimate(climate,elapsed,tideRate=1){
 const hour=climate.solarHour+elapsed;
 const days=Math.floor(hour/24);
 const day=(climate.dayOfYear??DEFAULT_COASTAL_CLIMATE.dayOfYear)-1+days;
 const c={...climate,dayOfYear:1+((day%365)+365)%365,solarHour:hour-24*days};
 if(climate.lunarHours!=null)c.lunarHours+=elapsed*tideRate;
 return c;
}

export const RESOURCE_KEYS = ['wrack', 'plankton','phytoplankton','microbes','dissolvedOrganics','protozoa','meiofauna','sedimentFood','bedWorms','epiphytes', 'benthicAlgae', 'swaleLarvae'];
const integratedResources=[...RESOURCE_KEYS,'marineNutrients','marineOxygen'];
export const GUILD_KEYS = [
 'moleCrabs', 'beachHoppers', 'ghostCrabs', 'fiddlerCrabs', 'swimmingCrabs',
 'hermitCrabs', 'seagrassShrimp', ...duneHunters,
 'sandGnats', 'kelpFlies', 'dragonlets', 'baitfish', 'surfFish', 'redDrum', 'spottedSeatrout', 'southernFlounder', ...residentFish,
 ...mollusks, 'shorebirds', 'laughingGulls', 'royalTerns', 'rays', 'coastalSharks'
];
const localCounts={...strandMouths,...shoreMouths,...bedMouths,...troughFish,sandGnats:gnatsPerSector,kelpFlies:fliesPerSector,dragonlets:dragonletsPerSector};
// Keep the existing loss channels so pending credits survive a save upgrade.
function lossChannel(k){
 if(isSeabird(k)||k==='shorebirds'||waders[k])return 'birdLoss';
 if(k==='baitfish')return 'baitLoss';
 if(isHunter(k))return 'hunterLoss';
 if(k==='swimmingCrabs'||k==='seagrassShrimp')return 'bedLoss';
 return 'residentLoss';
}

export const CYCLE_KEYS = [
 'detritusPool', 'duneNutrients', 'swaleNutrients',
 'freshwaterLens', 'swaleSalinity', 'soilSalinity',
 'waterTurbidity', 'seagrassHealth', 'swaleDO',
 'duneFloraVigor', 'swaleFloraVigor', 'duneStability'
];

const CYCLE_BOUNDS = {
 detritusPool: [0.05, 3.2],
 duneNutrients: [0.08, 3.2],
 swaleNutrients: [0.08, 3.2],
 freshwaterLens: [0.15, 2.0],
 swaleSalinity: [0.02, 0.98],
 soilSalinity: [0.02, 0.98],
 waterTurbidity: [0.04, 0.96],
 seagrassHealth: [0.15, 1.85],
 swaleDO: [0.08, 1.38],
 duneFloraVigor: [0.15, 1.85],
 swaleFloraVigor: [0.15, 1.85],
 duneStability: [0.15, 1.65]
};

const h2 = (res, halfSat = 1.0) => Math.max(0, res) / (halfSat + Math.max(0, res));

export class CoastalEcologySim {
 constructor({briefSquid=false,barrierWildlife=false,sketchWildlife=false,shoreGels=false,naturalOrigins=false}={}) {
  if(shoreGels)this.jellyStrandings=[];
  if(naturalOrigins)this.origins=null;
  this.sketchWildlife=sketchWildlife;
  this.briefSquid=briefSquid;this.barrierWildlife=barrierWildlife;
  this.reset();
 }

 reset(seed = 2187, climate = null, wind = null, weather = null) {
  this.seed = seed >>> 0;
  if(this.origins)this.origins=null;
  this.ecoHours = 0;
  const day=climate?.dayOfYear??DEFAULT_COASTAL_CLIMATE.dayOfYear;
  this.insects=initialInsects(day,this.barrierWildlife&&'origins' in this);
  this.dunes=initialDunes(day);
  linkDuneFamilies(this);
  this.succession=initialSuccession();
  this.drifters=initialDrifters(day);
  if(this.jellyStrandings)this.jellyStrandings.length=0;
  if(this.sketchWildlife){this.emptyHobbleshells=[];this.reefEdits={};this.stableRoots={};}
  this.offshore=initialOffshore(day);
  this.foodPatches={};
  this.carrionBudget=startCarrion();
  this.meadowCover=1;
  this.meadowShade=0;
  this.meadowBeds=initialMeadow();
  this.suspendedBed=initialMeadow(0);
  this.mealCredits={};
  this.grazerExposure=0;
  this.energyFlow = {nestEggs:0,eggsTaken:0,chicksTaken:0,breedingCost:0,careCost:0,provisioned:0,pollination:0,mouseInsects:0,seedMeals:0,spiderMeals:0,snakeMeals:0,germination:0,stageRecycled:0,stageExported:0,
   insectGrazing:0,insectPredation:0,drifterPredation:0,drifterFeeding:0,drifterStranding:0,drifterArrivals:0,drifterEmigration:0,drifterRespiration:0,replacedStranding:0,replacedMortality:0,replacedFeeding:0, deposited:0, carrion:0, guano:0, captures: 0, births: 0, deaths: 0, carcassRecycle: 0, hatchlings: 0, immigrants: 0, emigrants: 0,
   withdrawn: 0, assimilated: 0, recycled: 0, exported: 0, stranded: 0, litter: 0, mineralized: 0, washedCarrion: 0, washedOut: 0};
  this.resources = {
   wrack: 1.0,
   plankton: 1.0, phytoplankton:1, marineNutrients:1, microbes:1, dissolvedOrganics:1, protozoa:1, meiofauna:1, sedimentFood:1, bedWorms:1, epiphytes:1, marineOxygen:1,
   benthicAlgae: 1.0,
   swaleLarvae: 1.0
  };
  if('origins' in this){
   splitBenthos(this.resources);
   this.benthicBrood=broodState();
   this.crabCuticle={casts:[]};
  }
  this.guilds = {
   moleCrabs: 1.0,
   beachHoppers: 1.0,
   ghostCrabs: 1.0,
   fiddlerCrabs: 1.0,
   swimmingCrabs: 1.0,
   hermitCrabs: 1.0,
   seagrassShrimp: 1.0,
   tigerBeetles: .51, racerunners: .51,
   sandGnats: 1.0,
   kelpFlies: 1.0,
   dragonlets: 1.0,
   baitfish: 1.0,
   surfFish: 1.0, redDrum: 1, spottedSeatrout: 1, southernFlounder: 1,
   reefSwaleFish: 1.0,
   benthicMollusks: 1.0,
   shorebirds: 1.0,
   laughingGulls: .51, royalTerns: .51,
   rays: 1.0,
   coastalSharks: 1.0
  };
  if(this.sketchWildlife)for(const s of shoreSketches)this.guilds[s.guild]=.51;
  if(this.barrierWildlife&&'origins' in this)Object.assign(this.guilds,{leastTerns:.15,blackSkimmers:.13,greatBlueHerons:.13,snowyEgrets:.18,willets:.21,snowyPlovers:.154,ruddyTurnstones:.14,semipalmatedPlovers:.14});
  if(this.barrierWildlife)Object.assign(this.guilds,{wilsonsPlovers:.51,oystercatchers:.51,terrapins:.51});
  this.cycles = {
   detritusPool: 1.0,
   duneNutrients: 1.0,
   swaleNutrients: 1.0,
   freshwaterLens: 1.0,
   swaleSalinity: 0.12,
   soilSalinity: 0.16,
   waterTurbidity: 0.18,
   seagrassHealth: 1.0,
   swaleDO: 0.96,
   duneFloraVigor: 1.0,
   swaleFloraVigor: 1.0,
   duneStability: 1.0
  };
  this.fluxes = {
   wrackStranding: 0.62,
   wrackMineralization: 0.34,
   guanoInput: 0,
   lupineFixation: 0.08,
   nutrientLeaching: 0.15,
   overwashFlux: 0.0,
   bioFiltration: 0.12,
   resuspension: 0.07,
   swaleNetO2: 0.05,
   sandFlux: 0.9,
   seagrassShear: 0.0
  };
  this.externalState = {
   canopyIntact: 1.0,
   sandDisturbance: 0,
   waterDisturbance: 0,
   bioturbationBoost: 0,
   avianRoostBoost: 0
  };
  this.season = seasonalRegime(DEFAULT_COASTAL_CLIMATE.dayOfYear, DEFAULT_COASTAL_CLIMATE.airTemperature);
  this.tide = gulfTideState(DEFAULT_COASTAL_CLIMATE, 0);
  this.waterTempC = this.season.waterTempC;
  this.airTempC = DEFAULT_COASTAL_CLIMATE.airTemperature;
  this.sandTempC = 30.0;
  linkMollusks(this);
  linkResidentFish(this);
  this.flierBudgets=startFliers(this,null,.35);
  this.marineBudget=marineBudget(this);
  linkSeabirds(this);
  // Start a new world partway through migration. Legacy saves keep their
  // existing local stock and start without an invented external population.
  const away=climate?.dayOfYear ? .98*(1-seasonalRegime(day).shorebirdMigration) : 0;
  this.guilds.shorebirds=.02+(.98-away);
  const prior={shorebirds:{away}};
  if(this.barrierWildlife && 'origins' in this && climate){
   const first=intervalClimate({...DEFAULT_COASTAL_CLIMATE,...climate},-96);
   for(const k of waderGuilds){
    const mass=this.guilds[k]-.02;
    const share=localShare(k,first.dayOfYear);
    prior[k]={away:mass*(1-share)};
    this.guilds[k]=.02+mass*share;
   }
  }
  this.seabirdBudgets=startSeabirds(this,prior);
  this.hunterBudgets=startHunters(this);
  this.migration=initialMigration(this.briefSquid,this.barrierWildlife&&'origins' in this);
  if('origins' in this)openPassages(this.migration);
  this.startShoreBudget();
  this.baitfishBudget=startBaitfish(this);
  if(!climate){
   advanceMigration(this,0,this);
   if(this.origins)advanceDrift(this.origins.rafts.field,96/ecologyHoursPerSecond,this.forcing());
  }
  // A dated interval starts four days before arrival. Keep absolute lunar
  // time continuous even when the seasonal calendar wraps into December.
  const arrival=climate&&'origins' in this?{...DEFAULT_COASTAL_CLIMATE,...climate}:null;
  const start=arrival&&intervalClimate({...arrival,lunarHours:lunarClockHours(arrival)},-96);
  if(this.jellyStrandings){
   const f=this.forcing(start??climate,wind,0,weather);
   if(start)this.setBoundary(f);
   f.flightHabitats=flightHabitats(this);
   const {filtered}=this._derivatives(this.resources,this.guilds,this.cycles,f,.25).fluxes;
   this.gelStock=startDeposits(f,production(f,filtered,this.resources.benthicAlgae));
  }
  if(climate){
   if(start){
    // Sample the same sun, tide, wind and pressure as the live water at
    // each integration stage, without adding the elapsed hours twice.
    this.step(96,start,wind,weather,{dated:true});
   }else{
    // Historical scenes retain their hourly initialization.
    const past={...DEFAULT_COASTAL_CLIMATE,...climate},day=past.dayOfYear,hour=past.solarHour;
    for(let back=96;back>0;back--){
     const h=hour-back+.5;
     past.solarHour=(h%24+24)%24;
     past.dayOfYear=1+((day-1+Math.floor(h/24))%366+366)%366;
     this.step(1,past);
    }
   }
   this.rebaseAfterHistory();
  }
 }

 // Open the observation period without restarting nests, stored food,
 // prior strandings, nursery stages, migration or plant competition.
 rebaseAfterHistory(){
  this.ecoHours=0;
  if(this.gelStock)rebaseDeposits(this.gelStock);
  this.carrionBudget=startCarrion(this.carrionBudget);
  for(const key in this.energyFlow)this.energyFlow[key]=0;
  this.seabirdBudgets=startSeabirds(this,this.seabirdBudgets);
  this.hunterBudgets=startHunters(this,this.hunterBudgets);
  this.baitfishBudget=startBaitfish(this,this.baitfishBudget.shelf,this.baitfishBudget.eggs,this.baitfishBudget);
  this.flierBudgets=startFliers(this,this.flierBudgets);
  this.startShoreBudget();
  this.marineBudget=marineBudget(this);
 }

 // Regional mean stock units. Rebase after spin-up or importing legacy
 // snapshots. Internal transfers appear on opposite sides of the two books.
 startShoreBudget(){
  this.duneBudgets=startDuneBudgets(this);
  this.duneHunterBudgets=startDuneHunters(this);
  this.insectBudgets=startInsectBudgets(this);
  this.hopperBudget=startHoppers(this);
  this.shoreCrabBudgets=startShoreCrabs(this);
  this.fishBudgets=startFish(this);
  const priorMollusks=this.molluskBudgets;
  this.molluskBudgets=startMollusks(this);
  if(this.origins!==undefined)this.origins=startOrigins(this,this.origins,priorMollusks);
  this.shrimpBudget=startCrabBudget(this,'seagrassShrimp');
  this.swimmingCrabBudget=startCrabBudget(this,'swimmingCrabs');
  this.shrimpBudget.audit=startPreyAudit(this,'seagrassShrimp',this.shrimpBudget);
  this.swimmingCrabBudget.audit=startPreyAudit(this,'swimmingCrabs',this.swimmingCrabBudget);
  this.moleCrabBudget=startCrabBudget(this,'moleCrabs');
  this.ghostCrabBudget=startGhostCrabs(this);
  this.moleCrabBudget.audit=startPreyAudit(this,'moleCrabs',this.moleCrabBudget);
  this.molluskBudgets.coquinaClams.audit=startPreyAudit(this,'coquinaClams',this.molluskBudgets.coquinaClams);
  this.molluskBudgets.marshPeriwinkles.audit=startPreyAudit(this,'marshPeriwinkles',this.molluskBudgets.marshPeriwinkles);
  this.molluskBudgets.marshPeriwinkles.marsh=startMarsh(this);
  this.molluskBudgets.bayScallops.audit=startPreyAudit(this,'bayScallops',this.molluskBudgets.bayScallops);
  for(const k of shoreCrabs)this.shoreCrabBudgets[k].audit=startPreyAudit(this,k,this.shoreCrabBudgets[k]);
  this.hopperBudget.audit=startPreyAudit(this,'beachHoppers',this.hopperBudget);
  this.ghostCrabBudget.audit=startPreyAudit(this,'ghostCrabs',this.ghostCrabBudget);
  for(const k of duneHunters)this.duneHunterBudgets[k].audit=startPreyAudit(this,k,this.duneHunterBudgets[k]);
  for(const k of fliers)this.flierBudgets[k].audit=startPreyAudit(this,k,this.flierBudgets[k]);
  this.shoreBudget={
   openingWrack:this.resources.wrack,openingLitter:this.cycles.detritusPool,
   offshore:0,seagrass:0,deposits:0,relocated:0,remobilized:0,
   grazed:0,grazerWaste:0,fragmented:0,wrackMeals:0,wrackOverflow:0,
   plantLitter:0,hopperDeaths:0,crabReturns:0,stageReturns:0,mealWaste:0,insectMeals:0,litterMeals:0,
   mineralized:0,washedOut:0,litterOverflow:0
  };
 }

 shoreBalance(){
  const b=this.shoreBudget;
  const wrack=b.openingWrack+b.offshore+b.seagrass+b.deposits
   -b.remobilized-b.grazed-b.fragmented-b.wrackMeals-b.wrackOverflow-(b.wrackBurned??0);
  const litter=b.openingLitter+b.fragmented+b.grazerWaste+b.plantLitter+(b.hopperDeaths??0)+(b.crabReturns??0)+b.stageReturns+b.mealWaste
   -b.insectMeals-b.litterMeals-b.mineralized-b.washedOut-b.litterOverflow-(b.diverted??0);
  return {carrionError:carrionBalance(this.carrionBudget),wrackError:this.resources.wrack-wrack,litterError:this.cycles.detritusPool-litter};
 }

 setCanopyState(canopyIntact = 1.0) {
  if (Number.isFinite(canopyIntact)) {
   this.externalState.canopyIntact = clamp(canopyIntact, 0.18, 1.0);
  }
 }

 setFaunaFeedback({bioturbation = 0} = {}) {
  if (Number.isFinite(bioturbation)) this.externalState.bioturbationBoost = clamp(bioturbation, 0, 1.5);
 }

 recordDisturbance(kind = 'sand', intensity = 0.5) {
  const amt = clamp(Number(intensity) || 0.5, 0.05, 2.5);
  if (kind === 'water') {
   this.externalState.waterDisturbance = clamp(this.externalState.waterDisturbance + amt * 0.45, 0, 1.6);
   this.cycles.waterTurbidity = clamp(this.cycles.waterTurbidity + amt * 0.08, 0.04, 0.96);
  } else {
   this.externalState.sandDisturbance = clamp(this.externalState.sandDisturbance + amt * 0.45, 0, 1.6);
   this.cycles.duneStability = clamp(this.cycles.duneStability - amt * 0.025, 0.15, 1.65);
  }
 }

 localTide(c,hours,wind,weather){
  const tide=gulfTideState(c,hours,wind,stationPressure(c,weather));
  if('origins' in this)tide.effectiveDatumM=coastalDatum(tide);
  return tide;
 }

 forcing(climate = DEFAULT_COASTAL_CLIMATE, wind = null, ecoHoursOverride = this.ecoHours, weather = null) {
  const c = {...DEFAULT_COASTAL_CLIMATE, ...(climate || {})};
  const wSpeed = wind?.speed ?? c.prevailingWindSpeed ?? 6.8;
  const wHdg = wind?.heading ?? c.prevailingWindHeading ?? 65;
  const wRad = wHdg * Math.PI / 180;
  const onshoreWindMs = wSpeed * (Math.cos(wRad) * INLAND_DIR_X + Math.sin(wRad) * INLAND_DIR_Z);
  const sol = solarGeometry(c);
  const hyd = climateHydrology(c);
  const season = seasonalRegime(c.dayOfYear, c.airTemperature);
  const tide = this.localTide(c,this.liveCalendar?0:ecoHoursOverride,wind,weather);

  const daylight = clamp(sol.globalWm2 / 820, 0.08, 1.35) * (1 - 0.35 * clamp(weather?.stormDarkness ?? 0, 0, 1));
  const tempFactor = clamp(Math.pow(1.55, (c.airTemperature - 27) / 10), 0.45, 1.65);
  const waterTempC = season.waterTempC;
  const waterTempFactor = waterActivity(waterTempC);
  const rainWet = clamp(weather?.surfaceWetness ?? 0, 0, 1);
  const liveRain = weather ? clamp((weather.rainRateMmHr || 0) / 18, 0, 3.2) : 0;
  const sandTempC = c.airTemperature + clamp(sol.directWm2 / 85, 0, 12.5) * (1 - 0.55 * clamp(hyd.moistureIndex / 2.2, 0, 1)) * (1 - 0.65 * rainWet);
  const doSaturation = clamp(1.34 - 0.0155 * waterTempC + 0.06 * clamp(weather?.rainIntensity ?? 0, 0, 1), 0.72, 1.28);

  const sea = c.seaLevelOffset ?? 0;
  const waveEnergy = clamp(
   Math.pow(Math.max(0.2, wSpeed) / 6.8, 1.75) * (0.70 + 0.45 * clamp(tide.overwashRisk + Math.max(0, tide.stormSurgeM ?? tide.windSetupM), 0, 1.4)),
   0.04, 8.5
  );
  const overwashFlux = clamp(
   tide.overwashRisk * (0.45 + 0.55 * clamp(waveEnergy / 2.2, 0, 1.5)) + Math.max(0, sea + (tide.barometricSurgeM ?? 0) - 0.35) * 0.48,
   0, 2.8
  );
  const rainRecharge = clamp(c.precipitation / 1.55 + liveRain, 0.12, 4.2);
  const evapDemand = clamp(hyd.petMPerYr / 1.45, 0.35, 2.2);
  const sandPotential = clamp(hyd.sandScale * Math.pow(Math.max(0.15, wSpeed / 6.8), 1.25) * (1 - 0.85 * rainWet), 0.04, 3.8);

  return {
   windSpeed: wSpeed,
   alongWind:wSpeed*(Math.cos(wRad)*ALONG_DIR_X+Math.sin(wRad)*ALONG_DIR_Z),
   onshoreWindMs,
   solarHour: c.solarHour,
   airTemperature: c.airTemperature,
   waterTempC,
   sandTempC,
   cloudCover: c.cloudCover,
   tempFactor,
   waterTempFactor,
   doSaturation,
   daylight,nightSearch:nightFraction(sol.elevationDeg),
   litterActivity:this.sketchWildlife?nightLight(c,weather,sol.elevationDeg):1,
   humidity: c.relativeHumidity,
   moistureIndex: hyd.moistureIndex,
   saltScale: hyd.saltScale,
   rainRecharge,
   evapDemand,
   sandPotential,
   waveEnergy,
   overwashFlux,
   season,
   tide,
   canopyIntact: this.externalState.canopyIntact,
   sandDisturbance: this.externalState.sandDisturbance,
   waterDisturbance: this.externalState.waterDisturbance,
   bioturbationBoost: this.externalState.bioturbationBoost,
   // Island-wide roosting follows darkness, independent of streamed flocks.
   avianRoostBoost: clamp(1-daylight*2,0,1),
   wrackSubsidy: clamp(0.62 + 0.056 * wSpeed + Math.max(0, sea) * 0.42, 0.42, 2.2),
   marineLight: sol.elevationDeg>0 ? Math.max(0,sol.globalWm2/820)*(1-.35*clamp(weather?.stormDarkness??0,0,1)) : 0,
   algaeProd: clamp(0.35 + 0.65 * daylight, 0.28, 1.5),
   duneActivity:{sandGnats:this.activity('sandGnats',c,wind,weather),tigerBeetles:this.activity('tigerBeetles',c,wind,weather),racerunners:this.activity('racerunners',c,wind,weather)},
   flightActivity:this.activity('dragonlets',c,wind,weather),
   swaleLarvaeProd: clamp(0.42 + 0.38 * (c.precipitation / 1.55) + 0.28 * c.relativeHumidity - 0.16 * Math.max(0, sea - 0.35), 0.25, 1.7)
  };
 }

 activity(guild, climate = DEFAULT_COASTAL_CLIMATE, wind = null, weather = null, forcing = activityClimate(climate,wind,weather)) {
  return guildActivity(guild,forcing);
 }

 _derivatives(R, N, C, f, h, settle=false, firstFlight) {
  const tf = f.tempFactor;
  const wtf = f.waterTempFactor;
  const benthicLight = f.daylight * Math.exp(-1.55 * C.waterTurbidity);

  const {unseenMeals,duneMeals,duneCatches,removed,filtered,flightMeals,flightCatches,shoreMeals,shoreCatches,fishMeals,fishCatches,molluskMeals,molluskCatches,baitIntake,baitPaid,hunterPaid,hunterMeals,hunterCatches,birdMeals,shrimpMeals,shrimpCatches,swimmerMeals,swimmerCatches,swimmerMix,moleMeals,moleCatches,crabMeals,hopperIntake,hopperCatches}=feedingRates(R,N,this,h,settle,C.seagrassHealth,C.waterTurbidity,C.swaleDO,f.flightActivity,f.duneActivity,f.tide,C.swaleFloraVigor);

  // 1. Marine wrack stranding (Sargassum season + falling spring-tide pulse + storm-sheared seagrass)
  const seagrassShear = 0.065 * Math.max(0, f.waveEnergy - 1.35) * C.seagrassHealth;
  // Shear is potential exposure. The protected root stock cannot strand.
  const clipped=seagrassShear*Math.max(0,C.seagrassHealth-.15)/C.seagrassHealth;
  const interception =
   0.60 * f.wrackSubsidy * (0.72 + 0.28 * f.season.sargassumFlux) * (0.86 + 0.28 * f.tide.strandingPulse)
   * (1 + .55 * R.wrack / (1 + R.wrack));
  const offshore=this.origins?landingRate(this.origins,f,h,interception):interception;
  // Existing mats intercept incoming drift. Without supply they cannot
  // grow. Crowded strandlines lose loose material back to the surf.
  const wrackStranding=offshore+.65*clipped;
  const remobilized=.095*Math.max(0,R.wrack-.02)**2;
  // Remove paid adult losses before computing both growth and deposits.
  // An observed adult cannot substitute for mortality in the nursery.
  const offsetLoss=(guild,q)=>{
   if(!(h>0 && this.foodPatches[guild]))return 0;
   const loss={};
   const adult=q.mortality-(q.youngMortality??0);
   const paid=localOffset(this,guild,guild,h,h*adult,settle,loss,lossChannel(guild))/h;
   q.unseenLoss=loss.unseenMeals?.[guild]?.[guild]??null;
   q.mortality-=paid;
   q.growth+=paid;
   return paid;
  };
  const flight=flightRates(N,R,C,f,h,flightMeals,flightCatches,removed,this.flierBudgets,firstFlight,f.flightHabitats??flightHabitats(this));
  for(const k in flight.rates)flight.returns-=offsetLoss(k,flight.rates[k]);
  const wrackGrazed = removed.wrack;
  // Gull waste is returned separately with the rest of their diet.
  const hoppers=hopperRates(N,tf,hopperIntake,hopperCatches);
  offsetLoss('beachHoppers',hoppers);
  const shellfish={};
  let bedReturns=0;
  for(const k of mollusks){
   const rates=shellfish[k]=molluskRates(k,N,wtf,C.seagrassHealth,molluskMeals[k],molluskCatches[k]);
   offsetLoss(k,rates);
   bedReturns+=rates.waste+rates.mortality;
  }
  const shrimp=grassShrimpRates(N,wtf,C.seagrassHealth,shrimpMeals,shrimpCatches);
  const swimmers=swimmingCrabRates(N,wtf,swimmerMeals,swimmerCatches);
  offsetLoss('swimmingCrabs',swimmers);
  offsetLoss('seagrassShrimp',shrimp);
  const moles=moleCrabRates(N,wtf,moleMeals,moleCatches);
  offsetLoss('moleCrabs',moles);
  const crabs=ghostCrabRates(N,tf,crabMeals,birdMeals.laughingGulls.ghostCrabs);
  offsetLoss('ghostCrabs',crabs);
  const intertidal={};
  const dune={};
  let duneReturns=0;
  for(const k of duneHunters){
   const q=dune[k]=duneRates(k,N,tf,duneMeals[k],duneCatches[k]);
   offsetLoss(k,q);
   duneReturns+=q.waste+q.mortality;
  }
  let shoreReturns=0;
  for(const k of shoreCrabs){
   const rates=intertidal[k]=shoreCrabRates(k,N,tf,shoreMeals[k],shoreCatches[k]);
   offsetLoss(k,rates);
   shoreReturns+=rates.waste+rates.mortality;
  }
  const grazerWaste=hoppers.waste;

  // 2. Biogeochemical detritus shredding & microbial mineralization -> dune & swale nutrients
  const bioturb = clamp(
   0.45 + 0.28 * (N.beachHoppers-.02) + 0.22 * (N.ghostCrabs-.02) + 0.20 * (N.fiddlerCrabs-.02) + 0.14 * this.flierBudgets.kelpFlies.young + 0.18 * f.bioturbationBoost,
   0.35, 2.3
  );
  const microbeRate = 0.34 * tf * clamp(0.45 + 0.65 * f.humidity, 0.35, 1.15) * bioturb;
  const wrackMineralization = microbeRate * f.litterActivity * Math.max(0,C.detritusPool-.05);
  const lupineFixation = 0.08 * (0.65 + 0.70 * f.season.springFlush) * clamp(C.duneFloraVigor, 0.3, 1.5);
  const nutrientLeaching = 0.15 * f.rainRecharge * C.duneNutrients;
  // Living coasts settle nutrient uptake and new tissue together on each
  // rooting bed, after mineralization, guano, leaching and redistribution.
  const duneUptake = this.origins?0:0.36 * C.duneFloraVigor * h2(C.duneNutrients, 0.75);
  const swaleUptake = 0.30 * (0.55 * R.benthicAlgae + 0.45 * C.swaleFloraVigor) * h2(C.swaleNutrients, 0.75);

  // 3. Freshwater lens recharge vs overwash salinity intrusion
  const lensTarget = clamp(0.28 + 0.72 * Math.pow(f.rainRecharge / f.evapDemand, 0.65) - 0.22 * f.overwashFlux, 0.18, 1.75);
  const swaleSalTarget = clamp(0.08 + 0.42 * f.overwashFlux + 0.18 * clamp(1 - C.freshwaterLens, 0, 0.85) - 0.06 * Math.max(0, f.rainRecharge - 1), 0.03, 0.95);
  const soilSalTarget = clamp(0.06 + 0.12 * f.saltScale + 0.36 * f.overwashFlux - 0.09 * f.rainRecharge, 0.03, 0.95);

  // 4. Nearshore turbidity <-> bivalve/seagrass filtration & baffling feedback
  const resuspension = bedSuspension(f,C.seagrassHealth);
  const bioFiltration = (.72*filtered + swashClearing*moleMeals.phytoplankton + .12*C.seagrassHealth + .05)*C.waterTurbidity;
  const bedMeals=removed.sedimentFood+removed.bedWorms+removed.epiphytes;
  // Feces and rejected particles stay available to the decomposer community.
  // Worms carried ashore are already debited in bedMeals. Their waste
  // goes to the dune and litter pools during bird settlement.
  // Resident ray waste is deposited once by settleHunters.
  // Shrimp recycle all three foods through their own budget.
  const pin=residentFishRates('pinfish',N,wtf,C.seagrassHealth,R.marineOxygen,fishMeals.pinfish,fishCatches.pinfish);
  const minnows=residentFishRates('sheepsheadMinnows',N,wtf,C.freshwaterLens,C.swaleDO,fishMeals.sheepsheadMinnows,fishCatches.sheepsheadMinnows);
  offsetLoss('pinfish',pin);
  offsetLoss('sheepsheadMinnows',minnows);
  const biodeposits=bedReturns+pin.mortality+.5*pin.waste+(shrimp.waste-shrimp.dissolved)+shrimp.mortality+moles.waste+moles.mortality+swimmers.waste+swimmers.mortality;
  const excretion=.5*pin.waste+shrimp.dissolved;

  // 5. Interdunal swale dissolved oxygen (photosynthesis + wind reaeration - warm nutrient respiration)
  const swalePhotosyn = 0.24 * f.daylight * R.benthicAlgae * (0.65 + 0.35 * C.swaleFloraVigor);
  const reaeration = (0.18 + 0.085 * f.windSpeed) * (f.doSaturation - C.swaleDO);
  const swaleResp = minnows.respiration + 0.17 * wtf * (0.34 * R.benthicAlgae + 0.24 * R.swaleLarvae + 0.30 * C.swaleNutrients) * h2(C.swaleDO, 0.18);
  const swaleNetO2 = swalePhotosyn + reaeration - swaleResp;

  // 6. Aeolian geomorphology <-> vegetation trapping & Uniola burial stimulation
  const sandMobMult = clamp(1.38 - 0.50 * C.duneStability, 0.45, 1.85);
  const sandFlux = f.sandPotential * sandMobMult + 0.45 * f.sandDisturbance;
  const burialStim = 0.07 * Math.exp(-0.5 * ((sandFlux - 1.05) / 0.72) ** 2) - 0.14 * Math.max(0, sandFlux - 2.35);
  const seasonGrowth = 0.80 + 0.24 * f.season.springFlush + 0.18 * f.season.summerPeak - 0.20 * f.season.winterDormancy;
  const hydration=clamp(0.45 + 0.65 * C.freshwaterLens, 0.35, 1.25);
  const duneGrowth = this.origins?Math.min(0,burialStim):
   0.34 * seasonGrowth * h2(C.duneNutrients, 0.65) * hydration + burialStim;
  const duneLoss = 0.10 + 0.16 * Math.max(0, C.soilSalinity - 0.25) + 0.18 * (1 - f.canopyIntact) + 0.14 * C.duneFloraVigor;
  const swaleGrowth = 0.32 * seasonGrowth * h2(C.swaleNutrients, 0.65) * clamp(0.35 + 0.75 * C.freshwaterLens, 0.3, 1.3);
  const swaleLoss = 0.11 + 0.22 * Math.max(0, C.swaleSalinity - 0.32) + 0.14 * C.swaleFloraVigor;
  const stabTarget = clamp(
   0.28 + 0.76 * C.duneFloraVigor * f.canopyIntact * (.54+this.succession.cover.foredune) - 0.12 * Math.max(0, f.waveEnergy - 1.5) - 0.22 * f.overwashFlux - 0.25 * f.sandDisturbance,
   0.18, 1.45
  );

  const litter = .12 * duneLoss * C.duneFloraVigor + .08 * swaleLoss * C.swaleFloraVigor;
  const fragmentation = .16 * Math.max(0,R.wrack-.02);
  const washedOut = (.04 + .06 * f.overwashFlux) * Math.max(0,C.detritusPool-.05);
  const dC = {
   detritusPool: duneReturns + flight.returns + shoreReturns + grazerWaste + crabs.waste + crabs.mortality + hoppers.mortality + fragmentation + litter - wrackMineralization - washedOut,
   duneNutrients: 0.52 * wrackMineralization + lupineFixation - nutrientLeaching - duneUptake - 0.04 * (C.duneNutrients - 0.65),
   swaleNutrients: minnows.waste + minnows.mortality + nutrientLeaching + 0.22 * wrackMineralization + 0.06 * f.overwashFlux - swaleUptake - 0.06 * (C.swaleNutrients - 0.55),
   freshwaterLens: 0.14 * (lensTarget - C.freshwaterLens),
   swaleSalinity: 0.20 * (swaleSalTarget - C.swaleSalinity),
   soilSalinity: 0.18 * (soilSalTarget - C.soilSalinity),
   waterTurbidity: resuspension - bioFiltration,
   seagrassHealth: -clipped,
   swaleDO: swaleNetO2,
   duneFloraVigor: C.duneFloraVigor * (duneGrowth - duneLoss),
   swaleFloraVigor: C.swaleFloraVigor * (swaleGrowth - swaleLoss) - (removed.swaleFloraVigor??0),
   duneStability: 0.16 * (stabTarget - C.duneStability)
  };

  // Coupled primary resources
  const benthicMod = (0.72 + 0.34 * h2(benthicLight, 0.45)) * (0.74 + 0.28 * h2(C.swaleNutrients, 0.75));
  const swaleHabMod = clamp(0.65 + 0.38 * C.freshwaterLens, 0.4, 1.35) * (0.78 + 0.24 * h2(C.swaleNutrients, 0.75)) * (1 - 0.28 * Math.max(0, C.swaleSalinity - 0.45));

  const photosynthesis=.52*f.algaeProd*benthicMod;
  const dR = {
   wrack:
    wrackStranding - remobilized - wrackGrazed - fragmentation,
   phytoplankton:-removed.phytoplankton,
   plankton:-removed.plankton,
   marineNutrients:excretion,marineOxygen:-pin.respiration-shellfish.bayScallops.respiration-shellfish.coquinaClams.respiration,microbes:0,dissolvedOrganics:0,protozoa:0,meiofauna:0,
   sedimentFood:biodeposits+.35*clipped-removed.sedimentFood,
   bedWorms:-removed.bedWorms,epiphytes:-removed.epiphytes,
   benthicAlgae:
    photosynthesis + 0.56 * R.benthicAlgae * (1 - R.benthicAlgae / 1.7)
    - removed.benthicAlgae,
   swaleLarvae:
    0.48 * f.swaleLarvaeProd * swaleHabMod + 0.50 * R.swaleLarvae * (1 - R.swaleLarvae / 1.7)
    - removed.swaleLarvae
  };

  const grassHab = 0.78 + 0.22 * clamp(C.seagrassHealth, 0.2, 1.4);
  const birds={};
  for(const k in birdMeals)birds[k]=seabirdRates(k,N,birdMeals[k]);

  const hunters={};
  for(const guild in hunterMeals){
   hunters[guild]=hunterRates(guild,N,f,grassHab,hunterMeals[guild]);
   hunters[guild].paid=hunterPaid?.[guild]??0;
   if(hunterCatches[guild])hunters[guild].catches=hunterCatches[guild];
   hunters[guild].predation=removed[guild]??0;
  }
  const bait=baitfishRates(N,f,baitIntake);
  // The spawning allowance includes meals already eaten by the school.
  bait.paid=baitPaid;
  bait.predation=removed.baitfish;
  for(const guild in birds)offsetLoss(guild,birds[guild]);
  offsetLoss('baitfish',bait);
  for(const guild in hunters)offsetLoss(guild,hunters[guild]);
  const dN = {
   moleCrabs: moles.growth,
   beachHoppers: hoppers.growth,
   ghostCrabs: crabs.growth,
   fiddlerCrabs: intertidal.fiddlerCrabs.growth,
   hermitCrabs: intertidal.hermitCrabs.growth,
   seagrassShrimp: shrimp.growth,
   tigerBeetles:dune.tigerBeetles.growth,
   racerunners:dune.racerunners.growth,
   swimmingCrabs: swimmers.growth,
   sandGnats: flight.rates.sandGnats.growth,
   kelpFlies: flight.rates.kelpFlies.growth,
   dragonlets: flight.rates.dragonlets.growth,
   baitfish: bait.growth,
   redDrum: hunters.redDrum.growth,
   spottedSeatrout: hunters.spottedSeatrout.growth,
   southernFlounder: hunters.southernFlounder.growth,
   surfFish: hunters.surfFish.growth,
   pinfish: pin.growth,
   sheepsheadMinnows: minnows.growth,
   shorebirds: birds.shorebirds.growth,
   laughingGulls: birds.laughingGulls.growth,
   royalTerns: birds.royalTerns.growth,
   rays: hunters.rays.growth,
   coastalSharks: hunters.coastalSharks.growth
  };
  for(const k of mollusks)dN[k]=shellfish[k].growth;
  for(const guild in dN)dN[guild]-=removed[guild]??0;
  return {
   dR,
   dN,
   dC,
   fluxes: {
    dune,duneReturns,flight,intertidal,shoreReturns,fish:{pinfish:pin,sheepsheadMinnows:minnows},
    swimmerMix:swimmerMix??{},unseenMeals:unseenMeals??{},birds,hoppers,crabs,moles,swimmers,shrimp,shellfish,grazerWaste,hunters,bait,clipped,biodeposits,excretion,filtered,bedMeals,
    filterFeeding:removed.phytoplankton+removed.plankton,
    offshore, remobilized, wrackGrazed, fragmentation, wrackStranding, litter, washedOut, duneUptake, swaleUptake,
    wrackReturn:fragmentation+grazerWaste,
    wrackMineralization,
    guanoInput:0,
    lupineFixation,
    nutrientLeaching,
    overwashFlux: f.overwashFlux,
    bioFiltration,
    resuspension,
    swaleNetO2,
    sandFlux,
    seagrassShear,
    // At half mineral availability, reproduce the burial stimulus used
    // by the regional growth curve. Negative burial is already a loss.
    ...('origins' in this?{frondLight:f.marineLight>0?Math.max(0,photosynthesis-.52*.35*benthicMod):0,
     rootCapacity:.34*seasonGrowth*hydration+2*Math.max(0,burialStim)}:{})
   }
  };
 }

 setBoundary(f){
  this.tide=f.tide;
  this.season=f.season;
  this.waterTempC=f.waterTempC;
  this.airTempC=f.airTemperature;
  this.sandTempC=f.sandTempC;
  this.externalState.avianRoostBoost=f.avianRoostBoost;
 }

 step(dtHours, climate = DEFAULT_COASTAL_CLIMATE, wind = null, weather = null, duneClock = {}) {
  if (!(dtHours > 0)) return;
  const duration = Math.min(200, dtHours);
  let remaining = duration;
  // Dated weather intervals already include the elapsed days and hours.
  // Sample sunlight and tide at the integrator's own times. In particular,
  // adding ecoHours a second time would make the tide run twice as fast.
  const dated = duneClock.dated && Number.isFinite(climate?.solarHour);
  if(dated&&'origins' in this&&climate.lunarHours==null){
   climate={...climate,lunarHours:lunarClockHours({...DEFAULT_COASTAL_CLIMATE,...climate})};
  }
  const maxStep=duneClock.regionalHistory?1:.25;
  let lastForcing = null;
  let lastFlux = null;
  while (remaining > 1e-6) {
   const h = Math.min(maxStep, remaining);
   const elapsed = duration - remaining;
   const f1 = this.forcing(dated ? intervalClimate(climate,elapsed,duneClock.tideRate) : climate, wind, dated ? 0 : this.ecoHours, weather);
   const f2 = this.forcing(dated ? intervalClimate(climate,elapsed+h/2,duneClock.tideRate) : climate, wind, dated ? 0 : this.ecoHours + 0.5 * h, weather);
   f1.flightHabitats=f2.flightHabitats=flightHabitats(this);
   // Some feeding and life-stage queries read the ecosystem's current
   // boundary directly. Keep those on the same stage as the rate equations.
   if('origins' in this)this.setBoundary(f1);
   const k1 = this._derivatives(this.resources, this.guilds, this.cycles, f1, h);
   const midR = {};
   const midN = {};
   const midC = {};
   for (const k of integratedResources) midR[k] = clamp(this.resources[k] + 0.5 * h * k1.dR[k], 0.02, 5.0);
   for (const k of GUILD_KEYS) midN[k] = clamp(this.guilds[k] + 0.5 * h * k1.dN[k], 0.02, 5.0);
   for (const k of CYCLE_KEYS) {
    const [lo, hi] = CYCLE_BOUNDS[k];
    midC[k] = clamp(this.cycles[k] + 0.5 * h * k1.dC[k], lo, hi);
   }
   if('origins' in this)this.setBoundary(f2);
   // Settlement below can redistribute feeding between occupied stretches.
   const wrack=this.origins?openingWrack(this):null;
   const k2 = this._derivatives(midR, midN, midC, f2, h, true,k1.fluxes.flight.rates);
   // Count only the accepted midpoint. Excess above capacity leaves the
   // system. A lower-bound correction will show up as a balance error.
   const b=this.shoreBudget,q=k2.fluxes;
   if('origins' in this){
    // Fraction of standing tissue produced by light at the accepted midpoint.
    const budget=this.marineBudget;
    budget.frondRenewal=(budget.frondRenewal??0)+h*q.frondLight/midR.benthicAlgae;
   }
   const diverted=reserveCarrion(this,h,q,f2.tide);
   k2.dR.sedimentFood+=q.submergedRate;
   q.biodeposits+=q.submergedRate;
   k2.dC.detritusPool-=diverted;
   b.diverted=(b.diverted??0)+h*diverted;
   b.offshore+=h*q.offshore;
   b.seagrass+=h*.65*q.clipped;
   b.remobilized+=h*q.remobilized;
   const nectarTaken=h*q.flight.rates.sandGnats.meals['dune.nectar'];
   this.dunes.nectar-=nectarTaken/nectarMass;
   duneWithdrawal(this.duneBudgets.nectar,'sandGnats',nectarTaken,false);
   settleFliers(this.flierBudgets,h,q.flight);
   b.stageReturns+=h*(q.duneReturns+q.flight.returns);
   settleHoppers(this,h,q.hoppers);
   settleGhostCrabs(this,h,q.crabs);
   settleCrabs(this.moleCrabBudget,h,q.moles);
   for(const k of duneHunters)settleCrabs(this.duneHunterBudgets[k],h,q.dune[k]);
   for(const k of shoreCrabs)settleCrabs(this.shoreCrabBudgets[k],h,q.intertidal[k]);
   for(const k of residentFish)settleCrabs(this.fishBudgets[k],h,q.fish[k]);
   for(const k of mollusks)settleCrabs(this.molluskBudgets[k],h,q.shellfish[k]);
   settleCrabs(this.shrimpBudget,h,q.shrimp);
   settleCrabs(this.swimmingCrabBudget,h,q.swimmers);
   for(const id in q.swimmers.catches){
    const mix=q.swimmerMix?.[id],amount=h*q.swimmers.catches[id];
    recordCrabMix(this.swimmingCrabBudget.audit,id,'background',amount,amount*(mix?.blue??0),amount*(mix?.speckled??0));
   }
   b.crabReturns=(b.crabReturns??0)+h*(q.shoreReturns+q.crabs.mortality+q.crabs.waste);
   b.hopperDeaths=(b.hopperDeaths??0)+h*q.hoppers.mortality;
   b.grazed+=h*q.wrackGrazed;
   b.grazerWaste+=h*q.grazerWaste;
   b.fragmented+=h*q.fragmentation;
   b.plantLitter+=h*q.litter;
   b.mineralized+=h*q.wrackMineralization;
   b.washedOut+=h*q.washedOut;
   const overflow=Math.max(0,this.resources.wrack+h*k2.dR.wrack-5);
   b.wrackOverflow+=overflow;
   if(wrack)wrack.overflow=overflow;
   const litterSpill=Math.max(0,this.cycles.detritusPool+h*k2.dC.detritusPool-3.2);
   b.litterOverflow+=litterSpill;
   const litterInput=h*(k2.dC.detritusPool+q.wrackMineralization+q.washedOut);
   let bedSpill=0,nutrientSpill=0;
   for(const k of ['sedimentFood','marineNutrients']){
    const spill=Math.max(0,this.resources[k]+h*k2.dR[k]-5);
    this.marineBudget.exports+=spill;
    if(k==='sedimentFood'){
     bedSpill=spill;
     this.marineBudget.sedimentOverflow+=spill;
    }else nutrientSpill=spill;
   }
   auditBedMeals(this,h,q,bedSpill,nutrientSpill,litterInput>0?litterSpill/litterInput:0);
   const priorDeposits=this.marineBudget.biodeposits;
   this.marineBudget.oxygenUse+=Math.min(Math.max(0,this.resources.marineOxygen-.02),-h*k2.dR.marineOxygen);
   for (const k of integratedResources) this.resources[k] = clamp(this.resources[k] + h * k2.dR[k], 0.02, 5.0);
   for (const k of GUILD_KEYS) {
    const next=this.guilds[k]+h*k2.dN[k];
    if(isDuneHunter(k))this.duneHunterBudgets[k].exports+=Math.max(0,next-5);
    if(isFlier(k))this.flierBudgets[k].exports+=Math.max(0,next-5);
    if(isShoreCrab(k))this.shoreCrabBudgets[k].exports+=Math.max(0,next-5);
    if(isResidentFish(k))this.fishBudgets[k].exports+=Math.max(0,next-5);
    if(isMollusk(k))this.molluskBudgets[k].exports+=Math.max(0,next-5);
    if(k==='seagrassShrimp')this.shrimpBudget.exports+=Math.max(0,next-5);
    if(k==='swimmingCrabs')this.swimmingCrabBudget.exports+=Math.max(0,next-5);
    if(k==='moleCrabs')this.moleCrabBudget.exports+=Math.max(0,next-5);
    if(k==='ghostCrabs')this.ghostCrabBudget.exports+=Math.max(0,next-5);
    this.guilds[k]=k==='baitfish'||isHunter(k)?next:clamp(next,.02,5);
   }
   settleBaitfish(this,h,f2,q.bait);
   settleHunters(this,h,f2,q.hunters);
   for (const k of CYCLE_KEYS) {
    const [lo, hi] = CYCLE_BOUNDS[k];
    this.cycles[k] = clamp(this.cycles[k] + h * k2.dC[k], lo, hi);
   }
   settleSeabirds(this,h,f2,q);
   this.marineBudget.grassStranded+=h*.65*q.clipped;
   this.marineBudget.biodeposits+=h*q.biodeposits;
   this.marineBudget.excretion+=h*q.excretion;
   this.marineBudget.bedMeals+=h*q.bedMeals;
   this.marineBudget.filterFeeding+=h*q.filterFeeding;
   advancePlankton(this,h,f2,q.washedOut,this.marineBudget.biodeposits-priorDeposits);
   for(const guild in f2.flightHabitats)distributeFliers(this,h,q.flight.rates[guild],f2.flightHabitats[guild],guild);
   advanceMarsh(this,h,q,f2);
   if(this.origins)advanceOrigins(this,h,f2,q);
   if(this.gelStock)advanceDeposits(this.gelStock,h,f2,q.filtered,midR.benthicAlgae);
   mixFood(this,h,k2.fluxes,wrack,this.origins?meadowWalkers:null);
   noteShoreLevel(this,f2.tide);
   advanceCarrion(this,h,f2.avianRoostBoost,f2.tide,f2.litterActivity);
   advanceInsects(this,h,f2.season.day,f2);
   advanceSurfaceHunt(this,h,f2.season.day);
   // Live cycles supply the end of the elapsed interval. Manual playback
   // holds the chosen hour. Legacy callers supply midpoint weather.
   const end=duneClock.endHour??(f2.solarHour+duration/2);
   const duneHour=duneClock.fixed||dated?f2.solarHour:end-remaining+h/2;
   advanceWrackHunt(this,h,duneHour);
   advanceBankLitter(this,h,duneHour,f2.tide?.effectiveDatumM??0);
   advanceBottomHunt(this,h,f2.season.day,duneHour);
   advanceMeadowVisits(this,h,f2.season.day);
   advanceDunes(this,h,f2,duneHour,duneClock.fixed?0:h,q);
   advanceDrifters(this,h,f2);
   advanceMigration(this,h,f2);
   const pulseDecay = Math.exp(-0.45 * h);
   this.externalState.sandDisturbance *= pulseDecay;
   this.externalState.waterDisturbance *= pulseDecay;
   this.energyFlow.stranded += h * k2.fluxes.wrackStranding;
   this.energyFlow.litter += h * k2.fluxes.litter;
   this.energyFlow.mineralized += h * k2.fluxes.wrackMineralization;
   this.energyFlow.washedOut += h * k2.fluxes.washedOut;
   this.ecoHours += h;
   remaining -= h;
   lastForcing = f2;
   lastFlux = k2.fluxes;
  }
  if (lastFlux) this.fluxes = lastFlux;
  if (lastForcing) {
   const c={...DEFAULT_COASTAL_CLIMATE,...(dated?intervalClimate(climate,duration,duneClock.tideRate):climate)};
   if(dated&&'origins' in this)this.setBoundary(this.forcing(c,wind,0,weather));
   else{
    this.setBoundary(lastForcing);
    this.tide=this.localTide(c,dated||this.liveCalendar?0:this.ecoHours,wind,weather);
   }
  }
 }

 advanceRealSeconds(dtSec, climate = DEFAULT_COASTAL_CLIMATE, wind = null, weather = null) {
  if (!(dtSec > 0)) return;
  this.step(dtSec * ecologyHoursPerSecond, climate, wind, weather, {fixed:true});
 }

 sandMobilityMultiplier() {
  return clamp(1.38 - 0.50 * this.cycles.duneStability, 0.48, 1.75);
 }

 renderUniforms() {
  const c = this.cycles;
  const s = this.season;
  const clarity = clamp(1 - c.waterTurbidity, 0.04, 0.96);
  const swaleEutrophy = clamp(0.18 * (c.swaleNutrients - 0.6) + 0.25 * (this.resources.benthicAlgae - 0.8), 0, 1);
  const saltBurn = clamp((c.soilSalinity - 0.24) / 0.65, 0, 1);
  const waterStress = clamp((0.68 - c.freshwaterLens) / 0.55, 0, 1);
  return {
   waterClarity: clarity,
   turbidity: c.waterTurbidity,
   swaleEutrophy,
   swaleDO: c.swaleDO,
   plankton: this.resources.phytoplankton,
   duneNutrients: c.duneNutrients,
   swaleNutrients: c.swaleNutrients,
   duneVigor: clamp(c.duneFloraVigor, 0.35, 1.45),
   swaleVigor: clamp(c.swaleFloraVigor, 0.35, 1.45),
   saltBurn,
   waterStress,
   wrackSupply: s.sargassumFlux,
   wrackScale: clamp(0.35 + 0.5 * this.resources.wrack + .15 * c.detritusPool, 0.38, 1.65),
   seagrassScale: clamp(0.42 + 0.58 * c.seagrassHealth, 0.42, 1.42),
   algaeScale: clamp(0.48 + 0.52 * this.resources.benthicAlgae, 0.45, 1.48),
   springFlush: s.springFlush,
   summerPeak: s.summerPeak,
   autumnFlush: s.autumnFlush,
   winterDormancy: s.winterDormancy
  };
 }

 targetCount(guild, baseCount, climate = DEFAULT_COASTAL_CLIMATE, wind = null, weather = null, act = this.activity(guild,climate,wind,weather)) {
  const biomass = this.guilds[guild] ?? 1.0;
  const raw = Math.round(baseCount * clamp(0.35 + 0.65 * biomass, 0.25, 1.5) * clamp(0.25 + 0.75 * act, 0.20, 1.0));
  if(guild==='shorebirds')return Math.round(baseCount*clamp((biomass-.02)/.65,0,1.5)*(.25+.75*act));
  if(isResidentFish(guild)||isDuneHunter(guild))return Math.round(baseCount*clamp((biomass-.02)/.49,0,1.5)*(.25+.75*act));
  if(isMollusk(guild))return Math.round(baseCount*clamp((biomass-.02)*3/.98,0,1.5)*(.25+.75*act));
  if(this.seabirdBudgets[guild])return Math.round(baseCount*clamp((biomass-.02)/.49,0,1.5)*(.25+.75*act));
  if(isFlier(guild)||isShoreCrab(guild)||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='seagrassShrimp'||guild==='swimmingCrabs'||guild==='moleCrabs'||guild==='baitfish'||isHunter(guild))return Math.round(raw*clamp((biomass-.02)/.15,0,1));
  return Math.max(1, Math.min(baseCount * 2, raw));
 }

 turbidityAt(sector,bedY,along,waveFactor){
  const base=this.cycles.waterTurbidity;
  return base+(.98-base)*suspensionAt(this,sector,bedY,along,waveFactor);
 }

 seabirdBalance(guild){return seabirdBalance(this,guild);}
 hunterBalance(guild){return hunterBalance(this,guild);}
 moleCrabBalance(){return crabBalance(this,'moleCrabs',this.moleCrabBudget);}
 shrimpBalance(){return crabBalance(this,'seagrassShrimp',this.shrimpBudget);}
 molluskBalance(k){return crabBalance(this,k,this.molluskBudgets[k]);}
 flierBalance(k){return flightBalance(this,k);}
 feedFlier(...args){return this.feedLocal(...args);}
 feedLocal(guild,source,sector,requested,effort=1,crabId,preyStage){
  const wader=waders[guild]&&this.seabirdBudgets[guild];
  if(wader){
   if(!waders[guild].diet[source])return 0;
  }else if(!(isDuneHunter(guild)||isShoreCrab(guild)||strandMouths[guild]||bedMeal(guild,source)||guild==='kelpFlies'||guild==='dragonlets')||!acceptsPrey(guild,source))return 0;
  const channel=mealChannel(guild);
  if(!sector||!(requested>0)||!(effort>0))return 0;
  const hourly=wader?waderRation(this,guild,source,sector):hourlyLocalMeal(this,guild,source,sector,preyStage);
  const meal=this.foodPatches[source]?.cells[sector]?.[channel];
  // Assimilating the meal increases local consumer biomass immediately.
  // Freeze the opening ceiling so that gain cannot fund another bite.
  const limit=Math.min(hourly,meal?.limit??hourly);
  // A visible meal represents a fraction of local demand. The agent's
  // hunger and the regional biomass indices have different units.
  const bite=Math.min(requested,hourly*effort);
  const amount=Math.min(bite,limit-(meal?.paid??0)/PATCH_COUNT);
  if(!(amount>0))return 0;
  const efficiency=isDuneHunter(guild)?duneYield:guild==='baitfish'?baitYield:isResidentFish(guild)?fishYield:isMollusk(guild)?molluskYield:
   guild==='seagrassShrimp'?shrimpYield:guild==='swimmingCrabs'?swimmerYield:isHunter(guild)?hunterYield:
   guild==='moleCrabs'?moleYield:this.seabirdBudgets[guild]?birdYield:
   guild==='beachHoppers'?hopperYield:guild==='ghostCrabs'?crabYield(source):isShoreCrab(guild)?shoreYield:flightYield(guild);
  const fraction=this.transfer(source,guild,amount,efficiency,preyStage,sector,0,true,false,crabId);
  if(fraction>0)this.foodPatches[source].cells[sector][channel].limit??=limit;
  return amount/bite*fraction;
 }
 sipNectar(sector,requested,effort){
  if(!sector || !(requested>0))return 0;
  const hourly=hourlyNectar(this,sector);
  const paid=this.foodPatches['dune.nectar']?.cells[sector]?.meal?.paid??0;
  // Swarm members share one hour of outstanding demand per stretch.
  if(effort!==undefined)requested=Math.min(requested,hourly*effort);
  const portion=Math.min(requested,hourly-paid/PATCH_COUNT);
  if(!(portion>0))return 0;
  const amount=-changeFood(this,'dune.nectar',sector,-portion/nectarMass)*nectarMass;
  if(!(amount>0))return 0;
  duneWithdrawal(this.duneBudgets.nectar,'sandGnats',amount,true);
  this.energyFlow.withdrawn+=amount;
  creditMeal(this,'dune.nectar',sector,amount,24);
  this._distribute(amount,'sandGnats',flightYield('sandGnats'),sector,0,false,'dune.nectar');
  return amount/requested;
 }
 insectBalance(k){return insectBalance(this,k);}
 duneBalance(k){return duneBalance(this,k);}
 duneHunterBalance(k){return crabBalance(this,k,this.duneHunterBudgets[k]);}
 shoreCrabBalance(k){return crabBalance(this,k,this.shoreCrabBudgets[k]);}
 fishBalance(k){return crabBalance(this,k,this.fishBudgets[k]);}
 _residentBudget(guild){
  if(isDuneHunter(guild))return this.duneHunterBudgets[guild];
  if(isFlier(guild))return this.flierBudgets[guild];
  if(isShoreCrab(guild))return this.shoreCrabBudgets[guild];
  if(isResidentFish(guild))return this.fishBudgets[guild];
  if(isMollusk(guild))return this.molluskBudgets[guild];
  switch(guild){
   case 'seagrassShrimp':return this.shrimpBudget;
   case 'swimmingCrabs':return this.swimmingCrabBudget;
   case 'moleCrabs':return this.moleCrabBudget;
   case 'ghostCrabs':return this.ghostCrabBudget;
  }
 }
 swimmingCrabBalance(){return crabBalance(this,'swimmingCrabs',this.swimmingCrabBudget);}
 ghostCrabBalance(){return ghostCrabBalance(this);}
 hopperBalance(){return hopperBalance(this);}
 baitfishBalance(){return baitfishBalance(this);}
 marineBalance(){return marineBalance(this);}

 // Weight structural shelter by the local share of surviving roots.
 // The underlying blade stock remains available for nutrient accounting.
 canopyAt(sector,bedY,along,waveFactor){
  const grass=localStock(this,'seagrassHealth',sector);
  if(!sector||this.meadowCover===1)return grass;
  const cover=meadowAt(this,sector,bedY,along,waveFactor);
  return .15+(grass-.15)*cover/Math.max(1e-6,this.meadowCover);
 }

 foodAt(source,sector){
  if(swimmingSpecies(source))return crabStock(this,source,sector);
  if(source==='reefSwaleFish')return .02+residentFish.reduce((s,k)=>s+(localStock(this,k,sector)-.02),0);
  if(source==='benthicMollusks')return .02+mollusks.reduce((s,k)=>s+(localStock(this,k,sector)-.02),0);
  if(source==='seabirds')return localStock(this,'laughingGulls',sector)+localStock(this,'royalTerns',sector)-.02;
  return localStock(this,source,sector)??this.guilds[source];
 }

 depositFood(source,sector,amount,materialId){
  if(!Object.hasOwn(this.resources,source) || !(amount>0) || !Number.isFinite(amount))return 0;
  const added=changeFood(this,source,sector,amount,source==='wrack'?materialId:undefined);
  if(stocksFor(this).includes(source))this.marineBudget.deposits+=added;
  this.energyFlow.deposited+=added;
  if(source==='wrack')this.shoreBudget.deposits+=added;
  return added;
 }

 burnWrack(sector,id,amount){
  if(!this.origins||!(amount>0)||!Number.isFinite(amount))return 0;
  const burned=-changeFood(this,'wrack',sector,-amount,id,'burned');
  const b=this.shoreBudget;
  b.wrackBurned=(b.wrackBurned??0)+burned;
  return burned;
 }

 // Keep a meal's tissue, excretion and detritus at the feeding site.
 // Conversion fractions are model parameters in normalized stock units.
 _credit(pool,key,amount,sector,crabId){
  if(sector)return changeFood(this,key,sector,amount,crabId);
  const accepted=Math.min(amount,(pool===this.cycles?3.2:5)-pool[key]);
  pool[key]+=accepted;
  return accepted;
 }

 _distribute(amount,consumer,efficiency,sector,reserved=0,marine=false,source='carrion',crabId){
  if(consumer==='seabirds')consumer=legacyConsumer(source);
  const flow=this.energyFlow;
  const gain=Object.hasOwn(this.guilds,consumer)
   ?this._credit(this.guilds,consumer,amount*efficiency,sector,crabId):0;
  // Respired biomass leaves the local food pools, even for visible meals.
  const cost=consumer==='baitfish'?baitFeedingCost:isDuneHunter(consumer)?duneCost:isFlier(consumer)?flightCost:isShoreCrab(consumer)?shoreCost:isResidentFish(consumer)?fishCost:isMollusk(consumer)?molluskCost:consumer==='seagrassShrimp'?shrimpFeedingCost:consumer==='swimmingCrabs'?swimmerFeedingCost:consumer==='moleCrabs'?moleFeedingCost:consumer==='ghostCrabs'?crabFeedingCost:consumer==='beachHoppers'?feedingCost:0;
  const respired=Math.min(Math.max(0,amount-gain-reserved),amount*cost);
  // Visible meals replace background feeding, including its oxygen demand.
  if(consumer==='sheepsheadMinnows')this.cycles.swaleDO=Math.max(.08,this.cycles.swaleDO-respired);
  if(consumer==='pinfish'||isBivalve(consumer)){
   const before=this.resources.marineOxygen;
   if(sector)changeFood(this,'marineOxygen',sector,-respired);
   else this.resources.marineOxygen=Math.max(.02,this.resources.marineOxygen-respired);
   this.marineBudget.oxygenUse+=before-this.resources.marineOxygen;
  }
  const waste=amount-gain-reserved-respired;
  if(isHunter(consumer)){
   const b=this.hunterBudgets[consumer];
   b.assimilated+=gain;
   b.observed[source]=(b.observed[source]??0)+amount;
   b.waste+=waste;
   marine=true;
  }
  const resident=this._residentBudget(consumer);
  if(resident){
   const b=resident;
   if(!isDuneHunter(consumer) && !isFlier(consumer) && !isShoreCrab(consumer) && consumer!=='ghostCrabs' && consumer!=='sheepsheadMinnows')marine=true;
   b.observed[source]=(b.observed[source]??0)+amount;
   b.respiration+=respired;
   b.waste+=waste;
  }
  if(consumer==='beachHoppers'){
   if(source==='wrack')this.hopperBudget.observedFood+=amount;
   else this.hopperBudget.scavenged=(this.hopperBudget.scavenged??0)+amount;
   this.hopperBudget.respiration+=respired;
   this.hopperBudget.waste+=waste;
  }
  if(consumer==='baitfish'){
   this.baitfishBudget.feeding+=amount;
   this.baitfishBudget.observed=(this.baitfishBudget.observed??0)+amount;
   this.baitfishBudget.respiration+=respired;
   this.baitfishBudget.waste+=waste;
   marine=true;
  }
  const bird=this.seabirdBudgets[consumer];
  const guano=bird?this._credit(this.cycles,'duneNutrients',waste*guanoShare(this.externalState.avianRoostBoost),sector):0;
  const dissolved=consumer==='pinfish'?waste*.5:consumer==='seagrassShrimp'?waste*shrimpDissolvedShare:0;
  const nutrients=dissolved?this._credit(this.resources,'marineNutrients',dissolved,sector):0;
  this.marineBudget.excretion+=nutrients;
  const bed=marine?this._credit(this.resources,'sedimentFood',waste-guano-dissolved,sector):0;
  if(consumer==='baitfish')this.baitfishBudget.overflow+=waste-bed;
  // A predator's death returns tissue directly. A catch belongs to the eater.
  const hunter=this.hunterBudgets[consumer||source];
  if(hunter){
   hunter.sediment+=bed;
   hunter.carcasses+=reserved;
   hunter.overflow+=waste-bed;
  }
  this.marineBudget.biodeposits+=bed;
  const swale=consumer==='sheepsheadMinnows'||(!consumer && source==='sheepsheadMinnows');
  const recycledSwale=swale?this._credit(this.cycles,'swaleNutrients',waste,sector):0;
  const litter=marine||swale?0:this._credit(this.cycles,'detritusPool',waste-guano,sector);
  this.shoreBudget.mealWaste+=litter;
  if(!consumer && this.seabirdBudgets[source]){
   const b=this.seabirdBudgets[source];
   b.carcasses=(b.carcasses??0)+reserved;
   b.sediment+=bed;b.litter+=litter;b.overflow+=waste-litter-bed;
  }
  if(bird){
   const b=this.seabirdBudgets[consumer];
   b.observed[source]=(b.observed[source]??0)+amount;
   if(!waders[consumer])b.pending+=amount;
   b.waste+=waste;b.guano+=guano;b.litter+=litter;b.overflow+=waste-guano-litter;
  }
  flow.guano+=guano;
  flow.assimilated+=gain;
  const recycled=recycledSwale+litter+guano+bed+nutrients;
  flow.recycled+=recycled;
  const overflow=waste-recycled;
  flow.exported+=respired+overflow;
  if(source==='baitfish' && consumer)recordBaitMeal(this,consumer,true,amount,gain,respired,recycled+reserved,overflow);
  if(source==='bayScallops' && consumer)recordMeal(this.molluskBudgets[source].audit,consumer,true,amount,gain,respired,bird?recycled:bed,overflow);
  if(source==='seagrassShrimp' && consumer)recordMeal(this.shrimpBudget.audit,consumer,true,amount,gain,respired,recycled+reserved,overflow);
  const budget=strandBudget(this,consumer);
  if(budget){
   recordSwashMeal(budget.audit.food,source,true,amount,gain,respired,bed,litter,guano,overflow);
  }
  const strand=strandBudget(this,source);
  if(strand && !consumer){
   const loss=strand.audit.loss;
   loss.sediment+=bed;loss.litter+=litter;loss.carrion+=reserved;loss.overflow+=overflow;
  }
  if((strand||source==='moleCrabs'||source==='coquinaClams'||source==='marshPeriwinkles') && consumer){
   const budget=strand??(source==='moleCrabs'?this.moleCrabBudget:this.molluskBudgets[source]);
   recordSwashMeal(budget.audit,consumer,true,amount,gain,respired,bed,litter,guano,overflow);
  }
  if(source==='swimmingCrabs' && consumer){
   const audit=this.swimmingCrabBudget.audit;
   recordMeal(audit,consumer,true,amount,gain,respired,recycled+reserved,overflow);
   recordCrabMix(audit,consumer,'observed',amount,crabId==='blue-crab'?amount:0,crabId==='speckled-crab'?amount:0);
  }
  return {recycled,overflow};
 }

 // Events use the solver's stock units and lower bounds. Only biomass
 // actually withdrawn can become tissue or litter. Overflow leaves the patch.
 transfer(source, consumer, requested, efficiency, stage, sector, reserveFraction=0, localMeal=false, submergedDeath=false, crabId) {
  const wader=waders[consumer]&&this.seabirdBudgets[consumer];
  if(wader){
   if(!waders[consumer].diet[source]||this.foodAt(consumer,sector)<=.02)return 0;
   efficiency=birdYield;
  }
  if(swimmingSpecies(source)){
   // Only local beds resolve species. A named removal must never drain the region.
   if(!sector)return 0;
   crabId=source;
   source='swimmingCrabs';
  }
  if(blueOnlyPrey(source) && consumer==='swimmingCrabs'){
   if(crabId==='speckled-crab')return 0;
   crabId='blue-crab';
  }
  const namedCrab=source==='swimmingCrabs' && swimmingSpecies(crabId);
  if(namedCrab && !sector)return 0;
  if(consumer==='swimmingCrabs' && swimmingSpecies(crabId) && this.foodAt(crabId,sector)<=.02)return 0;
  if(consumer==='reefSwaleFish')consumer=source==='swaleLarvae'?'sheepsheadMinnows':'pinfish';
  if(source==='reefSwaleFish')source='pinfish';
  if(consumer==='benthicMollusks')consumer=source==='benthicAlgae'?'marshPeriwinkles':'bayScallops';
  if(source==='benthicMollusks')source=dietFor(consumer)?.bayScallops?'bayScallops':'coquinaClams';
  if(source==='seabirds')source='laughingGulls';
  if(consumer==='seabirds'){
   consumer=legacyConsumer(source);
   if(this.guilds.seabirds>=5)efficiency=0;
  }
  if(isDuneHunter(consumer)){
   const singer=this.insects[source] && (stage==='nymphs'||(stage==='adults' && consumer==='racerunners'));
   if((!singer && !dietFor(consumer)[source])||this.foodAt(consumer,sector)<=.02)return 0;
   efficiency=duneYield;
  }
  if(isFlier(consumer)){
   if((!dietFor(consumer)[source] && !(consumer==='kelpFlies' && source==='detritusPool')) || this.foodAt(consumer,sector)<=.02)return 0;
   efficiency=flightYield(consumer);
  }
  if((isHunter(source)||isDuneHunter(source)||isFlier(source)||isShoreCrab(source)||isResidentFish(source)) && consumer && !dietFor(consumer)?.[source])return 0;
  if(isShoreCrab(consumer) && ((!dietFor(consumer,crabId)[source] && !(consumer==='hermitCrabs' && source==='detritusPool')) || this.foodAt(consumer,sector)<=.02))return 0;
  if((isResidentFish(consumer)||isMollusk(consumer)) && (!dietFor(consumer)[source] || this.foodAt(consumer,sector)<=.02))return 0;
  if(finiteColony(consumer) && this.foodAt(consumer,sector)<=.02)return 0;
  if((this._residentBudget(consumer)||consumer==='beachHoppers'||isHunter(consumer)||this.seabirdBudgets[consumer]) && this.guilds[consumer]<=.02)return 0;
  if(source==='marineOxygen'||source==='marineNutrients')return 0;
  const carrion = source === 'detritusPool';
  const insect = stage && this.insects[source];
  const stageKey=insect && source+'.'+stage;
  if(insect && (!Object.hasOwn(insectMass,stage)||(consumer&&!isDuneHunter(consumer))))return 0;
  const singerBudget=insect && this.insectBudgets[source];
  const units = insect ? insectMass[stage] : 1;
  const leaf=source==='swaleFloraVigor';
  const pool = insect || (carrion||leaf ? this.cycles : Object.hasOwn(this.resources,source) ? this.resources : this.guilds);
  if(insect)source=stage;
  if (!Object.hasOwn(pool,source) || !(requested > 0)) return 0;
  let amount = Math.min(requested, Math.max(0,pool[source]*units - (insect ? 0 : carrion ? .05 : leaf ? .15 : .02)));
  if(source==='baitfish'&&stage&&this.baitfishBudget.young)amount=takeYoung(this,stage,sector,requested,!consumer);
  else if(sector && insect && !consumer)amount=-changeFood(this,stageKey,sector,-amount/units)*units;
  else if(sector && insect)amount=takeStage(this,stageKey,sector,amount,units,consumer==='tigerBeetles'?'beetle':false);
  else if(sector)amount=-changeFood(this,source,sector,-amount,crabId);
  else if((isHunter(source)||this._residentBudget(source)||source==='beachHoppers'||this.seabirdBudgets[source]) && amount===pool[source]-.02)pool[source]=.02;
  else if(source==='wrack' && this.origins){
   const {stock,share}=openingWrack(this);
   changeWrack(this.origins.rafts,stock,-amount,share);
   pool[source]=amount===stock ? .02 : pool[source]-amount;
  }else pool[source] -= amount/units;
  if(!(amount>0))return 0;
  if(insect)insectCatch(singerBudget,consumer,amount,true,stage);
  if(sector&&(wader||(localMeal||namedCrab||consumer==='kelpFlies'||consumer==='dragonlets'||isShoreCrab(consumer))&&acceptsPrey(consumer,source))){
   creditMeal(this,source,sector,amount,24,mealChannel(consumer));
  }else if(!sketchDiets[consumer]&&dietFor(consumer)?.[source]){
   const meals=this.mealCredits[consumer]??={};
   const credit=meals[source]??={amount:0,remaining:.25};
   credit.amount+=amount;
  }
  if(this.seabirdBudgets[source])this.seabirdBudgets[source][consumer?'predation':'mortality']+=amount;
  const resident=this._residentBudget(source);
  if(resident){
   const b=resident;
   if(consumer)b.predators[consumer]=(b.predators[consumer]??0)+amount;
   else b.mortality+=amount;
  }
  if(source==='beachHoppers'){
   const b=this.hopperBudget;
   if(consumer)b.observed[consumer]=(b.observed[consumer]??0)+amount;
   else b.mortality+=amount;
  }
  if(isHunter(source)){
   const b=this.hunterBudgets[source];
   b[consumer?'predation':'mortality']+=amount;
   if(consumer)b.predators[consumer]=(b.predators[consumer]??0)+amount;
  }
  if(source==='baitfish'){
   if(consumer)this.baitfishBudget.visibleMeals+=amount;
   else this.baitfishBudget.mortality+=amount;
  }
  if(consumer==='marshPeriwinkles' && source==='benthicAlgae')noteScrapes(this,sector,amount);
  if(stocksFor(this).includes(source))this.marineBudget.meals+=amount;
  if(source==='wrack')this.shoreBudget.wrackMeals+=amount;
  if(carrion)this.shoreBudget.litterMeals+=amount;
  // The credited part of filtration is absent from the midpoint flux.
  // Apply its clearing here, alongside the observed withdrawal.
  if((consumer==='moleCrabs'||isBivalve(consumer)) && source==='phytoplankton'){
   this.cycles.waterTurbidity=Math.max(.04,this.cycles.waterTurbidity*Math.exp(-(consumer==='moleCrabs'?swashClearing:.72)*amount));
  }
  const reserved=amount*reserveFraction;
  this.energyFlow.withdrawn+=amount;
  this.energyFlow.carrion+=reserved;
  const marine=submergedDeath||(!consumer && (isMollusk(source)||source==='pinfish'||source==='seagrassShrimp'))||source==='swimmingCrabs'||(source==='moleCrabs' && (!consumer||consumer==='swimmingCrabs')) || (!consumer && (source==='baitfish'||isHunter(source))) || ['seagrassShrimp','pinfish','rays','swimmingCrabs','surfFish','redDrum','spottedSeatrout','southernFlounder','coastalSharks'].includes(consumer)
   && (stocksFor(this).includes(source)||source==='baitfish'||source==='seagrassShrimp'||isMollusk(source));
  const disposition=this._distribute(amount,consumer,efficiency,sector,reserved,marine,stageKey||source,crabId);
  if(insect && !consumer){
   singerBudget.audit.returned+=disposition.recycled;
   singerBudget.audit.exported+=disposition.overflow;
   singerBudget.audit.carrion+=reserved;
  }
  return amount / requested;
 }

 // Only terminal drying spends stock. A live animal can refloat repeatedly.
 recordStranding(id,stage,sector,presence){
  if(!this.drifters[id] || !['young','adult'].includes(stage) || !(presence>0))return 0;
  const units=drifterUnits(stage);
  const amount=takeStage(this,id+'.'+stage,sector,units*.001*Math.min(1,presence),units);
  this.energyFlow.drifterStranding+=amount;
  this.energyFlow.withdrawn+=amount;
  this._distribute(amount,null,0,sector);
  return amount;
 }

 recordDrifterCapture(id,stage,sector,requested,preyStage){
  if(!this.drifters[id]||!sector||!(requested>0)||!['adult','young'].includes(stage))return 0;
  const source=id+'.'+stage, stock=localStock(this,source,sector);
  if(!(stock>0))return 0;
  const amount=preyStage?takeYoung(this,preyStage,sector,requested):-changeFood(this,'baitfish',sector,-requested);
  if(!(amount>0))return 0;
  this.baitfishBudget.drifterMeals+=amount;
  return this._feedDrifter(source,stage,sector,stock,amount,id);
 }

 // An encounter spends the same fraction of the represented cohort as
 // terminal drying. No stranding credit or second carcass is due.
 consumeDrifter(prey,hunter){
  const {speciesId:id,stage,foodSector:sector,presence,state}=prey;
  if(!this.drifters[id]||!sector||!(presence>.05)||!['adult','young'].includes(stage))return 0;
  const crab=hunter.speciesId==='ghost-crab';
  const source=hunter.speciesId+'.'+hunter.stage;
  let stock;
  if(crab){
   if(hunter.alive===false||hunter.isPlaced||hunter.carried||hunter.alertStage===3||hunter.burrowDepth>0)return 0;
   if(this.foodAt('ghostCrabs',hunter.foodSector??sector)<=.02||state!=='stranded'||id!=='portuguese-man-o-war')return 0;
  }else{
   if(state!=='drifting'||id!=='moon-jelly'||hunter.speciesId!=='sea-nettle'||
      !['adult','young'].includes(hunter.stage))return 0;
   stock=localStock(this,source,hunter.foodSector);
   if(!(stock>0))return 0;
  }
  const units=drifterUnits(stage);
  const amount=-units*changeFood(this,id+'.'+stage,sector,-.001*Math.min(1,presence));
  if(!(amount>0))return 0;
  prey.state='consumed';
  prey.visibility=prey.presence=0;
  prey.consumedUntil=this.ecoHours+6;
  this.energyFlow.drifterPredation+=amount;
  if(crab){
   this.energyFlow.captures++;
   this.energyFlow.withdrawn+=amount;
   this._distribute(amount,'ghostCrabs',.32,sector,0,false,id+'.'+stage);
  }else this._feedDrifter(source,hunter.stage,hunter.foodSector,stock,amount);
  return amount;
 }

 _feedDrifter(source,stage,sector,stock,amount,baitEater){
  // Stage equivalents match stranding. Recycle any surplus at saturation.
  const units=drifterUnits(stage);
  const gain=units*changeFood(this,source,sector,Math.min(.35*amount/units,Math.max(0,1-stock)/PATCH_COUNT));
  creditMeal(this,source,sector,amount);
  this.energyFlow.captures++;
  this.energyFlow.drifterFeeding+=amount;
  this.energyFlow.withdrawn+=amount;
  this.energyFlow.assimilated+=gain;
  // Visible meals already contribute to exported flow. Do not also
  // charge the background drifter respiration counter for these catches.
  const cost=baitEater?drifterFeedingCost*amount:0;
  this.energyFlow.exported+=cost;
  const {recycled,overflow}=this._distribute(amount-cost,null,0,sector,gain,true);
  if(baitEater)recordBaitMeal(this,baitEater,true,amount,gain,cost,recycled,overflow);
  return amount;
 }

 // A manually jumped calendar can show a nest before the solver's first
 // laying season. Fund a single opening cohort, never refill a spent one.
 _openClutch(parent,sector,b){
  if(b.openingEggs||b.openingChicks||b.laid)return;
  const mass=-changeFood(this,parent,sector,-.059*Math.max(0,this.foodAt(parent,sector)-.02)/PATCH_COUNT);
  if(mass>0){
   b.laid+=mass;
   changeFood(this,parent+'.eggs',sector,mass);
  }
 }

 recordAbandonedEggs(parent,sector,count){
  if(!sector||!isSeabird(parent)||!(count>0))return 0;
  const b=this.seabirdBudgets[parent],source=parent+'.eggs';
  this._openClutch(parent,sector,b);
  const flow=this.energyFlow;
  flow.abandonedEggs=(flow.abandonedEggs??0)+count;
  const amount=-changeFood(this,source,sector,-this.foodAt(source,sector)*count*.002/PATCH_COUNT);
  if(!(amount>0))return 0;
  b.eggLoss+=amount;
  creditMeal(this,source,sector,amount,24,'eggLoss');
  flow.withdrawn+=amount;
  this._distribute(amount,null,0,sector,0,false,parent);
  return amount;
 }

 recordNestRaid(consumer,parent,egg,flux,sector,site){
  if(parent==='seabirds')parent='laughingGulls';
  if(consumer==='seabirds')consumer='laughingGulls';
  const b=this.seabirdBudgets[parent],stage=egg?'eggs':'chicks',source=parent+'.'+stage;
  const visitor=consumer==='raccoons'&&this.barrierWildlife&&!!this.origins;
  if(!isSeabird(parent)||!(flux>0))return 0;
  if(!visitor&&(!(consumer==='ghostCrabs'||(egg&&consumer==='laughingGulls'))||this.foodAt(consumer,sector)<=.02))return 0;
  if(site&&sector)this._openClutch(parent,sector,b);
  if(site && sector && !egg && !b.openingChicks&&!b.hatched){
   const mass=-changeFood(this,parent+'.eggs',sector,-b.eggs);
   b.hatched+=mass;
   changeFood(this,source,sector,mass);
  }
  // A visible scrape represents a sample of local nests. Scale the animal's
  // reward by the fraction paid, independently of the regional stock units.
  const request=site?Math.min(flux*.004,this.foodAt(source,sector)*.002/PATCH_COUNT):flux*.004;
  const amount=sector?-changeFood(this,source,sector,-request):Math.min(request,b[stage]);
  if(!(amount>0))return 0;
  if(!sector)b[stage]-=amount;
  else creditMeal(this,source,sector,amount,24,mealChannel(consumer));
  b[egg?'eggsTaken':'chicksTaken']+=amount;
  this.energyFlow.withdrawn+=amount;
  if(visitor){
   woodlandMeal(b,stage,amount,true);
   this.energyFlow.exported+=amount;
  }else this._distribute(amount,consumer,consumer==='ghostCrabs'?crabYield(source):birdYield,sector,0,false,source);
  this.energyFlow.captures++;
  return amount/request;
 }

 recordChickDeath(guild,sector,nutrition=0){
  const b=this.seabirdBudgets[guild],source=guild+'.chicks';
  this.energyFlow.deaths++;
  if(!sector||!isSeabird(guild))return 0;
  const amount=-changeFood(this,source,sector,-this.foodAt(source,sector)*.002/PATCH_COUNT);
  if(!(amount>0))return 0;
  b.chickLoss+=amount;
  creditMeal(this,source,sector,amount,24,'chickLoss');
  const reserved=amount*clamp(nutrition,0,.8);
  this.energyFlow.withdrawn+=amount;
  this.energyFlow.carrion+=reserved;
  if(reserved)this.energyFlow.carcassRecycle++;
  this._distribute(amount,null,0,sector,reserved,false,guild);
  return reserved/.008;
 }

 // An independently funded animal supplies the whole meal. Its diet class
 // offsets the next search, while the hunter records the actual species.
 recordVisitorMeal(consumer,species,foodClass,amount,sector){
  creditMeal(this,foodClass,sector,amount,24,mealChannel(consumer));
  this.energyFlow.withdrawn+=amount;
  this.energyFlow.captures++;
  this._distribute(amount,consumer,hunterYield,sector,0,true,species);
 }

 recordPredation(predGuild, preyGuild, flux = .02, stage, sector, effort, crabId) {
  if(swimmingSpecies(preyGuild)){
   crabId=preyGuild;
   preyGuild='swimmingCrabs';
  }
  if(preyGuild==='swimmingCrabs' && swimmingSpecies(crabId)){
   if(!sector || !acceptsPrey(predGuild,preyGuild))return 0;
   effort??=.1;
  }
  if(preyGuild==='benthicMollusks' && predGuild==='cownose-ray')preyGuild='bayScallops';
  if(isMollusk(preyGuild) && !dietFor(predGuild)?.[preyGuild])return 0;
  const insect=stage&&this.insects[preyGuild];
  const fraction = waders[predGuild]&&this.seabirdBudgets[predGuild]&&sector
   ?this.feedLocal(predGuild,preyGuild,sector,flux*.018,effort??.125,crabId,preyGuild==='baitfish'?stage:undefined)
   :(isDuneHunter(predGuild)||strandMouths[predGuild]||bedMeal(predGuild,preyGuild))&&sector&&effort!==undefined&&acceptsPrey(predGuild,preyGuild)
   ?this.feedLocal(predGuild,preyGuild,sector,flux*.018,effort,crabId,preyGuild==='baitfish'?stage:undefined)
   :predGuild==='dragonlets'&&sector&&dietFor(predGuild)[preyGuild]
   ?this.feedFlier(predGuild,preyGuild,sector,flux*.018)
   :Object.hasOwn(this.migration,predGuild)
   ?visitorStrike(this,predGuild,preyGuild,flux*.018,sector,stage)
   :this.transfer(preyGuild,predGuild,flux * (insect ? .00045 : .018),predGuild==='swimmingCrabs'?swimmerYield:isResidentFish(predGuild)?fishYield:predGuild==='ghostCrabs'?crabYield(preyGuild):insect ? .4 : isHunter(predGuild)?hunterYield:.35,stage,sector,0,false,false,crabId);
  if(!fraction)return 0;
  this.energyFlow.captures++;
  return fraction;
 }

 recordBirth(guild, hatch = false) {
  // Offspring partition existing parental biomass. Growth is paid for by feeding.
  this.energyFlow.births++;
  if (hatch) this.energyFlow.hatchlings++;
 }

 // Use the same hourly mortality functions as the regional solver, with
 // local stock and regional habitat. Feeding and predation are separate hazards.
 _adultLoss(guild,stock){
  if(waders[guild]&&this.seabirdBudgets[guild])return waderLoss(guild,stock);
  if(this.seabirdBudgets[guild])return birdMortality(stock);
  if(isHunter(guild))return hunterMortality(guild,stock);
  if(guild==='baitfish')return baitMortality(stock);
  const c=this.cycles,n={[guild]:stock+.02};
  if(isFlier(guild))return adultCrowding(guild)*stock*stock;
  if(isDuneHunter(guild))return duneRates(guild,n,1,{}).mortality;
  if(isShoreCrab(guild))return shoreCrabRates(guild,n,1,{},{}).mortality;
  if(isMollusk(guild))return molluskRates(guild,n,1,c.seagrassHealth,{},{}).mortality;
  if(isResidentFish(guild)){
   const bay=guild==='pinfish';
   return residentFishRates(guild,n,1,bay?c.seagrassHealth:c.freshwaterLens,
    bay?this.resources.marineOxygen:c.swaleDO,{},{}).mortality;
  }
  if(guild==='ghostCrabs')return ghostCrabRates(n,1,{},0).mortality;
  if(guild==='beachHoppers')return hopperRates(n,1,0,{}).mortality;
  if(guild==='moleCrabs')return moleCrabRates(n,1,{},{}).mortality;
  if(guild==='swimmingCrabs'||guild==='seagrassShrimp')return bedCrowding(guild,c.seagrassHealth)*stock*stock;
  return 0;
 }

 recordDeath(guild, cause = 'starvation', terrestrial = false, sector, nutrition=0, crabId,stage,retainOnBed=false) {
  this.energyFlow.deaths++;
  const share=terrestrial||retainOnBed?Math.min(.8,Math.max(0,nutrition)):0;
  const local=sector && (GUILD_KEYS.includes(guild)||this.seabirdBudgets[guild]);
  let request=.008;
  if(local){
   const stock=Math.max(0,this.foodAt(guild,sector)-.02);
   request=this._adultLoss(guild,stock)/(PATCH_COUNT*(localCounts[guild]??1));
  }
  if(stage)request=this.foodAt(stage,sector)/(PATCH_COUNT*localCounts[guild]);
  const amount=request*this.transfer(guild,null,request,0,stage,sector,share,false,!terrestrial && (retainOnBed||exposedShare(guild)!=null),crabId);
  if(local && !stage && amount>0)creditMeal(this,guild,sector,amount,24,lossChannel(guild));
  const fraction=amount/.008;
  if(share && fraction)this.energyFlow.carcassRecycle++;
  return share*fraction;
 }

 // A carcass has already been debited from its source population. Every
 // eater, including decomposers, draws on this same finite reserve.
 withdrawRemains(car,request){
  const unit=car.unitMass??.008;
  const bite=Math.min(car.nutrition,request,this.energyFlow.carrion/unit);
  if(!(unit>0&&bite>0))return 0;
  car.nutrition-=bite;
  const amount=bite*unit;
  this.energyFlow.carrion=Math.max(0,this.energyFlow.carrion-amount);
  return amount;
 }

 decompose(sector,request,car,subtidal=false){
  if(!(request>0&&sector)||car&&!!car.subtidal!==!!subtidal)return 0;
  if(subtidal){
   const oxygen=Math.max(0,this.foodAt('marineOxygen',sector)-.02)/PATCH_COUNT;
   request=Math.min(request,oxygen/.26);
   if(!(request>0))return 0;
  }
  const amount=car?this.withdrawRemains(car,request/(car.unitMass??.008)):
   -changeFood(this,subtidal?'sedimentFood':'detritusPool',sector,-request);
  if(!(amount>0))return 0;
  const f=this.energyFlow;
  if(!car){
   if(subtidal)this.marineBudget.bedMeals+=amount;
   else this.shoreBudget.litterMeals+=amount;
   f.withdrawn+=amount;
  }
  // The same mineral yield returns to the surrounding medium. Oxygen
  // is a separate saturation index, not part of the nutrient currency.
  let nutrients;
  if(subtidal){
   nutrients=this._credit(this.resources,'marineNutrients',.74*amount,sector);
   this.marineBudget.excretion+=nutrients;
   this.marineBudget.oxygenUse-=changeFood(this,'marineOxygen',sector,-.26*amount);
  }else nutrients=this._credit(this.cycles,'duneNutrients',.52*amount,sector)+
   this._credit(this.cycles,'swaleNutrients',.22*amount,sector);
  f.recycled+=nutrients;f.exported+=amount-nutrients;
  f.nightMeals=(f.nightMeals??0)+amount;
  return amount;
 }

 consumeRemains(car,request,guild,washed=false){
  if(car.subtidal&&guild)return 0;
  if(isFlier(guild) && (guild!=='kelpFlies'||this.foodAt(guild,car.foodSector)<=.02))return 0;
  if(isShoreCrab(guild) && (guild!=='hermitCrabs'||this.foodAt(guild,car.foodSector)<=.02))return 0;
  if(finiteColony(guild) && this.foodAt(guild,car.foodSector)<=.02)return 0;
  const amount=this.withdrawRemains(car,request);
  if(!amount)return 0;
  const bite=amount/(car.unitMass??.008);
  this._distribute(amount,guild,guild ? .32 : 0,car.foodSector,0,washed||car.subtidal);
  if(washed)this.energyFlow.washedCarrion+=amount;
  return bite;
 }

 recordCarcassScavenge(flux = .006, guild, sector) {
  // Diffuse detritus feeding without an individual carcass.
  return this.transfer('detritusPool',guild,flux * .008,.32,undefined,sector);
 }

 restore(snapshot) {
  this.reset(snapshot.seed);
  const defaults=this.energyFlow,resources=this.resources,guilds=this.guilds;
  const initialRafts=this.origins?.rafts;
  for (const key of Object.keys(this.snapshot())) {
   if (snapshot[key] !== undefined) this[key] = structuredClone(snapshot[key]);
  }
  // Fill only absent populations from the same dated observation. The
  // restored prey stock already has a history of its own. Historical meals
  // of a missing visitor belong on the opening side of the transfer audit.
  let regional;
  const prior=()=>regional??=this.priorHistory?.(this.seed,this.season.day);
  const live=this.barrierWildlife&&this.origins;
  for(const k of ['greatBlueHerons','ruddyTurnstones','semipalmatedPlovers','leastTerns','blackSkimmers']){
   if(live&&snapshot.guilds?.[k]==null)this.guilds[k]=prior()?.guilds[k]??guilds[k];
  }
  for(const id of ['gulf-flounder','bluefish'])if(live&&!snapshot.migration?.[id]&&prior()?.migration[id]){
   const fish=regional.migration[id];
   this.migration[id]=fish;
   if(snapshot.baitfishBudget?.audit)this.baitfishBudget.audit.visitor+=fish.meals;
  }
  // Older saves have no local squid or historic squid imports.
  this.migration={...initialMigration(this.briefSquid,this.barrierWildlife&&'origins' in this),...this.migration};
  if('origins' in this)openPassages(this.migration);
  // Old saves lack elevations. Let already stranded tissue finish its
  // original decay clock while tracking all subsequent deposits.
  this.carrionBudget.washed??=0;
  this.carrionBudget.peaks??=[];
  this.carrionBudget.elevations??=startCarrion().elevations;
  if(!snapshot.offshore)this.offshore=initialOffshore(this.season.day);
  if(!snapshot.meadowBeds||snapshot.meadowCover===undefined)this.meadowBeds=initialMeadow(this.meadowCover);
  this.guilds={...guilds,...this.guilds};
  linkSeabirds(this);
  linkMollusks(this);
  linkResidentFish(this);
  migrateDuneHunters(this);
  linkDuneFamilies(this,snapshot);
  if(!snapshot.duneBudgets)this.duneBudgets=startDuneBudgets(this);
  else {
   // A missing family record was restored as adults alone. Rebase its
   // stage history even if the save retained the aggregate food budget.
   ensureNestAudits(this,this.duneBudgets,snapshot);
  }
  if(!snapshot.duneHunterBudgets)this.duneHunterBudgets=startDuneHunters(this);
  splitPreyCredits(this);
  if(!snapshot.flierBudgets)this.flierBudgets=startFliers(this);
  if(!snapshot.shoreCrabBudgets)this.shoreCrabBudgets=startShoreCrabs(this);
  if(!snapshot.fishBudgets)this.fishBudgets=startFish(this);
  if(!snapshot.molluskBudgets)this.molluskBudgets=startMollusks(this);
  this.seabirdBudgets={...startSeabirds(this,regional?.seabirdBudgets),...structuredClone(snapshot.seabirdBudgets)};
  for(const b of Object.values(this.seabirdBudgets)){b.carcasses??=0;b.sediment??=0;}
  this.energyFlow={...defaults,...this.energyFlow};
  this.resources={...resources,...this.resources};
  if(snapshot.marineBudget?.bedMeals===undefined)this.marineBudget=marineBudget(this);
  else {
   this.marineBudget.sedimentExport??=0;
   this.marineBudget.sedimentOverflow??=0;
   // Old saves pooled these organisms with the detritus and microbes.
   // Count only the newly introduced reserve floors as opening stock.
   for(const [key,from,share] of [['dissolvedOrganics','sedimentFood',.08],['protozoa','microbes',.04],['meiofauna','sedimentFood',.04]]){
    if(snapshot.resources[key]!==undefined)continue;
    const split=share*Math.max(0,this.resources[from]-.02);
    this.resources[from]-=split;
    this.resources[key]=split+.02;
    this.marineBudget.opening+=.02;
   }
  }
  if('origins' in this){
   splitBenthos(this.resources,snapshot.resources,this.marineBudget);
   this.marineBudget={...bedFluxes,...this.marineBudget};
   if(snapshot.marineBudget?.bedMeals===undefined)this.marineBudget=marineBudget(this);
  }
  this.hunterBudgets={...startHunters(this,undefined,true),...structuredClone(snapshot.hunterBudgets)};
  for(const [guild,b] of Object.entries(this.hunterBudgets)){
   b.recruits??=b.hatch;
   b.larvae??=0;
   b.openingLarvae??=0;
   if('origins' in this&&!b.young)openShelfNursery(guild,b,b);
   // Older saves recorded totals without identifying predators or deposit sites.
   if(!b.predators){
    b.priorPredation=b.predation;
    b.priorReturns=b.waste+b.mortality+b.failed-b.overflow;
    b.predators={};b.catches={};b.sediment=0;b.carcasses=0;
    b.assimilated=[...Object.values(b.observed),...Object.values(b.background)].reduce((s,v)=>s+v,0)-b.waste;
   }
  }
  if(!snapshot.baitfishBudget)this.baitfishBudget=startBaitfish(this);
  if('origins' in this&&!this.baitfishBudget.young)openNursery(this.baitfishBudget);
  this.baitfishBudget.audit??=startBaitAudit(this,this.baitfishBudget);
  if(live)for(const k of waderGuilds)if(waders[k].diet.baitfish)
   this.baitfishBudget.audit.opening[k]??={observed:0,background:0};
  if(!snapshot.shoreBudget)this.startShoreBudget();
  if(!snapshot.shrimpBudget)this.shrimpBudget=startCrabBudget(this,'seagrassShrimp');
  if(!snapshot.swimmingCrabBudget)this.swimmingCrabBudget=startCrabBudget(this,'swimmingCrabs');
  this.shrimpBudget.audit??=startPreyAudit(this,'seagrassShrimp',this.shrimpBudget);
  this.swimmingCrabBudget.audit??=startPreyAudit(this,'swimmingCrabs',this.swimmingCrabBudget);
  if(!snapshot.moleCrabBudget)this.moleCrabBudget=startCrabBudget(this,'moleCrabs');
  if(!snapshot.ghostCrabBudget)this.ghostCrabBudget=startGhostCrabs(this);
  this.moleCrabBudget.audit??=startPreyAudit(this,'moleCrabs',this.moleCrabBudget);
  this.molluskBudgets.coquinaClams.audit??=startPreyAudit(this,'coquinaClams',this.molluskBudgets.coquinaClams);
  this.molluskBudgets.marshPeriwinkles.audit??=startPreyAudit(this,'marshPeriwinkles',this.molluskBudgets.marshPeriwinkles);
  restoreMarsh(this);
  if(this.origins&&!snapshot.origins)this.origins=startOrigins(this);
  // Legacy saves have region totals and integrated advection only.
  if(this.origins){
   this.origins.rafts.field??=initialRafts.field;
   this.origins.rafts.transport??=initialRafts.transport;
   restoreWrackBudget(this);
  }
  this.molluskBudgets.bayScallops.audit??=startPreyAudit(this,'bayScallops',this.molluskBudgets.bayScallops);
  for(const k of shoreCrabs)this.shoreCrabBudgets[k].audit??=startPreyAudit(this,k,this.shoreCrabBudgets[k]);
  if(!snapshot.hopperBudget)this.hopperBudget=startHoppers(this);
  this.hopperBudget.audit??=startPreyAudit(this,'beachHoppers',this.hopperBudget);
  if(live)for(const k of ['ruddyTurnstones','semipalmatedPlovers'])this.hopperBudget.audit.opening[k]??={observed:0,background:0};
  this.ghostCrabBudget.audit??=startPreyAudit(this,'ghostCrabs',this.ghostCrabBudget);
  // On a legacy beach only the missing cohort receives a seasonal prior.
  if(live)for(const id of [seaside,darkling,birdHopper]){
   if(this.insects[id])continue;
   this.insects[id]=prior()?.insects[id]??initialInsects(this.season.day,true)[id];
   if(snapshot.insectBudgets)this.insectBudgets[id]=startInsectBudgets(this)[id];
  }
  if(!snapshot.insectBudgets)this.insectBudgets=startInsectBudgets(this);
  for(const [kind,b] of Object.entries(this.insectBudgets)){
   if(!b.audit||!snapshot.duneBudgets||!snapshot.duneHunterBudgets)b.audit=startInsectAudit(this,kind,b);
  }
  for(const k of duneHunters)this.duneHunterBudgets[k].audit??=startPreyAudit(this,k,this.duneHunterBudgets[k]);
  for(const k of fliers)this.flierBudgets[k].audit??=startPreyAudit(this,k,this.flierBudgets[k]);
 }

 snapshot() {
  return {
   ...(this.origins?{origins:structuredClone(this.origins)}:{}),
   ...(this.benthicBrood?{benthicBrood:structuredClone(this.benthicBrood),crabCuticle:structuredClone(this.crabCuticle)}:{}),
   ...(this.gelStock?{gelStock:structuredClone(this.gelStock),jellyStrandings:structuredClone(this.jellyStrandings)}:{}),
   ...(this.sketchWildlife?{emptyHobbleshells:structuredClone(this.emptyHobbleshells),reefEdits:structuredClone(this.reefEdits),stableRoots:structuredClone(this.stableRoots)}:{}),
   seed: this.seed, liveCalendar:this.liveCalendar,individualExchange:this.individualExchange,
   externalState: {...this.externalState},
   ecoHours: this.ecoHours,grazerExposure:this.grazerExposure,meadowCover:this.meadowCover,meadowShade:this.meadowShade,meadowBeds:[...this.meadowBeds],suspendedBed:[...this.suspendedBed],
   dunes: {...this.dunes},...(this.groundNest?{groundNest:{...this.groundNest}}:{}),seedBank:{...this.seedBank},beeNest:{...this.beeNest},mouseBurrow:{...this.mouseBurrow},spiderBrood:{...this.spiderBrood},coachwhipNest:{...this.coachwhipNest},
   ...(this.seedLots?{seedLots:{...this.seedLots}}:{}),
   duneBudgets:structuredClone(this.duneBudgets),
   succession: structuredClone(this.succession),
   insects: structuredClone(this.insects),
   migration: structuredClone(this.migration),
   drifters: structuredClone(this.drifters),
   offshore: structuredClone(this.offshore),
   waterTempC: this.waterTempC,
   airTempC: this.airTempC,
   sandTempC: this.sandTempC,
   energyFlow: {...this.energyFlow},
   seabirdBudgets:structuredClone(this.seabirdBudgets),
   hunterBudgets:structuredClone(this.hunterBudgets),
   baitfishBudget:structuredClone(this.baitfishBudget),
   flierBudgets:structuredClone(this.flierBudgets),
   insectBudgets:structuredClone(this.insectBudgets),
   duneHunterBudgets:structuredClone(this.duneHunterBudgets),
   shoreCrabBudgets:structuredClone(this.shoreCrabBudgets),
   fishBudgets:structuredClone(this.fishBudgets),
   molluskBudgets:structuredClone(this.molluskBudgets),
   shrimpBudget:structuredClone(this.shrimpBudget),
   swimmingCrabBudget:structuredClone(this.swimmingCrabBudget),
   moleCrabBudget:structuredClone(this.moleCrabBudget),
   ghostCrabBudget:structuredClone(this.ghostCrabBudget),
   hopperBudget:structuredClone(this.hopperBudget),
   shoreBudget:{...this.shoreBudget},marineBudget:{...this.marineBudget},
   carrionBudget:structuredClone(this.carrionBudget),
   foodPatches:structuredClone(this.foodPatches),mealCredits:structuredClone(this.mealCredits),
   resources: {...this.resources},
   guilds: {...this.guilds},
   cycles: {...this.cycles},
   fluxes: {...this.fluxes},
   tide: {...this.tide},
   season: {...this.season}
  };
 }

 formatSummary(fauna = null) {
  const activeTxt = fauna ? ` · ${fauna.activeAgentCount ?? fauna.agents?.length ?? 0} fauna` : '';
  const clarityPct = Math.round((1 - this.cycles.waterTurbidity) * 100);
  const tideSign = this.tide.tideHeightM >= 0 ? '+' : '';
  const birds = 0.5 * ((this.guilds.shorebirds ?? 1) + (this.guilds.seabirds ?? 1));
  return `${this.season.seasonName} (${this.ecoHours.toFixed(1)} h) · Tide ${tideSign}${this.tide.tideHeightM.toFixed(2)} m ${this.tide.phaseLabel} · Clarity ${clarityPct}% · Swale DO ${Math.round(this.cycles.swaleDO * 100)}%\n`
   + Object.entries(this.migration).map(([id,c])=>id+' · '+(c.mass?Math.ceil(c.stay-c.age)+' h left':'away')
    +' · mass '+c.mass.toFixed(3)+(c.shelf?' · offshore '+c.shelf.mass.toFixed(3):'')
    +' · in/out '+c.imports.toFixed(3)+'/'+c.exports.toFixed(3)+'\n').join('')
   + `Dune cover · ${Object.entries(this.succession.cover).map(([k,v])=>k+" "+Math.round(100*v)+"%").join(" · ")} · bare ${Math.round(100*(1-Object.values(this.succession.cover).reduce((a,b)=>a+b,0)))}%\n`
   + `Dunes · ${Object.entries(this.dunes).map(([k,v])=>k+" "+v.toFixed(2)).join(" · ")}\n`
   + `Wrack ${this.resources.wrack.toFixed(2)} -> Dune N ${this.cycles.duneNutrients.toFixed(2)} · Flora ${this.cycles.duneFloraVigor.toFixed(2)} · Seagrass ${this.cycles.seagrassHealth.toFixed(2)} · Meadow ${Math.round(this.meadowCover*100)}% · Stab ${this.cycles.duneStability.toFixed(2)}\n`
   + `Phyto/Zoo ${this.resources.phytoplankton.toFixed(2)}/${this.resources.plankton.toFixed(2)} · Microbes ${this.resources.microbes.toFixed(2)} · Dissolved organics ${this.resources.dissolvedOrganics.toFixed(2)} · Protozoa ${this.resources.protozoa.toFixed(2)} · Meiofauna ${this.resources.meiofauna.toFixed(2)} · Sediment food ${this.resources.sedimentFood.toFixed(2)} · Marine DO ${Math.round(this.resources.marineOxygen*100)}%\n`
   + `Mouse seed stores ${this.seedBank.buried.toFixed(3)} · In transit ${this.seedBank.carried.toFixed(4)} · Sprouted from stores ${(100*this.duneBudgets.seeds.cache.sprouted/Math.max(1e-12,this.duneBudgets.seeds.germinated)).toFixed(1)}% of germination\n`
   + `Bed worms ${this.resources.bedWorms.toFixed(2)} · Blade algae ${this.resources.epiphytes.toFixed(2)} · Filtered/h ${((this.fluxes.filtered??0)+(this.fluxes.moles?.meals.phytoplankton??0)).toFixed(2)}\n`
   + `Mole/Bait ${this.guilds.moleCrabs.toFixed(2)}/${this.guilds.baitfish.toFixed(2)} · Birds ${birds.toFixed(2)} · Cap ${this.energyFlow.captures} / Birth ${this.energyFlow.births}${activeTxt}\nHatched ${this.energyFlow.hatchlings} · Other deaths ${this.energyFlow.deaths} · Arrivals ${this.energyFlow.immigrants} · Departures ${this.energyFlow.emigrants}\nNest eggs laid ${this.energyFlow.nestEggs} · Taken ${this.energyFlow.eggsTaken} eggs / ${this.energyFlow.chicksTaken} chicks · Food shared ${this.energyFlow.provisioned.toFixed(2)}`
   + (this.energyFlow.nestRepulses||this.energyFlow.abandonedEggs
    ? ` · Raiders turned away ${this.energyFlow.nestRepulses??0} · Eggs abandoned ${this.energyFlow.abandonedEggs??0}` : '');
 }
}
