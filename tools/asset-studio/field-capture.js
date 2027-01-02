import {stemAxis} from '../../src/asset-studio/scrub-perch.js';
import {settleGrip,stepFrogBody} from '../../src/asset-studio/treefrog-body.js';
import {dorsalRig} from '../../src/asset-studio/lined-seahorse.js';
import {stepBlueberryBees} from '../../src/asset-studio/blueberry-bee.js';
import {stepSandWasps} from '../../src/asset-studio/sand-wasp.js';
import {stepPondhawks} from '../../src/asset-studio/pondhawk.js';
import {setAntialias} from '../../src/asset-studio/beach-antialias.js';
import {leafHabitat} from '../../src/asset-studio/coastal-leaf-life.js';
import {racerunnerHatchling} from '../../src/asset-studio/coastal-dune-broods.js';
import {crabMolts as development,setCrabStage} from '../../src/asset-studio/crab-development.js';
import {capProfile} from '../../src/asset-studio/night-life/porcelain.js';
import {posture} from '../../src/asset-studio/night-life/anatomy.js';
import {swimBell} from '../../src/asset-studio/night-life/bell.js';
import {nightCommunity} from '../../src/asset-studio/night-life/residents.js';
import {bankFrame} from '../../src/asset-studio/bank-form.js';
import {springtailFrame,beetleFrame,hopperFrame,isopodFrame,earwigFrame,roveFrame} from '../../src/asset-studio/hopper-frame.js';
import {stepStride,driveReptile,driveWalker} from '../../src/asset-studio/ground-stride.js';
import {notice,advanceGaze} from '../../src/asset-studio/animal-attention.js';
import {sandSurvey,prepareSand,feedSand} from '../../src/asset-studio/sand-mollusks.js';
import {gulfOysterMix,waterFood} from '../../src/asset-studio/eastern-oyster.js';
import {barnacle,seedEncrusters,stepEncrusters,liftEncruster} from '../../src/asset-studio/ivory-barnacle.js';
import {stepAxial} from '../../src/asset-studio/axial-motion.js';
import {varyCrowns} from '../../src/asset-studio/individual-traits.js';
import {shellBedOffset} from '../../src/asset-studio/fauna-contact.js';
import {smallWildlifeView} from '../../src/asset-studio/wildlife-camera.js';
import {standSongbird} from '../../src/asset-studio/mockingbird.js';
import {floatBird,stepBird,beginBird,finishBird} from '../../src/asset-studio/shorebird-motion.js';
import {createBipedRig,stepCrabIK} from '../../src/asset-studio/coastal-kinematics.js';
import {fishProfiles} from '../../src/asset-studio/fish-form.js';
import {lookoutSeat,mountLookout,timberWalk,stepSketch} from '../../src/asset-studio/sketch-fauna/behavior.js';
import {shoreSketchById} from '../../src/asset-studio/sketch-fauna/residents.js';
import {startEscape,stepEscape} from '../../src/asset-studio/island-shore/release-response.js';
import {bindPair,shoreCare} from '../../src/asset-studio/shorebird-families.js';
import {registerNursery} from '../../src/asset-studio/coastal-nurseries.js';
import {defendNest} from '../../src/asset-studio/coastal-nest-care.js';
import {microSurvey,sampleView} from '../../src/asset-studio/coastal-microhabitat.js';
import {stepFringe} from '../../src/asset-studio/shield-fringe.js';
const microLife=microSurvey.filter(s=>!s.walker);
import {CoastalEcologySim} from '../../src/asset-studio/coastal-ecology.js';
import {CoastalWeatherSim} from '../../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../../src/asset-studio/island-shore/ecology-history.js';
import {DEFAULT_COASTAL_CLIMATE} from '../../src/asset-studio/coastal-climate.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {advancePlankton,marineBudget} from '../../src/asset-studio/coastal-plankton.js';
import {raftSpecies,openRaftHabitat,findSwimmer} from '../../src/asset-studio/raft-fauna.js';
import {incubation} from '../../src/asset-studio/raft-brood.js';
import {raftView} from '../../src/asset-studio/shore-sources.js';
import {originPresent} from '../../src/asset-studio/coastal-origins.js';
import {visitTubeWorms} from '../../src/asset-studio/coastal-bed-life.js';
// Isolated specimen photography. Use the live Shell Island pipeline and
// seeded beach residents. Never load a user's library or alter spawn rates.
import {startStudioApp} from '../../src/asset-studio/main.js';
import {StudioView} from '../../src/asset-studio/view.js';
import {lantern,vacant,vaultKinds,stepLantern} from '../../src/asset-studio/lantern-hermit.js';
import {gulfSector} from '../../src/asset-studio/wildlife-presence.js';
import {giantClam,giantPearl} from '../../src/asset-studio/giant-clam.js';
import {surveyEarth} from '../../src/asset-studio/animal-earthwork.js';
import {REGIONAL_FAUNA,CoastalFaunaSim,resolveEffectiveLand,findVault,shellBedAt,worldAtShore,collectFaunaEllipsoids} from '../../src/asset-studio/coastal-fauna.js';
import {trackMinerals,observeSettlement} from '../../src/asset-studio/island-shore/succession.js';
import {findShoot} from '../../src/asset-studio/island-shore/rhizomes.js';
import {coastalPropsForTile,wrackSize} from '../../src/asset-studio/coastal-props.js';
import {meadowSite} from '../../src/asset-studio/submerged-cover.js';
import {REED_TILE,Wetland} from '../../src/asset-studio/wetland.js';
import {stemFrame} from '../../src/asset-studio/coastal-periwinkles.js';
import {plantedCrown,reedPartMatrix} from '../../src/asset-studio/reed-stand.js';
import {Box3,Vector3} from 'three';

// Photograph a face-to-face pause in the June survey. Keep the group’s
// actual spacing, headings and limb poses on the guide’s common bed.
function spawningGroup(ground,x,z,water){
 const seed=733,land=new Wetland(seed,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:155,solarHour:6.32},null,1,initialRunup);
 const c=land.climate,wind={speed:c.prevailingWindSpeed,heading:c.prevailingWindHeading,turbulence:.72};
 const weather=new CoastalWeatherSim(seed,{evolvingClouds:true});
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true,briefSquid:true,shoreGels:true});
 weather.reset(seed,weather.mode,c,wind);
 establishEcology(ecology,seed,c,wind,weather);
 land.surfaceWetness=weather.surfaceWetness;
 land.sandMobilityMultiplier=ecology.sandMobilityMultiplier();
 const sim=new CoastalFaunaSim(seed);
 Object.assign(sim,{smallBedWildlife:true,articulatedWorms:true,articulatedBirds:true,marineCarrion:true,
  subtidalLife:true,spectralWildlife:true,sketchWildlife:true,habitatTravel:true,ecology});
 sim.spawnSector(4,land,'bay');
 const adults=sim.agents.filter(a=>a.walk&&a.lifeStage==='adult');
 const subject=adults.find(a=>a.pairing?.seconds>0);
 if(!subject)throw Error('Recheck the June horseshoe crab pairing survey');
 const group=adults.filter(a=>Math.hypot(a.x-subject.x,a.z-subject.z)<.75);
 const dx=x-subject.x,dz=z-subject.z;
 for(const a of group){
  a.x+=dx;a.z+=dz;
  a.bedY=ground.height(a.x,a.z);
  a.y=a.bedY+.5*a.height;
  a.ashore=a.y>water;
  a.walk.fringe=undefined;
  for(let i=0;i<20;i++)stepFringe(a,1/60,ground,water,{x:0,z:0});
 }
 return group;
}

