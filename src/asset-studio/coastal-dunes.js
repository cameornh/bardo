import {bankSoil,sandCordgrass} from './salt-marsh.js';
import {duneFamilies,openNestAudit,recordBrood,nestDisposal} from './coastal-nest-audit.js';
import {insectMass,insectCatch} from './coastal-insects.js';
import {initialCover,prepareSuccession,seedDrift,growPatch,recordSuccession,canopyLight,rootUptake} from './coastal-succession.js';
import {linkSeedLots,seedColumns,sumLots,carryGrain,releaseDormancy,settleSprouts,decayRate} from './dune-seed-bank.js';
import {advanceHabitat,exchangeAdults,stageKeys,remainingLoss,takeStage,changeFood,recycleStage,localStock,trackHabitat,reserve,PATCH_COUNT} from './coastal-food.js';
import {nectarGuilds,plantWindow,growthOnDay} from './coastal-phenology.js';
import {solarDeclination} from './coastal-climate.js';
import {recordSwashMeal} from './coastal-meal-audit.js';
import {racerunnerForaging} from './coastal-dune-hunters.js';

const sat=x=>Math.max(0,Math.min(1,x));
export const flowerHeights={'dune-sunflower':.34,'railroad-vine':.09,goldenaster:.42,'sea-rocket':.28,'gulf-lupine':.33};
export const huntingHeight=.12;
const flowers=Object.keys(flowerHeights).map(s=>({species:s,guild:nectarGuilds[s],height:flowerHeights[s],window:plantWindow(s,'bloom-')}));
const sandspur=plantWindow('dune-sandspur','spikelet-');
// One share of stable scrub bears an autumn mast crop. Wind pollination
// leaves it independent of the flower visitor budget. Use the live crown's
// ripening window. The patch represents the combined dry shrub layer.
const mast=plantWindow('chapman-oak','fruit-ripe-0');
export function scrubMast(cover,day){
 return .16*sat(cover/initialCover.scrub)*growthOnDay(mast,day);
}
const bankSpike=plantWindow(sandCordgrass.id,'spikelet-');
const oats=plantWindow('sea-oats','spikelet-');
// Short annual grasses occupy gaps in the taller foredune stand.
// Partition that stand's grain production before charging the canopy.
export function annualGrassShare(p){
 return .24*sat(1-p.pioneer-p.foredune-p.scrub);
}
// The regional canopy does not resolve individual hollows. Approximate
// the moist fringe as at most a tenth of the perennial grass area. The
// remaining area flowers later. Both draw on the same stock of leaves.
export function bankGrassShare(p){
 return .10*bankSoil(sandCordgrass,p.seedMoisture??0,p.seedSalt??0)*sandCordgrass.rates.emerges(p.burial??0);
}
const honeycomb=plantWindow('coastalplain-honeycombhead','bloom-');
const frostweed=plantWindow('frostweed','bloom-');
const chrysoma=plantWindow('woody-goldenrod','bloom-');
const blueberry=plantWindow('dune-blueberry','bloom-');
const primrose=plantWindow('beach-evening-primrose','bloom-');
const blanket=plantWindow('blanketflower','bloom-');
const autumn=plantWindow('seaside-goldenrod','bloom-');
export function flowering(day,barrier=false,hour){
 let pioneer=0,foredune=0,lowPioneer=0,lowForedune=0,vine=0,selfing=0;
 for(const f of flowers){
  // Share both composite stands between their species. Equal
  // vegetated area still has the same maximum nectar production.
  let open=growthOnDay(f.window,day);
  if(barrier&&f.species==='goldenaster')open=.66*open+.34*growthOnDay(autumn,day);
  if(barrier&&f.species==='dune-sunflower')open=.76*open+.24*growthOnDay(blanket,day);
  if(f.species==='railroad-vine'){
   // Low pioneers share space. Keep the share of the crop that
   // actually bears floating vine seeds separate from dry capsules.
   const share=barrier?.14:0;
   vine=(1-share)*open;
   if(share){
    selfing=share*growthOnDay(primrose,day,0,0,hour);
    open=vine+selfing;
   }
  }
  if(f.guild==='pioneer'){
   pioneer+=open;
   if(f.height<=huntingHeight)lowPioneer+=open;
  }else{
   foredune+=open;
   if(f.height<=huntingHeight)lowForedune+=open;
  }
 }
 // In spring the blueberry flowers under cover. Late in the year
 // evergreen composites flower along the sunny margin of the same scrub.
 const scrub=barrier?.32*growthOnDay(blueberry,day):0;
 const margin=barrier?.18*growthOnDay(chrysoma,day):0;
 // Moist clearings carry a second, earlier peak. These fractions
 // partition flowering area within the existing scrub carbon budget.
 const moistMargin=barrier?.13*growthOnDay(frostweed,day):0;
 const sandGap=barrier?.12*growthOnDay(honeycomb,day):0;
 return {pioneer,foredune,scrub,margin,moistMargin,sandGap,lowPioneer,lowForedune,vine,selfing,
  bloom:sat((pioneer+foredune+scrub+margin+moistMargin+sandGap)/flowers.length)};
}
export const bloomAt=(day,barrier=false,hour)=>flowering(day,barrier,hour).bloom;
export function initialDunes(day){
 const bloom=bloomAt(day);
 return {nectar:.45*bloom,fruit:.12+.45*bloom,seeds:.64,bees:.45,mice:.47,spiders:.41,snakes:.22};
}
const plants='duneFloraVigor',cricket='sand-field-cricket.adults';
const names=Object.keys(initialDunes(180));
const pools=names.map(name=>stageKeys('dune',[name],['nectar','fruit','seeds'].includes(name)?.006:0,[plants,cricket])[0]);
const brood=stageKeys('beeNest',['provisions','pupae'],0,[plants,'dune.bees','dune.nectar']);
const young=stageKeys('mouseBurrow',['nursing','weaned'],0,[plants,'dune.mice','dune.seeds',cricket]);
const sacs=stageKeys('spiderBrood',['eggs','spiderlings'],0,[plants,'dune.spiders','dune.bees',cricket]);
const clutch=stageKeys('coachwhipNest',['eggs','young'],0,[plants,'dune.snakes','dune.mice']);
const caches=stageKeys('seedBank',['carried','buried'],0,['dune.mice','dune.seeds']);
const sources=[...pools,plants,cricket,'detritusPool',...brood,...young,...sacs,...clutch,...caches];
// Biomass per unit of local stock. These are relative model weights, not counts.
export const nectarMass=.004;
const mass=[nectarMass,.02,.03,.004,.015,.003,.005,1,insectMass.adults,1];
const [nectar,fruit,seeds,bees,mice,spiders,snakes,cover,adults,litter,provisions,pupae,nursing,weaned,eggs,spiderlings,snakeEggs,hatchlings,carriedSeed,buriedSeed]=sources.keys();
// Only the living island resolves hunting across the two census systems.
// The lizard guild is already in tissue units, including a solver reserve.
const mealSources=[...sources,'racerunners'],lizards=sources.length;
// Keep the original food column order for the historical shore. Ground
// nesters share nectar, pollen and fruit set, but occupy their own cells.
const islandSources=[...mealSources];
const lots=seedColumns(islandSources);
const sweat=islandSources.length;
const pollinatorSources=[...islandSources,...stageKeys('groundNest',['sweatBees','provisions','pupae'],0,[])];
const rootedSources=[...islandSources,'duneNutrients'];
const barrierSources=[...pollinatorSources,'duneNutrients'];
mass[sweat]=mass[bees]*(8/13)**3;
const broodOf={
 [bees]:{young:provisions,pupa:pupae},
 [sweat]:{young:sweat+1,pupa:sweat+2}
};
const column=name=>name==='sweatBees'?sweat:names.indexOf(name);
const soilReserve=reserve('duneNutrients');
const mixed={fruit:[fruit],loose:[seeds],buried:[buriedSeed],carried:[carriedSeed]};
const lizardReserve=reserve('racerunners');
const availableLizards=r=>Math.max(0,(r[lizards]??0)-lizardReserve);
const snakeFood=r=>sat(3*r[mice]+4*availableLizards(r));
mass[lizards]=1;

