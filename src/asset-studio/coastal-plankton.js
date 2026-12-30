import {filterCoral} from './island-shore/reef-feeding.js';
import {bedPools,bedFluxes,feedBenthos,aerobicScope} from './coastal-bed-stocks.js';
import {scourMeadow,regrowMeadow,supportedCanopy} from './coastal-meadow.js';
import {advanceHabitat} from './coastal-food.js';
import {bladeTransmission} from './coastal-bed-life.js';

// Keep the original plankton key for zooplankton, including saved food
// patches, baitfish meals and jelly cohorts. All food stocks use the same
// normalized nutrient equivalent. Oxygen is a separate saturation index.
// Accelerated ecological rates, not calibrated concentrations or hours.
// Gulf shelf oxygen coupling: doi:10.5194/bg-12-2063-2015.
export const marineStocks=['marineNutrients','phytoplankton','plankton','microbes','sedimentFood','bedWorms','epiphytes','dissolvedOrganics','protozoa','meiofauna'];
const columns=[...marineStocks,'marineOxygen','seagrassHealth'];
const liveColumns=[...columns,...bedPools];
const liveStocks=[...marineStocks,...bedPools];
export const stocksFor=eco=>eco.resources.bedDiatoms===undefined?marineStocks:liveStocks;
const oxygenIndex=columns.indexOf('marineOxygen'),grassIndex=columns.indexOf('seagrassHealth');
// Incubating eggs and exported cuticle have already left edible tissue.
const total=eco=>stocksFor(eco).reduce((v,k)=>v+eco.resources[k],eco.cycles.seagrassHealth)
 +(eco.benthicBrood?.embryos??0)+(eco.benthicBrood?.cuticle??0);
export function marineBudget(eco){
 return {...(eco.resources.bedDiatoms!==undefined?bedFluxes:{}),opening:total(eco),bedMeals:0,excretion:0,biodeposits:0,grassStranded:0,grassGrowth:0,
  leafFall:0,filmGrowth:0,wormFeeding:0,deposits:0,meals:0,filterFeeding:0,drifterIntake:0,
  imports:0,exports:0,sedimentExport:0,sedimentOverflow:0,runoff:0,burial:0,production:0,grazing:0,settling:0,
  decomposition:0,recycling:0,oxygenUse:0,oxygenGain:0};
}
export function marineBalance(eco){
 const b=eco.marineBudget;
 return total(eco)-(b.opening+b.excretion+b.biodeposits-b.bedMeals-b.grassStranded+b.imports+b.runoff+b.deposits-b.exports-b.burial-b.meals-b.filterFeeding-b.drifterIntake);
}

export function bedSuspension(f,grass){
 return .095*f.waveEnergy*(1.18-.52*Math.min(1.5,Math.max(.15,grass)))+.30*f.waterDisturbance;
}

// A microscopic layer of feeding zooids travels on floating weed. The
// offshore and inshore parcels supply space, never food. Settlement draws
// larvae from the same suspended stock as the adults' suspension feeding.
// Resolve local losses on the same 48 m stretches as the other consumers.
function filterRafts(eco,gulf,row,h,share,prey,activity,waves){
 const raft=eco.origins.rafts;
 const area=(raft.approach+raft.offshore)*gulf;
 const capacity=.018*area;
 const index=liveColumns.indexOf('raftFilm'),stock=Math.max(0,row[index]-.02);
 const occupied=Math.min(capacity,stock);
 const free=capacity-occupied;
 const exposure=h*activity*prey/(.24+prey);
 const settle=Math.min(prey,free*-Math.expm1(-.13*exposure));
 const catchMass=Math.min(prey-settle,.59*exposure*occupied);
 const growth=Math.min(free-settle,.42*catchMass);
 // Loss of support sheds the excess directly. The rest turns over faster
 // in rough water. Fragments and rejected food fall to the seabed.
 const shed=stock-occupied*Math.exp(-h*(.09+.042*waves));
 row[index]+=settle+growth-shed;
 row[2]-=settle+catchMass;
 row[0]+=.22*catchMass;
 row[4]+=shed+.78*catchMass-growth;
 const b=eco.marineBudget;
 b.raftSettlement=(b.raftSettlement??0)+share*settle;
 b.raftFiltering=(b.raftFiltering??0)+share*catchMass;
 b.raftSlough=(b.raftSlough??0)+share*shed;
 return catchMass;
}