export async function openField(){
 const closeups=new URLSearchParams(location.search).has('micro');
 history.replaceState(null,'','?test=wetland&seed=2187&wobble=0');
 const draw=StudioView.prototype.draw;
 let view;
 StudioView.prototype.draw=function(){view=this;};
 await startStudioApp();
 for(let i=0;i<300&&!view;i++)await new Promise(r=>requestAnimationFrame(r));
 const {garden:g,camera,renderer,controls,sea,library}=view;
 const {land,reeds,props,fauna}=g;
 const errors=[];
 renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
 if(!view.studioClock.paused)document.getElementById('studio-full-pause').click();
 land.setClimate({...land.climate,dayOfYear:155,solarHour:12.2,cloudCover:.26,relativeHumidity:.60},view.groundSurface);
 view.applyClimate(land.climate,view.groundSurface);
 Object.assign(g.weather,{cloudCover:.26,targetRH:.60,pressureHpa:1018});
 sea.reset();sea.setWind(2,48);sea.sampleTime(5);
 controls.enableDamping=false;controls.minDistance=.01;
 view.painterlySettings=null;
 view.patchUnionSettings=null;
 if(closeups){
  // Initialize the ground contact grid, water pass and scene origin before
  // choosing a millimetre-scale target for the very first shot.
  draw.call(view);
  return microField(view,draw,errors);
 }
 const animals=new Map(),plants=new Map(),shellForms=new Map();
 for(const a of library.assets)if(a.speciesId && a.ecology && a.ecology.palmRole!=='recruit' && (!plants.has(a.speciesId)||plants.get(a.speciesId).parts.length<a.parts.length))plants.set(a.speciesId,a);
 const sim=new CoastalFaunaSim(2187);
 sim.spectralWildlife=true;sim.sketchWildlife=true;sim.speciesCare=true;
 for(let i=-12;i<12;i++)for(const band of ['gulf','bay']){
  sim.spawnSector(i,land,band);
  const rec=sim.sectorRecords.get(band+':'+i);
  for(const key of ['callSites','duneSites','squid','mackerel','visitors']){
   for(const a of rec?.[key]??[]){
    const id=a.kind??a.speciesId;
    if(!animals.has(id))animals.set(id,{a,key});
   }
  }
 }
 for(const a of sim.agents){
  const id=a.speciesId;
  if(id==='hobbleshell')shellForms.set(a.shellForm,a);
  if(!animals.has(id)||animals.get(id).a.len<a.len)animals.set(id,{a});
 }
 // Frame large benthic walkers by the bounds of the complete articulated
 // pose like the other large crabs. Keep the historic specimen RNG intact.
 const bottom=new CoastalFaunaSim(2187);
 const coastal=new CoastalFaunaSim(2187);
 coastal.ecology=g.ecology;
 coastal.marshAssets=fauna.sim.marshAssets;
 coastal.marshCrowns=fauna.sim.marshCrowns;
 coastal.speciesCare=coastal.articulatedBirds=coastal.smallBedWildlife=coastal.habitatTravel=true;
 for(let i=0;i<5;i++){
  coastal.spawnSector(i,land,'gulf');
  const survey=coastal.sectorRecords.get('gulf:'+i);
  for(const key of ['darklings','grasshoppers','croakers','spots','gulfFlounders','bluefish','raccoons','sweatBees','buckeyes','duneWings','treefrogs','striders','backswimmers','pondHunters','pondhawks','sandWasps','anoles','mockingbirds','mullet','menhaden'])for(const a of survey[key]??[]){
   if((key==='duneWings'||key==='treefrogs'||key==='sandWasps'||key==='pondhawks'||key==='striders'||key==='backswimmers'||key==='pondHunters'||key==='mockingbirds'||key==='anoles')&&!a.present)continue;
   if(key==='duneWings'&&a.kind==='saltmarsh-moth'&&a.male)animals.set(a.kind,{a,key});
   if(key==='treefrogs'&&a.adult&&a.stripe>.4&&a.tint<.72)animals.set(a.kind,{a,key});
   if(key==='anoles'&&a.tint<.48&&a.len>.165)animals.set(a.kind,{a,key});
   const id=a.kind??a.speciesId;
   if(!animals.has(id))animals.set(id,{a,key});
  }
 }
 for(const key of ['springtails','carrionBeetles']){
  const a=[...coastal.sectorRecords.values()].flatMap(r=>r[key]??[]).filter(a=>a.present).sort((a,b)=>b.size-a.size)[0];
  if(a)animals.set(a.kind,{a,key});
 }
 // Sample the wrack line at night when more isopods are on the surface.
 const strand=new Wetland(2187,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:200,solarHour:0},null,1,initialRunup);
 const nightShore=new CoastalFaunaSim(2187);
 nightShore.habitatTravel=true;
 nightShore.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 nightShore.ecology.reset(strand.seed,strand.climate);
 nightShore.spawnSector(0,strand,'gulf');
 const isopod=nightShore.sectorRecords.get('gulf:0').isopods.filter(a=>a.present).sort((a,b)=>b.size-a.size)[0];
 if(isopod)animals.set(isopod.kind,{a:isopod,key:'isopods'});
 // The flightless hunters come out where that night's wrack still supports flies.
 nightShore.spawnSector(4,strand,'gulf');
 const shoreFly=[...coastal.agents,...nightShore.agents].filter(a=>a.speciesId==='shore-fly')
  .sort((a,b)=>b.len-a.len)[0];
 if(shoreFly)animals.set(shoreFly.speciesId,{a:shoreFly});
 const rove=nightShore.sectorRecords.get('gulf:4').roveBeetles.find(a=>a.present);
 if(rove)animals.set(rove.kind,{a:rove,key:'roveBeetles'});
 const earwigs=nightShore.sectorRecords.get('gulf:4').earwigs.filter(a=>a.present);
 const earwig=earwigs.find(a=>a.curved)??earwigs[0];
 if(earwig)animals.set(earwig.kind,{a:earwig,key:'earwigs'});
 // Survey the short spring flight separately from the summer census.
 const spring=new Wetland(2187,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:78},null,1,initialRunup);
 const early=new CoastalFaunaSim(2187);
 early.habitatTravel=true;
 early.marshAssets=reeds.assets;
 early.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 early.ecology.reset(spring.seed,spring.climate);
 early.spawnSector(0,spring,'gulf');
 const winter=new Wetland(2187,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:21,solarHour:1},null,1,initialRunup);
 const bay=new CoastalFaunaSim(2187);
 bay.smallBedWildlife=bay.habitatTravel=bay.articulatedBirds=true;
 bay.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 bay.ecology.reset(winter.seed,winter.climate);
 bay.spawnSector(1,winter,'bay');
 bay.spawnSector(0,winter,'gulf');
 const warbler=bay.sectorRecords.get('gulf:0').warblers.find(a=>a.present);
 if(warbler)animals.set(warbler.kind,{a:warbler,key:'warblers'});
 bay.spawnSector(0,winter,'bay');
 for(const key of ['coffeeSnails','marshIsopods']){
  const a=[...bay.sectorRecords.values()].flatMap(r=>r[key]??[]).filter(a=>a.present).sort((a,b)=>b.size-a.size)[0];
  if(a)animals.set(a.kind,{a,key});
 }
 const redhead=bay.sectorRecords.get('bay:0').redheads.find(a=>a.present&&a.drake);
 if(redhead)animals.set(redhead.kind,{a:redhead,key:'redheads'});
 const sardine=bay.sectorRecords.get('bay:1').sardines.find(a=>a.present&&a.adult);
 if(sardine)animals.set(sardine.kind,{a:sardine,key:'sardines'});
 const scaup=bay.sectorRecords.get('bay:1').scaup.find(a=>a.present&&a.drake);
 if(scaup)animals.set(scaup.kind,{a:scaup,key:'scaup'});
 const pink=coastal.sectorRecords.get('gulf:0').pinks.find(a=>a.present);
 if(pink)animals.set(pink.kind,{a:pink,key:'pinks'});
 const drake=early.sectorRecords.get('gulf:0').teal.find(a=>a.present&&a.drake);
 if(drake)animals.set(drake.kind,{a:drake,key:'teal'});
 early.smallBedWildlife=true;
 early.spawnSector(0,spring,'bay');
 const fiddler=early.agents.find(a=>a.speciesId==='gulf-marsh-fiddler'&&a.sex==='M'&&a.lifeStage==='adult'&&a.state==='waving');
 if(fiddler)animals.set(fiddler.speciesId,{a:fiddler});
 const cutter=early.agents.filter(a=>a.speciesId==='purple-marsh-crab'&&a.alertStage!==3&&a.lifeStage==='adult')
  .sort((a,b)=>b.accent[2]-a.accent[2])[0];
 if(cutter)animals.set(cutter.speciesId,{a:cutter});
 const climber=early.agents.find(a=>a.speciesId==='marsh-tree-crab'&&a.lifeStage==='adult');
 if(climber)animals.set(climber.speciesId,{a:climber});
 const bee=early.sectorRecords.get('gulf:0').blueberryBees.find(a=>a.present);
 if(bee)animals.set(bee.kind,{a:bee,key:'blueberryBees'});
 const dunes=new Wetland(2187,undefined,null,1,initialRunup);
 Object.assign(dunes.climate,{dayOfYear:115,solarHour:8.2,airTemperature:24});
 const foragers=new CoastalFaunaSim(2187);
 Object.assign(foragers,{habitatTravel:true,marshAssets:reeds.assets,ecology:new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true})});
 foragers.ecology.reset(dunes.seed,dunes.climate);
 foragers.spawnSector(1,dunes,'gulf');
 const miner=foragers.sectorRecords.get('gulf:1').miningBees.find(a=>a.present);
 if(miner)animals.set(miner.kind,{a:miner,key:'miningBees'});
 const urchins=new Set(['arbacia-urchin','heart-urchin']);
 const browsers=new Set(['longnose-spider-crab','skeleton-shrimp']);
 const burrowers=new Set(['burrowing-mud-shrimp','parchment-tube-worm']);
 coastal.articulatedWorms=true;
 coastal.spawnSector(0,land,'bay');
 // The edge of the next meadow gives a sight line to both pincers.
 coastal.spawnSector(-1,land,'bay');
 for(let i=5;i<9;i++){
  coastal.spawnSector(i,land,'gulf');
  if([...urchins].every(id=>coastal.agents.some(a=>a.speciesId===id)))break;
 }
 for(const id of ['least-tern','black-skimmer','great-blue-heron','snowy-egret','willet','ruddy-turnstone','semipalmated-plover','gulf-pipefish','lined-seahorse','tube-amphipod',...browsers,...burrowers,...urchins,'snowy-plover']){
  const a=coastal.agents.find(a=>a.speciesId===id&&(id!=='lined-seahorse'||a.sectorKey==='bay:0')&&
    (id!=='longnose-spider-crab'||a.sectorKey==='bay:-1'));
  if(a)animals.set(id,{a,pockets:coastal.sectorRecords.get(a.sectorKey)?.pockets,galleries:coastal.sectorRecords.get(a.sectorKey)?.galleries});
 }
 const arrow=coastal.agents.filter(a=>a.arrow&&a.arrow.grip>0)
  .sort((a,b)=>b.len*b.sizeScale-a.len*a.sizeScale)[0];
 if(arrow)animals.set(arrow.speciesId,{a:arrow});
 const bayHermit=coastal.agents.filter(a=>a.speciesId==='bay-hermit-crab'&&a.hermit)
  .sort((a,b)=>b.len*b.sizeScale-a.len*a.sizeScale)[0];
 if(bayHermit)animals.set(bayHermit.speciesId,{a:bayHermit});
 const marsh=coastal.sectorRecords.get('bay:0');
 // Choose a mature cluster and keep its supporting culm in this portrait.
 const rootOf=a=>marsh.bases.find(b=>b.id===a.baseId).stem;
 const neighbours=a=>marsh.encrusters.filter(b=>b.byssus&&rootOf(a).id===rootOf(b).id);
 const spread=a=>neighbours(a).reduce((sum,b)=>sum+b.len,0)+a.len;
 const mussel=marsh.encrusters?.filter(a=>a.byssus&&a.alive).sort((a,b)=>spread(b)-spread(a))[0];
 if(mussel)animals.set(mussel.speciesId,{a:mussel});
 let drill,reef,reefKey,porcelain;
 for(const [sector,r] of coastal.sectorRecords){
  for(const a of r.encrusters??[])if(a.sandShell&&a.alive&&!a.falling){
   const score=(a.siphons?a.len*(1-a.burial/a.height)**3:a.len)*(.12+.88*a.extend)/(1+Math.abs(a.y+.48));
   if(score>(animals.get(a.speciesId)?.score??0))animals.set(a.speciesId,{a,sector,score});
  }
  for(const a of r.encrusters??[])if(a.speciesId==='dwarf-sea-hare'&&a.alive){
   const score=a.ny*a.len*(.25+.75*a.reach)/(1+Math.abs(a.y+.12));
   if(score>(animals.get(a.speciesId)?.score??0))animals.set(a.speciesId,{a,sector,score});
  }
  for(const a of r.encrusters??[])if(a.reefMobile&&a.alive&&!a.falling){
   const previous=animals.get(a.speciesId);
   const visible=a.len*(a.refuge?.25:1)*a.ny;
   // Prefer the shallow bank for the small walker. Leave the other
   // residents on their original shelf survey.
   const score=a.speciesId==='marsh-mud-crab'?visible/(.04+Math.max(0,sea.seaLevel-a.y)):
    visible*(a.swim||a.speciesId==='double-crab'?1:1+.8*a.rank);
   if(!previous||score>previous.score)animals.set(a.speciesId,{a,sector,score});
  }
  for(const a of r.encrusters??[])if(a.speciesId==='green-porcelain-crab'&&!a.refuge&&a.openness>.8&&
   (!porcelain||a.len>porcelain.a.len))porcelain={a,sector,r};
  for(const a of r.encrusters??[])if(a.speciesId==='atlantic-oyster-drill'&&(!drill||a.state==='boring'&&drill.state!=='boring')){
   drill=a;reef=r;reefKey=sector;
  }
 }
 if(porcelain)animals.set(porcelain.a.speciesId,porcelain);
 if(drill)animals.set(drill.speciesId,{a:drill});
 bottom.smallBedWildlife=true;
 bottom.spawnSector(0,land,'gulf');
 for(const a of bottom.agents)if(a.walk&&a.lifeStage==='adult')animals.set(a.speciesId,{a});
 bottom.spawnSector(-2,land,'bay');
 const young=new Map();
 bottom.sketchWildlife=true;bottom.subtidalLife=true;bottom.pelagicNight=true;
 for(let i=1;i<=5;i++)for(const band of ['gulf','bay'])bottom.spawnSector(i,land,band);
 for(const id of Object.keys(development)){
  const residents=bottom.agents.filter(a=>a.speciesId===id);
  // A female blue crab has contrasting red tips. A male fiddler has one enlarged claw.
  const sex={'fiddler-crab':'M','blue-crab':'F'}[id];
  const adult=residents.find(a=>a.lifeStage==='adult'&&(!sex||a.sex===sex));
  const juvenile=residents.find(a=>a.lifeStage==='juvenile');
  if(adult)animals.set(id,{a:adult});
  if(juvenile)young.set(id,juvenile);
 }
 const hermits=bottom.agents.filter(a=>a.speciesId==='hermit-crab'&&a.hermit);
 const bead=bottom.agents.find(a=>a.speciesId==='bead-hermit'&&a.lifeStage==='adult');
 if(bead)animals.set(bead.speciesId,{a:bead});
 const firstBead=bottom.agents.find(a=>a.speciesId==='bead-hermit'&&a.hermit.stage===0);
 if(firstBead)young.set(firstBead.speciesId,firstBead);
 // Use the same initial proportions as a hatchling leaving the dune nest.
 const runner=animals.get('racerunner')?.a;
 if(runner)young.set('racerunner',{...runner,...racerunnerHatchling,age:0});
 const giant=hermits.find(a=>a.hermit.home.form===2&&a.hermit.home.len>.25);
 const small=hermits.find(a=>a.hermit.home.spiral&&a.len*a.sizeScale>.047);
 if(giant&&small){
  animals.set('hermit-crab',{a:giant});young.set('hermit-crab',small);
 }
 const sites=new Map();
 const grasses=new Map([['seagrass-bed','turtle'],['shoal-grass','shoal'],['manatee-grass','manatee'],['widgeon-grass','widgeon']]);
 const crown=findShoot(land,land.transectViewpoints().nearshore.target,'star-grass');
 if(crown)sites.set('star-grass',{...crown,r:.023});
 const bestBed=new Map();
 const subjects=['white-coral','crown-coral','live-sea-star','seagrass-bed','shoal-grass','manatee-grass','widgeon-grass','sea-whip','sea-sponge','pen-shell','live-sand-dollar','benthic-algae','algal-crust','pore-sponge','sea-star','sargassum-wrack','ribbed-valve','pen-nacre','shell-calc','sand-dollar'];
 const seen=new Set();
 for(let i=0;i<90&&sites.size<subjects.length+Number(!!crown);i++)for(const d of [-44,-21,-60,6,14,245,270]){
  const [x,z]=worldAtShore(land,d,(i%2?-i:i)*REED_TILE*.5);
  const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE);
  if(seen.has(tx+','+tz))continue;
  seen.add(tx+','+tz);
  const tile=coastalPropsForTile(land,tx,tz,null,true,true,true);
  for(const item of tile.items){
   const id=item.materialId;
   // Frame a naturally occurring stand with enough water over it for a
   // submerged camera. Prefer neighbours of the same growth form.
   if(grasses.has(id)){
    if(item.y>sea.seaLevel-(id==='widgeon-grass'?.38:.64))continue;
    const bed=meadowSite(land,item.x,item.z);
    // The narrowest blades are clearest at the edge of an open patch.
    const density=id==='widgeon-grass'?1-bed.cover:bed.cover;
    const score=bed.cover?density*(bed[grasses.get(id)]??0)/(bed.turtle+bed.shoal+bed.manatee+(bed.widgeon??0)+(bed.star??0)):0;
    if(score>(bestBed.get(id)??-1)){
     bestBed.set(id,score);
     sites.set(id,item);
    }
    continue;
   }
   // Look down on a rooted fork against open sediment. At a grazing
   // angle the neighboring meadow can fill the entire foreground.
   if(id==='benthic-algae'){
    if(item.form!=='rooted'||item.y>sea.seaLevel-.55)continue;
    const score=item.r*(1-meadowSite(land,item.x,item.z).cover);
    if(score>(bestBed.get(id)??-1)){
     bestBed.set(id,score);sites.set(id,item);
    }
    continue;
   }
   // Pair the live exterior with a naturally cup-up shell on dry sand.
   if(id==='shell-calc'&&(item.anchor?.origin!=='coquina-shell'||!item.concave||item.y<sea.seaLevel+.15))continue;
   if(id==='sand-dollar'&&item.y<sea.seaLevel+.4)continue;
   if(id==='sargassum-wrack'&&(!item.anchor?.wrackBank||wrackSize(item.anchor,g.ecology)<.78))continue;
   if(subjects.includes(id)&&!sites.has(id)&&originPresent(item.anchor,g.ecology))sites.set(id,item);
  }
 }
 // Survey the same aged holdfast sites as the shore physics. Resolve
 // the selected recruit in the portrait scene only when it is requested.
 const greenAlgae=new Set(['mermaids-wineglass','green-sea-grapes']);
 const plots={ecology:{sketchWildlife:true,ecoHours:g.ecology.ecoHours,resources:g.ecology.resources},
  dynamicGroups:new Map(),settledEdits:new Map(),setRecruit(l,s,p,scale){
   const id=p.form==='sheet'?'sea-lettuce':p.species;
   if(!id||p.ny<.74||p.y>sea.seaLevel-.4)return;
   const score=scale*p.ny/(1+Math.abs(p.y+1.05))*(p.soft?1.3:1);
   if(score>(sites.get(id)?.score??0))sites.set(id,{p,scale,score});
  }};
 const survey={land,sea,props:plots,sim:{}};
 for(const key of seen){
  const [i,j]=key.split(',').map(Number);
  trackMinerals(survey,key,coastalPropsForTile(land,i,j,null,true,true,true));
  if(survey.mineralBeds.size>240)break;
 }
 observeSettlement(survey,1);
 // Resolve real occupied sites without adding to any food pool.
 for(let i=0;i<32&&!sites.has('spionid');i++){
  const [x,z]=worldAtShore(land,-25,i*4);
  visitTubeWorms(land,g.ecology,{x,y:land.height(x,z),z},w=>{
   if(w.feeding>.4)sites.set('spionid',{...w,r:.025});
  });
 }
 const [rx,rz]=worldAtShore(land,-26,0);
 const drift=raftView(land,sea,g.ecology,{x:rx,y:sea.seaLevel,z:rz},60,worldAtShore);
 if(drift)sites.set('floating-sargassum',drift);
 sites.set('epiphytes',sites.get('seagrass-bed'));
 // Look across the seaward undercut from the sand. This ledge is part
 // of the ordinary seed 2187 shoreline and stays fixed when the bed moves.
 sites.set('algal-crust',{x:-831.93,y:.44,z:299.91,r:.30});
 const hammock=new Map();
 // Keep small foredune subjects clear of the wave runup at high water.
 const ridge=Array.from({length:24},(_,i)=>worldAtShore(land,24+1.5*i,3))
  .sort((a,b)=>land.height(...b)-land.height(...a))[0];
 hammock.set('common-buckeye',ridge);
 hammock.set('gulf-fritillary',ridge);
 hammock.set('saltmarsh-moth',ridge);
 hammock.set('eastern-pondhawk',ridge);
 hammock.set('american-sand-wasp',ridge);
 hammock.set('southeastern-blueberry-bee',ridge);
 hammock.set('mining-bee',ridge);
 for(const id of ['pickerelweed','gulf-coast-spikerush','duck-potato','southern-cattail','maidencane','sand-cordgrass']){
  const pond=land.crownView(reeds.assets,land.transectViewpoints().swale.target,id,reeds.placed);
  if(!pond)continue;
  const [x,,z]=pond.target;
  hammock.set(id,[x,z]);
  if(id==='gulf-coast-spikerush'||id==='duck-potato'||id==='southern-cattail'||id==='maidencane'||id==='sand-cordgrass'){
   // Look along the bank for exposed bases and complete stems.
   const patch=land.crowns(Math.floor(x/REED_TILE),Math.floor(z/REED_TILE),reeds.assets);
   const bank=patch.filter(p=>p.speciesId===id&&p.y>sea.height(p.x,p.z)+.01)
    .sort((a,b)=>a.y-b.y)[0];
   if(bank)hammock.set(id,[bank.x,bank.z]);
   if(id==='southern-cattail')hammock.set('green-treefrog',hammock.get(id));
  }
 }
 for(const id of ['needle-palm','dwarf-palmetto','myrtle-oak','chapman-oak','woody-goldenrod','frostweed','adams-needle','coastalplain-honeycombhead','yaupon-holly','sand-holly','red-bay','sparkleberry','gopher-apple','dune-blueberry','beach-bean','beach-croton','seaside-spurge','seabeach-amaranth','dune-sandspur','blanketflower','beach-evening-primrose','coastal-groundcherry','seaside-goldenrod','cabbage-palm','saw-palmetto','sea-oats','bitter-panic','smooth-cordgrass','needlerush','saltmarsh-bulrush']){
  const zone=['smooth-cordgrass','needlerush','saltmarsh-bulrush'].includes(id)?'lagoon':['sea-oats','bitter-panic','beach-bean','beach-croton','seaside-spurge','seabeach-amaranth','dune-sandspur','blanketflower','beach-evening-primrose','coastal-groundcherry','seaside-goldenrod'].includes(id)?'foredune':'scrub';
  const [x,z]=worldAtShore(land,zone==='lagoon'?224:id==='beach-bean'||id==='seabeach-amaranth'?18:id==='dune-sandspur'?24:36,3);
  const vp=land.crownView(reeds.assets,zone==='scrub'?land.transectViewpoints().scrub.target:[x,0,z],id,reeds.placed);
  if(vp)hammock.set(id,[vp.target[0],vp.target[2]]);
 }
 // Use the same open patch of scrub for the woody specimens. Looking
 // over the crest at their source trees hides the lower trunk.
 const woody=['sand-pine','sand-live-oak','rosemary','southern-live-oak','southern-magnolia'];
 for(const id of woody)hammock.set(id,hammock.get('saw-palmetto'));
 // The spreading branches need a wider clearing than the scrub shrubs.
 hammock.set('southern-live-oak',worldAtShore(land,119,-57));
 // Compare the two low scrub shrubs in the same clearing.
 if(hammock.has('dune-blueberry'))hammock.set('woody-goldenrod',hammock.get('dune-blueberry'));
 const patch=seedEncrusters(land,1,worldAtShore,null,g.ecology,true,gulfOysterMix);
 for(let i=0;i<90;i++)stepEncrusters(patch,'gulf:1',1/60,{land,ecology:g.ecology,sea,seaLevel:sea.seaLevel,waterHeightAtFn:(s,l,x,z)=>s.height(x,z)});
 const colony=patch.encrusters.filter(a=>a.plume>.6).sort((a,b)=>b.len-a.len)[0]??patch.encrusters[0];
 animals.set(barnacle,{a:colony});
 const oyster=patch.encrusters.filter(a=>a.speciesId==='eastern-oyster').sort((a,b)=>b.len-a.len)[0];
 // Find an exposed lid in the live census without peeling off its tenants.
 const candidates=[];
 for(const [key,{encrusters=[]}] of coastal.sectorRecords){
  const occupied=new Set(encrusters.filter(a=>a.cement&&a.hostShell).map(a=>a.hostShell));
  for(const a of encrusters)if(a.crested&&a.cement&&a.alive){
   candidates.push({key,encrusters,a,score:a.len*a.ny*(occupied.has(a.id)?.3:1)});
  }
 }
 const crestSite=candidates.sort((a,b)=>b.score-a.score)[0],crested=crestSite?.a;
 if(crested)animals.set(crested.speciesId,{a:crested});
 if(oyster)animals.set(oyster.speciesId,{a:oyster});
 const hooked=patch.encrusters.filter(a=>a.hostShell&&a.cement).sort((a,b)=>b.len-a.len)[0];
 if(hooked)animals.set(hooked.speciesId,{a:hooked});
 for(const a of bottom.agents)if(a.decomposer&&!animals.has(a.speciesId))animals.set(a.speciesId,{a});
 for(let i=-1;i>=-12&&[...nightCommunity.keys()].some(id=>!animals.has(id));i--){
  bottom.spawnSector(i,land,'gulf');
  for(const a of bottom.agents)if(a.decomposer&&!animals.has(a.speciesId))animals.set(a.speciesId,{a});
 }
 // Survey settled adults without moving a pearl or changing the light response.
 const shelf=resolveEffectiveLand(land,{sandTerrain:view.activePhysics?.sandTerrain??{base:view.sand,version:0}});
 for(let i=0;i<48&&!animals.has(giantPearl.id);i++){
  const bed=shellBedAt(shelf,i,shelf.seed,true);
  // Frame the whole animal without putting the camera above the waves.
  const p=bed.find(a=>a.loose&&a.len>.18&&bed.some(b=>b.hinge&&b.x===a.x&&b.y<-.63*b.len));
  if(!p)continue;
  const a=bed.find(b=>b.hinge&&b.x===p.x&&b.z===p.z);
  const shellBed=[a,p];
  animals.set(giantClam.id,{a,shellBed});
  animals.set(giantPearl.id,{a:p,shellBed});
 }
 for(const {id} of vaultKinds){
  const a=findVault(sim,land,id,{x:0,z:0});
  if(a)animals.set(id,{a});
 }
 // Keep the full span of this tall resident within the lamp's near field.
 const masked=bottom.agents.filter(a=>nightCommunity.get(a.speciesId)?.form==='mask').sort((a,b)=>a.height-b.height);
 if(masked.length)animals.set(masked[0].speciesId,{a:masked[0]});
 const rafts=[],habitat={land,sea,seaLevel:sea.seaLevel,ecology:g.ecology,time:0,worldAtShoreFn:worldAtShore};
 for(let sectorIdx=-3;sectorIdx<4;sectorIdx++){
  const rec={sectorIdx,seagrass:sim.sectorRecords.get('gulf:'+sectorIdx)?.seagrass};
  openRaftHabitat(rec,habitat);
  rafts.push(rec);
 }
 for(const sp of raftSpecies){
  const young=rafts.map(r=>({raftAnimals:r.raftAnimals.filter(a=>a.paddles?a.stage==='juvenile':!a.file?.settled)}));
  const portrait=findSwimmer(young,sp.id,{x:rx,z:rz},habitat);
  const adult=sp.paddles?null:findSwimmer(rafts,sp.id,{x:rx,z:rz},habitat,'adult');
  if(portrait)animals.set(sp.id,{a:portrait.subject,portrait,adult});
 }
 // Only survey the wider coastline for the extra brood photograph.
 function broodPortrait(id){
  const carrying=r=>({raftAnimals:r.raftAnimals.filter(a=>a.shellCycle?.incubation>.7*incubation)});
  const origin={x:rx,z:rz},angle={...habitat,broodView:true};
  let adult=findSwimmer(rafts.map(carrying),id,origin,angle,'adult');
  for(let i=4;i<=120&&(!adult||adult.penalty>.15);i++){
   for(const sectorIdx of [-i,i]){
    const rec={sectorIdx};
    openRaftHabitat(rec,habitat);
    const view=findSwimmer([carrying(rec)],id,origin,angle,'adult');
    if(view&&(!adult||view.penalty<adult.penalty))adult=view;
   }
  }
  return adult;
 }
 const ids=[...plants.keys(),...animals.keys(),...sites.keys()];
 const info=()=>[ids,view.liveStudio,view.studioClock.paused,renderer.domElement.width,renderer.domElement.height,land.seed];
 reeds.streamCanopy=false;
 const saplings=library.assets.filter(a=>(a.ecology?.branchingSprays||a.ecology?.terminalSprays)&&a.id.endsWith('-young'));
 reeds.configure([...plants.values(),...saplings],library.materials,[]);
 land.crowns=()=>[];
 const wildlife=fauna.sim;
 wildlife.carcasses=[];
 let allowProps=true;
 const update=props.update.bind(props);
 props.update=(...args)=>{
  update(...args);
  if(!allowProps){props.mesh.visible=false;props.softMesh.visible=false;}
 };
 const aa=view.antialias?.mode??'off';
 function take(id,maskRank,exposure={}){
  let attached;
  // The first draw installs this world's terrain and clears any old
  // settlement journal. Do that before selecting a submerged recruit.
  if(sites.get(id)?.p&&props.lastSeed!==land.seed)draw.call(view);
  const fisher=id==='black-skimmer'||id==='least-tern';
  setAntialias(view,(fisher||urchins.has(id)||browsers.has(id)||burrowers.has(id)||greenAlgae.has(id)||id==='shore-fly'||id==='kelp-fly'||id==='semipalmated-plover'||id==='adams-needle'||id==='coastalplain-honeycombhead'||id==='frostweed'||id==='ruddy-turnstone'||id==='marsh-tree-crab'||id==='purple-marsh-crab'||id==='bluefish'||id==='scaled-sardine'||id==='redhead'||id==='lesser-scaup'||id==='pink-shrimp'||id==='arrow-shrimp'||id==='bay-hermit-crab'||id==='woody-goldenrod'||id==='chapman-oak'||id==='sparkleberry'||id==='red-bay'||id==='sand-holly'||id==='marsh-mud-crab'||id==='sand-cordgrass'||id==='tube-amphipod'||id==='star-grass'||id==='double-crab'||id==='lined-seahorse'||id==='gulf-fritillary'||id==='saltmarsh-moth'||id==='common-buckeye'||id==='seaside-spurge'||id==='seabeach-amaranth'||id==='dune-sandspur'||id==='american-bird-grasshopper'||id==='wrack-springtail'||id==='carrion-beetle'||id==='rove-beetle'||id==='beach-earwig'||id==='coffee-bean-snail'||id==='saltmarsh-isopod'||id==='wrack-isopod'||id==='sea-lettuce'||id==='dwarf-sea-hare'||animals.get(id)?.a.infauna||id==='southern-quahog'||id==='lightning-whelk'||id==='gulf-coast-spikerush'||id==='water-strider'||id==='backswimmer'||id==='diving-beetle'||id==='giant-water-bug'||id==='maidencane'||id==='duck-potato'||id==='southern-cattail'||id==='green-treefrog'||id==='mining-bee'||id==='beach-evening-primrose'||id==='southeastern-blueberry-bee'||id==='dune-blueberry'||id==='american-sand-wasp'||id==='blanketflower'||id==='eastern-pondhawk'||id==='yellow-rumped-warbler'||id==='northern-mockingbird'||id==='yaupon-holly'||id==='green-anole'||id==='gopher-apple')?'ssaa':aa);
  g.sectionSubject=null;
  wildlife.land=land;
  allowProps=browsers.has(id)||sites.has(id)&&id!=='spionid';
  const wader=id==='semipalmated-plover'||id==='ruddy-turnstone'||id==='great-blue-heron'||id==='willet'||id==='snowy-egret'||id==='sanderling'||id==='wilsons-plover'||id==='snowy-plover'||id==='american-oystercatcher';
  const light=land.climate;
  if(id==='beach-evening-primrose')land.setClimate({...light,solarHour:exposure.solarHour??8.9},view.groundSurface);
  // Winter plumage for the sanderling, nesting season for the plover.
  const autumn=id==='coastalplain-honeycombhead'||id==='frostweed'||id==='woody-goldenrod'||id==='seaside-goldenrod'||id==='common-buckeye'||id==='gulf-fritillary'||id==='saltmarsh-moth';
  if(exposure.spring)land.setClimate({...light,dayOfYear:78},view.groundSurface);
  if(id==='red-bay'||id==='sand-holly'||id==='chapman-oak')land.setClimate({...light,dayOfYear:267},view.groundSurface);
  if(id==='yaupon-holly'||id==='sparkleberry')land.setClimate({...light,dayOfYear:316},view.groundSurface);
  if(id==='sand-cordgrass')land.setClimate({...light,dayOfYear:109},view.groundSurface);
  if(id==='dune-sandspur')land.setClimate({...light,dayOfYear:276},view.groundSurface);
  if(id==='southern-live-oak')land.setClimate({...light,dayOfYear:291},view.groundSurface);
  if(id==='southern-magnolia')land.setClimate({...light,dayOfYear:exposure.dayOfYear??149},view.groundSurface);
  if(id==='adams-needle')land.setClimate({...light,dayOfYear:153},view.groundSurface);
  if(autumn)land.setClimate({...light,dayOfYear:exposure.dayOfYear??(id==='woody-goldenrod'?281:263)},view.groundSurface);
  if(id==='semipalmated-plover')land.setClimate({...light,dayOfYear:96},view.groundSurface);
  if(id==='ruddy-turnstone')land.setClimate({...light,dayOfYear:126},view.groundSurface);
  if(id==='sanderling')land.setClimate({...light,dayOfYear:26},view.groundSurface);
  const nocturnal=nightCommunity.get(id);
  const mask=maskRank!=null&&nocturnal?.form==='mask';
  const bask=id==='diamondback-terrapin';
  const record=animals.get(id);
  if(exposure.adult&&record?.a.paddles)record.adult??=broodPortrait(id);
  const portrait=exposure.adult?record.adult:record?.portrait;
  if(exposure.adult&&!portrait)throw Error('No adult in shelf survey');
  let subject=portrait?.subject??record?.a;
  if(subject?.infauna){
   // Photograph a recently uncovered animal as it digs back in. The
   // established population keeps its own pose and food inventory.
   subject=structuredClone(subject);
   liftEncruster(subject,subject.x,subject.bedY+.68*subject.height,subject.z);
   const plot={encrusters:[subject],sandBed:sandSurvey()};
   const water=waterFood(coastal.ecology,record.sector);
   const dt=1/30,h=.08*dt;
   for(let j=0;j<104;j++){
    const batch=prepareSand(plot,land,water,()=>sea.seaLevel,h,dt);
    feedSand(batch,land,water,h,dt,null,1);
    if(subject.extend>.52&&subject.burial>.09*subject.height)break;
   }
  }
  const [sx,sz]=hammock.get(id)??(subject?.clubbed?worldAtShore(land,14,1):worldAtShore(land,subject?.walk?4:bask?17:14,3));
  const box=new Box3();
  const terminals=[];
  const dir=new Vector3(.36,.46,1);
  const woodlandTree=id==='southern-live-oak'||id==='southern-magnolia';
  const margin=id==='southern-live-oak'?1.27:id==='southern-magnolia'?1.14:id==='sparkleberry'?1.28:id==='red-bay'?1.19:id==='adams-needle'||id==='coastalplain-honeycombhead'||id==='frostweed'||id==='woody-goldenrod'?1.14:id==='chapman-oak'?1.295:id==='bay-hermit-crab'?1.54:id==='bead-hermit'?1.43:id==='racerunner'?1.36:young.has(id)?1.31:id==='hobbleshell'?1.36:animals.get(id)?.a.walk?1.26:wader?1.19:animals.get(id)?.a.crabRig?1.68:1.43;
  wildlife.agents=[];
  wildlife.sectorRecords=new Map();
  reeds.instances=[];reeds.placed=[];reeds.placedSet=new Set();reeds.signature=undefined;
  if(plants.has(id)){
   const asset=exposure.young?saplings.find(a=>a.speciesId===id):plants.get(id);
   props.contact.update(land,{x:sx,z:sz},view.sand,view.activePhysics?.sandTerrain);
   if(!asset)throw Error('Missing plant form for '+id);
   const base=new Vector3(sx,props.contact.height(sx,sz),sz);
   const specimen={id:'specimen',speciesId:id,size:asset.ecology?.naturalScale??1};
   varyCrowns(land.seed,[specimen]);
   const scale=specimen.size;
   // Frame the visible surface, but root the plant on the underlying bed.
   // The vegetation shader applies the local sand displacement once.
   const ins={id:'specimen',assetId:asset.id,transform:{position:[sx,land.height(sx,sz),sz],rotation:[0,0,0],scale:[scale,scale,scale]}};
   reeds.instances=[ins];
   reeds.placed=[plantedCrown(ins,reeds.assets.indexOf(asset))];
   reeds.placed[0].hueShift=specimen.hueShift;
   reeds.placed[0].leafSite=leafHabitat(id,land.environment(sx,sz));
   reeds.placedSet=new Set(reeds.placed);
   for(const p of asset.parts){
    const m=reedPartMatrix(p);
    if(exposure.terminal!=null)for(const mark of p.marks){
     if(mark.terminalCohort!==exposure.terminal)continue;
     const end=new Vector3(...mark.root).addScaledVector(new Vector3(...mark.axis),mark.length)
      .addScaledVector(new Vector3(...mark.up),.48*mark.length*mark.curl);
     terminals.push(end.applyMatrix4(m).multiplyScalar(scale).add(base));
    }
    for(const point of [new Vector3(),new Vector3(0,p.stamps[0].size[1]*2,0),
     ...(p.marks??[]).map(mark=>new Vector3(...mark.root).addScaledVector(new Vector3(...mark.axis),mark.length))]){
     box.expandByPoint(point.applyMatrix4(m).multiplyScalar(scale).add(base));
    }
   }
   dir.y=id==='beach-bean'?1.06:id==='sea-oxeye'?1.05:woody.includes(id)?.42:box.max.y-base.y>1?.13:.58;
   // Leave space for leaves and flowers that extend beyond the stem tips.
   const marginByPlant={'southern-live-oak':.042,'southern-magnolia':.044,'adams-needle':.042,'coastalplain-honeycombhead':.052,frostweed:.044,'woody-goldenrod':.055,'chapman-oak':.05,sparkleberry:.05,'red-bay':.045,'sand-holly':.07,maidencane:.05,'sand-cordgrass':.05,'southern-cattail':.07,'duck-potato':.08,'gopher-apple':.065,'dune-blueberry':.07,'seaside-goldenrod':.05,'beach-croton':.08,'seabeach-amaranth':.058,'dune-sandspur':.08,'seaside-spurge':.08,'beach-evening-primrose':.06,blanketflower:.09,'coastal-groundcherry':.075,'beach-bean':.085,'beach-elder':.18,'sea-rocket':.075,'saltmeadow-cordgrass':.065,rosemary:.065};
   const pad=marginByPlant[id];
   if(pad){
    const size=box.getSize(new Vector3());
    box.expandByScalar(pad*Math.max(size.x,size.y,size.z));
   }
  }else if(record?.shellBed){
   const [a,p]=record.shellBed,L=a.len,c=Math.cos(a.yaw),s=Math.sin(a.yaw);
   wildlife.sectorRecords.set(gulfSector(a),{shellBed:record.shellBed});
   const pearl=subject===p;
   if(pearl)dir.set(c+.18*s,.79,s-.18*c);
   else dir.set(.46*c-.73*s,.53,.46*s+.73*c);
   const w=pearl?3.05*p.len:1.09*L;
   box.setFromCenterAndSize(new Vector3().copy(subject),new Vector3(w,w*.52,w));
   if(!pearl)box.translate(new Vector3(0,.05*L,0));
  }else if(subject?.sandShell){
   // Keep the grass canopy out of portraits taken at the sediment line.
   allowProps=!subject.infauna;
   wildlife.sectorRecords.set(record.sector,{encrusters:[subject]});
   const {len:L,yaw,siphons}=subject,c=Math.cos(yaw),s=Math.sin(yaw);
   if(subject.infauna)dir.set(.12*c-s,.73,.12*s+c);
   else dir.set(.42*c+s,siphons?1.25:.72,.42*s-c);
   const w=siphons?1.02:1.26;
   box.setFromCenterAndSize(new Vector3().copy(subject),new Vector3(w*L,.75*L,w*L));
   props.contact.update(land,subject,view.sand,view.activePhysics?.sandTerrain);
   box.translate(new Vector3(0,props.contact.height(subject.x,subject.z)-land.height(subject.x,subject.z)+(subject.infauna?.5*subject.burial:siphons?.21*L:0),0));
  }else if(id==='dwarf-sea-hare'&&subject){
   allowProps=true;
   wildlife.sectorRecords.set(record.sector,{encrusters:[subject]});
   const {len:L,yaw}=subject;
   dir.set(.45*Math.cos(yaw)-Math.sin(yaw),1.16,.45*Math.sin(yaw)+Math.cos(yaw));
   box.setFromCenterAndSize(new Vector3().copy(subject),new Vector3(1.14*L,.72*L,1.14*L));
  }else if(subject?.reefMobile){
   allowProps=true;
   wildlife.sectorRecords.set(record.sector,{encrusters:[subject]});
   const {yaw,len:L,swim}=subject,c=Math.cos(yaw),s=Math.sin(yaw);
   if(swim)dir.set(.24*c-s,.52,.24*s+c);
   else if(id==='marsh-mud-crab')dir.set(.92*c+.48*s,1.35,.92*s-.48*c);
   else if(id==='double-crab')dir.set(-s,4.5,c);
   else dir.set(c+.46*s,1.47,s-.46*c);
   const w=L*(swim?1.04:id==='double-crab'?3.5:3.19);
   box.setFromCenterAndSize(new Vector3().copy(subject),new Vector3(w,.32*w,w));
   props.contact.update(land,subject,view.sand,view.activePhysics?.sandTerrain);
   box.translate(new Vector3(swim?0:.1*L*c,shellBedOffset(subject,land,props.contact),swim?0:.1*L*s));
  }else if(id==='green-porcelain-crab'&&porcelain){
   allowProps=true;
   wildlife.sectorRecords.set(porcelain.sector,porcelain.r);
   const {a}=porcelain,L=a.len;
   dir.set(Math.cos(a.yaw)+.4*Math.sin(a.yaw),1.36,Math.sin(a.yaw)-.4*Math.cos(a.yaw));
   box.setFromCenterAndSize(new Vector3().copy(a),new Vector3(3.36*L,.9*L,3.50*L));
   box.translate(new Vector3(.22*L*Math.cos(a.yaw),0,.22*L*Math.sin(a.yaw)));
  }else if(id==='atlantic-oyster-drill'&&drill){
   allowProps=true;
   wildlife.sectorRecords.set(reefKey,reef);
   const r=drill.len;
   dir.set(Math.sin(drill.yaw)+.35*Math.cos(drill.yaw),.75,-Math.cos(drill.yaw)+.35*Math.sin(drill.yaw));
   box.setFromCenterAndSize(new Vector3().copy(drill),new Vector3(1.46*r,.86*r,1.48*r));
  }else if(id==='ribbed-mussel'&&mussel){
   wildlife.sectorRecords.set('bay:0',marsh);
   const stem=rootOf(mussel),asset=plants.get(stem.speciesId),scale=asset.ecology?.naturalScale??1;
   props.contact.update(land,stem,view.sand,view.activePhysics?.sandTerrain);
   const base=props.contact.height(stem.x,stem.z);
   const ins={id:stem.id,assetId:asset.id,transform:{position:[stem.x,base,stem.z],rotation:[0,0,0],scale:[scale,scale,scale]}};
   const crown=plantedCrown(ins,reeds.assets.indexOf(asset));
   const axis=stemFrame(crown,{marshAssets:reeds.assets},stem.partId);
   ins.transform.position[0]=crown.x+=stem.x-axis.x;
   ins.transform.position[2]=crown.z+=stem.z-axis.z;
   reeds.instances=[ins];reeds.placed=[crown];reeds.placedSet=new Set(reeds.placed);
   const {yaw,len}=mussel,c=Math.cos(yaw),s=Math.sin(yaw);
   dir.set(c-.83*s,1.85,s+.83*c);
   const center=new Vector3(stem.x+.25*len*(c-.83*s),base+.21*len,stem.z+.25*len*(s+.83*c));
   box.setFromCenterAndSize(center,new Vector3(1.64*len,len,1.64*len));
  }else if(id==='hooked-mussel'&&hooked){
   allowProps=true;
   wildlife.sectorRecords.set('gulf:1',patch);
   const {yaw,len,nx,ny,nz}=hooked;
   dir.set(nx-.22*Math.cos(yaw)-.55*Math.sin(yaw),ny,nz-.22*Math.sin(yaw)+.55*Math.cos(yaw));
   box.setFromCenterAndSize(new Vector3().copy(hooked),new Vector3(1.54*len,.74*len,1.42*len));
  }else if(id==='crested-oyster'&&crested){
   allowProps=true;
   wildlife.sectorRecords.set(crestSite.key,{encrusters:crestSite.encrusters});
   const {yaw,len,nx,ny,nz}=crested;
   dir.set(nx+.35*Math.cos(yaw)-.77*Math.sin(yaw),ny,nz+.35*Math.sin(yaw)+.77*Math.cos(yaw));
   box.setFromCenterAndSize(new Vector3().copy(crested),new Vector3(1.27*len,.7*len,1.14*len));
  }else if(id==='eastern-oyster'&&oyster){
   allowProps=true;
   wildlife.sectorRecords.set('gulf:1',patch);
   // Include the nearest neighbour so the different outlines and
   // hinge directions are visible in the same light.
   const p=new Vector3().copy(oyster);
   const next=patch.encrusters.filter(a=>a!==oyster&&a.speciesId===id)
    .sort((a,b)=>p.distanceToSquared(a)-p.distanceToSquared(b))[0];
   const r=oyster.len;
   if(next&&p.distanceTo(next)<2*r)p.lerp(next,.43);
   dir.set(.26,.51,.83);
   box.setFromCenterAndSize(p,new Vector3(2.17*r,.89*r,1.88*r));
  }else if(id===barnacle){
   allowProps=true;
   wildlife.sectorRecords.set('gulf:1',patch);
   const {x,y,z}=colony;
   dir.set(.39,.93,.52);
   box.set(new Vector3(x-.027,y-.012,z-.031),new Vector3(x+.027,y+.026,z+.021));
  }else if(portrait){
   const a=portrait.subject;
   wildlife.sectorRecords.set('gulf:0',{raftAnimals:[a]});
   const w=a.paddles?a.width*1.12:a.len*.59;
   box.set(new Vector3(a.x-w,a.y-.7*w,a.z-w),new Vector3(a.x+w,a.y+.7*w,a.z+w));
   dir.fromArray(portrait.position).sub(a);
  }else if(animals.has(id)){
   const {a:subject,key}=animals.get(id);
   let a=subject.walk?structuredClone(subject):{...subject};
   if(mask)a.rank=maskRank;
   const timber=id==='pink-thread'||id==='petal-mite'||id==='violet-lookout';
   if(timber){
    // Photograph a real log using the same contact as a live resident.
    const cache=new Map();
    const residents=sim.agents.filter(a=>a.speciesId===id);
    if(id==='violet-lookout')residents.sort((a,b)=>Math.abs(a.sectorIdx)-Math.abs(b.sectorIdx));
    for(const resident of residents){
     const candidate={...resident};
     props.assignSupport(candidate,land,cache);
     if(candidate.perch?.material!=='driftwood'||id==='violet-lookout'&&candidate.perch.radius<.046)continue;
     const seat=lookoutSeat(candidate);
     if(!seat)continue;
     if(id==='violet-lookout')mountLookout(candidate,seat,land);
     else if(!timberWalk(candidate,0,land,sea.seaLevel,false))continue;
     a=candidate;allowProps=true;break;
    }
   }
   const medium=REGIONAL_FAUNA.find(s=>s.id===id)?.medium;
   const wet=a.urchin||a.browse||a.arrow||id==='bay-hermit-crab'||dorsalRig(a)||nocturnal?.subtidal||shoreSketchById.get(id)?.swims||['submerged','swale-water'].includes(medium)||['visitors','mackerel','squid','croakers','spots','gulfFlounders','bluefish','mullet','menhaden','sardines'].includes(key);
   const diver=key==='scaup'||key==='redheads';
   const [x,z]=fisher?worldAtShore(land,-29,-9):diver||key==='pinks'||key==='sardines'?worldAtShore(land,-32,5):a.skate||a.oars||a.urchin||a.browse||a.arrow||id==='bay-hermit-crab'||id==='tube-amphipod'||burrowers.has(id)||dorsalRig(a)||(a.onPerch||a.underTimber)&&timber?[a.x,a.z]:wet&&!bask&&id!=='portuguese-man-o-war'?worldAtShore(land,nocturnal?.form==='mask'?-44:-115,4):[sx,sz];
   // Settle the staged walkers on the sand at the survey point, including
   // wind drift under each foot and the far ends of the club arms.
   if(a.clubbed||key==='springtails'||key==='carrionBeetles'||key==='roveBeetles'||key==='earwigs'||key==='isopods'||key==='coffeeSnails'||key==='marshIsopods'||key==='teal'||diver||id==='marsh-tree-crab'||id==='purple-marsh-crab'||id==='gulf-marsh-fiddler'||key==='miningBees'||key==='blueberryBees'||key==='treefrogs'||key==='sandWasps'||key==='pondhawks'||key==='buckeyes'||key==='duneWings'||key==='warblers'||key==='mockingbirds'||key==='anoles'){
    props.contact.update(land,{x,z},view.sand,view.activePhysics?.sandTerrain);
    wildlife.land=props.contact;
   }
   const bed=wildlife.land.height(x,z);
   const flat=['blue-crab','speckled-crab','bay-scallop','southern-flounder','gulf-flounder','atlantic-stingray'].includes(id);
   let y=(a.onPerch||a.underTimber)&&timber?a.y:bed+(a.height??.02)*(shoreSketchById.has(id)?.5:.75);
   if(a.vault){
    y=bed+.5*a.height;
    Object.assign(a,{phase:0,energy:.5,emerged:true,sizeScale:1,alive:true,vault:{...a.vault}});
   }
   if(id==='gulf-flounder')y=bed+.0785*a.size;
   if(wet&&!flat&&!bask)y=id==='portuguese-man-o-war'?0:Math.max(bed+.35,-1.42);
   if(bask){a.state='basking';y=bed+.53*a.height;}
   if(id==='portuguese-man-o-war'){a.state='stranded';y=bed+.01;}
   if(key==='duneSites')y=bed+({bees:.14,spiders:.006,mice:0,snakes:0})[id];

   if(nocturnal){
    y=bed+(a.jet?.45:.5*a.height);
    Object.assign(a,{emerged:true,activity:1,nightGrowth:1,stride:null,spine:null});
   }
   if(key==='callSites')y=bed+(a.perch||.007);
   if(['sand-gnat','kelp-fly','dragonlet'].includes(id))y=bed+.22;
   Object.assign(a,{x,y,z,bed,bedY:bed,homeX:x,homeZ:z,visibility:1,presence:1,present:true,adult:true,yaw:a.underTimber?a.yaw:timber?Math.PI:0,burrowX:undefined,airborne:false});
   if(key==='pinks'){
    a.arrow=structuredClone(a.arrow);
    a.arrow.blade=a.arrow.support=null;a.arrow.grip=0;
    y=a.y=bed+.18;a.yaw=subject.yaw;
   }else if(a.arrow){y=a.y=subject.y;a.yaw=subject.yaw;}
   if(dorsalRig(a)){a.y=subject.y;allowProps=true;}
   if(a.urchin){
    // Only the test and spines belong in the bounds of this portrait.
    a=structuredClone(subject);
    y=a.y;
   }
   if(browsers.has(id)||burrowers.has(id)||id==='tube-amphipod'){
    a=structuredClone(subject);
    wildlife.sectorRecords.set(a.sectorKey,{pockets:record.pockets,galleries:record.galleries});
    if(burrowers.has(id)&&!exposure.exterior)g.sectionSubject=a;
    dir.set(.19,.65,1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   }
   if(key==='teal'||diver||key==='warblers'||key==='mockingbirds'){
    Object.assign(a,{branch:null,attention:null,gazeWeight:0,vx:0,vy:0,vz:0,airborne:false,headYaw:0,pitch:0,roll:0});
    if(diver){
     createBipedRig(a,wildlife.land);
     floatBird(a,sea.height(x,z));
     y=a.y;
    }else standSongbird(a,wildlife.land);
    notice(a,'edge','movement',x+.75,diver?a.y+.21*a.len:bed+.113,z+.018,.84,0,2);
    for(let i=1;i<=30;i++){
     advanceGaze(a,1/60,i/60);
     stepBird(a,1/60,{land:wildlife.land,seaLevel:diver?sea.height(x,z):sea.seaLevel,time:i/60},{heading:0,speed:0});
    }
   }
   if(key==='treefrogs'){
    a=structuredClone(a);
    const plant=plants.get('southern-cattail'),k=plant.ecology.naturalScale;
    const ins={id:'specimen',assetId:plant.id,transform:{position:[x,bed,z],rotation:[0,0,0],scale:[k,k,k]}};
    const crown=plantedCrown(ins,reeds.assets.indexOf(plant));
    reeds.instances=[ins];reeds.placed=[crown];reeds.placedSet=new Set(reeds.placed);
    const ctx={land:wildlife.land,seaLevel:sea.seaLevel,plantAssets:reeds.assets};
    const stem=stemAxis(ctx,{...crown,part:plant.parts[0].id,placed:true});
    Object.assign(a,{vx:0,vy:0,vz:0,gazeYaw:0,gazePitch:.22,attention:null});
    Object.assign(a.frog,{feet:[null,null,null,null],spin:0,stretch:0,push:0});
    settleGrip(a,stem,stem.a.y+.606*(stem.b.y-stem.a.y),0);
    for(let i=0;i<42;i++)stepFrogBody(a,1/120,ctx,stem,{dx:1,dz:0,drive:0});
   }
   if(key==='anoles'){
    a.branch=null;a.stride=null;
    a.y=bed+.064*a.len;
    notice(a,'shore','movement',x+.34,bed+.073,z+.02,.8,0,2);
    for(let i=1;i<=32;i++)driveWalker(a,1/60,{land:wildlife.land,seaLevel:sea.seaLevel,time:i/60});
   }
   if(key==='raccoons'){
    a.y=bed+a.perch;a.stride=null;
    notice(a,'shore','movement',x+.55,bed+.13,z+.25,.8,0,2);
    for(let i=1;i<=36;i++)driveWalker(a,1/60,{land:wildlife.land,seaLevel:sea.seaLevel,time:i/60});
   }
   if(key==='sandWasps'||key==='blueberryBees'||key==='miningBees'){
    // A resting female on the same ridge as the other dune visitors.
    a=structuredClone(a);
    Object.assign(a,{attention:null,gazeWeight:0,vx:0,vy:0,vz:0,y:bed+.222*a.size});
    delete a.provision;
    a.buzz.feet=[];
    const field={land:wildlife.land,ecology:g.ecology,seaLevel:sea.seaLevel,windSpeed:0,
     bioHours:(a.cycle+.5-a.offset)*a.interval};
    const resting=Object.create(wildlife.land);
    resting.climate={...land.climate,solarHour:4};
    const step=key==='sandWasps'?stepSandWasps:stepBlueberryBees;
    for(let i=1;i<=36;i++)step([a],1/60,{...field,land:resting,time:i/60});
    y=a.y;
    if(key==='miningBees')dir.set(-.25,.9,-1);
    else dir.set(key==='blueberryBees'?.74:.49,key==='blueberryBees'?.76:.82,-1.13).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   }
   if(key==='pondhawks'){
    // Let all six feet find the same dry sand as the buckeye portrait.
    a=structuredClone(a);
    Object.assign(a,{lookout:{x,z,bed},yaw:subject.yaw,attention:null,gazeWeight:0,
     vx:0,vy:0,vz:0,y:bed+.14*a.size});
    a.buzz.feet=[];
    const field={land:wildlife.land,ecology:g.ecology,seaLevel:sea.seaLevel,windSpeed:0};
    for(let i=1;i<=24;i++)stepPondhawks([a],1/60,{...field,time:i/60});
    y=a.y;
    dir.set(.68,1.85,.74).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   }
   if(a.skate||a.oars){
    a.surface=sea.height(x,z);
    // Keep the whole close-up under water. A camera straddling the
    // surface sees the reflected animal over its submerged half.
    a.y=y=a.surface+(key==='pondHunters'?-5*a.size:subject.y-subject.surface);
    if(key==='pondHunters'){
     // Frame the power stroke broadside with the head looking ahead.
     a.oars={...a.oars,phase:1.58,grip:0};
     a.gazeWeight=0;
    }
   }
   if(key==='duneWings'){
    // Show the dorsal scale patterns with the wings spread mid-stroke.
    a.y=bed+1.13*a.size;
    a.airborne=true;
    a.buzz={...a.buzz,feet:[],tilt:.02,amplitude:.45,phase:.12,fold:0,extension:.074,target:null,swing:0,elevation:0,slopeX:0,slopeZ:0};
    a.gazeWeight=0;
   }
   if(key==='buckeyes'){
    a.y=bed+.26*a.size;
    const slopeX=(wildlife.land.height(x+a.size,z)-wildlife.land.height(x-a.size,z))/(2*a.size);
    const slopeZ=(wildlife.land.height(x,z+a.size)-wildlife.land.height(x,z-a.size))/(2*a.size);
    a.buzz={amplitude:0,phase:0,fold:.12,feet:[],tilt:0,slopeX,slopeZ};
    a.gazeWeight=0;
   }
   if(id==='shore-fly'){
    // A low stroke exposes both wing surfaces without hiding the face.
    a.y=y=bed+.083;
    a.buzz={...a.buzz,feet:[],tilt:.04,amplitude:.23,phase:.38,slopeX:0,slopeZ:0,swing:0,elevation:0};
    a.airborne=true;a.gazeWeight=0;
   }
   if(key==='sweatBees'){
    a.y=bed+.204;
    a.buzz={amplitude:Math.sqrt(9.81/21),phase:.82,tilt:.02};
   }
   if(key==='grasshoppers'||key==='darklings'||key==='springtails'||key==='carrionBeetles'||key==='roveBeetles'||key==='earwigs'||key==='isopods'||key==='coffeeSnails'||key==='marshIsopods'){
    const frame=key==='coffeeSnails'||key==='marshIsopods'?bankFrame(a):key==='springtails'?springtailFrame(a):key==='carrionBeetles'?beetleFrame(a):key==='roveBeetles'?roveFrame(a):key==='earwigs'?earwigFrame(a):key==='isopods'?isopodFrame(a):key==='darklings'?beetleFrame(a):hopperFrame(a);
    a.y=bed+frame.base;a.stride=null;
    for(let i=1;i<=12;i++)stepStride(a,1/60,{land:wildlife.land,seaLevel:sea.seaLevel,time:i/60},{heading:0,speed:0},frame);
   }
   if(id==='mice'){
    a.state='resting';a.stride=null;
    notice(a,'seed','food',x+.12,y+.009,z-.067,.9,0,1.5);
    for(let i=1;i<=24;i++)stepStride(a,1/60,{land,seaLevel:sea.seaLevel,time:i/60},{heading:0,speed:0});
   }
   if(fisher){
    const glide=id==='black-skimmer';
    Object.assign(a,{airborne:true,yaw:0,headYaw:0,pitch:0,roll:0,gazeWeight:0,attention:null,
     phase:0,vx:glide?5.5:1.5,vy:0,vz:0,y:sea.height(x,z)+(glide?.129:1.25)});
    y=a.y;
   }
   if(wader){
    a.yaw=1.38;
    a.y=bed+(id==='great-blue-heron'||id==='snowy-egret'||id==='willet'||id==='ruddy-turnstone'||id==='semipalmated-plover'?a.bipedRig.legH+.38*a.height:id==='sanderling'?.046+a.height*.54:a.len*.18+.48*a.height);
    a.state='walking';a.pitch=0;a.tucked=false;
    if(id!=='american-oystercatcher'&&id!=='snowy-egret'&&id!=='great-blue-heron'){
     notice(a,'shore','prey',x+.15,bed,z+.32,.8,0,1.5);
     for(let i=1;i<=15;i++)advanceGaze(a,1/60,i/60);
    }
   }
   function watchVisitor(crab){
    notice(crab,'visitor','player',x+.68,y+.59,z+.308,.65,0,1);
    for(let i=1;i<=24;i++)driveWalker(crab,1/60,{land:wildlife.land,seaLevel:sea.seaLevel,time:i/60});
   }
   if(id==='snakes'){
    a.spine=null;a.phase=0;
    const heading=a.yaw+.52;
    for(let i=1;i<=24;i++)stepAxial(a,1/60,{land,time:i/60},{heading,speed:.38});
   }
   if(key)wildlife.sectorRecords.set('gulf:0',{[key]:[a]});
   else {
    if(id==='gulf-marsh-fiddler'||id==='marsh-tree-crab'||id==='purple-marsh-crab')a.y=bed+.92*a.height;
    if((a.hermit||young.has(id))&&a.crabRig)a.y=bed+(a.hermit?.58*a.sizeScale:.92)*a.height;
    // Photograph the extended pose without changing the seeded resident.
    if(a.hermit){a.hermit={...a.hermit,extension:1,resting:false};a.retracted=false;}
    if(!burrowers.has(id))wildlife._initAgentRig(a,wildlife.land);
    wildlife.agents=[a];
    if(a.clubbed)watchVisitor(a);
    if(id==='violet-lookout'){
     notice(a,'shore','prey',x-.11,y+.018,z+.062,.82,0,1);
     a.restYaw=a.yaw;
     for(let i=1;i<=12;i++)stepSketch(a,1/60,{land,time:i/60,seaLevel:sea.seaLevel},true);
    }
    if(a.worm&&!burrowers.has(id))for(let i=1;i<=12;i++)stepAxial(a,1/60,{land,time:i/60,seaLevel:sea.seaLevel},{heading:a.yaw,speed:.016});
    if(id===lantern.id){
     const player={x:x+5.7,y:bed+1.62,z:z+.8};
     for(let i=1;i<=33;i++)stepLantern(a,1/30,{land,stimuli:{player},seaLevel:sea.seaLevel,time:i/30},wildlife);
    }
    if(nocturnal?.form==='cap'||nocturnal?.form==='horn'){
     // Compare independent residents at their generated sizes and
     // shapes. Only the camera, positions and growth stage are staged.
     const specimens=bottom.agents.filter(p=>p.speciesId===id);
     const stand=(p,dx,dz,yaw)=>{
      const u=x+dx,v=z+dz,h=land.height(u,v);
      return {...p,x:u,z:v,y:h+p.height*.5,bedY:h,yaw,nightGrowth:1,visibility:1,emerged:true};
     };
     if(nocturnal.form==='cap'){
      const caps=specimens.map(p=>({p,...capProfile(p.rank)}));
      // Sample the range of growth habits without reusing a root or
      // changing any phenotype to arrange the comparison.
      const pick=score=>{
       caps.sort((a,b)=>score(a)-score(b));
       return caps.pop().p;
      };
      wildlife.agents=[
       stand(pick(c=>c.lean),-.212,-.126,.13),
       stand(pick(c=>c.fan),-.212,-.009,.035),
       stand(pick(c=>-c.lean),-.212,.104,-.09),
       stand(pick(c=>c.shape[1]-c.shape[2]+.15*c.fan),.20,-.11,.11),
       stand(pick(c=>-c.fan-Math.abs(c.lean)),.20,.003,-.04),
       stand(pick(c=>c.pores[1]-c.pores[3]+c.shape[2]+.12*c.fan),.20,.117,-.12)
      ];
     }else{
      const nearest=(target,onFilm)=>specimens.filter(p=>!!p.onFilm===onFilm)
       .sort((p,q)=>Math.abs(p.height-target)-Math.abs(q.height-target))[0];
      const shoot=nearest(.128,true);
      const film=shoot&&bottom.agents.find(p=>p.matKey===shoot.onFilm);
      wildlife.agents=[stand(nearest(.66,false),0,-.192,0)];
      if(film)wildlife.agents.push(stand(film,-.07,.147,0),
       stand(shoot,-.07+shoot.x-film.x,.147+shoot.z-film.z,.16));
     }
    }
    if(a.jet){
     bottom._initAgentRig(a,land);
     notice(a,'strand','food',x+.35,y-.07,z+.25,.8,0,1);
     for(let i=1;i<=27;i++)swimBell(a,1/60,{land,seaLevel:sea.seaLevel,time:i/60});
    }else if(nocturnal&&!a.sessile){
     if(nocturnal.form==='mask')notice(a,'observer','player',x+a.len,y+.39*a.height,z+.12*a.len,.72,0,1);
     else notice(a,'strand','food',x+a.len,y-.08*a.height,z+.27*a.len,.61,0,1);
     const moving=nocturnal.pairs||nocturnal.axial||nocturnal.pedal;
     if(moving)a.yaw=-.46;
     for(let i=1;i<=36;i++)driveWalker(a,1/60,{land,seaLevel:sea.seaLevel,time:i/60},
      {speed:moving?nocturnal.pace:0,heading:i<19?a.yaw:.04});
    }
    if(bask||id==='racerunner'){
     a.stride=null;
     notice(a,'bank','prey',x+.25,y+.034,z+.083,.75,0,1);
     for(let i=1;i<=24;i++)driveReptile(a,1/60,{land,seaLevel:sea.seaLevel,time:i/60});
    }
    if(young.has(id)&&!exposure.exterior){
     const p={...young.get(id)},w=a.width*(a.hermit?a.sizeScale:1);
     const lizard=id==='racerunner',bead=id==='bead-hermit';
     const x1=x+(lizard?-.20*a.len:(bead?1.33:a.hermit||a.clubbed?.82:.45)*w);
     const z1=z+(lizard?.32*a.len:(bead?-1.54:a.clubbed?1.54:id==='mudbean'?.98:1.69)*w),h=wildlife.land.height(x1,z1);
     Object.assign(p,{x:x1,z:z1,bedY:h,yaw:lizard||bead?0:a.clubbed?.13:-.49,visibility:1,emerged:true,burrowDepth:0,burrowX:undefined,burrowZ:undefined});
     setCrabStage(p);
     p.y=h+p.height*p.sizeScale*(p.hermit?.58:p.crabRig?.92:.5);
     if(p.hermit){p.hermit={...p.hermit,extension:1,resting:false};p.retracted=false;}
     wildlife._initAgentRig(p,wildlife.land);
     if(p.clubbed)watchVisitor(p);
     if(lizard){
      p.y=h+.068*p.len*p.sizeScale;p.stride=null;
      notice(p,'bank','prey',x1+.25,p.y+.02,z1+.065,.75,0,1);
      for(let i=1;i<=24;i++)driveReptile(p,1/60,{land,seaLevel:sea.seaLevel,time:i/60});
     }
     if(p.crabRig){
      stepCrabIK(p,1/60,land,0,0,0);
     }
     wildlife.agents.push(p);
    }
    if(a.walk)wildlife.agents=spawningGroup(land,x,z,sea.seaLevel);
    if(id==='hobbleshell'){
     // Show the four growth forms, with a walker among resting shells.
     wildlife.agents=[0,1,2,3].map((form,j)=>{
      const px=x+.365*(j%2-.5)+.05*(j<2?1:-1),pz=z+(j<2?-.188:.188);
      const p=shellForms.get(form),floor=land.height(px,pz);
      const subject={...p,x:px,z:pz,y:floor+.5*p.height,bedY:floor,yaw:[-.72,.32,-.37,.79][j],visibility:1,emerged:true};
      wildlife._initAgentRig(subject,land);
      subject.burstTime=j===1?0:2;
      for(let i=1;i<=10;i++)stepSketch(subject,1/60,{land,time:i/60,seaLevel:sea.seaLevel},false);
      return subject;
     });
    }
    if(shoreCare[a.guild]){
     // Frame the two residents from one generated territory at a changeover
     // or at the start of the free adult's defensive pass.
     const pair=sim.agents.concat(coastal.agents).find(b=>b.guild===a.guild&&b.brood?.mate&&b.brood.parent===b).brood;
     const rec={nurseries:[],speciesCare:true};
     wildlife.sectorRecords.set('gulf:0',rec);
     const prepare=(bird,px,pz,yaw)=>{
      const floor=land.height(px,pz);
      const b={...bird,x:px,z:pz,y:floor+bird.len*.18+.48*bird.height,bedY:floor,
       brood:null,nestX:x,nestZ:z,nestY:bed,hasNest:true,energy:.8,stamina:1,bipedRig:null,
       carried:false,airborne:false,onPerch:false,fear:0,divePhase:'patrol',state:'standing',
       visibility:1,emerged:true,pitch:0,yaw,tucked:false};
      wildlife._initAgentRig(b,land);
      return b;
     };
     a=prepare(pair.parent,x+(wader?-1.12*a.len:0),z+.065,.3);
     const mate=prepare(pair.mate,x,z,Math.PI-.48);
     wildlife.agents=[a,mate];
     registerNursery(rec,mate,land);
     const site=mate.brood;
     bindPair(site,mate,a,{watch:mate.slot,relief:wader?a.slot:null});
     site.phase='eggs';site.remaining=site.plan.count;
     Object.assign(mate,{state:'incubating',tucked:true,y:bed+.62*mate.height});
     for(let j=0;j<18;j++)stepBird(mate,1/60,{land},{heading:mate.yaw,speed:0});
     if(wader){
      for(let j=0;j<12;j++)stepBird(a,1/60,{land},{heading:a.yaw,speed:0});
      dir.set(.38,.54,1);
     }else{
      const r={...animals.get('ghost-crab').a,x:x+1.6,z,y:land.height(x+1.6,z)+.05,hunger:.9,
       emerged:true,visibility:1,alertStage:0,airborne:false,carried:false};
      for(let i=0;i<27;i++){
       beginBird(a);
       a.phase+=6.5/60;
       if(!defendNest(a,1/60,{land,time:i/60,seaLevel:0,ghostCrabs:[r]}))throw Error('No defensive pass for '+id);
       finishBird(a,1/60,{land});
      }
      dir.set(1.16,id==='royal-tern'?1.79:1.28,1);
     }
    }else if(fisher){
     const glide=id==='black-skimmer';
     const field={land,seaLevel:sea.height(x,z)};
     // Select a rising beat near the end of a low pass.
     for(let j=0;j<60;j++){
      stepBird(a,1/120,field,{heading:0,flight:true,speed:glide?5.5:1.5,vy:0,
       neckPitch:glide?.85:.25,gape:glide?1:0});
      if(j>(glide?19:9)&&a.bipedRig.wingOuterFlap>(glide?.196:.45)&&a.bipedRig.wingFlap>(glide?.19:.39))break;
     }
     dir.set(glide?.393:.587,glide?.143:.318,1);
    }else if(wader){
     for(let j=0;j<12;j++)stepBird(a,1/60,{land},{heading:a.yaw,speed:0});
     // Catch the long toes clear of the sand during the first stride.
     if(id==='snowy-egret')for(let j=0;j<19;j++)stepBird(a,1/60,{land},{heading:a.yaw,speed:.29});
     dir.set(.224,.247,1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
    }else if(a.crabRig){
     // A newly seated rig starts with both digits at the body centre.
     // Pose the limbs before taking bounds, just as for the waders.
     if(id==='gulf-marsh-fiddler'||id==='marsh-tree-crab'||id==='purple-marsh-crab'){
      for(let j=1;j<=30;j++)stepCrabIK(a,1/60,wildlife.land,0,0,0,false,0,j/60);
     }else stepCrabIK(a,1/60,land,0,0,0);
    }else if(a.bipedRig){
     // Photograph takeoff with the same escape controller and rig as the beach.
     startEscape(a,0);
     for(let i=0;i<17;i++){
      a.phase+=6.5/60;
      beginBird(a);
      stepEscape(a,1/60,{land,seaLevel:0,time:i/60});
      finishBird(a,1/60,{land});
     }
     dir.set(.74,.42,1);
    }
   }
   props.contact.update(land,{x,z},view.sand,view.activePhysics?.sandTerrain);
   if(exposure.exterior&&a.burrowRadius>0){
    // Stage the adult beside its home, then let the island survey
    // excavate in this sand with the same body dimensions.
    const w=a.width*a.sizeScale;
    a.burrowX=x-1.38*w;a.burrowZ=z+2.77*w;
    const rec={};
    wildlife.sectorRecords.set(a.sectorKey,rec);
    surveyEarth(wildlife,a.sectorKey,land,false);
    if(!rec.earth.length)throw Error('No excavation for '+id);
    box.expandByPoint(new Vector3(a.burrowX-1.87*w,bed,a.burrowZ+1.79*w));
   }
   const rows=collectFaunaEllipsoids(wildlife,{x,y,z},68,[],props.contact);
   for(const e of rows){
    if(id==='marsh-conehead'&&Math.hypot(e.ax,e.ay,e.az)>.04)continue;
    const axis=new Vector3(e.ax,e.ay,e.az),side=new Vector3(e.sx,e.sy,e.sz);
    const up=new Vector3().crossVectors(axis,side).normalize().multiplyScalar(side.length()*e.thirdRatio);
    const delta=new Vector3(...['x','y','z'].map(k=>Math.hypot(axis[k],side[k],up[k])));
    const center=new Vector3(e.cx,e.cy,e.cz);
    box.expandByPoint(center.clone().sub(delta));box.expandByPoint(center.add(delta));
   }
   if(id.includes('crab'))dir.x=1;
   if(flat||id.includes('crab')||['cownose-ray','snakes','tiger-beetle','spiders','racerunner'].includes(id))dir.y=1.23;
   else if(wet)dir.y=.18;
   if(a.browse){
    if(a.browse.clasp)dir.set(-.17,.26,1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
    else if(exposure.detail)dir.set(.62,.48,-1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
    else dir.set(1.68,1.89,-.42).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   }
   if(a.urchin)dir.set(.39,a.burrowDepth?2.35:1.01,1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   if(burrowers.has(id))dir.set(.21,exposure.exterior?1.05:exposure.detail?1.56:1.16,-1).applyAxisAngle(new Vector3(0,1,0),-a.yaw);
   if(['moon-jelly','sea-nettle'].includes(id)){
    // Keep the bell and feeding arms visible against a shallow sandy bottom.
    const lift=bed+1.35-a.y;
    a.y+=lift;box.translate(new Vector3(0,lift,0));
   }
  }else if(id==='sea-lettuce'||greenAlgae.has(id)){
   const {p,scale}=sites.get(id);
   props.setRecruit(land,view.activePhysics?.sandTerrain,p,scale);
   const key=Math.floor(p.x/REED_TILE)+','+Math.floor(p.z/REED_TILE);
   const tile=props.tiles.get(key),group=tile.groups[props.colonies.get(p.id).group];
   const {x,y,z,r}=tile.items[group.itemIndices[0]];
   box.setFromCenterAndSize(new Vector3(x,y+.045*r,z),new Vector3(1.8*r,1.45*r,1.8*r));
   dir.set(.34,.86,1);
   if(greenAlgae.has(id)){
    attached=group;
    box.setFromCenterAndSize(new Vector3(x,id==='green-sea-grapes'?y+.154*r:y,z),new Vector3(1.54*r,1.21*r,1.54*r));
    dir.set(.43,.67,1);
    if(id==='green-sea-grapes'){
     const bases=group.indices.map(i=>tile.ellipsoids[i].grassRoot).filter(Boolean);
     const along=new Vector3(...bases.at(-1)).sub(new Vector3(...bases[0]));
     dir.set(-along.z,.44*along.length(),along.x);
    }
   }
  }else if(sites.has(id)){
   let {x,y,z,r}=sites.get(id);
   props.contact.update(land,{x,z},view.sand,view.activePhysics?.sandTerrain);
   if(id!=='floating-sargassum'&&id!=='algal-crust')y+=props.contact.height(x,z)-land.height(x,z);
   if(id==='spionid'){
    const w=sites.get(id);
    x+=.013*Math.cos(w.yaw);z+=.013*Math.sin(w.yaw);y+=.005;
    dir.x=Math.sin(w.yaw);dir.z=-Math.cos(w.yaw);
   }
   const size=r*({"epiphytes":.093,"spionid":.84,"live-sand-dollar":1.16,"benthic-algae":.94,"pore-sponge":1.5,"pen-shell":1.35,"sea-sponge":1.5,"sea-whip":1.63,"sea-star":.47,"sand-dollar":1.16,"shell-calc":1.16,"seagrass-bed":.45,"widgeon-grass":.164,"shoal-grass":.32,"manatee-grass":.44}[id]??1);
   box.setFromCenterAndSize(new Vector3(x,y,z),new Vector3(size*2,size*1.5,size*1.6));
   if(id==='white-coral'){
    const {x,y,z,h,viewAngle:a}=sites.get(id).anchor.coral.colony;
    box.setFromCenterAndSize(new Vector3(x,y+.71*h,z),new Vector3(.91*h,.84*h,.62*h));
    dir.set(Math.cos(a),.59,Math.sin(a));
   }
   if(id==='crown-coral'){
    const {x,y,z,h,viewAngle:a}=sites.get(id).anchor.coral.colony;
    box.setFromCenterAndSize(new Vector3(x,y+.51*h,z),new Vector3(h*1.3,h*1.12,h*.46));
    dir.set(Math.cos(a),.17,Math.sin(a));
   }
   if(id==='sea-whip')box.translate(new Vector3(0,.06,0));
   if(id==='benthic-algae')box.translate(new Vector3(0,.14*r,0));
   if(id!=='crown-coral'&&id!=='white-coral')dir.y=["epiphytes","sea-whip","seagrass-bed","shoal-grass","manatee-grass","benthic-algae"].includes(id)?.33:1.5;
  }
  if(box.isEmpty())throw Error('No geometry for '+id);
  if(['sea-nettle','moon-jelly'].includes(id))dir.y=.72;
  if(id==='portuguese-man-o-war')dir.y=3.2;
  if(id==='benthic-algae')dir.set(-.42,1.73,1);
  if(id==='sea-sponge'||id==='pore-sponge')dir.y=4.5;
  const ray=id==='cownose-ray'||id==='atlantic-stingray';
  if(ray)dir.set(.85,1.58,1.3);
  if(['spiders','bees','sand-field-cricket'].includes(id))dir.z=-1;
  if(id==='redhead'||id==='lesser-scaup'||id==='blue-winged-teal')dir.set(.43,.28,1);
  if(id==='gulf-marsh-fiddler')dir.set(1,.84,-.53);
  if(id==='marsh-tree-crab')dir.set(.87,1.23,.55);
  if(id==='purple-marsh-crab')dir.set(1,.94,-.61);
  if(id==='bluefish')dir.set(.24,.074,1);
  if(id==='yellow-rumped-warbler')dir.set(.14,.31,-1);
  if(id==='northern-mockingbird')dir.set(.12,.21,-1);
  if(id==='southern-live-oak')dir.set(.23,-.135,-1);
  if(id==='southern-magnolia')dir.set(-0.58,0.32,-1);
  if(id==='sparkleberry')dir.set(-.83,.16,-.59);
  if(id==='yaupon-holly'||id==='red-bay'||id==='sand-holly')dir.set(-.89,.36,-.31);
  if(id==='chapman-oak')dir.set(.68,.061,.92);
  if(id==='green-treefrog')dir.set(-.4,.24,1);
  if(id==='southern-cattail')dir.set(.45,.18,1);
  if(id==='green-anole')dir.set(.09,.58,1);
  if(id==='woody-goldenrod')dir.set(.52,.56,-1);
  if(id==='gopher-apple'||id==='dune-blueberry')dir.set(-.58,.38,1);
  if(id==='raccoon')dir.set(1,.26,.69);
  if(id==='great-blue-heron')dir.set(1,.116,-.06);
  if(id==='gulf-flounder')dir.set(0,1.36,1);
  if(id==='snowy-egret')dir.set(1,.12,.05);
  if(id==='shore-fly')dir.set(.52,.94,-1);
  if(id==='semipalmated-plover')dir.set(-.98,.2,.56);
  if(id==='ruddy-turnstone')dir.set(-.98,.22,.57);
  if(id==='adams-needle')dir.set(1,.36,.48);
  if(id==='coastalplain-honeycombhead')dir.set(-.45,.82,1);
  if(id==='frostweed')dir.set(.7,.85,-1);
  if(id==='willet')dir.set(-.91,.37,.64);
  if(id==='diving-beetle')dir.set(.68,1.83,1);
  if(id==='giant-water-bug')dir.set(.53,2.21,1);
  if(id==='backswimmer')dir.set(.48,1.27,.76);
  if(id==='sand-cordgrass')dir.set(-.65,.33,1);
  if(id==='maidencane')dir.set(-.62,.31,1);
  if(id==='water-strider')dir.set(.47,2.38,.94);
  if(id==='gulf-coast-spikerush')dir.set(-.75,.46,1);
  if(id==='duck-potato')dir.set(.53,.54,1);
  if(id==='pickerelweed')dir.set(.48,.39,1);
  if(id==='gulf-fritillary'||id==='saltmarsh-moth')dir.set(-.91,3.13,-.19);
  if(id==='common-buckeye')dir.set(-.75,2.91,-.18);
  if(id==='sweat-bee')dir.set(.62,.71,-1);
  if(id==='wrack-springtail')dir.set(.28,2.14,-1);
  if(id==='carrion-beetle')dir.set(.39,1.88,-1);
  if(id==='rove-beetle')dir.set(.34,2.56,-1);
  if(id==='beach-earwig')dir.set(.52,1.28,-1);
  if(id==='coffee-bean-snail')dir.set(.48,.33,-1);
  if(id==='saltmarsh-isopod'){
   if(exposure.detail)dir.set(.43,.69,1);
   else dir.set(-.15,3.45,1);
  }
  if(id==='wrack-isopod')dir.set(.79,.92,-1);
  if(id==='beach-darkling-beetle')dir.set(.96,3.75,-1);
  if(id==='american-bird-grasshopper')dir.set(.32,.855,-1);
  if(id==='seaside-grasshopper')dir.set(.46,.40,-1);
  if(id==='spot')dir.set(.24,.085,1);
  if(id==='atlantic-croaker')dir.set(.29,.12,1);
  if(id==='snakes')dir.set(.86,1.4,-.78);
  if(id==='mice')dir.set(.78,.415,-1);
  if(development[id]?.aquatic)dir.set(1,1.41,-.26);
  else if(young.has(id)&&id!=='mudbean'&&id!=='racerunner')dir.set(1,1.05,-.35);
  else if(id==='ghost-crab')dir.set(1,.82,.51);
  if(nocturnal){
   if(nocturnal.jet)dir.set(.68,.245,1);
   else if(nocturnal.form==='mask')dir.set(1,.125,.295);
   else if(nocturnal.form==='rake')dir.set(.62,.56,1);
   else if(nocturnal.form==='cup')dir.set(.87,.53,.43);
   else if(nocturnal.hip)dir.set(.49,.162,1);
   else if(nocturnal.form==='horn')dir.set(-1,.267,.11);
   else if(nocturnal.pedal)dir.set(.07,.13,1);
   else if(nocturnal.form==='cap')dir.set(1,.49,0);
   else if(nocturnal.form==='fork')dir.set(.13,.68,1);
   else if(!nocturnal.pace&&!nocturnal.aggregate)dir.set(1,.27,.24);
   else dir.set(nocturnal.aggregate?.52:-.086,nocturnal.aggregate?1.19:.42,1);
  }
  if(animals.get(id)?.a.walk)dir.set(1,2.1,.46);
  if(id==='marsh-conehead')dir.x=-.58;
  if(id==='floating-sargassum'||id==='live-sea-star')dir.y=3;
  if(id==='coquina-clam')dir.set(.22,1.93,1);
  if(id==='diamondback-terrapin')dir.set(.721,.65,1);
  if(id==='live-sand-dollar'||id==='sand-dollar'||id==='shell-calc'){
   const a=sites.get(id).viewAngle;
   dir.set(Math.cos(a),id==='sand-dollar'?4.8:id==='shell-calc'?2.42:3.8,Math.sin(a));
  }
  if(['petal-mite','milk-star','pink-thread'].includes(id))dir.set(.6,1.64,1);
  if(id==='milk-star')dir.set(.95,1.46,.48);
  if(id==='eyed-crab')dir.set(1,1.16,.54);
  if(id==='mudbean')dir.set(1,.37,.10);
  if(id==='brief-squid')dir.set(.255,.725,1);
  if(id===lantern.id)dir.set(1,.4,.84);
  if(id===vacant.id)dir.set(1,.18,.35);
  if(id==='bead-hermit')dir.set(.72,1.44,.61);
  if(id==='pink-shrimp')dir.set(.28,.36,-1).applyAxisAngle(new Vector3(0,1,0),-subject.yaw);
  if(id==='arrow-shrimp')dir.set(.41,.145,-1).applyAxisAngle(new Vector3(0,1,0),-subject.yaw);
  if(id==='bay-hermit-crab')dir.set(.68,.61,1.14);
  if(id==='hermit-crab')dir.set(1,.88,-.81);
  if(id==='violet-lookout')dir.set(1,.37,.5);
  if(id==='hobbleshell')dir.set(-.038,.75,1);
  if(id==='checker-curl')dir.set(.16,.205,1);
  if(id==='petal-mite')dir.set(.59,.447,1);
  if(id==='blue-veilfin')dir.set(.43,.76,1);
  if(['petal-mite','pink-thread','violet-lookout'].includes(id)){
   dir.x=-dir.x;dir.z=-dir.z;
  }
  const worm=wildlife.agents[0];
  if(id==='pink-thread'&&worm?.underTimber)dir.set(Math.cos(worm.shelterYaw),.96,Math.sin(worm.shelterYaw));
  if(id==='lined-seahorse')dir.set(-.14,.04,1);
  if(id==='gulf-pipefish')dir.set(-.1,.26,1);
  if(id==='scaled-sardine'||id==='gulf-menhaden')dir.set(.23,.075,1);
  if(fishProfiles[id])dir.set(.19,id==='southern-flounder'?3.8:.128,1);
  const center=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
  if(subject?.urchin){
   center.set(subject.x,props.contact.height(subject.x,subject.z)+subject.y-subject.bedY,subject.z);
   center.y+=.09*subject.len*subject.sizeScale;
  }
  if(id==='scaled-sardine')center.y-=.77*subject.size;
  if(id==='seaside-goldenrod'){
   dir.set(.7,.49,-1);
   center.y+=.035;
  }
  if(id==='dune-sandspur')dir.set(-.61,.53,-1);
  if(id==='seabeach-amaranth')dir.set(-.26,1.5,-1);
  if(id==='seaside-spurge')dir.set(.6,1.4,-1);
  if(id==='beach-evening-primrose')dir.set(-.48,1.95,-.81);
  if(id==='blanketflower')dir.set(-.75,.78,-1);
  if(id==='beach-croton'){
   dir.set(.46,1.1,-1);
   center.y+=.162;
  }
  if(id==='coastal-groundcherry'){
   dir.set(.38,1.03,-1);
   center.add(new Vector3(.042,.262,.008));
  }
  if(id==='beach-bean')center.add(new Vector3(-.115,0,.22));
  if(mask){
   center.copy(posture(wildlife.agents[0]).face(.047,-.021));
   dir.set(1,.218,.247);
  }
  if(woodlandTree&&exposure.understory)center.set(sx,box.min.y+size.y*.29,sz);
  // Frame an exposed shoot of a given cohort on the complete live tree.
  if(exposure.terminal!=null){
   const outward=new Vector3(...exposure.direction).setY(0).normalize();
   terminals.sort((a,b)=>b.dot(outward)-a.dot(outward));
   center.copy(terminals[0]);
   if(exposure.offset)center.add(new Vector3(...exposure.offset));
  }
  const height=exposure.span??(woodlandTree&&exposure.understory?size.y*.79:subject?.urchin?(subject.burrowDepth?1.28:2.18)*subject.len*subject.sizeScale:subject?.infauna?1.14*subject.len-.45*subject.burial:fisher?(id==='black-skimmer'?1.68:1.71)*subject.len*subject.sizeScale:browsers.has(id)?(subject.browse.clasp?1.28:exposure.detail?1.39:2.53)*subject.len*subject.sizeScale:burrowers.has(id)?(exposure.detail?.88:1.77)*subject.len*subject.sizeScale:id==='scaled-sardine'?1.91*subject.size:id==='shore-fly'?1.44*subject.len*subject.sizeScale:id==='pink-shrimp'?1.28*subject.len:id==='arrow-shrimp'?1.065*subject.len*subject.sizeScale:mask?.631*subject.height:nocturnal?.form==='cap'?.32:Math.max(size.y,size.x*.75,size.z*.72)*margin*(subject?.oars?1.09:subject?.skate?1.18:id==='gulf-coast-spikerush'?.938:id==='seaside-goldenrod'?.873:id==='saltmarsh-moth'||id==='gulf-fritillary'?1.05:id==='common-buckeye'?1.085:id==='snakes'?.87:id==='saltmarsh-isopod'?.831:fishProfiles[id]?.849:id==='portuguese-man-o-war'?1.04:id==='spiders'||id==='wrack-springtail'||id==='carrion-beetle'||id==='rove-beetle'||id==='beach-earwig'||id==='coffee-bean-snail'||id==='wrack-isopod'||id==='beach-darkling-beetle'?1.19:['petal-mite','milk-star'].includes(id)?1.31:1));
  const distance=Math.max((allowProps||subject?.infauna)&&animals.has(id)?.28:sites.has(id)?(id==='spionid'?.19:id==='epiphytes'?.82:['sand-dollar','shell-calc','sea-star'].includes(id)?1.65:Math.min(1.45,Math.max(.42,-center.y*.82))):plants.has(id)?2.25:id==='tiger-beetle'?2.52:1.72,(sites.has(id)?1.32:1.9)*height);

  if(id==='prickly-pear'){
   dir.set(-.85,.53,-1);
   center.y+=.018;
  }
  if(grasses.has(id)){
   const a=sites.get(id).viewAngle;
   if(id==='widgeon-grass')dir.set(.25,.5,-1);
   else dir.set(Math.cos(a),.8,Math.sin(a));
  }
  if(id==='star-grass')dir.set(.35,1.7,.52);
  if(id==='epiphytes')center.y+=.088;
  if(id==='algal-crust')dir.set(.40,.22,1);
  controls.target.copy(center);
  // Keep a short optical path down into submerged openings.
  const range=subject?.urchin?2.17*height:fisher?3.35*height:browsers.has(id)?(exposure.detail?2.75:1.71)*height:burrowers.has(id)?(exposure.exterior?2.97:exposure.detail?1.94:2.74)*subject.len*subject.sizeScale:id==='southern-live-oak'&&!exposure.understory?1.20*height:woodlandTree?1.24*height:id==='scaled-sardine'?4.1*subject.size:id==='shore-fly'?.114:id==='pink-shrimp'?2.25*subject.len:id==='arrow-shrimp'?.215:id==='bay-hermit-crab'?Math.max(.062,5*subject.len*subject.sizeScale):id==='marsh-mud-crab'?3.45*subject.len:id==='mining-bee'?.054:id==='beach-evening-primrose'?.70:id==='tube-amphipod'?.066:id==='dune-sandspur'?.673:id==='seabeach-amaranth'?.57:id==='seaside-spurge'?.51:id==='blue-winged-teal'?1.75*subject.len:id==='marsh-tree-crab'?4.15*subject.width:id==='purple-marsh-crab'?3.48*subject.width:id==='bluefish'?1.4*subject.size:id==='gulf-marsh-fiddler'?3.82*subject.width:id==='crested-oyster'?2.52*subject.len:id==='lined-seahorse'?1.86*subject.len:id==='hooked-mussel'?2.44*subject.len:id==='dwarf-sea-hare'?1.66*subject.len:id==='sea-lettuce'?1.36*height:id==='yellow-rumped-warbler'?1.66*subject.len:id==='northern-mockingbird'?.417:id==='green-anole'?.29:id==='dune-blueberry'?1.05:id==='southeastern-blueberry-bee'?3.04*subject.size:id==='gopher-apple'?.71:id==='blanketflower'?1.42:id==='american-sand-wasp'?1.96*subject.size:id==='eastern-pondhawk'?.158:id==='green-treefrog'?Math.max(.108,3.88*subject.len):id==='southern-cattail'?2.22:id==='duck-potato'?2.18:id==='gulf-coast-spikerush'?1.04:id==='diving-beetle'||id==='giant-water-bug'?3.79*subject.size:subject?.oars?.059:id==='maidencane'?2.6:subject?.skate?.066:subject?.reefMobile?.092:record?.shellBed?height*.90:id==='wrack-springtail'?.041:id==='carrion-beetle'?.064:id==='rove-beetle'?.051:id==='beach-earwig'?.075:id==='coffee-bean-snail'?.059:id==='saltmarsh-isopod'?4.05*subject.size*subject.sizeScale:id==='wrack-isopod'?.06:id==='beach-darkling-beetle'?.048:id==='saltmarsh-moth'||id==='gulf-fritillary'?.131:id==='common-buckeye'?.136:id==='sweat-bee'?.12:ray?height*1.1:id==='green-porcelain-crab'?.057:id==='atlantic-oyster-drill'?.097:id==='ribbed-mussel'?.37:id==='eastern-oyster'?.19:nocturnal?.subtidal?height*(mask?1.28:nocturnal.hip?.99:1.27):portrait?new Vector3(...portrait.position).distanceTo(center):id===barnacle?.093:id==='checker-curl'?height*2.6:id==='blue-veilfin'?1.28:id==='sea-sponge'?Math.max(.35,.96*height):
   greenAlgae.has(id)?.142:id==='star-grass'?.084:id==='widgeon-grass'?.223:id==='benthic-algae'?Math.max(.33,1.19*height):grasses.has(id)?Math.min(.59,distance):
   development[id]?.aquatic?Math.max(.3,2.15*height):distance;
  if(exposure.exterior&&worm?.burrowRadius)dir.set(1,1.19,.51);
  if(exposure.direction)dir.fromArray(exposure.direction);
  const cameraRange=exposure.range??range;
  camera.position.copy(center).addScaledVector(dir.normalize(),cameraRange);
  camera.fov=2*Math.atan(height*.5/cameraRange)*180/Math.PI;
  camera.updateProjectionMatrix();
  controls.update();
  camera.updateMatrixWorld(true);
  view.headlamp=!['floating-sargassum','live-sea-star','pen-shell','pen-nacre','ribbed-valve','petal-mite','pink-thread','sargassum-wrack','spionid'].includes(id);
  const intensity=view.headlampIntensity;
  // Low, raking daylight picks out the ridges on a basking shell.
  const shellCase=id==='eyed-crab'||id===lantern.id||id===vacant.id||id==='hobbleshell'||id==='hermit-crab'||id==='bead-hermit'||id==='bay-hermit-crab';
  // A species can lack leaf ageing traits and still need a daylight exposure.
  const foliage=plants.has(id);
  const daylight=fisher||woodlandTree||id==='semipalmated-plover'||id==='shore-fly'||id==='redhead'||id==='lesser-scaup'||id==='frostweed'||id==='ruddy-turnstone'||id==='woody-goldenrod'||id==='chapman-oak'||id==='sparkleberry'||id==='red-bay'||id==='sand-holly'||id==='sand-cordgrass'||id==='great-blue-heron'||id==='american-bird-grasshopper'||id==='dune-sandspur'||id==='blue-winged-teal'||id==='marsh-tree-crab'||id==='purple-marsh-crab'||id==='gulf-marsh-fiddler'||id==='southern-cattail'||id==='green-treefrog'||id==='mining-bee'||id==='beach-evening-primrose'||id==='southeastern-blueberry-bee'||id==='dune-blueberry'||id==='american-sand-wasp'||id==='blanketflower'||id==='eastern-pondhawk'||id==='duck-potato'||id==='dwarf-sea-hare'||id==='sea-lettuce'||id==='yaupon-holly'||id==='yellow-rumped-warbler'||id==='northern-mockingbird'||id==='gopher-apple'||id==='green-anole'||subject?.skate||subject?.oars||subject?.reefMobile||id==='gulf-fritillary'||id==='saltmarsh-moth'||id==='common-buckeye'||id==='sweat-bee'||id==='wrack-springtail'||id==='carrion-beetle'||id==='rove-beetle'||id==='beach-earwig'||id==='coffee-bean-snail'||id==='saltmarsh-isopod'||id==='wrack-isopod'||id==='beach-darkling-beetle'||bask||wader||shellCase||foliage||ray||id==='green-porcelain-crab'||id==='ribbed-mussel'||id==='eastern-oyster'||id==='atlantic-oyster-drill'||id==='sargassum-wrack'||id==='floating-sargassum';
  if(daylight){
   view.headlamp=false;
   view.applyClimate({...land.climate,solarHour:exposure.solarHour??(id==='southern-live-oak'?14.7:id==='southern-magnolia'?13.7:id==='adams-needle'?9.6:id==='dune-sandspur'?13.3:id==='american-bird-grasshopper'?12.5:id==='seabeach-amaranth'?12.5:id==='beach-evening-primrose'?8.9:id==='mining-bee'?12.6:id==='green-treefrog'?10.3:id==='saltmarsh-isopod'?14.2:id==='southern-cattail'?14:id==='duck-potato'?14.5:id==='great-blue-heron'?14.9:id==='snowy-egret'?15.5:id==='sparkleberry'?12.4:id==='yellow-rumped-warbler'?14.6:id==='northern-mockingbird'?15.2:wader?10.9:id==='sweat-bee'?11.6:autumn?12.2:10.6),cloudCover:.03},view.groundSurface);
  }
  if(fishProfiles[id])view.headlampIntensity=id==='southern-flounder'?1.24:1.13;
  if(development[id]?.aquatic)view.headlampIntensity=.52;
  if(id===barnacle)view.headlampIntensity=.416;
  if(id==='hooked-mussel')view.headlampIntensity=.56;
  if(id==='crested-oyster')view.headlampIntensity=.36;
  if(nocturnal){
   view.headlampIntensity=nocturnal.subtidal?mask?1.37:nocturnal.hip?2.9:nocturnal.jet?1.42:.79:nocturnal.hip?8.5:nocturnal.pedal?.84:nocturnal.form==='cap'?1.06:1.68;
   view.applyClimate({...light,solarHour:exposure.solarHour??(nocturnal.form==='mask'?18.52:19.04),dayOfYear:155,cloudCover:.12},view.groundSurface);
  }
  if(exposure.lamp!=null)view.headlampIntensity=exposure.lamp;
  if(id==='star-grass'||grasses.has(id))view.headlampIntensity=id==='widgeon-grass'?.68:.42;
  if(burrowers.has(id)){
   view.applyClimate({...land.climate,solarHour:11.3,cloudCover:.17},view.groundSurface);
  }
  if(id==='tube-amphipod'||id==='gulf-pipefish'||id==='lined-seahorse')view.headlampIntensity=.52;
  if(subject?.sandShell||subject?.reefMobile||id==='dwarf-sea-hare'||id==='sea-lettuce'){view.headlamp=true;view.headlampIntensity=.72;}
  if(id==='marsh-mud-crab')view.headlampIntensity=.47;
  if(id==='double-crab')view.headlampIntensity=.36;
  if(id==='benthic-algae')view.headlampIntensity=.34;
  if(greenAlgae.has(id)){
   view.applyClimate({...land.climate,solarHour:12.7,cloudCover:.09},view.groundSurface);
   view.headlampIntensity=.56;
  }
  if(id==='live-sand-dollar')view.headlampIntensity=.38;
  if(id==='algal-crust')view.headlamp=false;
  if(shellCase&&id!=='eyed-crab'){view.headlamp=true;view.headlampIntensity=id==='bay-hermit-crab'?.28:id==='bead-hermit'?.31:id==='hermit-crab'?.37:.55;}
  if(id==='checker-curl')view.headlampIntensity=.37;
  if(id==='pink-shrimp'||id==='scaled-sardine')view.headlampIntensity=.82;
  if(id==='arrow-shrimp')view.headlampIntensity=.82;
  if(urchins.has(id)||browsers.has(id))view.headlampIntensity=.59;
  if(portrait)view.headlampIntensity=portrait.subject.paddles?.34:.14;
  if(id==='crown-coral')view.headlampIntensity=.72;
  if(record?.shellBed)view.headlampIntensity=id===giantPearl.id?.66:2.35;
  if(id==='sea-sponge')view.headlampIntensity=.85;
  if(burrowers.has(id)){view.headlamp=true;view.headlampIntensity=exposure.exterior?.46:.54;}
  if(id==='pore-sponge')view.headlampIntensity=.49;
  if(id==='sand-dollar')view.headlampIntensity=1.35;
  if(id==='shell-calc'||id==='coquina-clam')view.headlampIntensity=1.1;
  // A cut between portraits has no travel velocity. Use the standard
  // 100% foliage distance to fit the whole canopy in a stationary shot.
  const priorDistance=view.beachDetail?.distance;
  if(foliage){reeds.prevCamPos=null;reeds.smoothSpeed=0;}
  if(woodlandTree&&view.beachDetail)view.beachDetail.distance=100;
  // The isolated specimen replaces the sector list for the whole exposure.
  wildlife._lastStreamKey=wildlife.streamKey(camera.position.x,camera.position.z,land);
  draw.call(view);
  // Let the thin blades reach their final detail after the camera
  // arrives above the bank. The specimen and wind remain paused.
  if(urchins.has(id)||browsers.has(id)||subject?.sandShell||woodlandTree||id==='adams-needle'||id==='coastalplain-honeycombhead'||id==='frostweed'||id==='woody-goldenrod'||id==='sand-cordgrass'||id==='maidencane'||id==='seabeach-amaranth'||id==='dune-sandspur'||id==='american-bird-grasshopper'||id==='wrack-springtail'||id==='carrion-beetle'||id==='rove-beetle'||id==='beach-earwig')draw.call(view);
  if(woodlandTree&&view.beachDetail)view.beachDetail.distance=priorDistance;
  if(exposure.spring||autumn||woodlandTree||id==='adams-needle'||id==='sand-cordgrass'||id==='dune-sandspur'||id==='chapman-oak'||id==='sparkleberry'||id==='red-bay'||id==='sand-holly'||id==='yaupon-holly'||id==='sanderling'||id==='semipalmated-plover'||id==='ruddy-turnstone')land.setClimate(light,view.groundSurface);
  // The swash can move a shell completely out of a macro frame.
  if(id==='sand-dollar'||id==='shell-calc'||id==='sea-star'||id==='ribbed-valve'||id==='sargassum-wrack'){
   const site=sites.get(id);
   const tile=props.tiles.get(Math.floor(site.x/REED_TILE)+','+Math.floor(site.z/REED_TILE));
   const anchor=tile?.items.find(q=>q.materialId===id&&q.x===site.x&&q.z===site.z)?.anchor;
   const p=anchor?.load?.pose;
   if(p){
    const shift=new Vector3(p.dx,site.y+anchor.shift+p.dy-center.y,p.dz);
    camera.position.add(shift);controls.target.add(shift);controls.update();
    draw.call(view);
   }
  }
  if(attached?.shift){
   // Centre the photograph on the same displaced support as the holdfast.
   camera.position.y+=attached.shift;
   controls.target.y+=attached.shift;
   controls.update();
   draw.call(view);
  }
  if(nocturnal||daylight||greenAlgae.has(id))view.applyClimate(light,view.groundSurface);
  view.headlampIntensity=intensity;
  if(errors.length)throw Error(errors.join('\n'));
  // The SSAA pass writes each resolved colour to a 2×2 block. Export
  // one sample per block at the same dimensions as the other entries.
  let image=renderer.domElement;
  if(view.antialias?.mode==='ssaa'){
   const canvas=document.createElement('canvas');
   canvas.width=image.width/2;canvas.height=image.height/2;
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   image=canvas;
  }
  return {data:image.toDataURL('image/webp',.94),log:[fauna.ellipsoids.length,height.toFixed(3)]};
 }
 return {info,ids,view,animals,plants,sites,take,errors};
}

// This session retains the natural canopy, planted roots, fauna and water.
// The two grazing exposures use the same camera, time and occupied floc.
function microField(view,draw,errors){
 const {garden:{land,fauna,ecology},camera,renderer,controls,sea}=view;
 const ids=[...microLife.map(s=>s.id),'phytoplankton','protozoa'];
 const views=land.transectViewpoints(),time=fauna.sim.time;
 const original={...ecology.resources};
 function grazed(protozoa){
  const e=new CoastalEcologySim();
  Object.assign(e.resources,{protozoa,microbes:.8,dissolvedOrganics:.6});
  e.marineBudget=marineBudget(e);
  const f=e.forcing(land.climate);
  for(let i=0;i<8;i++)advancePlankton(e,.25,f,0);
  return e.resources.microbes;
 }
 const low=grazed(.02),high=grazed(1.2);
 if(!(low>high))throw Error('Grazing contrast missing');
 function take(id){
  Object.assign(ecology.resources,original);
  const bloom=id==='phytoplankton',floc=id==='marine-bacteria'||id==='protozoa';
  if(floc)ecology.resources.microbes=high;
  const s=microLife.find(s=>s.id===(bloom?'zooplankton':floc?'marine-bacteria':id));
  // For a sand dweller, start the camera search in an opening. Never
  // move the resident or hide the blades in front of the lens.
  let origin=camera.position;
  if(s.animal&&s.bed&&!s.meadow){
   let best=Infinity;
   for(const a of fauna.sim.agents){
    if(a.speciesId!==id||a.alive===false||a.emerged===false)continue;
    const cover=meadowSite(land,a.x,a.z,a.bedY).cover;
    if(cover<best){origin=a;best=cover;}
   }
  }
  const vp=s.animal||s.swale&&fauna.sim.articulatedWorms?smallWildlifeView(fauna.sim,land,id,origin,fauna.groundContact)
   :sampleView(s,land,ecology,views,view.activePhysics,view.sand,time,sea.seaLevel);
  if(!vp)throw Error('No occupied site for '+id);
  if(vp.subject?.worm){
   const a=vp.subject,heading=a.yaw+.4;
   for(let i=1;i<=13;i++)stepAxial(a,1/60,{land,time:i/60,seaLevel:sea.seaLevel},{heading,speed:a.len*.31});
   vp.target[0]=a.x;vp.target[2]=a.z;
  }
  if(id==='marine-bacteria')ecology.resources.microbes=low;
  controls.target.fromArray(vp.target);
  camera.position.fromArray(vp.position);
  // Look from the open side of the blade beside this guide subject.
  if(id==='clam-worm'&&vp.subject?.worm){
   const delta=camera.position.clone().sub(controls.target);
   const distance=delta.length();
   delta.y*=1.22;delta.x*=-.78;delta.z*=-.78;
   camera.position.copy(controls.target).addScaledVector(delta,distance/delta.length());
  }
  if(bloom){
   ecology.resources.phytoplankton=2.25;
   controls.target.copy(camera.position).add(new Vector3(.6,.06,-1));
   camera.fov=48;
  }else{
   const distance=camera.position.distanceTo(controls.target);
   camera.fov=2*Math.atan(s.span*.69/distance)*180/Math.PI;
  }
  camera.updateProjectionMatrix();controls.update();camera.updateMatrixWorld(true);
  view.headlamp=!bloom;
  view.headlampIntensity=s.bed?.38:.47;
  // A cold first frame can still contain just the water clear color.
  const probe=document.createElement('canvas');
  probe.width=probe.height=16;
  const c=probe.getContext('2d');
  for(let i=0;i<5;i++){
   fauna.modelKey=null;
   draw.call(view);
   if(i<1)continue;
   c.drawImage(renderer.domElement,0,0,16,16);
   const p=c.getImageData(0,0,16,16).data;
   if(p.some((v,j)=>Math.abs(v-p[j%4])>6))break;
   if(i===4)throw Error('Empty close-up for '+id+' '+JSON.stringify({vp,eye:camera.position,at:controls.target}));
  }
  if(errors.length)throw Error(errors.join('\n'));
  return {data:renderer.domElement.toDataURL('image/webp',.94)};
 }
 return {ids,view,take,errors};
}