// The regional census includes young. Only independent residents can feed,
// migrate or be caught outside. Older saves contain adults alone.
export function linkDuneFamilies(eco,saved){
 function link(name,house,first,second){
  if(!saved?.[house]&&house!=='groundNest')eco[house]={[name]:eco.dunes[name],[first]:0,[second]:0};
  const pool=eco[house];
  Object.defineProperty(eco.dunes,name,{enumerable:true,configurable:true,
   get(){return pool[name]+pool[first]+pool[second];},
   set(value){
    const ratio=this[name]>0?value/this[name]:0;
    pool[first]*=ratio;
    pool[second]*=ratio;
    pool[name]=Math.max(0,value-pool[first]-pool[second]);
   }
  });
 }
 // Wind and foragers can only reach loose grain. Keep the aggregate
 // seed census (including stores) compatible with older experiments.
 link('seeds','seedBank','carried','buried');
 linkSeedLots(eco,saved,lots);
 for(const name in duneFamilies){
  if(name==='sweatBees'){
   if(!eco.barrierWildlife||!('origins' in eco))continue;
   // Only migrate a pre-existing beach once. The two bee censuses
   // averaged .019 and .043 in the four regional histories. Borrow
   // the older save's local stage mix, capped by ground cell space.
   if(!saved?.groundNest){
    const prior=saved?.beeNest;
    const ratio=.019/.043;
    const share=prior?Math.min(ratio,groundCapacity/Math.max(1e-12,prior.provisions+prior.pupae)):0;
    eco.groundNest={sweatBees:prior?prior.bees*ratio:.042,
     provisions:(prior?.provisions??0)*share,pupae:(prior?.pupae??0)*share};
   }
  }
  const [house,first,second]=duneFamilies[name];
  link(name,house,first,second);
 }
}

// Approximate dry, rooted sand across the elevation range of mouse sites.
// Visible entrances still use the actual ground and water at their position.
function dryGround(tide){
 return 1-sat(((tide?.effectiveDatumM??0)-.28)/4);
}
function burrowSpace(p,vigor,dry){
 const roots=sat((.4*p.pioneer+p.foredune+p.scrub)/.65);
 return dry*roots*sat(2*(vigor-.15))*sat(1.5-p.burial);
}
function mouseFood(day,temp,grain,crickets){
 const hunt=mouseHunt(day,temp,grain,crickets);
 return (1-hunt)*sat(4*grain)+hunt*cricketRate*mass[adults]*meals.mouseCricket[2]/(seedRate*mass[seeds]*meals.mice[2]);
}

// Store a share of each real meal as dependent tissue. Pair availability
// declines at low adult density. Unused energy stays with the adult.
function raiseLitter(row,p,dry,gain){
 const space=burrowSpace(p,row[cover],dry);
 const room=Math.max(0,space-row[nursing]-row[weaned]);
 return Math.min(room*mass[mice],gain*.55*space*sat(row[mice]/.3));
}
// A mouse can carry surplus grain separately from what it ate. Newly
// collected seed is inaccessible to other foragers until it is uncovered.
// These are relative rates for a mixed dune seed bank.
function collectSeed(meal,loose){
 return Math.min(loose,.22*meal*sat(loose/.3));
}
function settleCaches(r,cache,share,dt,delivery,wash,bank,moisture){
 let stored=0,spoiled=0,uncovered=0;
 const opening=-Math.expm1(-dt*(.012+.08*sat(r[mice]/.4)+.35*wash));
 for(let i=0;i<bank.loose.length;i++){
  const from=bank.carried[i],to=bank.buried[i];
  const deposit=r[from]*delivery;
  r[from]-=deposit;r[to]+=deposit;stored+=deposit;
  const loss=r[to]*-Math.expm1(-dt*(.002*decayRate(i,moisture)+.12*wash));
  r[to]-=loss;spoiled+=loss;
  const loose=r[to]*opening;
  r[to]-=loose;r[bank.loose[i]]+=loose;uncovered+=loose;
 }
 const unit=mass[seeds]*share;
 cache.stored+=stored*unit;
 cache.spoiled+=spoiled*unit;
 cache.uncovered+=uncovered*unit;
 return spoiled*mass[seeds];
}
function developMice(r,p,b,dt,dry,food,share){
 const space=burrowSpace(p,r[cover],dry);
 const care=sat(r[mice]/Math.max(.01,r[nursing]*.65));
 const housed=Math.min(1,space/Math.max(1e-12,r[nursing]+r[weaned]));
 const flood=1-dry;
 const milk=r[nursing]*housed*care*Math.exp(-dt*(.003+.055*(1-food)+1.8*flood));
 const pups=r[weaned]*housed*Math.exp(-dt*(.005+.08*(1-food)+.9*flood));
 const dead=Math.max(0,r[nursing]+r[weaned]-milk-pups)*mass[mice];
 const wean=milk*-Math.expm1(-dt/20);
 const recruit=pups*-Math.expm1(-dt*dry*food/12);
 recordBrood(b.nest,share,r[nursing]-milk,r[weaned]-pups,wean,recruit);
 r[nursing]=milk-wean;
 r[weaned]=pups+wean-recruit;
 r[mice]+=recruit;
 b.mortality+=dead*share;
 b.recruited=(b.recruited??0)+recruit*mass[mice]*share;
 return dead;
}

// Stable stems and scrub stand in for dry nesting cavities. The two stages
// use adult-equivalent mass, so emergence needs no new food withdrawal.
function nestSpace(p,vigor,island){
 // Rooted stands retain hollow stems after their leaves senesce. Winter
 // foliage still limits the next crop of flowers, not occupied cavities.
 const stems=island?1:sat((vigor-.15)*2);
 return sat((p.foredune+2*p.scrub)/.8)*stems*sat(1.4-1.6*p.burial);
}
// Rain wets the topmost seed bed. That can deter digging but does not
// flood an existing cell. Only inundation or deep burial removes shelter.
// Capacity is in adult equivalents per typical stretch of exposed sand.
const groundCapacity=.012;
const dryCells=(p,dry)=>dry*sat(1.5-1.75*p.burial);
export function groundSpace(p,dry){
 const open=sat((1-p.pioneer-p.foredune-p.scrub)/.27);
 return open*dryCells(p,dry)*sat(1.17-.34*(p.seedMoisture??.35));
}
function provision(row,p,gain,island,kind,dry){
 const {young,pupa}=broodOf[kind];
 const space=kind===sweat?groundSpace(p,dry):nestSpace(p,row[cover],island);
 const capacity=kind===sweat?groundCapacity*space:space;
 const room=Math.max(0,capacity-row[young]-row[pupa]);
 const vacant=kind===sweat?room/groundCapacity:space;
 return Math.min(room*mass[kind],gain*.72*vacant);
}
function developBees(r,p,b,dt,warm,disturbance,share,development,island,kind,dry){
 const {young:provisions,pupa:pupae}=broodOf[kind];
 const space=kind===sweat?dryCells(p,dry):nestSpace(p,r[cover],island);
 const capacity=kind===sweat?groundCapacity*space:space;
 const housed=Math.min(1,capacity/Math.max(1e-12,r[provisions]+r[pupae]));
 const loss=1-housed*Math.exp(-dt*(.001+(island?0:.32*(1-space)**3)+1.6*disturbance));
 const dead=(r[provisions]+r[pupae])*loss;
 const firstLoss=r[provisions]*loss,secondLoss=r[pupae]*loss;
 r[provisions]*=1-loss;
 r[pupae]*=1-loss;
 const molt=r[provisions]*-Math.expm1(-dt*development/17);
 const emerge=r[pupae]*-Math.expm1(-dt*warm*space/12);
 recordBrood(b.nest,share,firstLoss,secondLoss,molt,emerge);
 r[provisions]-=molt;
 r[pupae]+=molt-emerge;
 r[kind]+=emerge;
 b.mortality+=dead*mass[kind]*share;
 b.emerged=(b.emerged??0)+emerge*mass[kind]*share;
 return dead*mass[kind];
}


