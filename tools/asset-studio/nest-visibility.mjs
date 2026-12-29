// Matched search opportunities, not predicted deaths. Hold each clutch
// unguarded and intact for the comparison. Never run a feeding transaction.
import assert from 'node:assert/strict';
import {CoastalFaunaSim} from '../../src/asset-studio/coastal-fauna.js';
import {broodStage,registerNursery} from '../../src/asset-studio/coastal-nurseries.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../../src/asset-studio/coastal-climate.js';
import {broodTarget} from '../../src/asset-studio/coastal-reproduction.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns} from '../../src/asset-studio/wetland.js';
import {exampleWorlds} from '../../src/asset-studio/example-worlds.js';
import {reedFamily} from '../../src/asset-studio/reed-stand.js';
import {regionalSample} from '../../src/asset-studio/island-shore/ecology-history.js';
import {visitShoreWeather} from '../../src/asset-studio/island-shore/strand-history.js';
import {seeds} from './build-coastal-history.mjs';

const observers=[
 {speciesId:'ghost-crab',len:.08,height:.04},
 {speciesId:'laughing-gull',len:.39,height:.15}
];
const totals=[0,18].map(inland=>observers.map(({speciesId})=>({inland,speciesId,attempts:0,bare:0,clear:0,weather:0})));
const bare=()=>[];
for(const seed of seeds){
 const land=new Wetland(seed,{dayOfYear:136,solarHour:12},null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const assets=reedFamily(exampleWorlds.find(t=>t.id==='wetland').create(null,seed),true);
 const plants=(x,z)=>plantedCrowns(land,x,z,assets,[]);
 const sim=new CoastalFaunaSim(seed);
 sim.nestCare=sim.speciesCare=sim.habitatTravel=true;
 sim.marshCrowns=plants;sim.marshAssets=assets;
 sim.ecology={succession:regionalSample(seed,136+30).state.succession};
 for(let i=-3;i<=3;i++)sim.spawnSector(i,land);
 const nests=[...sim.sectorRecords.values()].flatMap(rec=>rec.nurseries??[])
  .filter(s=>s.plan.type==='nest'&&['laughingGulls','royalTerns'].includes(s.parent.guild))
  .map(s=>({...s,phase:'eggs',parent:{...s.parent,airborne:true},mate:null,remaining:s.plan.count}));
 // Only the second transect changes nest location. Resurvey its bed and
 // shell positions with the normal placement law, keeping the same clock.
 const transects=nests.map(site=>{
  const parent={...site.parent,nestX:site.x+18*INLAND_DIR_X,nestZ:site.z+18*INLAND_DIR_Z,brood:null};
  registerNursery({speciesCare:true},parent,land);
  return [site,parent.brood&&{...parent.brood,phase:'eggs',remaining:site.remaining}];
 });
 const samples=new Map();
 let visits=0;
 // Sample the full laying season looking back from day 250. Use the
 // latest checkpoint at each visit, before the 30-day local replay.
 land.climate.dayOfYear=250;
 visitShoreWeather(land,(d,c,h,sky,wind,tide)=>{
  const day=c.dayOfYear;
  if(c.solarHour!==12||day<119||day>190)return;
  land.climate.dayOfYear=day;
  const block=Math.floor((day-1)/15);
  if(!samples.has(block))samples.set(block,regionalSample(seed,day+30).state.succession);
  const ctx={land,seaLevel:tide.effectiveDatumM,nestCare:true,time:0,
   ecology:{succession:samples.get(block)},plantAssets:assets};
  for(const pair of transects){
   if(broodStage(pair[0],day).phase!=='eggs')continue;
   visits++;
   for(let i=0;i<12;i++){
    const yaw=(i+day/9)*Math.PI/6,dist=.5+5.5*((i*7+day*11)%48+.5)/48;
    for(const [row,site] of pair.entries()){
     if(!site)continue;
     ctx.nests=[site];
     const x=site.x-dist*Math.cos(yaw),z=site.z-dist*Math.sin(yaw),bed=land.height(x,z);
     if(bed<tide.effectiveDatumM)continue;
     for(const [j,body] of observers.entries()){
      const a={...body,yaw,x,z,y:bed+body.height,hunger:1};
      const t=totals[row][j];
      t.attempts++;
      ctx.weather=null;ctx.plantSites=bare;
      if(!broodTarget(a,ctx,Infinity))continue;
      t.bare++;
      ctx.plantSites=plants;
      if(!broodTarget(a,ctx,Infinity))continue;
      t.clear++;
      ctx.weather=sky;
      if(broodTarget(a,ctx,Infinity))t.weather++;
     }
    }
   }
  }
 });
 console.log(seed,nests.length,'scrapes,',visits,'clutch days');
}
console.table(totals.flat());
for(const t of totals.flat())assert.ok(t.bare>=t.clear&&t.clear>=t.weather&&t.weather>0);
for(const t of totals[1])assert.ok(t.bare>t.clear);
