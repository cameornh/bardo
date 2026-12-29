// A paired survey on the same exposed sand. Both searches use the same
// possible residents, plant geometry, primary plots and site draw streams.
// No animation, prior frame or camera enters the sample.
import {CoastalFaunaSim,nestingCensus,worldAtShore} from '../../src/asset-studio/coastal-fauna.js';
import {Wetland,plantedCrowns} from '../../src/asset-studio/wetland.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../../src/asset-studio/example-worlds.js';
import {reedFamily} from '../../src/asset-studio/reed-stand.js';
import {regionalSample} from '../../src/asset-studio/island-shore/ecology-history.js';
import {FAUNA_SECTOR_M} from '../../src/asset-studio/coastal-food.js';
import {surveyScrapes,surveyColony,scrapePlot,scrapeWeight} from '../../src/asset-studio/shorebird-sites.js';
import {shoreCare} from '../../src/asset-studio/shorebird-families.js';
import {seeds} from './build-coastal-history.mjs';

const available=[],nests=[],day=136;
const requested=process.argv.slice(2).map(Number);
for(const seed of requested.length?requested:seeds){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:12},null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const plantAssets=reedFamily(exampleWorlds.find(t=>t.id==='wetland').create(null,seed),true);
 const plantSites=(x,z)=>plantedCrowns(land,x,z,plantAssets,[]);
 const ecology={succession:regionalSample(seed,day+30).state.succession};
 const ctx={land,plantAssets,plantSites,ecology};
 const sim=Object.assign(new CoastalFaunaSim(seed),{marshAssets:plantAssets,marshCrowns:plantSites,ecology});
 for(let i=-12;i<12;i++){
  const mid=(i+.5)*FAUNA_SECTOR_M,census=nestingCensus(sim,land,i);
  const ready=census.applicants(i);
  for(const p of surveyScrapes(ctx,mid,worldAtShore,census.stream(46019))){
   available.push({seed,i,...p,usable:scrapeWeight(p,shoreCare.laughingGulls.plot)>0});
  }
  // Withhold only the neighbouring applicants. Keep the local pair of
  // each species, their positions in the survey and the same boundaries.
  const solo=surveyColony(sim,land,i,worldAtShore,{...census,applicants:j=>i===j?ready:{}});
  const shared=surveyColony(sim,land,i,worldAtShore,census);
  for(const guild in ready)if(ready[guild]){
   for(const [mode,site] of [['single',solo[guild]],['shared',shared[guild]]]){
    if(site.hasNest)nests.push({seed,i,mode,guild,...scrapePlot(ctx,site.nestX,site.nestZ)});
   }
  }
 }
}
const usable=available.filter(p=>p.usable);
const dense=p=>p.low>.5;
console.log({plots:available.length,dense:available.filter(dense).length,usable:usable.length,
 denseUsable:usable.filter(dense).length,stretchesWithDense:new Set(usable.filter(dense).map(p=>p.seed+'/'+p.i)).size});
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
function describe(guild,mode){
 const rows=nests.filter(r=>r.mode===mode&&r.guild===guild);
 // Retain an outer ring as neighbours but omit its focal distances.
 const distances=rows.filter(r=>r.i>=-10&&r.i<10).map(p=>Math.min(...rows
  .filter(q=>p!==q&&q.seed===p.seed).map(q=>Math.hypot(q.x-p.x,q.z-p.z)))).sort((a,b)=>a-b);
 const m=mean(distances),sd=Math.sqrt(mean(distances.map(d=>(d-m)**2)));
 return {guild,mode,sites:rows.length,low:mean(rows.map(p=>p.low)).toFixed(3),
  dense:rows.filter(dense).length,sparse:rows.filter(p=>p.low+p.tall<.25).length,
  interior:distances.length,min:distances[0].toFixed(2),within1:distances.filter(d=>d<1).length,
  within3:distances.filter(d=>d<3).length,mean:m.toFixed(2),sd:sd.toFixed(2)};
}
console.table(['laughingGulls','royalTerns'].flatMap(g=>['single','shared'].map(mode=>describe(g,mode))));
