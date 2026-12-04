import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {gulfTideState,seasonalRegime} from '../src/asset-studio/coastal-climate.js';
import {PATCH_COUNT,localStock} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';

// Stress the occupied stretches, not an island-wide prevalence estimate.
// Keep the same generated residents across visits (ten hours away is
// within the live sector cache's 24-hour lifetime).
const seed=Number(process.env.DUNE_SEED??788),day=200,week=7*24;
const speed=Number(process.env.DUNE_CLOCK??240),hz=Number(process.env.DUNE_HZ??20);
assert.ok([60,120,240].includes(speed)&&[20,40].includes(hz));
const frames=360*hz/speed; // six biological minutes per food update
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

function arm(mode,initial,records,noSnakes=false){
 const ecology=new CoastalEcologySim();
 ecology.restore(initial);
 ecology.liveCalendar=true;
 if(noSnakes){
  ecology.dunes.snakes=0;
  ecology.startShoreBudget();
 }
 const sectors=new Map();
 for(const [key,record] of records){
  const {duneSites,callSites}=structuredClone({duneSites:record.duneSites,callSites:record.callSites});
  sectors.set(key,{duneSites,callSites,snake:duneSites.find(a=>a.kind==='snakes'),
   mice:duneSites.filter(a=>a.kind==='mice'),taken:0,offset:0,observed:0,captures:0});
 }
 // Attribute the pooled remainder to each as-yet untracked sector too.
 const diets={mice:{source:'dune.seeds'},mouseCricket:{source:'sand-field-cricket.adults'}};
 for(const d of Object.values(diets))Object.assign(d,{explicit:new Set(),local:0,regional:0,offset:0});
 const explicit=new Set();
 let regional=0;
 ecology.onDuneFeeding=(kind,key,share,taken,offset)=>{
  const d=diets[kind];
  if(d){
   d.regional+=taken;
   if(key===null){
    d.local+=taken*(sectors.size-d.explicit.size)/(share*PATCH_COUNT);
    d.explicit.clear();
   }else if(sectors.has(key)){
    d.explicit.add(key);
    d.local+=taken;
    d.offset+=offset;
   }
  }
  if(kind!=='snakes')return;
  regional+=taken;
  if(key===null){
   for(const [k,s] of sectors)if(!explicit.has(k))s.taken+=taken/(share*PATCH_COUNT);
   explicit.clear();
  }else if(sectors.has(key)){
   explicit.add(key);
   const s=sectors.get(key);
   s.taken+=taken;
   s.offset+=offset;
   assert.ok(s.offset<=s.observed+1e-14);
  }else assert.equal(offset,0);
 };
 const vacancies=new Map();
 const stats={mode,pursuits:0,mouseHours:0,captures:0,repeat:0};
 function visible(ctx){
  ctx.ecology=ecology;
  for(const [key,s] of sectors){
   ctx.foodSector=key;
   const {snake,mice,duneSites,callSites}=s;
   const pursuing=snake.present&&snake.state==='stalking';
   const before=ecology.energyFlow.snakeMeals;
   stepInsects(callSites,1/hz,ctx);
   stepDuneSites(duneSites,1/hz,ctx,callSites);
   if(!pursuing&&snake.present&&snake.state==='stalking')stats.pursuits++;
   const eaten=ecology.energyFlow.snakeMeals-before;
   let caught=0;
   for(const m of mice){
    if(m.present)assert.ok(ctx.bioHours>=m.vacantUntil);
    if(m.present&&snake.present)stats.mouseHours+=1/(10*frames);
    if(m.vacantUntil>(vacancies.get(m)??0)){
     assert.ok(ctx.bioHours>=(vacancies.get(m)??0));
     close(m.vacantUntil,ctx.bioHours+6);
     vacancies.set(m,m.vacantUntil);
     caught++;
    }
   }
   assert.equal(caught,Number(eaten>0));
   if(eaten>0){
    if(s.captures>0)stats.repeat++;
    s.captures++;
    stats.captures++;
    s.observed+=eaten;
   }
  }
 }
 function report(){
  let observed=0,taken=0,offset=0,overBudget=0;
  for(const s of sectors.values()){
   observed+=s.observed;taken+=s.taken;offset+=s.offset;
   // Even unlimited carryover within this period could not substitute
   // the excess in this sector. Never pool a surplus with its neighbours.
   if(s.observed>s.taken+s.offset+1e-14)overBudget++;
  }
  close(regional,ecology.duneBudgets.snakes.background['dune.mice']??0);
  close(observed,ecology.duneBudgets.snakes.observed['dune.mice']??0);
  close(observed,ecology.duneBudgets.mice.predators.snakes??0);
  for(const name of ['mice','snakes'])close(ecology.duneBalance(name),0);
  const intake={};
  for(const d of Object.values(diets)){
   const b=ecology.duneBudgets.mice;
   const eaten=b.observed[d.source]??0; // Only the selected stretches have visible meals.
   close(d.regional,b.background[d.source]??0);
   assert.ok(d.offset<=eaten+1e-14);
   intake[d.source]={total:d.local+eaten,observed:eaten,offset:d.offset};
  }
  const stock=name=>Array.from(sectors.keys()).reduce((sum,key)=>sum+localStock(ecology,'dune.'+name,key),0)/sectors.size;
  return {total:observed+taken,observed,offset,overBudget,intake,mice:stock('mice'),snakes:stock('snakes')};
 }
 return {stats,ecology,visible,report};
}