const islandFamilies=Object.keys(duneFamilies);
const originalFamilies=islandFamilies.filter(k=>k!=='sweatBees');
const familiesFor=eco=>eco.groundNest?islandFamilies:originalFamilies;
function openingBudget(eco,name){
 return {opening:eco.dunes[name]*mass[column(name)],allocated:0,ripened:0,germinated:0,mortality:0,
  observed:{},background:{},predators:{},catches:{},respiration:0,waste:0};
}
export function ensureNestAudits(eco,budgets=eco.duneBudgets,saved){
 for(const name of familiesFor(eco)){
  const b=budgets[name]??=openingBudget(eco,name);
  if(saved&&!saved[duneFamilies[name][0]])delete b.nest;
  b.nest??=openNestAudit(eco,name,b,mass[column(name)]);
 }
 if(saved&&!saved.seedBank)delete budgets.seeds.cache;
 budgets.seeds.cache??={openingLoad:eco.seedBank.carried*mass[seeds],openingStore:eco.seedBank.buried*mass[seeds],
  collected:0,stored:0,uncovered:0,spoiled:0,sprouted:0};
 return budgets;
}
export function seedCacheErrors(eco){
 const b=eco.duneBudgets.seeds.cache;
 return [eco.seedBank.carried*mass[seeds]-b.openingLoad-b.collected+b.stored,
  eco.seedBank.buried*mass[seeds]-b.openingStore-b.stored+b.uncovered+b.spoiled+b.sprouted];
}
export function startDuneBudgets(eco){
 const budgets=Object.fromEntries(names.map(name=>[name,openingBudget(eco,name)]));
 return ensureNestAudits(eco,budgets);
}
export function duneBalance(eco,name){
 const b=eco.duneBudgets[name];
 const sum=entries=>Object.values(entries).reduce((n,v)=>n+v,0);
 const incoming=b.opening+b.allocated+sum(b.observed)+sum(b.background);
 const outgoing=b.germinated+b.mortality+b.respiration+b.waste+sum(b.predators)+sum(b.catches);
 const ripening=name==='fruit'?-b.ripened:b.ripened;
 return eco.dunes[name]*mass[column(name)]-incoming-ripening+outgoing;
}

export function duneWithdrawal(budget,consumer,amount,observed){
 const losses=observed?budget.predators:budget.catches;
 losses[consumer]=(losses[consumer]??0)+amount;
}

// Estimated fraction of each meal spent on metabolism. The remainder after
// tissue growth and respiration is the only part available to decomposers.
const feedingCost={sweatBees:.34,bees:.34,mice:.32,spiders:.16,snakes:.14};
function settleMeal(eco,meal,amount,gain,stored,share,observed,pollen=0){
 if(!amount)return 0;
 const [food,consumer,,metric]=meal;
 const name=consumer===sweat?'sweatBees':names[consumer],budget=eco.duneBudgets[name],source=islandSources[food];
 const intake=observed?budget.observed:budget.background;
 intake[source]=(intake[source]??0)+amount*share;
 if(food===adults)insectCatch(eco.insectBudgets['sand-field-cricket'],name,amount*share,observed,'adults');
 else if(food===lizards)duneWithdrawal(eco.duneHunterBudgets.racerunners,name,amount*share,observed);
 else duneWithdrawal(eco.duneBudgets[names[food]],name,amount*share,observed);
 if(pollen)intake[plants]=(intake[plants]??0)+pollen*share;
 const respired=(amount+pollen)*feedingCost[name],waste=amount+pollen-gain-respired;
 budget.respiration+=respired*share;
 budget.waste+=waste*share;
 if(budget.nest){
  budget.nest.funded+=stored*share;
  budget.nest.grown+=(gain-stored)*share;
 }
 eco.energyFlow[metric]+=amount*share;
 return waste;
}
const seedRate=.054,cricketRate=.018;
// Weight search by the relative tissue yield per unit effort. Keep the
// seasonal availability gate even when there is no grain left to gather.
export function mouseHunt(day,temp,grain,crickets){
 const available=sat((day-55)/35)*sat((275-day)/40)*sat((temp-11)/14)*sat(crickets*4);
 if(!available)return 0;
 const insectYield=cricketRate*mass[adults]*meals.mouseCricket[2];
 const grainYield=seedRate*mass[seeds]*meals.mice[2]*sat(grain*4);
 const ratio=grainYield/insectYield;
 return available/(1+ratio*ratio);
}
const meals={
 mouseCricket:[adults,mice,.25,'mouseInsects'],
 sweatBees:[nectar,sweat,.22,'pollination'],bees:[nectar,bees,.22,'pollination'],mice:[seeds,mice,.23,'seedMeals'],
 spiders:[bees,spiders,.28,'spiderMeals'],snakes:[mice,snakes,.23,'snakeMeals'],
 lizard:[lizards,snakes,.23,'snakeMeals'],
 cricket:[adults,spiders,.28,'spiderMeals']
};
function assimilate(row,meal,amount){
 const [,consumer,efficiency]=meal;
 return Math.min(amount*efficiency*sat(1-row[consumer]/1.45),Math.max(0,1.45-row[consumer])*mass[consumer]);
}
// Pollen collected on a successful trip is taken directly from the
// flowering stand. Only the brood can use it. Nectar remains a separate
// store shared with gnats. Equal potential loads are a dry-mass estimate.
function pollenLoad(r,nectarTaken){
 return Math.min(Math.max(0,r[cover]-.15),nectarTaken);
}
// A successful visit transfers plant reserves into developing fruit. A bee
// carries pollen, it doesn't supply the mass of the eventual seeds.
function fertilize(row,amount,bloom,stock=row[fruit]){
 return Math.min(Math.max(0,row[cover]-.15),amount*4*bloom*sat(1-stock/1.6));
}
// Two daily cycles give a late catch four more dawn/dusk opportunities.
// This is a model horizon, independent of the animal's visible rest timer.
const huntingHours=48;
function huntQueue(cell){
 // Older saves carry a single quarter-hour credit. Preserve its own deadline.
 return cell.catches??=cell.paid?[{paid:cell.paid,remaining:cell.remaining}]:[];
}
function snakeCatch(eco,key,food,portion){
 const eaten=-changeFood(eco,islandSources[food],key,-portion);
 if(eaten<=0)return 0;
 // One appetite across prey. Retain mouse-equivalent units and the
 // original cell for meals already in flight in older saves.
 const cell=trackHabitat(eco,sources[mice],key),queue=huntQueue(cell);
 const paid=eaten*PATCH_COUNT*(mass[food]/mass[mice]);
 const last=queue.at(-1);
 if(last?.remaining===huntingHours)last.paid+=paid;
 else queue.push({paid,remaining:huntingHours});
 cell.paid=(cell.paid??0)+paid;
 return eaten*mass[food];
}

function huntOffset(cell,demand,rates,h,hour,duration,temp){
 if(!cell?.paid)return 0;
 let used=0;
 for(const meal of huntQueue(cell)){
  // Each deadline covers a prefix of the same interval. Earlier catches
  // have first claim on that prefix, even if expiry cuts through a hunt.
  let eligible=demand;
  if(meal.remaining<h){
   const fraction=meal.remaining/h;
   const midpoint=hour-duration*(1-fraction)/2;
   const part=duneActivity(midpoint,temp,duration*fraction);
   eligible=Math.min(eligible,fraction*huntDemand(rates,part));
  }
  const paid=Math.min(meal.paid,Math.max(0,eligible-used));
  meal.paid-=paid;
  used+=paid;
 }
 return used;
}

