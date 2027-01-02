import {enterGround} from './animal-earthwork.js';
import {surveyFiddler} from './coastal-ai.js';
import {climber} from './bank-grazing.js';
import {arrowShrimp,arrowQuality,newArrow,broodDays as arrowBroodDays} from './arrow-shrimp.js';
import {dorsalRig} from './lined-seahorse.js';
import {rememberSwimmers} from './raft-fauna.js';
import {exportEggs} from './filefish-life.js';
import {exportLarvae} from './raft-brood.js';
import {departure} from './raft-feeding.js';
import {bindPair,retainPair,linkResidents} from './shorebird-families.js';
import {houseTraits,vacate} from './lantern-hermit.js';
import {archiveSites,checkpointPose,placeReturn,restoreCheckpointPose,restoreReserve,travelClock,travelPocket} from './wildlife-travel.js';
import {lightResponse} from './night-life/forage.js';
import {nightCommunity,nightCohort,marineCohort,waterCohort,nightId,restingRoot,rootSite} from './night-life/residents.js';
import {consolidate,pocketRates,conditions} from './sediment-pocket.js';
import {settleUrchin} from './urchins.js';
import {urchinHabitat} from './urchin-bed.js';
import {settleBrowser} from './meadow-grazers.js';
import {canSettle} from './coastal-bed-animals.js';
import {resumeGallery} from './gallery-residents.js';
import {restoreGround,workBed,engagement,activity} from './bed-gallery.js';
import {recordBedAbsence,returnBedPose} from './coastal-bed-travel.js';
import {bedById} from './coastal-bed-stocks.js';
import {setCrabStage,growCrab,crabMolts} from './crab-development.js';
import {advanceMolt,restoreHatches} from './horseshoe-life.js';
import {recentTide,tidalShore,visitTide} from './spawning-shore.js';
import {shelterHopper} from './coastal-hoppers.js';
import {cycleDuneBroods} from './coastal-dune-broods.js';
import {isSeabird} from './coastal-seabirds.js';
import {waders,waderOccupancy} from './coastal-waders.js';
import {newFlock,updateFlocks,flockCapacity} from './coastal-sanderlings.js';
import {newPatrol,updatePatrols,patrolQuality,patrolCover} from './coastal-patrols.js';
import {updateTrough,surfCapacity} from './coastal-pompano.js';
import {feedingCapacity} from './coastal-resident-fish.js';
import {cycleSwales,swaleWater,growJuvenile,releaseMinnow} from './coastal-swales.js';
import {marshCover,placeOnStem,returnSnailShell,stemIntact} from './coastal-periwinkles.js';
import {abandon} from './hermit-house.js';
import {bayHermit,baySettlement,houseHermit,withdrawHermit,vacantShells,releaseShell,growHermits,settleHermit} from './coastal-hermits.js';
import {cycleLarvae} from './coastal-larvae.js';
import {fishLength,youngStage,youngSupply,growFry} from './coastal-fish-nursery.js';
import {PATCH_COUNT,swimmingSpecies,finiteColony,relocateResident} from './coastal-food.js';
import {isFlier,localEmergence,emergeFliers} from './coastal-fliers.js';
import {spendReserve,activeNest,provisionChick} from './coastal-reproduction.js';
import {foodSupply} from './coastal-diets.js';
import {nurseryAnchor,releasePup,releaseShrimp,shrimpHabitat,calendarManaged, registerNursery} from './coastal-nurseries.js';
// Swimming crabs compete for food but never donate residents to each other.
const colonyKey=a=>a.guild==='swimmingCrabs'?a.speciesId:a.guild;
const colonies={
 royalTerns:{id:'royal-tern',ledger:'ternFlocks'},
 laughingGulls:{id:'laughing-gull',ledger:'gullFlocks'},
 shorebirds:{id:'sanderling',ledger:'sanderlingFlocks',patrol:'flock'},
 redDrum:{id:'red-drum',ledger:'drumPatrols',patrol:'drum'},
 coastalSharks:{id:'bonnethead-shark',ledger:'sharkPatrols',patrol:'shark'},
 rays:{id:'atlantic-stingray',ledger:'rayPatrols',patrol:'ray'},
 southernFlounder:{id:'southern-flounder',ledger:'flounderPatrols',patrol:'flounder'},
 spottedSeatrout:{id:'spotted-seatrout',ledger:'troutPatrols',patrol:'trout'},
 surfFish:{id:'pompano',ledger:'pompanoTroughs'},
 baitfish:{id:'baitfish',ledger:'baitSchools'},
 pinfish:{id:'pinfish',ledger:'pinfishColonies'},
 sheepsheadMinnows:{id:'killifish',ledger:'minnowColonies'},
 marshPeriwinkles:{id:'marsh-periwinkle',ledger:'snailColonies'},
 hermitCrabs:{id:'hermit-crab',ledger:'hermitColonies'},
 fiddlerCrabs:{id:'fiddler-crab',ledger:'fiddlerColonies'},
 'blue-crab':{id:'blue-crab',ledger:'blueColonies'},
 'speckled-crab':{id:'speckled-crab',ledger:'speckledColonies'},
 racerunners:{id:'racerunner',ledger:'racerunnerColonies'},
 tigerBeetles:{id:'tiger-beetle',ledger:'beetleColonies'},
 dragonlets:{id:'dragonlet',ledger:'dragonletColonies',emergence:'dragonlets'},
 kelpFlies:{id:'kelp-fly',ledger:'flyColonies',emergence:'flies'},
 sandGnats:{id:'sand-gnat',ledger:'gnatColonies',emergence:'gnats'},
 beachHoppers:{id:'beach-hopper',ledger:'hopperColonies'},
 moleCrabs:{id:'mole-crab',ledger:'moleColonies',driftDays:30},
 coquinaClams:{id:'coquina-clam',ledger:'coquinaColonies',driftDays:14},
 bayScallops:{id:'bay-scallop',ledger:'scallopColonies',driftDays:13.5,attachedDays:42},
 seagrassShrimp:{id:'grass-shrimp',ledger:'shrimpColonies'},
 ghostCrabs:{id:'ghost-crab',ledger:'crabColonies'}
};
// Most species draw immigrants from regional stock. Strand colonies transfer between neighbours.
// The generated sites describe habitat area, not a minimum resident count.
// Species sharing a nursery draw from one inventory. Settlement, pairing
// and migration use species-local slots even when two species share a guild.
const sharedColony=guild=>guild==='kelpFlies'||guild==='hermitCrabs'||guild==='fiddlerCrabs'||guild==='seagrassShrimp';
function colonySites(habitat,id,guild){
 if(!sharedColony(guild))return habitat?.get(id);
 const sites=[];
 for(const rows of habitat?.values()??[])if(rows[0]?.guild===guild)sites.push(...rows);
 // Fly ranks are interleaved across families in the original survey.
 if(guild==='kelpFlies')sites.sort((a,b)=>a.flyIndex-b.flyIndex);
 return sites.length?sites:null;
}
function bySpecies(sites){
 const groups=new Map();
 for(const site of sites){
  if(!groups.has(site.speciesId))groups.set(site.speciesId,[]);
  groups.get(site.speciesId).push(site);
 }
 return groups;
}

