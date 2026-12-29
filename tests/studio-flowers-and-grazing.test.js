import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,duneMeal,groundSpace} from '../src/asset-studio/coastal-dunes.js';
import {nestResiduals} from '../src/asset-studio/coastal-nest-audit.js';
import {localStock,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {stepSweatBees,beePose,drawSweatBees} from '../src/asset-studio/sweat-bee.js';
import {stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {seedMullet,grazeBed,shoalIntent} from '../src/asset-studio/striped-mullet.js';
import {advanceMigration,passageError} from '../src/asset-studio/coastal-migration.js';
import {gulfPassages} from '../src/asset-studio/gulf-cohorts.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {fishHead,drawCoastalFish} from '../src/asset-studio/fish-form.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';

const site='gulf:0',fish='striped-mullet',route=gulfPassages[fish],adult='groundNest.sweatBees';
const summer={season:{day:155},waterTempC:26,windSpeed:2,marineLight:.8,airTemperature:26,rainRecharge:.55,overwashFlux:0,tide:{effectiveDatumM:0}};
const winter={...summer,season:{day:2},waterTempC:12};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const json=x=>JSON.parse(JSON.stringify(x));
function live(saved){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(2187,{dayOfYear:155,airTemperature:27});
 if(saved)e.restore(json(saved.snapshot()));
 return e;
}
const ctx=(ecology,seaLevel=-1)=>({ecology,time:0,seaLevel,bioHours:0,foodSector:site,windSpeed:1,
 land:{height:()=>0,climate:{dayOfYear:155}},habitatTravel:true,stimuli:{player:null,senseThreat:()=>null}});
function run(c,a,step,n){
 for(let i=0;i<n;i++){c.time+=1/60;step([a],1/60,c);}
}
// A closed dune run has no root supply. Count young, free and stored
// seeds, prey, exported litter and respiration in the same tissue units.
function totalDuneStock(e){
 const d=e.dunes;
 const weights={nectar:.004,fruit:.02,seeds:.03,bees:.004,sweatBees:.004*(8/13)**3,mice:.015,spiders:.003,snakes:.005};
 const stock=Object.entries(d).reduce((sum,[name,n])=>sum+n*weights[name]+e.duneBudgets[name].respiration,0);
 return stock+e.cycles.duneFloraVigor+e.cycles.detritusPool+e.guilds.racerunners+
  e.insects['sand-field-cricket'].adults*.025+e.energyFlow.stageExported;
}
function checkNest(e){
 for(const name of ['sweatBees','bees']){
  for(const d of Object.values(nestResiduals(e,name)))close(d);
  close(e.duneBalance(name));
 }
 close(e.duneBalance('nectar'));
}
test('pollinators share nectar once, with independent credits and ground nest space',()=>{
 const e=live();
 assert.equal(new CoastalEcologySim().groundNest,undefined);
 const sand={pioneer:.12,foredune:.2,scrub:.1,burial:0,seedMoisture:.15};
 assert.ok(groundSpace(sand,1)>0);
 for(const changed of [{...sand,burial:2},{...sand,scrub:.68}])close(groundSpace(changed,1));
 close(groundSpace(sand,0));
 trackHabitat(e,adult,site);
 const before=e.dunes.nectar,opening=totalDuneStock(e);
 for(const name of ['sweatBees','bees']){
  assert.ok(duneMeal(e,site,name,155)>0);
  close(duneMeal(e,site,name,155));
 }
 assert.ok(before>e.dunes.nectar&&e.dunes.fruit>0);
 checkNest(e);
 const copy=live(e);
 for(const world of [e,copy]){
  for(let i=0;i<36;i++)advanceDunes(world,6,summer);
  checkNest(world);close(totalDuneStock(world),opening);
  assert.ok(world.groundNest.provisions>0&&world.groundNest.pupae>0);
 }
 assert.deepEqual(e.groundNest,copy.groundNest);
 const dry=live(e),flood=live(e);
 for(let i=0;i<8;i++){
  advanceDunes(dry,6,summer);advanceDunes(flood,6,{...summer,tide:{effectiveDatumM:6},overwashFlux:1});
 }
 assert.ok(flood.groundNest.provisions<dry.groundNest.provisions);
 checkNest(flood);close(totalDuneStock(flood),opening);
});

test('existing beaches retain local histories when the new cohorts first become available',()=>{
 const e=live(),state=json(e.snapshot());
 delete state.groundNest;delete state.dunes.sweatBees;delete state.duneBudgets.sweatBees;
 delete state.migration[fish];
 const old=live();
 old.restore(state);
 assert.deepEqual(json(old.beeNest),state.beeNest);
 assert.deepEqual(json(old.migration['atlantic-croaker']),state.migration['atlantic-croaker']);
 assert.ok(old.migration[fish].shelf&&old.dunes.sweatBees>0);
 checkNest(old);
 const again=live(old);
 assert.deepEqual(json(again.groundNest),json(old.groundNest));
 assert.deepEqual(json(again.migration[fish]),json(old.migration[fish]));
});

function bloom(){
 const c=ctx(live()),id='flower',speciesId='dune-sunflower';
 const p={id,x:.23,y:0,z:.12,yaw:0,variant:0,size:1,speciesId};
 const part={id:'stem',segments:[{a:{x:0,y:.26,z:0},r:.013,season:plantWindow(speciesId,'bloom-')}]};
 c.plantAssets=[{speciesId,screen:{guild:'foredune',parts:[part]}}];
 const a={id:'bee',kind:'sweat-bee',x:0,y:.00224,z:0,bed:0,homeX:0,homeZ:0,yaw:0,size:.008,
  flowers:[p],phase:0,rank:0,visits:0,vacantUntil:0};
 return {a,c};
}

test('feeding requires a live open blossom, local adult, calm air and mouth contact',()=>{
 const {a,c}=bloom();
 const nectar=()=>localStock(c.ecology,'dune.nectar',site),before=nectar();
 run(c,a,stepSweatBees,5);
 close(before,nectar());
 assert.ok(a.attention?.id==='flower'&&a.y>.00224&&a.yaw>0&&a.yaw<.5);
 for(let i=0;i<215&&!a.visits;i++)run(c,a,stepSweatBees,1);
 assert.equal(a.visits,1);assert.ok(nectar()<before);
 const [x,y,z]=beePose(a).tip,p=a.blossom;
 assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.19*a.size);
 assert.ok(envelope(a,dimensions(a),c.land).length>=15);
 const copy=json(a),other={...c,ecology:live(c.ecology)};
 for(const z of [0,5,50])drawSweatBees([a],{x,y,z},8,[],()=>null);
 run(c,a,stepSweatBees,60);run(other,copy,stepSweatBees,60);
 assert.deepEqual(json(a),json(copy));
 checkNest(c.ecology);
 for(const change of [c=>c.windSpeed=14,c=>c.land.climate.dayOfYear=2,c=>c.land.climate.solarHour=22,
  c=>c.marshStand={active:new Map([['flower',{records:[{part:{id:'stem'},sawn:true}]}]])},
  c=>c.ecology.groundNest.sweatBees=0]){
  const {a,c}=bloom();change(c);run(c,a,stepSweatBees,255);assert.equal(a.visits,0);
 }
});

function swimmer(){
 const [a]=seedMullet({height:()=>-1},()=>[.4,.4],0,()=>.38);
 return Object.assign(a,{rank:0,bed:0,y:.32,surface:1});
}

test('a school follows bottom food through the warm passage and disperses in winter',()=>{
 const e=live(),bare=live();
 assert.ok(!new CoastalEcologySim().migration[fish]);
 const c=e.migration[fish];
 for(const k of [route.prey,route.benthos.prey])bare.resources[k]=.02;
 for(let i=0;i<=route.gap;i++)for(const w of [e,bare])advanceMigration(w,1,winter);
 close(c.mass);
 for(const w of [e,bare])advanceMigration(w,1,summer);
 assert.ok(c.mass>0);close(bare.migration[fish].mass);
 const a=swimmer(),b={...a,x:a.x+.11,presence:1};
 const solo=shoalIntent(a,[a]);
 assert.ok(shoalIntent(a,[a,b]).x<solo.x);
 b.carried=true;
 assert.deepEqual(shoalIntent(a,[a,b]),solo);
 advanceMigration(e,1,winter);close(c.mass);close(passageError(e));
});

test('the head has to reach wet sediment before a grazing stroke can pay for either food',()=>{
 const e=live(),c=ctx(e,1),a=swimmer();
 advanceMigration(e,1,summer);
 close(grazeBed(a,c));
 const bed=e.migration[fish].bed.rows;
 for(let i=0;i<360&&!bed.bedDiatoms.observed;i++)run(c,a,stepGulfHunters,1);
 assert.ok(bed.bedDiatoms.observed>0&&bed.sedimentFood.observed>0);
 const {lip}=fishHead(a);
 assert.ok(lip.y<=2*a.size*route.grazing.reach&&a.pitch>.12);
 for(const change of [{y:a.y+.2},{pitch:0},{surface:0}])close(grazeBed({...a,...change},c));
 close(grazeBed(a,{...c,sea:{height:()=>-.03}}));
 close(passageError(e));
 const copy=json(a),other={...c,ecology:live(e)};
 for(const d of [.1,6,28])drawCoastalFish([],a,2*a.size,1,d,()=>null);
 run(c,a,stepGulfHunters,30);run(other,copy,stepGulfHunters,30);
 assert.deepEqual(json(a),json(copy));
 const drift=json(a);
 run({...c,sea:{flow:()=>({x:0,z:.31})}},drift,stepGulfHunters,65);
 run(c,a,stepGulfHunters,65);
 assert.ok(drift.z>a.z+.02);
 advanceMigration(e,1,summer);close(passageError(e));
});

test('a generated beach opens mid-flight and mid-school and keeps individual histories through travel',t=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 const assets=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,seed),true);
 const e=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true,briefSquid:true,sketchWildlife:true,shoreGels:true});
 const weather=new CoastalWeatherSim(seed),c=land.climate;
 // This stretch is between shoals on day 155. Day 159 samples
 // an active offshore visit in the same early summer flowering window.
 c.dayOfYear=159;c.solarHour=12;weather.reset(seed,'steady',c);
 establishEcology(e,seed,c,null,weather);
 const sim=new CoastalFaunaSim(seed),placed=[];
 Object.assign(sim,{land,ecology:e,habitatTravel:true,smallBedWildlife:true,marshAssets:assets,marshPlaced:placed,
  marshCrowns:(i,j,h=land)=>plantedCrowns(h,i,j,assets,placed)});
 const nectar=e.dunes.nectar,film=e.resources.bedDiatoms;
 for(let i=-2;i<=2;i++)sim.spawnSector(i,land,'gulf');
 close(e.dunes.nectar,nectar);close(e.resources.bedDiatoms,film);
 const surveys=[...sim.sectorRecords.values()];
 const bees=surveys.flatMap(r=>r.sweatBees),fish=surveys.flatMap(r=>r.mullet);
 const visible=bees.filter(a=>a.present&&a.blossom),school=fish.filter(a=>a.presence>.5);
 t.diagnostic([bees.length,visible.length,fish.length,school.length].join(', '));
 assert.ok(visible.some(a=>a.y>a.bed+.03&&a.buzz.amplitude>0));
 assert.ok(school.length>=2&&school.every(a=>a.fishSpine?.driven&&a.y>a.bed&&a.y<a.surface));
 const active={...ctx(e,c.seaLevelOffset),land,plantAssets:assets,placedPlants:placed,windSpeed:c.prevailingWindSpeed};
 const opening=e.migration['striped-mullet'].meals;
 for(let i=1;i<=180;i++){
  active.time=sim.time=i/60;
  for(const [key,r] of sim.sectorRecords){
   active.foodSector=key;
   stepSweatBees(r.sweatBees,1/60,active);
   stepGulfHunters(r.mullet,1/60,active);
  }
 }
 assert.ok(bees.some(a=>a.visits>0));
 assert.ok(e.migration['striped-mullet'].meals>opening);
 t.diagnostic('Paid visits '+bees.reduce((n,a)=>n+a.visits,0)+', bed food '+(e.migration['striped-mullet'].meals-opening));
 const groups=['sweatBees','mullet'];
 const ids=[...bees,...fish].map(a=>a.id);
 assert.equal(new Set(ids).size,ids.length);
 const snapshot=json(sim.populationSnapshot());
 const before=json([...sim.sectorRecords].map(([key,r])=>[key,r.sweatBees,r.mullet]));
 sim.restorePopulation(snapshot,land,e);
 for(const [key,oldBees,oldMullet] of before){
  const current=sim.sectorRecords.get(key);
  const saved={hour:0,sweatBees:oldBees,mullet:oldMullet};
  for(const g of groups)assert.deepEqual(json(current[g]),saved[g]);
  archiveSites(saved,land,0,sim.time);
  sim.time+=30;
  for(const g of groups){
   for(const a of saved[g])assert.ok(!a.buzz&&!a.fishSpine&&!('x' in a));
   const back=returnSites(sim,land,key,saved,g,0);
   assert.deepEqual(back.map(a=>a.id),current[g].map(a=>a.id));
   if(g==='mullet'&&back.length)assert.notEqual(back[0].route,current[g][0].route);
   assert.ok(back.every(a=>Number.isFinite(a.x+a.y+a.z)));
  }
 }
});
