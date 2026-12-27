// Run from the root of the revision to measure. Each probe uses a new
// world with no player edits and no renderer. Record observations rather
// than asserting the old, incorrect initial values in a regression test.
import {pathToFileURL} from 'node:url';
const model=file=>import(pathToFileURL(process.cwd()+'/src/asset-studio/'+file+'.js'));
const {Wetland}=await model('wetland');
const {WindSand}=await model('wind-sand');
const {WindSea}=await model('ocean');
const {CoastalWeatherSim}=await model('coastal-weather');
const {CoastalEcologySim}=await model('coastal-ecology');
const {DEFAULT_COASTAL_CLIMATE:base,gulfTideState}=await model('coastal-climate');
const seed=2187;
const n=x=>Number(x.toFixed(4));
function range(a){return [Math.min(...a),Math.max(...a)].map(n);}
for(const speed of [0,22]){
 const c={...base,prevailingWindSpeed:speed},land=new Wetland(seed,c,null,1,1.65);
 const wind={speed,heading:c.prevailingWindHeading};
 // A dry level plot with the same preconditioned bed as the beach.
 land.height=()=>2;
 land.shoreDistance=()=>50;
 const sand=new WindSand(land);
 const material={density:1600,moisture:.01,friction:.65,cohesion:0,adhesion:0};
 sand.prepareCoast(material);
 const sea=new WindSea(speed,wind.heading);
 sea.coastal={land:{seed,shoreDistance:()=>-100}};
 sea.seaLevel=gulfTideState(c).effectiveDatumM;
 sea.sampleTime(0);
 const measures=()=>[sand.grains.length,sea.crests.length,sea.whitewater.particles.length];
 const opening=measures(),samples=[];
 for(let i=1;i<=600;i++){
  sand.advance(1/60,wind,material);
  sea.advance(1/60);
  if(i>300)samples.push(measures());
 }
 console.log('wind m/s',speed,'grains, crests, whitewater',opening,'5–10 s',opening.map((_,i)=>range(samples.map(r=>r[i]))));
}
for(const showerMmHr of [0,30]){
 const c={...base,showerMmHr,airTemperature:12,prevailingWindSpeed:2},clouds=new CoastalWeatherSim(seed,{evolvingClouds:true,electricity:true});
 const read=()=>[clouds.surfaceWetness,clouds.fuelWetness].map(n);
 clouds.step(.1,c);
 const opening=read();
 for(let i=1;i<600;i++)clouds.step(.1,c);
 const minute=read();
 for(let i=0;i<600;i++)clouds.step(.1,c);
 console.log('steady rain mm/h',showerMmHr,'bed and fuel, 0.1 s / 60 s / 120 s',opening,minute,read());
}
const c={...base,lunarHours:(base.dayOfYear-1)*24+base.solarHour};
function ecosystem(climate){
 const e=new CoastalEcologySim({briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true});
 e.reset(seed,climate);
 return e;
}
for(const clock of [base,c]){
 const e=ecosystem(clock);
 const datum=n(e.tide.effectiveDatumM);
 e.liveCalendar=true;
 e.step(.001,clock);
 console.log('explicit lunar time',!!clock.lunarHours,'datum m, initial / first tick / requested',datum,n(e.tide.effectiveDatumM),n(gulfTideState(clock).effectiveDatumM));
}
for(const precipitation of [.3,base.precipitation]){
 const climate={...c,precipitation},e=ecosystem(climate);
 e.liveCalendar=true;
 // Repeat the same solar day, tidal phase and weather. Compare at the
 // original hour to separate relaxation from changed seasons or daylight.
 const measure=()=>[e.cycles.freshwaterLens,e.cycles.soilSalinity,e.succession.cover.pioneer,e.succession.cover.scrub,
  e.cycles.seagrassHealth,e.resources.epiphytes,e.resources.bedWorms,e.guilds.hermitCrabs].map(n);
 const initial=measure(),later=[];
 const yesterday={...climate,dayOfYear:climate.dayOfYear-1,lunarHours:climate.lunarHours-24};
 for(let d=0;d<60;d++){
  e.step(24,yesterday,null,null,{dated:true});
  if(Math.abs(e.tide.effectiveDatumM-gulfTideState(climate).effectiveDatumM)>1e-6)throw Error('Phase mismatch');
  if(d>=30)later.push(measure());
 }
 console.log('annual precipitation m',precipitation,'first / days 31–60',initial,initial.map((_,i)=>range(later.map(r=>r[i]))));
}
