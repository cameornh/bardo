import {driftField,advanceDrift} from './pelagic-drift.js';
import {occupied} from './hermit-house.js';
import {recordSwashMeal} from './coastal-meal-audit.js';
import {openWrackBudget,wrackError} from './wrack-stock.js';

// The plankton and mollusk ledgers track tissue. Tests, valves and dried
// bodies are separate *occurrence* tracers, never a second edible ration.
// Rates use accelerated ecological hours. Opening cohorts represent an
// established coast with the same sources and turnover before time zero.
export const ecologyHoursPerSecond=.08;
const clamp=x=>Math.max(0,Math.min(1,x));
const fraction=(rate,h)=>-Math.expm1(-rate*h);
const feeders={
 'live-sand-dollar':{food:'sedimentFood',initial:.18,intake:.077,loss:.014},
 'pen-shell':{food:'phytoplankton',initial:.16,intake:.113,loss:.012},
 'live-sea-star':{food:'coquinaClams',initial:.045,intake:.191,loss:.009}
};
// [living source, reference loss per hour, mobility, weathering, burial]
// Seafloor valves settle after a short roll. Beach finds need swash and
// exposure to dry. A bleached test takes longer than a stranded sea star.
const paths={
 'sand-dollar':['live-sand-dollar',.014,.42,.09,.032],
 'pen-nacre':['pen-shell',.012,.32,.12,.026],
 'sea-star':['live-sea-star',.009,.27,.26,.109],
 'ribbed-valve':['bayScallops',.11,.56,.32,.043],
 'coquina-shell':['coquinaClams',.12,.78,.42,.055],
 'spiral-shell':['marshPeriwinkles',.12,.36,.28,.036]
};
const bottom=id=>id==='pen-nacre'||id==='ribbed-valve';
function losses(b){
 let total=b.mortality;
 for(const row of [b.catches,b.predators])for(const k in row)total+=row[k];
 return total;
}

export function visitorBudget(stored=0,{tissue=0,eggs=0,larvae=0}={}){
 return {opening:stored+tissue+eggs+larvae,imports:0,meals:0,stored,tissue,eggs,larvae,
  departures:0,respiration:0,air:0,waste:0,overflow:0,carrion:0,casts:0,predators:{}};
}

// Keep the living stocks, weathered finds and drifting rafts across
// checkpoints. Migrating predators can eat after this step's shell drift.
// Their empty shells enter the next step even if we reopen the books first.
export function startOrigins(e,prior,priorMollusks){
 const bed={},drift={};
 for(const id in feeders){
  const mass=prior?.bed[id].mass??feeders[id].initial;
  bed[id]={mass,opening:mass,meals:0,returned:0,deaths:0};
 }
 bed['live-sea-star'].observed={};
 bed['live-sea-star'].background={coquinaClams:0};
 for(const id in paths){
  const [source,input,mobility,age,burial]=paths[id];
  const stock=bed[source]?.mass??Math.max(0,e.guilds[source]-.02);
  const rate=input*stock;
  const loose=prior?.drift[id].loose??rate/(mobility+.09);
  const fresh=prior?.drift[id].fresh??loose*mobility/(age+.04);
  const settled=prior?.drift[id].settled??fresh*age/burial;
  const reference=prior?.drift[id].reference??(settled||input);
  const old=prior?.drift[id];
  const uncounted=old&&priorMollusks?.[source]?Math.max(0,losses(priorMollusks[source])-old.paid):0;
  drift[id]={loose,fresh,settled,reference,opening:loose+fresh+settled,pending:(old?.pending??0)+uncounted,
   input:0,exported:0,paid:bed[source]?0:losses(e.molluskBudgets[source])};
 }
 const {offshore=3,approach=1.2,along=0,inland=0,stranded}=prior?.rafts??{};
 const s={bed,drift,version:0,cover:{},rafts:{offshore,approach,opening:offshore+approach,
  landed:0,growth:0,incoming:0,exported:0,along,inland,stranded,
  transport:prior?.rafts.transport??transport(e.forcing()),
  field:prior?.rafts.field??driftField(e.seed)}};
 if(prior?.rafts.visitors){
  s.rafts.visitors={};
  for(const [id,b] of Object.entries(prior.rafts.visitors)){
   const fresh=s.rafts.visitors[id]=visitorBudget(b.stored,b);
   // Shore observations can restart while the predator record continues.
   for(const [guild,hunter] of Object.entries(e.hunterBudgets??{})){
    if(hunter.observed[id])(fresh.priorCatches??={})[guild]=hunter.observed[id];
   }
  }
 }
 if(prior?.freshHours!=null)s.freshHours=prior.freshHours;
 openWrackBudget(s.rafts,Math.max(0,e.resources.wrack-.02));
 refreshCover(s);
 return s;
}

