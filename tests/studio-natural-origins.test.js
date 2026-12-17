import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {originError,landingRate,originPresent} from '../src/asset-studio/coastal-origins.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {coastalPropsForTile,wrackSize} from '../src/asset-studio/coastal-props.js';
import {visitRafts} from '../src/asset-studio/shore-sources.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {palmSeedbed} from '../src/asset-studio/hammock-palms.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const beach={naturalOrigins:true,briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true};
const balanced=e=>{
 assert.ok(originError(e.origins)<1e-9);
 for(const [name,value] of Object.entries(residuals(e)))assert.ok(Math.abs(value)<1e-9,name+' '+value);
};
test('two weeks of feeding, loss, drift, stranding and burial balance against the coastal food web',()=>{
 const e=new CoastalEcologySim(beach),s=e.origins;
 for(let i=0;i<14;i++){
  e.step(24);
  balanced(e);
  for(const b of Object.values(s.bed)){
   assert.ok(b.meals>0&&b.deaths>0);
   assert.ok(b.mass>.5*b.opening&&b.mass<2*b.opening);
  }
  assert.equal(s.bed['live-sea-star'].meals,e.molluskBudgets.coquinaClams.catches['live-sea-star']);
  assert.equal(s.rafts.landed,e.shoreBudget.offshore);
  assert.ok(s.rafts.landed>0&&s.rafts.growth>0&&s.rafts.stranded>0);
  for(const p of Object.values(s.drift))assert.ok(p.input>0&&p.settled>0&&p.exported>0);
  assert.equal(s.drift['pen-nacre'].input,s.bed['pen-shell'].deaths);
  assert.equal(s.drift['sand-dollar'].input,s.bed['live-sand-dollar'].deaths);
  assert.equal(s.drift['sea-star'].input,s.bed['live-sea-star'].deaths);
 }
});

test('new deaths cannot instantly appear as weathered finds, and an empty approach cannot strand wrack',()=>{
 const e=new CoastalEcologySim(beach),s=e.origins;
 const rate=onshoreWindMs=>landingRate(s,{onshoreWindMs,waveEnergy:1,tide:{strandingPulse:.6}},.25,10);
 assert.ok(rate(10)>rate(-14));
 s.rafts.offshore=s.rafts.approach=0;
 assert.equal(rate(10),0);
 for(const p of Object.values(s.drift))p.loose=p.fresh=p.settled=p.opening=0;
 e.step(.25);
 assert.equal(s.rafts.landed,0);
 for(const p of Object.values(s.drift))assert.ok(p.loose>0&&p.fresh===0&&p.settled===0);
 e.step(.25);
 for(const p of Object.values(s.drift))assert.ok(p.fresh>0&&p.settled===0);
 e.step(.25);
 for(const p of Object.values(s.drift))assert.ok(p.settled>0);
 const dollar=s.drift['sand-dollar'],prior=dollar.input;
 s.bed['live-sand-dollar'].mass=0;
 e.step(4);
 assert.equal(dollar.input,prior);
 assert.ok(s.rafts.landed>0);
});

test('save and resume preserves the cohorts, and upgrading an older beach does not replay historic losses',()=>{
 const e=new CoastalEcologySim(beach),copy=new CoastalEcologySim(beach);
 e.step(8);
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 e.step(16);copy.step(16);
 assert.deepEqual(copy.origins,e.origins);
 balanced(copy);
 const old=new CoastalEcologySim({...beach,naturalOrigins:false});
 old.step(24);
 assert.equal(old.snapshot().origins,undefined);
 copy.restore(old.snapshot());
 const p=copy.origins.drift['coquina-shell'],alreadyPaid=p.paid;
 assert.ok(alreadyPaid>0);
 assert.equal(p.input,0);
 copy.step(.25);
 assert.equal(p.paid-alreadyPaid,p.input);
 assert.ok(p.input>0&&p.input<alreadyPaid);
 balanced(copy);
});

test('real sampling sites follow source availability and leave handled finds alone',()=>{
 const land=new Wetland(2187,undefined,null,1),e=new CoastalEcologySim(beach);
 const seen=new Map(),visited=new Set(),snapshot=e.snapshot();
 for(let i=0;i<60&&seen.size<9;i++)for(const d of [-44,-21,-60,6,14,245,270]){
  const [tx,tz]=worldAtShore(land,d,(i%2?-i:i)*REED_TILE*.5).map(x=>Math.floor(x/REED_TILE));
  if(visited.has(tx+','+tz))continue;
  visited.add(tx+','+tz);
  const tile=coastalPropsForTile(land,tx,tz,null,true,true,true);
  for(const {materialId:id,anchor:g} of tile.items)if(g?.origin&&wrackSize(g,e)>0)seen.set(id,g);
 }
 assert.deepEqual(e.origins,snapshot.origins);
 for(const id of ['live-sea-star','live-sand-dollar','pen-shell','sea-star','sand-dollar','shell-calc','ribbed-valve','pen-nacre','sargassum-wrack']){
  const g=seen.get(id);
  assert.ok(g,id);
  assert.ok(g.originRank>=0&&g.originRank<32);
  if(id==='sargassum-wrack')e.origins.rafts.stranded=0;
  else{
   assert.ok(e.origins.bed[g.origin]||e.origins.drift[g.origin]);
   e.origins.cover[g.origin]=0;
   assert.equal(originPresent({...g,manual:{}},e),true);
  }
  assert.equal(wrackSize(g,e),0,id);
 }
});

