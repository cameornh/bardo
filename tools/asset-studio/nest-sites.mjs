// One point-intercept survey per scrape, replayed on the same shore with
// cover withheld during selection. Restore the plants for measurement.
import {CoastalFaunaSim} from '../../src/asset-studio/coastal-fauna.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns} from '../../src/asset-studio/wetland.js';
import {exampleWorlds} from '../../src/asset-studio/example-worlds.js';
import {reedFamily} from '../../src/asset-studio/reed-stand.js';
import {regionalSample} from '../../src/asset-studio/island-shore/ecology-history.js';
import {scrapePlot} from '../../src/asset-studio/shorebird-sites.js';
import {seeds} from './build-coastal-history.mjs';

const rows=[];
for(const seed of seeds){
 const land=new Wetland(seed,{dayOfYear:136,solarHour:12},null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const plantAssets=reedFamily(exampleWorlds.find(t=>t.id==='wetland').create(null,seed),true);
 const plantSites=(i,j)=>plantedCrowns(land,i,j,plantAssets,[]);
 // The archive starts a month before the requested arrival.
 const ecology={succession:regionalSample(seed,136+30).state.succession};
 const ctx={land,plantAssets,plantSites,ecology};
 for(const cover of [false,true]){
  const sim=new CoastalFaunaSim(seed);
  sim.nestCare=sim.speciesCare=sim.habitatTravel=true;
  if(cover)Object.assign(sim,{marshAssets:plantAssets,marshCrowns:plantSites});
  sim.ecology=ecology;
  for(let i=-3;i<=3;i++)sim.spawnSector(i,land);
  for(const rec of sim.sectorRecords.values())for(const site of rec.nurseries??[]){
   const guild=site.parent.guild;
   if(!['laughingGulls','royalTerns'].includes(guild))continue;
   const plot=scrapePlot(ctx,site.x,site.z);
   rows.push({seed,guild,cover,...plot,inland:land.shoreDistance(site.x,site.z)});
  }
 }
}
function report(seed){
 return [false,true].flatMap(cover=>['laughingGulls','royalTerns'].map(guild=>{
  const group=rows.filter(r=>(!seed||seed===r.seed)&&r.guild===guild&&r.cover===cover);
  const mean=k=>group.reduce((s,r)=>s+r[k],0)/group.length;
  const low=mean('low');
  return {seed:seed??'all',cover,guild,n:group.length,
   bare:group.filter(r=>!r.low&&!r.tall).length,sparse:group.filter(r=>r.low+r.tall<.25).length,
   majority:group.filter(r=>r.low>.5).length,
   low:low.toFixed(3),sd:Math.sqrt(group.reduce((s,r)=>s+(r.low-low)**2,0)/group.length).toFixed(3),
   tall:mean('tall').toFixed(3),inland:mean('inland').toFixed(1),clearance:mean('clearance').toFixed(2)};
 }));
}
console.table([...seeds.flatMap(report),...report()]);