// Both midpoint probes read the same committed drift. Only the accepted
// step debits the inshore stock and credits the existing wrack budget.
export function landingDrive(f){
 return clamp(.46+.049*f.onshoreWindMs+.12*f.waveEnergy+.23*f.tide.strandingPulse);
}
export function landingRate(s,f,h,capacity){
 const drive=landingDrive(f);
 return Math.min(capacity,s.rafts.approach*(h>0?fraction(.96*drive,h)/h:.96*drive));
}

const onshoreFraction=f=>clamp(.47+.052*f.onshoreWindMs+.06*f.waveEnergy);
function transport(f){
 const current=onshoreFraction(f);
 return {along:f.alongWind*.42*ecologyHoursPerSecond,inland:current*4*ecologyHoursPerSecond,
  windSpeed:f.windSpeed,alongWind:f.alongWind,onshoreWindMs:f.onshoreWindMs,waveEnergy:f.waveEnergy};
}
function advanceRafts(s,h,f,q){
 const r=s.rafts,light=clamp(f.marineLight),warmth=clamp(f.waterTempFactor);
 const incoming=.32*h*f.season.sargassumFlux;
 const growth=r.offshore*h*.28*light*warmth*clamp(1-r.offshore/6);
 const current=onshoreFraction(f);
 const moved=r.offshore*fraction(.36*current,h);
 const lost=(r.offshore-moved)*fraction(.034+.055*(1-current),h);
 const swept=(r.approach-h*q.offshore)*fraction(.045+.21*(1-current),h);
 r.offshore+=incoming+growth-moved-lost;
 r.approach+=moved-h*q.offshore-swept;
 r.incoming+=incoming;r.growth+=growth;r.exported+=lost+swept;r.landed+=h*q.offshore;
 r.transport=transport(f);
 r.inland+=h*current*4;
 r.along+=h*f.alongWind*.42;
 // Local circulation rides the same accepted transport clock as the
 // regional stock. The display samples never add a second edible stock.
 advanceDrift(r.field,h/ecologyHoursPerSecond,f);
}

