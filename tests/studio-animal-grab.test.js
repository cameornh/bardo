import {stepSwimmer} from '../src/asset-studio/raft-motion.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import test from 'node:test';
import {stepRaccoons} from '../src/asset-studio/woodland-visitor.js';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {stepDuneWings} from '../src/asset-studio/dune-wings.js';
import {stepBuckeyes} from '../src/asset-studio/buckeye.js';
import {beatWings,stepSweatBees} from '../src/asset-studio/sweat-bee.js';
import {stepBackswimmers} from '../src/asset-studio/backswimmer.js';
import {swimArrow} from '../src/asset-studio/arrow-shrimp.js';
import {springtails,carrionBeetles} from '../src/asset-studio/strand-scavengers.js';
import {stepRoves} from '../src/asset-studio/rove-beetle.js';
import {stepEarwigs} from '../src/asset-studio/beach-earwig.js';
import {stepBank} from '../src/asset-studio/bank-visitors.js';
import {stepIsopods} from '../src/asset-studio/wrack-isopod.js';
import {stepDarklings} from '../src/asset-studio/beach-darkling.js';
import {stepGrasshoppers} from '../src/asset-studio/seaside-grasshopper.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {StimulusField} from '../src/asset-studio/coastal-ai.js';
import {alertNeighbors,watchHandler,rememberHand,alertSculpts,releasedSculpt,watchSculpts} from '../src/asset-studio/island-shore/handling-memory.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {stepBottomSites} from '../src/asset-studio/shallow-visitors.js';
import {stepTeal} from '../src/asset-studio/blue-winged-teal.js';
import {stepMockingbirds} from '../src/asset-studio/mockingbird.js';
import {stepTreefrogs} from '../src/asset-studio/green-treefrog.js';
import {stepAnoles} from '../src/asset-studio/green-anole.js';
import {stepBlueberryBees} from '../src/asset-studio/blueberry-bee.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {stepSandWasps} from '../src/asset-studio/sand-wasp.js';
import {stepPondhawks} from '../src/asset-studio/pondhawk.js';
import {stepStriders} from '../src/asset-studio/water-strider.js';
import {vaultRows} from '../src/asset-studio/sketch-fauna/vault.js';
import {findVault,REGIONAL_FAUNA,CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepVisitors,stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {groups} from '../src/asset-studio/island-shore/animal-contact.js';
import {stepEscape,startEscape,advanceSculpts,watchLanding} from '../src/asset-studio/island-shore/release-response.js';
import {stepShoreFly} from '../src/asset-studio/shore-fly.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {physicalGrip,advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {heldMass} from '../src/asset-studio/sound-work.js';

function view(sim){
 return Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
}
function grab(fauna,point){
 assert.equal(fauna.beginGrab(point,.08),1);
 const mass=heldMass(null,null,{fauna},1000);
 assert.ok(Number.isFinite(mass)&&mass>0);
 const grip={mass},release=struggle(grip,fauna.hand);
 return {mass,step(p){
  const force=new Vector3(60,9.81,0);
  grip.struggle(force,{velocity:new Vector3()},1/60);
  fauna.moveGrab(p);
  return force;
 },drop(){release();fauna.endGrab();}};
}

test('live hand carries the entire articulated pose and releases each mobile shoreline form',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187),forms=new Map();
 sim.spectralWildlife=true;
 for(let i=-12;i<12;i++)for(const band of ['gulf','bay']){
  sim.spawnSector(i,land,band);
  const sector=sim.sectorRecords.get(band+':'+i);
  for(const group of groups)for(const a of sector?.[group]??[])forms.set(a.kind??a.speciesId,{a,group});
 }
 for(const a of sim.agents)forms.set(a.speciesId,{a});
 for(const {id} of REGIONAL_FAUNA)assert.ok(forms.has(id),id);
 // Include live-only residents that share an existing shore guild.
 // Keep the original survey and all of its subjects for comparison.
 const live=new CoastalFaunaSim(2187);
 live.smallBedWildlife=live.sketchWildlife=true;
 live.spawnSector(0,land,'gulf');
 for(const a of live.agents)if(a.hermit&&!forms.has(a.speciesId))forms.set(a.speciesId,{a});
 // Fixed residents use a cement bond and withdrawal, exercised separately
 // below. Check for a living body before counting a form as covered.
 live.habitatTravel=true;
 live.spawnSector(1,land,'gulf');
 live.ecology=new CoastalEcologySim({naturalOrigins:true});
 live.ecology.reset(land.seed,land.climate);
 for(let i=2;i<6;i++){
  live.spawnSector(i,land,'gulf');
  for(const a of live.sectorRecords.get('gulf:'+i).raftAnimals)forms.set(a.speciesId,{a,group:'raftAnimals'});
 }
 // The foredune grazer and the bottom-feeding visitor require both
 // live origins and barrier food stocks. Leave the older surveys intact.
 const coastal=new CoastalFaunaSim(2187);
 coastal.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 coastal.ecology.reset(land.seed,{...land.climate,dayOfYear:200});
 coastal.habitatTravel=coastal.articulatedBirds=true;
 coastal.spawnSector(0,land,'gulf');
 const snowy=coastal.agents.find(a=>a.speciesId==='snowy-plover'&&a.lifeStage==='adult');
 assert.ok(snowy);
 forms.set(snowy.speciesId,{a:snowy});
 for(const group of ['darklings','grasshoppers','croakers','spots','gulfFlounders','bluefish','raccoons','mullet','menhaden','sweatBees','buckeyes']){
  const a=coastal.sectorRecords.get('gulf:0')[group][0];
  forms.set(a.kind??a.speciesId,{a,group});
 }
 const hopper=coastal.sectorRecords.get('gulf:0').grasshoppers.find(a=>a.kind==='american-bird-grasshopper'&&a.adult);
 assert.ok(hopper);
 forms.set(hopper.kind,{a:hopper,group:'grasshoppers'});
 const mockingbird=coastal.sectorRecords.get('gulf:0').mockingbirds.find(a=>a.present);
 assert.ok(mockingbird);
 forms.set(mockingbird.kind,{a:mockingbird,group:'mockingbirds'});
 const anole=coastal.sectorRecords.get('gulf:0').anoles.find(a=>a.present);
 assert.ok(anole);
 forms.set(anole.kind,{a:anole,group:'anoles'});
 const wasp=coastal.sectorRecords.get('gulf:0').sandWasps.find(a=>a.present);
 assert.ok(wasp);
 forms.set(wasp.kind,{a:wasp,group:'sandWasps'});
 coastal.spawnSector(4,land,'gulf');
 for(const group of ['springtails','carrionBeetles']){
  const a=coastal.sectorRecords.get('gulf:4')[group].find(a=>a.present);
  assert.ok(a,group);
  forms.set(a.kind,{a,group});
 }
 const strand=new Wetland(2187,{...land.climate,dayOfYear:200,solarHour:0},null,1,initialRunup);
 const nightShore=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,ecology:coastal.ecology});
 nightShore.spawnSector(0,strand,'gulf');
 const isopod=nightShore.sectorRecords.get('gulf:0').isopods.find(a=>a.present);
 assert.ok(isopod);
 forms.set(isopod.kind,{a:isopod,group:'isopods'});
 nightShore.spawnSector(4,strand,'gulf');
 const rove=nightShore.sectorRecords.get('gulf:4').roveBeetles.find(a=>a.present);
 assert.ok(rove);
 forms.set(rove.kind,{a:rove,group:'roveBeetles'});
 const earwig=nightShore.sectorRecords.get('gulf:4').earwigs.find(a=>a.present);
 assert.ok(earwig);
 forms.set(earwig.kind,{a:earwig,group:'earwigs'});
 // Include the spring flight and freshwater hunters in the guide-wide
 // carry test alongside their dedicated travel and contact tests.
 const morning=new Wetland(2187,undefined,null,1,initialRunup);
 Object.assign(morning.climate,{dayOfYear:115,solarHour:8.2,airTemperature:24});
 const miners=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,land:morning,
  ecology:new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true})});
 const spring=new Wetland(2187,{...land.climate,dayOfYear:78},null,1,initialRunup);
 const flowers=exampleWorlds.find(w=>w.id==='wetland').create(null,2187,{live:true});
 const early=new CoastalFaunaSim(2187);
 early.habitatTravel=true;
 early.marshAssets=reedFamily(flowers,true);
 miners.marshAssets=early.marshAssets;
 miners.ecology.reset(2187,morning.climate);
 miners.spawnSector(1,morning,'gulf');
 const miner=miners.sectorRecords.get('gulf:1').miningBees.find(a=>a.present);
 assert.ok(miner);
 forms.set(miner.kind,{a:miner,group:'miningBees'});
 const swimmer=coastal.sectorRecords.get('gulf:0').backswimmers.find(a=>a.present);
 assert.ok(swimmer);
 forms.set(swimmer.kind,{a:swimmer,group:'backswimmers'});
 for(const a of coastal.sectorRecords.get('gulf:0').pondHunters)if(a.present)forms.set(a.kind,{a,group:'pondHunters'});
 early.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 early.ecology.reset(spring.seed,spring.climate);
 early.spawnSector(0,spring,'gulf');
 const winter=new Wetland(2187,{...land.climate,dayOfYear:21,solarHour:1},null,1,initialRunup);
 const bayVisitors=new CoastalFaunaSim(2187);
 bayVisitors.smallBedWildlife=bayVisitors.habitatTravel=bayVisitors.articulatedBirds=true;
 bayVisitors.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 bayVisitors.ecology.reset(winter.seed,winter.climate);
 bayVisitors.spawnSector(1,winter,'bay');
 bayVisitors.spawnSector(0,winter,'gulf');
 const warbler=bayVisitors.sectorRecords.get('gulf:0').warblers.find(a=>a.present);
 assert.ok(warbler);
 forms.set(warbler.kind,{a:warbler,group:'warblers'});
 for(const group of ['scaup','pinks','sardines','redheads','coffeeSnails','marshIsopods']){
  const a=bayVisitors.sectorRecords.get('bay:1')[group].find(a=>a.present);
  assert.ok(a,group);
  forms.set(a.kind,{a,group});
 }
 const teal=early.sectorRecords.get('gulf:0').teal.find(a=>a.present);
 assert.ok(teal);
 forms.set(teal.kind,{a:teal,group:'teal'});
 early.smallBedWildlife=true;
 early.spawnSector(0,spring,'bay');
 const fiddler=early.agents.find(a=>a.speciesId==='gulf-marsh-fiddler'&&a.alertStage!==3&&a.lifeStage==='adult');
 assert.ok(fiddler);
 forms.set(fiddler.speciesId,{a:fiddler});
 const cutter=early.agents.find(a=>a.speciesId==='purple-marsh-crab'&&a.alertStage!==3&&a.lifeStage==='adult');
 assert.ok(cutter);
 forms.set(cutter.speciesId,{a:cutter});
 const climber=early.agents.find(a=>a.speciesId==='marsh-tree-crab'&&a.lifeStage==='adult');
 assert.ok(climber);
 forms.set(climber.speciesId,{a:climber});
 const visitor=early.sectorRecords.get('gulf:0').blueberryBees.find(a=>a.present);
 assert.ok(visitor);
 forms.set(visitor.kind,{a:visitor,group:'blueberryBees'});
 const summer=new CoastalFaunaSim(2187);
 summer.habitatTravel=true;
 summer.marshAssets=early.marshAssets;
 summer.ecology=coastal.ecology;
 summer.spawnSector(0,land,'gulf');
 for(let i=0;i<4;i++){
  if(i)summer.spawnSector(i,land,'gulf');
  for(const a of summer.sectorRecords.get('gulf:'+i).duneWings){
   if(a.present&&!forms.has(a.kind))forms.set(a.kind,{a,group:'duneWings'});
  }
  if(forms.has('gulf-fritillary')&&forms.has('saltmarsh-moth'))break;
 }
 const frog=summer.sectorRecords.get('gulf:0').treefrogs.find(a=>a.present);
 assert.ok(frog);
 forms.set(frog.kind,{a:frog,group:'treefrogs'});
 const strider=coastal.sectorRecords.get('gulf:0').striders.find(a=>a.present);
 assert.ok(strider);
 forms.set(strider.kind,{a:strider,group:'striders'});
 coastal.spawnSector(0,land,'bay');
 const wader=coastal.agents.find(a=>a.speciesId==='snowy-egret');
 assert.ok(wader);
 forms.set(wader.speciesId,{a:wader});
 for(const id of ['least-tern','black-skimmer'])forms.set(id,{a:coastal.agents.find(a=>a.speciesId===id)});
 forms.set('great-blue-heron',{a:coastal.agents.find(a=>a.speciesId==='great-blue-heron')});
 forms.set('willet',{a:coastal.agents.find(a=>a.speciesId==='willet')});
 forms.set('semipalmated-plover',{a:coastal.agents.find(a=>a.speciesId==='semipalmated-plover')});
 forms.set('shore-fly',{a:nightShore.agents.find(a=>a.speciesId==='shore-fly')});
 forms.set('ruddy-turnstone',{a:coastal.agents.find(a=>a.speciesId==='ruddy-turnstone')});
 const attached=new Set(live.sectorRecords.get('gulf:1').encrusters.filter(a=>a.cement).map(a=>a.speciesId));
 assert.ok(attached.has('ivory-barnacle'));
 // The unfixed adult has a valve motor but no travelling gait. Exercise
 // its own contact, handling and release in studio-giant-clam.test.js.
 for(const a of live.sectorRecords.get('gulf:1').shellBed)if(a.hinge&&a.alive)attached.add(a.speciesId);
 // Keep independent crawlers in the live hand survey even though
 // they share the same reef storage as the cemented residents.
 coastal.smallBedWildlife=coastal.habitatTravel=true;
 coastal.spawnSector(1,land,'bay');
 for(const a of coastal.sectorRecords.get('bay:1').encrusters)if(a.cement)attached.add(a.speciesId);
 assert.ok(attached.has('ribbed-mussel'));
 const reefWalkers=['atlantic-surfclam','atlantic-jackknife-clam','southern-quahog','lightning-whelk','dwarf-sea-hare','atlantic-oyster-drill','green-porcelain-crab','flatback-mud-crab','naked-goby'];
 for(let i=1;i<=4&&reefWalkers.some(id=>!forms.has(id));i++){
  coastal.spawnSector(i,land,'gulf');
  for(const a of coastal.sectorRecords.get('gulf:'+i).encrusters){
   if(a.alive&&reefWalkers.includes(a.speciesId))forms.set(a.speciesId,{a,group:'encrusters'});
  }
 }
 for(let i=0;i<=6&&!forms.has('eastern-pondhawk');i++){
  coastal.spawnSector(i,land,'gulf');
  const hawk=coastal.sectorRecords.get('gulf:'+i).pondhawks.find(a=>a.present);
  if(hawk)forms.set(hawk.kind,{a:hawk,group:'pondhawks'});
 }
 // The original survey omits the live seagrass census. Include
 // the free-moving blade grazers in the same hand checks.
 const meadow=Object.assign(new CoastalFaunaSim(2187),{
  land,ecology:coastal.ecology,smallBedWildlife:true,habitatTravel:true
 });
 meadow.spawnSector(0,land,'bay');
 for(const id of ['arrow-shrimp','bay-hermit-crab']){
  const a=meadow.agents.find(p=>p.speciesId===id&&p.alive&&p.lifeStage==='adult');
  if(a)forms.set(id,{a});
 }
 // A rare offshore migrant can be well outside the short survey.
 const site=findVault(live,land,'lantern-hermit',{x:0,z:0});
 live.ensureSectorsAround(site.x,site.z,land);
 const resident=live.agents.find(a=>a.vault?.seed===site.vault.seed);
 forms.set(resident.speciesId,{a:resident});
 // New guide entries must participate in this pickup/release exercise or
 // the corresponding per-species tests in sketch-fauna or bed-residents.
 // Fixed inventory of older substrate and microscopic systems only.
 const olderSystems=new Set(['sea-sponge','pore-sponge','sea-whip','pen-shell','live-sand-dollar',
  'spionid','zooplankton','swale-larvae','live-sea-star']);
 for(const {kind,status,id} of inventory){
  if(kind!=='Animals'||status!=='Beach'||olderSystems.has(id))continue;
  assert.ok(forms.has(id)||sketchById.has(id)||bedById.has(id)||attached.has(id),id+' needs a resident and live hand coverage');
 }
 const p=new Vector3(1,1,1),goal=new Vector3(3,4,-2);
 const world=new CoastalFaunaSim(2187),fauna=view(world);
 world.land={height:()=>0,climate:land.climate};
 const ecology=new CoastalEcologySim();
 ecology.reset(2187,land.climate);
 for(const [id,{a,group}] of forms){
  Object.assign(a,{x:p.x,y:p.y,z:p.z,bed:0,bedY:0,yaw:0,phase:.3,emerged:true,alive:true,present:true,
   visibility:1,presence:1,carried:false,burrowX:undefined,onPerch:false});
  if(group==='sweatBees')beatWings(a,0,0);
  if(group==='buckeyes'){
   a.rank=0;
   stepBuckeyes([a],0,{land:world.land,ecology:coastal.ecology,foodSector:'gulf:0',seaLevel:-1,time:0});
  }
  if(group==='raccoons'){
   a.stride=null;
   stepRaccoons([a],0,{land:world.land});
  }
  if(!group)world._initAgentRig(a,world.land);
  world.agents=group?[]:[a];
  world.sectorRecords=new Map([['gulf:0',group?{[group]:[a]}:{}]]);
  // The center of a walk-in object is air. Grip a real patch and move
  // the hand by the same displacement as for the smaller residents.
  const offset=new Vector3();
  if(a.vault){
   offset.fromArray(vaultRows(a.vault,1).find(row=>row.p[1]>.68).p).multiplyScalar(a.len);
   offset.y-=.5*a.height;
  }
  const hand=grab(fauna,p.clone().add(offset)),target=goal.clone().add(offset);
  const passive=['sea-nettle','moon-jelly','portuguese-man-o-war'].includes(id);
  let first,animated=false;
  for(let k=0;k<15;k++){
   const force=hand.step(target);
   assert.ok(passive?force.x===60:force.x<60,id+' resistance');
   if(k!==0&&k!==5&&k!==14)continue;
   const rows=collectFaunaEllipsoids(world,goal,68,[]);
   assert.ok(rows.length,id);
   for(const e of rows){
    const d=Math.hypot(e.cx-a.x,e.cy-a.y,e.cz-a.z);
    assert.ok(Number.isFinite(d)&&d<(a.vault?.9*a.len:2.3),id+' detached primitive '+d);
   }
   const points=rows.map(e=>[e.cx-a.x,e.cy-a.y,e.cz-a.z]);
   if(!first)first=points;
   else if(points.some((coords,i)=>coords.some((v,j)=>Math.abs(v-first[i]?.[j])>1e-5)))animated=true;
  }
  assert.ok(a.carried&&Math.abs(a.y-goal.y)<.1,id);
  if(!passive)assert.equal(a.fear,1,id);
  if(a.buzz||a.fishSpine||a.bipedRig||a.crabRig||a.lizardSpine||a.rayRig)assert.ok(animated,id+' pose');
  if(a.bipedRig&&!a.downy)assert.ok(a.airborne,id);
  if(group==='squid'||group==='mackerel')stepGulfHunters([a],.1,{});
  if(group==='visitors')stepVisitors([a],.1,{});
  hand.drop();
  assert.ok(!a.carried&&!fauna.hand&&!world.handSectors,id);
  if(passive){
   assert.ok(!a.releaseAlarm&&!a.handMemory,id);
   assert.equal(!!a.pulseTime,id!=='portuguese-man-o-war',id);
   continue;
  }
  if(a.arrow){
   // This swimmer must accelerate by flicking its tail in water.
   assert.ok(animated&&a.releaseAlarm&&!a.arrow.grip&&a.handMemory.until===35);
   assert.equal(a.vx,0);
   const {x,y,z}=a;
   // A struggling shrimp may already have flicked while held. Give
   // it time to recover and power the next stroke after release.
   for(let i=1;i<=60;i++)swimArrow(a,1/60,{land:world.land,seaLevel:5,time:i/60});
   assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)>.04*a.len,id);
   continue;
  }
  if(group==='backswimmers'||group==='pondHunters'){
   assert.ok(animated&&a.releaseAlarm&&a.handMemory.until===35);
   const y=a.y;
   stepBackswimmers([a],1/60,{land:world.land,ecology:coastal.ecology,time:1/60,seaLevel:.1});
   assert.ok(a.y<y);
   continue;
  }
  if(id==='shore-fly'){
   const start=a.x;
   assert.ok(animated&&a.releaseAlarm&&a.alertStage===2&&a.handMemory.until===35);
   const sand={...world.land,environment:()=>({moisture:0})};
   for(let i=1;i<=18;i++)stepShoreFly(a,1/60,{land:sand,ecology:coastal.ecology,time:i/60,seaLevel:-1});
   assert.ok(a.airborne&&a.x<start-.01&&a.buzz.amplitude>0);
   continue;
  }
  if(group==='duneWings'||group==='pondhawks'||group==='sandWasps'||group==='blueberryBees'||group==='miningBees'){
   const step=group==='duneWings'?stepDuneWings:group==='pondhawks'?stepPondhawks:group==='sandWasps'?stepSandWasps:stepBlueberryBees;
   const start=a.x;
   assert.ok(animated&&a.releaseAlarm&&a.alertStage===2&&a.handMemory.until===35);
   for(let i=1;i<=18;i++)step([a],1/60,{land:world.land,ecology:coastal.ecology,time:i/60,seaLevel:-1});
   assert.ok(a.airborne&&a.x<start-.01&&a.buzz.amplitude>0);
   continue;
  }
  const walk={earwigs:stepEarwigs,roveBeetles:stepRoves,springtails:springtails.step,carrionBeetles:carrionBeetles.step}[group];
  if(walk){
   assert.ok(animated&&a.releaseAlarm&&a.handMemory.until===35);
   assert.ok(a.stride.feet.length===6&&a.stride.feet.every(f=>!f.plant));
   const {y}=a;
   // Air drag on the flexible abdomen slows the four metre fall.
   const ticks=group==='springtails'?300:210;
   for(let i=1;i<=ticks&&!a.stride.contacts;i++){
    walk([a],1/60,{land:world.land,ecology:coastal.ecology,time:i/60,bioHours:0,seaLevel:-1});
    if(i===1)assert.ok(a.y<y&&a.stride.contacts===0&&a.state==='evading');
   }
   assert.ok(a.stride.contacts>0&&a.y<a.size,id);
   continue;
  }
  if(group==='coffeeSnails'||group==='marshIsopods'){
   assert.ok(animated&&a.releaseAlarm&&a.handMemory.until===35,id);
   assert.equal(a.stride.feet.length,group==='coffeeSnails'?12:14);
   assert.ok(a.stride.feet.every(f=>!f.plant)&&!a.stride.onAxis);
   const {y,vx}=a;
   const rec={[group]:[a]};
   for(let i=1;i<=105;i++){
    stepBank(rec,1/60,{land:world.land,ecology:coastal.ecology,time:i/60,bioHours:0,seaLevel:-1});
    if(i===1)assert.ok(a.y<y&&a.stride.contacts===0&&a.vx===vx&&a.state==='evading');
   }
   assert.ok(a.stride.contacts>0&&a.y<a.size,id);
   continue;
  }
  if(group==='isopods'){
   assert.ok(animated&&a.releaseAlarm&&a.handMemory.until===35);
   assert.ok(a.stride.feet.length===14&&a.stride.feet.every(f=>!f.plant));
   const {x,y,vx}=a;
   const tick=i=>stepIsopods([a],1/60,{land:world.land,ecology:coastal.ecology,time:i/60,bioHours:0,seaLevel:-1});
   tick(1);
   assert.ok(a.y<y&&a.stride.contacts===0&&a.vx===vx);
   for(let i=2;i<=94;i++)tick(i);
   assert.ok(a.stride.contacts>0&&a.x<x-.005);
   continue;
  }
  if(group==='treefrogs'){
   assert.ok(animated&&a.frog.feet.every(f=>!f)&&!a.frog.grip);
   const start=a.y;
   stepTreefrogs([a],1/60,{land:world.land,ecology:coastal.ecology,bioHours:0,time:1/60,seaLevel:-1});
   assert.ok(a.releaseAlarm&&a.airborne&&a.y<start);
   assert.equal(a.handMemory.until,35);
   for(let i=2;i<=80;i++)stepTreefrogs([a],1/60,{land:world.land,ecology:coastal.ecology,bioHours:0,time:i/60,seaLevel:-1});
   assert.ok(a.x<goal.x-.03&&a.y<.3);
   continue;
  }
  if(group==='striders'){
   assert.ok(animated&&a.releaseAlarm&&a.alertStage===2&&a.handMemory.until===35);
   const {vx,vz,y}=a;
   stepStriders([a],1/60,{land:world.land,ecology:coastal.ecology,time:1/60,seaLevel:.1});
   assert.equal(a.skate.contacts,0);
   assert.equal(a.vx,vx);
   assert.equal(a.vz,vz);
   assert.ok(a.y<y);
   continue;
  }
  if(a.vault){
   // A contact-driven gait cannot accelerate in the air.
   assert.ok(a.alertStage===2&&a.releaseAlarm&&a.stride.feet.every(f=>!f.plant),id);
   const {x,z}=a;
   for(let i=1;i<=60;i++)stepEscape(a,1/30,{land:world.land,time:i/30,seaLevel:-1});
   assert.ok(a.stride.contacts&&Math.hypot(a.x-x,a.z-z)>.02&&a.extension===0,id);
   continue;
  }
  if(group==='encrusters'){
   // This sole cannot push away until it reaches the bed. The cross-
   // sector drop and return to feeding are covered in reef-and-flats.
   assert.ok(!a.cement&&a.alarm>0&&a.falling,id);
   continue;
  }
  if(group==='mockingbirds'||group==='warblers'||group==='teal'||group==='scaup'||group==='redheads'){
   const step=group==='teal'?stepTeal:group==='scaup'||group==='redheads'?stepBottomSites:stepMockingbirds;
   assert.ok(a.releaseAlarm&&a.handMemory.until===35&&a.bipedRig.motion.feet.every(f=>!f.plant),id);
   const start=a.x;
   for(let i=1;i<=65;i++)step([a],1/60,{land:world.land,ecology:coastal.ecology,bioHours:0,time:i/60,
    seaLevel:-1,stimuli:{player:null,senseThreat:()=>null}});
   assert.ok(a.airborne&&a.bipedRig.motion.lift>0&&a.x<start-.1,id+' takes flight on release');
   continue;
  }
  if(['anoles','darklings','grasshoppers','croakers','spots','gulfFlounders','bluefish','raccoons','sweatBees','buckeyes','mullet','menhaden','sardines'].includes(group)){
   const jumping=group==='grasshoppers',beetle=group==='darklings',start=a.x;
   assert.ok(a.releaseAlarm&&a.alertStage===2&&a.handMemory.until===35,id);
   if(group==='raccoons'||group==='anoles')assert.ok(animated&&a.stride.feet.every(f=>!f.plant));
   if(jumping||beetle)assert.ok(a.stride.feet.every(f=>!f.plant));
   const ctx={land:world.land,ecology:coastal.ecology,foodSector:'gulf:0',bioHours:0,windSpeed:2,
    seaLevel:jumping||beetle||group==='anoles'||group==='raccoons'||group==='sweatBees'||group==='buckeyes'?-1:5,stimuli:{player:null,senseThreat:()=>null}};
   for(let i=1;i<=92;i++){
    ctx.time=i/60;
    if(beetle)stepDarklings([a],1/60,ctx);
    else if(jumping)stepGrasshoppers([a],1/60,ctx);
    else if(group==='buckeyes')stepBuckeyes([a],1/60,ctx);
    else if(group==='sweatBees')stepSweatBees([a],1/60,ctx);
    else if(group==='anoles')stepAnoles([a],1/60,ctx);
    else if(group==='raccoons')stepRaccoons([a],1/60,ctx);
    else if(group==='sardines')stepBottomSites([a],1/60,ctx);
    else stepGulfHunters([a],1/60,ctx);
   }
   assert.ok(a.x<start-.01,id+' escapes under its own power');
   continue;
  }
  if(group==='raftAnimals'){
   assert.ok(animated&&a.releaseAlarm&&a.alertStage===2,id);
   assert.equal(a.handMemory.until,35,id);
   const {x,y}=a;
   for(let i=1;i<=8;i++)stepSwimmer(a,1/30,{land:world.land,time:i/30,seaLevel:5});
   assert.ok(a.x<x&&a.y<y,id+' pushes against the water on release');
   continue;
  }
  assert.ok(a.vx<0&&a.alertStage===2&&a.releaseAlarm,id);
  assert.equal(a.handMemory.until,35,id+' remembers restraint');
  if(group){
   const dune=group==='duneSites',insect=group==='callSites',x=a.x,y=insect?.28:.15;
   a.y=y;
   const ctx={land:world.land,seaLevel:dune||insect?-1:4,stimuli:{player:null,senseThreat:()=>null},bioHours:4,
    foodSector:'gulf:0',windSpeed:1,time:0,ecology:dune||insect?ecology:null};
   function advance(){
    ctx.time+=1/30;
    if(dune)stepDuneSites([a],1/30,ctx);
    else if(insect)stepInsects([a],1/30,ctx);
    else if(group==='visitors')stepVisitors([a],1/30,ctx);
    else stepGulfHunters([a],1/30,ctx);
   }
   for(let i=0;i<24;i++)advance();
   assert.ok(a.releaseAlarm&&a.fear>.8,id+' stays alarmed');
   if(id==='marsh-conehead')assert.ok(a.y<y&&a.alarm>0,id+' retreats down stem');
   else assert.ok(a.x<x-.01,id+' moves away '+(x-a.x));
   for(let i=0;i<75;i++)advance();
   assert.ok(!a.releaseAlarm&&!a.stateLabel,id+' returns to its own routine');
   continue;
  }
  const {bird,swim,duration}=a.releaseAlarm,x=a.x;
  const ctx={land:world.land,time:0,seaLevel:swim?2:-1};
  a.y=swim?1.9:a.height*.52;
  for(let i=0;i<30;i++)stepEscape(a,1/30,{...ctx,time:i/30});
  assert.ok(a.fear>.65&&a.alertStage===2,id+' stays alarmed');
  assert.ok(Number.isFinite(a.y+a.z+a.yaw),id);
  if(bird)assert.ok(a.airborne&&a.y>1&&x-a.x>3,id+' takes flight');
  else if(['coquina-clam','mole-crab'].includes(id))assert.ok(a.y<0&&a.burrowDepth>0,id);
  else if(a.hermit)assert.ok(a.retracted&&a.x===x,id+' withdraws in place');
  else if(id==='marsh-periwinkle')assert.ok(a.retracted,id);
  else assert.ok(x-a.x>.02,id+' moves away');
  if(swim)assert.ok(a.y<1.85&&a.y>0,id+' dives');
  for(let i=30;i<duration*30+2;i++)stepEscape(a,1/30,{...ctx,time:i/30});
  assert.ok(!a.releaseAlarm&&a.fear<.3&&!a.alertStage,id+' calms down');
 }
 assert.ok(forms.size>=43);
 t.diagnostic(forms.size+' mobile and drifting forms');
});