// One resident coachwhip per stretch. Its outstanding meal is exactly the
// surplus over maintenance: visible + background intake minus integrated
// hunting demand. Background feeding covers only the unpaid remainder.
// Once even, it can hunt again, but time away never banks extra strikes.
// Keeping this on the food cell also survives recreation of the visible site.
export function coachwhipReady(eco,key){
 return !(eco.foodPatches?.[sources[mice]]?.cells[key]?.paid>0);
}

function ageSnakeMeals(field,h){
 // Even a sector pooled at the active patch limit must age its old meals.
 if(!field)return;
 for(const key of field.keys){
  const cell=field.cells[key];
  if(!cell.paid)continue;
  const queue=huntQueue(cell);
  let count=0;
  cell.paid=0;
  for(const meal of queue){
   meal.remaining-=h;
   if(meal.remaining<=1e-12||meal.paid<=0)continue;
   queue[count++]=meal;
   cell.paid+=meal.paid;
  }
  queue.length=count;
  if(!count)delete cell.catches;
  delete cell.remaining;
 }
}

// A visible mouse represents a share of the local foragers. Limit a
// feeding bout to one active hour of the same diet used offscreen.
// Keep seed and insect demand independent through the daytime rest.
function mouseDemand(food,effort,grain,hunt){
 return food===seeds?seedRate*effort*(1-hunt)*sat(grain*4):cricketRate*effort*hunt;
}
export function mouseCricketReady(eco,key){
 return !(eco.foodPatches?.[cricket]?.cells[key]?.mouseHunts?.paid>0);
}
// At patch scale the flowering edge needs both shrubs and adjacent
// gaps. Normalize to the bare fraction of the reference stand.
const openSand=1-initialCover.pioneer-initialCover.foredune-initialCover.scrub;
export function scrubFlowering(open,p){
 const shrub=p.scrub??0;
 const gaps=sat((1-p.pioneer-p.foredune-shrub)/openSand);
 const fresh=sat(((p.seedMoisture??0)-.13)/.23)*sat((.38-(p.seedSalt??0))/.23);
 // Dry sand can support the annuals, but nectar secretion still
 // needs water. Saturation, salinity and fresh burial limit the stand.
 const drained=sat((.98-(p.seedMoisture??0))/.49)*sat((.44-(p.burial??0))/.31);
 const herbs=fresh*((open.moistMargin??0)+(open.sandGap??0)*drained);
 return (open.scrub+(open.margin+herbs)*gaps)*Math.min(1.6,shrub/initialCover.scrub);
}
function localFlowers(open,p){
 const pioneer=Math.min(1.6,p.pioneer/initialCover.pioneer);
 const foredune=Math.min(1.6,p.foredune/initialCover.foredune);
 const scrub=scrubFlowering(open,p);
 const blossoms=open.pioneer*pioneer+open.foredune*foredune+scrub;
 const low=open.lowPioneer*pioneer+open.lowForedune*foredune;
 return {pioneer,foredune,scrub,blossoms,exposure:blossoms?low/blossoms:0,
  vineShare:blossoms?open.vine*pioneer/blossoms:0};
}
function nectarDemand(row,effort,kind=bees){
 // Smaller bodies require less sugar per visit. Higher mass-specific
 // demand follows from the larger surface to volume ratio.
 const rate=kind===bees?.58:.58*(mass[kind]/mass[bees])**.75;
 return effort*rate*row[kind]*row[nectar]/(row[nectar]+.075);
}
// Low vegetation shelters ground hunters. Burial removes the open spaces
// between stems. These rates and maturation times are model estimates.
function spiderShelter(p,vigor){
 return sat((p.pioneer+p.foredune+.45*p.scrub)/.6)*sat(2*(vigor-.15))*sat(1.4-p.burial);
}
function spiderForage(lowVisits,sun,beeStock,crickets){
 // Relative encounter opportunities, weighted by tissue per capture.
 const ground=.009*mass[adults],flowers=.018*mass[bees];
 return ((1-.8*sun)*ground*sat(2*crickets)+lowVisits*flowers*sat(2*beeStock))/ground;
}
function fundSac(r,p,gain){
 const shelter=spiderShelter(p,r[cover]);
 const room=Math.max(0,shelter-r[eggs]-r[spiderlings]);
 return Math.min(room*mass[spiders],gain*.48*shelter*sat(r[spiders]/.25));
}
function developSpiders(r,b,dt,warm,shelter,food,disturbance,share){
 // Carried sacs need a surviving adult. Dispersed spiderlings retain
 // their own biomass and can mature even after adults leave the patch.
 const care=sat(r[spiders]/Math.max(1e-12,r[eggs]));
 const exposed=.15*(1-shelter)**2+disturbance;
 const carried=r[eggs]*care*Math.exp(-dt*(.002+exposed));
 const free=r[spiderlings]*Math.exp(-dt*(.003+2*exposed+.028*warm*(1-food)));
 const dead=(r[eggs]-carried+r[spiderlings]-free)*mass[spiders];
 const hatch=carried*-Math.expm1(-dt*warm/18);
 const mature=free*-Math.expm1(-dt*warm*food*shelter/22);
 recordBrood(b.nest,share,r[eggs]-carried,r[spiderlings]-free,hatch,mature);
 r[eggs]=carried-hatch;
 r[spiderlings]=free-mature+hatch;
 r[spiders]+=mature;
 b.mortality+=dead*share;
 b.recruited=(b.recruited??0)+mature*mass[spiders]*share;
 return dead;
}
// Dry sand beside established roots offers refuge, while dense cover
// also screens prey via duneExposure. Rates are normalized model estimates.
function snakeRefuge(p,vigor,dry,island){
 return dry*sat((.3*p.pioneer+p.foredune+1.4*p.scrub)/.6)*(island?1:sat(2*(vigor-.15)))*sat(1.5-p.burial);
}
function layClutch(r,p,dry,day,gain,island){
 const laying=sat((day-145)/12)*sat((213-day)/12);
 const refuge=snakeRefuge(p,r[cover],dry,island);
 const room=Math.max(0,refuge-r[snakeEggs]-r[hatchlings]);
 return Math.min(room*mass[snakes],gain*.5*laying*refuge*sat(r[snakes]/.16));
}
function developSnakes(r,b,dt,day,warm,refuge,disturbance,share){
 // Summer clutches incubate without parental care. Hatchlings stay local
 // until they recruit. Development transfers existing tissue only.
 const exposed=(1-refuge)**2;
 const clutch=r[snakeEggs]*Math.exp(-dt*(.001+.09*exposed+1.5*disturbance));
 const prey=snakeFood(r);
 const young=r[hatchlings]*Math.exp(-dt*(.0008+.03*exposed+.006*warm*(1-prey)+.45*disturbance));
 const dead=((r[snakeEggs]-clutch)+(r[hatchlings]-young))*mass[snakes];
 const hatch=clutch*-Math.expm1(-dt*warm*sat((day-210)/20)/21);
 const recruit=young*-Math.expm1(-dt*warm*prey*refuge/110);
 recordBrood(b.nest,share,r[snakeEggs]-clutch,r[hatchlings]-young,hatch,recruit);
 r[snakeEggs]=clutch-hatch;
 r[hatchlings]=young-recruit+hatch;
 r[snakes]+=recruit;
 b.mortality+=dead*share;
 b.recruited=(b.recruited??0)+recruit*mass[snakes]*share;
 return dead;
}