// The ledger stores demographic state, never rigs, meshes or target references.
// Compact colonies outlive the 64 full sector records.
export function rememberSector(sim, key, away=false) {
 const rows = [];
 const rec=sim.sectorRecords.get(key),shells=rec.vacantShells?.slice();
 const hermitSpecies=shells&&[...rec.habitat].filter(([,sites])=>sites[0]?.guild==='hermitCrabs').map(([id])=>id);
 for (let a of sim.agents) {
  if (a.sectorKey !== key)continue;
  if(a.alive===false&&a.vault){
   a={...a,vault:{...a.vault}};
   vacate(a);
  }
  if(a.alive===false){
   // A snapshot may fall between a strike and the live pruning pass.
   returnSnailShell(a,shells);
   if(a.shellFit)shells?.push(a.hermit?{home:a.hermit.home,slot:a.slot,speciesId:a.speciesId}:a.shellFit);
   continue;
  }
  const row=[a.speciesId,a.slot,a.age,a.maxAge,a.lifeStage,a.growth,a.energy,a.satiation,
   a.len,a.width,a.height,a.wingSpan,a.natalSite?.cycle,a.natalIndex,a.sizeScale,a.rank,a.sex];
  if(a.guild==='ghostCrabs'||colonies[a.guild]?.driftDays||a.guild==='swimmingCrabs')row.push(a.clawRight,a.color,a.accent,a.clawTip);
  if(a.guild==='fiddlerCrabs')row.push(a.clawRight,a.color,a.accent,null,a.floodHours,a.alertStage===3);
  if(colonies[a.guild]?.patrol||a.guild==='surfFish')row.push(a.shortageHours??0);
  if(isSeabird(a.guild)||a.guild==='baitfish')row.push(a.shortageHours??0,!!a.brood);
  if(a.guild==='royalTerns')row.push(a.billMeal??0);
  if(a.guild==='tigerBeetles'||a.guild==='racerunners')row.push(a.floodHours??0,a.shortageHours??0);
  if(a.guild==='pinfish')row.push(a.hypoxiaHours??0);
  if(a.guild==='tigerBeetles')row.push(beetleEscape(a));
  if(a.guild==='dragonlets')row.push(dragonletFlight(a));
  if(a.guild==='kelpFlies'||a.guild==='sandGnats')row.push(flyLanding(a));
  if(a.guild==='beachHoppers')row.push(a.burrowDepth??0,a.coverTime??0);
  if(a.guild==='ghostCrabs')row.push(ghostHideTime(a));
  if(a.guild==='hermitCrabs'){
   row.push(a.shellFit,a.shellWait??0);
   if(a.hermit)row.push(structuredClone(a.hermit),a.softHours??0);
  }
  if(a.guild==='marshPeriwinkles')row.push(a.climb??0);
  if(a.guild==='sheepsheadMinnows')row.push(a.dryHours??0,a.color,a.accent,a.basinX,a.basinZ,!!a.brood);
  // The preceding species-specific fields occupy indices 0–22.
  if(sim.habitatTravel&&a.stamina!=null)row[27]=a.stamina;
  if(a.crabStage!=null&&a.softHours>0)row[28]=a.softHours;
  if(a.handMemory?.until>sim.time)row[23]={...a.handMemory};
  if(sim.habitatTravel&&!a.bedAnimal){
   // Like a small hermit's home, the shell is a persistent object. On
   // eviction keep its anchor and route but discard the occupant's pose.
   if(a.vault){
    const {x,z,bedY,yaw,homeAlong}=a;
    const {empty,seed,form,major,offshore,inbound,rest,berm}=a.vault;
    row[17]={x,z,bedY,yaw,homeAlong,vault:{empty,seed,form,major,offshore,inbound,rest,berm}};
   }
   // A changed bed may no longer pass the original depth survey.
   // Keep the individual's home and sensitivity even if the site is lost.
   if(a.decomposer&&(a.sessile||a.subtidal))row[17]={root:restingRoot(a)};
   if(!away)row[24]=checkpointPose(a);
   else if(!a.vault&&!colonies[colonyKey(a)]){
    const pocket=travelPocket(a,sim.land,swaleWater(sim));
    if(pocket)row[24]={pocket};
   }
  }
  if(a.bedAnimal){
   if(a.walk&&(a.lifeStage!=='adult'||a.spawnAfter>sim.bioHours||a.softHours>0))
    row[17]={instar:a.instar,moltProgress:a.moltProgress,spawnAfter:a.spawnAfter,softHours:a.softHours};
   const {x,y,z,homeX,homeZ,homeAlong,bedY,yaw,phase,gait,bearing,stateTimer,feedTimer,falling,vy,releaseAlarm}=a;
   row[24]={...(!away&&sim.habitatTravel?checkpointPose(a):{}),x,y,z,homeX,homeZ,homeAlong,bedY,yaw,phase,gait,bearing,stateTimer,feedTimer,falling,vy,
    releaseAlarm:releaseAlarm?{...releaseAlarm}:undefined};
   if(a.urchin||a.browse||a.stride?.walker==='amphipod'||bedById.get(a.speciesId)?.duct){
    if(a.urchin)Object.assign(row[24],{urchin:structuredClone(a.urchin),burrowDepth:a.burrowDepth});
    if(a.browse)row[24].browse=structuredClone(a.browse);
    const {stride,bed,vx,vz,attention,gazeYaw,gazePitch,gazeWeight,speed,state,stateLabel,fear,stamina,ashore}=a;
    Object.assign(row[24],structuredClone({stride,bed,vx,vz,attention,gazeYaw,gazePitch,gazeWeight,speed,state,stateLabel,fear,stamina,ashore}));
    if(a.pumping!=null)row[24].pumping=a.pumping;
    if(!away&&a.worm){
     row[24].spine=structuredClone(a.spine);
     row[24].contacts=a.contacts;
    }
   }
   if(!away&&dorsalRig(a)){
    const {pitch,vx,vz,speed,attention,gazeYaw,gazePitch,gazeWeight,state,stateLabel,fear,stamina,fatigue,ashore}=a;
    Object.assign(row[24],structuredClone({[a.seahorse?'seahorse':'pipe']:dorsalRig(a),pitch,vx,vz,speed,attention,gazeYaw,gazePitch,gazeWeight,state,stateLabel,fear,stamina,fatigue,ashore}));
   }
   if(!away&&a.walk){
    row[24].checkpointId=a.id;
    row[24].walk=structuredClone(a.walk);
    if(a.pairing)row[24].pairing={...a.pairing};
    if(a.attention)row[24].attention={...a.attention};
   }
  }
  if(a.brood?.care)row[26]={nestX:a.brood.x,nestZ:a.brood.z,hasNest:true,skipNursery:false,billMeal:a.billMeal??0};
  if(a.raidFood)row[25]={food:{...a.raidFood},cooldown:Math.max(0,(a.digestUntil??0)-sim.time)};
  rows.push(row);
 }
 const sites = (sim.sectorRecords.get(key).nurseries ?? []).map(s =>{
  const row=[s.parent.speciesId,s.start,s.cycle,s.hatched,s.phase,s.remaining];
  if(s.exposureHours)row.push(s.exposureHours);
  if(s.care)row[7]={...s.care};
  return row;
 });
 const pools=sim.sectorRecords.get(key).habitat?.get('killifish')?.map(s=>[s.basinX,s.basinZ]);
 const {bases,encrusters,biodeposits}=sim.sectorRecords.get(key);
 const pelagic=rec.raftAnimals&&rememberSwimmers(rec,sim.land,sim.ecology,away);
 return {...pelagic,bases,encrusters,biodeposits,sandBed:rec.sandBed,marshBed:rec.marshBed,shellBed:rec.shellBed,hermitSpecies,
  flyRoster:!away&&rec.habitat?.has('shore-fly')?colonySites(rec.habitat,'kelp-fly','kelpFlies').map(({speciesId})=>({speciesId})):undefined,
  snowyPloverSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.snowyPlovers||undefined,
  fisherSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.leastTerns||undefined,
  heronSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.greatBlueHerons||undefined,
  turnstoneSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.ruddyTurnstones||undefined,
  semipalmatedSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.semipalmatedPlovers||undefined,
  willetSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.willets||undefined,
  coffeeSnails:rec.coffeeSnails,marshIsopods:rec.marshIsopods,bankPockets:rec.bankPockets,
  marshSlots:rec.marshSlots,pendingVisits:rec.pendingVisits,teal:rec.teal,scaup:rec.scaup,pinks:rec.pinks,sardines:rec.sardines,redheads:rec.redheads,isopods:rec.isopods,earwigs:rec.earwigs,roveBeetles:rec.roveBeetles,
  springtails:rec.springtails,carrionBeetles:rec.carrionBeetles,
  arrowSurvey:rec.habitat?.has(arrowShrimp.id)||undefined,egretSurvey:sim.articulatedBirds&&!!sim.ecology?.seabirdBudgets?.snowyEgrets||undefined,tidalSurvey:sim.sketchWildlife&&sim.smallBedWildlife||undefined,vaultSurvey:sim.sketchWildlife&&sim.smallBedWildlife&&sim.habitatTravel||undefined,nightResidents:sim.sketchWildlife&&sim.smallBedWildlife?(sim.subtidalLife?(sim.pelagicNight?waterCohort:marineCohort):nightCohort):undefined,pipeSurvey:rec.pipeSurvey,horseSurvey:rec.horseSurvey,browserSurvey:rec.browserSurvey,urchinSurvey:rec.urchinSurvey,galleries:structuredClone(rec.galleries),sediment:structuredClone(rec.sediment),earth:structuredClone(rec.earth),pockets:rec.pockets?.map(p=>({...p})),bedResidents:sim.articulatedWorms?4:sim.smallBedWildlife?3:undefined,hour:sim.bioHours,pools,dragonlets:sim.sectorRecords.get(key).dragonlets,flies:sim.sectorRecords.get(key).flies,gnats:sim.sectorRecords.get(key).gnats,flock:sim.sectorRecords.get(key).flock,shark:sim.sectorRecords.get(key).shark,ray:sim.sectorRecords.get(key).ray,flounder:sim.sectorRecords.get(key).flounder,trout:sim.sectorRecords.get(key).trout,drum:sim.sectorRecords.get(key).drum,surf:sim.sectorRecords.get(key).surf, vacantShells:shells, rows, sites, darklings:rec.darklings, menhaden:rec.menhaden,mullet:sim.sectorRecords.get(key).mullet, sweatBees:rec.sweatBees, buckeyes:rec.buckeyes, striders:rec.striders, backswimmers:rec.backswimmers, pondHunters:rec.pondHunters, pondhawks:rec.pondhawks,treefrogs:rec.treefrogs,sandWasps:rec.sandWasps,duneWings:rec.duneWings,blueberryBees:rec.blueberryBees,miningBees:rec.miningBees, anoles:rec.anoles, mockingbirds:rec.mockingbirds, warblers:rec.warblers, windfalls:rec.windfalls, raccoons:sim.sectorRecords.get(key).raccoons, grasshoppers:sim.sectorRecords.get(key).grasshoppers, croakers:sim.sectorRecords.get(key).croakers, gulfFlounders:rec.gulfFlounders, bluefish:rec.bluefish, spots:sim.sectorRecords.get(key).spots, duneSites:sim.sectorRecords.get(key).duneSites, callSites:sim.sectorRecords.get(key).callSites, mackerel:sim.sectorRecords.get(key).mackerel, squid:sim.sectorRecords.get(key).squid, visitors:sim.sectorRecords.get(key).visitors, randomState:sim.sectorRecords.get(key).random.state()};
}

export function archiveSector(sim,key) {
 const saved=rememberSector(sim,key,true);
 if(saved.shellBed)saved.shellTime=sim.time;
 if(tidalShore(sim))saved.tidalFlat=true;
 if(sim.habitatTravel)archiveSites(saved,sim.land,swaleWater(sim),sim.time);
 recordBedAbsence(saved,sim.land,swaleWater(sim),sim.time);
 const rec=sim.sectorRecords.get(key);
 for(const [guild,{id,ledger}] of Object.entries(colonies)){
  const sites=colonySites(rec.habitat,id,guild),records=sim[ledger];
  if(!sites?.length)continue;
  // Retain one regional coast of lightweight colonies independently of
  // the full animal archive. Empty rosters are meaningful here.
  const residents=sim.agents.filter(a=>a.sectorKey===key && colonyKey(a)===guild && a.alive!==false)
   .map(a=>compactAway(sim,a,saved));
  records.set(key,{hour:sim.bioHours,...(sim.habitatTravel?{awaySince:saved.awaySince,awayHour:saved.hour}:null),band:rec.band,sectorIdx:rec.sectorIdx,
   marshSlots:guild==='fiddlerCrabs'?rec.marshSlots:undefined,sites:sites.map(({slot,homeAlong,transit,nestStart,hasNest,nestX,nestZ,nestY,podId,len,width,height,sex,speciesId,guild,clawRight,color,accent,clawTip,burrowY,tideFactor,forageStem,stem,bedY,basinX,basinZ,refuge})=>
    ({slot,homeAlong,transit,nestStart,hasNest,nestX,nestZ,nestY,podId,len,width,height,sex,speciesId,guild,clawRight,color,accent,clawTip,burrowY,tideFactor,forageStem,stem,bedY,basinX,basinZ,refuge})),residents});
  const field=colonies[guild].patrol??colonies[guild].emergence;
  if(field){
   records.get(key)[field]=saved[field];
   delete saved[field];
  }
  if(guild==='surfFish'){
   records.get(key).surf=saved.surf;
   delete saved.surf;
  }
  if(guild==='baitfish')releaseOrphans(records.get(key));
  if(guild==='sheepsheadMinnows' && !residents.some(a=>a.pouch)){
   for(const a of residents)if(a.dependent)releaseMinnow(a);
  }
  if((guild==='coastalSharks'||guild==='rays') && !residents.some(a=>a.pouch)){
   for(const a of residents)if(a.dependent)releasePup(a);
  }
  if(guild==='hermitCrabs'){
   records.get(key).vacantShells=saved.vacantShells;
   delete saved.vacantShells;
  }
  saved.rows=saved.rows.filter(row=>row[0]!==id&&!(sharedColony(guild)&&rec.habitat.get(row[0])?.[0]?.guild===guild));
  if(records.size>PATCH_COUNT){
   const fields=sim.ecology?.foodPatches;
   const keys=[...records.keys()].filter(k=>k!==key && !sim.archive.has(k) && !records.get(k).residents.some(a=>a.pocket));
   const pooled=keys.find(k=>!fields?.[guild]?.cells[k] && !fields?.wrack?.cells[k]);
   records.delete(pooled??keys[0]);
  }
 }
 sim.archive.set(key,saved);
 if(sim.archive.size>64){
  // Prefer to forget freely mixed sectors before a player-made enclosure.
  let oldest=sim.archive.keys().next().value;
  if(sim.smallBedWildlife||sim.habitatTravel)for(const [name,entry] of sim.archive){
   if(!entry.confined&&!entry.rows.some(row=>row[24]?.pocket)){oldest=name;break;}
  }
  const old=sim.archive.get(oldest);
  // Even an empty flat is a survey. Retain its walkers and any hatchlings
  // after the larger scenery record is evicted, without repeating a flood.
  // The stem survey includes empty and broken anchors. A carried shell
  // may now belong to a reef far from the culm where it settled.
  // Keep each reef's resident bodies and partially spent arrival clocks together.
  const shore=old.sandBed||old.marshBed||old.bases?.some(b=>b.openReef||b.grazers)||old.encrusters?.some(a=>a.byssus||a.reefMobile||a.speciesId==='dwarf-sea-hare');
  // The mobile census is bounded. Excavation belongs to the terrain
  // regardless of who moved the grains or where the animal went.
  const galleries=old.galleries?.filter(p=>p.soil?.edited);
  const sediment=old.sediment?.filter(p=>p.soil?.revision)??[];
  // When a station ages out, keep even abandoned ground. Its
  // former inhabitant's pumping and discharge sites can expire.
  for(const p of old.galleries??[])if(p.soil?.revision&&!p.soil.edited){
   const {x,z,bed,yaw,length,soft,soil}=p;
   sediment.push({x,z,bed,yaw,length,soft,soil});
  }
  const edits=old.earth?.filter(p=>p.revision);
  const earth=galleries?.length||sediment?.length||edits?.length?{galleries,sediment,earth:edits}:null;
  if(old.shellBed||shore||earth){
   const {shellTime,shellBed,marshBed,bases,encrusters,biodeposits}=old;
   sim.shellArchive.set(oldest,{shellTime,shellBed,...earth,...(shore?{marshBed,bases,encrusters,biodeposits,sandBed:old.sandBed}:null)});
  }
  if(old.tidalFlat)sim.tidalFlats.set(oldest,{
   hour:old.hour,bedAwaySince:old.bedAwaySince,bedHatches:old.bedHatches,
   rows:old.rows.filter(row=>bedById.get(row[0])?.walker)
  });
  for(const a of old.raftCensus??old.raftAnimals??[])departure(a,sim.ecology);
  exportEggs(old,sim.ecology);
  exportLarvae(old,sim.ecology);
  sim.archive.delete(oldest);
 }
}