function gull(x,y=.13,z=0){
 return {x,y,z,yaw:0,speciesId:'laughing-gull',len:.32,height:.13,emerged:true,visibility:1};
}

test('pickup startles nearby witnesses once, including at a distant drop, and respects terrain and water',()=>{
 const sim=new CoastalFaunaSim(2187),fauna=view(sim),a=gull(0),near=gull(2),far=gull(14),other=gull(28);
 const hidden=gull(1),shielded=gull(-2),held=gull(1);
 hidden.emerged=false;held.carried=true;
 const mouse={kind:'mice',size:.1,present:true,x:.7,y:.1,z:0};
 const fish={...gull(0,-.48),speciesId:'baitfish',len:.07};
 sim.land={height:x=>x<-.3&&x>-1.6?2:x<.2?-1:0};
 sim.agents=[a,near,far,other,hidden,held,shielded,fish];
 sim.sectorRecords.set('gulf:0',{duneSites:[mouse]});
 const grip=grab(fauna,new Vector3(0,.13,0));
 assert.ok(near.releaseAlarm&&near.vx>0&&near.airborne);
 assert.ok(mouse.escapeTime>0&&mouse.vx>0);
 assert.ok(fish.releaseAlarm&&fish.handMemory);
 assert.ok(near.handMemory.until<35);
 for(const b of [hidden,held,shielded,far,other])assert.ok(!b.handMemory);
 const first=near.handMemory.until;
 grip.step(new Vector3(26,.13,0));grip.drop();
 assert.equal(near.handMemory.until,first);
 assert.ok(other.releaseAlarm&&other.vx>0&&!far.handMemory);
 assert.equal(a.handMemory.until,35);
 const diver={...gull(0,-.4),speciesId:'pinfish'};
 sim.agents=[diver];
 alertNeighbors(sim,{x:0,y:1.2,z:0},.1,true);
 assert.ok(!diver.handMemory);
 alertNeighbors(sim,{x:.5,y:-.4,z:0},.1,true);
 assert.ok(diver.vx<0&&diver.releaseAlarm.swim);
});

