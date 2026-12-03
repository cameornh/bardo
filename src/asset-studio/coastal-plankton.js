import {advanceHabitat} from './coastal-food.js';

// Keep the original plankton key for zooplankton, including saved food
// patches, baitfish meals and jelly cohorts. All five stocks use the same
// normalized nutrient equivalent. Oxygen is a separate saturation index.
// Accelerated ecological rates, not calibrated concentrations or hours.
// Gulf shelf oxygen coupling: doi:10.5194/bg-12-2063-2015.
export const marineStocks=['marineNutrients','phytoplankton','plankton','microbes','sedimentFood'];
const columns=[...marineStocks,'marineOxygen'];
const total=eco=>marineStocks.reduce((v,k)=>v+eco.resources[k],0);
export function marineBudget(eco){
 return {opening:total(eco),deposits:0,meals:0,filterFeeding:0,drifterIntake:0,
  imports:0,exports:0,runoff:0,burial:0,production:0,grazing:0,settling:0,
  decomposition:0,recycling:0,oxygenUse:0,oxygenGain:0};
}
export function marineBalance(eco){
 const b=eco.marineBudget;
 return total(eco)-(b.opening+b.imports+b.runoff+b.deposits-b.exports-b.burial-b.meals-b.filterFeeding-b.drifterIntake);
}

// Split off the local water-column reactions after the guild midpoint.
// Draw every outgoing flow from the opening stock. No immediate regrazing
// of today's production or reuse of nutrients just released by decay.
export function advancePlankton(eco,h,f,washedOut){
 const b=eco.marineBudget;
 const light=f.marineLight*Math.exp(-1.45*eco.cycles.waterTurbidity);
 const exchange=-Math.expm1(-h*(.12+.025*Math.min(5,f.waveEnergy)));
 const temp=f.waterTempFactor;
 const air=-Math.expm1(-h*(.15+.095*f.waveEnergy));
 // The mixed layer trades animals with deeper water. More grazers
 // enter at night, then retreat as irradiance increases.
 // Migration takes time. Filter the daylight signal so a brief cloud
 // shadow or a single step across sunset cannot swap the entire cohort.
 const exposure=eco.grazerExposure+=(light/(.12+light)-eco.grazerExposure)*-Math.expm1(-h/2.5);
 const sea=[1.55,1.3,1.95-1.55*exposure,.24];
 const runoff=h*washedOut;
 b.runoff+=runoff;
 advanceHabitat(eco,columns,(row,key,share)=>{
  const n=row[0]-.02,p=row[1]-.02,z=row[2]-.02,m=row[3]-.02,s=row[4]-.02,o=row[5]-.02;
  const aerobic=o/(.16+o);
  const growth=Math.min(n,h*1.55*temp*p*light/(.32+light)*n/(.42+n)/(1+.42*p));
  const settling=h*.12*p;
  const grazing=Math.min(p-settling,h*.95*temp*z*p/(.42+p)*aerobic);
  const loss=h*(.085+.045*z/(1+z))*z;
  const decay=Math.min(.8*s,h*.78*temp*m*s/(.5+s)*aerobic);
  const turnover=h*.18*temp*m;
  const burial=h*.055*s;
  const recycled=.68*decay+.55*turnover+.35*loss;
  const demand=.42*recycled+.07*grazing;
  const respiration=Math.min(o,demand);
  const oxygen=.38*growth+air*(f.doSaturation-row[5]);
  // Oxygen limitation also throttles mineralization at the anoxic limit.
  const mineral=demand>0?recycled*respiration/demand:0;
  row[0]+=mineral-growth;
  row[1]+=growth-grazing-settling;
  row[2]+=.48*grazing-loss;
  row[3]+=.32*decay-turnover;
  row[4]+=runoff+settling+.52*grazing+.45*turnover+.65*loss+recycled-mineral-decay-burial;
  row[5]=Math.min(1.8,row[5]+oxygen-respiration);
  // Exchange with offshore water keeps recruitment possible in darkness.
  // The bed remains local. Record actual flux through the open boundary.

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
  b.recycling+=share*mineral;
  b.oxygenUse+=share*respiration;
  b.oxygenGain+=share*.38*growth;
 });
 // The cap applies to regional means. Local deposits may exceed it.
 for(const k of marineStocks){
  if(eco.resources[k]>5){
   b.exports+=eco.resources[k]-5;
   eco.resources[k]=5;
  }
 }
}