function restoreBed(sim,rec,row,elapsed,awaySeconds,bedRandom,migration){
 const [id,slot,age,maxAge,lifeStage,growth,energy,satiation,len,width,height,wingSpan,,,sizeScale,rank,sex]=row;
 if(age+elapsed>=maxAge)return;
 const s=bedById.get(id);
 // Deduct the directed walk from the time available for undirected travel.
 const tideHours=migration&&s.walker&&lifeStage==='adult'?Math.min(24,elapsed):0;
 const local=awaySeconds==null||row[24]?.stride||(s.duct&&row[24]?.x!=null);
 const pose=local?structuredClone(row[24]):returnBedPose(sim.land,rec.seagrass,s,row[24]?.pocket,
  swaleWater(sim),.5*height*sizeScale,Math.max(0,awaySeconds-tideHours/.08),bedRandom);
 if(!pose)return;
 if(pose.floorClearance!=null){
  // Reconstitute the old stance before resumeGallery shifts every
  // joint together to the surviving floor. Older poses store world y.
  pose.y=pose.bed+pose.floorClearance;
  delete pose.floorClearance;
 }
 const a=rec.create({speciesId:id,commonName:s.name,scientific:s.scientific,guild:s.pool,bedAnimal:true,
  skipNursery:true,slot,len,width,height,wingSpan,rank,age:age+elapsed,maxAge,lifeStage,growth,
  ...(s.walker?{sex,...row[17]}:{}),...pose},true);
 Object.assign(a,{energy,satiation,sizeScale,...pose});
 if(s.urchin&&!local&&!row[24]?.pocket)
  settleUrchin(a,s,sim.land,sim.ecology,swaleWater(sim),false);
 if(s.browse&&!local&&!row[24]?.pocket)
  settleBrowser(a,s,sim.land,sim.ecology,swaleWater(sim),sim._bladeCuts,false);
 // Retire old clasp poses without carrying a partial encounter across versions.
 if(a.walk){
  delete a.dig;
  for(const f of a.walk.feet)if('reaching' in f){
   delete f.reaching;delete f.enclosing;delete f.grasping;delete f.curl;delete f.load;
  }
 }
 if(a.worm&&!pose.spine)sim._initAgentRig(a,sim.land);
 if(s.duct&&pose.pumping!=null&&(awaySeconds>0||a.worm&&!pose.spine))
  resumeGallery(a,rec.galleries,sim.land);
 if(a.walk&&elapsed>0){
  if(a.softHours)a.softHours=Math.max(0,a.softHours-elapsed);
  if(a.lifeStage!=='adult'&&sim.ecology)advanceMolt(a,sim.ecology,elapsed);
 }
 restoreReserve(a,row[27],awaySeconds??0);
 if(row[23]?.until>sim.time)a.handMemory={...row[23]};
 return a;
}

function resumeFlat(sim,group,elapsed){
 if(!group.length||!(elapsed>0)||!tidalShore(sim))return;
 // Beyond one tidal cycle the intervening foraging is unresolved. Never
 // charge eggs or reconstruct a new roster for the unobserved earlier days.
 const {at}=recentTide(sim.land,sim.ecology);
 visitTide(sim,group,at,Math.min(24,elapsed));
}

// A saved pair still owns its site after the cover around it changes.
// Unloaded flocks keep their territory even if they lost the clutch.
export function savedTerritory(sim,key,guild){
 const {id,ledger}=colonies[guild];
 const colony=sim[ledger]?.get(key);
 if(colony)return colony.sites.find(s=>s.hasNest)??{hasNest:false};
 return sim.archive.get(key)?.rows.find(r=>r[0]===id&&r[26]?.hasNest)?.[26];
}