test('a wary bird reacts farther out with repeated approaches, but calms down without reinforcement',()=>{
 const field=new StimulusField(),a=gull(0),p={x:6,y:1.62,z:0};
 field.setPlayer(p,.1);field.step(.1);
 const now=field.time;
 rememberHand(a,now);field.step(4);watchHandler(a,field,0);
 assert.ok(!a.releaseAlarm&&a.attention?.kind==='player');
 rememberHand(a,field.time);field.step(4);watchHandler(a,field,0);
 assert.ok(a.releaseAlarm&&a.vx<0);
 const expiry=a.handMemory.until;
 assert.equal(expiry,now+70);
 for(let i=0;i<8;i++)rememberHand(a,field.time);
 assert.equal(a.handMemory.until,field.time+120);
 for(let i=0;i<115;i++)stepEscape(a,1/30,{land:{height:()=>0},time:i/30,seaLevel:0});
 field.setPlayer(null,.1);field.step(121);watchHandler(a,field,0);
 assert.ok(!a.handMemory&&!a.releaseAlarm);
 field.setPlayer({x:a.x+4,y:1.62,z:a.z},.1);
 assert.equal(field.senseThreat(a,null,0).threat,0);
});

test('near misses accumulate without grabbing, and an aimed hand only prompts a single dodge',()=>{
 const sim=new CoastalFaunaSim(),a=gull(0),fauna=view(sim);
 sim.agents=[a];sim.land={height:()=>0};
 const p=new Vector3(1,.13,0);
 assert.equal(fauna.beginGrab(p,.1),0);
 const first=a.handMemory.until;
 assert.ok(first>5&&first<35&&a.vx<0&&!a.carried);
 assert.equal(fauna.beginGrab(p,.1),0);
 assert.ok(a.handMemory.until>first);
 const tick=()=>stepEscape(a,.04,{land:sim.land,time:0,seaLevel:0});
 for(let i=0;i<90;i++)tick();
 const field=sim.stimuli,expiry=a.handMemory.until;
 field.step(4);watchHandler(a,field,0);assert.ok(!a.releaseAlarm);
 const aim={x:a.x-.6,y:a.y,z:a.z,radius:.1};
 field.setPlayer(null,.04,aim);watchHandler(a,field,0);
 assert.ok(a.releaseAlarm&&a.vx>0);
 for(let i=0;i<90;i++){tick();field.step(.04);aim.x=a.x-.6;aim.y=a.y;watchHandler(a,field,0);}
 assert.ok(!a.releaseAlarm);assert.equal(a.handMemory.until,expiry);
});