// Visible and background meals fund the same local stages.
const offspring={[sweat]:broodOf[sweat].young,[bees]:provisions,[mice]:nursing,[spiders]:eggs,[snakes]:snakeEggs};
function fundYoung(consumer,r,p,dry,day,gain,pollen,island){
 if(broodOf[consumer])return provision(r,p,gain+pollen*meals.bees[2],island,consumer,dry);
 if(consumer===mice)return raiseLitter(r,p,dry,gain);
 if(consumer===spiders)return fundSac(r,p,gain);
 return layClutch(r,p,dry,day,gain,island);
}
function spiderDemand(row,food,effort){
 const rate=food===bees?.018:.009;
 return effort*rate*row[spiders]*sat(2*row[food]);
}
export function spiderReady(eco,key,kind){
 const food=meals[kind][0];
 const cell=eco.foodPatches?.[sources[food]]?.cells[key];
 return !(food===adults?cell?.hunts?.paid:cell?.paid);
}
function setFruit(eco,key,row,open,patch,eaten,recipient){
 const demand=fertilize(row,eaten*PATCH_COUNT,open.bloom)/PATCH_COUNT;
 const set=-changeFood(eco,plants,key,-Math.min(demand,Math.max(0,5-eco.dunes.fruit)*mass[fruit]));
 // Only unresolved visits sample the stand mix. Known recipients must
 // retain their seed provenance when multiple crops overlap.
 const vineShare=recipient?Number(recipient==='railroad-vine'):localFlowers(open,patch).vineShare;
 const vine=eco.origins?set*vineShare:0;
 changeFood(eco,sources[fruit],key,(set-vine)/mass[fruit]);
 if(vine)changeFood(eco,islandSources[lots.fruit[2]],key,vine/mass[fruit]);
 eco.duneBudgets.fruit.allocated+=set;
}

// External adult traffic, in relative units. A low southern population
// overlaps the autumn passage. No breeding on the nectar plants.
export function buckeyePassage(day){
 const peak=(center,width)=>Math.exp(-.5*((day-center)/width)**2);
 return .12+.28*peak(144,41)+.86*peak(269,33);
}
function passingDemand(day,effort,stock){
 return .009*effort*buckeyePassage(day)*stock/(stock+.075);
}
function exportSugar(eco,amount,observed,consumer='buckeyes'){
 if(!(amount>0))return;
 duneWithdrawal(eco.duneBudgets.nectar,consumer,amount,observed);
 eco.energyFlow.stageExported+=amount;
 eco.energyFlow.pollination+=amount;
}

// The migrating consumer leaves the regional inventory with its ration.
// Prepay only its own background demand, independently of both bees.
export function butterflyVisit(eco,key,day,flight,hour){
 if(!eco?.groundNest||!flight||eco.foodPatches?.['dune.nectar']?.cells[key]?.buckeyeVisits?.paid)return 0;
 const open=flowering(day,true,hour),patch=eco.succession.patches[key]??eco.succession.background;
 const effort=flight*sat(localFlowers(open,patch).blossoms);
 const stock=localStock(eco,'dune.nectar',key);
 const portion=passingDemand(day,effort/24,stock)*nectarMass/PATCH_COUNT;
 if(!portion)return 0;
 return visitingPollinator(eco,key,open,patch,'buckeyes',takeStage(eco,'dune.nectar',key,portion,nectarMass,'buckeyes',24));
}

// Only resolved visits draw this ration. They receive no credit against
// the butterflies’ migration or either resident brood.
export const nectarDose=.00031*nectarMass/PATCH_COUNT;
function flowerRation(eco,key,day,effort,history,consumer,transfer,recipient,hour){
 if(!eco?.groundNest||!(effort>0))return 0;
 const open=flowering(day,true,hour),patch=eco.succession.patches[key]??eco.succession.background;
 const stock=localStock(eco,'dune.nectar',key);
 const portion=nectarDose*effort*sat(localFlowers(open,patch).blossoms)*stock/(stock+.075);
 if(!portion||history)return portion;
 const taken=-changeFood(eco,'dune.nectar',key,-portion/nectarMass);
 return visitingPollinator(eco,key,open,patch,consumer,taken*nectarMass,transfer,recipient);
}
export function waspVisit(eco,key,day,effort,history=false,hour){
 return flowerRation(eco,key,day,effort,history,'sandWasps',1,null,hour);
}

// An outside pollinator exports both sugar and the pollen it gathers.
// Its carryover determines fertilization independently of its own meal.
// Historic flights estimate a load against the current boundary, without
// spending today's reserves. Return regional dry-mass units in both cases.
export function pollenVisit(eco,key,day,effort,history,release,transfer,recipient,consumer='blueberryBees',hour){
 const sugar=flowerRation(eco,key,day,effort,history,consumer,sat(transfer),recipient,hour);
 if(!sugar||!release)return {sugar,pollen:0};
 const available=Math.max(0,localStock(eco,plants,key)-.15)/PATCH_COUNT;
 const requested=Math.min(available,sugar*sat(release));
 const pollen=history?requested:-changeFood(eco,plants,key,-requested);
 if(!history)eco.energyFlow.stageExported+=pollen;
 return {sugar,pollen};
}
function visitingPollinator(eco,key,open,patch,consumer,amount,transfer=1,recipient){
 if(amount>0){
  const row=pollinatorSources.map(k=>localStock(eco,k,key));
  exportSugar(eco,amount,true,consumer);
  if(transfer>0)setFruit(eco,key,row,open,patch,amount*transfer,recipient);
 }
 return amount;
}

export function duneMeal(eco,key,kind,day,temp=26,hour){
 const meal=meals[kind], [food,consumer]=meal;
 const island=!!eco.origins;
 if(food===lizards&&!island)return 0;
 if(consumer===snakes&&island&&!coachwhipReady(eco,key))return 0;
 if(consumer===spiders&&!spiderReady(eco,key,kind))return 0;
 if(food===nectar){
  const cell=eco.foodPatches?.[sources[nectar]]?.cells[key];
  if(consumer===sweat?!eco.groundNest||cell?.hunts?.paid>0:cell?.paid>0)return 0;
 }
 if(consumer===mice){
  const fed=food===seeds?eco.foodPatches?.[sources[seeds]]?.cells[key]?.paid>0:!mouseCricketReady(eco,key);
  if(fed)return 0;
 }
 const row=(eco.groundNest?pollinatorSources:island?mealSources:sources).map(k=>localStock(eco,k,key));
 if(!row[consumer]||!row[food]||(food===nectar&&!bloomAt(day,!!eco.groundNest,hour)))return 0;
 if(food===lizards&&!availableLizards(row))return 0;
 let portion=(food===seeds?.00025:.002)/PATCH_COUNT;
 if(food===lizards)portion*=mass[mice]*lizardSize;
 if(consumer===mice){
  const hunt=mouseHunt(day,temp,row[seeds],row[adults]);
  portion=Math.min(portion,mouseDemand(food,row[mice]/24,row[seeds],hunt)/PATCH_COUNT);
 }else if(food===nectar||consumer===spiders){
  // Bound an encounter by one productive hour. Actual light, weather and
  // prey activity determine how quickly background demand absorbs it.
  const p=eco.succession.patches[key]??eco.succession.background;
  const {blossoms,exposure}=localFlowers(flowering(day,!!eco.groundNest,hour),p);
  const visits=sat(blossoms)*sat((temp-10)/15);
  const hourly=food===nectar?nectarDemand(row,visits/24,consumer):
   spiderDemand(row,food,food===bees?visits*exposure/24:1/24);
  portion=Math.min(portion,hourly/PATCH_COUNT);
 }
 if(!portion)return 0;
 const eaten=consumer===snakes?snakeCatch(eco,key,food,portion):
  takeStage(eco,sources[food],key,portion*mass[food],mass[food],kind==='mouseCricket'?'mouse':food===adults||consumer===sweat,24);
 if(!eaten)return 0;
 if(food===seeds){
  const requested=collectSeed(eaten*PATCH_COUNT/mass[seeds],localStock(eco,sources[seeds],key));
  const added=carryGrain(eco,key,requested/PATCH_COUNT,lots);
  eco.duneBudgets.seeds.cache.collected+=added*mass[seeds];
 }
 const growth=assimilate(row,meal,eaten*PATCH_COUNT)/PATCH_COUNT;
 const pollen=island&&food===nectar?
  -changeFood(eco,plants,key,-pollenLoad(row,eaten*PATCH_COUNT)/PATCH_COUNT):0;
 row[cover]-=pollen*PATCH_COUNT;
 const patch=eco.succession.patches[key]??eco.succession.background;
 const nest=fundYoung(consumer,row,patch,dryGround(eco.tide),day,growth*PATCH_COUNT,pollen*PATCH_COUNT,island)/PATCH_COUNT;
 const stored=nest?changeFood(eco,pollinatorSources[offspring[consumer]],key,nest/mass[consumer])*mass[consumer]:0;
 const retained=food===nectar?growth*.28:growth-nest;
 const gain=stored+changeFood(eco,pollinatorSources[consumer],key,retained/mass[consumer])*mass[consumer];
 if(food===nectar)setFruit(eco,key,row,flowering(day,!!eco.groundNest,hour),patch,eaten);
 const waste=settleMeal(eco,meal,eaten,gain,stored,1,true,pollen);
 const returned=changeFood(eco,'detritusPool',key,waste);
 if(food===lizards)recordLizardMeal(eco,true,eaten,gain,waste,returned);
 const audit=eco.duneBudgets[consumer===sweat?'sweatBees':names[consumer]].nest;
 if(audit&&waste>0)nestDisposal(audit,waste,returned/waste);
 eco.shoreBudget.stageReturns+=returned;
 eco.energyFlow.stageRecycled+=returned;
 eco.energyFlow.stageExported+=waste-returned;
 return eaten;
}