export function openSector(sim,key,habitat,create,random,bedRandom) {
 const rec=sim.sectorRecords.get(key);
 rec.habitat=habitat;
 rec.create=create;
 rec.random=random;
 // Site generation and archive replay must also respect local extinction.
 const saved=sim.archive.get(key),replace=new Set(),returning=[];
 for(const [guild,{id,ledger,patrol,emergence}] of Object.entries(colonies)){
  if(emergence && (habitat.has(id)||guild==='kelpFlies'&&habitat.has('shore-fly')))rec[emergence]=sim[ledger]?.get(key)?.[emergence]??saved?.[emergence]??
   {seen:localEmergence(sim.ecology,key,guild),credit:0};
  if(patrol && habitat.has(id))rec[patrol]=sim[ledger]?.get(key)?.[patrol]??saved?.[patrol]??(guild==='shorebirds'?newFlock(sim.ecology):newPatrol(sim.ecology,guild));
 }
 if(habitat.has('pompano'))rec.surf=sim.pompanoTroughs?.get(key)?.surf??saved?.surf??
  {seen:sim.ecology?.hunterBudgets?.surfFish?.recruits??0,credit:0,settled:0};
 // Reopening at another tide must not change which depressions a slot belongs to.
 const previous=sim.minnowColonies?.get(key)?.sites;
 for(const site of habitat.get('killifish')??[]){
  const old=previous?.[site.slot];
  const xy=old?[old.basinX,old.basinZ]:saved?.pools?.[site.slot];
  if(!xy)continue;
  const [x,z]=xy,bedY=sim.land.height(x,z);
  Object.assign(site,{x,z,basinX:x,basinZ:z,homeX:x,homeZ:z,bedY,y:bedY+.04});
 }
 const hermits=colonySites(habitat,'hermit-crab','hermitCrabs');
 // An old survey of thin-striped crabs says nothing about a species
 // introduced later. Keep the first census of each new species, including
 // its unoccupied shells. A surveyed but empty population stays empty.
 const previousHermits=sim.hermitColonies?.get(key);
 const surveyed=saved?.hermitSpecies??previousHermits?.sites.map(s=>s.speciesId)??['hermit-crab'];
 const previousShrimp=sim.shrimpColonies?.get(key);
 const arrowsKnown=saved?.arrowSurvey||previousShrimp?.sites.some(s=>s.speciesId===arrowShrimp.id);
 const firstSurvey=a=>a.guild==='hermitCrabs'&&!surveyed.includes(a.speciesId)||
  a.speciesId===arrowShrimp.id&&!arrowsKnown;
 if(hermits){
  const pool=previousHermits?.vacantShells??saved?.vacantShells?.slice();
  if(pool)pool.push(...vacantShells(hermits.filter(firstSurvey)));
  rec.vacantShells=pool??vacantShells(hermits);
 }
 for(const [guild,{ledger}] of Object.entries(colonies)){
  const colony=sim[ledger]?.get(key),vacant=sim.ecology?.foodAt?.(guild,key)<=.02;
  if(!colony && !vacant)continue;
  replace.add(guild);
  if(colony){
   sim[ledger].delete(key);
   advanceColony(colony,sim.bioHours,rec.vacantShells,sim.ecology);
   if(!vacant)returning.push(colony);
   else if(guild==='hermitCrabs')for(const a of colony.residents)releaseShell(a,rec.vacantShells);
  }
 }
 if(hermits&&sim.ecology?.crabCuticle){
  // Only positions of habitat sites survive offscreen, so return the
  // physical house at its former site when the shore is resolved again.
  const pool=rec.vacantShells;
  for(let i=pool.length-1;i>=0;i--){
   const item=pool[i];
   if(!item.home)continue;
   const sites=habitat.get(item.speciesId??'hermit-crab')??hermits;
   const site=sites[item.slot%sites.length];
   if(site&&abandon({...site,hermit:{home:item.home}},sim.ecology.crabCuticle))pool.splice(i,1);
  }
 }
 if (!saved){
  const flat=sim.tidalFlats?.get(key);
  if(flat&&sim.smallBedWildlife){
   sim.tidalFlats.delete(key);
   sim.agents=sim.agents.filter(a=>a.sectorKey!==key||!a.walk);
   const hours=Math.max(0,sim.bioHours-flat.hour);
   const seconds=Math.max(sim.time-flat.bedAwaySince,hours/.08);
   const walkers=flat.rows.map(row=>restoreBed(sim,rec,row,hours,seconds,bedRandom,true));
   resumeFlat(sim,walkers.filter(a=>a?.lifeStage==='adult'),hours);
   if(flat.bedHatches)restoreHatches(sim,rec,flat.bedHatches,swaleWater(sim),bedRandom);
  }
  if(replace.size){
   rec.nurseries=rec.nurseries?.filter(s=>!replace.has(colonyKey(s.parent)));
   sim.agents=sim.agents.filter(a=>a.sectorKey!==key || !replace.has(colonyKey(a)) || ((a.guild==='hermitCrabs'?previousHermits:previousShrimp)&&firstSurvey(a)));
   for(const colony of returning)restoreColony(rec,colony,sim,key);
  }
  return;
 }
 sim.archive.delete(key);
 random.restore(saved.randomState);
 const elapsed=Math.max(0,sim.bioHours-saved.hour);
 // A calendar jump can advance ecology at zero physics dt. Convert that
 // interval at the beach's 0.08 ecological hours per movement second.
 const awaySeconds=saved.bedAwaySince==null?null:Math.max(sim.time-saved.bedAwaySince,elapsed/.08);
 // Older beaches have no census for later cohorts. Preserve those new
 // settlers once, without resurrecting deaths from a recorded cohort.
 if(saved.pockets){
  rec.pockets=structuredClone(saved.pockets);
  // Retain occupied pockets on the bed. Loose, abandoned rims relax
  // while away under the background current used by the first survey.
  if(awaySeconds>0)for(const p of rec.pockets){
   const owner=saved.rows.find(row=>row[24]?.stride?.walker==='amphipod'&&row[2]+elapsed<row[3]&&
    Math.hypot(row[24].x-p.x,row[24].z-p.z)<.27*p.length);
   const {cover,work}=conditions(sim.ecology,key,p,owner?.[24].homeAlong);
   consolidate(p,pocketRates(cover,{x:0,z:0},owner?work:0),awaySeconds);
  }
 }
 if(saved.sediment)rec.sediment=structuredClone(saved.sediment);
 if(saved.earth)rec.earth=structuredClone(saved.earth);
 if(saved.galleries){
  rec.galleries=structuredClone(saved.galleries);
  for(const p of rec.galleries){
   restoreGround(p,sim.land,sim.ecology,key);
   if(awaySeconds<=0)continue;
   let effort=0;
   for(const row of saved.rows){
    const pose=row[24];
    if(!pose||pose.pocket||!bedById.get(row[0])?.duct||row[2]+elapsed>=row[3])continue;
    const fit=engagement(p,{...pose,len:row[8],sizeScale:row[14]});
    effort=Math.max(effort,fit*activity(sim.ecology.foodAt('marineOxygen',key)));
   }
   workBed(p,sim.land,sim.ecology,key,awaySeconds,effort);
  }
 }
 const cohort=Number(saved.bedResidents??0);
 const newPlovers=!saved.snowyPloverSurvey&&!saved.rows.some(row=>row[0]==='snowy-plover');
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key||firstSurvey(a)||a.vault&&!saved.vaultSurvey||
  (newPlovers&&a.guild==='snowyPlovers')||
  (!saved.fisherSurvey&&waders[a.guild]?.aerial&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.heronSurvey&&a.guild==='greatBlueHerons'&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.turnstoneSurvey&&a.guild==='ruddyTurnstones'&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.semipalmatedSurvey&&a.guild==='semipalmatedPlovers'&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.willetSurvey&&a.guild==='willets'&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.egretSurvey&&a.guild==='snowyEgrets'&&!saved.rows.some(row=>row[0]===a.speciesId))||
  (!saved.tidalSurvey&&bedById.get(a.speciesId)?.intertidal)||
  (a.decomposer&&(nightCommunity.get(a.speciesId)?.cohort??1)>Number(saved.nightResidents??0))||
  (a.bedAnimal&&(a.urchin?!saved.urchinSurvey:a.browse?!saved.browserSurvey:bedById.get(a.speciesId)?.duct?!saved.galleries:a.stride?.walker==='amphipod'?!saved.pockets:a.seahorse?!saved.horseSurvey:a.pipe?!saved.pipeSurvey:(bedById.get(a.speciesId)?.cohort??1)>cohort)&&
   !saved.rows.some(row=>row[0]===a.speciesId)));
 // A new breeding territory keeps the pair and their single shared scrape.
 rec.nurseries=newPlovers?(rec.nurseries??[]).filter(s=>s.parent.guild==='snowyPlovers'):[];
 // Restore parents first. A year away invalidates last year's nesting window.
 const dependent=[],walkers=[];
 for (const row of saved.rows) {
  const [savedId,slot,age,maxAge,lifeStage,growth,energy,satiation,len,width,height,wingSpan,cycle,natalIndex,sizeScale,rank,sex,clawRight,color,accent,clawTip,floodHours,sheltered]=row;
  const id=nightId(savedId);
  const sites=habitat.get(id);
  // A household can leave its original habitat or lose its occupant.
  // Reconstruct the actual aperture and solved limbs, even if the old
  // beach is now flooded or the map no longer passes its slope test.
  if(row[17]?.vault){
   if(!sim.sketchWildlife||!sim.habitatTravel||!sim.smallBedWildlife)continue;
   const house=structuredClone(row[17]),empty=house.vault.empty;
   const pose=row[24]&&structuredClone(row[24]);
   const {x,z}=house,bedY=sim.land.height(x,z);
   const a=create({...houseTraits(empty),slot,age:age+elapsed,maxAge,len,width,height,lifeStage,growth,
    ...house,homeX:x,homeZ:z,bedY,y:bedY+height*.5,...pose},true);
   Object.assign(a,{energy,satiation},pose);
   if(!empty&&a.age>=maxAge)vacate(a);
   restoreReserve(a,row[27],awaySeconds??0);
   if(row[23]?.until>sim.time)a.handMemory={...row[23]};
   continue;
  }
  // A migrant can outlive the meadow or settle on an unsurveyed shore.
  // Restore the individual without making its destination a nursery.
  if(saved.bedResidents&&sim.smallBedWildlife&&bedById.get(id)?.bed){
   const a=restoreBed(sim,rec,row,elapsed,awaySeconds,bedRandom,saved.tidalFlat);
   if(saved.tidalFlat&&a?.walk&&a.lifeStage==='adult')walkers.push(a);
   continue;
  }
  if(sites?.[0]?.guild==='hermitCrabs' && (replace.has('hermitCrabs') || age+elapsed>=maxAge) && row[17]){
   const site=sites?.[slot%sites.length];
   if(!row[19]||!site||!abandon({...site,hermit:structuredClone(row[19])},sim.ecology?.crabCuticle))
    rec.vacantShells?.push(row[17]);
  }
  const root=row[17]?.root&&nightCommunity.has(id)?row[17].root:null;
  if(root){
   if(!sim.sketchWildlife||!sim.smallBedWildlife||nightCommunity.get(id).subtidal&&!sim.subtidalLife||nightCommunity.get(id).jet&&!sim.pelagicNight)continue;
  }else if(!sites?.length||replace.has(sites[0].guild))continue;
  // The regional solver already settled mortality during the absence.
  // Expire the saved identity without charging the returning viewer again.
  if(age+elapsed>=maxAge)continue;
  const spec=root?rootSite(id,root,sim.land,height,swaleWater(sim)):sites[(slot??0)%sites.length];
  const traits=id==='shore-fly'&&!elapsed?row[17]:id==='killifish'?{dryHours:row[17]??0,color:color??spec.color,accent:accent??spec.accent,
   basinX:row[20]??spec.basinX,basinZ:row[21]??spec.basinZ,skipNursery:row[22]===false}
   :id==='bonnethead-shark'?{shortageHours:row[17]??0,skipNursery:cycle!=null||growth<1}
   :colonies[spec.guild]?.patrol||id==='pompano'?{shortageHours:row[17]??0}
   :id==='royal-tern'?{shortageHours:row[17]??0,skipNursery:row[18]===false,billMeal:row[19]??0}
   :id==='baitfish'||id==='laughing-gull'?{shortageHours:row[17]??0,skipNursery:row[18]===false}
   :id==='tiger-beetle'||id==='racerunner'?{floodHours:row[17]??0,shortageHours:row[18]??0}
   :id==='pinfish'?{hypoxiaHours:row[17]??0}
   :spec.guild==='hermitCrabs'?{shellFit:row[17]??len*sizeScale*1.06,hermit:row[19]&&structuredClone(row[19]),softHours:row[20]??0}
   :spec.guild==='fiddlerCrabs'
   ?{floodHours:floodHours??0,clawRight:clawRight??spec.clawRight,color:color??spec.color,accent:accent??spec.accent,burrowRadius:id===climber?0:width*.85,y:spec.bedY+height*.92}
   :swimmingSpecies(id)
   ?{color:color??spec.color,accent:accent??spec.accent,clawTip:clawTip??spec.clawTip}
   :colonies[spec.guild]?.driftDays?{color:color??spec.color,accent:accent??spec.accent}:id==='ghost-crab'?{clawRight:clawRight??spec.clawRight,color:color??spec.color,
   accent:accent??spec.accent,burrowRadius:width*.92,y:spec.bedY+height*.92}:null;
  const a=create({...spec,...traits,sex:sex??spec.sex,slot,age:age+elapsed,maxAge,lifeStage,growth,energy,satiation,
   len,width,height,wingSpan,rank,hasNest:cycle==null && spec.hasNest,...row[26]},true);
  restoreReserve(a,row[27]);
  if(row[23]?.until>sim.time)a.handMemory={...row[23]};
  if(row[25]){
   a.raidFood={...row[25].food};
   a.digestUntil=sim.time+Math.max(0,row[25].cooldown-elapsed/.08);
  }
  if(a.crabStage!=null||a.hermit){
   Object.assign(a,{energy,satiation,softHours:a.hermit?row[20]??0:row[28]??0});
   if(growCrab(a,elapsed,sim.ecology))sim._initAgentRig(a,sim.land);
  }else if(!isFlier(a.guild))Object.assign(a,{lifeStage,growth,sizeScale});
  if(id==='marsh-periwinkle'){
   a.climb=a.stem?row[17]??0:0;
   placeOnStem(a);
  }
  if(id==='tiger-beetle')restoreBeetle(a,row[19],elapsed);
  if(id==='dragonlet' && !elapsed && row[17])Object.assign(a,row[17]);
  if((a.guild==='kelpFlies'||a.guild==='sandGnats') && !elapsed)restoreFly(a,row[17]);
  if(id==='beach-hopper' && row[18]>elapsed/.08)shelterHopper(a,row[17],row[18]-elapsed/.08);
  if(a.guild==='hermitCrabs' && row[18]>elapsed/.08)withdrawHermit(a,row[18]-elapsed/.08);
  if(id==='ghost-crab' && row[21]>elapsed/.08)restoreRetreat(a,rec,row[21]-elapsed/.08);
  if(a.guild==='fiddlerCrabs' && sheltered)restoreRetreat(a,rec);
  if(a.crabStage==null&&!a.hermit)Object.assign(a,{energy,satiation});
  a.hunger=a._calcHunger=1-(.65*a.energy+.35*a.satiation);
  if(sim.habitatTravel){
   // No offscreen feeding transactions. Preserve the rooted tissue in
   // darkness and estimate withering from exposure on return.
   if(saved.awaySince!=null){
    const seconds=travelClock(sim,saved);
    if(root)lightResponse(a,a.activity,seconds);
    if(cycle==null&&!a.sessile&&(!a.subtidal||a.emerged))
     placeReturn(sim,key,a,slot,seconds,row[24]?.pocket,swaleWater(sim));
   }else if(row[24]?.x!=null)restoreCheckpointPose(sim,a,row[24]);
  }
  if (cycle!=null) dependent.push({a,cycle,natalIndex,pose:sim.habitatTravel&&saved.awaySince==null&&row[24]?.x!=null});
 }
 if (elapsed<24*90) {
  for(const [id,start,cycle,hatched,phase,remaining,exposureHours,care] of saved.sites){
   const site=rec.nurseries.find(s=>s.parent.speciesId===id);
   if (!site) continue;
   Object.assign(site,{start,cycle,hatched,phase,remaining:remaining??site.plan.count});
   if(exposureHours)site.exposureHours=exposureHours;
   if(care){
    const mate=sim.agents.find(a=>a.sectorKey===key&&a.speciesId===id&&a!==site.parent&&a.lifeStage==='adult'&&
     (a.slot===care.anchor||a.slot===care.partner));
    bindPair(site,site.parent,mate,care);
   }
   for(const child of dependent){
    if(child.a.speciesId!==id || child.cycle!==cycle)continue;
    Object.assign(child.a,{natalSite:site,natalIndex:child.natalIndex});
    if(!child.pose&&isSeabird(child.a.guild))Object.assign(child.a,{airborne:false,x:site.x,z:site.z,y:site.y+child.a.len*.31});
    site.children.push(child.a);
   }
  }
 }
 for(const {a} of dependent)if((a.guild==='sheepsheadMinnows'||a.guild==='baitfish') && !a.natalSite)releaseMinnow(a,a.guild==='baitfish'?.064:undefined);
 for(const colony of returning)restoreColony(rec,colony,sim,key);
 resumeFlat(sim,walkers,elapsed);
 if(saved.bedHatches&&sim.smallBedWildlife)restoreHatches(sim,rec,saved.bedHatches,swaleWater(sim),bedRandom);
 if(elapsed>0) exchange(sim,key,rec,elapsed,true);
}

// A shared guild has one stock per bank. A migrant carries its fraction
// of that stock by body volume, excluding any borrowed shell.
const tissueVolume=a=>a.len*a.width*a.height*(a.sizeScale??1)**3;