test('wariness survives a population checkpoint on the right individual and ages on the simulation clock',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(),eco=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.step(.05,land,null,null,eco);
 const a=sim.agents.find(b=>b.speciesId==='laughing-gull');
 rememberHand(a,sim.time);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const next=new CoastalFaunaSim(),web=new CoastalEcologySim();
 next.restorePopulation(saved,land,web);
 const wary=next.agents.filter(b=>b.handMemory);
 assert.equal(wary.length,1);
 assert.equal(wary[0].speciesId,a.speciesId);
 assert.equal(wary[0].slot,a.slot);
 assert.equal(wary[0].handMemory.until,a.handMemory.until);
 next.time+=36;
 next.step(.05,land,null,null,web);
 assert.ok(!wary[0].handMemory);
});

test('a fleeing fish turns along the waterline instead of charging onto dry sand',()=>{
 const a={x:0,y:-.2,z:0,yaw:0,speciesId:'pinfish',height:.04,len:.12};
 startEscape(a,0);
 const ctx={land:{height:x=>x>.15?.2:-.6},seaLevel:0,time:0};
 for(let i=0;i<30;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.x<.15&&Math.abs(a.z)>.35&&a.y<0);
});

test('a high drop delays the dash until the animal lands',()=>{
 const a={x:0,y:3,z:0,yaw:0,speciesId:'ghost-crab',height:.04,len:.06};
 startEscape(a,0);
 const ctx={land:{height:()=>0},seaLevel:-1,time:0};
 for(let i=0;i<12;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.y>1&&a.y<3&&a.x===0&&a.state==='falling');
 for(let i=0;i<24;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.y<.04&&a.x>.4&&a.fear===1);
});