// Integrate the same daily windows for a snapshot or a midpoint-sampled
// interval. Cumulative hours handle midnight and multi-day steps alike.
function elapsed(t,start,end){
 const days=Math.floor(t/24);
 return days*(end-start)+Math.max(0,Math.min(end-start,t-days*24-start));
}
export function duneActivity(hour,temp,h=0){
 const t=hour-24*Math.floor(hour/24);
 const fraction=(start,end)=>h>0?sat((elapsed(t+h/2,start,end)-elapsed(t-h/2,start,end))/h):Number(t>=start&&t<end);
 const mice=1-fraction(7,18);
 const snakes=temp>15?fraction(6,19):0;
 // The entire mouse rest interval lies within the warm snake window.
 return {mice,snakes,overlap:temp>15?sat(snakes+mice-1):0};
}

export function duneExposure(p,vigor){
 return 1-.7*sat(vigor-.15)*sat(.3*p.pioneer+.85*p.foredune+p.scrub);
}

// Relative to a mouse meal. The lizard guild includes smaller juveniles.
const lizardSize=.5;
// Equal pursuit speed on clear sand. Minimize distance per unit of
// assimilated tissue. Visibility and access are checked before comparing.
const relativeYield=lizardSize*meals.lizard[2]/meals.snakes[2];
export const pursuitCost=(distance,isLizard)=>distance/(isLizard?relativeYield:1);

// At most one visible candidate of each kind per search. On unresolved
// ground take their positions as independent uniform points in the same
// search disc. P(r1 < k*r2) = k²/2 for k <= 1. Only simultaneous sightings
// compete, and only during the part of the step with both prey active.
const lizardWins=relativeYield<=1?relativeYield**2/2:1-.5/relativeYield**2;
function huntRates(search,mouse,lizard){
 const both=mouse*lizard;
 return {mouse:search*(mouse-both*lizardWins),alone:search*lizard*lizardSize,
  shared:search*(lizard-both*(1-lizardWins))*lizardSize};
}
function lizardDemand(rates,activity){
 return rates.alone*(activity.snakes-activity.overlap)+rates.shared*activity.overlap;
}
function huntDemand(rates,activity){
 return rates.mouse*activity.overlap+lizardDemand(rates,activity);
}

function recordLizardMeal(eco,observed,eaten,gain,waste,returned){
 recordSwashMeal(eco.duneHunterBudgets.racerunners.audit,'snakes',observed,eaten,gain,
  eaten*feedingCost.snakes,0,returned,0,waste-returned);
}