// Split off the local water-column reactions after the guild midpoint.
// Draw every outgoing flow from the opening stock. No immediate regrazing
// of today's production or reuse of nutrients just released by decay.
export function advancePlankton(eco,h,f,washedOut,biodeposits=0){
 const b=eco.marineBudget;
 const light=f.marineLight*Math.exp(-1.45*eco.cycles.waterTurbidity);
 const exchange=-Math.expm1(-h*(.12+.025*Math.min(5,f.waveEnergy)));
 const temp=f.waterTempFactor;
 // Occupied rooting area relative to the intact meadow. Strong waves
 // can uproot shoots. The existing clipping flux accounts for lost mass.
 // Keep wind stress distinct above the wave-energy cap.
 const rooted=scourMeadow(eco,h,f);
 // Half the regional area faces the Gulf. An explicitly resolved patch
 // takes its share of raft habitat out of the pooled remainder.
 let spread=0,unresolvedGulf=.5;
 const air=-Math.expm1(-h*(.15+.095*f.waveEnergy));
 // The mixed layer trades animals with deeper water. More grazers
 // enter at night, then retreat as irradiance increases.
 // Migration takes time. Filter the daylight signal so a brief cloud
 // shadow or a single step across sunset cannot swap the entire cohort.
 const exposure=eco.grazerExposure+=(light/(.12+light)-eco.grazerExposure)*-Math.expm1(-h/2.5);
 const sea=[1.55,1.3,1.95-1.55*exposure,.24];
 const runoff=h*washedOut;
 b.runoff+=runoff;
 const extended=eco.resources.bedDiatoms!==undefined;
 advanceHabitat(eco,extended?liveColumns:columns,(row,key,share)=>{
  const n=row[0]-.02,p=row[1]-.02,z=row[2]-.02,m=row[3]-.02,s=row[4]-.02,o=row[oxygenIndex]-.02;
  const worms=row[5]-.02,film=row[6]-.02,grass=row[grassIndex]-.15;
  const dissolved=row[7]-.02,proto=row[8]-.02,meio=row[9]-.02;
  const aerobic=aerobicScope(o);
  const growth=Math.min(n,h*1.55*temp*p*light/(.32+light)*n/(.42+n)/(1+.42*p));
  // Light reaching the blades falls with suspended cells and attached algae.
  // Colonization from surviving rhizomes still requires light and nutrients.
  const bedLight=f.marineLight*Math.exp(-.32*p-1.45*eco.turbidityAt(key));
  const transmission=bladeTransmission(film,grass);
  const bladeLight=bedLight*transmission;
  const supported=rooted*supportedCanopy(eco,key,h,bedLight,transmission);
  const capacity=1.7*supported;
  const nutrients=n/(.32+n);
  const suitability=temp*bladeLight/(.21+bladeLight)*nutrients;
  spread+=share*suitability;
  const density=grass/Math.max(1e-6,supported);
  const leaf=Math.min(n-growth,Math.max(0,capacity-grass),
   h*.54*(.15*supported+grass)*Math.max(0,1-density/1.7)*suitability);
  const coat=Math.min(n-growth-leaf,h*.95*temp*grass*bedLight/(.25+bedLight)*nutrients/(1+film));
  const shed=Math.min(1,h*(.019+.032*density+.052*(1-aerobic)))*grass;
  const slough=h*(.11+.06*f.waveEnergy+.18/(1+grass))*film;
  const settling=h*.12*p;
  const grazing=Math.min(p-settling,h*.95*temp*z*p/(.42+p)*aerobic);
  const loss=h*(.085+.045*z/(1+z))*z;
  // Deposit feeders ingest organic sediment and expose more to microbes.
  // Unassimilated material stays in the bed. Death returns tissue there too.
  const ingestion=Math.min(.35*s,h*.85*temp*worms*s/(.34+s)*aerobic/(1+.24*Math.max(0,worms-1.8)));
  const tissue=.36*ingestion;
  const mortality=h*(.046+.11*worms/(1+worms)+.24*(1-aerobic))*worms;
  // Irrigated burrows increase the sediment exposed to aerobic breakdown.
  // Recycling below charges the resulting oxygen demand to the same water.
  const burrows=extended?Math.max(0,row[17]-.02):0;
  const decay=Math.min(.8*s,(1+.14*burrows/(.06+burrows))*h*.65*temp*m*s/(.5+s)*aerobic*(1+.65*worms/(.6+worms)));
  const turnover=h*.18*temp*m;

  // Leachate and sloppy feeding supply dissolved material. Route bacterial
  // production through protists to larger plankton, and sediment through
  // meiofauna to worms. Return unassimilated grazing to the bottom.
  const leach=.12*settling+.1*shed+.08*slough+.16*grazing;
  const uptake=Math.min(dissolved,h*.82*temp*m*dissolved/(.25+dissolved)*aerobic);
  const bacterialGrazing=Math.min(m-turnover,h*1.25*temp*proto*m/(.22+m)/(1+proto)*aerobic);
  const protoLoss=h*.09*proto;
  const capture=Math.min(proto-protoLoss,h*.12*z*proto/(.35+proto)*proto/(.04+proto)*aerobic);
  // Fresh particles bury older food below feeding depth. Four normalized
  // units replace one mixed layer. Mobile particles can instead leave with
  // offshore exchange. Competing rates share the same unconsumed stock.
  const fresh=biodeposits+runoff+.88*settling+.9*shed+.92*slough;
  const burialRate=.055*h+fresh/4;
  const lift=bedSuspension(f,row[grassIndex]);
  const exportRate=exchange*lift/(.1+lift);
  const rate=burialRate+exportRate;
  const removed=(s-tissue-decay)*-Math.expm1(-rate);
  const offshore=removed*exportRate/rate;
  const burial=removed-offshore;
  const browse=Math.min(s-tissue-decay-removed,h*.78*temp*meio*s/(.3+s)/(1+1.4*meio)*aerobic);
  const meioLoss=h*(.07+.18*(1-aerobic))*meio;
  const sift=Math.min(meio-meioLoss,h*.031*worms*meio/(.55+meio)*meio/(.09+meio)*aerobic);
  const bed=extended?feedBenthos(row,h,temp,bedLight,aerobic,lift,share,b,
   Math.max(0,n-growth-leaf-coat),Math.max(0,p-settling-grazing),
   Math.max(0,s-tissue-decay-removed-browse),Math.max(0,film-slough),Math.max(0,grass-shed),Math.max(0,meio-meioLoss-sift)):null;
  const recycled=.68*decay+.55*turnover+.35*loss+.64*uptake+.3*(bacterialGrazing+capture+browse+sift);
  const meal=eco.sketchWildlife?filterCoral(eco,key,row,h,share,z-loss,temp*aerobic):0;
  const gulf=key?Number(key.startsWith('gulf:')):unresolvedGulf/share;
  unresolvedGulf-=gulf*share;
  const suspended=extended?filterRafts(eco,gulf,row,h,share,Math.max(0,z-loss-meal),temp*aerobic,f.waveEnergy):0;
  const demand=.094*(meal+suspended)+.42*recycled+.07*grazing+.12*ingestion+.026*h*grass+(bed?.use??0);
  const respiration=Math.min(o,demand);
  const produced=.38*(growth+leaf+coat)+(bed?.gain??0);
  const oxygen=produced+air*(f.doSaturation-row[oxygenIndex]);
  // Oxygen limitation also throttles mineralization at the anoxic limit.
  const mineral=demand>0?recycled*respiration/demand:0;
  row[0]+=mineral-growth-leaf-coat;
  row[1]+=growth-grazing-settling;
  row[2]+=.48*grazing-loss+.42*capture;
  row[7]+=leach-uptake;
  row[8]+=.4*bacterialGrazing-capture-protoLoss;
  row[9]+=.34*browse-sift-meioLoss;
  row[3]+=.32*decay-turnover+.36*uptake-bacterialGrazing;
  row[4]+=shed+slough+mortality-tissue+runoff+settling+.52*grazing+.45*turnover+.65*loss+recycled-mineral-decay-removed;
  row[4]+=protoLoss+meioLoss-leach+.3*bacterialGrazing+.28*capture-.64*browse+.32*sift;
  row[5]+=tissue-mortality+.38*sift;
  row[6]+=coat-slough;
  row[oxygenIndex]=Math.min(1.8,row[oxygenIndex]+oxygen-respiration);
  row[grassIndex]+=leaf-shed;
  b.grassGrowth+=share*leaf;
  if('origins' in eco)b.leafRenewal=(b.leafRenewal??0)+share*leaf/(.15+grass);
  b.leafFall+=share*shed;
  b.filmGrowth+=share*coat;
  b.wormFeeding+=share*ingestion;
  // Exchange with offshore water keeps recruitment possible in darkness.
  // Only suspended food leaves the bed. No offshore bed stock is imported.

  for(let i=0;i<marineStocks.length;i++){
   const net=i<sea.length?exchange*(sea[i]-row[i]):0;
   row[i]+=net;
   if(net>0)b.imports+=share*net;
   else b.exports-=share*net;
  }
  b.production+=share*growth;
  b.grazing+=share*grazing;
  b.settling+=share*settling;
  b.decomposition+=share*decay;
  b.burial+=share*burial;
  b.sedimentExport+=share*offshore;
  b.exports+=share*offshore;
  b.recycling+=share*mineral;
  b.oxygenUse+=share*respiration;
  b.oxygenGain+=share*produced;
 });
 // Recolonize open substrate over seasons, including from offshore seed.
 regrowMeadow(eco,h,spread);
 // The cap applies to regional means. Local deposits may exceed it.
 for(const k of stocksFor(eco)){
  if(eco.resources[k]>5){
   if(k==='sedimentFood')b.sedimentOverflow+=eco.resources[k]-5;
   b.exports+=eco.resources[k]-5;
   eco.resources[k]=5;
  }
 }
}