// Pick the closest available immigrant on the more populated side.
// Move the existing animal once per sweep, retaining its age and reserves.
function moveResident(sim,key,rec,sites,donors,n,occupied){
 let source;
 for(const group of donors?.values()??[]){
  if(group.count<=(n ? n+1 : 0) || !group.available.length)continue;
  if(!source || group.count>source.count)source=group;
 }
 if(!source)return false;
 const side=Math.sign(source.index-rec.sectorIdx);
 let site;
 for(const s of sites){
  if(!occupied.has(s.slot) && (!site || (s.guild==='baitfish'?s.slot<site.slot:side*(s.homeAlong-site.homeAlong)>0)))site=s;
 }
 if(!site)return false;
 const a=source.available.pop();
 const pool=youngStage(sim.ecology,a)??a.guild;
 const volume=source.tissue?tissueVolume(a):0;
 const count=volume?Math.max(1,source.tissue.volume/volume):source.cohorts?.get(pool)??source.count;
 if(!relocateResident(sim.ecology,pool,a.sectorKey,key,count,a.speciesId))return false;
 if(volume)source.tissue.volume-=volume;
 source.cohorts?.set(pool,count-1);
 source.count--;
 occupied.add(site.slot);
 Object.assign(a,{sectorKey:key,sectorIdx:rec.sectorIdx,foodSector:key,slot:site.slot,
  homeAlong:site.homeAlong,movedHour:sim.bioHours});
 if(site.x!=null)Object.assign(a,{x:site.x,z:site.z,bedY:site.bedY,y:site.bedY+a.height*.72,
  homeX:site.x,homeZ:site.z,homeD:site.homeD,vx:0,vy:0,vz:0,speed:0});
 if(a.guild==='racerunners' && site.x!=null)Object.assign(a,{y:site.y,refuge:site.refuge,attention:null,_cExpValid:false,lizardSpine:null});
 if(site.x!=null&&a.stride?.reptile)sim._initAgentRig(a,sim.land);
 if(a.guild==='tigerBeetles' && site.x!=null)Object.assign(a,{y:site.y,airborne:false,flightTimer:0,attention:null,_cExpValid:false});
 if(a.guild==='dragonlets' && site.x!=null)Object.assign(a,{perch:null,perchX:site.perchX,perchY:site.perchY,
  perchZ:site.perchZ,airborne:false,digestUntil:0,y:site.perchY,cloudX:site.cloudX,cloudZ:site.cloudZ,attention:null,state:'perched',stateLabel:'perched lookout'});
 if(a.guild==='kelpFlies' && site.x!=null){
  Object.assign(a,{y:site.y,hoverAlt:site.hoverAlt,mealMemory:null,_cExpValid:false});
  if(a.buzz){a.forage=site.forage;a.bed=site.bedY;a.buzz.feet=[];a.attention=null;}
 }
 if(a.guild==='sandGnats' && site.x!=null)Object.assign(a,{cloudX:site.cloudX,cloudZ:site.cloudZ,
  y:site.y,zipTargetX:undefined,zipTargetZ:undefined,zipTimer:0,_cExpValid:false});
 if(a.guild==='marshPeriwinkles')Object.assign(a,{stem:site.stem,climb:0,state:'grazing',stateLabel:'settling along marsh edge'});
 if(a.guild==='baitfish' && site.x!=null)Object.assign(a,{y:site.y,homeX:site.homeX??site.x,homeZ:site.homeZ??site.z,
  podId:site.podId,podObj:site.podObj,swimFromX:site.x,swimFromY:site.y,swimFromZ:site.z,
  state:site.state,stateLabel:site.stateLabel,fear:0,panicTimer:0});
 if(isSeabird(a.guild)){
  if(a.guild==='royalTerns')Object.assign(a,{preyTarget:null,divePhase:'patrol',podObj:site.podObj});
  Object.assign(a,{nestStart:site.nestStart,hasNest:site.hasNest,nestX:site.nestX,nestZ:site.nestZ,nestY:site.nestY});
  if(site.x!=null)Object.assign(a,{roostX:site.roostX,roostZ:site.roostZ,perch:null,onPerch:false,
   waterRestX:site.waterRestX,waterRestZ:site.waterRestZ,airborne:true,y:Math.max(site.bedY,0)+2,
   state:'soaring',stateLabel:'arriving along the strand'});
 }
 if(a.guild==='shorebirds' && site.x!=null)Object.assign(a,{anchorAlong:site.homeAlong,
  roostX:site.roostX,roostZ:site.roostZ,y:site.bedY+.046+a.height*.5,
  state:site.state,stateLabel:site.stateLabel,airborne:false,flightTimer:0,airY:0});
 else if(colonies[a.guild]?.patrol && site.x!=null)Object.assign(a,{y:site.y,patrolSign:site.patrolSign,
  state:'cruising',fear:0,preyTarget:null});
 if(a.guild==='coastalSharks'){a.brood=null;a.pouch=null;}
 if(a.guild==='rays'){
  // A resting ray navigates back to its shelter, so move the anchor too.
  if(site.x!=null)Object.assign(a,{shelterX:site.shelterX,shelterZ:site.shelterZ,settleTimer:0});
  a.brood=null;
  a.pouch=null;
 }
 if(a.guild==='surfFish' && site.x!=null)Object.assign(a,{y:site.y,podObj:site.podObj,patrolSign:site.patrolSign,
  state:site.state,stateLabel:site.stateLabel,fear:0,preyTarget:null});
 if(a.guild==='pinfish' && site.x!=null)Object.assign(a,{y:site.y,bedCanopy:undefined,
  state:site.state,stateLabel:site.stateLabel,fear:0,preyTarget:null});
 if(a.guild==='swimmingCrabs' && site.x!=null)Object.assign(a,{
  homeX:site.homeX,homeZ:site.homeZ,podObj:site.podObj,bedCanopy:undefined,
  state:site.state,stateLabel:site.stateLabel,pelagicSwim:0,alertStage:0,fear:0,preyTarget:null});
 if(a.speciesId===arrowShrimp.id){
  delete a.bladePose;
  if(a.arrow)Object.assign(a.arrow,{grip:0,blade:site.blade,support:null});
 }
 if(a.guild==='seagrassShrimp' && site.x!=null)Object.assign(a,{homeX:site.homeX,homeZ:site.homeZ,y:site.y,
  bedCanopy:undefined,tailFlipTimer:0,flipCooldown:0,fear:0,state:site.state,stateLabel:site.stateLabel});
 if(a.guild==='coquinaClams' && site.x!=null)Object.assign(a,{dOffset:site.dOffset,burrowDepth:0,state:'swash-emerging',stateLabel:'tumbling in swash'});
 if(a.guild==='moleCrabs' && site.x!=null)Object.assign(a,{dOffset:site.dOffset,burrowDepth:0,state:'swash-riding',stateLabel:'surfing swash wave'});
 if(a.speciesId===climber){
  delete a.stemPose;
  a.climbAngle=0;
 }
 if(a.guild==='fiddlerCrabs' && site.x!=null)Object.assign(a,{
  burrowX:site.burrowX,burrowZ:site.burrowZ,burrowY:site.burrowY,burrowRadius:a.speciesId===climber?0:a.width*.85,forageStem:site.forageStem,
  burrowDepth:0,alertStage:0,fear:0,state:'feeding',stateLabel:'settling on exposed flat',y:site.bedY+a.height*.92});
 if(a.guild==='ghostCrabs' && site.x!=null)Object.assign(a,{
  burrowX:site.burrowX,burrowZ:site.burrowZ,burrowY:site.burrowY,burrowRadius:a.width*.92,
  targetX:site.x,targetZ:site.z,burrowDepth:0,alertStage:0,state:'foraging',stateLabel:'stalking upper berm',y:site.bedY+a.height*.92});
 a.brood=null;
 a.pouch=null;
 return true;
}

// Preserve exposure across an immediate save or sector switch. Once the
// colony clock advances, the next visit samples the new habitat instead.
function dragonletFlight(a){
 if('flight' in a)return a.flight;
 const {x,y,z,bedY,perchX,perchY,perchZ,airborne,state,stateLabel,vx,vz,speed,yaw,digestUntil}=a;
 return {x,y,z,bedY,perchX,perchY,perchZ,airborne,state,stateLabel,vx,vz,speed,yaw,digestUntil};
}

function flyLanding(a){
 if(a.landing)return a.landing;
 if(a.speciesId==='shore-fly'&&a.buzz){
  const {x,y,z,bed,bedY,homeX,homeZ,phase,yaw,yawRate,vx,vy,vz,airborne,state,stateLabel,buzz,attention,gazeYaw,gazePitch,gazeWeight,forage,offset,releaseAlarm}=a;
  return structuredClone({x,y,z,bed,bedY,homeX,homeZ,phase,yaw,yawRate,vx,vy,vz,airborne,state,stateLabel,buzz,attention,gazeYaw,gazePitch,gazeWeight,forage,offset,releaseAlarm});
 }
 if(a.state!=='alighted' && a.state!=='sheltering')return null;
 return {x:a.x,z:a.z,y:a.y,bedY:a.bedY,state:a.state,stateLabel:a.stateLabel};
}

function restoreFly(a,landing){
 if(landing?.buzz)Object.assign(a,structuredClone(landing));
 else if(landing)Object.assign(a,landing,{speed:0,vx:0,vz:0,airborne:false,_cExpValid:false});
}

// Store only the short vulnerable transition between ground and flight.
// The next active step reassesses weather and refuge against the current site.
function beetleEscape(a){
 if(a.escape)return a.escape;
 if(a.airborne && a.flightTimer>0)return {time:a.flightTimer,alt:a.flightAlt,yaw:a.yaw};
 if(a.state==='wind-sheltering'||a.state==='resting')return {state:a.state};
 return null;
}

function restoreBeetle(a,escape,elapsed=0){
 if(!escape)return;
 if(escape.state){
  if(!elapsed)Object.assign(a,{state:escape.state,stateLabel:'sheltered on the beach'});
  return;
 }
 const time=escape.time-elapsed/.08;
 if(time>0)Object.assign(a,{airborne:true,flightTimer:time,flightAlt:escape.alt,yaw:escape.yaw,
  y:a.bedY+escape.alt,state:'flushing',stateLabel:'buzzing low escape flight over dry beach'});
}

function ghostHideTime(a){
 return a.hideTime??(a.alertStage===3?Math.max(.35,a.alertTimer??0):0);
}

function restoreRetreat(a,rec,time){
 const h=a.height*(a.sizeScale??1),ghost=time!=null;
 const gap=rec.earth?enterGround(a,rec,null,0,0):h*(ghost?1.35:1.3);
 if(gap<h)return;
 Object.assign(a,{alertStage:3,alertTimer:time??.35,state:'burrowed',
  stateLabel:ghost?'sheltered in sand burrow':'sheltered in swale burrow',
  burrowDepth:gap,x:a.burrowX,z:a.burrowZ,bedY:a.burrowY,y:a.burrowY-gap+h*(ghost?.60:.52),vx:0,vz:0});
}

function compact(a){
 const {sectorKey,sectorIdx,band,speciesId,guild,slot,homeAlong,age,maxAge,energy,satiation,
  growth,lifeStage,sizeScale,len,width,height,sex,rank,movedHour,natalIndex,clawRight,color,accent,clawTip,floodHours,shellFit,climb,basinX,basinZ,dryHours,hypoxiaHours,shortageHours}=a;
 const pouch=a.brood && {start:a.brood.start,cycle:a.brood.cycle,hatched:a.brood.hatched,
  phase:a.brood.phase,remaining:a.brood.remaining};
 if(a.brood?.exposureHours)pouch.exposureHours=a.brood.exposureHours;
 if(a.brood?.care)pouch.care={...a.brood.care};
 const bird=isSeabird(a.guild)?{billMeal:a.billMeal,wingSpan:a.wingSpan,nestStart:a.nestStart,hasNest:a.hasNest,nestX:a.nestX,nestZ:a.nestZ,nestY:a.nestY,downy:a.downy}:null;
 const raid=a.raidFood?{raidFood:{...a.raidFood},digestUntil:a.digestUntil}:null;
 return {...bird,...raid,...(a.displayPhase!=null?{displayPhase:a.displayPhase}:null),...(a.crabStage!=null?{crabStage:a.crabStage,softHours:a.softHours??0}:null),...(a.stamina!=null?{stamina:a.stamina}:null),...(a.handMemory?{handMemory:{...a.handMemory}}:null),...(guild==='dragonlets'?{flight:dragonletFlight(a)}:null),...(guild==='kelpFlies'||guild==='sandGnats'?{landing:flyLanding(a)}:null),...(guild==='tigerBeetles'?{escape:beetleEscape(a)}:null),...(guild==='ghostCrabs'?{hideTime:ghostHideTime(a)}:null),...(guild==='beachHoppers'?{coverTime:a.coverTime??0,burrowDepth:a.burrowDepth??0}:null),...(guild==='hermitCrabs'?{shellWait:a.shellWait??0,...(a.hermit?{hermit:structuredClone(a.hermit),softHours:a.softHours??0}:null)}:null),pouch,sheltered:a.alertStage===3,dependent:!!a.natalSite,sectorKey,sectorIdx,band,speciesId,guild,slot,homeAlong,age,maxAge,energy,satiation,
  growth,lifeStage,sizeScale,len,width,height,sex,rank,movedHour,natalIndex,clawRight,color,accent,clawTip,floodHours,shellFit,climb,basinX,basinZ,dryHours,hypoxiaHours,shortageHours};
}

// Old archives have the census hour but no departure timestamp. Active
// sectors are rebuilt separately from their exact checkpoint.
export function migrateTravelClocks(sim){
 for(const {ledger} of Object.values(colonies))for(const c of sim[ledger].values()){
  if(c.awaySince!=null)continue;
  c.awaySince=sim.time;c.awayHour=c.hour;
  for(const record of c.residents){delete record.flight;delete record.landing;}
 }
}

// The transient landing and flight positions only belong in an active save.
function compactAway(sim,a,saved){
 const record=compact(a);
 if(sim.habitatTravel){
  delete record.flight;delete record.landing;
  if(a.arrow)record.bladePose=checkpointPose(a);
  if(a.speciesId===climber)record.stemPose=checkpointPose(a);
  const pocket=travelPocket(a,sim.land,swaleWater(sim));
  if(pocket){
   record.pocket=pocket;
   if(saved)saved.confined=true;
  }
 }
 return record;
}

