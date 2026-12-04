// Run with node tests/studio-drifter-survey.mjs [seconds per season] [seed] [day].
// No camera, baiting, repositioning or changes to the normal population ranks.
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';

const seconds=Number(process.argv[2]??120),seed=Number(process.argv[3]??2187);
const dt=.08, wind={speed:6.8,heading:65};
const e=new CoastalEcologySim();
e.reset(seed);
for(let year=0;year<2;year++)for(let day=1;day<=365;day++){
 const climate={dayOfYear:day,airTemperature:21-8*Math.cos((day-16)*Math.PI/182.5),solarHour:18};
 for(const solarHour of [6,18])e.step(12,{...climate,solarHour},wind);
 if(year && (process.argv[4]?day===Number(process.argv[4]):[45,173,290,350].includes(day)))survey(climate);
}

function survey(climate){
 const eco=new CoastalEcologySim();
 eco.restore(e.snapshot());
 const land=new Wetland(seed,climate),sea=new WindSea(wind.speed,wind.heading),sim=new CoastalFaunaSim(seed);
 sea.coastal={land};
 sea.seaLevel=eco.tide.tideHeightM;
 sim.bioHours=eco.ecoHours;
 for(let i=0;i<8;i++)sim.spawnSector(i,land,'gulf');
 const all=[...sim.sectorRecords.values()].flatMap(s=>s.visitors??[]).filter(v=>eco.offshore[v.speciesId]);
 const warned=new Set(),stung=new Set(),near=new Set(),overlap=new Set(),fish=new Set();
 let closest=Infinity,afloatSeconds=0,fishCaptures=0;
 const record=eco.recordDrifterCapture.bind(eco);
 eco.recordDrifterCapture=(...args)=>{
  const caught=record(...args);
  if(caught)fishCaptures++;
  return caught;
 };
 for(let i=1;i<=Math.round(seconds/dt);i++){
  eco.advanceRealSeconds(dt,land.climate,wind);
  sea.seaLevel=eco.tide.tideHeightM;
  sea.sampleTime(i*dt);
  sim.step(dt,land,wind,sea,eco);
  const active=all.filter(v=>v.presence>=.05&&v.visibility>0&&v.state==='drifting');
  afloatSeconds+=active.length*dt;
  for(const a of sim.agents){
   if(a.speciesId!=='baitfish'||!a.emerged||a.visibility<=.05)continue;
   fish.add(a);
   if(a.jellyUntil)warned.add(a);
   if(a.stingUntil)stung.add(a);
   for(const v of active){
    const d=(v.x-a.x)**2+(v.z-a.z)**2;
    if(d<1)near.add(a);
    const r2=d+(v.y-a.y)**2;
    if(r2<1)overlap.add(a);
    closest=Math.min(closest,r2);
   }
  }
 }
 console.log({seed,day:climate.dayOfYear,seconds,fish:fish.size,afloatSeconds:Math.round(afloatSeconds),
  withinMetreXZ:near.size,withinMetreXYZ:overlap.size,closest:Math.sqrt(closest),
  warned:warned.size,stung:stung.size,fishCaptures});
}