test('a chick runs, and a second grab replaces the escape direction and duration',()=>{
 const a={x:0,y:.02,z:0,yaw:0,speciesId:'laughing-gull',downy:true,len:.08,height:.04};
 const ctx={land:{height:()=>0},seaLevel:-1,time:0};
 startEscape(a,0,{x:2,z:0});
 for(let i=0;i<25;i++)stepEscape(a,.04,ctx);
 assert.ok(a.x<-.5&&!a.airborne&&a.y<.03);
 const release=struggle({mass:1},[{animal:a,offset:new Vector3()}],null,{x:-2,z:0});
 assert.ok(!a.releaseAlarm);
 release();
 assert.equal(a.releaseAlarm.left,a.releaseAlarm.duration);
 stepEscape(a,.04,ctx);
 assert.ok(a.vx>0&&!a.airborne);
});

test('an aimed wing is selectable without also collecting a nearby bird outside the hand',()=>{
 const bird={speciesId:'laughing-gull',x:0,y:1,z:0,emerged:true,visibility:1,len:.35,width:.18};
 const other={...bird,x:.08},p=new Vector3(.4,1,0);
 const fauna=view({agents:[bird,other],sectorRecords:new Map()});
 assert.equal(fauna.beginGrab(p,.04),0);
 assert.equal(fauna.beginGrab(p,.04,bird),1);
 assert.equal(fauna.hand[0].animal,bird);
 assert.ok(!other.carried);
 fauna.endGrab();
});