test('a week of resident and intermittent coachwhip hunts followed by three days away',t=>{
 const temperature=(d,h)=>seasonalRegime(d).meanAirTempC-2.2*Math.cos((h-2.5)*Math.PI/12);
 const land=new Wetland(seed,{dayOfYear:day,solarHour:5,airTemperature:temperature(day,5)});
 const c=land.climate,source=new CoastalEcologySim(),sim=new CoastalFaunaSim(seed);
 source.reset(seed,c);
 for(let i=-7;i<=7;i++)sim.spawnSector(i,land,'gulf');
 const records=[...sim.sectorRecords].filter(([,s])=>s.duneSites.some(a=>a.kind==='snakes'&&a.rank<source.dunes.snakes*1.5));
 assert.ok(records.length>=2);
 const initial=source.snapshot();
 const arms=['unloaded','visits','resident'].map(mode=>arm(mode,initial,records));
 // Paired removal holds both visible and background predation at exactly zero.
 const pair=process.env.DUNE_DIET==='1'?[arm('unloaded',initial,records,true),arm('resident',initial,records,true)]:[];
 const all=arms.concat(pair);
 const ctx={land,windSpeed:c.prevailingWindSpeed,stimuli:{}};
 for(let tick=0;tick<(week+72)*10;tick++){
  const absolute=5+tick/10,hour=absolute%24;
  c.dayOfYear=day+Math.floor(absolute/24);
  const visiting=(hour>=5&&hour<7)||(hour>=17&&hour<19);
  if(tick<week*10)for(let j=0;j<frames;j++){
   c.solarHour=hour+(j+.5)/(10*frames);
   c.airTemperature=temperature(c.dayOfYear,c.solarHour);
   ctx.bioHours=(tick+j/frames)/10;
   ctx.time=(tick*frames+j)/hz;
   ctx.seaLevel=gulfTideState(c).effectiveDatumM;
   if(visiting)arms[1].visible(ctx);
   arms[2].visible(ctx);
   pair[1]?.visible(ctx);
  }
  c.solarHour=hour+.05;
  c.airTemperature=temperature(c.dayOfYear,c.solarHour);
  for(const a of all)a.ecology.step(.1,c);
  const away=(tick+1)/10-week;
  if(![0,48,72].includes(away))continue;
  for(const group of [arms,pair]){
   if(!group.length)continue;
   const base=group[0].report(),live=group.at(-1).report();
   if(group===pair){
    assert.equal(base.total+live.total+base.snakes+live.snakes,0);
   }
   const ratios={};
   for(const source in base.intake){
    const d=live.intake[source];
    const ratio=d.total/base.intake[source].total;
    ratios[source]={ratio,visible:d.observed,replaced:d.observed?d.offset/d.observed:null};
    if(seed===788){
     assert.ok(d.observed>0&&Math.abs(ratio-1)<.02,source+' intake changed with residency');
     if(away>=48)close(d.offset,d.observed);
    }
   }
   if(seed===788)assert.ok(Math.abs(live.mice/base.mice-1)<.01);
   t.diagnostic(JSON.stringify({away,noSnakes:group===pair,mice:live.mice/base.mice,snakes:base.snakes?live.snakes/base.snakes:null,...ratios}));
  }
  const control=arms[0].report().total;
  assert.ok(control>0);
  for(const a of arms){
   const r=a.report(),s=a.stats;
   if(!away){
    s.weekOverBudget=r.overBudget;
    s.weekGap=r.total-control;
    s.weekRatio=r.total/control;
    s.pursuitsPerMouseHour=s.mouseHours?s.pursuits/s.mouseHours:0;
    if(s.mode==='unloaded')assert.equal(s.captures,0);
    else assert.ok(s.captures>0&&s.mouseHours>0&&s.pursuits>0);
   }else if(away===48){
    for(const cell of Object.values(a.ecology.foodPatches['dune.mice']?.cells??{}))assert.ok(!cell.paid);
    s.afterOverBudget=r.overBudget;
    s.remainingGap=s.weekGap?(r.total-control)/s.weekGap:0;
    s.afterRatio=r.total/control;
    s.replaced=r.observed?r.offset/r.observed:0;
    // In the sustained summer benchmark, a final catch can still be
    // outstanding on day seven. Give it its full two days to clear.
    if(seed===788&&s.mode!=='unloaded'){
     assert.ok(s.repeat>0);
     assert.ok(Math.abs(s.weekRatio-1)<.15,'excess weekly predation');
     assert.ok(Math.abs(s.afterRatio-1)<.02,'persistent observer bias');
     assert.ok(s.replaced>.95,'repeat meals outran local demand');
    }
    a.after=r;
   }else{
    close(r.offset,a.after.offset);
    s.nextDayRatio=(r.total-a.after.total)/(control-arms[0].after.total);
    assert.ok(Math.abs(s.nextDayRatio-1)<.1);
    t.diagnostic(JSON.stringify({seed,speed,hz,sectors:records.length,...s}));
   }
  }
 }
});