export function advanceDunes(eco,h,f,hour=f.solarHour??(f.marineLight?12:0),duration=h,flux){
 const activity=duneActivity(hour,f.airTemperature,duration);
 const dt=h/24,day=f.season.day,open=flowering(day,!!eco.groundNest,hour),grain=growthOnDay(oats,day);
 const warm=sat((f.airTemperature-10)/15),sun=sat(f.marineLight*4);
 const flight=warm*sun*sat((12-f.windSpeed)/7)*sat(1-f.overwashFlux);
 const disturbance=sat(f.overwashFlux+eco.externalState.sandDisturbance);
 const state=eco.succession,budgets=eco.duneBudgets,dry=dryGround(f.tide);
 const island=!!eco.origins;
 const grassMix=island&&eco.barrierWildlife;
 const burs=grassMix?growthOnDay(sandspur,day):0;
 const spikes=grassMix?growthOnDay(bankSpike,day):0;
 // The isolated food web is closed to mineral transfers. The regional
 // soil and weather step supplies the capacity for primary production.
 const uptake=island&&flux?.rootCapacity!=null?{pioneer:0,foredune:0,scrub:0}:null;
 // Tide risk applies only to the flooded fraction of potential nest sites.
 const nestDisturbance=island?sat(f.overwashFlux*(1-dry)+eco.externalState.sandDisturbance):disturbance;
 // Short days arrest the provisioned larva before pupation. The band of
 // solar declinations approximates variation between local broods.
 const development=island?warm*sat((solarDeclination(day)+.10)/.20):warm;
 const activityIndex=f.duneActivity?.racerunners??0;
 const basking=island&&racerunnerForaging(f.airTemperature,f.sandTempC,activityIndex)?activityIndex:0;
 const families=familiesFor(eco),beforeLoss=[],cache=budgets.seeds.cache;
 // Optional sector census. Sample on either side of adult movement and
 // brood development so an arriving adult never counts as a local birth.
 const opening=eco.onDuneRecruitment?new Map():null;
 const emerged=opening?[]:null;
 const delivery=-Math.expm1(-h/1.25);
 const bank=island?lots:mixed;
 const groundNests=!!eco.groundNest;
 const resources=groundNests?pollinatorSources:island?islandSources:sources;
 const soil=resources.length;
 let drift;
 advanceHabitat(eco,uptake?(groundNests?barrierSources:rootedSources):resources,(r,key,share)=>{
  const p=key===null?state.background:state.patches[key];
  for(let i=0;i<bank.loose.length;i++){
   const k=bank.loose[i];
   r[k]=Math.max(0,r[k]+(drift[i].get(key)??0));
  }
  const spoiled=settleCaches(r,cache,share,dt,delivery,sat(f.overwashFlux),bank,p.seedMoisture);
  budgets.seeds.mortality+=spoiled*share;
  // Both seed beds experience the same moisture, burial and salt. Split
  // successful germination by origin before any feeding or ripening.
  const viable=r[seeds]+r[buriedSeed];
  // Mineral inputs and leaching have settled. Only established roots can
  // draw from this bed. A seedling still pays for itself from its seed.
  const roots=uptake&&rootUptake(p,r[cover],Math.max(0,r[soil]-soilReserve),
   h*flux.rootCapacity,Math.max(0,1.85-r[cover]));
  if(roots){
   r[soil]-=roots.total;
   r[cover]+=roots.growth;
   for(const layer in uptake)uptake[layer]+=roots[layer]*share;
  }
  const foliage=Math.max(0,r[cover]-.15);
  const light=island?canopyLight(p,foliage,1,roots):null;
  const room=Math.max(0,1.85-r[cover]);
  const ready=island?{room,foredune:(r[lots.loose[1]]+r[lots.buried[1]])*mass[seeds],
   pioneer:(r[lots.loose[2]]+r[lots.buried[2]])*mass[seeds]}:null;
  const supply=sumLots(r,bank.loose);
  const mixedSeed=viable*mass[seeds];
  const {dead,sprouts,used}=growPatch(p,dt,f,eco.cycles.soilSalinity,foliage,
   island?mixedSeed:Math.min(mixedSeed,room),warm,Math.max(0,r[litter]-.05),light,ready);
  const storedSprouts=island?settleSprouts(r,lots,used,mass[seeds]):viable>0?sprouts*r[buriedSeed]/viable:0;
  if(island)releaseDormancy(r,lots,p,f,dt);
  else{
   r[buriedSeed]-=storedSprouts/mass[seeds];
   r[seeds]-=(sprouts-storedSprouts)/mass[seeds];
  }
  cache.sprouted+=storedSprouts*share;
  for(let i=0;i<families.length;i++){
   const b=budgets[families[i]];
   beforeLoss[i]=b.mortality+b.waste;
   if(emerged)emerged[i]=b.nest.emerged;
  }
  const settled=opening&&key!==null?families.map(name=>r[column(name)]):null;
  let debris=dead+spoiled+developBees(r,p,budgets.bees,dt,warm,nestDisturbance,share,development,island,bees,dry);
  if(groundNests)debris+=developBees(r,p,budgets.sweatBees,dt,warm,nestDisturbance,share,development,island,sweat,dry);
  const foodSupply=mouseFood(day,f.airTemperature,supply,r[adults]);
  debris+=developMice(r,p,budgets.mice,dt,dry,foodSupply,share);
  r[cover]+=sprouts-dead;
  eco.energyFlow.germination+=sprouts*share;
  budgets.seeds.germinated+=sprouts*share;
  for(const name in state.cover)state.cover[name]+=share*p[name];
  function allocate(to,demand,slot=to,shareOfCrop=1){
   const amount=Math.min(Math.max(0,r[cover]-.15),demand);
   r[cover]-=amount;r[slot]+=amount*shareOfCrop/mass[to];
   if(shareOfCrop<1)r[to]+=amount*(1-shareOfCrop)/mass[to];
   budgets[names[to]].allocated+=amount*share;
  }
  let lizardGain=0,lizardWaste=0;
  function feed(kind,demand,offset){
   const meal=meals[kind],[food,consumer]=meal;
   // A spider catch offsets spider demand, leaving racerunner demand intact.
   if(offset===undefined){
    offset=demand-remainingLoss(eco,sources[food],key,h,demand,mass[food],kind==='mouseCricket'?'mouse':food===adults||consumer===sweat);
   }else eco.energyFlow.replacedFeeding+=offset*mass[food]*share;
   const loss=demand-offset;
   const available=food===seeds?sumLots(r,bank.loose):food===lizards?availableLizards(r):r[food];
   const amount=Math.min(available,loss)*mass[food],gain=assimilate(r,meal,amount);
   const pollen=island&&food===nectar?pollenLoad(r,amount):0;
   r[cover]-=pollen;
   const nest=fundYoung(consumer,r,p,dry,day,gain,pollen,island);
   const retained=food===nectar?gain*.28:gain-nest;
   r[offspring[consumer]]+=nest/mass[consumer];
   if(island&&food===seeds&&available){
    const left=sat(1-amount/mass[food]/available);
    for(const k of lots.loose)r[k]*=left;
   }else r[food]=Math.max(0,r[food]-amount/mass[food]);
   r[consumer]+=retained/mass[consumer];
   const waste=settleMeal(eco,meal,amount,retained+nest,nest,share,false,pollen);
   if(food===lizards){lizardGain=gain;lizardWaste=waste;}
   debris+=waste;
   // Optional sector audit. The null key closes a step with the pooled remainder.
   eco.onDuneFeeding?.(kind,key,share,amount*share,offset*mass[food]*share);
   return amount;
  }
  const green=sat(r[cover]-.15);
  // Open flowers track the vegetation that actually occupies this patch.
  const {pioneer,foredune,scrub,blossoms,exposure,vineShare}=localFlowers(open,p);
  const visitsPossible=flight*sat(blossoms);
  // Shade limits sugar production while flowers remain accessible. Grain
  // fills over days from the same grass layer that supports runners.
  const lit=light?open.pioneer*pioneer*light.pioneer+open.foredune*foredune*light.foredune+scrub*light.scrub:blossoms;
  allocate(nectar,dt*.0028*green*sun*lit/flowers.length*sat(1-r[nectar]));
  const annual=grassMix?annualGrassShare(p):0;
  const fringe=grassMix?(1-annual)*bankGrassShare(p):0;
  const grainFill=grain*(1-annual-fringe)+spikes*fringe+burs*annual;
  allocate(fruit,dt*.0011*green*grainFill*foredune*(light?.foredune??1)*sat(1-sumLots(r,bank.fruit)/1.6),
   island?lots.fruit[1]:fruit);
  // Acorns enter the local mixed seed lot after ripening. Pay for
  // filling them from the same limited canopy as other crops.
  if(grassMix&&p.scrub>0)allocate(fruit,dt*.0011*green*scrubMast(p.scrub,day)*
   (light?.scrub??1)*sat(1-sumLots(r,bank.fruit)/1.6));
  // Self-compatible flowers have pollen against the stigma at opening.
  // Use the same dry-mass rate as filling grain, paid by the low canopy.
  // Capsules join the mixed seed supply rather than the buoyant vine lot.
  if(open.selfing)allocate(fruit,dt*.0011*green*open.selfing*pioneer*(light?.pioneer??1)*sat(1-sumLots(r,bank.fruit)/1.6));
  // Bees concentrate on open flowers. Half the potential visits succeed
  // at an estimated 0.075 nectar stock, falling to zero at depletion.
  // Divide a scarce crop in proportion to simultaneous demand.
  const stem=nectarDemand(r,dt*visitsPossible);
  const ground=groundNests?nectarDemand(r,dt*visitsPossible,sweat):0;
  const passing=groundNests?passingDemand(day,dt*visitsPossible,r[nectar]):0;
  const total=ground+stem+passing;
  const nectarShare=groundNests&&total>r[nectar]?r[nectar]/total:1;
  let visits=feed('bees',stem*nectarShare)+(groundNests?feed('sweatBees',ground*nectarShare):0);
  if(groundNests){
   const sugar=Math.min(r[nectar],remainingLoss(eco,'dune.nectar',key,h,passing*nectarShare,nectarMass,'buckeyes'));
   r[nectar]-=sugar;
   visits+=sugar*nectarMass;
   exportSugar(eco,sugar*nectarMass*share,false);
  }
  allocate(fruit,fertilize(r,visits,open.bloom,sumLots(r,bank.fruit)),island?lots.fruit[2]:fruit,island?vineShare:1);
  let ripe=0;
  for(let i=0;i<bank.fruit.length;i++){
   const k=bank.fruit[i],portion=r[k]*mass[fruit]*dt*.048;
   r[k]-=portion/mass[fruit];
   // Identified crops shed dormant seed. Unresolved fruit keeps its
   // previous mixed response, including seed already in older saves.
   r[bank.loose[i?i+2:0]]+=portion/mass[seeds];
   ripe+=portion;
  }
  eco.onDuneRipening?.(key,share,ripe*share);
  budgets.fruit.ripened+=ripe*share;
  budgets.seeds.ripened+=ripe*share;
  const grainStock=sumLots(r,bank.loose);
  const search=dt*activity.mice*dry*r[mice],hunt=mouseHunt(day,f.airTemperature,grainStock,r[adults]);
  const eaten=feed('mice',mouseDemand(seeds,search,grainStock,hunt));
  const left=sumLots(r,bank.loose);
  const load=collectSeed(eaten/mass[seeds],left);
  if(load)for(let i=0;i<bank.loose.length;i++){
   const k=bank.loose[i],part=island?r[k]*(load/left):load;
   r[k]-=part;r[bank.carried[i]]+=part;
  }
  cache.collected+=load*mass[seeds]*share;
  feed('mouseCricket',mouseDemand(adults,search,left-load,hunt));
  const shelter=spiderShelter(p,r[cover]);
  const forage=spiderForage(visitsPossible*exposure,sun,r[bees],r[adults]);
  debris+=developSpiders(r,budgets.spiders,dt,warm,shelter,forage,disturbance,share);
  feed('spiders',spiderDemand(r,bees,dt*visitsPossible*exposure));
  feed('cricket',spiderDemand(r,adults,dt*(1-.8*sun)));
  // A single search budget. Mice overlap the hunt at the ends of the
  // day. Active lizards take a share of the same effort in warm sun.
  const refuge=snakeRefuge(p,r[cover],dry,island);
  debris+=developSnakes(r,budgets.snakes,dt,day,warm,refuge,nestDisturbance,share);
  const visibility=duneExposure(p,r[cover]);
  const searchRate=dt*.205*warm*r[snakes]*visibility;
  const prey=availableLizards(r);
  const lizardChance=basking*prey/(prey+.12);
  // Nearby burrows interrupt a pursuit. Refuge competition increases
  // with the number of active mice sharing the same dry rooted sand.
  const exposed=island?r[mice]/Math.max(1e-12,r[mice]+.2*burrowSpace(p,r[cover],dry)):1;
  const rates=island?huntRates(searchRate,sat(2*r[mice])*exposed,lizardChance):
   {mouse:dt*.205*warm*r[snakes]*sat(2*r[mice])*visibility,alone:0,shared:0};
  const credit=key && eco.foodPatches[sources[mice]].cells[key];
  const mouseDemandMass=rates.mouse*activity.overlap;
  const demand=huntDemand(rates,activity);
  const offset=huntOffset(credit,demand,rates,h,hour,duration,f.airTemperature);
  const paid=demand>0?sat(offset/demand):0;
  feed('snakes',mouseDemandMass,rates.alone?paid*mouseDemandMass:offset);
  const lizardMass=lizardDemand(rates,activity)*mass[mice];
  const caught=lizardMass>0?feed('lizard',lizardMass,paid*lizardMass):0;
  // Overwintering cohorts persist through short gaps in food supply.
  // Searching on a warm day without flowers consumes reserves. Dormant
  // adults and provisioned cells do not pay this foraging cost.
  const shortage=flight*(1-sat(blossoms)*r[nectar]/(r[nectar]+.075));
  const mouseLoss=.005+.014*activity.mice*(1-foodSupply)+.12*(1-dry);
  // Reduced activity conserves reserves in cold weather. Missing prey
  // already cuts tissue growth, so limit the added cost of empty searches.
  const spiderLoss=.002+.002*warm+.025*(1-shelter)**2+.001*warm*(1-forage);
  // Resting in cover reduces maintenance. Fruitless searches and exposed
  // resting sites still cost tissue, including when no mice remain.
  const snakeLoss=.0004+.005*(1-refuge)**2+activity.snakes*(.0008+.0005*(1-snakeFood(r)));
  const loss=[.35,.003,.003,.002+.009*open.bloom+.025*shortage,mouseLoss,spiderLoss,snakeLoss];
  for(let j=0;j<pools.length+Number(groundNests);j++){
   const i=j===pools.length?sweat:j;
   let dead=0;
   if(island&&(i===seeds||i===fruit)){
    const parts=i===seeds?lots.loose:lots.fruit;
    const excess=i===seeds?sat(1-5/sumLots(r,parts)):0;
    for(let j=0;j<parts.length;j++){
     const k=parts[j],rate=i===seeds?loss[i]*decayRate(j,p.seedMoisture):loss[i];
     const removed=r[k]*Math.max(excess,sat(dt*(rate+.08*disturbance)));
     r[k]-=removed;dead+=removed;
    }
   }else{
    dead=Math.max(i===seeds?r[i]-5:0,r[i]*sat(dt*(loss[i===sweat?bees:i]+.08*disturbance)));
    r[i]-=dead;
   }
   debris+=dead*mass[i];
   const budget=budgets[i===sweat?'sweatBees':names[i]];
   budget.mortality+=dead*mass[i]*share;
   if(budget.nest)budget.nest.adultLoss+=dead*mass[i]*share;
  }
  const before=r[litter];
  r[litter]=recycleStage(eco,before,debris,share);
  // Every loss in this patch shares the same remaining litter capacity.
  const fraction=debris>0?sat((r[litter]-before)/debris):0;
  if(caught)recordLizardMeal(eco,false,caught*share,lizardGain*share,lizardWaste*share,lizardWaste*share*fraction);
  for(let i=0;i<families.length;i++){
   const b=budgets[families[i]];
   nestDisposal(b.nest,b.mortality+b.waste-beforeLoss[i],fraction);
   if(opening){
    const net=settled?(settled[i]-opening.get(key)[i])*share:0;
    eco.onDuneRecruitment(families[i],key,share,net,(b.nest.emerged-emerged[i])/b.nest.unit);
   }
  }
 },(keys,columns)=>{
  drift=bank.loose.map((i,j)=>j?seedDrift(keys,columns[i],dt,f.alongWind):
   prepareSuccession(state,keys,columns[i],dt,f.alongWind));
  // Columns already exclude the protected fraction of each stock.
  const read=(i,k)=>columns[i].mean*(columns[i].f.cells[k]?.weight??columns[i].bg);
  if(opening)for(const key of keys)opening.set(key,families.map(name=>read(column(name),key)));
  // Most trips end in the same 48 m stretch. A small share of mice
  // carry grain over a shared boundary toward dry burrow sites. Once
  // buried, it no longer drifts with either the carrier or the wind.
  for(const i of bank.carried)exchangeAdults(keys,columns[i],.05*delivery,k=>
   burrowSpace(state.patches[k],read(cover,k),dry));
  exchangeAdults(keys,columns[snakes],-.5*Math.expm1(-.008*h*activity.snakes),k=>{
   const p=state.patches[k],vigor=read(cover,k);
   const food=sat(3*read(mice,k)+(island?4*read(lizards,k):0));
   return snakeRefuge(p,vigor,dry,island)*food*duneExposure(p,vigor);
  });
  exchangeAdults(keys,columns[spiders],-.5*Math.expm1(-.004*h*warm),k=>{
   const p=state.patches[k],{blossoms,exposure}=localFlowers(open,p);
   const forage=spiderForage(flight*sat(blossoms)*exposure,sun,read(bees,k),read(adults,k));
   return spiderShelter(p,read(cover,k))*forage;
  });
  exchangeAdults(keys,columns[mice],-.5*Math.expm1(-.006*h*activity.mice),k=>{
   const space=burrowSpace(state.patches[k],read(cover,k),dry);
   let grain=0;
   for(const i of bank.loose)grain+=read(i,k);
   return space*mouseFood(day,f.airTemperature,grain,read(adults,k));
  });
  if(groundNests)exchangeAdults(keys,columns[sweat],-.5*Math.expm1(-.006*h*flight),k=>{
   const p=state.patches[k],food=read(nectar,k);
   return sat(localFlowers(open,p).blossoms)*food/(food+.075)*groundSpace(p,dry);
  });
  exchangeAdults(keys,columns[bees],-.5*Math.expm1(-.006*h*flight),k=>{
   const p=state.patches[k],food=read(nectar,k);
   return sat(localFlowers(open,p).blossoms)*food/(food+.075)*nestSpace(p,read(cover,k),island);
  });
 });
 ageSnakeMeals(eco.foodPatches[sources[mice]],h);
 if(uptake){
  // Layer amounts cover this interval. Keep the combined diagnostic
  // in the same hourly units as the other regional fluxes.
  flux.rootUptake=uptake;
  flux.duneUptake=h>0?(uptake.pioneer+uptake.foredune+uptake.scrub)/h:0;
 }
 recordSuccession(state,dt);
}