test('the same raft moves with the current across survey windows and disappears if both stocks run out',()=>{
 const land=new Wetland(2187,undefined,null,1),e=new CoastalEcologySim(beach);
 const [x,z]=worldAtShore(land,-39,0);
 function sample(offset){
  const rafts=new Map();
  visitRafts(land,{seaLevel:0,height:()=>0},e,{x:x+offset,y:0,z},60,worldAtShore,p=>rafts.set(p.seed,p));
  return rafts;
 }
 const a=sample(0),b=sample(4);
 assert.ok(a.size>2);
 const id=[...a.keys()].find(k=>b.has(k));
 assert.deepEqual(a.get(id),b.get(id));
 e.step(.25);
 const c=sample(0);
 assert.ok([...a.keys()].some(k=>c.has(k)&&Math.hypot(c.get(k).x-a.get(k).x,c.get(k).z-a.get(k).z)>.01));
 e.origins.rafts.offshore=e.origins.rafts.approach=0;
 assert.equal(sample(0).size,0);
});

test('freshwater hammock recruitment preserves existing stands and establishes both palm families with young',()=>{
 const lib=exampleWorlds.find(x=>x.id==='wetland').create(null,2187);
 const assets=reedFamily(lib,true),original=reedFamily(lib);
 const land=new Wetland(2187,undefined,null,1),seen=new Set(),variants=new Set();
 for(let along=-260;along<260;along+=16)for(let d=76;d<234;d+=15){
  const [tx,tz]=worldAtShore(land,d,along).map(x=>Math.floor(x/REED_TILE));
  if(seen.has(tx+','+tz))continue;
  seen.add(tx+','+tz);
  land.regionalPalms=true;
  const sites=land.crowns(tx,tz,assets);
  const palms=sites.filter(p=>p.origin);
  if(!palms.length)continue;
  const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
  assert.deepEqual(worker.crowns(tx,tz,assets),sites);
  for(const p of palms){
   const env=land.environment(p.x,p.z),needle=p.speciesId==='needle-palm';
   assert.ok(palmSeedbed(env,needle)>0);
   assert.equal(palmSeedbed({...env,salinity:1},needle),0);
   assert.equal(palmSeedbed({...env,waterTable:env.elevation},needle),0);
   assert.ok(sites.some(s=>s.id===(p.parent??p.shelter)));
   variants.add(assets[p.variant].id);
  }
  land.regionalPalms=false;
  assert.deepEqual(land.crowns(tx,tz,original),sites.filter(p=>!p.origin));
 }
 for(const variant of ['needle-palm','needle-palm-young','needle-palm-male','dwarf-palmetto','dwarf-palmetto-young'])
  assert.ok(variants.has('example-'+variant),variant);
});

test('living sources persist through prehistory and 14 days of changing light and oxygen',()=>{
 const {climate}=new Wetland(2187,undefined,null,1);
 const e=new CoastalEcologySim(beach);
 e.reset(2187,climate);
 assert.ok(e.origins.rafts.inland>0);
 assert.equal(e.origins.rafts.landed,0);
 for(let h=0;h<336;h++){
  const hour=climate.solarHour+.5+h;
  e.step(1,{...climate,solarHour:hour%24,dayOfYear:climate.dayOfYear+Math.floor(hour/24)});
  if(h%24===23){
   balanced(e);
   for(const [key,b] of Object.entries(e.origins.bed)){
    assert.ok(b.mass>.5*b.opening,key);
    assert.ok((e.origins.cover[key]??32)>=12,key);
   }
  }
 }
});

test('the wildlife worker and local ecology advance identical source populations',async()=>{
 const {DecisionWorld}=await import('../src/asset-studio/wildlife-decisions.js');
 const {WildlifeState}=await import('../src/asset-studio/wildlife-state.js');
 const {CoastalFaunaSim}=await import('../src/asset-studio/coastal-fauna.js');
 const land=new Wetland(2187),eco=new CoastalEcologySim(beach),sim=new CoastalFaunaSim();
 sim.ecology=eco;sim.spawn(land);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed:2187,climate:land.climate,state});
 const input={dt:1/15,wind:{speed:2,x:1,z:1},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<3;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(world.root.eco.origins,eco.origins);
 }
 assert.ok(eco.origins.rafts.landed>0);
});