test('an empty grab leaves the wildlife worker running and mixed grabs ignore absent residents',()=>{
 let syncs=0;
 const mouse={kind:'mice',present:true,x:0,y:.1,z:0,size:.09,yaw:0};
 const hidden={...mouse,present:false},empty={speciesId:'brief-squid',size:.05,x:0,y:.1,z:0,presence:0,visibility:1};
 const sim={agents:[],sectorRecords:new Map([['gulf:0',{duneSites:[mouse,hidden],squid:[empty]}]]),beforeWorldEdit(){
  syncs++;
  if(!mouse.carried)mouse.x+=.3;
 }};
 const fauna=view(sim);
 assert.equal(fauna.beginGrab(new Vector3(3,0,0),.2),0);
 assert.equal(syncs,0);
 const hand=grab(fauna,new Vector3(0,.1,0));
 assert.equal(syncs,1);assert.equal(mouse.x,0);assert.ok(mouse.carried&&!hidden.carried&&!empty.carried);
 assert.ok(sim.handSectors.has('gulf:0'));hand.drop();assert.ok(mouse.escapeTime>0);
});

test('a placed crab pushes back on its own rigid grip while an inert sculpt follows the hand',async t=>{
 const lib=seedLibrary();
 installCoastalFaunaMaterials(lib);
 const crab=growCoastalFaunaAsset('ghost-crab',2187,true),cast={...crab,id:'cast'};
 delete cast.fauna;
 lib.assets.push(crab,cast);
 lib.world.instances=[crab,cast].map(({id},i)=>({id,assetId:id,
  transform:{position:[0,2,i*.4],rotation:[0,0,0],scale:Array(3).fill(crab.fauna.defaultScale)}}));
 const fauna=new CoastalFaunaSim(2187);
 fauna.syncPlaced(lib);
 const sim=await StudioPhysics.create(lib,'world','arch');
 t.after(()=>sim.dispose());
 physicalGrip(sim,new Vector3(0,2,.2),.5);
 const g=sim.sphereGrip;
 assert.equal(g.items.length,2);
 const animal=g.items.find(i=>i.record.instance.id===crab.id);
 const inert=g.items.find(i=>i!==animal);
 const escaping=new Map();
 const shore={escaping,sim,pools:{ground:()=>2},sea:{height:()=>0}};
 const release=struggle(g,null,fauna.placedLinks,{x:1,z:0},escaping,(body,a)=>releasedSculpt(shore,body,a));
 assert.ok(animal.resist&&!inert.resist&&!g.carrier);
 g.target.x+=.32;
 advancePhysicalGrip(sim,1/120);
 t.diagnostic('Pull velocities in m/s · crab '+animal.body.linvel().x.toFixed(3)+' · cast '+inert.body.linvel().x.toFixed(3)); assert.ok(animal.body.linvel().x>0&&animal.body.linvel().x<inert.body.linvel().x);
 release();
 dropBodies(sim);
 assert.equal(sim.sphereGrip,null);
 assert.equal(escaping.size,1);
 const vx=animal.body.linvel().x;
 assert.equal(shore.waryBodies.size,1);
 for(let i=0;i<40;i++)advanceSculpts(shore,1/120);
 assert.ok(animal.body.linvel().x<0&&animal.body.linvel().x<vx);
 for(let i=0;i<240;i++)advanceSculpts(shore,1/120);
 assert.equal(escaping.size,0);
 sim.time=5;
 watchSculpts(shore,{aimedGrab:()=>({x:-.28,y:2,z:0,radius:.1})});
 assert.ok(escaping.get(animal.body).x>0);
 alertSculpts(shore,fauna.placedLinks,{x:.38,y:2,z:0},.1,false);
 assert.equal(escaping.size,1);
 assert.ok(escaping.get(animal.body).x<0);
 assert.ok(shore.waryBodies.get(animal.body).handMemory.until>35);
 sim.time=150;watchSculpts(shore,{});
 assert.equal(shore.waryBodies.size,0);
});