function restoreColony(rec,colony,sim,key){
 const restore=a=>{
  const live=materialize(rec,a);
  if(live&&sim.habitatTravel&&colony.awaySince!=null&&!a.dependent){
   const seconds=travelClock(sim,colony);
   // A stationary animal stays on the same plant. Free swimmers
   // disperse when time actually elapses outside the active patch.
   if(a.stemPose){
    restoreCheckpointPose(sim,live,a.stemPose);
    if(seconds)surveyFiddler(live,sim.land,sim.ecology,sim.time,swaleWater(sim)*live.tideFactor,sim.marshStand,seconds);
   }else if(a.bladePose&&(!seconds||a.bladePose.arrow.grip)){
    restoreCheckpointPose(sim,live,a.bladePose);
    if(seconds)live.bedCanopy=undefined;
   }else placeReturn(sim,key,live,a.slot,seconds,a.pocket,swaleWater(sim));
  }
  return live;
 };
 const parent=colony.residents.find(a=>a.pouch?.care&&a.pouch.care.anchor===a.slot)??colony.residents.find(a=>a.pouch);
 const site=parent && restore(parent)?.brood;
 if(site)Object.assign(site,parent.pouch);
 let mate;
 for(const a of colony.residents){
  if(a===parent)continue;
  const live=restore(a);
  if(live&&a.pouch?.care)mate=live;
  if(live && a.dependent && site){
   live.natalSite=site;
   if(isSeabird(live.guild))Object.assign(live,{airborne:false,x:site.x,z:site.z,y:site.y+live.len*.31});
   site.children.push(live);
  }
 }
 if(site?.care)bindPair(site,site.parent,mate);
}

function materialize(rec,a){
 const sites=rec.habitat.get(a.speciesId);
 if(!sites?.length)return;
 const site=sites[a.slot%sites.length];
 const {pouch,dependent,sheltered,hideTime,escape,landing,flight,...traits}=compact(a);
 const fish=a.guild==='sheepsheadMinnows'||a.guild==='baitfish';
 if(a.guild==='sandGnats'&&a.age===0)traits.y=site.bedY+.035;
 if(a.guild==='dragonlets')traits.wingSpan=a.len*1.56;
 if(a.speciesId==='shore-fly')traits.wingSpan=a.len*1.66;
 if(a.guild==='shorebirds')traits.wingSpan=a.len*1.95;
 const live=rec.create({...site,...traits,foodSector:a.sectorKey,skipNursery:isSeabird(a.guild) && (a.dependent || a.lifeStage!=='adult') || fish&&!a.pouch || a.guild==='coastalSharks' && !nurseryAnchor(a)},true);
 Object.assign(live,traits);
 if(live.crabStage!=null)setCrabStage(live);
 if(live.hermit)houseHermit(live);
 restoreReserve(live,traits.stamina);
 if(a.guild==='dragonlets' && flight?.x!=null)Object.assign(live,flight);
 if(a.guild==='tigerBeetles')restoreBeetle(live,escape);
 if(a.guild==='kelpFlies'||a.guild==='sandGnats')restoreFly(live,landing);
 if((a.guild==='coastalSharks'||a.guild==='rays') && live.brood && a.pouch)Object.assign(live.brood,a.pouch);
 if(a.guild==='marshPeriwinkles'){
  if(!live.stem)live.climb=0;
  placeOnStem(live);
 }
 if(a.guild==='fiddlerCrabs'){
  Object.assign(live,{burrowRadius:a.speciesId===climber?0:a.width*.85,y:site.bedY+a.height*.92});
  if(a.sheltered)restoreRetreat(live,rec);
 }
 if(a.guild==='beachHoppers' && a.coverTime>0)shelterHopper(live,a.burrowDepth,a.coverTime);
 if(a.guild==='hermitCrabs' && a.shellWait>0)withdrawHermit(live,a.shellWait);
 if(a.guild==='ghostCrabs'){
  Object.assign(live,{burrowRadius:a.width*.92,y:site.bedY+a.height*.92});
  if(hideTime>0)restoreRetreat(live,rec,hideTime);
 }
 live.hunger=live._calcHunger=1-(.65*a.energy+.35*a.satiation);
 return live;
}

function advanceColony(c,hour,shells,eco){
 const elapsed=Math.max(0,hour-c.hour);
 c.hour=hour;
 for(const a of c.residents){
  a.age+=elapsed;
  if(a.coverTime>0){
   a.coverTime=Math.max(0,a.coverTime-elapsed/.08);
   if(!a.coverTime)a.burrowDepth=0;
  }
  if(a.flight && elapsed>0)a.flight=null;
  if(a.landing && elapsed>0)a.landing=null;
  if(a.escape && elapsed>0){
   if(a.escape.time>elapsed/.08)a.escape.time-=elapsed/.08;
   else a.escape=null;
  }
  if(a.hideTime>0)a.hideTime=Math.max(0,a.hideTime-elapsed/.08);
  if(a.shellWait>0)a.shellWait=Math.max(0,a.shellWait-elapsed/.08);
  if(a.age>=a.maxAge){
   releaseShell(a,c.vacantShells);
   returnSnailShell(a,shells);
  }
  if(a.age<a.maxAge&&eco?.crabCuticle&&(a.hermit||crabMolts[a.speciesId])){
   growCrab(a,elapsed,eco);
  }else if(a.guild!=='hermitCrabs' && !a.dependent && a.lifeStage==='juvenile' && a.growth<1 && a.energy>.5){
   growJuvenile(a,elapsed,eco);
  }
 }
 c.residents=c.residents.filter(a=>a.age<a.maxAge);
 if(c.residents[0]?.guild==='baitfish')releaseOrphans(c);
 if(c.residents[0]?.guild==='sheepsheadMinnows' && !c.residents.some(a=>a.pouch)){
  for(const a of c.residents)if(a.dependent)releaseMinnow(a);
 }
 if(c.residents[0]?.guild==='seagrassShrimp' && !c.residents.some(a=>a.pouch)){
  for(const a of c.residents)if(a.dependent)releaseShrimp(a);
 }
}

// Keep ordinary tidal immersion reversible. A sustained surge can wash out
// low burrows first. Tolerance and drainage rates are simulation parameters.
function updateFlats(sim,coast,hours){
 const eco=sim.ecology,tide=eco?.tide;
 const water=tide?.effectiveDatumM??sim.land?.climate?.seaLevelOffset??0;
 for(const [key,c] of coast){
  const banks=bySpecies(c.sites);
  const depth=site=>water*(site.tideFactor??1)-site.burrowY;
  c.exposed=c.sites.filter(site=>depth(site)<-.005);
  const count=c.residents.length;
  if(!count)continue;
  const stock=eco?.foodAt?.('fiddlerCrabs',key)??1;
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   const sites=banks.get(a.speciesId)??c.sites;
   const site=sites[a.slot%sites.length],head=depth(site);
   a.flooded=head>=-.005;
   if(!c.rec)a.sheltered=a.flooded&&a.speciesId!==climber;
   if(stock<=.02)return false;
   // A submerged bank blocks settlement even while an individual
   // above it remains dry. Use the last observed stance while away.
   const body=a.stemPose??a;
   const rise=body.climbAngle&&stemIntact(site.forageStem,sim.marshStand)?Math.max(0,body.y-site.burrowY):0;
   const severe=head-rise>.4 && tide?.stormSurgeM>.2;
   a.floodHours=Math.max(0,(a.floodHours??0)+(severe?hours:-2*hours));
   return a.floodHours<12+12*a.rank;
  });
  const lost=count-c.residents.length;
  if(lost && stock>.02 && eco){
   const fraction=lost/count;
   eco.transfer('fiddlerCrabs',null,(stock-.02)*fraction/PATCH_COUNT,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
 }
}

// Once the scheduling adult disappears, surviving fry swim independently.
function releaseOrphans(c){
 for(const a of c.residents){
  const lost=a.natalSite?!c.residents.includes(a.natalSite.parent):a.dependent && !c.residents.some(p=>p.pouch);
  if(lost)releaseMinnow(a,.064);
 }
}

function updateSchool(sim,key,c,hours){
 const eco=sim.ecology,count=c.residents.length;
 if(!count || !eco?.foodAt)return;
 const stock=eco.foodAt('baitfish',key);
 const prey=Math.max(0,eco.foodAt('plankton',key)-.02);
 // Only persistent local food failure adds losses beyond background turnover.
 const deficit=1-3*Math.min(1,prey/.24);
 let lostYoung=0;
 c.residents=c.residents.filter(a=>{
  if(a.carried)return true;
  const stage=youngStage(eco,a);
  if(stage){
   const water=a.foodSector??key;
   const supply=eco.foodAt(stage,water)>0?youngSupply(eco,water,fishLength(a)):0;
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*(1-3*supply));
   if(a.shortageHours>=12*(1+a.rank)){
    eco.recordDeath('baitfish','starvation',false,water,0,a.speciesId,stage);
    a.alive=false;
    a.deathCause='starvation';
    lostYoung++;
    return false;
   }
   growFry(a,hours,supply,eco.waterTempC);
   return true;
  }
  if(stock<=.02)return false;
  a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*deficit);
  return a.shortageHours<(a.lifeStage==='juvenile'?12:30)*(1+a.rank);
 });
 const lost=count-c.residents.length-lostYoung;
 if(lost && stock>.02){
  eco.transfer('baitfish',null,(stock-.02)*lost/count/PATCH_COUNT,0,undefined,key,0,false,true);
  eco.energyFlow.deaths+=lost;
 }
}

// A school splits in small groups. Choose one receiving pod and one donor
// pod per crossing, carrying each fish's share of local tissue with it.
function exchangeSchools(sim,coast,hours,randomFor){
 const eco=sim.ecology;
 if(!eco?.foodAt)return;
 for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  const supply=foodSupply(eco,'baitfish','baitfish',key);
  const space=Math.floor(c.sites.length*Math.min(1,supply))-c.residents.length;
  if(space<2 || randomFor(c.sectorIdx)()>=-Math.expm1(-hours*supply/6))continue;
  let source,available,podId;
  for(const step of [-1,1]){
   const d=coast.get(c.band+':'+(c.sectorIdx+step));
   if(!d || d.residents.length<c.residents.length+4 || d.residents.length<=(source?.residents.length??0))continue;
   const pods=new Map();
   for(const a of d.residents){
    if(a.pocket||a.confined||a.carried||a.isPlaced||a.natalSite||a.dependent||a.movedHour===sim.bioHours||
       (a.brood?.phase??a.pouch?.phase??'inactive')!=='inactive')continue;
    const id=d.sites[a.slot%d.sites.length].podId;
    if(!pods.has(id))pods.set(id,[]);
    pods.get(id).push(a);
   }
   for(const [id,group] of pods)if(group.length>=2 && (source!==d || group.length>available.length ||
      (group.length===available.length && id<podId))){
    podId=id;
    source=d;
    available=group;
   }
  }
  if(!source)continue;
  const occupied=new Set(c.residents.map(a=>a.slot));
  // Preserve the surf/offshore lane. Slot order survives nursery replay
  // even when the mother is reconstructed before the rest of the school.
  available.sort((a,b)=>b.slot-a.slot);
  const sites=c.sites.filter(a=>a.podId===podId && !occupied.has(a.slot));
  if(sites.length<2)continue;
  const batch=Math.min(4,space,sites.length,available.length,Math.floor((source.residents.length-c.residents.length)/2));
  const donor={count:source.residents.length,index:source.sectorIdx,available};
  // An independent fish may still be below recruitment size. Transfer its
  // share of its own cohort, even in a pod that also contains adults.
  if(eco.baitfishBudget?.young){
   const cohorts=donor.cohorts=new Map();
   for(const a of source.residents){
    const pool=youngStage(eco,a)??a.guild;
    cohorts.set(pool,(cohorts.get(pool)??0)+1);
   }
  }
  const donors=new Map([[source.sectorIdx,donor]]);
  for(let i=0;i<batch;i++){
   const a=available.at(-1);
   if(!moveResident(sim,key,c,sites,donors,c.residents.length,occupied))break;
   source.residents.splice(source.residents.indexOf(a),1);
   c.residents.push(a);
   eco.energyFlow.emigrants++;
   eco.energyFlow.immigrants++;
  }
 }
}