export function advanceOrigins(e,h,f,q){
 const s=e.origins,oxygen=clamp((e.resources.marineOxygen-.02)/.32);
 // Feeding slows on ordinary nights. Only a deeper oxygen deficit
 // drives hypoxic mortality in the sheltered seabed population.
 const hypoxia=clamp((.19-e.resources.marineOxygen)/.17);
 const waves=clamp(f.waveEnergy/2),current=clamp(.42+.04*f.onshoreWindMs+.38*waves+.22*f.tide.strandingPulse);
 advanceRafts(s,h,f,q);
 for(const id in feeders){
  const {food,intake,loss}=feeders[id],b=s.bed[id];
  const predator=food==='coquinaClams',pool=predator?e.guilds:e.resources;
  const edible=Math.max(0,pool[food]-.02),rate=intake*oxygen*f.waterTempFactor*edible/(edible+.4);
  const meal=Math.min(edible,b.mass*h*rate);
  const gain=meal*.46*clamp(1-b.mass/(2.2*feeders[id].initial));
  const death=b.mass*fraction(loss+.07*hypoxia+.019*waves*waves,h);
  pool[food]-=meal;
  if(predator){
   const clams=e.molluskBudgets[food];
   b.background[food]+=meal;
   clams.catches[id]=(clams.catches[id]??0)+meal;
   const waste=meal-gain,bed=Math.min(waste,Math.max(0,5-e.resources.sedimentFood));
   e.resources.sedimentFood+=bed;e.marineBudget.biodeposits+=bed;
   recordSwashMeal(clams.audit,id,false,meal,gain,0,bed,0,0,waste-bed);
  }else e.marineBudget.bedMeals+=meal;
  const returned=Math.min((predator?0:meal-gain)+death,Math.max(0,5-e.resources.marineNutrients));
  e.resources.marineNutrients+=returned;e.marineBudget.excretion+=returned;
  b.mass+=gain-death;b.meals+=meal;b.deaths+=death;b.returned+=meal-gain+death;
 }
 for(const id in paths){
  const [source,,mobility,age,burial]=paths[id],p=s.drift[id];
  const total=s.bed[source]?.deaths??losses(e.molluskBudgets[source]);
  const input=(p.pending??0)+Math.max(0,total-p.paid);
  p.pending=0;
  p.paid=total;p.input+=input;
  // Move only material present at the start of this interval. Storms
  // dislodge more shells but can also sweep deposits beyond the shelf.
  const local=bottom(id),drive=local?.28+.96*waves:current*(.28+1.6*waves);
  const moved=p.loose*fraction(mobility*drive,h);
  const offshore=(p.loose-moved)*fraction(.055+.1*(1-current),h);
  const aged=p.fresh*fraction(age*(local?.34+waves:.19+.97*f.daylight),h);
  const swept=(p.fresh-aged)*fraction(.018+.072*waves,h);
  const buried=p.settled*fraction(burial*(.72+waves),h);
  p.loose+=input-moved-offshore;p.fresh+=moved-aged-swept;p.settled+=aged-buried;
  p.exported+=offshore+swept+buried;
 }
 refreshCover(s);
}
function refreshCover(s){
 // Quantize changes in abundance rather than rebuilding streamed tiles
 // every frame. A fixed sampling rank keeps surviving objects in place.
 for(const id in s.bed)updateCover(s,id,s.bed[id].mass/feeders[id].initial);
 for(const id in s.drift)updateCover(s,id,s.drift[id].settled/s.drift[id].reference);
}
function updateCover(s,id,amount){
 const count=Math.round(32*clamp(amount));
 if(count!==(s.cover[id]??32)){s.cover[id]=count;s.version++;}
}

export function originPresent(group,eco){
 if(occupied(eco,group))return false;
 const id=group?.origin,s=eco?.origins;
 if(!id||!s||group.manual)return true;
 return group.originRank<(s.cover[id]??32);
}

export function originError(s){
 const r=s.rafts;
 let err=Math.abs(r.opening+r.growth+r.incoming-r.exported-r.landed-r.approach-r.offshore);
 if(r.wrackBudget)err=Math.max(err,Math.abs(wrackError(r)));
 for(const b of Object.values(r.visitors??{})){
  const eaten=Object.values(b.predators??{}).reduce((sum,n)=>sum+n,0);
  err=Math.max(err,Math.abs(b.opening+b.imports+b.meals-b.departures-b.respiration-b.air-b.waste-b.overflow-b.stored-(b.tissue??0)-(b.eggs??0)-(b.larvae??0)-(b.carrion??0)-(b.casts??0)-eaten));
 }
 for(const b of Object.values(s.bed))err=Math.max(err,Math.abs(b.opening+b.meals-b.returned-b.mass));
 for(const p of Object.values(s.drift))err=Math.max(err,Math.abs(p.opening+p.input-p.exported-p.loose-p.fresh-p.settled));
 return err;
}