test('even a grip released before a force step flushes shorebirds and delays the commute back',()=>{
 for(const speciesId of ['wilsons-plover','snowy-plover','american-oystercatcher','sanderling','royal-tern','laughing-gull']){
  const sim=new CoastalFaunaSim(2187),fauna=view(sim),a={...gull(0),speciesId,distraction:1};
  sim.agents=[a];sim.land={height:()=>0};
  fauna.view.camera={position:{x:-1,z:0}};
  const ctx={land:sim.land,seaLevel:0,time:0};
  const point=new Vector3(0,a.y,0);
  startEscape(a,Math.PI); // still fleeing a previous disturbance
  assert.equal(fauna.beginGrab(point,.08),1);
  fauna.endGrab();
  assert.ok(a.releaseAlarm.x>.9&&a.airborne&&!a.distraction,speciesId);
  for(let i=1;i<=150;i++){
   sim.time=ctx.time=i/25;
   if(a.releaseAlarm)stepEscape(a,.04,ctx);
   else assert.ok(watchLanding(a,.04,ctx),speciesId);
  }
  assert.ok(a.x>9&&!a.airborne&&a.state==='watching'&&a.fear>0,speciesId);
  assert.ok(Math.cos(a.yaw)<-.95);
  const remaining=a.handMemory.watchUntil-ctx.time;
  assert.ok(remaining>4);
  rememberHand(a,ctx.time,5);
  assert.equal(a.handMemory.watchUntil-ctx.time,remaining);
  assert.equal(watchLanding(a,.04,{...ctx,time:a.handMemory.watchUntil}),false);
  assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.08),1);
  fauna.endGrab();
  assert.ok(a.handMemory.watchUntil-sim.time>a.releaseAlarm.duration+8);
 }
});