// Visit each known destination once in geographic order. Only its two
// immediate neighbours can donate. Their updated rosters feed the next visit.
export function exchangeColonies(sim,hours,guild,randomFor){
 const {id,ledger}=colonies[guild];
 const coast=new Map(sim[ledger]);
 for(const [key,c] of coast)advanceColony(c,sim.bioHours,sim.hermitColonies?.get(key)?.vacantShells,sim.ecology);
 for(const [key,rec] of sim.sectorRecords){
  const sites=colonySites(rec.habitat,id,guild);
  if(sites?.length)coast.set(key,{band:rec.band,sectorIdx:rec.sectorIdx,sites,residents:[],rec,vacantShells:rec.vacantShells});
 }
 if(!coast.size && !colonies[guild].driftDays && guild!=='tigerBeetles' && guild!=='racerunners')return;
 const live=new Set();
 for(const a of sim.agents){
  if(colonyKey(a)!==guild||!coast.get(a.sectorKey)?.rec)continue;
  live.add(a);
  if(a.alive!==false)coast.get(a.sectorKey).residents.push(a);
  else if(a.shellFit)releaseShell(a,coast.get(a.sectorKey).vacantShells,sim.ecology);
 }
 if(guild==='marshPeriwinkles'){
  const water=sim.ecology?.tide?.effectiveDatumM??sim.land?.climate?.seaLevelOffset??0;
  for(const [key,c] of coast){
   const cover=marshCover(sim.ecology,key);
   const refuge=site=>stemIntact(site.stem,sim.marshStand)?site.stem.height*cover:0;
   // Retire exhausted representatives even if no stem is open to settlers.
   if(sim.ecology?.foodAt?.(guild,key)<=.02)c.residents=c.residents.filter(a=>a.carried);
   c.exposed=c.sites.filter(site=>refuge(site)>.04 && site.bedY+refuge(site)>water+.025);
   if(!c.rec)for(const a of c.residents){
    const site=c.sites[a.slot%c.sites.length];
    const depth=water-site.bedY;
    a.climb=depth>-.025?Math.min(refuge(site),depth+.08):0;
   }
  }
 }
 if(guild==='hermitCrabs')for(const c of coast.values())growHermits(c,hours);
 if(isSeabird(guild))updateSeabirds(sim,coast,hours,guild);
 else if(guild==='shorebirds')updateFlocks(sim,coast,hours);
 else if(colonies[guild].patrol)updatePatrols(sim,coast,hours,randomFor,guild,colonies[guild]);
 const field=colonies[guild].emergence;
 if(field)for(const [key,c] of coast)emergeFliers(sim,key,c,guild,field);
 if(guild==='surfFish')for(const [key,c] of coast)updateTrough(sim,key,c,hours);
 if(guild==='baitfish')for(const [key,c] of coast)updateSchool(sim,key,c,hours);
 if(guild==='pinfish')for(const [key,c] of coast){
  // Accumulate severe local oxygen debt before any destination can draw donors.
  // Regional background mortality has already reduced the remaining stock.
  const eco=sim.ecology,oxygen=eco?.foodAt?.('marineOxygen',key)??1;
  const count=c.residents.length;
  if(!count)continue;
  const stock=eco?.foodAt?.(guild,key)??1;
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   if(stock<=.02)return false;
   const rate=oxygen<.1?1-oxygen/.1:-2*feedingCapacity(guild,oxygen);
   a.hypoxiaHours=Math.max(0,(a.hypoxiaHours??0)+hours*rate);
   return a.hypoxiaHours<(a.lifeStage==='juvenile'?4:9)*(1+.5*a.rank);
  });
  const lost=count-c.residents.length;
  if(lost && stock>.02 && eco){
   eco.transfer(guild,null,(stock-.02)*lost/count/PATCH_COUNT,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
 }
 if(guild==='tigerBeetles'||guild==='racerunners')cycleDuneBroods(sim,coast,hours,randomFor,guild);
 if(guild==='fiddlerCrabs')updateFlats(sim,coast,hours);
 if(guild==='baitfish')exchangeSchools(sim,coast,hours,randomFor);
 else if(guild==='sheepsheadMinnows')cycleSwales(sim,coast,hours,randomFor);
 else for(const [key,c] of [...coast].sort((a,b)=>a[1].sectorIdx-b[1].sectorIdx)){
  const {band,sectorIdx,sites}=c,random=randomFor(sectorIdx);
  const adjacent=[coast.get(band+':'+(sectorIdx-1)),coast.get(band+':'+(sectorIdx+1))].filter(Boolean);
  const local={smallBedWildlife:sim.smallBedWildlife,day:sim.land?.climate?.dayOfYear??155,bioHours:sim.bioHours,ecology:sim.ecology,agents:c.residents.concat(...adjacent.map(d=>d.residents))};
  const habitat=sharedColony(guild)?bySpecies(c.exposed??sites):new Map([[id,c.exposed??sites]]);
  exchange(local,key,{band,sectorIdx,random,vacantShells:c.vacantShells,habitat},hours);
  c.residents=local.agents.filter(a=>a.sectorKey===key);
  for(const d of adjacent)d.residents=d.residents.filter(a=>a.sectorKey!==key);
 }
 if(colonies[guild].driftDays)cycleLarvae(sim,coast,hours,randomFor,guild,colonies[guild]);
 const retain=new Set();
 for(const c of coast.values()){
  if(guild==='rays'||guild==='coastalSharks'){
   for(const a of c.residents){
    if(a.natalSite && !c.residents.includes(a.natalSite.parent))releasePup(a);
    else if(a.dependent && !c.residents.some(b=>b.pouch))releasePup(a);
   }
  }
  if(guild==='marshPeriwinkles')delete c.exposed;
  if(guild==='fiddlerCrabs'){
   delete c.exposed;
   // Temporary flood state is a reserved slot on active residents. Deleting
   // it put every crab on the slow property path after the first exchange.
   for(const a of c.residents)if(live.has(a))a.flooded=undefined;else delete a.flooded;
  }
  if(guild==='baitfish')releaseOrphans(c);
  if(!c.rec){
   c.residents=c.residents.map(a=>live.has(a)?compactAway(sim,a):a);
   continue;
  }
  const rec=c.rec;
  if(guild==='seagrassShrimp'){
   for(const a of c.residents)if(a.natalSite && !c.residents.includes(a.natalSite.parent))releaseShrimp(a);
  }
  const carriesYoung=isSeabird(guild)||guild==='coastalSharks'||guild==='rays'||guild==='baitfish'||guild==='beachHoppers'||guild==='seagrassShrimp'||guild==='sheepsheadMinnows';
  if(isSeabird(guild))for(const site of rec.nurseries??[])if(site.parent.guild===guild)retainPair(site,c.residents);
  if(carriesYoung && rec.nurseries)rec.nurseries=rec.nurseries.filter(s=>s.parent.guild!==guild||c.residents.includes(s.parent));
  for(const a of c.residents){
   if(live.has(a))retain.add(a);
   else {
    const arrival=materialize(rec,a);
    if(guild==='baitfish' && arrival && arrival.lifeStage==='adult' && arrival.sex==='F')registerNursery(rec,arrival,sim.land);
   }
  }
  if(carriesYoung && !rec.nurseries?.some(s=>s.parent.guild===guild)){
   const parent=c.residents.find(a=>live.has(a) && nurseryAnchor(a));
   if(parent){
    registerNursery(rec,parent,sim.land,swaleWater(sim));
    if(sim.speciesCare&&parent.brood?.plan.type==='nest')linkResidents(parent.brood,c.residents);
   }
  }
 }
 if(retain.size!==live.size)sim.agents=sim.agents.filter(a=>!live.has(a)||retain.has(a));
}

