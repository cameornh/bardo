import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {mouseHunt,advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {hatchSupply} from '../src/asset-studio/coastal-nurseries.js';
import {broodTarget,raidBrood} from '../src/asset-studio/coastal-reproduction.js';

test('storm sediment persists after reload, limits daylight recovery and settles',()=>{
 const e=world(2187,245);
 advance(e,245,0,6,true);
 advance(e,245,6,6,true);
 const saved=e.snapshot(),copy=world(),clear=world();
 copy.restore(saved);
 delete saved.suspendedBed;
 clear.restore(saved);
 assert.ok(clear.suspendedBed.every(v=>v===0));
 const peak=e.suspendedBed.slice();
 for(const model of [e,copy,clear])advance(model,245,12,6);
 assert.deepEqual(copy.suspendedBed,e.suspendedBed);
 assert.equal(copy.meadowCover,e.meadowCover);
 assert.ok(e.turbidityAt(site,-.5,0)>e.turbidityAt('bay:0',-4,0));
 assert.ok(e.suspendedBed.every((v,i)=>v>0&&v<peak[i]));
 assert.ok(clear.marineBudget.grassGrowth>e.marineBudget.grassGrowth);
 assert.ok(clear.meadowCover>e.meadowCover);
 for(const value of Object.values(residuals(e)))assert.ok(value<1e-8);
});

test('suspended sediment hides distant prey while close catches leave a feeding memory',()=>{
 function encounter(haze,distance){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=world();
  sim.spawnSector(0,land,'gulf');
  const fish=sim.agents.find(a=>a.speciesId==='spotted-seatrout');
  const prey=sim.agents.find(a=>a.speciesId==='baitfish');
  Object.assign(fish,{energy:.3,satiation:.1,hunger:.9,fear:0,rank:0});
  Object.assign(prey,{x:fish.x+distance,z:fish.z,y:fish.y,len:.04,width:.009,rank:.01});
  sim.agents=[fish,prey];
  eco.suspendedBed.fill(haze);
  sim.step(.04,land,null,null,eco);
  return fish;
 }
 assert.equal(encounter(0,3.7).state,'hunting');
 assert.notEqual(encounter(1,3.7).state,'hunting');
 assert.equal(encounter(1,.02).lastCatchGuild,'baitfish');
});

test('baitfish hatch supply responds to shortages at the nursery',()=>{
 for(const food of ['marineOxygen','plankton']){
  const e=world(),fish={speciesId:'baitfish',sectorKey:site};
  assert.ok(hatchSupply(e,fish)>.5);
  changeFood(e,food,site,-1);
  assert.ok(hatchSupply(e,fish)<.01);
  assert.ok(hatchSupply(e,{...fish,sectorKey:'bay:1'})>.5);
 }
});

test('a mouse takes a cricket on a warm night and offsets only mouse demand',()=>{
 assert.equal(mouseHunt(1,26,.1,1),0);
 assert.ok(mouseHunt(155,26,.1,1)>mouseHunt(155,26,.8,1));
 const e=world(2187,155),source='sand-field-cricket.adults';
 const ctx={land:{climate:{solarHour:22,dayOfYear:155,airTemperature:26},height:()=>1},ecology:e,seaLevel:0,foodSector:site,bioHours:1};
 const mouse={kind:'mice',rank:0,x:0,z:0,y:1,bed:1,rest:0,vacantUntil:0,visits:0};
 const cricket={kind:'sand-field-cricket',adult:true,present:true,x:.01,z:0,y:1.01,bed:1};
 const before=localStock(e,source,site);
 stepDuneSites([mouse],.01,ctx,[cricket]);
 assert.equal(cricket.present,false);
 assert.ok(localStock(e,source,site)<before);
 const cell=e.foodPatches[source].cells[site];
 assert.ok(cell.mouseHunts.paid>0);
 assert.equal(cell.hunts?.paid,undefined);
 assert.ok(e.energyFlow.mouseInsects>0);
 advanceDunes(e,.25,{season:{day:155},windSpeed:3,marineLight:0,airTemperature:26,rainRecharge:.8,overwashFlux:0});
 assert.ok(e.energyFlow.replacedFeeding>0);
 assert.ok(Math.abs(e.shoreBalance().litterError)<1e-10);
});

test('gulls raid only exposed eggs in another nest, once per meal',()=>{
 const ecology=world(),gull={speciesId:'laughing-gull',guild:'seabirds',x:0,z:0,hunger:.9,energy:.3,satiation:.1};
 const nest={phase:'eggs',parent:gull,remaining:2,x:0,z:0};
 const ctx={ecology,time:1,seaLevel:0,land:{height:()=>1},nests:[nest]};
 assert.equal(broodTarget(gull,ctx,36),undefined);
 assert.equal(raidBrood(gull,nest,ctx),false);
 nest.parent={...gull,sectorKey:site};
 assert.equal(broodTarget(gull,ctx,36),undefined);
 nest.parent.x=3;
 assert.equal(broodTarget(gull,ctx,36),nest);
 assert.ok(raidBrood(gull,nest,ctx));
 assert.equal(raidBrood(gull,nest,ctx),false);
 assert.equal(nest.remaining,1);
 assert.equal(ecology.energyFlow.eggsTaken,1);
});

import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';

test('dissolved and sediment food pass through distinct consumers and conserve the marine budget',()=>{
 function trial(stocks){
  const e=world();
  Object.assign(e.resources,stocks);
  e.marineBudget=marineBudget(e);
  advancePlankton(e,.25,e.forcing({solarHour:12}),0);
  assert.ok(Math.abs(e.marineBalance())<1e-9);
  return e.resources;
 }
 const control=trial({});
 const rich=trial({dissolvedOrganics:2});
 assert.ok(rich.microbes>control.microbes && rich.marineOxygen<control.marineOxygen);
 const grazed=trial({protozoa:2});
 assert.ok(grazed.microbes<control.microbes && grazed.plankton>control.plankton);
 assert.ok(trial({meiofauna:2}).bedWorms>control.bedWorms);
 assert.equal(trial({marineOxygen:.02,meiofauna:2}).bedWorms,trial({marineOxygen:.02}).bedWorms);
});

test('legacy marine saves split existing food once and preserve the balance',()=>{
 const e=world(),s=e.snapshot();
 for(const k of ['protozoa','meiofauna','dissolvedOrganics']){
  s.marineBudget.opening-=s.resources[k];
  delete s.resources[k];
 }
 e.restore(s);
 assert.ok(Math.abs(e.marineBalance())<1e-9);
 advance(e,1,0,6);
 const saved=e.snapshot();
 e.restore(saved);
 assert.deepEqual(e.resources,saved.resources);
 assert.ok(Math.abs(e.marineBalance())<1e-9);
});