test('a handled bird circles over deep water while a grounded chick stays flightless',()=>{
 const ctx={land:{height:()=>-1},seaLevel:0,time:4},a={...gull(10,1),handMemory:{x:0,z:0,watchUntil:10}};
 for(let i=0;i<50;i++)assert.ok(watchLanding(a,.04,ctx));
 assert.ok(a.airborne&&a.y>1&&Math.hypot(a.x,a.z)>9);
 a.downy=true;a.airborne=false;
 assert.equal(watchLanding(a,.04,ctx),false);
 ctx.land.height=()=>0;a.y=.08;
 assert.ok(watchLanding(a,.04,ctx)&&!a.airborne);
});

test('a loaded joint resists the hand, then gives way and the individual stays closed on release',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187);
 sim.smallBedWildlife=sim.habitatTravel=true;
 sim.spawnSector(1,land,'gulf');
 const rec=sim.sectorRecords.get('gulf:1'),[a,neighbor]=rec.encrusters;
 const p=new Vector3().copy(a),f=view(sim);
 const start=structuredClone(neighbor);
 assert.equal(f.beginGrab(p,.001),1);
 const grip={mass:f.hand[0].mass},drop=struggle(grip,f.hand);
 const q=p.clone();q.y+=.001;
 const force=new Vector3(0,9.81,0);
 grip.struggle(force,{position:q,velocity:new Vector3()},1/120);
 assert.ok(force.y<9.81);
 f.moveGrab(q);
 assert.ok(a.cement&&a.y===p.y);
 q.y+=.06;f.moveGrab(q);
 assert.ok(!a.cement&&a.carried&&a.y===q.y);
 drop();f.endGrab();
 assert.ok(a.falling&&!a.carried&&a.alarm===1);
 assert.deepEqual(neighbor,start);
 assert.equal(f.beginGrab(q,.002),1);
 f.moveGrab(q.addScalar(.1));f.endGrab();
 assert.equal(a.x,q.x);
});

test('the physical hand can peel an anchored shell, but a force-limited grip stays put',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),world=new CoastalFaunaSim(2187);
 world.smallBedWildlife=world.habitatTravel=true;
 world.spawnSector(1,land,'gulf');
 const rec=world.sectorRecords.get('gulf:1'),[a,b]=rec.encrusters;
 const p=new Vector3().copy(a),f=view(world),work=[];
 assert.equal(f.beginGrab(p,.001),1);
 const carrier={position:p.clone(),velocity:new Vector3(),move:q=>f.moveGrab(q)};
 const grip={items:[],soft:[],bounded:true,forceLimit:.012,mass:f.hand[0].mass,
  target:p.clone().add(new Vector3(0,.13,0)),carrier,loads:[]};
 const shore={onContactBalance:book=>work.push(book)};
 const sim={sphereGrip:grip,shore,world:{gravity:new Vector3(0,-9.81,0)},beachHands:{garden:{fauna:f}}};
 const release=struggle(grip,f.hand,null,null,null,null,shore);
 for(let i=0;i<20;i++)advancePhysicalGrip(sim,1/120);
 assert.ok(a.cement&&carrier.position.distanceTo(p)<.001);
 grip.forceLimit=1650;
 for(let i=0;i<50;i++)advancePhysicalGrip(sim,1/120);
 release();f.endGrab();
 assert.ok(!a.cement&&b.cement&&a.y>p.y+.1);
 assert.ok(work.length&&work.every(book=>Math.abs(book.residual)<1e-9));
});