export function exchange(sim,key,rec,hours,skipColonies=false) {
 const groups=new Map(),sources=new Map();
 let tissue;
 for(const a of sim.agents) {
  if(a.alive===false || a.natalSite || a.dependent || (skipColonies && finiteColony(a.guild)))continue;
  if(a.sectorKey!==key){
   const species=sharedColony(a.guild)?a.speciesId:colonyKey(a);
   if(finiteColony(a.guild) && !colonies[species]?.attachedDays && sim.ecology?.foodAt && a.band===rec.band && Math.abs(a.sectorIdx-rec.sectorIdx)===1){
    if(!sources.has(species))sources.set(species,new Map());
    const donors=sources.get(species);
    let group=donors.get(a.sectorKey);
    if(!group){
     group={index:a.sectorIdx,count:0,available:[],stock:sim.ecology.foodAt(colonyKey(a),a.sectorKey)};
     donors.set(a.sectorKey,group);
    }
    if(sharedColony(a.guild)){
     const bank=a.guild+'/'+a.sectorKey;
     tissue??=new Map();
     if(!tissue.has(bank))tissue.set(bank,{volume:0});
     group.tissue=tissue.get(bank);
     group.tissue.volume+=tissueVolume(a);
    }
    group.count++;
    if(group.stock>.02 && !a.pocket && !a.confined && !a.flooded && (a.brood?.phase??a.pouch?.phase??'inactive')==='inactive' && !a.carried && !a.isPlaced && !(a.airY>0) && a.movedHour!==sim.bioHours)group.available.push(a);
   }
   continue;
  }
  if(!groups.has(a.speciesId))groups.set(a.speciesId,[]);
  groups.get(a.speciesId).push(a);
 }
 const flow=sim.ecology?.energyFlow;
 const departures=new Set();
 const depleted=new Set();
 for(const [id,sites] of rec.habitat){
  if(!sites.length)continue;
  const guild=sites[0].guild;
  // Dormant inocula and nocturnal residents emerge in their own right.
  // The open-coast migrant quota has no population for this guild.
  if(sites[0].decomposer||sites[0].vault)continue;
  if(sites[0].bedAnimal){
   // A breeding population recruits through buried clutches. An unoccupied
   // adult survey location is no guarantee of a newly settled animal.
   const resident=bedById.get(id);
   if(resident?.walker||groups.get(id)?.length||!rec.create)continue;
   if(resident?.urchin){
    const {x,z}=sites[0],h=sim.land.height(x,z);
    if(h>=swaleWater(sim)-.09||!urchinHabitat(resident,sim.land,x,z,h))continue;
    sites[0].bedY=h;sites[0].y=h+.5*sites[0].height;
   }
   // Only fill vacancies from an extant local stock. Never retire a moved
   // or handled individual just because this patch has fewer food cells.
   if(canSettle(resident,sim.ecology,key,sites[0])
      &&rec.random()<-Math.expm1(-hours/18)){
    const site=sites[0],t=resident.browse??resident.urchin;
    const recruit={...site,vacant:false,age:0};
    if(t)recruit.maxAge=24*t.lifeDays*(.8+.4*rec.random());
    rec.create(recruit,true);
   }
   continue;
  }
  if(skipColonies && finiteColony(guild))continue;
  const fiddler=guild==='fiddlerCrabs',hermit=guild==='hermitCrabs';
  const swimming=guild==='swimmingCrabs',species=swimming?id:guild;
  const pinfish=guild==='pinfish';
  const arrow=id===arrowShrimp.id;
  const paired=arrow||pinfish||swimming||fiddler||hermit||guild==='marshPeriwinkles';
  const localStock=sim.ecology?.foodAt?.(species,key)??sim.ecology?.guilds[guild]??1;
  // Standalone single-sector experiments can sample an intact local school.
  // The streamed world skips this path and moves whole groups in exchangeSchools.
  const sampleSchool=guild==='baitfish' && rec.create && localStock>.02;
  const finite=finiteColony(guild) && !sampleSchool,donors=sources.get(sharedColony(guild)?id:species);
  let stock=localStock;
  if(finite){
   for(const group of donors?.values()??[]){
    group.available.sort((a,b)=>(b.homeAlong-a.homeAlong)*Math.sign(group.index-rec.sectorIdx));
    if(localStock<=.02 && group.available.length)stock=Math.max(stock,group.stock);
   }
  }
  const habitat=guild==='seagrassShrimp'&&!arrow?shrimpHabitat(sim.ecology,key):1;
  const supply=arrow?1:foodSupply(sim.ecology,guild,id,key);
  let quality=arrow?arrowQuality(sim.ecology,key,stock):Math.min(1.4,Math.sqrt(Math.max(0,stock-.02))*supply*habitat);
  let capacity=sites.length * Math.min(1.35,Math.sqrt(quality));
  // These slots sample the whole flyway. Seasonal departures already
  // reduce occupancy. Do not evict the pair a second time in winter.
  const passage=waders[guild]&&sim.ecology?.seabirdBudgets?.[guild];
  if(passage)capacity=sites.length;
  if(guild==='surfFish'){
   capacity=Math.floor(sites.length*surfCapacity(supply));
   // Recent settlers remain in their nursery. A lone resident should not
   // shuttle back and forth between two otherwise vacant stretches.
   for(const group of donors?.values()??[]){
    group.available=group.count>1?group.available.filter(a=>a.sizeScale>=.5):[];
   }
  }
  if(guild==='kelpFlies'||guild==='dragonlets'||guild==='tigerBeetles'||guild==='racerunners'){
   // Prefer richer foraging sites. Avoid shuttling between similar occupied sites.
   for(const [from,group] of donors??[]){
    if(guild==='racerunners')group.available=group.available.filter(a=>a.lifeStage==='adult');
    if(supply<=.15 || (localStock>.02 && supply<=foodSupply(sim.ecology,guild,id,from)+.08))group.available=[];
   }
  }
  if(guild==='shorebirds'||isSeabird(guild)){
   capacity=flockCapacity(sites.length,supply);
   for(const [from,group] of donors??[]){
    const other=foodSupply(sim.ecology,guild,id,from);
    if(supply<=other+.08)group.available=[];
   }
  }else if(colonies[guild]?.patrol){
   const score=patrolQuality(sim.ecology,guild,key,supply);
   quality=patrolQuality(sim.ecology,guild,key,quality);
   capacity=score>.16?1:0;
   for(const [from,group] of donors??[]){
    const localFood=patrolQuality(sim.ecology,guild,from,foodSupply(sim.ecology,guild,id,from));
    // Keep a lone fish on its patrol unless the vacant stretch is richer.
    group.available=group.available.filter(a=>a.sizeScale>=.5 &&
     (a.lifeStage==='adult'||patrolCover(sim.ecology,guild,key)>0) &&
     (group.count>1 || score>localFood+.08));
   }
  }
  let refuge=1;
  if(pinfish){
   refuge=Math.max(0,Math.min(1,((sim.ecology?.canopyAt?.(key)??1)-.15)/.85));
   // Adults forage over bare sediment. Juveniles settle among blades.
   if(!refuge)for(const group of donors?.values()??[])group.available=group.available.filter(a=>a.lifeStage==='adult');
   capacity=sites.length*Math.min(1,Math.sqrt(quality))*(.24+.76*refuge);
  }
  if(swimming){
   const grass=Math.max(0,Math.min(1,((sim.ecology?.canopyAt?.(key)??1)-.15)/.85));
   const oxygen=Math.max(0,Math.min(1,((sim.ecology?.foodAt?.('marineOxygen',key)??1)-.08)/.32));
   const refuge=id==='blue-crab'?.12+.88*grass:1-.2*grass;
   quality*=oxygen*refuge;
   // Leave nursery room even in a two-adult surf trough.
   capacity=(sites.length+1)*Math.min(1,Math.sqrt(2.5*quality));
  }
  let residents=groups.get(id)??[];
  // Predation can exhaust the tissue pool before every representative
  // disappears. Retire stale residents without charging a second death.
  if(finite && localStock<=.02 && residents.length){
   for(const a of residents)if(!a.carried){
    if(hermit)releaseShell(a,rec.vacantShells,sim.ecology);
    depleted.add(a);
   }
   residents=residents.filter(a=>a.carried);
  }
  // Scallops can jet within the bed. Only drifting larvae cross between beds.
  if(colonies[guild]?.attachedDays)continue;
  // Submerged residents retain their burrows but do not compete for dry slots.
  if(fiddler)residents=residents.filter(a=>!a.flooded);
  const n=residents.length;
  const adults=residents.filter(a=>a.lifeStage==='adult' && a.energy>.45);
  // Vacant territories can be taken by surviving adults, including former young.
  if (rec.create && adults.length && calendarManaged(id) && !rec.nurseries?.some(s=>s.parent.speciesId===id)){
   const territory=sites.find(site=>site.hasNest);
   for(const adult of adults){
    if(territory)Object.assign(adult,{hasNest:true,nestX:territory.nestX,nestZ:territory.nestZ});
    registerNursery(rec,adult,sim.land);
    if(adult.brood)break;
   }
  }
  // Exchange is faster for small planktonic recruits than long-lived residents.
  const timeScale=colonies[guild]?.patrol||isSeabird(guild)?12:4+Math.min(144,sites[0].len*170);
  const chance=-Math.expm1(-hours/timeScale);
  if(n>capacity*1.35){
   // Colony departures are charged by the destination during migration.
   if(finite)continue;
   const probability=chance*(1-capacity*1.35/n);
   for(const a of residents){
    if(!a.carried &&
       !activeNest(a.brood) && !a.brood?.children.length && rec.random()<probability) departures.add(a);
   }
  }else if(n<capacity){
   // Integrate short-lived cohorts between AI ticks. Only independent,
   // reproductive adults contribute. Calendar breeders use their own clutches.
   const vacancy=1-n/capacity;
   const breeders=guild==='racerunners'||guild==='tigerBeetles'||colonies[guild]?.patrol||colonies[guild]?.driftDays||(finite && localStock<=.02)||calendarManaged(id)||isFlier(guild) ? 0 : adults.length;
   // Emerging insects already paid for development in the regional solver.
   const emerging=finite?0:sim.ecology?.fluxes?.flight?.rates[guild]?.emerged??0;
   const emergence=-Math.expm1(-hours*emerging/Math.max(.02,stock));
   const local=breeders ? -Math.expm1(-hours*12*breeders/(sites.length*adults[0].maxAge)) : 0;
   const migration=breeders && !finite ? Math.min(chance*.32, hours/adults[0].maxAge) : chance*.65;
   const transport=colonies[guild]?.driftDays?Math.min(1.5,.22+2*(sim.ecology?.tide?.waveRunupM??.08)):1;
   const arrival=migration*quality*vacancy*transport;
   let birth=(local+emergence)*quality*vacancy;
   let mother,father;
   if(paired){
    mother=adults.find(a=>a.sex==='F' && !a.carried);
    father=adults.find(a=>a.sex==='M' && !a.carried);
    // Recruitment represents surviving settlers. A pair pays for one
    // cohort at a time. Recruitment cannot originate from immigrant stock alone.
    // Approximate winter/spring return of pinfish settlers from offshore.
    const day=sim.day??155;
    const season=arrow?1:id===bayHermit.id?baySettlement(day)
     :pinfish?refuge*Math.max(0,Math.cos((day-52)*2*Math.PI/365))
     :Math.max(0,Math.cos((day-195)*Math.PI/200));
    birth=mother && father ? -Math.expm1(-hours*season*quality*vacancy/(24*(arrow?arrowBroodDays:12))):0;
   }
   const occupied=finite ? new Set(residents.map(a=>a.slot)) : null;
   let moved=0;
   for(let i=0;i<sites.length && (finite || sim.agents.length<1800);i++){
    const roll=rec.random();
    if(roll>=arrival+birth)continue;
    if(finite && roll>=birth){
     if(n+moved<capacity && moveResident(sim,key,rec,sites,donors,n+moved,occupied)){
      moved++;
      if(flow){flow.emigrants++;flow.immigrants++;}
     }
     continue;
    }
    // A funded brood needs a free burrow or nursery slot.
    // Keep the same compact birth record whether the coast is visible or away.
    if(guild==='ghostCrabs'||paired){
     const parent=paired?mother:adults.find(a=>a.energy>.45);
     if(!parent || n+moved>=capacity)continue;
     let site=hermit?settleHermit(sites,occupied,rec.vacantShells):sites.find(s=>!occupied.has(s.slot));
     if(swimming && !site && !occupied.has(sites.length))site={...sites[0],slot:sites.length};
     if(!site)continue;
     if(paired){
      spendReserve(father,.04,sim.ecology);
      mother=null;
      // An arrow shrimp plot samples a sex and mature size together.
      // Draw from the same founding size range for a new individual.
      site=arrow?{...site,...newArrow(rec.random)}:{...site,sex:rec.random()<.5?'M':'F'};
     }
     spendReserve(parent,.28,sim.ecology);
     occupied.add(site.slot);
     moved++;
     const child=compact({...site,band:rec.band,sectorKey:key,sectorIdx:rec.sectorIdx,
      age:0,maxAge:arrow?site.maxAge:parent.maxAge,lifeStage:'juvenile',growth:arrow?0:.3,sizeScale:arrow?.6:.72,energy:.65,
      satiation:.6,rank:rec.random(),movedHour:sim.bioHours});
     if(sim.smallBedWildlife){
      setCrabStage(child);
      if(hermit)houseHermit(child);
     }
     if(rec.create)materialize(rec,child);
     else sim.agents.push(child);
     sim.ecology?.recordBirth(guild);
     continue;
    }
    if(sim.agents.length>=1800)continue;
    if(passage){
     const site=sites[i];
     if(n+moved>=capacity||site.rank>waderOccupancy(localStock)||residents.some(a=>a.slot===site.slot))continue;
     rec.create({...site},true);
     moved++;
     if(flow)flow.immigrants++;
     continue;
    }
    const spec=sites[Math.floor(rec.random()*sites.length)];
    if(roll<birth && isFlier(guild)){
     rec.create({...spec,rank:rec.random(),age:0,lifeStage:'adult',growth:1},true);
     sim.ecology?.recordBirth(guild);
    }else if(roll<birth){
     const parent=adults.find(a=>a.energy>.45);
     if(!parent)continue;
     spendReserve(parent,.28,sim.ecology);
     rec.create({...spec,rank:rec.random(),age:0,lifeStage:'juvenile',growth:.3},true);
     sim.ecology?.recordBirth(spec.guild);
    }else{
     rec.create({...spec,rank:rec.random()},true);
     if(flow)flow.immigrants++;
    }
   }
  }
 }
 if(depleted?.size)sim.agents=sim.agents.filter(a=>!depleted.has(a));
 if(departures.size){
  if(flow)flow.emigrants+=departures.size;
  sim.agents=sim.agents.filter(a=>!departures.has(a));
 }
}

// Dependent chicks do not occupy adult foraging slots. A missed meal is
// reversible, while prolonged shortages exhaust small reserves first.
function updateSeabirds(sim,coast,hours,guild){
 const eco=sim.ecology;
 if(!eco?.seabirdBudgets)return;
 for(const [key,c] of coast){
  const stock=eco.foodAt(guild,key),food=foodSupply(eco,guild,colonies[guild].id,key);
  const dependent=a=>a.natalSite||a.dependent;
  let adults=0,lost=0;
  c.residents=c.residents.filter(a=>{
   if(a.carried)return true;
   if(dependent(a))return true;
   if(stock<=.02)return false;
   adults++;
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*Math.max(-2,1-food/.14));
   if(a.shortageHours<72*(1+a.rank))return true;
   lost++;return false;
  });
  if(lost){
   eco.transfer(guild,null,(stock-.02)*lost/adults/PATCH_COUNT,0,undefined,key,0,false,true);
   eco.energyFlow.deaths+=lost;
  }
  // A temporarily absent parent interrupts provisioning. Losing the last
  // attending adult leaves no parent to resume care.
  const parent=c.residents.find(a=>a.brood||a.pouch);
  const mate=c.residents.find(a=>a!==parent&&(a.brood?.care||a.pouch?.care));
  c.residents=c.residents.filter(a=>{
   if(!dependent(a)||a.carried)return true;
   // Resolve a pending return trip once offscreen. Only transfer the fish
   // actually caught before departure, never a second background catch.
   const donor=parent?.billMeal>0?parent:mate;
   if(!c.rec && donor?.billMeal>0 && donor.pouch?.phase==='young' && a.satiation<.78){
    provisionChick(donor,a,hours/.08,eco,true);
   }
   const supply=(parent&&!parent.carried||mate&&!mate.carried)?food:0;
   a.shortageHours=Math.max(0,(a.shortageHours??0)+hours*Math.max(-2,1-supply/.28));
   if(parent && a.shortageHours<18+24*a.growth)return true;
   a.alive=false;
   eco.recordChickDeath(guild,key);
   return false;
  });
 }
}
