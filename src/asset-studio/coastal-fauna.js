import {drawArrow} from './arrow-shrimp-form.js';
import {arrowShrimp,startArrow,surveyArrows,holdArrow} from './arrow-shrimp.js';
import {dorsalRig} from './lined-seahorse.js';
import {cuticleReliefGLSL} from './layered-cuticle.js';
import {birdMaterials,greenShell,OrganismSurfaces} from './organism-materials.js';
import {projectionGLSL} from './vertex-wobble.js';
import {FeatherCoat,downLimit} from './feather-coat.js';
import {sampleSpine} from './serpentine.js';
import {startBell,primeBell,carryBell} from './night-life/bell.js';
import {seedNight,seedSubtidal,seedWaterColumn,darkness} from './night-life/residents.js';
import {lightResponse,localActivity,failing,stepNight} from './night-life/forage.js';
import {surveyVault,stepLantern,vacate} from './lantern-hermit.js';
import {shellObstacles} from './clam-physiology.js';
import {surveyShellBed,stepShellBeds,resumeShellBed,rehomeShellBeds} from './giant-clam.js';
import {clamGLSL} from './clam-surface.js';
import {drawShellBed} from './clam-form.js';
import {drawVault} from './lantern-form.js';
import {articulatedStride,driveWalker,initPair} from './ground-stride.js';
import {wallShadow} from './night-life/wall-shadow.js';
import {wallLightGLSL} from './night-life/wall-light.js';
import {seaSurfaceGLSL,tissueFormsGLSL} from './night-life/sea-surface.js';
import {cowlGLSL} from './night-life/cowl.js';
import {porcelainGLSL} from './night-life/porcelain.js';
import {drawNight,drawFilm} from './night-life/forms.js';
import {meadowSite} from './submerged-cover.js';
import {SHADOW_NEAR_RADIUS} from './coastal-shadows.js';
import {jointExtent} from './wildlife-anatomy.js';
import {pigmentAnimal} from './individual-traits.js';
import {bindReef} from './island-shore/reef-feeding.js';
import {orientTenant} from './refuge-interiors.js';
import {Shelters,activeShelterChanges} from './animal-shelter.js';
import {bindBarriers,barriers} from './wildlife-barriers.js';
import {archiveSites,travelClock,returnSites,checkReturnStep,rememberConfined,travelPocket} from './wildlife-travel.js';
import {amphipodShape} from './amphipod-form.js';
import {startAmphipod} from './amphipod.js';
import {startBrowser} from './meadow-grazers.js';
import {urchinShape} from './urchin-form.js';
import {grazerShape} from './meadow-forms.js';
import {galleryShape,drawGalleries} from './gallery-forms.js';
import {stepGalleries} from './bed-gallery.js';
import {startMudShrimp} from './gallery-residents.js';
import {surveyEarth} from './animal-earthwork.js';
import {stepPockets,drawPockets} from './sediment-pocket.js';
import {drawSmallBed} from './coastal-small-bed.js';
import {recordBedAbsence} from './coastal-bed-travel.js';
import {floorBelow} from './wildlife-routes.js';
import {createWalker} from './benthic-walker.js';
import {initBird,beginBird,finishBird,sampleBird} from './shorebird-motion.js';
import {carryStride,sampleStride,driveReptile} from './ground-stride.js';
import {poseLag} from './wildlife-follow.js';
import {OrbitGaze} from './orbit-gaze.js';
import {drawSpawn} from './shore-probes.js';
import {setInstar,growCuticle,incubate} from './horseshoe-life.js';
import {finishShields} from './shield-contact.js';
import {recentTide,surveyFlats,tidalShore,visitTide} from './spawning-shore.js';
import {startUrchin} from './urchins.js';
import {bedById,bedPrey} from './coastal-bed-stocks.js';
import {backshoreExtension} from './coastal-morphology.js';
import {startPipefish,surveyPipefish} from './gulf-pipefish.js';
import {seedBedAnimals,moveBedResident,recycleBedAnimal} from './coastal-bed-animals.js';
import {drawCoastalFish,fishProfiles} from './fish-form.js';
import {shellFrameGLSL,shellGrainGLSL} from './sketch-fauna/shell-grain.js';
import {fishGLSL,fishUniforms} from './fish-skin.js';
import {beachBirds,drawBeachBird} from './beach-birds.js';
import {beachMouseGLSL} from './beach-mouse-skin.js';
import {buckeyeWingGLSL,wingBoundaryGLSL} from './buckeye-wing.js';
import {beachBirdGLSL} from './beach-bird-skin.js';
import {seedMarshBed} from './ribbed-mussel.js';
import {seedSand} from './sand-mollusks.js';
import {seedHares} from './sea-hare.js';
import {gulfOysterMix} from './eastern-oyster.js';
import {seedEncrusters,stepEncrusters,liftEncruster,releaseEncruster} from './ivory-barnacle.js';
import {shelfCuts} from './intertidal-settlement.js';
import {reliefGLSL} from './wildlife-relief.js';
import {drawDrill} from './drill-form.js';
import {drawEncrusters} from './barnacle-form.js';
import {oysterGLSL,drawOyster} from './oyster-form.js';
import {barnacleGLSL} from './barnacle-skin.js';
import {drawRacerunner,drawWhiptail} from './racerunner.js';
import {axisPoint,reptileFrame,reptileHead} from './reptile-anatomy.js';
import {drawTerrapin} from './terrapin.js';
import {terrapinGLSL} from './terrapin-skin.js';
import {drawCoquina,coquinaGLSL} from './coquina.js';
import {shoreSketchById,seedSketches} from './sketch-fauna/residents.js';
import {leaveShell} from './sketch-fauna/shell-remains.js';
import {lookoutSeat,mountLookout,timberWalk} from './sketch-fauna/behavior.js';
import {establishCrescents} from './sketch-fauna/shingle.js';
import {RollingStones} from './island-shore/stones.js';
import {connectActor,packJoinPigment} from './fauna-joins.js';
import {PoseVisibility} from './fauna-visibility.js';
import {drawSketch} from './sketch-fauna/forms.js';
import {collectHand,pickAnimal} from './island-shore/animal-contact.js';
import {occupied,visitorPresent,transferVisitors,bottomGroups,bankGroups,reopenVisits} from './wildlife-presence.js';
import {moundHeight} from './island-shore/support.js';
import {tidalHunters,surveyWader} from './snowy-egret.js';
import {barrierSpecies,snowyPlover,barrierTraits,barrierResidents,terrapinForm} from './barrier-residents.js';
import {inTerritory,waders,waderOccupancy} from './coastal-waders.js';
import {beachTigerBeetle} from './beach-tiger-beetle.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {aerialVeilGLSL} from './coastal-clouds.js';
import {waterDetail} from './coastal-water-column.js';
import {activityClimate} from './wildlife-activity.js';
import {pixelScale,reduceActors} from './gaussian-budget.js';
import {findDuneRefuge} from './coastal-dune-broods.js';
import {swaleWater,growJuvenile} from './coastal-swales.js';
import {youngStage} from './coastal-fish-nursery.js';
import {anchorSnail,returnSnailShell} from './coastal-periwinkles.js';
import {drawHermit,firstHermit} from './hermit-form.js';
import {hermitActivity,houseHermit,releaseShell,seedHermits,seedBayHermits,bayHermit,settlementAge} from './coastal-hermits.js';
import {strandAxes,terrainBasis,exposedShare,carcassPortions,addRemains,advanceRemains,prioritizeRemains} from './coastal-carrion.js';
import {strandMouths} from './coastal-hoppers.js';
import {shoreMouths,bedMouths,countBedGrazer} from './coastal-crab-budget.js';
import {gnatsPerSector,fliesPerSector,dragonletsPerSector} from './coastal-fliers.js';
import {isResidentFish} from './coastal-resident-fish.js';
import {isMollusk} from './coastal-mollusks.js';
import {exert,respondToCue} from './wildlife-defence.js';
import {alertNeighbors,alertSculpts,rememberHand,watchHandler} from './island-shore/handling-memory.js';
import {stepEscape,watchLanding} from './island-shore/release-response.js';
import {releaseWildAnimal} from './island-shore/struggle.js';
import {turnCarried} from './island-shore/hand-tilt.js';
import {WildlifeHover} from './wildlife-hover.js';
import {drawTubeWorms} from './coastal-bed-life.js';
import {FrondView} from './frond-view.js';
import {drawRafts} from './shore-sources.js';
import {AGGREGATE_LIMIT,aggregateFragment,suspendedLight} from './coastal-aggregates.js';
import {startWorm,wormPlans} from './vermiform.js';
import {advanceRecoil,separateRecoil} from './wildlife-recoil.js';
import {openRaftHabitat,rehomeSwimmers,swimPatch,driftCensus} from './raft-fauna.js';
import {settleHunts} from './raft-predation.js';
import {pairCrabs} from './raft-brood.js';
import {settleMeals} from './raft-feeding.js';
import {drawSwimmers} from './raft-forms.js';
import {orange as swimmerColor} from './raft-limbs.js';
import {carrionAxes} from './immersed-body.js';
import {WaterExchange} from './animal-water.js';
import {stepAxial} from './axial-motion.js';
import {drawWorm} from './worm-skin.js';
import {drawMicroLife} from './coastal-microlife.js';
import {digging,seatPose,stanceProjection,projectSegments} from './fauna-contact.js';
import {seabirdGuild} from './coastal-seabirds.js';
import {chickMetabolism} from './coastal-reproduction.js';
import {rangeHistory,seedRaccoons,stepRaccoons,drawRaccoons} from './woodland-visitor.js';
import {seedDuneSites,stepDuneSites,drawDunes} from './coastal-dune-fauna.js';
import {drawStingray,seatOnBed} from './coastal-rays.js';
import {predators,hunterSpecies,patrolDistance} from './coastal-predators.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {foodSupply} from './coastal-diets.js';
import {singingInsects,seedCallSites,stepInsects,drawInsects,insectDisplayY} from './coastal-insects.js';
import {springtails,carrionBeetles} from './strand-scavengers.js';
import {roveSites,stepRoves,drawRoves} from './rove-beetle.js';
import {earwigSites,stepEarwigs,drawEarwigs} from './beach-earwig.js';
import {bankSites,stepBank,drawBank} from './bank-visitors.js';
import {isopodSites,stepIsopods,drawIsopods} from './wrack-isopod.js';
import {seedDarklings,stepDarklings,drawDarklings} from './beach-darkling.js';
import {birdHopper} from './coastal-insects.js';
import {seedGrasshoppers,stepGrasshoppers,drawGrasshoppers} from './seaside-grasshopper.js';
import {drawTeal} from './teal-form.js';
import {drawSongbirds} from './songbird-form.js';
import {treefrogSites,stepTreefrogs} from './green-treefrog.js';
import {holdFrog} from './treefrog-body.js';
import {drawTreefrogs} from './treefrog-form.js';
import {drawAnoles} from './anole-form.js';
import {meadowSites} from './meadow-visitors.js';
import {bottomSites,stepBottomSites} from './shallow-visitors.js';
import {tealSites,stepTeal} from './blue-winged-teal.js';
import {woodlandSites,warblerSites,stepSongbirds} from './mockingbird.js';
import {anoleSites,stepAnoles} from './green-anole.js';
import {pondhawkSites,stepPondhawks} from './pondhawk.js';
import {drawShoreFly} from './shore-fly-form.js';
import {flySurvey,shoreFly,startShoreFly} from './shore-fly.js';
import {sandWaspSites,stepSandWasps} from './sand-wasp.js';
import {duneWingSites,stepDuneWings} from './dune-wings.js';
import {blueberryBeeSites,miningBeeSites,stepFlowerBees} from './blueberry-bee.js';
import {drawFlowerBees} from './blueberry-bee-form.js';
import {drawSandWasps} from './sand-wasp-form.js';
import {drawPondhawks} from './pondhawk-form.js';
import {surfaceSites,stepStriders} from './water-strider.js';
import {backswimmerSites,stepRowers} from './backswimmer.js';
import {pondHunterSites} from './pond-hunters.js';
import {drawRowers} from './backswimmer-form.js';
import {drawStriders} from './strider-form.js';
import {seedBuckeyes,stepBuckeyes} from './buckeye.js';
import {drawScaleWings} from './buckeye-form.js';
import {seedSweatBees,stepSweatBees,drawSweatBees} from './sweat-bee.js';
import {seedMenhaden,surveyMenhaden} from './gulf-menhaden.js';
import {seedMullet,surveyMullet} from './striped-mullet.js';
import {seedSpot,surveySpot} from './spot.js';
import {seedBluefish,surveyBluefish} from './bluefish.js';
import {seedFlatfish,restOnBed} from './gulf-flounder.js';
import {seedCroakers} from './atlantic-croaker.js';
import {seedBriefSquid,seedMackerel,stepGulfHunters,seedVisitors,syncVisitorPresence,squidSurveyVisibility,resolveSurveyedSquid,stepVisitors,interceptFish,resolveDrifterMeals,drawVisitors} from './gulf-visitors.js';
import {archiveSector, exchange, exchangeColonies, openSector, rememberSector, migrateTravelClocks} from './coastal-population.js';
import {advanceGaze} from './animal-attention.js';
import {renderShorebird,liveBirdForms as shorebirdForms} from './shorebird-form.js';
import {growNestling} from './shorebird-brood.js';
import {FishNeighborhood, pitchFishLobes} from './fish-swimming.js';
import {syncArchivedBroods,registerNursery, syncNurseries, calendarManaged, broodStage, walkChick, drawNurseries} from './coastal-nurseries.js';
import {seedPairs,rotateCare,linkResidents} from './shorebird-families.js';
import {nestSurvey,surveyColony} from './shorebird-sites.js';
import {attendClutch} from './coastal-nest-care.js';
import {drawBonnethead,bonnetheadPigment} from './bonnethead.js';
import {coastalBrush,coastalCovarianceFrame} from './coastal-brush.js';
import * as T from 'three';
import {INLAND_DIR_X, INLAND_DIR_Z, ALONG_DIR_X, ALONG_DIR_Z} from './coastal-climate.js';
import {wrackCenter, bedPatch} from './coastal-props.js';
import {waveHeight, reflectedSurfaceClip} from './wave-surface.js';
import {crabMolts,setCrabStage,surveyCast,growCrab} from './crab-development.js';
import {crabForms,cheliped,hasChelae} from './crab-form.js';
import {buildBodyBasis, groundSupportHeight, createCrabRig, createBipedRig, stepBipedIK, createRayRig, createFishSpine, resolveFishSpine, solveFishSpine, solveLizardSpine, computePlacedMarkSwings} from './coastal-kinematics.js';
import {bankStem,stemGrazer,purple,treeCrab,climber} from './bank-grazing.js';
import {bankFiddler} from './marsh-fiddler.js';
import {tideAt} from './swale-surface.js';
import {fishPass,startFisher} from './surface-fishers.js';
import {StimulusField, consumePrey, surveyFiddler, initAgentDrives, plantGullOnPerch, updateAgentAI} from './coastal-ai.js';
import {wetlandSurfaceGLSL, wetlandSurfaceUniforms} from './wetland-surface.js';

export {FAUNA_SECTOR_M};
export const ACTIVE_SECTOR_RADIUS = 2;
export const MAX_FAUNA_ELLIPSOIDS = 16384;
export const MAX_SOFT_FAUNA_ELLIPSOIDS = 4096;

export function resolveEffectiveLand(land, physics) {
 if(land&&physics)bindBarriers(land,physics);
 const st = physics?.sandTerrain;
 if (!land || !st) return land;
 if (land._sandTerrainRef === st) return land;
 const base = land._baseLandForSand ?? land;
 const proxy = Object.create(base);
 proxy._baseLandForSand = base;
 proxy._sandTerrainRef = st;
 const bed=(base.faunaHeight??base.height).bind(base);
 const sample=(x,z)=>{
  const floor=bed(x,z)+(st.base?.driftHeight?.(x,z)??0)+(st.version===0?0:st.offset(x,z));
  return st.shoreBed?moundHeight(st,x,z,floor):floor;
 };
 if(!base.faunaHeight||st.version===undefined){
  proxy.height=sample;
  return proxy;
 }
 // Foot support, water clearance and visibility repeatedly sample the same
 // coordinates within a tick. Cache exact doubles and both mutable bed versions.
 const n=16384,px=new Float64Array(n).fill(NaN),pz=new Float64Array(n),height=new Float64Array(n);
 const edit=new Float64Array(n),drift=new Float64Array(n);
 proxy.height=(x,z)=>{
  const hash=Math.imul(Math.floor(x*512),73856093)^Math.imul(Math.floor(z*512),19349663);
  const slot=(hash^(hash>>>16))&(n-1);
  const e=st.version+(base.barrierRevision??0)+(st.shoreBed?.version??0),w=st.base?.version??0;
  if(x===px[slot]&&z===pz[slot]&&edit[slot]===e&&drift[slot]===w)return height[slot];
  const h=sample(x,z);
  px[slot]=x;pz[slot]=z;edit[slot]=e;drift[slot]=w;height[slot]=h;
  return h;
 };
 return proxy;
}

export const FAUNA_SPECIES = Object.freeze([
 {id: 'mole-crab', guild: 'moleCrabs', commonName: 'Atlantic Mole Crab', scientific: 'Emerita talpoida', group: 'Sand Flea / Anomura', perSector: strandMouths.moleCrabs, baseCount: 90, scaleRangeCm: [1.1, 3.2], medium: 'swash'},
 {id: 'beach-hopper', guild: 'beachHoppers', commonName: 'Atlantic Beach Hopper', scientific: 'Americorchestia megalophthalma', group: 'Sand Flea / Amphipod', perSector: strandMouths.beachHoppers, baseCount: 90, scaleRangeCm: [1.3, 2.2], medium: 'wrack'},
 {id: 'ghost-crab', guild: 'ghostCrabs', commonName: 'Atlantic Ghost Crab', scientific: 'Ocypode quadrata', group: 'Terrestrial Crab', perSector: strandMouths.ghostCrabs, baseCount: 30, scaleRangeCm: [3.2, 5.0], medium: 'beach'},
 {id: 'fiddler-crab', guild: 'fiddlerCrabs', commonName: 'Sand Fiddler Crab', scientific: 'Leptuca pugilator', group: 'Intertidal Swale Crab', perSector: shoreMouths.fiddlerCrabs, baseCount: 80, scaleRangeCm: [1.6, 2.6], medium: 'swale'},
 {id: 'blue-crab', guild: 'swimmingCrabs', commonName: 'Atlantic Blue Crab', scientific: 'Callinectes sapidus', group: 'Swimming Crab', perSector: bedMouths.swimmingCrabs, baseCount: 15, scaleRangeCm: [9.5, 14.5], medium: 'submerged'},
 {id: 'speckled-crab', guild: 'swimmingCrabs', commonName: 'Speckled Swimming Crab', scientific: 'Arenaeus cribrarius', group: 'Surf Swimming Crab', perSector: 2, baseCount: 10, scaleRangeCm: [7.5, 11.5], medium: 'submerged'},
 {id: 'bay-scallop', guild: 'bayScallops', commonName: 'Bay Scallop', scientific: 'Argopecten irradians', group: 'Benthic Bivalve', perSector: bedMouths.bayScallops, baseCount: 30, scaleRangeCm: [5.5, 8.2], medium: 'submerged'},
 {id: 'sand-gnat', guild: 'sandGnats', commonName: 'Saltmarsh Sand Gnat', scientific: 'Culicoides furens', group: 'Biting Midge / Gnat', perSector: gnatsPerSector, baseCount: 110, scaleRangeCm: [0.4, 0.7], medium: 'air'},
 {id: 'kelp-fly', guild: 'kelpFlies', commonName: 'Wrack Kelp Fly', scientific: 'Coelopa spp.', group: 'Kelp fly', perSector: fliesPerSector, baseCount: 60, scaleRangeCm: [0.6, 1.0], medium: 'air'},
 {id: 'dragonlet', guild: 'dragonlets', commonName: 'Seaside Dragonlet', scientific: 'Erythrodiplax berenice', group: 'Aerial Insect Predator', perSector: dragonletsPerSector, baseCount: 20, scaleRangeCm: [3.1, 3.8], medium: 'air'},
 {id: 'sanderling', guild: 'shorebirds', commonName: 'Sanderling', scientific: 'Calidris alba', group: 'Swash Shorebird', perSector: strandMouths.shorebirds, baseCount: 11, scaleRangeCm: [18.0, 21.0], medium: 'beach'},
 {id: 'laughing-gull', guild: 'laughingGulls', commonName: 'Laughing Gull', scientific: 'Leucophaeus atricilla', group: 'Coastal Larid Gull', perSector: 2.0, baseCount: 10, scaleRangeCm: [37.0, 42.0], medium: 'beach'},
 {id: 'royal-tern', guild: 'royalTerns', commonName: 'Royal Tern', scientific: 'Thalasseus maximus', group: 'Plunge-Diving Tern', perSector: 1.0, baseCount: 5, scaleRangeCm: [45.0, 51.0], medium: 'air'},
 {id: 'baitfish', guild: 'baitfish', commonName: 'Bay Anchovy & Silverside', scientific: 'Anchoa mitchilli', group: 'Schooling Baitfish', perSector: bedMouths.baitfish, baseCount: 120, scaleRangeCm: [4.8, 7.8], medium: 'submerged'},
 ...hunterSpecies,
 {id: 'pompano', guild: 'surfFish', commonName: 'Juvenile Florida Pompano', scientific: 'Trachinotus carolinus', group: 'Surf-Zone Predator', perSector: 4, baseCount: 20, scaleRangeCm: [10.5, 15.8], medium: 'submerged'},
 {id: 'pinfish', guild: 'pinfish', commonName: 'Gulf Pinfish', scientific: 'Lagodon rhomboides', group: 'Seagrass & Reef Bream', perSector: bedMouths.pinfish, baseCount: 45, scaleRangeCm: [8.0, 12.6], medium: 'submerged'},
 {id: 'killifish', guild: 'sheepsheadMinnows', commonName: 'Sheepshead Minnow', scientific: 'Cyprinodon variegatus', group: 'Swale Pond Minnow', perSector: bedMouths.sheepsheadMinnows, baseCount: 50, scaleRangeCm: [4.0, 6.4], medium: 'swale-water'},
 {id: 'atlantic-stingray', guild: 'rays', commonName: 'Atlantic Stingray', scientific: 'Hypanus sabinus', group: 'Rajiform Batoid', perSector: 0.8, baseCount: 4, scaleRangeCm: [26.0, 38.0], medium: 'submerged'},
 {id: 'bonnethead-shark', guild: 'coastalSharks', commonName: 'Juvenile Bonnethead Shark', scientific: 'Sphyrna tiburo', group: 'Coastal Hammerhead', perSector: 0.4, baseCount: 2, scaleRangeCm: [48.0, 68.0], medium: 'submerged'},
 {id: 'coquina-clam', guild: 'coquinaClams', commonName: 'Variable Coquina Clam', scientific: 'Donax variabilis', group: 'Swash Bivalve', perSector: bedMouths.coquinaClams, baseCount: 70, scaleRangeCm: [1.2, 2.2], medium: 'swash'},
 {id: 'hermit-crab', guild: 'hermitCrabs', commonName: 'Thin-Striped Hermit Crab', scientific: 'Clibanarius vittatus', group: 'Shell-Carrying Crab', perSector: shoreMouths.hermitCrabs, baseCount: 35, scaleRangeCm: [2.0, 3.6], medium: 'beach'},
 {id: 'tiger-beetle', guild: 'tigerBeetles', commonName: 'Eastern Beach Tiger Beetle', scientific: 'Habroscelimorpha dorsalis', group: 'Cursorial Beach Beetle', perSector: 5, baseCount: 25, scaleRangeCm: [1.2, 1.6], medium: 'beach'},
 {id: 'racerunner', guild: 'racerunners', commonName: 'Six-Lined Racerunner', scientific: 'Aspidoscelis sexlineata', group: 'Foredune Whiptail Lizard', perSector: 2, baseCount: 10, scaleRangeCm: [14.0, 20.0], medium: 'beach'},
 {id: 'grass-shrimp', guild: 'seagrassShrimp', commonName: 'Daggerblade Grass Shrimp', scientific: 'Palaemonetes pugio', group: 'Seagrass Caridean Shrimp', perSector: bedMouths.seagrassShrimp, baseCount: 70, scaleRangeCm: [2.2, 3.8], medium: 'submerged'},
 {id: 'marsh-periwinkle', guild: 'marshPeriwinkles', commonName: 'Saltmarsh Periwinkle', scientific: 'Littoraria irrorata', group: 'Intertidal Marsh Snail', perSector: bedMouths.marshPeriwinkles, baseCount: 40, scaleRangeCm: [1.5, 2.4], medium: 'swale'},
]);

export const REGIONAL_FAUNA = Object.freeze([...FAUNA_SPECIES,...barrierSpecies]);
export const SP_META_MAP = new Map([...REGIONAL_FAUNA,snowyPlover].map(s => [s.id, s]));
export const SP_PER_SECTOR_MAP = new Map([...REGIONAL_FAUNA,snowyPlover].map(s => [s.id, s.perSector]));

// These residents choose actual prey or graze directly. Their AI never reads
// the extra local food estimate used by stepCyberneticLoop. Other species
// sample it before their turn, including before a fiddler takes its first bite.
const fixedDigit=[.92,.81,.57],hingedDigit=[.94,.91,.84];
const directForagers=new Set(['mole-crab','beach-hopper','sand-gnat','shore-fly','baitfish',
 'red-drum','spotted-seatrout','southern-flounder','pompano','pinfish','killifish',
 'coquina-clam','tiger-beetle','grass-shrimp','marsh-periwinkle']);

function makeRng(seed, cursor = {value:(seed >>> 0) || 1}) {
 const random = () => {
  const s = cursor.value = (cursor.value + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 };
 random.cursor=cursor;
 random.state=()=>cursor.value;
 random.restore=value=>{cursor.value=value;};
 return random;
}

// Evaluate the route at world time, including when streaming a sector back in.
function locateSchool(pod,t) {
 const span=pod.aEnd-pod.aStart-4;
 const u=(pod.travelPhase+t*pod.cruise/span)%2;
 pod.centerAlong=pod.aStart+2+span*(1-Math.abs(u-1));
 pod.driftSign=u<1?1:-1;
 if(!pod.inSurf)pod.centerD=-12.5+4.5*Math.sin(t*pod.crossRate+pod.crossPhase);
}

function clamp(v, lo, hi) {
 return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
 return a + (b - a) * t;
}

function mixRGB(a, b, t) {
 return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rotate2(vx, vz, cosA, sinA) {
 return [vx * cosA - vz * sinA, vx * sinA + vz * cosA];
}

const strandVisitors=[
 ['springtails',springtails,1823],
 ['carrionBeetles',carrionBeetles,1931],
];
function strandField(sim,field){
 return {...field,sectors:sim.sectorRecords,carcasses:sim.carcasses,hiddenRemains:sim.hiddenRemains};
}

function edgeField(sim,land){
 return {land,ecology:sim.ecology,time:sim.time,bioHours:sim.bioHours,seaLevel:swaleWater(sim),
  plantSites:sim.marshCrowns,plantAssets:sim.marshAssets,placedPlants:sim.marshPlaced,marshStand:sim.marshStand};
}

export function worldAtShore(land, dTarget, alongTarget) {
 let x = dTarget * INLAND_DIR_X + alongTarget * ALONG_DIR_X;
 let z = dTarget * INLAND_DIR_Z + alongTarget * ALONG_DIR_Z;
 for (let k = 0; k < 3; k++) {
  const err = dTarget - land.shoreDistance(x, z);
  x += err * INLAND_DIR_X;
  z += err * INLAND_DIR_Z;
 }
 return [x, z];
}

// Track a shallow feeding lane with the tide, independent of individual wave crests.
function surfLane(land, along, seaLevel, time) {
 const depth = .36 + .08 * Math.sin(time*.13 + along*.17);
 let d = clamp((seaLevel-depth)*15,-23,2);
 for (let i=0;i<4;i++) {
  const [x,z] = worldAtShore(land,d,along);
  const error = seaLevel-land.height(x,z)-depth;
  if (Math.abs(error)<.025) break;
  d = clamp(d+error*12,-24,2);
 }
 return d;
}

function alongFromWorld(x, z) {
 return x * ALONG_DIR_X + z * ALONG_DIR_Z;
}

function alongWorld(land, x, z) {
 return (x + (land?.x || 0)) * ALONG_DIR_X + (z + (land?.z || 0)) * ALONG_DIR_Z;
}

function wrackDAt(land, alongLocal, seaLevel) {
 const alongW = alongLocal + ((land?.x || 0) * ALONG_DIR_X + (land?.z || 0) * ALONG_DIR_Z);
 return wrackCenter(alongW, seaLevel);
}

function sectorHash(simSeed, landSeed, sIdx, salt) {
 let h = (Math.imul(simSeed | 0, 1597334677) ^ Math.imul(landSeed | 0, 3812015801) ^ Math.imul(sIdx | 0, 2246822519) ^ (salt | 0)) >>> 0;
 h = Math.imul(h ^ (h >>> 15), 2246822519);
 h = Math.imul(h ^ (h >>> 13), 3266489917);
 return (h ^ (h >>> 16)) >>> 0;
}

export function shellBedAt(land,index,seed=land.seed,subtidalLife=false){
 return surveyShellBed(land,index,worldAtShore,makeRng(sectorHash(seed,land.seed,index,87553)),subtidalLife);
}

export function vaultSite(land,index,seed=land.seed){
 return surveyVault(land,worldAtShore,(index+.5)*FAUNA_SECTOR_M,makeRng(sectorHash(seed,land.seed,index,81023)));
}

// The survey reads the same sparse census as streaming. Searching a
// long shoreline must not generate every sector or change its population.
export function findVault(sim,land,id,origin){
 const center=Math.floor(alongFromWorld(origin.x,origin.z)/FAUNA_SECTOR_M);
 for(let i=0;i<3072;i++){
  const index=center+(i%2?-(i+1)/2:i/2),key='gulf:'+index;
  if(sim.loadedSectors.has(key)){
   const a=sim.agents.find(a=>a.sectorKey===key&&a.speciesId===id&&a.alive);
   if(a&&a.bedY>(land.climate.seaLevelOffset??0))return a;
   continue;
  }
  const saved=sim.archive.get(key),threshold=(land.climate.seaLevelOffset??0)+.15;
  if(saved?.vaultSurvey){
   const entry=saved.rows.find(r=>r[0]===id&&r[17]?.vault&&r[17].bedY>threshold);
   if(entry)return entry[17];
   continue;
  }
  const site=vaultSite(land,index,sim.seed);
  if(site?.speciesId===id&&site.bedY>threshold)return site;
 }
}

function stratifiedCount(sectorIdx, rate, phaseOffset = 0) {
 const s0 = sectorIdx + 2 + phaseOffset;
 return Math.max(0, Math.floor((s0 + 1) * rate + 1e-6) - Math.floor(s0 * rate + 1e-6));
}

// Replay the same prospective residents in neighbouring stretches without
// constructing the other animals, or depending on which shore opened first.
const gulfSalt=101;
export function nestingCensus(sim,land,index){
 const stream=(offset,i=index)=>makeRng(sectorHash(sim.seed,land.seed,i,gulfSalt+offset));
 const applicants=i=>{
  const count=(id,phase)=>stratifiedCount(i,SP_META_MAP.get(id).perSector,phase);
  const draw=stream(46025,i);
  let laughingGulls=false;
  for(let n=count('laughing-gull',.3);n>0;n--)if(draw()<.42)laughingGulls=true;
  return {laughingGulls,royalTerns:count('royal-tern',.4)>0};
 };
 return {stream,applicants};
}

// Seed swarms at the damp bank instead of the deepest point of the basin.
// Search across shore inside the same population stretch without consuming RNG.
function gnatMargin(land,x,z,level,phase){
 let best={x,z,h:Math.max(level,land.height(x,z)),phase},score=Infinity;
 for(const r of [0,1,2,4,6,8,10,12,15]){
  for(const sign of r?[-1,1]:[1]){
   const px=x+sign*r*INLAND_DIR_X,pz=z+sign*r*INLAND_DIR_Z;
   const h=land.height(px,pz);
   if(h<level+.055)continue;
   const cost=Math.abs(h-level-.12)+.012*r;
   if(cost<score){score=cost;best={x:px,z:pz,h,phase};}
  }
  if(score<=.012*r+.04)break;
 }
 return best;
}

function findSectorSwaleBasins(land, aStart, aEnd, profile=null) {
 // The swale lies behind the stretched terrace. In this band the
 // inverse of duneCoordinate is exactly an alongshore-dependent offset.
 const origin=alongFromWorld(land.x??0,land.z??0);
 const seaLevel = land.climate?.seaLevelOffset ?? 0;
 const flooded = [];
 const fallback = [];
 for (let band = 38; band <= 74; band += 3.5) {
  for (let a = aStart + 2; a <= aEnd - 2; a += 4.0) {
   const d=band+(profile?backshoreExtension(profile,origin+a):0);
   const [x, z] = worldAtShore(land, d, a);
   const h = land.height(x, z);
   const env = land.environment ? land.environment(x, z, h) : {moisture: 0.7};
   const rec = {d, a, x, z, h, moisture: env.moisture ?? 0.65};
   if (h < seaLevel - 0.11) flooded.push(rec);
   else fallback.push(rec);
  }
 }
 const samples = flooded.length ? flooded : fallback;
 samples.sort((p, q) => p.h - q.h);
 const chosen = [];
 for (const c of samples) {
  if (chosen.every(o => Math.hypot(o.x - c.x, o.z - c.z) > 6.0)) {
   chosen.push(c);
   if (chosen.length >= 4) break;
  }
 }
 if (!chosen.length) {
  const [x, z] = worldAtShore(land, 50, (aStart + aEnd) * 0.5);
  chosen.push({d: 50, a: (aStart + aEnd) * 0.5, x, z, h: land.height(x, z), moisture: 0.85});
 }
 return chosen;
}


function findSectorSeagrass(land, aStart, aEnd, dMin, dMax, seaLevel) {
 const ox = land.x || 0, oz = land.z || 0;
 const hits = [];
 const fallback = [];
 for (let d = dMin; d <= dMax; d += 2.2) {
  for (let a = aStart + 2; a <= aEnd - 2; a += 3.2) {
   const [x, z] = worldAtShore(land, d, a);
   const bed = land.height(x, z);
   if (seaLevel - bed < 0.22) continue;
   const patch = land.barrierRunup ? meadowSite(land,x,z,bed).cover : bedPatch(x + ox, z + oz);
   const rec = {x, z, d, a, bed, patch};
   if (patch >= 0.36) hits.push(rec);
   else fallback.push(rec);
  }
 }
 return hits.length ? hits : fallback;
}

function findSectorBermRoost(land, aMid, dMin, dMax, seaLevel) {
 let best = null;
 let bestScore = 1e9;
 for (let d = dMin; d <= dMax; d += 1.8) {
  const [x, z] = worldAtShore(land, d, aMid);
  const h = land.height(x, z);
  const sl = terrainSlope(land, x, z);
  if (h < seaLevel + 0.14) continue;
  const sc = Math.hypot(sl.hx, sl.hz) + Math.abs(d - (dMin + dMax) * 0.5) * 0.05;
  if (sc < bestScore) { bestScore = sc; best = {x, z, h}; }
 }
 if (!best) {
  const [x, z] = worldAtShore(land, (dMin + dMax) * 0.5, aMid);
  best = {x, z, h: land.height(x, z)};
 }
 return best;
}

function findSwaleBasins(land) {
 return findSectorSwaleBasins(land, -FAUNA_SECTOR_M, FAUNA_SECTOR_M);
}

function waterHeightAt(sea, land, x, z) {
 if (sea && typeof sea.height === 'function') return sea.height(x, z);
 return land?.climate?.seaLevelOffset ?? 0;
}

function terrainSlope(land, x, z) {
 const e = 0.25;
 const h0 = land.height(x, z);
 const hx = (land.height(x + e, z) - h0) / e;
 const hz = (land.height(x, z + e) - h0) / e;
 return {h: h0, hx, hz};
}

function gullDimensions(length){
 return {width:length*.205,height:length*.19,wingSpan:length*2.75};
}

// Use one stable layout in the mixed-species update loop. Optional slots
// must start undefined so each species keeps its own initialization rules.
// Only references are reserved here. Rigs and memories are still built on demand.
export class Resident {
 id; band; sectorIdx; sectorKey; slot; speciesId; guild; commonName; scientific; rank; sex;
 len; width; height; color; accent; wingSpan; emerged; visibility; outOfHabitat; alive; isPlaced; carried;
 x; y; z; vx; vy; vz; speed; phase; yaw; pitch; roll; yawVel; yawRate; smoothYawRate;
 bedY; airY; homeAlong; homeD; dOffset; homeX; homeZ; targetX; targetZ; stateTimer; state; stateLabel;
 // Reproduction, local feeding and presentation poses are updated in a
 // different order across guilds. Reserve their slots before the first tick.
 foodSector; foodSupply; bedCanopy; shortageHours; dryHours; nestStart;
 prevSimX; prevSimY; prevSimZ; swimFromX; swimFromY; swimFromZ; lastStartRelayed;
 coverTime; shellFit; shellWait; stem; climb; jetLift; refuge; billMeal; lastCatchGuild; lastCatchTime;
 // Terrain, ground support, wind exposure and shelter caches
 _chLand; _chSandVer; _chx; _chz; _ch;
 _gLand; _gSandVer; _gx; _gz; _gRad; _gMargin; _gRaw; _gSup;
 _wLand; _wSandVer; _wDirX; _wDirZ; _wx; _wz; _wExp;
 _lLand; _lSandVer; _lDirX; _lDirZ; _lx; _lz; _lgx; _lgz; _lexp;
 // Drives and attention
 energy; satiation; stamina; lifeStage; growth; sizeScale; maxAge; age; reproEnergy; hunger; _calcHunger;
 releaseAlarm; handMemory; fear; fatigue; alertStage; alertTimer; threatX; threatZ; _hxThreatX; _hxThreatZ;
 inspectUntil; nextInspection; patchRichness; patchTime; forageX; forageZ; feedTimer; preyTarget;
 castBias; cyber; activity; attention; gazeYaw; gazePitch; gazeWeight; digestUntil; captures;
 // Burrowers, shore invertebrates and reptiles
 jumpCooldown; airPitch; clawRight; burrowX; burrowZ; burrowY; burrowRadius; burrowDepth;
 crabRig; waveTimer; clawTip; retracted; runPhase; runPauseTimer; lizardSpine; shelterX; shelterZ;
 // Aerial insects
 cloudX; cloudZ; orbitR; orbitH; orbitFreq; zipTimer; zipSeed; zipTargetX; zipTargetZ; zipAltOff;
 hoverAlt; perchX; perchZ; perchY; wingFore; wingHind; flightTimer; flightAlt;
 // Swimming, schooling and escape
 podObj; podId; panicTimer; fishSpine; escapeY; escapeX; escapeZ; lastFastStart; fishAlarmAt;
 patrolSign; startleLatched; nextFastStart; basinX; basinZ; valveGape; jetCooldown; jetTimer;
 anchorAlong; rayRig; flipCooldown; tailFlipTimer; tailFlex; swimVX; swimVZ; strikeCooldown;
 headSweep; pelagicSwim; cStartTimer; cStartDir;
 // Birds and nurseries
 roostX; roostZ; airborne; bipedRig; preening; waterRestX; waterRestZ; hasNest; nestX; nestY; nestZ;
 tucked; hood; onPerch; headYaw; landingRange; divePhase; diveCooldown; perch;
 _bLand; _bSandVer; _bx; _bz; _bYaw; _bSurfMax; _bSlopeMag; _bSlopePitch; _bSlopeRoll;
 _bDownX; _bDownZ; _bExtraClear;
 brood; natalSite; downy; natalIndex; hatchProgress; targetAge; plumageAge; boutTime; broodSeed;
 // Keep the same layout as animals discover cover, encounter flooding
 // or start feeding. Adding slots to an already wide instance mid-tick
 // can move all of its state onto the slow dictionary path in V8.
 underTimber; coverRun; coverGoal; seekingAfter; gait; lastMeal; skipNursery; seatSide;
 shellForm; shellSeed; shoreX; shoreZ; bedAnimal; vacant; ashore; falling; bearing; raidFood;
 flooded; floodHours; hypoxiaHours; companion; nextPeckMeal; jellyX; jellyZ; jellyRisk; jellyUntil;
 mealMemory; nextFoodScan; pauseBiteUntil; _cExp; _cExpValid; _cSandVer; _cWindDirX; _cWindDirZ;
 bout; boutX; boutZ; turnVelocity; sitPose; begTime; begPose; wingPractice;
 // Shared live layout for the habitat, load and articulation fields.
 densityKgM3; crabStage; decomposer; sessile; threshold; shade; soil; organic; shadeX; shadeZ; nightGrowth;
 hermit; stride; pace; bed; axial; worm; spine; contacts; matKey; approachSpeed; onFilm;
 footExtension; shellRoll; walk; instar; yolkHours; dig; deathCause;
}

export class CoastalFaunaSim {
 // The ecology-only solver moves tissue. With individual colonies attached
 // the half-hour exchange moves each animal and its tissue in one transaction.
 get ecology(){return this._ecology;}
 set ecology(value){
  if(this._ecology===value)return;
  if(this._ecology)this._ecology.individualExchange=false;
  this._ecology=value;
  if(value)value.individualExchange=true;
 }

 constructor(seed = 2187) {
  this.seed = seed;
  this.agents = [];
  this.time = 0;
  this.nextId = 1;
  this.loadedSectors = new Set();
  this.sectorRecords = new Map();
  this.baitPodsMap = new Map();
  this.swaleBasins = [];
  this.gnatClouds = [];
  this.baitPods = [];
  this.land = null;
  this.placedLinks = [];
  this.shellArchive = new Map();
  this.carcasses = [];
  this.hiddenRemains = [];
  this._recruitClock = 0;
  this.bioHours = 0;
  this.archive = new Map();
  this.tidalFlats = new Map();
  this.gnatColonies = new Map();
  this.flyColonies = new Map();
  this.dragonletColonies = new Map();
  this.beetleColonies = new Map();
  this.racerunnerColonies = new Map();
  this.hopperColonies = new Map();
  this.crabColonies = new Map();
  this.moleColonies = new Map();
  this.coquinaColonies = new Map();
  this.scallopColonies = new Map();
  this.snailColonies = new Map();
  this.baitSchools = new Map();
  this.drumPatrols = new Map();
  this.troutPatrols = new Map();
  this.flounderPatrols = new Map();
  this.rayPatrols = new Map();
  this.sharkPatrols = new Map();
  this.sanderlingFlocks = new Map();
  this.ternFlocks = new Map();
  this.gullFlocks = new Map();
  this.pompanoTroughs = new Map();
  this.pinfishColonies = new Map();
  this.hermitColonies = new Map();
  this.fiddlerColonies = new Map();
  this.blueColonies = new Map();
  this.speckledColonies = new Map();
  this.minnowColonies = new Map();
  this.swaleLevel=undefined;
  this.shrimpColonies = new Map();
  this.ecology = null;
  this.stimuli = new StimulusField();
  this._lastStreamKey = '';
  this.materialByGuild = {
   moleCrabs: 'crab-chitin',
   beachHoppers: 'crab-chitin',
   ghostCrabs: 'crab-chitin',
   eyedCrabs: 'crab-chitin',
   fiddlerCrabs: 'crab-chitin',
   swimmingCrabs: 'crab-chitin',
   hermitCrabs: 'crab-chitin',
   seagrassShrimp: 'fish-scale',
   tigerBeetles: 'insect-chitin', racerunners: 'insect-chitin',
   bayScallops: 'scallop-shell', coquinaClams: 'scallop-shell', marshPeriwinkles: 'scallop-shell',
   sandGnats: 'insect-chitin',
   kelpFlies: 'insect-chitin',
   dragonlets: 'insect-chitin',
   shorebirds: 'bird-plumage',
   ...Object.fromEntries(Object.keys(waders).map(guild=>[guild,'bird-plumage'])),
   laughingGulls: 'bird-plumage', royalTerns: 'bird-plumage',
   baitfish: 'fish-scale',
   redDrum:'fish-scale', spottedSeatrout:'fish-scale', southernFlounder:'fish-scale',
   surfFish: 'fish-scale',
   gulfPipefish:'fish-scale', pinfish: 'fish-scale', sheepsheadMinnows: 'fish-scale',
   rays: 'stingray-skin',
   coastalSharks: 'shark-skin',
  };
 }

 _initAgentRig(agent, land, seat=false) {
  const sp = agent.speciesId;
  if(sp===shoreFly.id)return startShoreFly(agent,edgeField(this,land),agent.age===0);
  if(sp===arrowShrimp.id)return startArrow(agent,land,land.climate?.seaLevelOffset??0,this.ecology,this.time??0,false);
  if(bedById.get(sp)?.urchin)return startUrchin(agent,land);
  if(bedById.get(sp)?.browse)return startBrowser(agent,land);
  if(sp==='burrowing-mud-shrimp')return startMudShrimp(agent,land);
  if(bedById.get(sp)?.builder)return startAmphipod(agent,land);
  if(bedById.get(sp)?.swimmer){
   startPipefish(agent,land,land.climate?.seaLevelOffset??0,this.ecology,this.time??0);
   return;
  }
  if(agent.vault){
   agent.stride=null;
   if(!agent.sessile)driveWalker(agent,0,{land});
   return;
  }
  if(agent.jet){startBell(agent,land);return;}
  if(agent.decomposer){
   if(!agent.sessile&&agent.emerged){agent.stride=null;if(agent.axial)agent.spine=null;driveWalker(agent,0,{land});}
   return;
  }
  if(this.sketchWildlife&&(sp==='hobbleshell'||sp==='violet-lookout')){
   initPair(agent,land);
   return;
  }
  if(this.articulatedWorms&&wormPlans[sp]){
   startWorm(agent,land);
   return;
  }
  if(this.smallBedWildlife)setCrabStage(agent);
  if(agent.clubbed){
   if(seat)agent.y=agent.bedY+.5*agent.height*agent.sizeScale;
   agent.stride=null;
   driveWalker(agent,0,{land});
   return;
  }
  if(sp==='horseshoe-crab'){
    agent.walk??=createWalker(agent);
    agent.sex??=agent.len<.405?'M':'F';
    setInstar(agent,agent.instar);
   }
  else if (crabForms[sp]) {
   createCrabRig(agent, land);
  } else if (sp === 'baitfish' || !!predators[sp] || sp === 'pompano' || sp === 'pinfish' || sp === 'killifish' || sp === 'bonnethead-shark') {
   agent.fishSpine = createFishSpine();
   solveFishSpine(agent, 0, sp === 'bonnethead-shark' ? 0.72 : 0.35, 0, 0, 1, 0);
  } else if(this.habitatTravel&&(sp==='racerunner'||sp==='diamondback-terrapin')){
   agent.stride=null;
   driveReptile(agent,0,{land});
  } else if (sp === 'racerunner') {
   solveLizardSpine(agent, 0, 0.2, 0, land);
  } else if (shorebirdForms[sp]) {
   createBipedRig(agent, land);
   if(this.articulatedBirds)initBird(agent);
  } else if (sp === 'atlantic-stingray') {
   agent.rayRig = createRayRig();
  }
 }

 exchangeBeachHoppers(hours) {
  exchangeColonies(this,hours,'beachHoppers',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   713+Math.round(this.bioHours*2))));
 }

 exchangeRacerunners(hours) {
  exchangeColonies(this,hours,'racerunners',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   90583+Math.round(this.bioHours*2))));
 }

 exchangeBeetles(hours) {
  exchangeColonies(this,hours,'tigerBeetles',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   90563+Math.round(this.bioHours*2))));
 }

 exchangeDragonlets(hours) {
  exchangeColonies(this,hours,'dragonlets',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   90559+Math.round(this.bioHours*2))));
 }

 exchangeFlies(hours) {
  exchangeColonies(this,hours,'kelpFlies',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   90553+Math.round(this.bioHours*2))));
 }

 exchangeGnats(hours) {
  exchangeColonies(this,hours,'sandGnats',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   90547+Math.round(this.bioHours*2))));
 }

 exchangeMoleCrabs(hours) {
  exchangeColonies(this,hours,'moleCrabs',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   39217+Math.round(this.bioHours*2))));
 }

 exchangePeriwinkles(hours) {
  exchangeColonies(this,hours,'marshPeriwinkles',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   74573+Math.round(this.bioHours*2))));
 }

 exchangeBaitfish(hours) {
  exchangeColonies(this,hours,'baitfish',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   81973+Math.round(this.bioHours*2))));
 }

 exchangeTerns(hours) {
  exchangeColonies(this,hours,'royalTerns',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   89261+Math.round(this.bioHours*2))));
 }

 exchangeGulls(hours) {
  exchangeColonies(this,hours,'laughingGulls',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   88237+Math.round(this.bioHours*2))));
 }

 exchangeSanderlings(hours) {
  exchangeColonies(this,hours,'shorebirds',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   87237+Math.round(this.bioHours*2))));
 }

 exchangeBonnetheads(hours) {
  exchangeColonies(this,hours,'coastalSharks',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   86237+Math.round(this.bioHours*2))));
 }

 exchangeStingrays(hours) {
  exchangeColonies(this,hours,'rays',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   85237+Math.round(this.bioHours*2))));
 }

 exchangeFlounder(hours) {
  exchangeColonies(this,hours,'southernFlounder',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   85103+Math.round(this.bioHours*2))));
 }

 exchangeSeatrout(hours) {
  exchangeColonies(this,hours,'spottedSeatrout',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   84317+Math.round(this.bioHours*2))));
 }

 exchangeRedDrum(hours) {
  exchangeColonies(this,hours,'redDrum',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   83833+Math.round(this.bioHours*2))));
 }

 exchangePompano(hours) {
  exchangeColonies(this,hours,'surfFish',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   82631+Math.round(this.bioHours*2))));
 }

 exchangePinfish(hours) {
  exchangeColonies(this,hours,'pinfish',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   81239+Math.round(this.bioHours*2))));
 }

 exchangeHermits(hours) {
  exchangeColonies(this,hours,'hermitCrabs',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   72167+Math.round(this.bioHours*2))));
 }

 exchangeFiddlers(hours) {
  exchangeColonies(this,hours,'fiddlerCrabs',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   58571+Math.round(this.bioHours*2))));
 }

 exchangeSwimmingCrabs(hours) {
  for(const id of ['blue-crab','speckled-crab']){
   const salt=id==='blue-crab'?97337:99317;
   exchangeColonies(this,hours,id,index=>makeRng(sectorHash(this.seed,this.land.seed,index,
    salt+Math.round(this.bioHours*2))));
  }
 }

 exchangeMinnows(hours) {
  exchangeColonies(this,hours,'sheepsheadMinnows',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   82141+Math.round(this.bioHours*2))));
 }

 exchangeGrassShrimp(hours) {
  exchangeColonies(this,hours,'seagrassShrimp',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   81467+Math.round(this.bioHours*2))));
 }

 exchangeScallops(hours) {
  exchangeColonies(this,hours,'bayScallops',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   68443+Math.round(this.bioHours*2))));
 }

 exchangeCoquinas(hours) {
  exchangeColonies(this,hours,'coquinaClams',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   54931+Math.round(this.bioHours*2))));
 }

 exchangeGhostCrabs(hours) {
  exchangeColonies(this,hours,'ghostCrabs',index=>makeRng(sectorHash(this.seed,this.land.seed,index,
   19073+Math.round(this.bioHours*2))));
 }

 populationSnapshot() {
  this.beforeWorldEdit?.('save');
  return structuredClone({seed:this.seed,time:this.time,hour:this.bioHours,recruit:this._recruitClock,tidalFlats:[...this.tidalFlats],shellArchive:[...this.shellArchive],
   ecology:this.ecology?.snapshot(),carcasses:this.carcasses,hiddenRemains:this.hiddenRemains,climate:this.land?.climate,archive:[...this.archive],hopperColonies:[...this.hopperColonies],crabColonies:[...this.crabColonies],moleColonies:[...this.moleColonies],coquinaColonies:[...this.coquinaColonies],
   gnatColonies:[...this.gnatColonies],
   flyColonies:[...this.flyColonies],
   dragonletColonies:[...this.dragonletColonies],
   beetleColonies:[...this.beetleColonies],
   racerunnerColonies:[...this.racerunnerColonies],
   snailColonies:[...this.snailColonies],
   baitSchools:[...this.baitSchools],
   drumPatrols:[...this.drumPatrols],
   troutPatrols:[...this.troutPatrols],
   flounderPatrols:[...this.flounderPatrols],
   rayPatrols:[...this.rayPatrols],
   sharkPatrols:[...this.sharkPatrols],
   sanderlingFlocks:[...this.sanderlingFlocks],
   ternFlocks:[...this.ternFlocks],
   gullFlocks:[...this.gullFlocks],
   pompanoTroughs:[...this.pompanoTroughs],
   pinfishColonies:[...this.pinfishColonies],
   hermitColonies:[...this.hermitColonies],
   fiddlerColonies:[...this.fiddlerColonies],
   blueColonies:[...this.blueColonies],speckledColonies:[...this.speckledColonies],
   minnowColonies:[...this.minnowColonies],swaleLevel:this.swaleLevel,
   scallopColonies:[...this.scallopColonies],shrimpColonies:[...this.shrimpColonies],
   active:[...this.loadedSectors].map(key=>[key,rememberSector(this,key)])});
 }

 restorePopulation(state,land,ecology) {
  this.beforeWorldEdit?.('restore');
  const previousLand=this.land;
  if(state.seed!==land.seed) throw new Error('Population belongs to a different island');
  land.setClimate(state.climate);
  this.seed=state.seed;
  this.resetPopulation(land);
  this.time=state.time;
  this.bioHours=state.hour;
  this._recruitClock=state.recruit;
  this.ecology=ecology;
  if(state.ecology)ecology.restore(state.ecology);
  this.carcasses=structuredClone(state.carcasses??[]);
  this.hiddenRemains=structuredClone(state.hiddenRemains??[]);
  this.archive=new Map([...state.archive,...state.active]);
  this.tidalFlats=new Map(structuredClone(state.tidalFlats??[]));
  this.shellArchive=new Map(structuredClone(state.shellArchive??[]));
  // Legacy saves also stored a full pose in each inactive sector. We do
  // not know when it left the active set, so start its travel clock now.
  for(const [key,entry] of state.archive){
   const legacyBed=this.smallBedWildlife&&entry.bedResidents&&entry.bedAwaySince==null;
   if(!legacyBed&&!(this.habitatTravel&&entry.awaySince==null))continue;
   const saved=structuredClone(entry);
   const terrain=previousLand?._baseLandForSand===land?previousLand:land;
   const level=state.swaleLevel??swaleWater(this);
   if(legacyBed)recordBedAbsence(saved,terrain,level,this.time);
   if(this.habitatTravel)archiveSites(saved,terrain,level,this.time);
   this.archive.set(key,saved);
  }
  this.racerunnerColonies=new Map(structuredClone(state.racerunnerColonies??[]));
  this.beetleColonies=new Map(structuredClone(state.beetleColonies??[]));
  this.dragonletColonies=new Map(structuredClone(state.dragonletColonies??[]));
  this.flyColonies=new Map(structuredClone(state.flyColonies??[]));
  this.gnatColonies=new Map(structuredClone(state.gnatColonies??[]));
  this.hopperColonies=new Map(structuredClone(state.hopperColonies??[]));
  this.crabColonies=new Map(structuredClone(state.crabColonies??[]));
  this.moleColonies=new Map(structuredClone(state.moleColonies??[]));
  this.coquinaColonies=new Map(structuredClone(state.coquinaColonies??[]));
  this.scallopColonies=new Map(structuredClone(state.scallopColonies??[]));
  this.snailColonies=new Map(structuredClone(state.snailColonies??[]));
  this.baitSchools=new Map(structuredClone(state.baitSchools??[]));
  this.ternFlocks=new Map(structuredClone(state.ternFlocks??[]));
  this.gullFlocks=new Map(structuredClone(state.gullFlocks??[]));
  this.sanderlingFlocks=new Map(structuredClone(state.sanderlingFlocks??[]));
  this.sharkPatrols=new Map(structuredClone(state.sharkPatrols??[]));
  this.rayPatrols=new Map(structuredClone(state.rayPatrols??[]));
  this.flounderPatrols=new Map(structuredClone(state.flounderPatrols??[]));
  this.troutPatrols=new Map(structuredClone(state.troutPatrols??[]));
  this.drumPatrols=new Map(structuredClone(state.drumPatrols??[]));
  this.pompanoTroughs=new Map(structuredClone(state.pompanoTroughs??[]));
  this.pinfishColonies=new Map(structuredClone(state.pinfishColonies??[]));
  this.hermitColonies=new Map(structuredClone(state.hermitColonies??[]));
  this.fiddlerColonies=new Map(structuredClone(state.fiddlerColonies??[]));
  this.blueColonies=new Map(structuredClone(state.blueColonies??[]));
  this.speckledColonies=new Map(structuredClone(state.speckledColonies??[]));
  this.minnowColonies=new Map(structuredClone(state.minnowColonies??[]));
  this.swaleLevel=state.swaleLevel;
  this.hasRecoil=true;
  this.shrimpColonies=new Map(structuredClone(state.shrimpColonies??[]));
  if(this.habitatTravel)migrateTravelClocks(this);
  for(const [key] of state.active){
   const [band,index]=key.split(':');
   this.spawnSector(Number(index),land,band);
  }
  // Active residents get fresh runtime IDs. Recover the subject of a
  // sighting across sector boundaries, without saving a physical link.
  const seen=new Map();
  for(const a of this.agents)if(a.walk&&a.checkpointId!=null){
   seen.set(a.checkpointId,a.id);
   delete a.checkpointId;
  }
  if(seen.size)for(const a of this.agents)if(a.walk){
   if(a.attention?.kind==='mate')a.attention.id=seen.get(a.attention.id)??null;
   if(a.pairing){
    const id=seen.get(a.pairing.id);
    if(id==null)a.pairing=null;
    else a.pairing.id=id;
   }
  }
  this.syncCalendar(land);
 }

 syncCalendar(land=this.land){
  syncArchivedBroods(this,land,this.ternFlocks,'royal-tern');
  syncArchivedBroods(this,land,this.gullFlocks,'laughing-gull');
  syncArchivedBroods(this,land,this.sharkPatrols,'bonnethead-shark');
  syncArchivedBroods(this,land,this.rayPatrols,'atlantic-stingray');
  syncArchivedBroods(this,land,this.baitSchools,'baitfish');
  syncArchivedBroods(this,land,this.shrimpColonies,'grass-shrimp');
  syncArchivedBroods(this,land,this.minnowColonies,'killifish');
  syncNurseries(this,land,(site,i)=>{
   const p=site.parent, len=site.plan.hatch, angle=p.phase+i*2.4;
   const x=site.x+Math.cos(angle)*len,z=site.z+Math.sin(angle)*len;
   const bed=land.height(x,z), water=land.climate?.seaLevelOffset??0;
   const terrestrial=['nest','buried','pouch'].includes(site.plan.type);
   const y=terrestrial?bed+len*.27:Math.min(water-.015,bed+Math.max(.025,(water-bed)*.35));
   const a=Object.assign(new Resident(),p,{raidFood:null,id:this.nextId++,x,y,z,bedY:bed,homeX:x,homeZ:z,len,width:len*p.width/p.len,height:len*p.height/p.len,
    wingSpan:len*(p.wingSpan||0)/p.len, brood:null,natalSite:site,hasNest:false,perch:null,alive:true,emerged:true,visibility:1,
    lifeStage:'juvenile',growth:0,sizeScale:1,rank:.04+i*.015,age:0,reproEnergy:0,airborne:false,
    roostX:x,roostZ:z,onPerch:false,tucked:false,headYaw:0,pitch:0,roll:0,speed:0,preening:false,
    state:'young',stateLabel:'juvenile in nursery',yaw:angle,phase:angle,vx:0,vy:0,vz:0,carried:false,crabRig:null,bipedRig:null,fishSpine:null,rayRig:null,lizardSpine:null,stride:null});
   // A nursery gives a hatchling a position. Cavity occupancy and
   // approaches to a refuge belong to the individual that found it.
   if(this.habitatTravel){
    a.refuge=a.coverGoal=a.coverRun=null;
    a.seekingAfter=0;
   }
   if(p.guild==='terrapins'){a.homeX=p.homeX;a.homeZ=p.homeZ;}
   initAgentDrives(a);this._initAgentRig(a,land);return a;
  });
 }

 emitStimulus(x, y, z, kind = 'vibration', intensity = 1, radius = 4.5, vx = 0, vy = 0, vz = 0, ttl = 0.9, sourceId = null) {
  this.beforeWorldEdit?.('external stimulus');
  return this.stimuli.emit(x, y, z, kind, intensity, radius, vx, vy, vz, ttl, sourceId);
 }

 get activeAgentCount() {
  let n = 0;
  for (const a of this.agents) if (a.emerged && a.visibility > 0.15) n++;
  return n + this.placedLinks.length;
 }

 syncPlaced(library, land = this.land) {
  const assets=new Map((library?.assets??[]).map(asset=>[asset.id,asset]));
  const placed=(library?.world?.instances??[]).filter(inst=>assets.get(inst.assetId)?.fauna);
  // A mesh finishing its bake also refreshes the placement list. Only an
  // actual authored edit can invalidate wildlife decisions in flight.
  const signature=JSON.stringify(placed.map(inst=>{
   const f=assets.get(inst.assetId).fauna;
   return [inst.id,inst.assetId,f.speciesId,f.defaultScale,f.sculptScale,inst.transform];
  }));
  if(this.beforeWorldEdit&&signature===this._placementSignature&&
    this.placedLinks.length===placed.length&&this.placedLinks.every((l,i)=>l.id===placed[i].id&&!l.gizmoDragged&&l.landed===!!land))return;
  this._placementSignature=signature;
  this.beforeWorldEdit?.('placements');
  const prev = new Map(this.placedLinks.map(l => [l.id, l]));
  this.placedLinks.length = 0;
  for (const inst of placed) {
   const asset = assets.get(inst.assetId);
   const [x, y, z] = inst.transform.position;
   const sc = (inst.transform.scale?.[0] || asset.fauna.defaultScale || 0.24) * (asset.fauna.sculptScale || 1);
   const sp = asset.fauna.speciesId;
   const isCrab = sp === 'ghost-crab' || sp === 'fiddler-crab' || sp === 'blue-crab' || sp === 'speckled-crab' || sp === 'hermit-crab';
   const isFish = sp === 'baitfish' || !!predators[sp] || sp === 'pompano' || sp === 'pinfish' || sp === 'killifish' || sp === 'bonnethead-shark';
   const isBird = !!shorebirdForms[sp];
   const isRay = sp === 'atlantic-stingray';
   const isScallop = sp === 'bay-scallop';
   const existing = prev.get(inst.id);
   if (existing && existing.speciesId === sp) {
    // Update anchor if user repositioned with gizmo/reset
    if (Math.hypot(x - existing.x, z - existing.z) > 0.65 || existing.gizmoDragged) {
     existing.x = x; existing.y = y; existing.z = z;
     existing.anchorX = x; existing.anchorZ = z; existing.baseY = y;
    }
    existing.yaw = existing.gizmoDragged ? ((inst.transform.rotation?.[1] ?? 0) * (Math.PI / 180)) : existing.yaw;
    existing.landed = !!land;
    this.placedLinks.push(existing);
    continue;
   }
   const valve=this.coquinaValves&&sp==='coquina-clam';
   const baseWidth = sp === 'blue-crab' || sp === 'speckled-crab' ? 0.33 * sc
    : sp === 'hermit-crab' ? 0.11 * sc
    : isCrab ? 0.25 * sc
    : isRay ? 0.85 * sc
    : isScallop ? 0.28 * sc
    : isBird ? (sp === 'sanderling' ? 0.14 : 0.20) * sc
    : sp === 'bonnethead-shark' ? 0.26 * sc
    : sp === 'racerunner' ? 0.074 * sc
    : sp === 'tiger-beetle' ? 0.042 * sc
    : sp === 'coquina-clam' ? (valve?.132:0.042) * sc
    : sp === 'marsh-periwinkle' ? 0.049 * sc
    : sp === 'grass-shrimp' ? 0.036 * sc
    : 0.07 * sc;
   const baseLen = isFish ? (sp === 'bonnethead-shark' ? 0.62 : sp === 'pompano' ? 0.33 : sp === 'pinfish' ? 0.31 : sp === 'killifish' ? 0.28 : 0.34) * sc
    : sp === 'hermit-crab' ? 0.14 * sc
    : sp === 'racerunner' ? 0.56 * sc
    : sp === 'tiger-beetle' ? 0.095 * sc
    : sp === 'coquina-clam' ? (valve?.196:0.06) * sc
    : sp === 'marsh-periwinkle' ? 0.072 * sc
    : sp === 'grass-shrimp' ? 0.14 * sc
    : (sp === 'blue-crab' || sp === 'speckled-crab' ? 0.19 * sc : isRay ? 0.82 * sc : isScallop ? 0.28 * sc : isBird ? 0.36 * sc : 0.21 * sc);
   const baseHt = sp === 'hermit-crab' ? 0.10 * sc
    : isCrab ? (sp === 'blue-crab' || sp === 'speckled-crab' ? 0.095 : 0.12) * sc
    : isRay ? 0.09 * sc
    : isScallop ? 0.10 * sc
    : sp === 'bonnethead-shark' ? 0.14 * sc
    : sp === 'racerunner' ? 0.056 * sc
    : sp === 'tiger-beetle' ? 0.036 * sc
    : sp === 'coquina-clam' ? (valve?.086:0.028) * sc
    : sp === 'marsh-periwinkle' ? 0.056 * sc
    : sp === 'grass-shrimp' ? 0.042 * sc
    : 0.14 * sc;
   const link = {
    id: inst.id,
    assetId: inst.assetId,
    speciesId: sp,
    guild: asset.fauna.guild==='reefSwaleFish'?(asset.fauna.speciesId==='killifish'?'sheepsheadMinnows':'pinfish'):asset.fauna.guild==='seabirds'?seabirdGuild(asset.fauna.speciesId):asset.fauna.guild,
    medium: asset.fauna.medium,
    hoverHeight: asset.fauna.hoverHeight ?? 0,
    isPlaced: true,
    x, y, z,
    baseY: y,
    anchorX: x,
    anchorZ: z,
    anchorId: inst.id,
    burrowX: x,
    burrowZ: z,
    homeX: x,
    homeZ: z,
    len: baseLen,
    width: baseWidth,
    height: baseHt,
    ...(sp==='laughing-gull'?gullDimensions(baseLen):{}),
    ...(predators[sp] ? {width:baseLen*predators[sp].width,height:baseLen*predators[sp].height} : {}),
    sex: sp === 'fiddler-crab' ? 'M' : 'F',
    clawRight: true,
    scale: sc,
    yaw: Math.PI * 0.5 - ((inst.transform.rotation?.[1] ?? 0) * (Math.PI / 180)),
    phase: (this.placedLinks.length + 1) * 1.618,
    stateTimer: 1.5,
    jumpCooldown: 1.5,
    waveTimer: 2.0,
    airY: 0,
    vx: 0, vy: 0, vz: 0,
    burrowDepth: 0,
    emerged: true,
    activity: 1,
    visibility: 1,
    gizmoDragged: false,
    landed: !!land,
   };
   initAgentDrives(link);
   link.lifeStage = 'adult';
   link.growth = 1.0;
   link.sizeScale = 1.0;
   this._initAgentRig(link, land);
   if (isBird) link.airborne = sp === 'royal-tern';
   this.placedLinks.push(link);
  }
 }

 resetPopulation(land) {
  // A resurvey may keep the same water and food. Export the old
  // population's reserves, body tissue and eggs before clearing the surveys.
  for(const b of Object.values(this.ecology?.origins?.rafts.visitors??{})){
   b.departures+=b.stored+(b.tissue??0)+(b.eggs??0)+(b.larvae??0);
   b.stored=b.tissue=b.eggs=b.larvae=0;
  }
  this._shelters=undefined;
  this.land = land;
  this.time = 0;
  this.nextId = 1;
  this.agents.length = 0;
  this.shellArchive = new Map();
  this.carcasses.length = 0;
  this.hiddenRemains.length = 0;
  this._recruitClock = 0;
  this.bioHours = 0;
  this.archive = new Map();
  this.tidalFlats = new Map();
  this.gnatColonies = new Map();
  this.flyColonies = new Map();
  this.dragonletColonies = new Map();
  this.beetleColonies = new Map();
  this.racerunnerColonies = new Map();
  this.hopperColonies = new Map();
  this.crabColonies = new Map();
  this.moleColonies = new Map();
  this.coquinaColonies = new Map();
  this.scallopColonies = new Map();
  this.snailColonies = new Map();
  this.baitSchools = new Map();
  this.drumPatrols = new Map();
  this.troutPatrols = new Map();
  this.flounderPatrols = new Map();
  this.rayPatrols = new Map();
  this.sharkPatrols = new Map();
  this.sanderlingFlocks = new Map();
  this.ternFlocks = new Map();
  this.gullFlocks = new Map();
  this.pompanoTroughs = new Map();
  this.pinfishColonies = new Map();
  this.hermitColonies = new Map();
  this.fiddlerColonies = new Map();
  this.blueColonies = new Map();
  this.speckledColonies = new Map();
  this.minnowColonies = new Map();
  this.swaleLevel=undefined;
  this.shrimpColonies = new Map();
  this.ecology = null;
  this.loadedSectors.clear();
  this.sectorRecords.clear();
  this.baitPodsMap.clear();
  this.swaleBasins.length = 0;
  this.gnatClouds.length = 0;
  this.baitPods.length = 0;
  this.stimuli.clear();
  this._lastStreamKey = '';
 }

 spawn(land,ecology=this.ecology,shelf=land) {
  // Both execution paths need the same reef survey before the first meal,
  // including when the fauna simulation runs independently of a view.
  bindReef(ecology,land);
  this.resetPopulation(land);
  if(this.smallBedWildlife)this.ecology=ecology;
  for (let s = -ACTIVE_SECTOR_RADIUS; s <= ACTIVE_SECTOR_RADIUS; s++) {
   this.spawnSector(s, land, 'gulf',shelf);
  }
 }

 streamKey(x,z,land){
  const along=Math.floor(alongFromWorld(x,z)/FAUNA_SECTOR_M),d=land.shoreDistance(x,z);
  return `${along}:${d<175?1:0}:${d>140?1:0}:${land.seed||7}`;
 }

 ensureSectorsAround(x, z, land = this.land, physics) {
  if (!land) return false;
  // The first survey can precede the first decision tick, even while paused.
  if(physics&&this.habitatTravel&&this.articulatedWorms)
   this._bladeCuts=(physics.shelfCuts??shelfCuts(physics.shore?.props))?.blades;
  if (!this.loadedSectors.size && !this.archive.size && !this.carcasses.length) {
   this.spawn(land);
   if(!this.sketchWildlife)return true;
  }
  const centerS = Math.floor(alongFromWorld(x, z) / FAUNA_SECTOR_M);
  const d = land.shoreDistance(x, z);
  const wantGulf = d < 175 ? 1 : 0;
  const wantBay = d > 140 ? 1 : 0;
  const streamKey = this.streamKey(x,z,land);
  if (this._lastStreamKey === streamKey) return false;
  this._lastStreamKey = streamKey;

  let changed = false;
  if (wantGulf) {
   for (let s = centerS - ACTIVE_SECTOR_RADIUS; s <= centerS + ACTIVE_SECTOR_RADIUS; s++) {
    if (this.spawnSector(s, land, 'gulf')) changed = true;
   }
  }
  if (wantBay) {
   for (let s = centerS - ACTIVE_SECTOR_RADIUS; s <= centerS + ACTIVE_SECTOR_RADIUS; s++) {
    if (this.spawnSector(s, land, 'bay')) changed = true;
   }
  }

  // A distant hand release may be followed by a stream update before the
  // next decision. Transfer the resident before archiving its old sector.
  if(this.smallBedWildlife)for(const a of this.agents)if(a.bedAnimal||a.vault)
   moveBedResident(a,this,Math.floor(alongFromWorld(a.x,a.z)/FAUNA_SECTOR_M),land);

  if(this.ecology?.origins){rehomeSwimmers(this);transferVisitors(this);}
  if(this.sketchWildlife&&this.habitatTravel)rehomeShellBeds(this);
  // Evict distant sectors cleanly while preserving all user-placed assets
  const keepEvictRad = ACTIVE_SECTOR_RADIUS + 1;
  let removedAny = false;
  for (const key of Array.from(this.loadedSectors)) {
   const rec = this.sectorRecords.get(key);
   if (!rec) continue;
   const outAlong = Math.abs(rec.sectorIdx - centerS) > keepEvictRad;
   const outBand = (rec.band === 'gulf' && !wantGulf && d > 195) || (rec.band === 'bay' && !wantBay && d < 120);
   if ((outAlong || outBand)&&!this.handSectors?.has(key)) {
    archiveSector(this,key);
    this.loadedSectors.delete(key);
    this.sectorRecords.delete(key);
    for (const p of rec.baitPods || []) this.baitPodsMap.delete(p.key);
    removedAny = true;
   }
  }
  if (removedAny) {
   this.agents = this.agents.filter(a => this.loadedSectors.has(a.sectorKey));
   this._rebuildGlobalAux();
   changed = true;
  }
  if(changed)prioritizeRemains(this);
  return changed;
 }

 _rebuildGlobalAux() {
  this.swaleBasins.length = 0;
  this.gnatClouds.length = 0;
  this.baitPods.length = 0;
  for (const rec of this.sectorRecords.values()) {
   for (const b of rec.swales) this.swaleBasins.push(b);
   for (const c of rec.gnatClouds) this.gnatClouds.push(c);
   for (const p of rec.baitPods) this.baitPods.push(p);
  }
 }

 // A sector owns its three continuing random streams. Publishing the cursors
 // alongside residents lets either solver resume at exactly the same draw.
 bindSectorRecruitment(land) {
  for(const rec of this.sectorRecords.values()){
   const c=rec.creation;
   if(!c||rec.create)continue;
   rec.random=makeRng(0,c.exchange);
   rec.create=this.residentFactory(rec.sectorIdx,rec.band,()=>c.editedBed?this.land:land,c.seaLevel,new Map(),makeRng(0,c.traits),makeRng(0,c.sex));
  }
 }

 residentFactory(sectorIdx,band,getLand,seaLevel,habitatTiles,traits,crabSex) {
  const secKey=band+':'+sectorIdx;
  return (spec,returning,rng=traits)=>{
   const land=getLand();
   if(spec.guild==='dragonlets')spec.homeAlong=alongFromWorld(spec.perchX,spec.perchZ);
   if(spec.guild==='sandGnats')spec.homeAlong=alongFromWorld(spec.cloudX,spec.cloudZ);
   if(spec.guild==='fiddlerCrabs')spec.homeAlong=alongFromWorld(spec.burrowX,spec.burrowZ);
   if(spec.guild==='swimmingCrabs' && !spec.sex)spec.sex=crabSex()<.5?'F':'M';
   const a = Object.assign(new Resident(), {
    id: this.nextId++,
    band,
    sectorIdx,
    sectorKey: secKey,
    emerged: true,
    visibility: 1,
    vy: 0,
    vx: 0,
    vz: 0,
    phase: rng() * Math.PI * 2,
    stateTimer: rng() * 6,
    state: spec.state || 'active',
    stateLabel: spec.stateLabel || 'foraging',
    airY: 0,
    burrowDepth: 0,
    yaw: rng() * Math.PI * 2,
    _chLand: null, _chSandVer: 0, _chx: 1e9, _chz: 1e9, _ch: 0,
    _gLand: null, _gSandVer: 0, _gx: 1e9, _gz: 1e9, _gRad: 0, _gMargin: 0, _gRaw: 0, _gSup: 0,
    _wLand: null, _wSandVer: 0, _wDirX: 0, _wDirZ: 0, _wx: 1e9, _wz: 1e9, _wExp: 1,
   }, spec);
   if(!inTerritory(this.ecology,a)){a.emerged=false;a.visibility=0;}
   // The first hard shell can cover less than 20% of the growth clock.
   initAgentDrives(a, rng, (this.smallBedWildlife&&crabMolts[a.speciesId])||a.speciesId===arrowShrimp.id?0:undefined);
   if(a.guild==='hermitCrabs'){
    if(!returning&&a.speciesId===bayHermit.id&&spec.age==null)
     a.age=settlementAge(land.climate.dayOfYear??155,a.maxAge,rng());
    if(this.smallBedWildlife)houseHermit(a,land);
    else a.shellFit??=a.len*(spec.sizeScale??a.sizeScale)*1.06;
   }
   const sp = a.speciesId;
   if(!(sp==='racerunner' && this.ecology?.duneHunterBudgets?.racerunners) && !spec.skipNursery && (!returning || spec.lifeStage!=='juvenile' || sp==='bonnethead-shark'))registerNursery(this.sectorRecords.get(secKey),a,land,swaleWater(this));
   if((sp==='laughing-gull'||sp==='royal-tern') && !returning && a.brood)spec.nestStart=a.nestStart=a.brood.start;
   // The calendar assigns the founder stage. A recruit arriving from an
   // actual dune clutch already has a growth clock. Build its feet and
   // tail at that size before the first simulation tick.
   const duneYoung=this.habitatTravel&&returning&&sp==='racerunner'&&spec.lifeStage==='juvenile';
   if(duneYoung)a.y=a.bedY+reptileFrame(a).base;
   else if(calendarManaged(sp)){
    a.lifeStage=sp==='bonnethead-shark'||sp==='pompano'?'juvenile':'adult';
    a.growth=1;a.sizeScale=1;
   }
   this.assignSupport?.(a,land,habitatTiles);
   if((sp==='petal-mite'||sp==='pink-thread')&&a.perch)timberWalk(a,0,land,seaLevel,false);
   if(sp==='violet-lookout'){
    const p=lookoutSeat(a);
    if(p)mountLookout(a,p,land);
   }
   if(sp===arrowShrimp.id)startArrow(a,land,seaLevel,this.ecology,this.time??0,!returning);
   else this._initAgentRig(a, land, true);
   if(sp==='gulf-marsh-fiddler'||sp===purple||sp===climber){
    // A fixed offset for the feeding circuit and cheliped display.
    // The gait phase advances independently on each locomotion tick.
    a.displayPhase??=a.phase;
    if(!returning)surveyFiddler(a,land,this.ecology,this.time,swaleWater(this)*a.tideFactor,this.marshStand);
   }
   if(a.patrol&&waders[a.guild]?.aerial&&!returning&&!this.archive.get(secKey)?.fisherSurvey)
    startFisher(a,land,this.ecology.tide?.effectiveDatumM??seaLevel,this.time??0);
   if(dorsalRig(a)&&!returning)surveyPipefish(a,land,seaLevel,this.ecology);
   if(a.jet&&!returning)primeBell(a,this.swaleLevel??seaLevel);
   if(this.joinAnimals&&a.bipedRig)a.bipedRig.walkTurns=true;
   if (sp === 'sanderling' || sp === 'laughing-gull' || sp === 'royal-tern') {
    const breeding = a.brood && broodStage(a.brood,land.climate?.dayOfYear??155).phase==='eggs';
    if (a.cyber?.activeDrive === 'rest') {
     a.airborne = false;
     if (sp === 'laughing-gull') a.tucked = !!(breeding && a.hasNest);
     if (a.roostX !== undefined) {
      a.x = sp === 'laughing-gull' && breeding && a.hasNest && a.nestX !== undefined ? a.nestX : a.roostX;
      a.z = sp === 'laughing-gull' && breeding && a.hasNest && a.nestZ !== undefined ? a.nestZ : a.roostZ;
     }
     const supH = groundSupportHeight(land, a.x, a.z, sp === 'sanderling' ? 0.045 : 0.08);
     const legH = sp === 'sanderling' ? 0.046 : sp === 'laughing-gull' ? 0.088 : 0.068;
     a.bedY = supH;
     a.y = a.tucked ? supH + (a.height || 0.11) * 0.54 : supH + legH + (a.height || 0.09) * 0.48;
     a.state = a.tucked ? 'incubating' : (sp === 'laughing-gull' ? 'loafing' : 'roosting');
     const perch=sp==='laughing-gull'&&!a.tucked&&a.waterRestX===undefined&&a.perch?.read();
     const perched=perch&&perch.y>seaLevel+.035&&plantGullOnPerch(a,perch,land,perch.x,perch.z);
     if(this.articulatedBirds)this._initAgentRig(a,perched?perch:land);
     else stepBipedIK(a,0,perched?perch:land,0,0,0,false,false);

    } else if (sp === 'royal-tern') {
     a.airborne = true;
     if(this.articulatedBirds)initBird(a);
    }
   } else if (sp === 'atlantic-stingray') {
    if (a.cyber?.activeDrive === 'rest') {
     a.state = 'buried-resting';
     a.stateLabel = 'resting cryptically covered in sand beside seagrass';
     if (a.shelterX !== undefined) { a.x = a.shelterX; a.z = a.shelterZ; }
     const supBed = land.height(a.x,a.z);
     a.bedY = supBed;
     a.y = supBed + Math.max(.01,a.height*(a.sizeScale??1)*.31);
    }
   } else if (sp === 'dragonlet' && a.cyber?.activeDrive === 'rest') {
    a.state = 'perched';
    a.stateLabel = 'perched motionless scanning airspace';
   } else if (sp === 'kelp-fly' && a.cyber?.activeDrive === 'rest') {
    a.state = 'alighted';
    a.stateLabel = 'alighted motionless on wrack';
    a.y = (a.bedY ?? groundSupportHeight(land, a.x, a.z, 0.03)) + 0.012;
   } else if (sp === 'ghost-crab' && a.cyber?.activeDrive === 'rest') {
    a.state = 'burrow-watching';
    a.stateLabel = 'resting sentinel beside burrow';
   } else if ((sp === 'blue-crab' || sp === 'speckled-crab') && a.cyber?.activeDrive === 'rest') {
    a.state = 'hiding';
    a.stateLabel = sp === 'blue-crab' ? 'ambush-hiding in seagrass' : 'hiding cryptically in surf sand';
   }
   this.agents.push(a);
   return a;
  };
 }

 squidSchoolAt(index,land){
  const key='gulf:'+index,loaded=this.sectorRecords.get(key)?.squid;
  if(loaded)return loaded;
  const saved=this.archive.get(key),visit=this.ecology?.migration?.['brief-squid']?.visits;
  const ongoing=saved?.squid?.some(v=>v.visit>0&&v.visit===visit);
  const mid=(index+.5)*FAUNA_SECTOR_M;
  return returnSites(this,land,key,saved,'squid',swaleWater(this),ongoing?null:
   ()=>seedBriefSquid(land,worldAtShore,mid,makeRng(sectorHash(this.seed,land.seed,index,1249))));
 }

 surveySquidPassage(origin,land,sea){
  const eco=this.ecology;
  if(!eco?.migration?.['brief-squid']?.mass)return null;
  const center=Math.floor(alongFromWorld(origin.x,origin.z)/FAUNA_SECTOR_M);
  const surface=v=>sea?.height?.(v.x,v.z)??sea?.seaLevel??land.climate?.seaLevelOffset??0;
  // Probe the deterministic slots on either side. Only stream the successful stretch.
  for(let offset=0;offset<=64;offset++){
   const index=center+(offset%2?1:-1)*Math.ceil(offset/2);
   const subject=this.squidSchoolAt(index,land).find(v=>squidSurveyVisibility(v,eco,surface(v),land.height(v.x,v.z))>.15);
   if(!subject)continue;
   this.ensureSectorsAround(subject.x,subject.z,land);
   const school=this.sectorRecords.get('gulf:'+index)?.squid??[];
   const visible=school.filter(v=>resolveSurveyedSquid(v,eco,surface(v),land.height(v.x,v.z)));
   if(visible.length)return visible[0];
  }
  return null;
 }

 spawnSector(sectorIdx, land = this.land, band = 'gulf',shelf=land) {
  if (!land) return false;
  this.land=land;
  const secKey = `${band}:${sectorIdx}`;
  if (this.loadedSectors.has(secKey)) return false;
  this.loadedSectors.add(secKey);
  // Standalone sector surveys also need the same oxygen and sediment
  // forcing as worker ticks before the first galleries deepen.
  if(this.articulatedWorms&&this.habitatTravel)bindReef(this.ecology,land);

  const seaLevel = land.climate?.seaLevelOffset ?? 0;
  const salt = band === 'bay' ? 911 : gulfSalt;
  const rng = makeRng(sectorHash(this.seed, land.seed || 7, sectorIdx, salt));
  // Sparse patrols often have one candidate. Stagger their stock thresholds
  // across sectors without consuming the stream used for positions and sizes.
  const patrolRank = (i,count,offset) =>
   (i + makeRng(sectorHash(this.seed, land.seed || 7, sectorIdx, salt + offset))()) / count;
  const aStart = sectorIdx * FAUNA_SECTOR_M;
  const aEnd = aStart + FAUNA_SECTOR_M;
  const aMid = (aStart + aEnd) * 0.5;

  const rateFor = id => SP_META_MAP.get(id)?.perSector ?? 1;

  const habitatTiles=new Map();
  const habitat = new Map();
  const exchangeRng=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+1));
  const finishSector=(flats,meadow)=>{
   const surveyed=(this.archive.get(secKey)??this.shellArchive.get(secKey))?.earth!=null;
   if(this.habitatTravel&&this.smallBedWildlife){
    const old=this.archive.get(secKey)??this.shellArchive.get(secKey);
    this.shellArchive.delete(secKey);
    if(this.sketchWildlife&&land.barrierRunup){
     const savedBed=old?.shellBed;
     if(savedBed||band==='gulf'){
      const rec=this.sectorRecords.get(secKey);
      rec.shellBed=savedBed?structuredClone(savedBed):shellBedAt(shelf,sectorIdx,this.seed,this.subtidalLife);
      for(const a of rec.shellBed)a.carried=false;
      if(old?.shellTime<this.time)resumeShellBed(rec,this.time-old.shellTime,shelf,this);
     }
    }
    const bed=this.sectorRecords.get(secKey);
    if(band==='gulf'||old?.bases)Object.assign(bed,
     seedEncrusters(land,sectorIdx,worldAtShore,old,this.ecology,this.habitatTravel,gulfOysterMix));
    if(!this.archive.has(secKey)){
     if(old?.sediment?.length)bed.sediment=old.sediment;
     if(old?.earth?.length)bed.earth=old.earth;
     if(old?.galleries?.length)bed.galleries=old.galleries;
    }
    if(old?.sandBed)bed.sandBed=old.sandBed;
    if(band==='gulf'&&land.barrierRunup&&this.ecology?.origins&&this.ecology.barrierWildlife){
     seedHares(bed,land,this.ecology,secKey);
     if(!bed.sandBed)seedSand(bed,land,this.ecology,secKey);
    }
    if(band==='bay'&&land.barrierRunup&&this.ecology?.origins&&this.ecology.barrierWildlife){
     bed.marshBed=true;
     if(!old?.marshBed)seedMarshBed(bed,shelf,sectorIdx,worldAtShore,this,
      makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+1429)),5,this.habitatTravel);
    }
   }
   const fresh=!this.archive.has(secKey);
   if(land.barrierRunup)barrierResidents(land,worldAtShore,band,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+7229)),pushAgent);
   if(this.sketchWildlife)seedSketches(land,worldAtShore,aMid,sectorIdx,
    makeRng(sectorHash(this.seed,land.seed,sectorIdx,band==='bay'?23843:23741)),pushAgent,band==='bay',this.smallBedWildlife);
   const tidal=tidalShore(this),knownFlat=this.tidalFlats.has(secKey);
   if(this.smallBedWildlife)seedBedAnimals(land,this.sectorRecords.get(secKey),
    makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+28797)),pushAgent,this.ecology,secKey,
    fresh&&!knownFlat,band==='gulf'&&this.articulatedWorms,tidal,!this.archive.get(secKey)?.pockets,
    this.articulatedWorms&&this.habitatTravel,this.archive.has(secKey)?!this.archive.get(secKey).galleries:!surveyed,
    !this.archive.get(secKey)?.browserSurvey,this._bladeCuts,!this.archive.get(secKey)?.urchinSurvey);
   if(tidal&&fresh&&!knownFlat){
    const {at,low}=recentTide(land,this.ecology);
    const sites=surveyFlats(land,this.ecology,secKey,at(low).effectiveDatumM,worldAtShore,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+31279)));
    const group=sites.map(site=>pushAgent(site));
    visitTide(this,group,at,low);
   }
   // Both partners use the same survey stream, independent of older residents.
   let addResident=pushAgent;
   if(this.articulatedBirds&&band==='gulf'&&land.barrierRunup&&this.ecology?.seabirdBudgets?.snowyPlovers){
    const visitor=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+54253));
    addResident=spec=>pushAgent(spec,false,spec.guild===snowyPlover.guild?visitor:undefined);
    barrierResidents(land,worldAtShore,band,aMid,visitor,addResident,[snowyPlover]);
   }
   if(this.speciesCare)seedPairs(this,secKey,land,habitat,addResident);
   if(this.sketchWildlife&&this.smallBedWildlife)seedHermits(land,habitat.get('hermit-crab'),
    makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+43101)),pushAgent);
   if(this.habitatTravel&&this.smallBedWildlife&&land.barrierRunup&&this.ecology?.origins&&this.ecology.barrierWildlife){
    const rec=this.sectorRecords.get(secKey),saved=this.archive.get(secKey);
    const flats=band==='bay'?(seaLevel===0?meadow:findSectorSeagrass(land,aStart,aEnd,226,286,0)):[];
    const field=edgeField(this,land);
    let survey,grazers;
    for(const group of bottomGroups){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     const sites=returnSites(this,land,secKey,saved,group,field.seaLevel);
     if(!sites){
      if(group==='pinks'||group==='scaup')
       survey??=bottomSites(secKey,flats,land,worldAtShore,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+61751)));
      else grazers??=meadowSites(secKey,flats,land,worldAtShore,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+65267)),
       ()=>findSectorSwaleBasins(land,aStart,aEnd,land.coastProfile));
     }
     rec[group]=sites??survey?.[group]??grazers[group];
    }
    let bank;
    for(const group of bankGroups){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     const sites=returnSites(this,land,secKey,saved,group,field.seaLevel);
     if(!sites&&band==='bay')bank??=bankSites(this,land,secKey,aStart,aEnd,worldAtShore,
      makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+67591)));
     if(sites||bank)rec[group]=sites??bank[group];
    }
    if(saved?.bankPockets||bank)rec.bankPockets=structuredClone(saved?.bankPockets??bank.bankPockets);
    if(saved?.pendingVisits){
     rec.pendingVisits=structuredClone(saved.pendingVisits);
     reopenVisits(rec,field);
    }
    for(const group of bottomGroups)if(rec[group])stepBottomSites(rec[group],0,field);
    if(rec.coffeeSnails||rec.marshIsopods)stepBank(rec,0,field,saved?.awaySince==null?0:travelClock(this,saved));
    if(band==='bay'){
     const survey=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+62177));
     // Preserve an active save's exact roster. Start any missing meadow
     // surveys on the next visit, including available shells and blades.
     const returningToShore=!saved||saved.awaySince!=null;
     if(returningToShore||saved.arrowSurvey)
      surveyArrows(land,flats,this.ecology,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+62893)),
       (spec,seed)=>pushAgent(spec,false,makeRng(seed)));
     if(returningToShore||saved.hermitSpecies?.includes(bayHermit.id))
      seedBayHermits(flats,this.ecology,secKey,survey,spec=>{
       const traits=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+62179+Math.floor(spec.rank*65536)));
       pushAgent(spec,false,traits);
      });
    }
   }
   if(this.sketchWildlife&&this.smallBedWildlife&&land.barrierRunup)
    seedNight(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+56413)),pushAgent,band==='bay',this.ecology,secKey);
   if(band==='gulf'&&this.habitatTravel&&this.sketchWildlife&&this.smallBedWildlife&&land.barrierRunup){
    const site=vaultSite(land,sectorIdx,this.seed);
    if(site)pushAgent(site);
   }
   if(this.subtidalLife&&land.barrierRunup)
    seedSubtidal(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+67153)),pushAgent,band==='bay',this.ecology,secKey,this.swaleLevel??this.ecology?.tide?.effectiveDatumM??seaLevel);
   if(this.pelagicNight&&this.subtidalLife&&land.barrierRunup)
    seedWaterColumn(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+71221)),
     pushAgent,band==='bay',this.swaleLevel??this.ecology?.tide?.effectiveDatumM??seaLevel);
   if(this.articulatedBirds)for(const bird of Object.values(tidalHunters)){
    const {shore}=waders[bird.guild];
    if(shore&&band!==shore)continue;
    if(!this.ecology?.seabirdBudgets?.[bird.guild]||bird.bayOnly&&band!=='bay')continue;
    const visitor=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+bird.surveySalt));
    surveyWader(bird,land,worldAtShore,aMid,visitor,spec=>pushAgent(spec,false,visitor),
     this.ecology.tide?.effectiveDatumM??seaLevel,band==='bay',bird.submerged?undefined:flats,wrackDAt);
   }
   this.sectorRecords.get(secKey).creation={traits:rng.cursor,sex:crabSex.cursor,exchange:exchangeRng.cursor,seaLevel,editedBed:!!land._sandTerrainRef};
   // Sampling a return must not consume recruitment or trait randomness.
   const epoch=Math.floor(Math.max(this.time,this.bioHours/.08)/30);
   const bedRandom=this.smallBedWildlife&&(!fresh||knownFlat)?
    makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+90211+epoch)):null;
   openSector(this,secKey,habitat,pushAgent,exchangeRng,bedRandom);
   if(this.articulatedWorms&&this.habitatTravel&&this.smallBedWildlife)surveyEarth(this,secKey,land,surveyed);
   if(fresh&&this.smallBedWildlife)for(const a of this.agents){
    if(a.sectorKey===secKey&&(a.crabStage>0||a.hermit?.stage>0))surveyCast(a,this.ecology?.crabCuticle,land);
   }
   if(fresh&&this.habitatTravel&&this.sketchWildlife){
    (this._shelters??=new Shelters()).seed(this,land,seaLevel,secKey,habitatTiles);
   }
   if(this.speciesCare)for(const site of this.sectorRecords.get(secKey).nurseries??[]){
    if(!site.care&&site.plan.type==='nest')linkResidents(site,this.agents);
   }
  };
  const lizardSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8231));
  const beetleSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8219));
  const snailSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8191));
  const troutSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8189));
  const drumSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8123));
  const baitSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8021));
  const pinfishSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8011));
  const hermitSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8717));
  const crabSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+9757));
  const shrimpSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+8157));
  const create=this.residentFactory(sectorIdx,band,()=>land,seaLevel,habitatTiles,rng,crabSex);
  const pushAgent = (spec, returning=false,traits) => {
   if(!returning && spec.guild==='marshPeriwinkles'){
    spec.sex=snailSex()<.5?'F':'M';
    anchorSnail(spec,land,habitatTiles,this);
    spec.homeAlong=alongFromWorld(spec.x,spec.z);
   }
   if(!returning && spec.guild==='spottedSeatrout')spec.sex=troutSex()<.5?'F':'M';
   if(!returning && spec.guild==='redDrum')spec.sex=drumSex()<.5?'F':'M';
   if(!returning && spec.guild==='baitfish'){
    spec.homeAlong=alongFromWorld(spec.x,spec.z);
    spec.sex=baitSex()<.5?'F':'M';
   }
   if(!returning && spec.guild==='pinfish'){
    spec.homeAlong=alongFromWorld(spec.x,spec.z);
    spec.sex=pinfishSex()<.5?'F':'M';
   }
   if(!returning && spec.guild==='hermitCrabs')spec.sex=hermitSex()<.5?'F':'M';
   if(!returning && spec.guild==='seagrassShrimp'&&!spec.sex)spec.sex=shrimpSex()<.5?'F':'M';
   if(!returning){
    let sites=habitat.get(spec.speciesId);
    if(!sites)habitat.set(spec.speciesId,sites=[]);
    spec.slot=sites.length;
    sites.push(spec);
   }
   if(spec.vacant&&(spec.bedAnimal||(!returning&&spec.sampledOccupancy)))return;
   // Meadows and swales occupy separate plots. Opening or losing one
   // of those sites must not redraw the condition and orientation of
   // unrelated residents on the flat. Later recruits use the saved cursor.
   if(!returning&&spec.bedAnimal&&this.habitatTravel){
    const habitatType=bedById.get(spec.speciesId);
    if(habitatType?.urchin||habitatType?.meadow||habitatType?.swale||habitatType?.duct){
     let site=salt+spec.slot;
     for(const c of spec.speciesId)site=Math.imul(site,31)+c.charCodeAt(0);
     return create(spec,false,makeRng(sectorHash(this.seed,land.seed,sectorIdx,site)));
    }
   }
   return create(spec,returning,traits);
  };

  if (band === 'bay') {
   // Sheltered back-barrier St. Andrew Bay estuary & marsh hammock fauna
   const baySea = findSectorSeagrass(land, aStart, aEnd, 226, 286, seaLevel);
   const hamBasins = [];
   for (let d = 232; d <= 284; d += 6) {
    for (let al = aStart + 4; al <= aEnd - 4; al += 8) {
     const [hx, hz] = worldAtShore(land, d, al);
     const hh = land.height(hx, hz);
     if (hh >= seaLevel + 0.02 && hh <= seaLevel + 0.65) hamBasins.push({x: hx, z: hz, h: hh, d, a: al});
    }
   }
   const refBay = baySea[0] || (() => { const [x, z] = worldAtShore(land, 252, aMid); return {x, z, d: 252, a: aMid, bed: land.height(x, z)}; })();
   const pod = {key: `${secKey}:0`, id: 0, sectorKey: secKey, sectorIdx, band: 'bay', centerD: refBay.d, centerAlong: aMid, minD: 230, maxD: 280, aStart, aEnd, driftSign: 1};
   this.baitPodsMap.set(pod.key, pod);

   const rec = {band: 'bay', sectorIdx, swales: [refBay], gnatClouds: [], baitPods: [pod], seagrass: baySea};
   for (let c = 0; c < 2; c++) {
    const pt = hamBasins[c % Math.max(1, hamBasins.length)] || refBay;
    rec.gnatClouds.push(gnatMargin(land,pt.x+lerp(-1.5,1.5,rng()),pt.z+lerp(-1.5,1.5,rng()),seaLevel,rng()*Math.PI*2));
   }
   if(this.speciesCare)rec.speciesCare=true;
   this.sectorRecords.set(secKey, rec);
   const saved=this.archive.get(secKey);
   if(saved?.mockingbirds||saved?.warblers){
    rec.mockingbirds=returnSites(this,land,secKey,saved,'mockingbirds',swaleWater(this));
    rec.warblers=returnSites(this,land,secKey,saved,'warblers',swaleWater(this));
    stepSongbirds(rec.mockingbirds??[],0,{...edgeField(this,land),sector:rec},rec.warblers);
   }
   if(saved?.anoles){
    rec.anoles=returnSites(this,land,secKey,saved,'anoles',swaleWater(this));
    stepAnoles(rec.anoles,0,edgeField(this,land));
   }
   for(const [group,step] of [['blueberryBees',stepFlowerBees],['miningBees',stepFlowerBees],['duneWings',stepDuneWings]])if(saved?.[group]){
    rec[group]=returnSites(this,land,secKey,saved,group,swaleWater(this));
    step(rec[group],0,edgeField(this,land));
   }
   if(saved?.earwigs){
    rec.earwigs=returnSites(this,land,secKey,saved,'earwigs',seaLevel);
    stepEarwigs(rec.earwigs,0,{...edgeField(this,land),seaLevel,sectors:this.sectorRecords});
   }
   for(const [group,visitor] of strandVisitors)if(saved?.[group]){
    rec[group]=returnSites(this,land,secKey,saved,group,seaLevel);
    visitor.step(rec[group],0,strandField(this,{...edgeField(this,land),seaLevel}));
   }
   if(saved?.roveBeetles){
    rec.roveBeetles=returnSites(this,land,secKey,saved,'roveBeetles',seaLevel);
    stepRoves(rec.roveBeetles,0,{...edgeField(this,land),seaLevel,sectors:this.sectorRecords});
   }
   if(saved?.isopods){
    rec.isopods=returnSites(this,land,secKey,saved,'isopods',seaLevel);
    stepIsopods(rec.isopods,0,{...edgeField(this,land),seaLevel,sectors:this.sectorRecords});
   }
   if(saved?.sandWasps){
    rec.sandWasps=returnSites(this,land,secKey,saved,'sandWasps',swaleWater(this));
    stepSandWasps(rec.sandWasps,0,{...edgeField(this,land),prey:this.agents});
   }
   if(saved?.teal){
    rec.teal=returnSites(this,land,secKey,saved,'teal',swaleWater(this));
    stepTeal(rec.teal,0,edgeField(this,land));
   }
   if(saved?.treefrogs){
    rec.treefrogs=returnSites(this,land,secKey,saved,'treefrogs',swaleWater(this));
    stepTreefrogs(rec.treefrogs,0,{...edgeField(this,land),prey:this.agents});
   }
   if(saved?.pondhawks){
    rec.pondhawks=returnSites(this,land,secKey,saved,'pondhawks',swaleWater(this));
    stepPondhawks(rec.pondhawks,0,{...edgeField(this,land),prey:this.agents});
   }
   if(saved?.striders){
    // A visitor displaced into the bay keeps its own departure clock.
    rec.striders=returnSites(this,land,secKey,saved,'striders',swaleWater(this));
    stepStriders(rec.striders,0,{land,ecology:this.ecology,time:this.time,bioHours:this.bioHours,seaLevel:swaleWater(this)});
   }
   for(const group of ['backswimmers','pondHunters'])if(saved?.[group]){
    rec[group]=returnSites(this,land,secKey,saved,group,swaleWater(this));
    stepRowers(rec[group],0,{land,ecology:this.ecology,time:this.time,bioHours:this.bioHours,seaLevel:swaleWater(this)});
   }
   this._rebuildGlobalAux();

   const addSub = (n, fn) => { for (let i = 0; i < n; i++) fn(i, n); };
   addSub(Math.round(rateFor('baitfish') * 0.55), (i, n) => {
    const pt = baySea[Math.floor(i/8)*7 % Math.max(1,baySea.length)] || refBay;
    const x = pt.x + lerp(-.7,.7,rng()), z = pt.z + lerp(-.85,.85,rng());
    const bed = land.height(x, z), w = Math.max(bed + 0.24, seaLevel);
    const len = lerp(0.050, 0.076, rng());
    pushAgent({speciesId: 'baitfish', guild: 'baitfish', commonName: 'Bay Anchovy & Silverside', scientific: 'Anchoa mitchilli', rank: (i + 0.3) / n, podId: 0, podObj: pod, len, width: len * 0.17, height: len * 0.24, color: [0.05, 0.12, 0.08], accent: [0.68, 0.74, 0.78], x, y: clamp(lerp(bed + 0.09, w - 0.12, rng()), bed + 0.07, w - 0.10), z, bedY: bed, homeX: pt.x, homeZ: pt.z, state: 'schooling', stateLabel: 'schooling over bay grass flats'});
   });
   addSub(Math.round(rateFor('bay-scallop') * 1.1), (i, n) => {
    const pt = baySea[i % Math.max(1, baySea.length)] || refBay;
    const x = pt.x + lerp(-1.6, 1.6, rng()), z = pt.z + lerp(-1.6, 1.6, rng());
    const sup = land.height(x,z);
    const sz = lerp(0.056, 0.082, rng());
    pushAgent({speciesId: 'bay-scallop', guild: 'bayScallops', commonName: 'Bay Scallop', scientific: 'Argopecten irradians', rank: (i + 0.3) / n, len: sz, width: sz * 1.04, height: sz * 0.38, color: [0.18, 0.14, 0.10], accent: [0.74, 0.68, 0.56], x, y: sup + Math.max(.01,sz*.38*.39), z, bedY: sup, homeX: pt.x, homeZ: pt.z, valveGape: 0.18, state: 'filter-feeding', stateLabel: 'filter-feeding on bay seagrass'});
   });
   addSub(Math.round(rateFor('grass-shrimp') * 0.8), (i, n) => {
    const pt = baySea[i % Math.max(1, baySea.length)] || refBay;
    const x = pt.x + lerp(-1.8, 1.8, rng()), z = pt.z + lerp(-1.8, 1.8, rng());
    const bed = groundSupportHeight(land, x, z, 0.03), w = Math.max(bed + 0.22, seaLevel);
    const len = lerp(0.022, 0.038, rng());
    pushAgent({speciesId: 'grass-shrimp', guild: 'seagrassShrimp', commonName: 'Daggerblade Grass Shrimp', scientific: 'Palaemonetes pugio', rank: (i + 0.25) / n, len, width: len * 0.24, height: len * 0.28, color: [0.48, 0.44, 0.30], accent: [0.72, 0.68, 0.50], x, y: clamp(bed + lerp(0.03, 0.12, rng()), bed + 0.015, w - 0.075), z, bedY: bed, homeX: pt.x, homeZ: pt.z, homeAlong: pt.a, state: 'grazing', stateLabel: 'grazing inside bay seagrass canopy'});
   });
   addSub(Math.round(rateFor('blue-crab')), (i, n) => {
    const pt = baySea[i % Math.max(1, baySea.length)] || refBay;
    const x = pt.x + lerp(-2.2, 2.2, rng()), z = pt.z + lerp(-2.2, 2.2, rng());
    const sup = groundSupportHeight(land, x, z, 0.10);
    const cw = lerp(0.10, 0.145, rng());
    pushAgent({speciesId: 'blue-crab', guild: 'swimmingCrabs', commonName: 'Atlantic Blue Crab', scientific: 'Callinectes sapidus', rank: (i + 0.2) / n, len: cw * 0.54, width: cw, height: cw * 0.28, color: [0.06, 0.12, 0.08], accent: [0.05, 0.24, 0.56], clawTip: [0.46, 0.08, 0.07], x, y: sup + 0.035, z, bedY: sup, homeX: pt.x, homeZ: pt.z, homeAlong: pt.a, homeD: pt.d, state: 'prowling', stateLabel: 'prowling bay grass'});
   });
   addSub(stratifiedCount(sectorIdx, rateFor('atlantic-stingray'), 0.4), (i, n) => {
    const pt = baySea[i % Math.max(1, baySea.length)] || refBay;
    const x = pt.x + lerp(-1.5, 1.5, rng()), z = pt.z + lerp(-1.5, 1.5, rng());
    const sup = land.height(x,z);
    const disc = lerp(0.26, 0.36, rng());
    pushAgent({speciesId: 'atlantic-stingray', guild: 'rays', commonName: 'Atlantic Stingray', scientific: 'Hypanus sabinus', rank: patrolRank(i,n,2), len: disc * 1.15, width: disc, height: disc * 0.13, color: [0.42, 0.34, 0.20], accent: [0.76, 0.72, 0.60], x, y: sup + disc * .13*.31, z, bedY: sup, homeX: pt.x, homeZ: pt.z, shelterX: pt.x, shelterZ: pt.z, homeAlong: aMid, state: 'buried-resting', stateLabel: 'resting on bay sand pocket'});
   });
   if (hamBasins.length) {
    const previous=saved??this.fiddlerColonies.get(secKey);
    const marsh=this.habitatTravel&&this.smallBedWildlife&&this.ecology?.origins&&this.ecology.barrierWildlife;
    const bankRoll=makeRng(sectorHash(this.seed,land.seed,sectorIdx,1487));
    if(marsh)rec.marshSlots=[];
    addSub(Math.round(rateFor('fiddler-crab') * 0.6), (i, n) => {
     const hb = hamBasins[i % hamBasins.length];
     const bx = hb.x + lerp(-1.2, 1.2, rng()), bz = hb.z + lerp(-1.2, 1.2, rng());
     const cw = lerp(0.017, 0.025, rng());
     const sup = groundSupportHeight(land, bx, bz, cw * 1.25);
     const sex=rng()<.55?'M':'F';
     const prior=previous?previous.marshSlots?.[i]??false:undefined;
     const size=(cw-.017)/.008;
     let traits=marsh&&bankFiddler(land,bx,bz,sex,size,bankRoll(),prior);
     if(marsh){
      // Old booleans keep their original species. A saved grazer keeps
      // its own stem even if a storm has since removed that food source.
      const climbing=prior?.climbing??(!previous&&!traits);
      const stem=prior?.forageStem??(!previous&&bankStem(this,land,habitatTiles,bx,bz,.44));
      if(stem)traits=climbing?treeCrab(stem,size):stemGrazer(stem,sex,size);
      rec.marshSlots.push(stem?{forageStem:stem,climbing}:!!traits);
     }
     const span=traits?.width??cw;
     const tideFactor=marsh?tideAt({land,seaLevel:1},bx,bz):undefined;
     const bed=traits?groundSupportHeight(land,bx,bz,span*1.25,0):sup;
     pushAgent({speciesId:'fiddler-crab',guild:'fiddlerCrabs',commonName:'Sand Fiddler Crab',scientific:'Leptuca pugilator',
      rank:(i+.3)/n,tideFactor,sex,clawRight:rng()<.5,len:cw*.80,width:cw,height:cw*.52,color:[.14,.11,.09],accent:[.58,.35,.18],
      x:bx,y:bed+span*.48,z:bz,bedY:bed,burrowX:bx,burrowZ:bz,burrowY:land.height(bx,bz),burrowRadius:cw*.85,
      state:'feeding',stateLabel:'deposit-feeding marsh edge',...traits});
    });
    addSub(Math.round(rateFor('hermit-crab') * 0.6), (i, n) => {
     const hb = hamBasins[i % hamBasins.length];
     const hx = hb.x + lerp(-1.0, 1.0, rng()), hz = hb.z + lerp(-1.0, 1.0, rng());
     const len = lerp(0.020, 0.036, rng());
     const sup = groundSupportHeight(land, hx, hz, len * 1.1);
     pushAgent({speciesId: 'hermit-crab', guild: 'hermitCrabs', commonName: 'Thin-Striped Hermit Crab', scientific: 'Clibanarius vittatus', rank: (i + 0.3) / n, len, width: len * 0.78, height: len * 0.72, color: [0.36, 0.30, 0.22], accent: [0.58, 0.50, 0.36], x: hx, y: sup + Math.max(0.008, len * 0.42), z: hz, bedY: sup, homeAlong: hb.a, homeD: hb.d, state: 'foraging', stateLabel: 'crawling bay marsh edge'});
    });
    addSub(Math.round(rateFor('marsh-periwinkle') * 0.7), (i, n) => {
     const hb = hamBasins[i % hamBasins.length];
     const px = hb.x + lerp(-1.1, 1.1, rng()), pz = hb.z + lerp(-1.1, 1.1, rng());
     const len = lerp(0.015, 0.024, rng());
     const sup = groundSupportHeight(land, px, pz, Math.max(0.03, len * 1.4));
     pushAgent({speciesId: 'marsh-periwinkle', guild: 'marshPeriwinkles', commonName: 'Saltmarsh Periwinkle', scientific: 'Littoraria irrorata', rank: (i + 0.3) / n, len, width: len * 0.68, height: len * 0.78, color: [0.52, 0.48, 0.42], accent: [0.70, 0.64, 0.56], x: px, y: sup + Math.max(0.007, len * 0.48), z: pz, bedY: sup, state: 'grazing', stateLabel: 'grazing bay cordgrass edge'});
    });
    addSub(stratifiedCount(sectorIdx, rateFor('laughing-gull') * 0.6, 0.2), (i, n) => {
     const hb = hamBasins[i % hamBasins.length];
     const sup = groundSupportHeight(land, hb.x, hb.z, 0.08);
     const len = lerp(0.32, 0.38, rng());
     pushAgent({speciesId: 'laughing-gull', guild: 'laughingGulls', commonName: 'Laughing Gull', scientific: 'Leucophaeus atricilla', rank: (i + 0.3) / Math.max(1, n), len, ...gullDimensions(len), color: [0.36, 0.40, 0.45], accent: [0.94, 0.94, 0.92], x: hb.x, y: sup + 3.0, z: hb.z, bedY: sup, homeAlong: hb.a, roostX: hb.x, roostZ: hb.z, airborne: true, state: 'soaring', stateLabel: 'soaring over coastal bay'});
    });
   }
   addSub(Math.round(rateFor('sand-gnat') * 0.55), (i, n) => {
    const cloud = rec.gnatClouds[i % rec.gnatClouds.length];
    const len = lerp(0.0046, 0.0074, rng());
    pushAgent({speciesId: 'sand-gnat', guild: 'sandGnats', commonName: 'Saltmarsh Sand Gnat', scientific: 'Culicoides furens', rank: (i + 0.3) / n, sex: rng() < 0.7 ? 'M' : 'F', len, width: len * 0.48, height: len * 0.48, wingSpan: len * 2.3, color: [0.025, 0.022, 0.018], accent: [0.62, 0.56, 0.42], x: cloud.x, y: cloud.h + 0.5, z: cloud.z, bedY: cloud.h, cloudX: cloud.x, cloudZ: cloud.z, orbitR: lerp(0.28, 1.05, rng()), orbitH: lerp(0.24, 0.88, rng()), orbitFreq: lerp(2.4, 4.8, rng()), state: 'zipping', stateLabel: 'zipping marsh swarm'});
   });
   finishSector(hamBasins,baySea);
   return true;
  }

  // ---------------- GULF SHORELINE & NEARSHORE SECTOR ----------------
  // Follow the backshore extension in live swale surveys even when
  // the caller is surveying only terrestrial and surface animals.
  const stretch=this.articulatedWorms||this.habitatTravel&&this.ecology?.origins&&this.ecology.barrierWildlife;
  const swales = findSectorSwaleBasins(land, aStart, aEnd, stretch&&land.coastProfile);
  const seagrass = findSectorSeagrass(land, aStart, aEnd, -22, -7, seaLevel);
  const bermRoost = findSectorBermRoost(land, aMid, 4.5, 10.5, seaLevel);
  const nestRoost = findSectorBermRoost(land, aMid + lerp(-6, 6, rng()), 11.5, 19.5, seaLevel);
  const ternRoost = findSectorBermRoost(land, aMid + lerp(-8, 8, rng()), 2.2, 6.2, seaLevel);
  const survey=this.speciesCare&&nestingCensus(this,land,sectorIdx);
  const colony=survey&&this.ecology?.origins&&surveyColony(this,land,sectorIdx,worldAtShore,survey);
  const nest=survey&&!colony&&nestSurvey(this,secKey,land,aMid,worldAtShore,survey.stream);

  const gnatClouds = [];
  for (let c = 0; c < 3; c++) {
   const basin = swales[c % swales.length];
   const [fx, fz] = worldAtShore(land, 46, lerp(aStart + 4, aEnd - 4, (c + 0.5) / 3));
   const cx = c === 2 ? fx : basin.x + lerp(-2.2, 2.2, rng());
   const cz = c === 2 ? fz : basin.z + lerp(-2.2, 2.2, rng());
   gnatClouds.push(gnatMargin(land,cx,cz,seaLevel,rng()*Math.PI*2));
  }

  // A separate random stream keeps the rest of the sector unchanged.
  const routes = makeRng(sectorHash(this.seed,land.seed || 7,sectorIdx,8317));
  const baitPods = [0, 1].map(id => {
   const pod = {
    key: `${secKey}:${id}`, id, sectorKey: secKey, sectorIdx, band: 'gulf',
    inSurf: id === 1, aStart, aEnd, travelPhase: routes()*2,
    cruise: lerp(.19,.29,routes()), crossPhase: routes()*2*Math.PI,
    crossRate: lerp(.07,.11,routes()),
   };
   locateSchool(pod,this.time);
   if(pod.inSurf)pod.centerD=surfLane(land,pod.centerAlong,seaLevel,this.time);
   return pod;
  });
  for (const pod of baitPods) this.baitPodsMap.set(pod.key, pod);

  this.sectorRecords.set(secKey, {band: 'gulf', sectorIdx, swales, gnatClouds, baitPods, seagrass});
  if(this.speciesCare)this.sectorRecords.get(secKey).speciesCare=true;
  this._rebuildGlobalAux();

  const nOf = (id, phaseOff = 0) => stratifiedCount(sectorIdx, rateFor(id), phaseOff);

  // 1. Atlantic Mole Crabs (Emerita talpoida)
  const nMole = nOf('mole-crab', 0.1);
  for (let i = 0; i < nMole; i++) {
   const isFemale = rng() < 0.65;
   const len = isFemale ? lerp(0.022, 0.032, rng()) : lerp(0.011, 0.015, rng());
   const along = lerp(aStart + 1, aEnd - 1, (i + rng() * 0.85) / Math.max(1, nMole));
   const d = lerp(-1.4, 2.2, rng());
   const [x, z] = worldAtShore(land, d, along);
   const y = land.height(x, z);
   const warmTone = rng();
   pushAgent({
    speciesId: 'mole-crab', guild: 'moleCrabs', commonName: 'Atlantic Mole Crab', scientific: 'Emerita talpoida',
    rank: (i + 0.3) / Math.max(1, nMole), sex: isFemale ? 'F' : 'M',
    len, width: len * lerp(0.68, 0.78, rng()), height: len * lerp(0.46, 0.56, rng()),
    color: mixRGB([0.17, 0.145, 0.095], [0.24, 0.20, 0.13], warmTone),
    accent: mixRGB([0.09, 0.08, 0.055], [0.30, 0.26, 0.18], warmTone),
    x, y, z, bedY: y, homeAlong: along, dOffset: d,
    state: 'filter-feeding', stateLabel: 'filter-feeding in swash',
   });
  }

  // 2. Atlantic Beach Hoppers (Americorchestia megalophthalma)
  const nHop = nOf('beach-hopper', 0.2);
  for (let i = 0; i < nHop; i++) {
   const along = lerp(aStart + 1, aEnd - 1, (i + rng() * 0.85) / Math.max(1, nHop));
   const wrackD = wrackDAt(land, along, seaLevel);
   const d = wrackD + lerp(-1.1, 1.9, rng());
   const [x, z] = worldAtShore(land, d, along);
   const len = lerp(0.013, 0.021, rng());
   const ht = len * 0.48;
   const sup = groundSupportHeight(land, x, z, Math.max(0.03, len * 1.4));
   pushAgent({
    speciesId: 'beach-hopper', guild: 'beachHoppers', commonName: 'Atlantic Beach Hopper', scientific: 'Americorchestia megalophthalma',
    rank: (i + 0.3) / Math.max(1, nHop), sex: rng() < 0.5 ? 'F' : 'M',
    len, width: len * 0.36, height: ht,
    color: mixRGB([0.23, 0.15, 0.075], [0.16, 0.105, 0.05], rng()), accent: [0.06, 0.04, 0.02],
    x, y: sup + ht * 0.72, z, bedY: sup, homeAlong: along, homeD: d,
    jumpCooldown: lerp(0.35, 2.4, rng()), state: 'scuttling', stateLabel: 'scuttling wrack',
   });
  }

  // 3. Atlantic Ghost Crabs (Ocypode quadrata)
  const nGhost = nOf('ghost-crab', 0.15);
  for (let i = 0; i < nGhost; i++) {
   const along = lerp(aStart + 1.5, aEnd - 1.5, (i + 0.15 + rng() * 0.7) / Math.max(1, nGhost));
   const burrowD = wrackDAt(land, along, seaLevel) + lerp(-0.8, 7.5, rng());
   const [bx, bz] = worldAtShore(land, burrowD, along);
   const by = land.height(bx, bz);
   const cw = lerp(0.034, 0.050, rng());
   const ht = cw * 0.50;
   const sup = groundSupportHeight(land, bx, bz, cw * 1.25);
   const morph = rng();
   pushAgent({
    speciesId: 'ghost-crab', guild: 'ghostCrabs', commonName: 'Atlantic Ghost Crab', scientific: 'Ocypode quadrata',
    rank: (i + 0.3) / Math.max(1, nGhost), sex: rng() < 0.5 ? 'M' : 'F', clawRight: rng() < 0.55,
    len: cw * 0.84, width: cw, height: ht,
    color: mixRGB([0.33, 0.24, 0.135], [0.22, 0.16, 0.09], morph),
    accent: mixRGB([0.36, 0.30, 0.20], [0.15, 0.11, 0.07], morph),
    x: bx, y: sup + ht * 0.92, z: bz, bedY: sup,
    homeAlong: along, homeD: burrowD, burrowX: bx, burrowZ: bz, burrowY: by, burrowRadius: cw * 0.92, targetX: bx, targetZ: bz,
    state: 'foraging', stateLabel: 'stalking upper berm',
   });
  }

  // 4. Sand Fiddler Crabs (Leptuca pugilator)
  const nFid = nOf('fiddler-crab', 0.25);
  for (let i = 0; i < nFid; i++) {
   const basin = swales[i % swales.length];
   const ang0 = rng() * Math.PI * 2;
   let bx = basin.x + Math.cos(ang0) * 2.4;
   let bz = basin.z + Math.sin(ang0) * 2.4;
   let by = land.height(bx, bz);
   for (let rot = 0; rot < 6 && by < seaLevel + 0.015; rot++) {
    const ang = ang0 + (rot * Math.PI) / 3;
    for (let s = 0; s < 28; s++) {
     const rad = 1.2 + s * 0.7;
     const tx = basin.x + Math.cos(ang) * rad, tz = basin.z + Math.sin(ang) * rad;
     const th = land.height(tx, tz);
     if (th >= seaLevel + 0.02 && th <= seaLevel + 0.42) { bx = tx; bz = tz; by = th; break; }
     if (th >= seaLevel + 0.015 && (by < seaLevel + 0.015 || th < by)) { bx = tx; bz = tz; by = th; }
    }
   }
   if (by < seaLevel + 0.015) {
    const [fx, fz] = worldAtShore(land, 38 + (i % 5), basin.a);
    bx = fx; bz = fz; by = land.height(fx, fz);
   }
   const isMale = rng() < 0.56;
   const cw = lerp(0.017, 0.026, rng());
   const ht = cw * 0.52;
   const sup = groundSupportHeight(land, bx, bz, cw * 1.25);
   const morph = rng();
   pushAgent({
    speciesId: 'fiddler-crab', guild: 'fiddlerCrabs', commonName: 'Sand Fiddler Crab', scientific: 'Leptuca pugilator',
    rank: (i + 0.3) / Math.max(1, nFid), sex: isMale ? 'M' : 'F', clawRight: rng() < 0.52,
    len: cw * 0.80, width: cw, height: ht,
    color: mixRGB([0.105, 0.082, 0.092], [0.165, 0.125, 0.095], morph),
    accent: isMale ? mixRGB([0.56, 0.33, 0.17], [0.64, 0.43, 0.24], rng()) : [0.16, 0.12, 0.09],
    x: bx, y: sup + ht * 0.92, z: bz, bedY: sup,
    burrowX: bx, burrowZ: bz, burrowY: by, burrowRadius: cw * 0.85, waveTimer: rng() * 5,
    state: isMale ? 'waving' : 'feeding', stateLabel: isMale ? 'waving major claw' : 'deposit-feeding',
   });
  }

  // 5 & 6. Blue Crabs + Speckled Crabs (habitat anchored to seagrass/surf trough inside sector)
  const nBlue = nOf('blue-crab', 0.1);
  for (let i = 0; i < nBlue; i++) {
   const pt = seagrass[i % seagrass.length];
   const x = pt ? pt.x + lerp(-1.5, 1.5, rng()) : worldAtShore(land, lerp(-16, -8, rng()), lerp(aStart, aEnd, rng()))[0];
   const z = pt ? pt.z + lerp(-1.5, 1.5, rng()) : worldAtShore(land, lerp(-16, -8, rng()), lerp(aStart, aEnd, rng()))[1];
   const bed = groundSupportHeight(land, x, z, 0.10);
   const isFemale = rng() < 0.5;
   const cw = lerp(0.10, 0.145, rng());
   pushAgent({
    speciesId: 'blue-crab', guild: 'swimmingCrabs', commonName: 'Atlantic Blue Crab', scientific: 'Callinectes sapidus',
    rank: (i + 0.2) / Math.max(1, nBlue), sex: isFemale ? 'F' : 'M',
    len: cw * 0.54, width: cw, height: cw * 0.28,
    color: mixRGB([0.055, 0.115, 0.075], [0.085, 0.14, 0.09], rng()),
    accent: isFemale ? [0.05, 0.22, 0.54] : [0.04, 0.26, 0.58],
    clawTip: isFemale ? [0.52, 0.07, 0.06] : [0.06, 0.30, 0.62],
    x, y: bed + 0.035, z, bedY: bed, homeAlong: pt?.a ?? aMid, homeD: pt?.d ?? -12, podObj: baitPods[i % baitPods.length],
    state: 'prowling', stateLabel: 'prowling seagrass bed',
   });
  }
  const nSpec = nOf('speckled-crab', 0.4);
  for (let i = 0; i < nSpec; i++) {
   const along = lerp(aStart + 2, aEnd - 2, (i + 0.25 + rng() * 0.5) / Math.max(1, nSpec));
   const d = lerp(-13.5, -5.5, rng());
   const [x, z] = worldAtShore(land, d, along);
   const bed = groundSupportHeight(land, x, z, 0.08);
   const cw = lerp(0.075, 0.115, rng());
   pushAgent({
    speciesId: 'speckled-crab', guild: 'swimmingCrabs', commonName: 'Speckled Swimming Crab', scientific: 'Arenaeus cribrarius',
    rank: (i + 0.5) / Math.max(1, nSpec), sex: rng() < 0.5 ? 'F' : 'M',
    len: cw * 0.58, width: cw, height: cw * 0.27,
    color: mixRGB([0.18, 0.135, 0.08], [0.23, 0.175, 0.105], rng()), accent: [0.42, 0.36, 0.26], clawTip: [0.34, 0.28, 0.19],
    x, y: bed + 0.03, z, bedY: bed, homeAlong: along, homeD: d, podObj: baitPods[i % baitPods.length],
    state: 'foraging', stateLabel: 'foraging surf trough',
   });
  }

  // 7. Saltmarsh Sand Gnats (Culicoides furens) - sector local clouds
  const nGnat = nOf('sand-gnat', 0.1);
  for (let i = 0; i < nGnat; i++) {
   const cloud = gnatClouds[i % gnatClouds.length];
   const len = lerp(0.0046, 0.0074, rng());
   pushAgent({
    speciesId: 'sand-gnat', guild: 'sandGnats', commonName: 'Saltmarsh Sand Gnat', scientific: 'Culicoides furens',
    rank: (i + 0.25) / Math.max(1, nGnat), sex: rng() < 0.7 ? 'M' : 'F',
    len, width: len * 0.48, height: len * 0.48, wingSpan: len * 2.3,
    color: [0.025, 0.022, 0.018], accent: [0.62, 0.56, 0.42],
    x: cloud.x + lerp(-0.4, 0.4, rng()), y: cloud.h + lerp(0.35, 0.85, rng()), z: cloud.z + lerp(-0.4, 0.4, rng()), bedY: cloud.h,
    cloudX: cloud.x, cloudZ: cloud.z, orbitR: lerp(0.28, 1.05, rng()), orbitH: lerp(0.24, 0.88, rng()), orbitFreq: lerp(2.4, 4.8, rng()),
    state: 'zipping', stateLabel: 'zipping mating swarm',
   });
  }

  // 8. One census of adults from the wrack fly nursery.
  const nFly = nOf('kelp-fly', 0.2);
  const activeFlies=this.habitatTravel&&this.ecology?.origins&&this.ecology.barrierWildlife;
  const flyOffset=alongWorld(land,0,0),flyRecord=this.archive.get(secKey);
  const flyAt=activeFlies&&flySurvey({...edgeField(this,land),seaLevel},aStart+flyOffset,aEnd+flyOffset,
   wrackCenter,secKey,nFly,makeRng(sectorHash(this.seed,land.seed,sectorIdx,2017)),
   this.flyColonies.get(secKey)?.sites??(flyRecord&&(flyRecord.flyRoster??[])));
  for (let i = 0; i < nFly; i++) {
   const along = lerp(aStart + 1.5, aEnd - 1.5, (i + rng() * 0.85) / Math.max(1, nFly));
   const wrackD = wrackDAt(land, along, seaLevel) + lerp(-0.8, 0.9, rng());
   const [x, z] = worldAtShore(land, wrackD, along);
   const ground = groundSupportHeight(land, x, z, 0.03);
   const len = lerp(0.0065, 0.010, rng());
   pushAgent({
    speciesId: 'kelp-fly', guild: 'kelpFlies', commonName: 'Wrack Kelp Fly', scientific: activeFlies?'Coelopa spp.':'Coelopa / Ephydridae',
    rank: (i + 0.3) / Math.max(1, nFly), len, width: len * 0.46, height: len * 0.44, wingSpan: len * 2.0,
    color: [0.032, 0.028, 0.020], accent: [0.56, 0.48, 0.30],
    x, y: ground + 0.12, z, bedY: ground, homeAlong: along, homeD: wrackD, hoverAlt: lerp(0.03, 0.28, rng()),
    state: 'hovering', stateLabel: 'feeding on wrack',...(flyAt&&flyAt(i)),
   });
  }

  // 9. Seaside Dragonlets (Erythrodiplax berenice)
  const nDrag = nOf('dragonlet', 0.3);
  for (let i = 0; i < nDrag; i++) {
   const cloud = gnatClouds[i % gnatClouds.length];
   const isMale = rng() < 0.55;
   const len = lerp(0.031, 0.038, rng());
   const px = cloud.x + lerp(-1.8, 1.8, rng()), pz = cloud.z + lerp(-1.8, 1.8, rng());
   const gh = groundSupportHeight(land, px, pz, 0.03);
   const py = Math.max(gh,seaLevel) + lerp(0.45, 1.05, rng());
   pushAgent({
    speciesId: 'dragonlet', guild: 'dragonlets', commonName: 'Seaside Dragonlet', scientific: 'Erythrodiplax berenice',
    rank: (i + 0.3) / Math.max(1, nDrag), sex: isMale ? 'M' : 'F',
    len, width: len * 0.15, height: len * 0.15, wingSpan: len * 1.56,
    color: isMale ? [0.09, 0.22, 0.40] : [0.42, 0.22, 0.04], accent: isMale ? [0.22, 0.38, 0.54] : [0.05, 0.045, 0.04],
    x: px, y: py, z: pz, bedY: gh, perchX: px, perchZ: pz, perchY: py, cloudX: cloud.x, cloudZ: cloud.z,
    airborne:false, state: 'perched', stateLabel: 'perched lookout',
   });
  }

  // 10. Schooling Baitfish (Anchoa mitchilli)
  const nBait = nOf('baitfish', 0.1);
  for (let i = 0; i < nBait; i++) {
   const pod = baitPods[i % baitPods.length];
   const d = pod.centerD + lerp(-.32, .32, rng());
   const along = pod.centerAlong + lerp(-.56, .56, rng());
   const [x, z] = worldAtShore(land, d, along);
   const bed = land.height(x, z), water = Math.max(bed + 0.24, seaLevel);
   const len = lerp(0.050, 0.078, rng());
   const cross = pod.inSurf ? 0 : 4.5*pod.crossRate*Math.cos(this.time*pod.crossRate+pod.crossPhase);
   const alongSpeed = pod.cruise*pod.driftSign;
   const ang = Math.atan2(ALONG_DIR_Z*alongSpeed+INLAND_DIR_Z*cross,
    ALONG_DIR_X*alongSpeed+INLAND_DIR_X*cross) + lerp(-0.4, 0.4, rng());
   pushAgent({
    speciesId: 'baitfish', guild: 'baitfish', commonName: 'Bay Anchovy & Silverside', scientific: 'Anchoa mitchilli',
    rank: (i + 0.25) / Math.max(1, nBait), podId: pod.id, podObj: pod,
    len, width: len * 0.17, height: len * 0.24, color: [0.05, 0.12, 0.08], accent: [0.68, 0.74, 0.78],
    x, y: clamp(lerp(bed + 0.09, water - 0.13, .4+.3*rng()), bed + 0.07, water - 0.10), z, bedY: bed,
    vx: Math.cos(ang) * 0.35, vz: Math.sin(ang) * 0.35, yaw: ang, panicTimer: 0,
    state: 'schooling', stateLabel: 'schooling in surf trough',
   });
  }

  // 11. Juvenile Florida Pompano (Trachinotus carolinus)
  const nPomp = nOf('pompano', 0.3);
  for (let i = 0; i < nPomp; i++) {
   const along = lerp(aStart + 2, aEnd - 2, (i + 0.2 + rng() * 0.6) / Math.max(1, nPomp));
   const d = lerp(-12.5, -5.5, rng());
   const [x, z] = worldAtShore(land, d, along);
   const bed = land.height(x, z), water = Math.max(bed + 0.25, seaLevel);
   const len = lerp(0.105, 0.155, rng());
   pushAgent({
    speciesId: 'pompano', guild: 'surfFish', commonName: 'Juvenile Florida Pompano', scientific: 'Trachinotus carolinus',
    rank: (i + 0.3) / Math.max(1, nPomp), len, width: len * 0.19, height: len * 0.46,
    color: [0.13, 0.19, 0.23], accent: [0.66, 0.48, 0.10],
    x, y: clamp(bed + 0.14, bed + 0.07, water - 0.10), z, bedY: bed,
    vx: (i % 2 ? 1 : -1) * 0.45, vz: 0.1, patrolSign: i % 2 ? 1 : -1, homeD: d, homeAlong: along, podObj: baitPods[i % baitPods.length],
    state: 'hunting', stateLabel: 'cruising breaking surf',
   });
  }

  // 12. Gulf Pinfish (Lagodon rhomboides) anchored to real sector seagrass patches
  const nPin = nOf('pinfish', 0.2);
  for (let i = 0; i < nPin; i++) {
   const pt = seagrass[i % seagrass.length];
   const along = pt ? pt.a + lerp(-2, 2, rng()) : lerp(aStart + 2, aEnd - 2, rng());
   const d = pt ? pt.d + lerp(-1.5, 1.5, rng()) : lerp(-18, -8, rng());
   const [x, z] = pt ? [pt.x + lerp(-1.4, 1.4, rng()), pt.z + lerp(-1.4, 1.4, rng())] : worldAtShore(land, d, along);
   const bed = land.height(x, z), water = Math.max(bed + 0.28, seaLevel);
   const len = lerp(0.082, 0.125, rng());
   pushAgent({
    speciesId: 'pinfish', guild: 'pinfish', commonName: 'Gulf Pinfish', scientific: 'Lagodon rhomboides',
    rank: (i + 0.25) / Math.max(1, nPin), len, width: len * 0.21, height: len * 0.40,
    color: [0.09, 0.14, 0.07], accent: [0.40, 0.35, 0.13],
    x, y: clamp(bed + lerp(0.10, 0.34, rng()), bed + 0.07, water - 0.11), z, bedY: bed, homeX: x, homeZ: z,
    state: 'browsing', stateLabel: 'browsing seagrass & reef',
   });
  }

  // 13. Sheepshead Minnow / Killifish (Cyprinodon variegatus)
  const nKilli = nOf('killifish', 0.3);
  const pools = swales.filter(b=>land.height(b.x,b.z)<seaLevel-.12).slice(0,2);
  for (let i = 0; i < nKilli; i++) {
   const basin = pools.length ? pools[i % pools.length] : swales[i % swales.length];
   const isMale = rng() < 0.48;
   const len = lerp(0.042, 0.062, rng());
   const ang = rng() * Math.PI * 2;
   let r = lerp(0.09, .55, rng());
   let x = basin.x + Math.cos(ang) * r, z = basin.z + Math.sin(ang) * r, bed = land.height(x, z);
   for (let s = 0; s < 8 && bed >= seaLevel - 0.12; s++) { r *= 0.65; x = basin.x + Math.cos(ang) * r; z = basin.z + Math.sin(ang) * r; bed = land.height(x, z); }
   if (bed >= seaLevel - 0.10) { x = basin.x; z = basin.z; bed = land.height(x, z); }
   pushAgent({
    speciesId: 'killifish', guild: 'sheepsheadMinnows', commonName: 'Sheepshead Minnow', scientific: 'Cyprinodon variegatus',
    rank: (i + 0.45) / Math.max(1, nKilli), sex: isMale ? 'M' : 'F', len, width: len * 0.24, height: len * 0.32,
    color: isMale ? [0.06, 0.13, 0.21] : [0.12, 0.11, 0.065], accent: isMale ? [0.48, 0.20, 0.05] : [0.28, 0.25, 0.14],
    x, y: clamp(bed + 0.04, bed + 0.025, Math.max(bed + 0.028, seaLevel - 0.07)), z, bedY: bed,
    basinX: basin.x, basinZ: basin.z, homeX: basin.x, homeZ: basin.z,
    visibility: bed < seaLevel - 0.08 ? 1 : 0, state: 'foraging', stateLabel: 'foraging swale pool',
   });
  }

  // 14. Bay Scallop (Argopecten irradians) tightly associated with real seagrass beds
  const nScal = nOf('bay-scallop', 0.1);
  for (let i = 0; i < nScal; i++) {
   const pt = seagrass[i % seagrass.length];
   const [x, z] = pt ? [pt.x + lerp(-0.85, 0.85, rng()), pt.z + lerp(-0.85, 0.85, rng())] : worldAtShore(land, lerp(-18.5, -8.5, rng()), lerp(aStart + 2, aEnd - 2, rng()));
   const sup = land.height(x,z);
   const sz = lerp(0.056, 0.082, rng());
   pushAgent({
    speciesId: 'bay-scallop', guild: 'bayScallops', commonName: 'Bay Scallop', scientific: 'Argopecten irradians',
    rank: (i + 0.25) / Math.max(1, nScal), len: sz, width: sz * 1.04, height: sz * 0.38,
    color: [0.18, 0.14, 0.10], accent: [0.74, 0.68, 0.56],
    x, y: sup + Math.max(.01,sz*.38*.39), z, bedY: sup, valveGape: 0.18,
    state: 'filter-feeding', stateLabel: 'filter-feeding on seagrass bed',
   });
  }

  // 15. Sanderling (Calidris alba) - swash-chasing shorebird flock
  const nSand = nOf('sanderling', 0.2);
  for (let i = 0; i < nSand; i++) {
   const along = lerp(aStart + 3, aEnd - 3, (i + 0.2 + rng() * 0.6) / Math.max(1, nSand));
   const d = lerp(-0.2, 2.4, rng());
   const [x, z] = worldAtShore(land, d, along);
   const supH = groundSupportHeight(land, x, z, 0.045);
   const len = lerp(0.165, 0.195, rng());
   pushAgent({
    speciesId: 'sanderling', guild: 'shorebirds', commonName: 'Sanderling', scientific: 'Calidris alba',
    rank: (i + 0.3) / Math.max(1, nSand), len, width: len * 0.34, height: len * 0.36, wingSpan: len * 1.95,
    color: [0.56, 0.50, 0.42], accent: [0.92, 0.92, 0.90],
    x, y: supH + 0.046 + len * 0.18, z, bedY: supH, homeAlong: along, anchorAlong: along,
    roostX: bermRoost.x + lerp(-1.2, 1.2, rng()), roostZ: bermRoost.z + lerp(-1.2, 1.2, rng()),
    airborne: false, state: 'chasing-swash', stateLabel: 'chasing receding swash wave',
   });
  }

  // 16. Laughing Gull (Leucophaeus atricilla) - loafing windward, incubating shell-scrapes & soaring
  const nGull = nOf('laughing-gull', 0.3);
  for (let i = 0; i < nGull; i++) {
   const along = lerp(aStart + 4, aEnd - 4, (i + 0.2 + rng() * 0.6) / Math.max(1, nGull));
   const startAir = i % 2 === 1;
   const d = startAir ? lerp(-8.0, 6.0, rng()) : lerp(3.2, 8.5, rng());
   const [x, z] = worldAtShore(land, d, along);
   const supH = groundSupportHeight(land, x, z, 0.08);
   const len = lerp(0.32, 0.38, rng());
   const attempt=rng()<.42; // preserve the remaining resident trait draws
   const hasNest=colony?colony.laughingGulls.hasNest:attempt;
   const [waterRestX,waterRestZ]=worldAtShore(land,-9-5*(i%3),along);
   const nx = nestRoost.x + lerp(-2.2, 2.2, rng()), nz = nestRoost.z + lerp(-2.2, 2.2, rng());
   pushAgent({
    speciesId: 'laughing-gull', guild: 'laughingGulls', commonName: 'Laughing Gull', scientific: 'Leucophaeus atricilla',
    rank: (i + 0.15) / Math.max(1, nGull), len, ...gullDimensions(len),
    color: [0.36, 0.40, 0.45], accent: [0.94, 0.94, 0.92],
    x, y: startAir ? Math.max(supH, seaLevel) + lerp(2.8, 4.6, rng()) : supH + 0.088 + len * 0.16, z, bedY: supH,
    homeAlong: along, waterRestX: !hasNest && (sectorIdx+i)%2===0 ? waterRestX : undefined, waterRestZ, hasNest, nestX: nx, nestZ: nz, nestY: groundSupportHeight(land, nx, nz, 0.12),
    ...(colony?colony.laughingGulls:hasNest&&nest?nest('laughingGulls',46021):null),
    roostX: bermRoost.x + lerp(-1.8, 1.8, rng()), roostZ: bermRoost.z + lerp(-1.8, 1.8, rng()),
    airborne: startAir, tucked: false, state: startAir ? 'soaring' : 'loafing', stateLabel: startAir ? 'soaring coastal updrafts' : 'loafing windward on berm',
   });
  }

  // 17. Royal Tern (Thalasseus maximus) - windward roosting & nearshore plunge-diving
  const nTern = nOf('royal-tern', 0.4);
  for (let i = 0; i < nTern; i++) {
   const along = lerp(aStart + 4, aEnd - 4, (i + 0.25 + rng() * 0.5) / Math.max(1, nTern));
   const d = lerp(-17.5, -8.5, rng());
   const [x, z] = worldAtShore(land, d, along);
   const supH = groundSupportHeight(land, x, z, 0.08);
   const len = lerp(0.45, 0.51, rng());
   pushAgent({
    speciesId: 'royal-tern', guild: 'royalTerns', commonName: 'Royal Tern', scientific: 'Thalasseus maximus',
    rank: (i + 0.45) / Math.max(1, nTern), len, width: len * 0.26, height: len * 0.28, wingSpan: len * 2.85,
    color: [0.68, 0.72, 0.76], accent: [0.96, 0.96, 0.94],
    x, y: Math.max(supH, seaLevel) + lerp(3.6, 5.2, rng()), z, bedY: supH,
    homeAlong: along, podObj: baitPods[i % baitPods.length],
    ...(colony?colony.royalTerns:nest?nest('royalTerns',46023):{hasNest:true,nestX:nestRoost.x+1.7,nestZ:nestRoost.z+.8}),
    roostX: ternRoost.x + lerp(-1.1, 1.1, rng()), roostZ: ternRoost.z + lerp(-1.1, 1.1, rng()),
    airborne: true, divePhase: 'patrol', diveCooldown: i * 2.2,
    state: 'patrolling', stateLabel: 'scanning nearshore for baitfish',
   });
  }

  // 18. Atlantic Stingray (Hypanus sabinus) - mostly cryptic stationary resting beside seagrass/reef pockets
  const nRay = nOf('atlantic-stingray', 0.35);
  for (let i = 0; i < nRay; i++) {
   const pt = seagrass[i % seagrass.length];
   const along = pt ? pt.a : lerp(aStart + 6, aEnd - 6, rng());
   const d = pt ? clamp(pt.d + 1.2, -17.5, -7.2) : lerp(-16.5, -7.8, rng());
   const [x, z] = pt ? [pt.x + lerp(-1.4, 1.4, rng()), pt.z + lerp(-1.4, 1.4, rng())] : worldAtShore(land, d, along);
   const supBed = land.height(x,z);
   const water = Math.max(supBed + 0.30, seaLevel);
   const disc = lerp(0.26, 0.36, rng());
   pushAgent({
    speciesId: 'atlantic-stingray', guild: 'rays', commonName: 'Atlantic Stingray', scientific: 'Hypanus sabinus',
    rank: patrolRank(i,nRay,2), len: disc * 1.15, width: disc, height: disc * 0.13,
    color: [0.42, 0.34, 0.20], accent: [0.76, 0.72, 0.60],
    x, y: Math.min(supBed+disc*.11,water-.12), z, bedY: supBed,
    homeAlong: along, shelterX: x, shelterZ: z,
    state: 'foraging', stateLabel: 'gliding over seabed hunting invertebrates',
   });
  }

   // 19. Juvenile Bonnethead Shark (Sphyrna tiburo) - wide-ranging coastal hammerhead
   const nShark = nOf('bonnethead-shark', 0.45);
   // Empty stretches accept adjacent patrols without advancing the spawn stream.
   const sharkRandom=nShark?rng:makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+86239));
   for (let i = 0; i < Math.max(1,nShark); i++) {
    const along = lerp(aStart + 8, aEnd - 8, (i + 0.35 + sharkRandom() * 0.3) / Math.max(1, nShark));
    const d = lerp(-19.5, -10.5, sharkRandom());
    const [x, z] = worldAtShore(land, d, along);
    const supBed = groundSupportHeight(land, x, z, 0.20);
    const water = Math.max(supBed + 0.45, seaLevel);
    const len = lerp(0.48, 0.62, sharkRandom());
    const site={
     speciesId: 'bonnethead-shark', guild: 'coastalSharks', commonName: 'Juvenile Bonnethead Shark', scientific: 'Sphyrna tiburo',
     rank: patrolRank(i,Math.max(1,nShark),3), len, width: len * 0.24, height: len * 0.20,
     color: [0.32, 0.31, 0.27], accent: [0.78, 0.78, 0.74],
     x, y: clamp(lerp(supBed + 0.22, water - 0.18, 0.5), supBed + 0.14, water - 0.16), z, bedY: supBed,
     homeAlong: along, speed: 0.74, state: 'cruising', stateLabel: 'ram-ventilating coastal cruise',
    };
    if(nShark)pushAgent(site);
    else habitat.set(site.speciesId,[{...site,slot:0,transit:true}]);
   }

   // 20. Variable Coquina Clam (Donax variabilis) - polymorphic swash filter-feeder
   const coqPal = [[0.78, 0.58, 0.72], [0.84, 0.66, 0.52], [0.88, 0.84, 0.62], [0.68, 0.72, 0.82]];
   const nCoq = nOf('coquina-clam', 0.15);
   const clamSex=makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt+5461));
   for (let i = 0; i < nCoq; i++) {
    const along = lerp(aStart + 1.5, aEnd - 1.5, (i + rng() * 0.85) / Math.max(1, nCoq));
    const d = lerp(-1.2, 1.8, rng());
    const [x, z] = worldAtShore(land, d, along);
    const len = lerp(0.012, 0.022, rng());
    const y = land.height(x, z);
    const col = coqPal[Math.floor(rng() * coqPal.length)];
    pushAgent({
     speciesId: 'coquina-clam', guild: 'coquinaClams', commonName: 'Variable Coquina Clam', scientific: 'Donax variabilis',
     sex:clamSex()<.5?'F':'M',rank: (i + 0.25) / Math.max(1, nCoq), len, width: len * 0.68, height: len * 0.44,
     color: col, accent: [0.92, 0.88, 0.80],
     x, y: y + Math.max(0.0055, len * 0.36), z, bedY: y, homeAlong: along, dOffset: d,
     state: 'swash-emerging', stateLabel: 'migrating tidally in swash',
    });
   }

   // 21. Thin-Striped Hermit Crab (Clibanarius vittatus)
   const nHerm = nOf('hermit-crab', 0.2);
   for (let i = 0; i < nHerm; i++) {
    const along = lerp(aStart + 2, aEnd - 2, (i + rng() * 0.8) / Math.max(1, nHerm));
    const d = lerp(-0.4, 2.8, rng());
    const [x, z] = worldAtShore(land, d, along);
    const len = lerp(0.020, 0.036, rng());
    const sup = groundSupportHeight(land, x, z, len * 1.1);
    pushAgent({
     speciesId: 'hermit-crab', guild: 'hermitCrabs', commonName: 'Thin-Striped Hermit Crab', scientific: 'Clibanarius vittatus',
     rank: (i + 0.25) / Math.max(1, nHerm), len, width: len * 0.78, height: len * 0.72,
     color: [0.36, 0.30, 0.22], accent: [0.58, 0.50, 0.36],
     x, y: sup + Math.max(0.008, len * 0.42), z, bedY: sup, homeAlong: along, homeD: d,
     state: 'foraging', stateLabel: 'crawling slowly carrying striped shell',
    });
   }

   // 22. Eastern Beach Tiger Beetle (Habroscelimorpha dorsalis)
   const nTiger = nOf('tiger-beetle', 0.35);
   for (let i = 0; i < nTiger; i++) {
    const along = lerp(aStart + 2, aEnd - 2, (i + rng() * 0.8) / Math.max(1, nTiger));
    const d = lerp(2.5, 11.5, rng());
    const [x, z] = worldAtShore(land, d, along);
    const len = lerp(0.012, 0.016, rng());
    const sup = groundSupportHeight(land, x, z, Math.max(0.035, len * 1.4));
    pushAgent({
     speciesId: 'tiger-beetle', guild: 'tigerBeetles', commonName: 'Eastern Beach Tiger Beetle', scientific: 'Habroscelimorpha dorsalis',
     lifeStage:'adult', sex:beetleSex()<.5?'F':'M', rank: (i + 0.3) / Math.max(1, nTiger), len, width: len * 0.44, height: len * 0.36,
     color: [0.84, 0.80, 0.70], accent: [0.24, 0.20, 0.12],
     x, y: sup + Math.max(0.006, len * 0.26), z, bedY: sup, homeAlong: along,
     state: 'hunting', stateLabel: 'cursorial stop-and-go patrolling',
    });
   }

   // 23. Six-Lined Racerunner (Aspidoscelis sexlineata)
   const nLizard = nOf('racerunner', 0.4);
   for (let i = 0; i < nLizard; i++) {
    const along = lerp(aStart + 4, aEnd - 4, (i + 0.3 + rng() * 0.4) / Math.max(1, nLizard));
    const d = lerp(12.0, 34.0, rng());
    const [x, z] = worldAtShore(land, d, along);
    const len = lerp(0.14, 0.20, rng());
    const sup = groundSupportHeight(land, x, z, len * 0.45);
    pushAgent({
     speciesId: 'racerunner', guild: 'racerunners', commonName: 'Six-Lined Racerunner', scientific: 'Aspidoscelis sexlineata',
     sex:lizardSex()<.5?'F':'M',refuge:findDuneRefuge(land,x,z,habitatTiles),
     rank: (i + 0.3) / Math.max(1, nLizard), len, width: len * 0.13, height: len * 0.10,
     color: [0.22, 0.17, 0.12], accent: [0.84, 0.78, 0.56],
     x, y: sup + Math.max(0.010, len * 0.068), z, bedY: sup, homeAlong: along,
     state: 'foraging', stateLabel: 'wide-foraging sunlit foredune sand',
    });
   }

   // 24. Daggerblade Grass Shrimp (Palaemonetes pugio)
   const nShrimp = nOf('grass-shrimp', 0.15);
   for (let i = 0; i < nShrimp; i++) {
    const pt = seagrass[i % seagrass.length];
    const [x, z] = pt ? [pt.x + lerp(-1.5, 1.5, rng()), pt.z + lerp(-1.5, 1.5, rng())] : worldAtShore(land, lerp(-18.0, -8.0, rng()), lerp(aStart + 2, aEnd - 2, rng()));
    const bed = groundSupportHeight(land, x, z, 0.03);
    const water = Math.max(bed + 0.22, seaLevel);
    const len = lerp(0.022, 0.038, rng());
    pushAgent({
     speciesId: 'grass-shrimp', guild: 'seagrassShrimp', commonName: 'Daggerblade Grass Shrimp', scientific: 'Palaemonetes pugio',
     rank: (i + 0.25) / Math.max(1, nShrimp), len, width: len * 0.24, height: len * 0.28,
     color: [0.48, 0.44, 0.30], accent: [0.72, 0.68, 0.50],
     x, y: clamp(bed + lerp(0.03, 0.12, rng()), bed + 0.015, water - 0.075), z, bedY: bed,
     homeX: pt?.x ?? x, homeZ: pt?.z ?? z, homeAlong: pt?.a ?? aMid,
     state: 'grazing', stateLabel: 'grazing epiphytes inside seagrass canopy',
    });
   }

   // 25. Saltmarsh Periwinkle (Littoraria irrorata)
   const nPeri = nOf('marsh-periwinkle', 0.25);
   for (let i = 0; i < nPeri; i++) {
    const basin = swales[i % swales.length];
    const ang0 = rng() * Math.PI * 2;
    let bx = basin.x + Math.cos(ang0) * 2.8, bz = basin.z + Math.sin(ang0) * 2.8, by = land.height(bx, bz);
    for (let rot = 0; rot < 6 && by < seaLevel + 0.025; rot++) {
     const ang = ang0 + (rot * Math.PI) / 3;
     for (let s = 0; s < 24; s++) {
      const rad = 1.4 + s * 0.7;
      const tx = basin.x + Math.cos(ang) * rad, tz = basin.z + Math.sin(ang) * rad;
      const th = land.height(tx, tz);
      if (th >= seaLevel + 0.025 && th <= seaLevel + 0.55) { bx = tx; bz = tz; by = th; break; }
     }
    }
    if (by < seaLevel + 0.025) {
     const [fx, fz] = worldAtShore(land, 39 + (i % 4), basin.a);
     bx = fx; bz = fz; by = land.height(fx, fz);
    }
    const len = lerp(0.015, 0.024, rng());
    const sup = groundSupportHeight(land, bx, bz, Math.max(0.03, len * 1.4));
    pushAgent({
     speciesId: 'marsh-periwinkle', guild: 'marshPeriwinkles', commonName: 'Saltmarsh Periwinkle', scientific: 'Littoraria irrorata',
     rank: (i + 0.3) / Math.max(1, nPeri), len, width: len * 0.68, height: len * 0.78,
     color: [0.52, 0.48, 0.42], accent: [0.70, 0.64, 0.56],
     x: bx, y: sup + Math.max(0.007, len * 0.48), z: bz, bedY: sup,
     state: 'grazing', stateLabel: 'grazing algal film along swale rim',
    });
   }
   for(const profile of hunterSpecies){
    const juvenile=rng()<.34;
    const patch=seagrass[Math.floor(rng()*seagrass.length)];
    const nurseryD=patch?.d??-9;
    const along=juvenile && patch ? patch.a : lerp(aStart+3,aEnd-3,rng());
    let d=patrolDistance(profile,land.climate?.dayOfYear??155,this.ecology?.tide?.tideHeightM??0,nurseryD,juvenile);
    let [x,z]=worldAtShore(land,d,along);
    while(land.height(x,z)>seaLevel-.36 && d>-45){
     d-=2;
     [x,z]=worldAtShore(land,d,along);
    }
    const bed=land.height(x,z);
    const [min,max]=profile.scaleRangeCm;
    const len=lerp(min,max,rng())*.01;
    const y=bed+(profile.id==='spotted-seatrout' ? .48*(seaLevel-bed) : len*profile.height);
    pushAgent({
     speciesId:profile.id,guild:profile.guild,commonName:profile.commonName,scientific:profile.scientific,
     rank:.15+.7*rng(),len,width:len*profile.width,height:len*profile.height,
     color:profile.color,accent:profile.accent,x,y,z,bedY:bed,homeAlong:along,homeD:nurseryD,
     patrolSign:rng()<.5?-1:1,lifeStage:juvenile?'juvenile':'adult'
    });
   }
   const saved=this.archive.get(secKey);
   const sector=this.sectorRecords.get(secKey);
   const roster=(group,seed)=>returnSites(this,land,secKey,saved,group,swaleWater(this),seed);
   if(this.habitatTravel&&this.ecology?.origins&&this.ecology.barrierWildlife){
    // Preserve the roster when loading an older active shoreline. A
    // missing survey runs on the first return, as for an unseen stretch.
    for(const [group,survey,step,salt] of [['blueberryBees',blueberryBeeSites,stepFlowerBees,1301],
     ['miningBees',miningBeeSites,stepFlowerBees,1553],['duneWings',duneWingSites,stepDuneWings,1987]]){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     const field=edgeField(this,land);
     sector[group]=returnSites(this,land,secKey,saved,group,field.seaLevel)??
      survey(field,worldAtShore,aMid,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt)));
     step(sector[group],0,field);
    }
    const along=alongWorld(land,0,0);
    for(const [group,survey,step,salt] of [['isopods',isopodSites,stepIsopods,1511],['earwigs',earwigSites,stepEarwigs,1607],['roveBeetles',roveSites,stepRoves,1699]]){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     sector[group]=returnSites(this,land,secKey,saved,group,seaLevel)??
      survey(land,aStart+along,aEnd+along,wrackCenter,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt)));
     step(sector[group],0,{...edgeField(this,land),seaLevel,sectors:this.sectorRecords});
    }
    for(const [group,visitor,salt] of strandVisitors){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     sector[group]=returnSites(this,land,secKey,saved,group,seaLevel)??
      visitor.sites(land,aStart+along,aEnd+along,wrackCenter,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt)));
     visitor.step(sector[group],0,strandField(this,{...edgeField(this,land),seaLevel}));
    }
    if(!saved||saved.sandWasps||saved.awaySince!=null){
     const field={...edgeField(this,land),prey:this.agents};
     sector.sandWasps=returnSites(this,land,secKey,saved,'sandWasps',field.seaLevel)??
      sandWaspSites(field,worldAtShore,wrackDAt,aMid,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1277)));
     stepSandWasps(sector.sandWasps,0,field);
    }
    if(!saved||saved.teal||saved.awaySince!=null){
     sector.teal=roster('teal')??tealSites(swales,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1489)));
     stepTeal(sector.teal,0,edgeField(this,land));
    }
    if(!saved||saved.treefrogs||saved.awaySince!=null){
     sector.treefrogs=roster('treefrogs')??treefrogSites(gnatClouds,swales,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1337)));
     stepTreefrogs(sector.treefrogs,0,{...edgeField(this,land),prey:this.agents});
    }
    if(!saved||saved.pondhawks||saved.awaySince!=null){
     sector.pondhawks=returnSites(this,land,secKey,saved,'pondhawks',swaleWater(this))??
      pondhawkSites(gnatClouds,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1217)),secKey);
     stepPondhawks(sector.pondhawks,0,{...edgeField(this,land),prey:this.agents});
    }
    if(!saved||saved.striders||saved.awaySince!=null){
     sector.striders=returnSites(this,land,secKey,saved,'striders',swaleWater(this))??
      surfaceSites(swales,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1193)),secKey);
     stepStriders(sector.striders,0,{land,ecology:this.ecology,time:this.time,bioHours:this.bioHours,seaLevel:swaleWater(this)});
    }
    for(const [group,sites,salt] of [['backswimmers',backswimmerSites,1697],['pondHunters',pondHunterSites,2089]]){
     if(saved&&!saved[group]&&saved.awaySince==null)continue;
     sector[group]=returnSites(this,land,secKey,saved,group,swaleWater(this))??
      sites(swales,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt)),secKey);
     stepRowers(sector[group],0,{land,ecology:this.ecology,time:this.time,bioHours:this.bioHours,seaLevel:swaleWater(this)});
    }
    sector.raccoons=saved?.raccoons?returnSites(this,land,secKey,saved,'raccoons',swaleWater(this),null,rangeHistory):
     seedRaccoons(land,worldAtShore,aMid,secKey,this.ecology.seed);
    for(const a of sector.raccoons)if(!a.stride)driveWalker(a,0,{land});
   }
   sector.duneSites=roster('duneSites',()=>seedDuneSites(land,worldAtShore,aMid,
    makeRng(sectorHash(this.seed,land.seed,sectorIdx,941)),this.habitatTravel?this.marshCrowns:null));
   if(this.ecology?.groundNest){
    sector.sweatBees=roster('sweatBees',()=>seedSweatBees(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1157)),this.marshCrowns));
    sector.sweatBees.forEach((a,i)=>{a.id??=secKey+'/'+a.kind+'/'+i;});
    sector.buckeyes=roster('buckeyes',()=>seedBuckeyes(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1163)),this.marshCrowns));
    sector.buckeyes.forEach((a,i)=>{a.id??=secKey+'/'+a.kind+'/'+i;});
    const survey={land,ecology:this.ecology,foodSector:secKey,seaLevel,bioHours:this.bioHours,
     plantAssets:this.marshAssets,placedPlants:this.marshPlaced,marshStand:this.marshStand,
     time:this.time,windSpeed:land.climate?.prevailingWindSpeed??0};
    stepSweatBees(sector.sweatBees,0,survey,!saved?.sweatBees||saved.awaySince!=null);
    stepBuckeyes(sector.buckeyes,0,survey,!saved?.buckeyes||saved.awaySince!=null);
   }
   if(this.ecology?.insects?.['beach-darkling-beetle']){
    const along=alongWorld(land,0,0);
    sector.darklings=roster('darklings',()=>seedDarklings(land,aStart+along,aEnd+along,wrackCenter,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1181))));
    sector.darklings.forEach((a,i)=>{a.id??=secKey+'/'+a.kind+'/'+i;});
    stepDarklings(sector.darklings,0,{land,ecology:this.ecology,seaLevel,bioHours:this.bioHours,time:this.time});
   }
   if(this.ecology?.insects?.['seaside-grasshopper']){
    const sample=(salt,id)=>seedGrasshoppers(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,salt)),id);
    const winged=()=>this.ecology.insects[birdHopper]?sample(1201,birdHopper):[];
    sector.grasshoppers=roster('grasshoppers',()=>[...sample(1137),...winged()]);
    // Extend earlier surveys without shifting a saved animal's identity.
    if(saved?.grasshoppers&&!sector.grasshoppers.some(a=>a.kind===birdHopper))
     sector.grasshoppers=sector.grasshoppers.concat(winged());
    sector.grasshoppers.forEach((a,i)=>{a.id??=secKey+'/'+a.kind+'/'+i;});
    stepGrasshoppers(sector.grasshoppers,0,{land,ecology:this.ecology,foodSector:secKey,seaLevel,bioHours:this.bioHours,
     plantSites:this.marshCrowns,plantAssets:this.marshAssets,placedPlants:this.marshPlaced,marshStand:this.marshStand,
     time:this.time,windSpeed:land.climate?.prevailingWindSpeed??0},!saved?.grasshoppers);
   }
   if(this.ecology?.migration?.['gulf-menhaden']){
    const passage=this.ecology.migration['gulf-menhaden'];
    const sameVisit=saved?.menhaden?.[0]?.visit===passage.visits;
    sector.menhaden=roster('menhaden',sameVisit?null:()=>seedMenhaden(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1171)),passage));
    for(const [i,v] of sector.menhaden.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(v.presence==null||!v.fishSpine){
      syncVisitorPresence(v,this.ecology,0);
      surveyMenhaden(v,{land,ecology:this.ecology,time:this.time,seaLevel});
     }
    }
   }
   if(this.ecology?.migration?.['striped-mullet']){
    sector.mullet=roster('mullet',()=>seedMullet(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1153))));
    for(const [i,v] of sector.mullet.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(v.presence==null||saved?.awaySince!=null&&!saved.mullet?.[i]?.pocket){
      syncVisitorPresence(v,this.ecology,0);
      surveyMullet(v,{land,ecology:this.ecology,time:this.time,seaLevel});
     }
    }
   }
   const pursuit=this.ecology?.migration?.bluefish;
   if(this.habitatTravel&&pursuit&&(!saved||saved.bluefish||saved.awaySince!=null)){
    const current=saved?.bluefish?.[0]?.visit===pursuit.visits;
    sector.bluefish=roster('bluefish',current?null:()=>seedBluefish(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1531)),pursuit));
    const fresh=[];
    for(const [i,v] of sector.bluefish.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(v.presence==null||saved?.awaySince!=null){
      syncVisitorPresence(v,this.ecology,0);
      fresh.push(v);
     }
    }
    if(fresh.length)surveyBluefish(fresh,{land,time:this.time,seaLevel});
   }
   const flatPassage=this.ecology?.migration?.['gulf-flounder'];
   if(this.habitatTravel&&flatPassage&&(!saved||saved.gulfFlounders||saved.awaySince!=null)){
    const current=saved?.gulfFlounders?.[0]?.visit===flatPassage.visits;
    sector.gulfFlounders=roster('gulfFlounders',current?null:()=>seedFlatfish(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1319))));
    for(const [i,v] of sector.gulfFlounders.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(!v.fishSpine)restOnBed(v,land,seaLevel);
     if(v.presence==null||saved?.awaySince!=null)syncVisitorPresence(v,this.ecology,0);
    }
   }
   const spotPassage=this.ecology?.migration?.spot;
   if(this.habitatTravel&&spotPassage&&(!saved||saved.spots||saved.awaySince!=null)){
    const sameVisit=saved?.spots?.[0]?.visit===spotPassage.visits;
    sector.spots=roster('spots',sameVisit?null:()=>seedSpot(land,worldAtShore,aMid,
     makeRng(sectorHash(this.seed,land.seed,sectorIdx,1187)),spotPassage,seagrass));
    const fresh=[];
    for(const [i,v] of sector.spots.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(v.presence==null||saved?.awaySince!=null&&!saved.spots?.[i]?.pocket){
      syncVisitorPresence(v,this.ecology,0);
      fresh.push(v);
     }
    }
    if(fresh.length)surveySpot(fresh,{land,time:this.time,seaLevel});
   }
   if(this.ecology?.migration?.['atlantic-croaker']){
    sector.croakers=roster('croakers',()=>seedCroakers(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1141)),seagrass));
    for(const [i,v] of sector.croakers.entries()){
     v.id??=secKey+'/'+v.speciesId+'/'+i;
     if(v.presence==null)syncVisitorPresence(v,this.ecology,0);
    }
   }
   sector.callSites=roster('callSites',()=>seedCallSites(land,worldAtShore,aMid,swales,makeRng(sectorHash(this.seed,land.seed,sectorIdx,822))));
   if(this.habitatTravel&&this.ecology?.origins&&this.ecology.barrierWildlife){
    const field={...edgeField(this,land),sector};
    // An active save describes the exact roster in view. New surveys
    // may enter an older world once the sector has been away.
    const survey=!saved||saved.awaySince!=null;
    if(survey||saved.anoles){
     sector.anoles=returnSites(this,land,secKey,saved,'anoles',field.seaLevel)??
      anoleSites(field,worldAtShore,aMid,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1201)));
     stepAnoles(sector.anoles,0,field);
    }
    if(survey||saved.mockingbirds||saved.warblers){
     sector.windfalls=structuredClone(saved?.windfalls??[]);
     sector.mockingbirds=returnSites(this,land,secKey,saved,'mockingbirds',field.seaLevel)??
      (survey?woodlandSites(field,worldAtShore,aMid,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1213))):[]);
     if(survey||saved.warblers)sector.warblers=returnSites(this,land,secKey,saved,'warblers',field.seaLevel)??
      warblerSites(field,worldAtShore,aMid,secKey,makeRng(sectorHash(this.seed,land.seed,sectorIdx,1259)));
     stepSongbirds(sector.mockingbirds,0,field,sector.warblers);
    }
   }
   // A freshly streamed survey can precede the first decision tick.
   // Evaluate daylight and population eligibility without advancing time.
   if(this.habitatTravel&&this.ecology?.dunes&&!saved)stepDuneSites(sector.duneSites,0,{
    land,ecology:this.ecology,foodSector:secKey,seaLevel:land.climate?.seaLevelOffset??0,
    habitatTravel:true,drivenSpines:true,time:this.time,bioHours:this.bioHours,windSpeed:0
   },sector.callSites);
   if(this.ecology?.origins)openRaftHabitat(sector,{land,ecology:this.ecology,time:this.time,seaLevel,worldAtShoreFn:worldAtShore},saved);
   sector.visitors=roster('visitors',()=>seedVisitors(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,727)),seagrass));
   sector.mackerel=roster('mackerel',()=>seedMackerel(land,worldAtShore,aMid,makeRng(sectorHash(this.seed,land.seed,sectorIdx,765))));
   if(this.spectralWildlife)sector.squid=this.squidSchoolAt(sectorIdx,land);
   if(this.habitatTravel&&saved&&rememberConfined(sector).length)sector.hasConfinedSites=true;
   finishSector();
   return true;
  }

  step(dtSec, land = this.land, wind = null, sea = null, ecology = null, physics = null, weather = null) {
   if (!land) return;
   this.marshStand=physics?.stand;
   const sandTerrain = physics?.sandTerrain || null;
   let activeLand = land;
   if (sandTerrain) {
    if (this._proxyBase !== land || this._proxySand !== sandTerrain) {
     this._proxyBase = land;
     this._proxySand = sandTerrain;
     this._proxyLand = resolveEffectiveLand(land, physics);
    }
    activeLand = this._proxyLand;
   }
   if(this.habitatTravel&&physics)bindBarriers(activeLand,physics);
   const shellField=this.subtidalLife&&shellObstacles(this.sectorRecords);
   const obstacles=this.habitatTravel&&barriers(activeLand)||shellField;
   this.land = activeLand;
   if (!this.agents.length && !this.loadedSectors.size && !this.archive.size && !this.carcasses.length && !this.time) this.spawn(activeLand,ecology);
   // A scheduled decision covers all of its completed fixed steps. The
   // unscheduled preview still limits a single update after a long frame.
   const stride=physics?.islandClock?.wildlifeStride??0;
   const dt = clamp(dtSec || 0, 0, Math.max(.08,stride/120));
   this.ecology=ecology;
   this.swaleLevel=sea?.seaLevel;
   const recoils=dt>0&&this.hasRecoil&&separateRecoil(this);
   const elapsedHours=ecology ? Math.max(0,ecology.ecoHours-this.bioHours) : dt*.08;
   const seaLevel = sea?.seaLevel ?? activeLand.climate?.seaLevelOffset ?? 0;
   const nocturnal=this.sketchWildlife&&this.smallBedWildlife&&land.barrierRunup;
   const night=nocturnal?darkness(activeLand.climate,weather):0;
   const films=this._films??=new Map();
   films.clear();
   const water={land:activeLand,sea,seaLevel,physics,shellField};
   if(dt>0&&sea&&(this.articulatedWorms||this.articulatedBirds||this.subtidalLife||this.marineCarrion||ecology?.origins))
    water.exchange=new WaterExchange(water,dt,physics?.pendingWater);
   advanceRemains(this,dt,elapsedHours,seaLevel,nocturnal?night:undefined,water);
   this.bioHours+=elapsedHours;
   if(this.nestCare&&dt>0&&elapsedHours>0)for(const rec of this.sectorRecords.values()){
    for(const site of rec.nurseries??[])attendClutch(site,elapsedHours,ecology);
   }
   this.syncCalendar(activeLand);
   if(this.speciesCare)for(const rec of this.sectorRecords.values()){
    for(const site of rec.nurseries??[])if(site.care)rotateCare(site,activeLand.climate);
   }
   this.time += dt;
   const t = this.time;
   const climate = activeLand.climate;
   const windSpd = wind?.speed ?? climate?.prevailingWindSpeed ?? 4.2;
   const windX = wind?.x ?? (-INLAND_DIR_X * windSpd * 0.7);
   const windZ = wind?.z ?? (-INLAND_DIR_Z * windSpd * 0.7);

   const perception=physics?.islandClock?.perception;
   this.stimuli.perception=perception;
   this.stimuli.land=activeLand;
   this.stimuli.sharedDefence=!!this.habitatTravel;
   this.stimuli.step(dt,t);
   this.stimuli.harvestWorld(activeLand, sea, physics, this.placedLinks, dt);

   const wildlife=physics?.islandClock?.wildlife;
   this.stimuli.wildlife=wildlife;
   const activities=wildlife?.activities(climate,wind,weather);
   // Emergence reads the opening ledger. Hundreds of neighbours share a
   // stock, but each meal later in the step must see the previous debit.
   const opening=this._openingStock??=new Map();
   for(const sectors of opening.values())sectors.clear();
   const openingStock=(source,key)=>{
    let sectors=opening.get(source);
    if(!sectors)opening.set(source,sectors=new Map());
    const cached=sectors.get(key);
    if(cached!==undefined)return cached;
    const amount=ecology.foodAt(source,key);
    sectors.set(key,amount);
    return amount;
   };
   const guildFraction = this._guildFraction ??= new Map();
   const guildActivity = this._guildActivity ??= new Map();
   guildFraction.clear();
   guildActivity.clear();
   if (ecology) {
    const activityForcing=activityClimate(climate,wind,weather);
    const roster=land.barrierRunup?REGIONAL_FAUNA:FAUNA_SPECIES;
    for (const species of roster) {
     const guild = species.guild;
     if (!guildFraction.has(guild)) {
      // A resting shell, burrow occupant or stem grazer still has weight.
      // Let the physical refuges account for concealment. Activity must
      // never freeze a crab on a support that can break under it.
      const housed=this.smallBedWildlife&&guild==='hermitCrabs';
      const bank=this.habitatTravel&&ecology.origins&&ecology.barrierWildlife&&
       (guild==='kelpFlies'||this.smallBedWildlife&&guild==='fiddlerCrabs');
      const act=housed?hermitActivity(climate):activities?.[guild]??ecology.activity(guild,climate,wind,weather,activityForcing);
      const tgt = ecology.targetCount(guild, 100, climate, wind, weather,housed||bank?1:act);
      guildFraction.set(guild, clamp(tgt / 100, isResidentFish(guild)||isMollusk(guild)||guild==='seagrassShrimp'||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='hermitCrabs'||guild==='fiddlerCrabs'||guild==='swimmingCrabs'||guild==='moleCrabs'||guild==='baitfish'||ecology.hunterBudgets?.[guild]||ecology.seabirdBudgets?.[guild]?0:.05, 1.0));
      guildActivity.set(guild,act);
     }
    }
   }

   // Zero-allocation sector-bucketed spatial lists for O(1) per-agent neighbor lookups across 240+ m coastlines
   const kinds = ['drifters','forageFish','hoppers', 'moleCrabs', 'ghostCrabs', 'fiddlers', 'swimmingCrabs', 'scallops', 'birds', 'raysAndSharks', 'predatorsSea', 'fishSurface', 'shrimp', 'snails', 'dunePrey', 'dunePredators'];
   if(this.sketchWildlife)kinds.push('sketchPrey','silhouettes','smallSilhouettes');
   if(this.smallBedWildlife)kinds.push('bedPrey','spawners');
   if (!this._buckets) {
    this._buckets = {};
    this._flat = {};
    this._nearBySector = {};
    for (const k of kinds) {
     this._buckets[k] = new Map();
     this._flat[k] = [];
     this._nearBySector[k] = new Map();
    }
    this._baitPodLists = new Map();
   }
   if (!this._nearBySector) {
    this._nearBySector = {};
    for (const k of kinds) this._nearBySector[k] = new Map();
   }
   for (const k of kinds) {
    if (!this._buckets[k]) {
     this._buckets[k] = new Map();
     this._flat[k] = [];
     this._nearBySector[k] = new Map();
    }
    for (const arr of this._buckets[k].values()) arr.length = 0;
    for (const arr of this._nearBySector[k].values()) arr.length = 0;
    this._flat[k].length = 0;
   }
   for (const arr of this._baitPodLists.values()) arr.length = 0;

   const pushBucket = (kind, secKey, agent) => {
    const m = this._buckets[kind];
    let list = m.get(secKey);
    if (!list) { list = []; m.set(secKey, list); }
    list.push(agent);
    this._flat[kind].push(agent);
   };

   const maxWaveMargin = sea ? Math.max(0.28, (sea.speed || 0) * 0.08) : 0;
   const checkFishSurface = (a) => ((seaLevel - maxWaveMargin) - a.y < 0.78) ? (waterHeightAt(sea, activeLand, a.x, a.z) - a.y < 0.75) : false;

   const fishNeighborhood = this.fishNeighborhood ??= new FishNeighborhood();
   fishNeighborhood.clear();
   for (const pl of this.placedLinks) {
    if (pl.alive === false) continue;
    const pKey = 'placed';
    if (pl.sectorIdx === undefined) {
     pl.sectorIdx = Math.floor(alongFromWorld(pl.x, pl.z) / FAUNA_SECTOR_M);
     pl.band = activeLand.shoreDistance(pl.x, pl.z) > 170 ? 'bay' : 'gulf';
    }
    if (!pl.sectorKey) pl.sectorKey = `${pl.band}:${pl.sectorIdx}`;
    const sp = pl.speciesId;
    if(this.sketchWildlife)pushBucket('silhouettes',pKey,pl);
    if (sp === 'baitfish') fishNeighborhood.add(pl);
    if (sp === 'ghost-crab') pushBucket('ghostCrabs', pKey, pl);
    else if (sp === 'fiddler-crab') pushBucket('fiddlers', pKey, pl);
    else if (sp === 'blue-crab' || sp === 'speckled-crab') { pushBucket('swimmingCrabs', pKey, pl); pushBucket('predatorsSea', pKey, pl); }
    else if (sp === 'bay-scallop') pushBucket('scallops', pKey, pl);
    else if (sp === 'sanderling' || sp === 'laughing-gull' || sp === 'royal-tern') pushBucket('birds', pKey, pl);
    else if (sp === 'atlantic-stingray' || sp === 'bonnethead-shark') { pushBucket('raysAndSharks', pKey, pl); pushBucket('predatorsSea', pKey, pl); }
    else if (!!predators[sp] || sp === 'pompano' || sp === 'pinfish') pushBucket('predatorsSea', pKey, pl);
    else if (sp === 'beach-hopper') { pushBucket('hoppers', pKey, pl); pushBucket('dunePrey', pKey, pl); }
    else if (sp === 'mole-crab') pushBucket('moleCrabs', pKey, pl);
    else if (sp === 'kelp-fly' || sp === shoreFly.id || sp === 'sand-gnat' || sp === 'tiger-beetle') pushBucket('dunePrey', pKey, pl);
    else if (sp === 'racerunner') pushBucket('dunePredators', pKey, pl);
    else if (sp === 'hermit-crab' || sp === 'marsh-periwinkle' || sp === 'coquina-clam') pushBucket('snails', pKey, pl);
    else if (sp === 'grass-shrimp'||sp===arrowShrimp.id) pushBucket('shrimp', pKey, pl);
   }

   const weak=this._weak??=[];
   weak.length=0;
   const bedCounts=this._bedCounts??=new Map();
   bedCounts.clear();
   const secSpeciesCounts = this._secSpeciesCounts ??= new Map();
   // Keep the start-of-step birth limit even if prey die during this tick.
   // Reuse the species maps and drop old sector keys as the coast streams.
   for (const counts of secSpeciesCounts.values()) counts.clear();
   for (let i = 0; i < this.agents.length; i++) {
    const a = this.agents[i];
    if (a.alive === false) continue;
    const feedingIndex=Math.floor(alongFromWorld(a.x,a.z)/FAUNA_SECTOR_M);
    if(a.bedAnimal||a.vault)moveBedResident(a,this,feedingIndex,activeLand);
    const sk = a.sectorKey || `${a.band || 'gulf'}:${a.sectorIdx || 0}`;
    if (!a.sectorKey) a.sectorKey = sk;
    // Establish prey locations before any animal gets its turn to hunt.
    a.foodSector=feedingIndex===a.sectorIdx?sk:(a.band||'gulf')+':'+feedingIndex;
    if(a.vault){
     if(this.sketchWildlife&&!a.vault.empty)pushBucket('silhouettes',a.foodSector,a);
     continue;
    }
    if(a.decomposer){
     lightResponse(a,localActivity(a,night,this),dt);
     if(a.matKey)films.set(a.matKey,a.nightGrowth);
     if(this.sketchWildlife&&a.emerged&&!a.sessile)pushBucket(a.len>.2?'silhouettes':'smallSilhouettes',a.foodSector,a);
     if(a.emerged&&!a.sessile&&!a.jet&&!a.stride&&!a.spine)driveWalker(a,0,{land:activeLand});
     if(night&&a.handMemory&&dt>0)watchHandler(a,this.stimuli,seaLevel);
     continue;
    }
    countBedGrazer(bedCounts,a);
    if(a.guild==='pinfish'||a.guild==='seagrassShrimp'||a.guild==='swimmingCrabs'||a.guild==='bayScallops'||a.speciesId===bayHermit.id){
     const wave=ecology?.meadowCover<1 && sea?.coastal?.land ? sea.coastalAttenuation?.(a.x,a.z)?.waveFactor : undefined;
     a.bedCanopy=ecology?.canopyAt?.(a.foodSector,a.bedY,alongFromWorld(a.x,a.z),wave);
    }
    let counts = secSpeciesCounts.get(a.speciesId);
    if (!counts) secSpeciesCounts.set(a.speciesId, counts = new Map());
    counts.set(sk, (counts.get(sk) || 0) + 1);

    // These surveys already drew occupied sites from local stock.
    // Applying the regional quota again would freeze real occupants
    // and hide their bodies. Depleted local stock still retires them.
    let frac = a.sampledOccupancy ? 1 : guildFraction.get(a.guild) ?? 1.0;
    if(this.sketchWildlife&&shoreSketchById.has(a.speciesId)&&ecology){
     frac=clamp(((openingStock(a.guild,sk)??0)-.02)/.49,0,1);
    }
    if(barrierTraits[a.speciesId] && ecology){
     const stock=openingStock(a.guild,sk)??0;
     if(waders[a.guild]&&ecology.seabirdBudgets?.[a.guild]){
      // Activity changes what a resident does. A resting partner still
      // occupies its territory and can attend the nest.
      frac=waderOccupancy(stock);
     }else{
      const day=climate.dayOfYear;
      const winter=a.guild==='wilsonsPlovers'&&(day<65||day>285);
      frac=winter?0:Math.min(frac,Math.max(0,(stock-.02)/.49));
     }
    }
    // Migrants leave actual vacancies. Fill the occupied slots in order so
    // a lone returning bird is not hidden behind a departed flockmate.
    const slots = a.guild==='shorebirds' && this.sectorRecords.get(sk)?.habitat?.get(a.speciesId)?.length;
    const rank = slots ? (counts.get(sk)-.7)/slots : a.rank;
    if(a.carried&&this.handSectors)continue;
    a.emerged = rank <= frac;
    if((isResidentFish(a.guild)||isMollusk(a.guild)||a.guild==='seagrassShrimp'||a.guild==='beachHoppers'||a.guild==='ghostCrabs'||a.guild==='hermitCrabs'||a.guild==='fiddlerCrabs'||a.guild==='swimmingCrabs'||a.guild==='moleCrabs'||a.guild==='baitfish'||
       a.guild==='kelpFlies'&&this.habitatTravel&&ecology?.origins&&ecology.barrierWildlife||ecology?.hunterBudgets?.[a.guild]||ecology?.seabirdBudgets?.[a.guild]) && ecology?.foodAt && !a.isPlaced){
     a.emerged=a.emerged && frac>0 && openingStock(a.guild==='swimmingCrabs'?a.speciesId:a.guild,a.foodSector)>.02;
    }
    if(a.handMemory&&dt>0)watchHandler(a,this.stimuli,seaLevel);
    if(a.releaseAlarm||a.handMemory?.watchUntil>t)a.emerged=true;
    a.activity = guildActivity.get(a.guild) ?? 1.0;
    if (!a.emerged) continue;
    if(night&&failing(a))weak.push(a);
    const sp = a.speciesId;
    if(a.bedAnimal&&bedPrey.has(a.guild))pushBucket('bedPrey',sk,a);
    if(a.walk&&a.lifeStage==='adult')pushBucket('spawners',sk,a);
    if(this.sketchWildlife){
     const large=a.wingSpan||a.bipedRig||Math.max(a.len,a.width,a.height)*(a.sizeScale??1)>.2;
     if(large||!a.sessile)pushBucket(large?'silhouettes':'smallSilhouettes',a.foodSector,a);
     const sketch=shoreSketchById.get(sp);
     if(sketch){
      pushBucket('sketchPrey',sk,a);
      if(sketch.swims&&checkFishSurface(a))pushBucket('fishSurface',a.foodSector,a);
     }
    }
    if (sp === 'beach-hopper') { pushBucket('hoppers', sk, a); pushBucket('dunePrey', sk, a); }
    else if (sp === 'mole-crab') pushBucket('moleCrabs', sk, a);
    else if (sp === 'ghost-crab') pushBucket('ghostCrabs', sk, a);
    else if (a.guild === 'fiddlerCrabs') pushBucket('fiddlers', sk, a);
    else if (sp === 'blue-crab' || sp === 'speckled-crab') { pushBucket('swimmingCrabs', sk, a); pushBucket('predatorsSea', sk, a); }
    else if (sp === 'bay-scallop') pushBucket('scallops', sk, a);
    else if (sp === 'sanderling' || sp === 'laughing-gull' || sp === 'royal-tern') pushBucket('birds', sk, a);
    else if (sp === 'atlantic-stingray' || sp === 'bonnethead-shark') { pushBucket('raysAndSharks', sk, a); pushBucket('predatorsSea', sk, a); }
    else if (sp === 'baitfish' || !!predators[sp] || sp === 'pompano' || sp === 'pinfish' || sp === 'killifish') {
     if (sp === 'baitfish') {
      fishNeighborhood.add(a);
      const pk = a.podObj?.key ?? a.podId ?? 0;
      let pl = this._baitPodLists.get(pk);
      if (!pl) { pl = []; this._baitPodLists.set(pk, pl); }
      pl.push(a);
     }
     if (sp==='baitfish'||sp==='pinfish'||sp==='pompano') pushBucket('forageFish',sk,a);
     if (predators[sp] || sp === 'pompano' || sp === 'pinfish') pushBucket('predatorsSea', sk, a);
     if (checkFishSurface(a)) pushBucket('fishSurface', sk, a);
    } else if (sp === 'grass-shrimp'||sp===arrowShrimp.id) {
     pushBucket('shrimp', sk, a);
     if (checkFishSurface(a)) pushBucket('fishSurface', sk, a);
    } else if (sp === 'coquina-clam' || a.guild === 'hermitCrabs' || sp === 'marsh-periwinkle') {
     pushBucket('snails', sk, a);
    } else if (sp === 'kelp-fly' || sp === shoreFly.id || sp === 'sand-gnat' || sp === 'tiger-beetle') {
     pushBucket('dunePrey', sk, a);
    } else if (sp === 'racerunner') {
     pushBucket('dunePredators', ecology?.origins?a.foodSector:sk, a);
    }
   }

   // Insert reachable insects before building the sector prey lists.
   const shelters=this.habitatTravel&&this.sketchWildlife?(this._shelters??=new Shelters()):null;
   if(shelters){
    shelters.begin(this,activeLand,seaLevel,physics?.shelterEdits??activeShelterChanges(this,physics?.shore?.props,activeLand,sandTerrain));
    shelters.ecology=ecology;
   }
   const insectCtx={sectors:this.sectorRecords,physics,windX,windZ,placedPlants:this.marshPlaced,marshStand:this.marshStand,plantSites:this.marshCrowns,plantAssets:this.marshAssets,habitatTravel:this.habitatTravel,drivenSpines:this.habitatTravel,shelters,wildlife,windSpeed:windSpd,land:activeLand,ecology,seaLevel,time:t,stimuli:this.stimuli,bioHours:this.bioHours};
   const confinedSites=[];
   for(const [key,sector] of this.sectorRecords){
    if(sector.hasConfinedSites||obstacles)rememberConfined(sector,obstacles,confinedSites);
    // Use the same start-of-step positions as the resident predator lists.
    // The passage budget already pays for these hunters, so never add them
    // to the resident population or charge another meal.
    for(const group of [sector.visitors,sector.mackerel,sector.squid,sector.bluefish,sector.gulfFlounders,sector.spots,sector.croakers,sector.mullet,sector.menhaden]){
     if(!group)continue;
     for(let i=0;i<group.length;i++){
      const v=group[i],sk='gulf:'+Math.floor(alongFromWorld(v.x,v.z)/FAUNA_SECTOR_M);
      if(v.carried)continue;
      v.id??=key+'/'+v.speciesId+'/'+i;
      if(v.presence==null)syncVisitorPresence(v,ecology,0);
      if(this.habitatTravel&&!visitorPresent(v,ecology))continue;
      if(v.handMemory&&dt>0)watchHandler(v,this.stimuli,seaLevel);
      if(v.speciesId==='striped-mullet'||v.speciesId==='gulf-menhaden'){
       if(this.sketchWildlife)pushBucket('silhouettes',sk,v);
      }else if(v.speciesId==='bluefish'||v.speciesId==='gulf-flounder'||v.speciesId==='spot'||v.speciesId==='atlantic-croaker'||v.speciesId==='cownose-ray'||v.speciesId==='spanish-mackerel'||v.speciesId==='brief-squid'){
       if(!(ecology?.migration?.[v.speciesId]?.mass>0) || !this.habitatTravel&&!(v.visibility*v.presence>.15))continue;
       if(this.sketchWildlife)pushBucket('silhouettes',sk,v);
       pushBucket(v.speciesId==='cownose-ray'?'raysAndSharks':'predatorsSea',sk,v);
      }else pushBucket('drifters',sk,v);
     }
    }
    if(sector.mockingbirds?.length||sector.warblers?.length||sector.windfalls?.length)
     stepSongbirds(sector.mockingbirds??[],dt,{...insectCtx,weather,sector,sea,exchange:water.exchange},sector.warblers);
    if(sector.anoles?.length)stepAnoles(sector.anoles,dt,{...insectCtx,weather,sector});
    if(sector.blueberryBees||sector.miningBees||sector.duneWings){
     const field={...insectCtx,sea,seaLevel:swaleWater(this),elapsedHours,exchange:water.exchange};
     if(sector.duneWings)stepDuneWings(sector.duneWings,dt,field);
     if(sector.blueberryBees)stepFlowerBees(sector.blueberryBees,dt,field);
     if(sector.miningBees)stepFlowerBees(sector.miningBees,dt,field);
    }
    if(sector.earwigs?.length)stepEarwigs(sector.earwigs,dt,{...insectCtx,elapsedHours});
    if(sector.roveBeetles?.length)stepRoves(sector.roveBeetles,dt,{...insectCtx,elapsedHours});
    for(const [group,visitor] of strandVisitors)if(sector[group]?.length)
     visitor.step(sector[group],dt,strandField(this,{...insectCtx,elapsedHours}));
    if(sector.isopods?.length){
     stepIsopods(sector.isopods,dt,insectCtx);
     for(const a of sector.isopods)if(a.present&&a.alive!==false&&!a.carried&&a.y-a.bed<a.size){
      pushBucket('hoppers',a.foodSector,a);
      pushBucket('dunePrey',a.foodSector,a);
     }
    }
    if(sector.sandWasps?.length)stepSandWasps(sector.sandWasps,dt,{...insectCtx,sea,seaLevel:swaleWater(this),
     elapsedHours,exchange:water.exchange,prey:this._flat.dunePrey});
    if(sector.pendingVisits)reopenVisits(sector,insectCtx);
    if(sector.coffeeSnails||sector.marshIsopods)stepBank(sector,dt,{...insectCtx,sea,seaLevel:swaleWater(this),exchange:water.exchange});
    if(sector.pinks?.length||sector.scaup?.length||sector.redheads?.length||sector.sardines?.length){
     const field={...insectCtx,sea,seaLevel:swaleWater(this),waterHeightAtFn:sea?.height?waterHeightAt:undefined,
      exchange:water.exchange,shellField,predatorsSea:this._flat.predatorsSea};
     if(sector.pinks){
      for(const a of sector.pinks)if(a.present&&a.alive!==false&&!a.carried)pushBucket('shrimp',key,a);
      stepBottomSites(sector.pinks,dt,field);
     }
     if(sector.scaup)stepBottomSites(sector.scaup,dt,field);
     if(sector.sardines)stepBottomSites(sector.sardines,dt,field);
     if(sector.redheads)stepBottomSites(sector.redheads,dt,field);
    }
    if(sector.teal?.length)stepTeal(sector.teal,dt,{...insectCtx,sea,seaLevel:swaleWater(this),exchange:water.exchange});
    if(sector.treefrogs?.length)stepTreefrogs(sector.treefrogs,dt,{...insectCtx,sea,seaLevel:swaleWater(this),
     elapsedHours,exchange:water.exchange,prey:this._flat.dunePrey});
    if(sector.pondhawks?.length)stepPondhawks(sector.pondhawks,dt,{...insectCtx,sea,seaLevel:swaleWater(this),
     elapsedHours,exchange:water.exchange,prey:this._flat.dunePrey});
    if(sector.striders)stepStriders(sector.striders,dt,{...insectCtx,sea,seaLevel:swaleWater(this),elapsedHours,exchange:water.exchange});
    for(const sites of [sector.backswimmers,sector.pondHunters])if(sites?.length)stepRowers(sites,dt,{...insectCtx,sea,seaLevel:swaleWater(this),elapsedHours,exchange:water.exchange});
    if(!sector.callSites)continue;
    insectCtx.foodSector=key;
    insectCtx.runners=ecology?.origins?this._buckets.dunePredators.get(key):null;
    if(sector.buckeyes)stepBuckeyes(sector.buckeyes,dt,insectCtx);
    if(sector.sweatBees)stepSweatBees(sector.sweatBees,dt,insectCtx);
    if(sector.darklings){
     stepDarklings(sector.darklings,dt,insectCtx);
     for(const a of sector.darklings)if(a.present&&!a.carried&&a.y-a.bed<a.size)pushBucket('dunePrey',a.foodSector,a);
    }
    if(sector.grasshoppers){
     stepGrasshoppers(sector.grasshoppers,dt,insectCtx);
     for(const a of sector.grasshoppers)if(a.present&&!a.carried&&!a.hop)pushBucket('dunePrey',key,a);
    }
    if(dt>0)stepInsects(sector.callSites,dt,insectCtx);
    if(sector.duneSites)stepDuneSites(sector.duneSites,dt,insectCtx,sector.callSites);
    for(const a of sector.callSites)if(a.present&&!a.carried&&!a.hop&&!a.sheltered&&a.y-a.bed<.09)pushBucket('dunePrey',key,a);
   }
   fishNeighborhood.candidates=wildlife?.candidates(fishNeighborhood);
   fishNeighborhood.prepared=perception?.school(fishNeighborhood.rows,fishNeighborhood.count);

   // Preassemble read-only 3-sector + placed neighborhood arrays ONCE per sector per step (zero per-agent string/copy overhead)
   const sectorMeta = this._sectorMetaScratch ??= new Map();
   sectorMeta.clear();
   for (const rec of this.sectorRecords.values()) {
    sectorMeta.set(`${rec.band}:${rec.sectorIdx}`, {band: rec.band, s: rec.sectorIdx});
   }
   for (const pl of this.placedLinks) {
    if (pl.sectorKey && !sectorMeta.has(pl.sectorKey)) sectorMeta.set(pl.sectorKey, {band: pl.band || 'gulf', s: pl.sectorIdx || 0});
   }
   for (let ki = 0; ki < kinds.length; ki++) {
    const kind = kinds[ki];
    const bMap = this._buckets[kind];
    const nMap = this._nearBySector[kind];
    const pList = bMap.get('placed');
    for (const [sk, info] of sectorMeta) {
     let out = nMap.get(sk);
     if (!out) { out = []; nMap.set(sk, out); }
     else out.length = 0;
     for (let ds = -1; ds <= 1; ds++) {
      const list = bMap.get(`${info.band}:${info.s + ds}`);
      if (list) for (let i = 0; i < list.length; i++) out.push(list[i]);
     }
     if (pList) for (let i = 0; i < pList.length; i++) out.push(pList[i]);
    }
   }

   for (const pod of this.baitPodsMap.values()) {
    if(pod.band==='bay'){
     pod.centerAlong += pod.driftSign * 0.24 * dt;
     if (pod.centerAlong > pod.aEnd - 2) pod.driftSign = -1;
     if (pod.centerAlong < pod.aStart + 2) pod.driftSign = 1;
     pod.centerD=lerp(pod.minD ?? 232, pod.maxD ?? 276, 0.5 + 0.5 * Math.sin(t * 0.08 + pod.id * 2.1));
    }else locateSchool(pod,t);
    if (pod.inSurf) {
     if (!(t < pod.nextSounding) || Math.abs(seaLevel-pod.lastLevel)>.04) {
      pod.lane = surfLane(activeLand,pod.centerAlong,seaLevel,t);
      pod.nextSounding = t+.75;
      pod.lastLevel = seaLevel;
     }
     pod.centerD += (pod.lane-pod.centerD)*(1-Math.exp(-dt*.65));
    }
    const [wx, wz] = worldAtShore(activeLand, pod.centerD, pod.centerAlong);
    pod.worldX = wx;
    pod.worldZ = wz;
   }

   const neighbors = (kind, agent) => {
    const sk = kind==='silhouettes'||kind==='smallSilhouettes'?agent.foodSector??agent.sectorKey:agent.sectorKey??agent.foodSector;
    const nMap = this._nearBySector[kind];
    if (nMap && sk && sectorMeta.has(sk)) {
     const cached = nMap.get(sk);
     if (cached) return cached;
    }
    if (!nMap) return null;
    const out = (this._scratch ??= {})[kind] ??= [];
    out.length = 0;
    const bMap = this._buckets[kind];
    const b = agent.band || 'gulf';
    const s = agent.sectorIdx ?? Math.floor(alongFromWorld(agent.x, agent.z) / FAUNA_SECTOR_M);
    for (let ds = -1; ds <= 1; ds++) {
     const list = bMap.get(`${b}:${s + ds}`);
     if (list) for (let i = 0; i < list.length; i++) out.push(list[i]);
    }
    const pList = bMap.get('placed');
    if (pList) for (let i = 0; i < pList.length; i++) out.push(pList[i]);
    return out;
   };

   const nearList=shelters?(kind,a)=>{
    const list=neighbors(kind,a);
    if(!list?.some(p=>p.refuge?.gap!=null))return list;
    return list.filter(p=>p===a||p.refuge?.gap==null||
     Math.abs(a.x-p.x)<1.5&&Math.abs(a.z-p.z)<1.5&&shelters.canReach(a,p));
   }:neighbors;

   const newBirths = this._newBirths ??= [];
   newBirths.length = 0;
   const spawnJuvenileClone = (parent, growInit = 0.22) => {
    if(calendarManaged(parent.speciesId))return null;
    const sk = parent.sectorKey || `${parent.band || 'gulf'}:${parent.sectorIdx || 0}`;
    const counts = secSpeciesCounts.get(parent.speciesId);
    const curN = counts.get(sk) || 0;
    const sketch=shoreSketchById.has(parent.speciesId);
    const rate = sketch?1:(SP_PER_SECTOR_MAP.get(parent.speciesId)??2);
    if (curN >= Math.max(2, Math.ceil(rate * 1.45)) || (this.agents.length + newBirths.length) >= 1800) return null;
    counts.set(sk, curN + 1);
    const id = this.nextId++;
    const ang = ((id * 2.39996) % (Math.PI * 2));
    const rad = Math.min(0.45, Math.max(0.08, (parent.len || 0.06) * 2.2));
    const child = Object.assign(new Resident(), parent, {
     id,raidFood:null,
     isPlaced: false,
     alive: true,
     visibility: 1,
     emerged: true,
     vx: 0, vy: 0, vz: 0, speed: 0,
     yaw: ang,
     phase: (parent.phase || 0) + 1.1,
     x: parent.x + Math.cos(ang) * rad,
     z: parent.z + Math.sin(ang) * rad,
     crabRig: null, bipedRig: null, fishSpine: null, lizardSpine: null, stride:null, rayRig: null, cyber: null,
     preyTarget: null,
     rank: clamp((parent.rank ?? 0.4) * 0.85, 0.04, 0.95),
     lifeStage: 'juvenile',
     growth: growInit,
     sizeScale: 0.60 + 0.40 * growInit,
     energy: 0.58,
     satiation: 0.35,
     stamina: 0.85,
     fatigue: 0.15,
     age: 0,
     reproEnergy: 0,
     fear: 0,
     captures: 0,
    });
    if(sketch){
     child.homeX=child.x;child.homeZ=child.z;
     child.bedY=activeLand.height(child.x,child.z);
     child.y=Math.max(child.bedY+.5*child.height*child.sizeScale,child.y);
     child.handMemory=child.attention=child.releaseAlarm=child.perch=null;
     child.mantle=null;
     child.onPerch=child.jumping=false;child.fleeUntil=0;
     child.pebbleSite=child.haulId=child.fetchIndex=child.probe=null;
     if(parent.perch){
      child.perch={...parent.perch};child.seatSide=-parent.seatSide;
      child.pebbleSite=parent.pebbleSite;
     }
    }
    initAgentDrives(child);
    child.lifeStage = 'juvenile';
    child.growth = growInit;
    child.sizeScale = 0.60 + 0.40 * growInit;
    child.energy = 0.58;
    child.satiation = 0.35;
    child.age = 0;
    child.reproEnergy = 0;
    if(parent.crabStage!=null)child.softHours=0;
    if(parent.guild==='hermitCrabs'){
     // Clockless previews sample recruits from the background shore.
     // A new juvenile cannot inherit its parent's shell or withdrawal.
     child.shellWait=0;child.retracted=false;
     if(parent.hermit){
      child.hermit=child.houseGoal=child.attention=child.releaseAlarm=null;
      child.softHours=child.searchAfter=0;
      child.bedY=activeLand.height(child.x,child.z);
      child.shellFit=null;
      houseHermit(child,activeLand);
     }else child.shellFit=child.len*child.sizeScale*1.06;
    }
    this._initAgentRig(child, activeLand, true);
    newBirths.push(child);
    return child;
   };

   const nests=[];
   for(const rec of this.sectorRecords.values())for(const site of rec.nurseries??[]){
    if(site.plan.type==='nest'&&(site.phase==='eggs'||site.phase==='young'))nests.push(site);
   }
   // Only a few active pursuits per thousand residents. Validate one
   // index hint per pursuer instead of rebuilding an island-wide map.
   const resolveThreat=(id,r)=>{
    if(id==null)return;
    if(this.agents[r.index]?.id!==id)r.index=this.agents.findIndex(p=>p.id===id);
    return this.agents[r.index];
   };
   // Do not attract shore consumers to a submerged meal.
   const strand=this.carcasses.some(c=>c.subtidal)?
    this.carcasses.filter(c=>!c.subtidal):this.carcasses;
   const ctx = {
    smallBedWildlife:this.smallBedWildlife,habitatTravel:this.habitatTravel,resolveThreat:this.habitatTravel?resolveThreat:null,
    shellField,raccoons:[],films,failing:weak,hiddenRemains:this.hiddenRemains,physics,shelters,wildlife,bedCounts,nests,nestCare:this.nestCare,time: t, land: activeLand, sea, wind, ecology, weather, elapsedHours,
    marshStand:this.marshStand,stimuli: this.stimuli,movingGrainNear:this.movingGrainNear,
    plantSites:this.marshCrowns,plantAssets:this.marshAssets,placedPlants:this.marshPlaced,
    seaLevel, windSpd, windX, windZ,
    nearList,
    hoppers: this._flat.hoppers, moleCrabs: this._flat.moleCrabs, ghostCrabs: this._flat.ghostCrabs,
    fiddlers: this._flat.fiddlers, swimmingCrabs: this._flat.swimmingCrabs, scallops: this._flat.scallops,
    sectors:this.sectorRecords,bedPrey:this._flat.bedPrey,
    birds: this._flat.birds, raysAndSharks: this._flat.raysAndSharks, predatorsSea: this._flat.predatorsSea,
    fishSurface: this._flat.fishSurface, shrimp: this._flat.shrimp, snails: this._flat.snails,
    dunePrey: this._flat.dunePrey, dunePredators: this._flat.dunePredators, carcasses: strand, remains:this.carcasses,
    fishNeighborhood, baitPodLists: this._baitPodLists,
    baitPods: this.baitPods, gnatClouds: this.gnatClouds, swaleBasins: this.swaleBasins,
    wrackDAt, wrackCenterFn: wrackCenter, alongWorldFn: (_land, x, z) => alongFromWorld(x, z),
    worldAtShoreFn: worldAtShore, waterHeightAtFn: waterHeightAt,
    paused:dt<=0,bioHours:this.bioHours,
    onBirth: (parent) => {
     const ch = spawnJuvenileClone(parent, 0.22);
     if (ch) ecology?.recordBirth?.(parent.guild);
     return !!ch;
    },
    onDeath: (dead, cause) => {
     if(dead.bedAnimal)return recycleBedAnimal(ecology,dead);
     const bedAtDead = activeLand.height(dead.x, dead.z);
     const terrestrial = bedAtDead >= seaLevel - 0.02;
     const sector=dead.foodSector??dead.sectorKey;
     // Submerged remains inherit the dying animal's motion. Intertidal
     // wash and freshwater recycling stay separate.
     const subtidal=(this.marineCarrion||this.subtidalLife)&&!terrestrial&&dead.y<waterHeightAt(sea,activeLand,dead.x,dead.z)&&
      dead.guild!=='sheepsheadMinnows'&&!dead.natalSite;
     const request=(terrestrial||subtidal) && cause!=='predation'
      ?(exposedShare(dead.guild)??clamp((dead.len||.08)*3.5,.25,.8)):0;
     const chick=dead.natalSite?.plan.type==='nest' && dead.natalSite.phase==='young';
     const nutrition=chick ? ecology?.recordChickDeath?.(dead.guild,dead.natalSite.parent.sectorKey,request)??0
      : ecology?.recordDeath?.(dead.guild,cause,terrestrial,sector,request,dead.speciesId,youngStage(ecology,dead),subtidal)??request;
     if (nutrition>0) {
      addRemains(this,{
       x: dead.x,
       y: subtidal?dead.y:groundSupportHeight(activeLand,dead.x,dead.z,.04)+.008,
       z: dead.z,
       radius: clamp((dead.len || 0.08) * 0.55, 0.015, 0.18),
       ...(nocturnal||subtidal?{len:(dead.len??.08)*(dead.sizeScale??1),width:(dead.width??.04)*(dead.sizeScale??1),
        height:(dead.height??.04)*(dead.sizeScale??1),yaw:dead.yaw??0}:{}),
       ...(subtidal?{subtidal:true,vx:dead.vx??0,vy:dead.vy??0,vz:dead.vz??0,
        densityKgM3:dead.densityKgM3??1060}:{}),
       ...carcassPortions(request,nutrition),
       foodSector:chick?dead.natalSite.parent.sectorKey:sector,
       ttl: 120,
       color: dead.color ? [...dead.color] : [0.48, 0.42, 0.34],
      });
     }
    },
   };

   ctx.exchange=water.exchange;
   if(this.smallBedWildlife&&this.habitatTravel)ctx.shieldSteps=[];
   const cuts=physics?.shelfCuts??shelfCuts(physics?.shore?.props);
   this._bladeCuts=ctx.bladeCuts=cuts?.blades;
   if(ecology?.origins){
    ctx.filefish=[];
    ctx.raftCrabs=[];
    if(dt>0&&this.smallBedWildlife)ctx.hunts=new Map();
    for(const sector of this.sectorRecords.values())for(const a of sector.raftAnimals??[]){
     if(a.file&&a.stage==='adult')ctx.filefish.push(a);
     if(a.paddles&&a.stage==='adult')ctx.raftCrabs.push(a);
    }
    // The individual tissue already funds these remains. A second debit
    // against a regional fish guild would charge the death twice.
    ctx.leaveVisitor=(a,amount)=>{
     ecology.energyFlow.carrion+=amount;
     ecology.energyFlow.deaths++;
     const {x,y,z,len,width,height,vx,vy,vz,yaw,foodSector}=a;
     addRemains(this,{x,y,z,len,width,height,vx,vy,vz,yaw,foodSector,
      subtidal:y<waterHeightAt(sea,activeLand,x,z),densityKgM3:1060,
      radius:.55*Math.max(len,width),nutrition:amount/.008,unitMass:.008,ttl:120,
      color:a.paddles?swimmerColor(a.tint):[.48,.36,.16]});
    };
   }
   if(dt>0&&elapsedHours>0&&this.archive.size)driftCensus(this.archive,ecology,ctx);
   if(dt>0&&this.sketchWildlife&&this.habitatTravel){
    stepShellBeds(this.sectorRecords.values(),dt,ctx,this);
    rehomeShellBeds(this);
   }
   const raftMeals=new Map();
   if(dt>0)for(const [key,sector] of this.sectorRecords){
    if(sector.sandBed||sector.bases?.length||sector.encrusters?.length||cuts?.settlement?.[key]?.length)stepEncrusters(sector,key,dt,ctx,cuts);
    if(!sector.raftAnimals&&this.smallBedWildlife&&ecology?.origins&&sector.visitors)openRaftHabitat(sector,ctx);
    if(sector.raftAnimals)swimPatch(sector,ctx,dt,raftMeals);
    if(sector.raccoons?.length){
     stepRaccoons(sector.raccoons,dt,ctx);
     ctx.raccoons.push(...sector.raccoons);
    }
    if(sector.menhaden)stepGulfHunters(sector.menhaden,dt,ctx);
    if(sector.mullet)stepGulfHunters(sector.mullet,dt,ctx);
    if(sector.bluefish)stepGulfHunters(sector.bluefish,dt,ctx);
    if(sector.gulfFlounders)stepGulfHunters(sector.gulfFlounders,dt,ctx);
    if(sector.croakers)stepGulfHunters(sector.croakers,dt,ctx);
    if(sector.spots)stepGulfHunters(sector.spots,dt,ctx);
    if(sector.mackerel)stepGulfHunters(sector.mackerel,dt,ctx,sector.squid);
    if(sector.squid)stepGulfHunters(sector.squid,dt,ctx);
    if(sector.visitors)stepVisitors(sector.visitors,dt,ctx,true);
   }
   settleMeals(raftMeals,ecology);
   if(ctx.raftCrabs?.length)pairCrabs(ctx.raftCrabs,ctx,dt);
   for(let i=0;i<confinedSites.length;i+=4)
    checkReturnStep(confinedSites[i],confinedSites[i+1],confinedSites[i+2],confinedSites[i+3],activeLand,seaLevel,t,shellField);
   if(dt>0)resolveDrifterMeals(this._flat.drifters,ctx);
   wildlife?.begin(this.agents.length,dt);
   for (let i = 0; i < this.agents.length; i++) {
    const a = this.agents[i];
    if (a.alive === false) continue;
    if(a.speciesId==='baitfish'){
     a.swimFromX=a.x; a.swimFromY=a.y; a.swimFromZ=a.z;
    }
    if(a.vault){
     const {x,y,z}=a;
     stepLantern(a,dt,ctx,this);
     if(!a.sessile&&!a.carried&&(a.confined||obstacles))checkReturnStep(a,x,y,z,activeLand,seaLevel,t,shellField);
     continue;
    }
    if(a.decomposer){
     const {x,y,z}=a;
     stepNight(a,dt,ctx);
     if(a.emerged&&!a.carried&&!a.sessile&&(a.confined||obstacles))checkReturnStep(a,x,y,z,activeLand,seaLevel,t,shellField);
     continue;
    }
    a.age=(a.age??0)+elapsedHours;
    if(a.crabStage!=null||a.hermit){
     if(elapsedHours>0&&(a.hermit||a.lifeStage==='juvenile'||a.softHours>0)&&
      growCrab(a,elapsedHours,ecology,activeLand,waterHeightAt(sea,activeLand,a.x,a.z))&&a.crabRig)
      createCrabRig(a,activeLand);
    }else if(a.walk&&elapsedHours>0&&(a.lifeStage!=='adult'||a.softHours>0)){
     const floor=floorBelow(activeLand,a.x,a.z,a.y);
     growCuticle(a,ecology,elapsedHours,floor,waterHeightAt(sea,activeLand,a.x,a.z),activeLand);
    }else if(!a.bedAnimal&&a.guild!=='hermitCrabs' && a.lifeStage==='juvenile' && !a.natalSite && a.growth<1 && a.energy>.5){
     growJuvenile(a,elapsedHours,ecology);
    }
    if(a.age>=a.maxAge){
     a.alive=false;
     a.deathCause='senescence';
     // Losses outside the survey already belong to the flyway. They
     // cannot produce a carcass or a second withdrawal on this beach.
     if(a.emerged||inTerritory(ecology,a))ctx.onDeath(a,a.deathCause);
     continue;
    }
    if (!a.emerged) {
     a.visibility = Math.max(0, a.visibility - dt * 2.5);
     continue;
    }
    a.visibility = Math.min(1, a.visibility + dt * 2.5);
    a.phase += dt * (2.5 + 4.0 * (a.activity ?? 1));
    if(a.carried){
     if(a.worm){
      const effort=a.spine.body.pin?.drive??0;
      stepAxial(a,dt,ctx,{heading:Math.atan2(a.escapeZ??0,a.escapeX??1),speed:a.len*effort});
     }
     continue;
    }
    const fromX=a.x,fromY=a.y,fromZ=a.z;
    if(a.targetAge!==undefined&&a.plumageAge!==a.targetAge){
     const gap=a.targetAge-a.plumageAge;
     growNestling(a,Math.abs(gap)<.005?a.targetAge:a.plumageAge-gap*Math.expm1(-3*dt));
    }
    if(this.articulatedBirds&&shorebirdForms[a.speciesId]){
     if(!a.bipedRig)createBipedRig(a,activeLand);
     beginBird(a);
    }
    const dependent=a.downy||(a.targetAge!==undefined&&a.plumageAge<a.natalSite.plan.young-.05);
    if(dependent){
     chickMetabolism(a,dt,ctx);
     if(!a.alive){if(a.bipedRig)a.bipedRig.intent=null;continue;}
     if(a.releaseAlarm)stepEscape(a,dt,ctx);
     else{
      if(this.habitatTravel&&a.stamina<1)exert(a,0,dt);
      if(!watchLanding(a,dt,ctx)){
       const danger=this.stimuli.senseThreat(a,null,seaLevel).threat;
       walkChick(a,dt,activeLand,t,sea,danger,ecology,nests);
       if(this.habitatTravel&&dt>0&&a.hatchProgress>=1)respondToCue(a,a.attention,t);
      }
     }
     advanceGaze(a,dt,t);
    }else {
     if(a.targetAge!==undefined){
      a.wingPractice=(a.wingPractice||0)*Math.exp(-4*dt);
      a.begPose=(a.begPose||0)*Math.exp(-6*dt);
     }
     if(!a.bedAnimal&&!directForagers.has(a.speciesId)&&!shoreSketchById.has(a.speciesId))a.foodSupply=foodSupply(ecology,a.guild,a.speciesId,a.foodSector,a.bedCanopy);
     updateAgentAI(a,dt,ctx,false);
    }
    if(a.bipedRig?.intent){
     const fishing=a.bipedRig.intent.order?.fishing;
     finishBird(a,dt,ctx);
     if(fishing)fishPass(a,ctx,consumePrey);
    }
    if((a.confined||obstacles)&&ctx.shieldSteps?.at(-1)?.a!==a)
     checkReturnStep(a,fromX,fromY,fromZ,activeLand,seaLevel,t,shellField);
   }

   // Both paths now span the same step. Avoidance feeds the next swim update.
   if(dt>0)for(const v of this._flat.drifters)interceptFish(v,ctx);

   if (ecology?.setFaunaFeedback) {
    let bioCount = 0;
    for (let i = 0; i < this.agents.length; i++) {
     const a = this.agents[i];
     if(this.habitatTravel?!occupied(a,ecology)||a.carried:!a.emerged||a.alive===false||(a.visibility??0)<=.15)continue;
     const sp = a.speciesId;
     if (sp === 'beach-hopper' || sp === 'ghost-crab' || a.guild === 'fiddlerCrabs' || a.guild === 'kelpFlies' || a.guild === 'hermitCrabs') bioCount++;
    }
    const sectors = Math.max(1, this.loadedSectors.size || 5);
    ecology.setFaunaFeedback({
     bioturbation: clamp(bioCount / (sectors * 36), 0, 1.5),
    });
   }

   // Drive user-placed animal assets with the exact same AI, stimuli & IK locomotion
   for (const pl of this.placedLinks) {
    if (pl.gizmoDragged || physics) continue;
    pl.phase += dt * 3.0;
    pl.activity = guildActivity.get(pl.guild) ?? 1.0;
    pl.sectorIdx = Math.floor(alongFromWorld(pl.x, pl.z) / FAUNA_SECTOR_M);
    pl.band = activeLand.shoreDistance(pl.x, pl.z) > 170 ? 'bay' : 'gulf';
    if(pl.bipedRig?.motion)beginBird(pl);
    updateAgentAI(pl, dt, ctx, true);
    if(pl.bipedRig?.intent)finishBird(pl,dt,ctx);
    const drift = Math.hypot(pl.x - pl.anchorX, pl.z - pl.anchorZ);
    if (drift > 4.2 && pl.alertStage !== 2) {
     pl.forageX = pl.anchorX;
     pl.forageZ = pl.anchorZ;
    }
   }
   if(ctx.shieldSteps?.length)finishShields(ctx,dt,this._flat.spawners,(a,x,y,z)=>{
    if(a.confined||obstacles)checkReturnStep(a,x,y,z,activeLand,seaLevel,t,shellField);
   });
   if(recoils)advanceRecoil(recoils,ctx,dt);
   if(settleHunts(ctx))this.hasRecoil=true;
   if(dt>0&&ecology?.origins){rehomeSwimmers(this);transferVisitors(this);}
   if(dt>0&&ecology?.barrierWildlife&&this.smallBedWildlife){
    stepPockets(this.sectorRecords,this._flat.bedPrey,ctx,dt);
    for(const [key,rec] of this.sectorRecords)stepGalleries(rec,key,ctx,dt);
   }
   ctx.exchange?.finish();

   fishNeighborhood.prepared=null;
   // Prune dead agents, append births, and run open-coast larval recruitment
   let hadDead = false;
   for (let i = 0; i < this.agents.length; i++) {
    if (this.agents[i].alive === false) { hadDead = true; break; }
   }
   if (hadDead) this.agents = this.agents.filter(a => {
    if(a.alive!==false)return true;
    if(a.vault&&!a.vault.empty){vacate(a);return true;}
    if(this.sketchWildlife&&a.speciesId==='hobbleshell')leaveShell(a,ecology);
    if(a.guild==='marshPeriwinkles')returnSnailShell(a,this.sectorRecords.get(a.sectorKey)?.vacantShells);
    if(a.shellFit)releaseShell(a,this.sectorRecords.get(a.sectorKey)?.vacantShells,ecology);
    return false;
   });
   if (newBirths.length) {
    for (let i = 0; i < newBirths.length; i++) this.agents.push(newBirths[i]);
   }
   this._recruitClock += elapsedHours;
   if(this._recruitClock>=.5){
    const hours=this._recruitClock;
    this._recruitClock=0;
    if(this.smallBedWildlife)incubate(this,ctx,hours);
    const present=new Set(this.agents);
    for(const [key,rec] of this.sectorRecords){
     if(rec.nurseries){
      rec.nurseries=rec.nurseries.filter(site=>present.has(site.parent)||site.children.length);
     }
     exchange(this,key,rec,hours,true);
    }
    this.exchangeGnats(hours);
    this.exchangeFlies(hours);
    this.exchangeDragonlets(hours);
    this.exchangeBeetles(hours);
    this.exchangeRacerunners(hours);
    this.exchangeBeachHoppers(hours);
    this.exchangeMoleCrabs(hours);
    this.exchangeCoquinas(hours);
    this.exchangeScallops(hours);
    this.exchangeMinnows(hours);
    this.exchangeGrassShrimp(hours);
    this.exchangePeriwinkles(hours);
    this.exchangeBaitfish(hours);
    this.exchangeRedDrum(hours);
    this.exchangeSeatrout(hours);
    this.exchangeFlounder(hours);
    this.exchangeStingrays(hours);
    this.exchangeBonnetheads(hours);
    this.exchangeSanderlings(hours);
    this.exchangeGulls(hours);
    this.exchangeTerns(hours);
    this.exchangePompano(hours);
    this.exchangePinfish(hours);
    this.exchangeHermits(hours);
    this.exchangeFiddlers(hours);
    this.exchangeSwimmingCrabs(hours);
    this.exchangeGhostCrabs(hours);
   }
   wildlife?.submit(this.agents,fishNeighborhood,dt,ctx,this.sectorRecords);
  }
 }

export function pushSegment(out, x0, y0, z0, x1, y1, z1, radius, r, g, b, density, soft, uw, flatRatio = 1.0, rough = 0.42, metal = 0.0, trans = 0.0, bedClear = 0.05) {
 const ax = (x1 - x0) * 0.5, ay = (y1 - y0) * 0.5, az = (z1 - z0) * 0.5;
 const len = Math.hypot(ax, ay, az);
 if (len < 1e-5) return;
 // Orthonormal radial vector for cylindrical / paddle-flattened limb segment
 const ux = ax / len, uy = ay / len, uz = az / len;
 let sx = -uz, sy = 0, sz = ux;
 let sl = Math.hypot(sx, sz);
 if (sl < 1e-4) {
  sx = 0; sy = -uz; sz = uy;
  sl = Math.hypot(sy, sz) || 1;
 }
 const extent = jointExtent(len, radius);
 sx = (sx / sl) * radius;
 sy = (sy / sl) * radius;
 sz = (sz / sl) * radius;
 return pushEllipsoid(
  out,
  (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5,
  ax * extent, ay * extent, az * extent,
  sx, sy, sz,
  flatRatio,
  r, g, b,
  density, soft, uw,
  rough, metal, trans, bedClear
 );
}

function pushEllipsoid(out, cx, cy, cz, ax, ay, az, sx, sy, sz, thirdRatio, r, g, b, density, soft, underwater, rough = 0.42, metal = 0.0, trans = 0.0, bedClear = 0.05) {
 if (out.length >= MAX_FAUNA_ELLIPSOIDS) return;
 const row = {
  cx, cy, cz,
  ax, ay, az,
  sx, sy, sz,
  thirdRatio,
  r, g, b,
  density,
  soft,
  underwater,
  rough,
  metal,
  trans,
  bedClear,
 };
 out.push(row);
 return row;
}

function pushSpanEllipsoid(out, ax, ay, az, bx, by, bz, sideX, sideY, sideZ, thirdRatio, r, g, b, density, soft, uw, rough = 0.42, metal = 0.0, trans = 0.0, bedClear = 0.05) {
 const dx=(bx-ax)*.5, dy=(by-ay)*.5, dz=(bz-az)*.5;
 const extent=jointExtent(Math.hypot(dx,dy,dz), Math.hypot(sideX,sideY,sideZ));
 pushEllipsoid(
  out,
  (ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5,
  dx * extent, dy * extent, dz * extent,
  sideX, sideY, sideZ,
  thirdRatio, r, g, b, density, soft, uw, rough, metal, trans, bedClear
 );
}

// A single trunk follows the spine chord. Place field marks directly on its
// elliptical cross sections so they stay on the skin throughout a turn.
function drawInshoreFish(out,a,density,detail,dimensions){
 const [head,,stem,tail]=a.fishSpine.nodes;
 const flat=a.speciesId==='southern-flounder', drum=a.speciesId==='red-drum';
 const angle=Math.atan2(head.z-stem.z,head.x-stem.x);
 const fx=Math.cos(angle),fz=Math.sin(angle);
 const x=(head.x+stem.x)*.5,z=(head.z+stem.z)*.5;
 const length=dimensions.len*.405, width=dimensions.width*.5, height=dimensions.height*.5;
 const lobe=(along,side,up,longRadius,sideRadius,verticalRadius,color,rough=.28)=>{
  pushEllipsoid(out,x+fx*along-fz*side,a.y+up,z+fz*along+fx*side,
   fx*longRadius,0,fz*longRadius,-fz*sideRadius,0,fx*sideRadius,verticalRadius/sideRadius,
   ...color,.98*density,.055,1,rough,flat?0:.11,0,.02);
 };
 lobe(0,0,0,length,width,height,a.color,flat?.64:.24);
 if(flat){
  lobe(-.02*length,0,0,length*.94,width*1.12,height*.44,a.accent,.65);
 }else{
  lobe(.05*length,0,-height*.39,length*.87,width*.92,height*.67,a.accent);
  lobe(-.17*length,0,height*.79,length*.49,width*.09,height*.37,a.color);
 }
 const finWidth=width*(flat?.39:.15);
 pushSpanEllipsoid(out,stem.x,a.y,stem.z,tail.x,a.y,tail.z,tail.lx*finWidth,0,tail.lz*finWidth,
  height*(flat?.44:.64)/finWidth,...a.color,.95*density,.06,1,.36,0,0,.02);
 if(!detail)return;
 const dark=[.025,.021,.014];
 for(const side of [-1,1]){
  const eye=dimensions.len*.021;
  lobe(.72*length,side*width*(flat?.14:.695),height*(flat?.66:.18),eye,eye,eye,dark,.09);
  if(!flat)lobe(.23*length,side*width*.89,-height*.18,.17*length,width*.14,height*.17,a.accent);
  if(drum){
   lobe(-.82*length,side*width*.53,.21*height,.07*length,.11*width,.2*height,dark);
  }else{
   for(let i=0;i<9;i++){
    const u=.52-.154*i, v=.39+.27*Math.sin(i*4.1+side);
    const w=Math.sqrt(Math.max(0,1-u*u-v*v));
    const r=dimensions.len*(flat?.023:.012);
    lobe(length*u,side*width*(flat?v:w),height*(flat?w:v),r,r,flat?r*.26:r,flat?[.107,.083,.042]:dark);
   }
  }
 }
}

// The feather mantle and fleshy fin roots share the same lighting normal where
// they grow out of the trunk. Hard details and the free tips keep their own normal.
function joinBodySkin(out, start, animal, nearby, plumage = false, dimensions=animal) {
 const trunk=nearby ? {x:animal.x,y:animal.y,z:animal.z,forwardX:Math.cos(animal.yaw),
  forwardZ:Math.sin(animal.yaw),length:dimensions.len*(plumage?.245:.49),width:dimensions.width*.5,height:dimensions.height*.45} : null;
 for (let i=start;i<out.length;i++) {
  const lobe=out[i];
  lobe.plumage=plumage && (lobe.materialId?lobe.materialId===birdMaterials.feather:lobe.rough>=.44 && lobe.rough<=.55);
  if (trunk && !lobe.relief && lobe.soft<.24 && (plumage ? lobe.plumage : lobe.rough>=.15))
   lobe.trunk=trunk;
 }
}

function webbedFoot(out,leg,fx,fz,length,color,dens,webbed) {
 const {footX:x,footY:y,footZ:z}=leg;
 for(const toe of [-1,0,1]){
  const forward=length*(1.-.28*Math.abs(toe)),spread=toe*length*.44;
  pushSegment(out,x,y,z,x+fx*forward-fz*spread,y-length*.09,z+fz*forward+fx*spread,
   length*.065,...color,.96*dens,.07,0,.7,.36);
 }
 if(webbed) pushEllipsoid(out,x+fx*length*.43,y-length*.052,z+fz*length*.43,
  fx*length*.40,-length*.035,fz*length*.40,-fz*length*.26,0,fx*length*.26,
  .13,...color,.96*dens,.07,0,.36);
}

function flightFeathers(out, a, dens, wx, wy, wz, tx, ty, tz, fx, fz, chord) {
 // Imbricated vanes start under the hand wing and sweep aft. The outermost
 // feathers extend furthest; their bases stay buried at every flap angle.
 for (let i=0;i<5;i++) {
  const t=i/5, base=.05+.64*t, end=.32+.67*t, sweep=chord*(.96-.45*t);
  const tone=.70+.21*t;
  const dark=a.speciesId==='laughing-gull'||a.speciesId==='sanderling';
  const r=dark?.13:a.color[0], g=dark?.14:a.color[1], b=dark?.16:a.color[2];
  pushSpanEllipsoid(out,wx+(tx-wx)*base,wy+(ty-wy)*base,wz+(tz-wz)*base,
   wx+(tx-wx)*end-fx*sweep,wy+(ty-wy)*end-.03*chord,wz+(tz-wz)*end-fz*sweep,
   fx*chord*.20,0,fz*chord*.20,.12,r*tone,g*tone,b*tone,.96*dens,.09,0,.5);
 }
}

const birdPrimitives={ellipsoid:pushEllipsoid,span:pushSpanEllipsoid,segment:pushSegment,foot:webbedFoot,primaries:flightFeathers};

export function collectFaunaEllipsoids(sim, cameraPos = null, maxDist = 68, out = [], groundContact = null, record = null, detailDistance = 1, focalPixels = 0, calls = null, props = null, outside = null, orbit = null, sea = null) {
 out.length = 0;
 if (!sim?.agents?.length && !sim?.carcasses?.length && !sim?.sectorRecords?.size) return out;
 const maxD2 = maxDist * maxDist;
 // In the live view we join the final LOD after posing. Direct callers
 // (including full resolution previews) use the same per-owner boundaries.
 if(sim.joinAnimals){
  const track=record;
  record=(a,first,end)=>{
   pigmentAnimal(sim.seed,a,out,first,end);
   if(!outside)connectActor(out,first,a,cameraPos,focalPixels);
   track?.(a,first,end);
  };
 }
 const displayBed=groundContact?.land?groundContact:sim.land;

 const nestBed=groundContact?.land&&sim.alignNests!==false?groundContact:null;
 drawNurseries(sim,cameraPos,maxDist,out,pushEllipsoid,nestBed);
 if(sim.smallBedWildlife)drawSpawn(sim.ecology?.benthicBrood,sim.land??displayBed,cameraPos,maxDist,out,pushEllipsoid,displayBed);
 for(const rec of sim.sectorRecords?.values()??[]){
  const first=out.length;
  if(!rec.earth&&rec.bankPockets?.length)drawPockets(rec.bankPockets,cameraPos,displayBed,out,pushSegment);
  for(const group of bankGroups)if(rec[group]?.length)
   drawBank(rec[group],cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  if(rec.galleries?.length)drawGalleries(rec.galleries,cameraPos,displayBed,sim.land,out,pushSegment);
  if(!rec.earth&&rec.pockets?.length)drawPockets(rec.pockets,cameraPos,displayBed,out,pushSegment);
  if(rec.shellBed?.length)drawShellBed(rec.shellBed,cameraPos,maxDist,out,pushEllipsoid,record,focalPixels,outside,sim.swaleLevel??sim.land?.climate?.seaLevelOffset??0);
  if(rec.encrusters?.length)drawEncrusters(rec.encrusters,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,focalPixels,outside,drawOyster,drawDrill,sim.land,displayBed);
  if(rec.raccoons?.length)drawRaccoons(rec.raccoons,cameraPos,maxDist,out,pushEllipsoid,record,focalPixels,outside,sim.poseLag,displayBed,sim.land);
  if(rec.duneSites)drawDunes(rec.duneSites,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,record,sim.shapedBeachMouse?sim.time??0:null,focalPixels,outside,sim.poseLag,sim.land);
  for(const a of rec.pinks??[]){
   if(!a.present||a.alive===false||outside?.(a))continue;
   const d=cameraPos?Math.hypot(cameraPos.x-a.x,cameraPos.y-a.y,cameraPos.z-a.z):0;
   if(d>=maxDist||d&&focalPixels&&focalPixels*a.len/d<1)continue;
   const begin=out.length;
   drawArrow(a,out,Math.min(1,5*(1-d/maxDist)),d<2,pushSegment,pushEllipsoid);
   record?.(a,begin,out.length);
  }
  for(const ducks of [rec.teal,rec.scaup,rec.redheads])if(ducks)drawTeal(ducks,cameraPos,maxDist,out,birdPrimitives,record,outside,focalPixels,sim.poseLag,joinBodySkin);
  if(rec.mockingbirds||rec.warblers)drawSongbirds(rec,cameraPos,maxDist,out,pushSegment,pushEllipsoid,record,outside,focalPixels,sim.poseLag,displayBed,sim.land);
  if(rec.anoles)drawAnoles(rec.anoles,cameraPos,maxDist,out,pushSegment,pushEllipsoid,record,outside,focalPixels,sim.poseLag,displayBed,sim.land);
  for(const bees of [rec.blueberryBees,rec.miningBees])if(bees)drawFlowerBees(bees,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,outside,focalPixels);
  if(rec.sandWasps)drawSandWasps(rec.sandWasps,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,outside,focalPixels);
  if(rec.treefrogs)drawTreefrogs(rec.treefrogs,cameraPos,maxDist,out,pushSegment,pushEllipsoid,record,outside,focalPixels);
  if(rec.pondhawks)drawPondhawks(rec.pondhawks,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,outside,focalPixels);
  if(rec.striders)drawStriders(rec.striders,cameraPos,maxDist,out,pushSegment,record,outside,focalPixels);
  for(const sites of [rec.backswimmers,rec.pondHunters])if(sites?.length)drawRowers(sites,cameraPos,maxDist,out,pushSegment,record,outside,focalPixels);
  for(const sites of [rec.buckeyes,rec.duneWings])if(sites)drawScaleWings(sites,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,outside,focalPixels,groundContact?.land?groundContact:null);
  if(rec.sweatBees)drawSweatBees(rec.sweatBees,cameraPos,maxDist,out,pushSegment,record,outside,focalPixels);
  if(rec.isopods)drawIsopods(rec.isopods,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  for(const [group,visitor] of strandVisitors)if(rec[group])
   visitor.draw(rec[group],cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  if(rec.earwigs)drawEarwigs(rec.earwigs,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  if(rec.roveBeetles)drawRoves(rec.roveBeetles,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  if(rec.darklings)drawDarklings(rec.darklings,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside,sim.poseLag);
  if(rec.grasshoppers)drawGrasshoppers(rec.grasshoppers,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside);
  if(rec.callSites)drawInsects(rec.callSites,cameraPos,maxDist,out,pushSegment,record,groundContact?.land?groundContact:null,outside);
  // Seat these small residents once. A second sand displacement in the
  // vertex shader can bury a whole cricket or separate it from its legs.
  if(groundContact?.land)for(let i=first;i<out.length;i++)out[i].bedAligned=true;
  if(rec.raftAnimals)drawSwimmers(rec.raftAnimals,cameraPos,maxDist,out,pushEllipsoid,pushSegment,record,focalPixels,outside,sea);
  if(rec.squid)drawVisitors(rec.squid,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,groundContact?.land?sim.land:null,record,sim.smallBedWildlife?focalPixels||600:null,outside);
  if(rec.sardines)drawVisitors(rec.sardines,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.menhaden)drawVisitors(rec.menhaden,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.mullet)drawVisitors(rec.mullet,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.croakers)drawVisitors(rec.croakers,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.bluefish)drawVisitors(rec.bluefish,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.gulfFlounders)drawVisitors(rec.gulfFlounders,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.spots)drawVisitors(rec.spots,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,null,record,focalPixels,outside);
  if(rec.mackerel)drawVisitors(rec.mackerel,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,groundContact?.land?sim.land:null,record,sim.shapedFish?focalPixels:null,outside);
  if(rec.visitors)drawVisitors(rec.visitors,cameraPos,maxDist,out,displayBed,pushEllipsoid,pushSegment,groundContact?.land?sim.land:null,record,null,outside);
 }

 // Scavenged carcasses on the strand and submerged beds.
 if (sim.carcasses?.length) {
  for (const car of sim.carcasses) {
   if (out.length >= MAX_FAUNA_ELLIPSOIDS) break;
   const dx = cameraPos ? car.x - cameraPos.x : 0;
   const dy = cameraPos ? car.y - cameraPos.y : 0;
   const dz = cameraPos ? car.z - cameraPos.z : 0;
   const dist2 = dx * dx + dy * dy + dz * dz;
   if (cameraPos && dist2 > maxD2) continue;
   const dist = Math.sqrt(dist2);
   const fade = dist > maxDist * 0.72 ? clamp(1 - (dist - maxDist * 0.72) / (maxDist * 0.28), 0, 1) : 1;
   if (fade <= 0.03) continue;
   const nut = clamp(car.nutrition ?? 0.5, 0.08, 1.0);
   if(car.subtidal){
    const {l,w,r}=carrionAxes(car),yaw=car.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw);
    const col=car.color??[.56,.52,.48];
    pushEllipsoid(out,car.x,car.y,car.z,l*c,0,l*s,-w*s,0,w*c,r/w,
     col[0]*.82,col[1]*.78,col[2]*.74,(.72+.20*nut)*fade,.18,1,.69,0);
    if(car.film>.03)drawFilm(car,car.y,l,w,r,yaw,out,pushEllipsoid,fade,dist/(l+w)*.24);
    continue;
   }
   const {hl,hw,ht}=strandAxes(car);
   const col = car.color || [0.56, 0.52, 0.48];
   const yaw = car.yaw || 0;
   const cY = Math.cos(yaw), sY = Math.sin(yaw);
   const first=out.length;
   const tb = terrainBasis(displayBed, car.x, car.z, cY, sY);
   const cy = sim.land ? tb.h : car.y;
   pushEllipsoid(out, car.x + tb.nx * ht * 0.25, cy + tb.ny * ht * 0.25, car.z + tb.nz * ht * 0.25, tb.t1x * hl, tb.t1y * hl, tb.t1z * hl, tb.t2x * hw, tb.t2y * hw, tb.t2z * hw, ht / Math.max(1e-4, hw), col[0] * 0.82, col[1] * 0.78, col[2] * 0.74, (0.72 + 0.20 * nut) * fade, 0.22, 0.0, 0.78, 0.0, 0.0, 0.04);
   if (dist < 14) {
    pushEllipsoid(out, car.x - tb.t1x * hl * 0.25 + tb.nx * ht * 0.42, cy + tb.ny * ht * 0.42 - tb.t1y * hl * 0.25, car.z - tb.t1z * hl * 0.25 + tb.nz * ht * 0.42, tb.t1x * hl * 0.45, tb.t1y * hl * 0.45, tb.t1z * hl * 0.45, tb.t2x * hw * 0.55, tb.t2y * hw * 0.55, tb.t2z * hw * 0.55, 0.65, col[0] * 0.65, col[1] * 0.58, col[2] * 0.54, 0.68 * fade, 0.22, 0.0, 0.82, 0.0, 0.0, 0.02);
   }
   if(car.film>.03)drawFilm(car,cy,hl,hw,ht,yaw,out,pushEllipsoid,fade,dist/(hl+hw)*.24);
   if(groundContact?.land)seatPose(out,first,{...car,y:cy},displayBed,displayBed);
  }
 }

 if (!sim?.agents?.length) return out;

 for (const rawA of sim.agents) {
  if (out.length >= MAX_FAUNA_ELLIPSOIDS) break;
  const culled=outside?.(rawA);
  if(culled&&rawA.burrowX===undefined)continue;
  const vis = rawA.visibility ?? 1;
  // Snapshot scenes draw the entrance with the resident.
  const dx = cameraPos ? rawA.x - cameraPos.x : 0;
  const dy = cameraPos ? rawA.y - cameraPos.y : 0;
  const dz = cameraPos ? rawA.z - cameraPos.z : 0;
  const dist2 = dx * dx + dy * dy + dz * dz;
  const reach = maxDist + (rawA.airborne ? Math.min(1.5, rawA.wingSpan || 0) * maxDist : 0);
  if (cameraPos && dist2 > reach * reach) continue;
  const dist = Math.sqrt(dist2);
  const fade = clamp((reach-dist)/(reach*.28),0,1);

  // On the island the terrain pass owns the entrance, even when vacant.
  if (!sim.sectorRecords?.get(rawA.sectorKey)?.earth && (rawA.speciesId === 'ghost-crab' || crabForms[rawA.speciesId]?.largeClaw || crabForms[rawA.speciesId]?.burrower) && rawA.burrowX !== undefined) {
   const bdx = cameraPos ? rawA.burrowX - cameraPos.x : 0;
   const bdz = cameraPos ? rawA.burrowZ - cameraPos.z : 0;
   if (!cameraPos || (bdx * bdx + bdz * bdz) < (maxDist * 0.85) ** 2) {
    const br = rawA.burrowRadius || 0.03;
    const tb = terrainBasis(displayBed, rawA.burrowX, rawA.burrowZ, 1, 0);
    const by = sim.land ? tb.h : (rawA.burrowY ?? rawA.y);
    const rimStart=out.length;
    const rCol = br * 1.32, wCol = br * 1.24;
    const rHole = br * 0.72, wHole = br * 0.68;
    pushEllipsoid(out, rawA.burrowX - tb.nx * 0.001, by - tb.ny * 0.001, rawA.burrowZ - tb.nz * 0.001, tb.t1x * rCol, tb.t1y * rCol, tb.t1z * rCol, tb.t2x * wCol, tb.t2y * wCol, tb.t2z * wCol, 0.26, 0.56, 0.49, 0.37, 0.72 * fade, 0.48, 0, 0.80, 0.0, 0.0, -1.0);
    pushEllipsoid(out, rawA.burrowX + tb.nx * 0.002, by + tb.ny * 0.002, rawA.burrowZ + tb.nz * 0.002, tb.t1x * rHole, tb.t1y * rHole, tb.t1z * rHole, tb.t2x * wHole, tb.t2y * wHole, tb.t2z * wHole, 0.22, 0.05, 0.04, 0.03, 0.92 * fade, 0.28, 0, 0.85, 0.0, 0.0, -1.0);
    if(groundContact?.land)for(let i=rimStart;i<out.length;i++)out[i].bedAligned=true;
   }
  }

  if (culled || vis <= 0.03 || fade <= 0.03) continue;
  const sc = rawA.sizeScale ?? 1;
  const lag=poseLag(rawA,sim.poseLag);
  const a=rawA.axial&&rawA.spine?sampleSpine(rawA,lag):articulatedStride(rawA)?sampleStride(rawA,lag):rawA.bipedRig?.motion?sampleBird(rawA,lag):rawA;
  const dimensions = (sc !== 1 && rawA.speciesId !== 'sand-gnat')
   ? {
      len: rawA.len * sc,
      width: rawA.width * sc,
      height: rawA.height * sc,
      wingSpan: (rawA.wingSpan || 0) * sc,
     }
   : rawA;
  // Translate the complete pose together (including joint positions in world
  // space). Seat the interpolated pose against the bed before presentation.
  const first=out.length;
  // Avoid generating invisible toes and feathers on subpixel animals. Base
  // the source pose on projected size, so large animals retain them longer.
  const size=Math.max(.01,dimensions.len||0,dimensions.width||0,dimensions.wingSpan||0,dimensions.height||0);
  const sourceDistance=focalPixels?dist*150/(focalPixels*size):dist/detailDistance;
  if(rawA.fishSpine)resolveFishSpine(rawA.fishSpine);
  if(a.browse||bedById.get(a.speciesId)?.duct){
   const pixels=cameraPos?dimensions.len*(focalPixels||600)/Math.max(.02,dist):500;
   if(pixels<.65)continue;
   const dy=displayBed&&!a.carried&&!a.falling?displayBed.height(a.x,a.z)-a.bedY:0;
   const shape=a.browse?grazerShape:galleryShape;
   shape(a,out,pushSegment,dy,pixels>=12,vis*fade,pixels);
   if(a.browse)projectSegments(out,first,stanceProjection(a,sim.land,displayBed,dy));
  }else if(a.worm){
   const pixels=cameraPos?dimensions.len*(focalPixels||600)/Math.max(.02,dist):500;
   if(pixels<.65)continue;
   drawWorm(a,out,pushEllipsoid,pixels,vis*fade,sim.land,displayBed);
  }else if(a.vault){
   const pixels=cameraPos?dimensions.len*(focalPixels||600)/Math.max(.02,dist):500;
   drawVault(a,out,pushEllipsoid,pushSegment,vis*fade,a.y<(sim.swaleLevel??0)?1:0,
    pixels>340?3:pixels>116?2:pixels>45?1:0);
  }else if(a.hermit?.home){
   const pixels=cameraPos?dimensions.len*(focalPixels||600)/Math.max(.02,dist):200;
   if(pixels<.46)continue;
   drawHermit(a,out,pixels,vis*fade,a.y<(sim.swaleLevel??0)?1:0,pushEllipsoid,pushSegment);
  }else if(a.bedAnimal){
   const pixels=cameraPos?dimensions.len*(focalPixels||600)/Math.max(.02,dist):200;
   if(pixels<.65)continue;
   if(a.urchin){
    const dy=displayBed&&!a.carried&&!a.falling?displayBed.height(a.x,a.z)-a.bedY:0;
    urchinShape(a,out,pushSegment,dy,pixels>=86?3:pixels>=27?2:pixels>=5?1:0,vis*fade);
   }else if(a.stride?.walker==='amphipod'){
    const dy=displayBed&&!a.carried&&!a.falling?displayBed.height(a.x,a.z)-a.bedY:0;
    amphipodShape(a,out,pushSegment,dy,pixels>=8,vis*fade);
   }else drawSmallBed(a,displayBed,pixels,out,pushEllipsoid,vis*fade);
  }else drawAnimal(a,out,sim,sourceDistance,vis,fade,cameraPos,displayBed,groundContact,dimensions,calls);
  if(a.refuge?.door&&!a.carried&&!a.worm)orientTenant(out,first,a,props);
  let position=a;
  if(lag&&!rawA.axial&&!articulatedStride(rawA)&&!rawA.bipedRig?.motion){
   const x=(rawA.prevSimX-a.x)*lag,y=(rawA.prevSimY-a.y)*lag,z=(rawA.prevSimZ-a.z)*lag;
   for(let j=first;j<out.length;j++){out[j].cx+=x;out[j].cy+=y;out[j].cz+=z;}
   // Contact needs only the interpolated center. Keep behavior and size
   // on the original pose without copying hundreds of agent fields per draw.
   position={x:a.x+x,y:a.y+y,z:a.z+z};
  }
  record?.(rawA,first,out.length);
  if((a.climbAngle||a.arrow||a.vault||a.decomposer&&a.sessile)&&groundContact?.land){
   // Rooted patches and animals gripping their blades already
   // follow the world positions of those stems.
   for(let i=first;i<out.length;i++)out[i].bedAligned=true;
  }else if(!a.arrow&&!a.worm&&!a.bedAnimal&&a.refuge?.gap==null&&!a.coverGoal&&groundContact?.land){
   const incubating=!!nestBed&&a.state==='incubating'&&!a.onPerch&&!a.carried&&!a.airborne;
   seatPose(out,first,a,sim.land,displayBed,position,dimensions,incubating);
  }
  if(a.clubbed&&orbit&&first<out.length)orbit.project(rawA,a,out,first,cameraPos,sim.land,displayBed);
 }
 return out;
}

// The carapace, sockets and stalks share the frame of the load-bearing
// hips, including the transition from horizontal to vertical support.
function drawClimber(out,a,b,form,hw,hl,ht,dens,mid,full){
 function plate(f,l,u,width,length,depth,color){
  const shield=pushEllipsoid(out,a.x+b.fx*f+b.lx*l+b.ux*u,a.y+b.fy*f+b.ly*l+b.uy*u,a.z+b.fz*f+b.lz*l+b.uz*u,
   b.lx*width,b.ly*width,b.lz*width,b.fx*length,b.fy*length,b.fz*length,depth/length,
   ...color,.98*dens,.09,0,.34,0,.062,.04);
  if(shield)shield.mottle=true;
 }
 plate(0,0,0,hw,hl,ht,a.color);
 if(!mid)return;
 plate(.42*hl,0,.12*ht,hw*.94,hl*.52,ht*.76,a.color);
 for(const side of [-1,1]){
  plate(.07*hl,side*hw*form.shoulder,0,hw*.61,hl*.94,ht*.84,a.color);
  if(!full)continue;
  const f=.69*hl,l=side*hw*form.eyeSpan,u=ht*form.eyeHeight;
  const weight=a.gazeWeight||0,lean=Math.sin(a.gazeYaw||0)*weight*hw*.17;
  const lift=u*(1.58+.36*weight*Math.sin(a.gazePitch||0));
  const x=a.x+b.fx*f+b.lx*l,y=a.y+b.fy*f+b.ly*l,z=a.z+b.fz*f+b.lz*l;
  const ex=x+b.lx*lean+b.ux*lift,ey=y+b.ly*lean+b.uy*lift,ez=z+b.lz*lean+b.uz*lift;
  pushSegment(out,x,y,z,x+.74*(ex-x),y+.74*(ey-y),z+.74*(ez-z),hw*.078,...a.color,.98*dens,.09,0,.86,.35,0,.05,.04);
  const r=hw*form.eyeRadius;
  pushEllipsoid(out,ex,ey,ez,b.ux*r,b.uy*r,b.uz*r,b.lx*r,b.ly*r,b.lz*r,1,.021,.018,.014,.98*dens,.07,0,.13,0,0,.04);
 }
}

function drawAnimal(a,out,sim,dist,vis,fade,cameraPos,displayBed,groundContact,dimensions,calls){
  const cosY = Math.cos(a.yaw), sinY = Math.sin(a.yaw);
  const fx = cosY, fz = sinY;
  const lx = -sinY, lz = cosY;
  const dens = vis * fade;
  const uw = (predators[a.speciesId] || a.speciesId === 'blue-crab' || a.speciesId === 'speckled-crab' || a.speciesId === 'bay-scallop' || a.speciesId === 'atlantic-stingray' || a.speciesId === 'bonnethead-shark' || a.speciesId === 'baitfish' || a.speciesId === 'pompano' || a.speciesId === 'pinfish' || a.speciesId === 'grass-shrimp')
   ? 1.0
   : (a.speciesId === 'killifish' ? 0.35 : 0.0);
  const detailFull = !cameraPos || dist < 11;
  const featherT=clamp((18-dist)/11,0,1),featherDetail=featherT*featherT*(3-2*featherT);
  const detailMid = !cameraPos || dist < 24;

  if(a.decomposer){
   drawNight(a,out,pushEllipsoid,pushSegment,dens,dist,displayBed,sim.swaleLevel);
   return;
  }
  if(shoreSketchById.has(a.speciesId)){
   const begin=out.length;
   // At a few pixels across the covariance of the entire animal fits
   // in one stroke. Avoid baking a whole shell for a distant speck.
   if(dist>26){
    const c=a.color;
    pushEllipsoid(out,a.x,a.y,a.z,fx*dimensions.len*.41,0,fz*dimensions.len*.41,lx*dimensions.width*.41,0,lz*dimensions.width*.41,
     dimensions.height/dimensions.width,...c,dens,.11,+!!shoreSketchById.get(a.speciesId).swims);
    return;
   }
   drawSketch(a,dimensions.len,dens,dist<3.5,dist<13,out,pushEllipsoid,pushSegment,dist<1.5,sim.smallBedWildlife);
   // Fine setae and toes need the small-covariance path, even on adults.
   for(let i=begin;i<out.length;i++){
    if(dimensions.len<.15)out[i].micro=true;
    // A perch already contributed the wood or rock's display offset.
    if(a.onPerch)out[i].bedAligned=true;
   }
   return;
  }
  if(a.speciesId==='diamondback-terrapin'){
   if(sim.shapedTerrapin)return drawTerrapin(out,a,dimensions.len,dens,dist,sim.swaleLevel??0,pushEllipsoid,displayBed,terrainBasis);
   const L=dimensions.len,water=a.y<(sim.swaleLevel??0)?1:0;
   terrapinForm((f,h,s,long,wide,high,color)=>{
    pushEllipsoid(out,a.x+L*(fx*f+lx*s),a.y+L*h,a.z+L*(fz*f+lz*s),
     L*fx*long,0,L*fz*long,L*lx*wide,0,L*lz*wide,high/wide,...color,dens,.08,water,.45);
   },a.state==='basking'?0:a.phase,detailFull);
   return;
  }
  if (a.speciesId === 'mole-crab') {
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const mp = a.pitch || 0;
   const cp = Math.cos(mp), sp = Math.sin(mp);
   const pfx = fx * cp, pfy = sp, pfz = fz * cp;
   const ux = -fx * sp, uy = cp, uz = -fz * sp;
   // Domed egg-shaped sand carapace + cephalic anterior brow + tucked telson shield
   pushEllipsoid(out, a.x + pfx * hl * 0.06 + ux * ht * 0.08, a.y + pfy * hl * 0.06 + uy * ht * 0.08, a.z + pfz * hl * 0.06 + uz * ht * 0.08, pfx * hl * 0.94, pfy * hl * 0.94, pfz * hl * 0.94, lx * hw, 0, lz * hw, (ht * 0.95) / hw, a.color[0], a.color[1], a.color[2], 0.96 * dens, 0.08, 0, 0.24, 0.0, 0.10, 0.03);
   pushEllipsoid(out, a.x - pfx * hl * 0.54 - ux * ht * 0.08, a.y - pfy * hl * 0.54 - uy * ht * 0.08, a.z - pfz * hl * 0.54 - uz * ht * 0.08, pfx * hl * 0.44, pfy * hl * 0.44, pfz * hl * 0.44, lx * hw * 0.64, 0, lz * hw * 0.64, 0.58, a.accent[0], a.accent[1], a.accent[2], 0.93 * dens, 0.10, 0, 0.28, 0.0, 0.06, 0.02);
   if (detailFull) {
    pushEllipsoid(out, a.x + pfx * hl * 0.44 + ux * ht * 0.20, a.y + pfy * hl * 0.44 + uy * ht * 0.20, a.z + pfz * hl * 0.44 + uz * ht * 0.20, pfx * hl * 0.30, pfy * hl * 0.30, pfz * hl * 0.30, lx * hw * 0.76, 0, lz * hw * 0.76, 0.54, a.color[0] * 0.88, a.color[1] * 0.86, a.color[2] * 0.80, 0.92 * dens, 0.10, 0, 0.26, 0.0, 0.08, 0.04);
   }
   if (a.state === 'filter-feeding' && detailFull) {
    const antLen = dimensions.len * 0.46;
    for (const s of [-1, 1]) {
     pushSegment(out, a.x + pfx * hl * 0.82 + lx * s * hw * 0.22, a.y + pfy * hl * 0.82 + uy * ht * 0.25, a.z + pfz * hl * 0.82 + lz * s * hw * 0.22, a.x + pfx * (hl + antLen * 0.85) + lx * s * hw * 0.76, a.y + pfy * (hl + antLen) + uy * antLen * 0.62, a.z + pfz * (hl + antLen * 0.85) + lz * s * hw * 0.76, hw * 0.16, 0.82, 0.78, 0.66, 0.82 * dens, 0.24, 0, 0.55, 0.40, 0.0, 0.30, 0.06);
    }
   }
   return;
  }

  if (a.speciesId === 'beach-hopper') {
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const bp = a.airY > 0.01 ? clamp(a.airPitch ?? a.pitch ?? 0.28, -0.9, 0.9) : 0;
   const arch = a.airY > 0.01 ? 0.38 : 0.22;
   // Cohesive curved amphipod pereon + dorsal mid-tergite + flexed pleon/telson
   pushEllipsoid(out, a.x + fx * hl * 0.34, a.y + ht * 0.26 + bp * hl * 0.18, a.z + fz * hl * 0.34, fx * hl * 0.48, hl * (arch * 0.8 + bp * 0.42), fz * hl * 0.48, lx * hw * 0.92, 0, lz * hw * 0.92, (ht * 0.88) / (hw * 0.92), a.color[0], a.color[1], a.color[2], 0.94 * dens, 0.09, 0, 0.26, 0.0, 0.20, 0.04);
   pushEllipsoid(out, a.x - fx * hl * 0.06, a.y + ht * 0.24, a.z - fz * hl * 0.06, fx * hl * 0.46, 0, fz * hl * 0.46, lx * hw * 0.96, 0, lz * hw * 0.96, (ht * 0.86) / (hw * 0.96), mixRGB(a.color, a.accent, 0.45)[0], mixRGB(a.color, a.accent, 0.45)[1], mixRGB(a.color, a.accent, 0.45)[2], 0.93 * dens, 0.10, 0, 0.26, 0.0, 0.18, 0.04);
   pushEllipsoid(out, a.x - fx * hl * 0.46, a.y - ht * 0.04 - bp * hl * 0.10, a.z - fz * hl * 0.46, fx * hl * 0.44, -hl * (arch * 0.85 - bp * 0.25), fz * hl * 0.44, lx * hw * 0.78, 0, lz * hw * 0.78, (ht * 0.72) / (hw * 0.78), a.accent[0], a.accent[1], a.accent[2], 0.91 * dens, 0.10, 0, 0.28, 0.0, 0.16, 0.03);
   if (detailFull) {
    for (const s of [-1, 1]) {
     pushEllipsoid(out, a.x + fx * hl * 0.68 + lx * s * hw * 0.58, a.y + ht * 0.42 + bp * hl * 0.3, a.z + fz * hl * 0.68 + lz * s * hw * 0.58, fx * hw * 0.26, 0, fz * hw * 0.26, lx * hw * 0.24, 0, lz * hw * 0.24, 0.9, 0.04, 0.04, 0.045, 0.97 * dens, 0.08, 0, 0.14, 0.0, 0.0, 0.04);
     pushSegment(out, a.x + fx * hl * 0.72 + lx * s * hw * 0.30, a.y + ht * 0.30, a.z + fz * hl * 0.72 + lz * s * hw * 0.30, a.x + fx * hl * 1.46 + lx * s * hw * 0.92, a.y + ht * 0.88 + bp * hl * 0.42, a.z + fz * hl * 1.46 + lz * s * hw * 0.92, hw * 0.15, 0.68, 0.36, 0.24, 0.86 * dens, 0.18, 0, 0.7, 0.30, 0.0, 0.08, 0.05);
    }
   }
   return;
  }

  if (a.speciesId === 'ghost-crab' || crabForms[a.speciesId]?.largeClaw || crabForms[a.speciesId]?.burrower || crabForms[a.speciesId]?.climber) {
   const form=crabForms[a.speciesId];
   const isFiddler = !!form.largeClaw;
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const tiltP = a.pitch || 0, tiltR = a.roll || 0;
   const shellTrans = isFiddler||form.burrower ? 0.06 : 0.14;
   const frame=form.climber?buildBodyBasis(a,{}):null;
   if(frame)drawClimber(out,a,frame,form,hw,hl,ht,dens,detailMid,detailFull);
   else{
    // Sculpted quadrate carapace: main thoracic shield + paired anterior brow angles + branchial shoulders
    pushEllipsoid(out, a.x, a.y, a.z, lx * hw, tiltR * hw, lz * hw, fx * hl, tiltP * hl, fz * hl, ht / hl, a.color[0], a.color[1], a.color[2], 0.98 * dens, 0.07, 0, 0.26, 0.0, shellTrans, 0.05);
    if (detailFull) {
     pushEllipsoid(out, a.x + fx * hl * 0.38, a.y + tiltP * hl * 0.38 + ht * 0.14, a.z + fz * hl * 0.38, lx * hw * 0.96, tiltR * hw * 0.94, lz * hw * 0.96, fx * hl * 0.48, tiltP * hl * 0.48, fz * hl * 0.48, (ht * 0.68) / (hl * 0.48), a.color[0] * 0.96, a.color[1] * 0.94, a.color[2] * 0.90, 0.96 * dens, 0.08, 0, 0.28, 0.0, shellTrans, 0.05);
     pushEllipsoid(out, a.x - fx * hl * 0.10, a.y + ht * 0.56, a.z - fz * hl * 0.10, lx * hw * 0.68, tiltR * hw * 0.68, lz * hw * 0.68, fx * hl * 0.56, tiltP * hl * 0.56, fz * hl * 0.56, 0.32, a.color[0] * 0.80, a.color[1] * 0.77, a.color[2] * 0.72, 0.93 * dens, 0.10, 0, 0.32, 0.0, shellTrans, 0.06);
    }

    // Broader side plates carry the front corners out to the eye sockets.
    if(form.shoulder&&detailMid)for(const side of [-1,1]){
     const x=side*hw*form.shoulder;
     pushEllipsoid(out,a.x+lx*x+fx*hl*.085,a.y+tiltR*x,a.z+lz*x+fz*hl*.085,
      lx*hw*.59,tiltR*hw*.59,lz*hw*.59,fx*hl*.9,tiltP*hl*.9,fz*hl*.9,
      ht*.82/(hl*.9),...a.color,.98*dens,.07,0,.26,0,shellTrans,.05);
    }
   }
   if (detailFull && a.crabRig) {
    const legs = a.crabRig.legs;
    const toe=crabForms[a.speciesId].toeScale;
    const legR=toe?hw*toe/.80:Math.max(.0018,hw*.14);
    for (let i = 0; i < legs.length; i++) {
     const leg = legs[i];
     pushSegment(out, leg.hipX, leg.hipY, leg.hipZ, leg.kneeX, leg.kneeY, leg.kneeZ, legR * 1.18, a.color[0] * 0.90, a.color[1] * 0.86, a.color[2] * 0.80, 0.96 * dens, 0.08, 0, 0.88, 0.32, 0.0, shellTrans, 0.04);
     pushSegment(out, leg.kneeX, leg.kneeY, leg.kneeZ, leg.footX, leg.footY, leg.footZ, legR * 0.80, a.color[0] * 0.72, a.color[1] * 0.68, a.color[2] * 0.62, 0.95 * dens, 0.09, 0, 0.88, 0.36, 0.0, shellTrans, 0.02);
    }
    const claws = a.crabRig.claws;
    for (let c = 0; c < claws.length; c++) {
     const cl = claws[c];
     const shape = cheliped(a,cl.side), isMaj = shape.major === true;
     const cr = isMaj ? dimensions.width * 0.20 : hw * 0.22;
     const col = isMaj ? a.accent : a.color;
     pushSegment(out, cl.shX, cl.shY, cl.shZ, cl.elX, cl.elY, cl.elZ, hw * shape.arm, col[0], col[1], col[2], 0.97 * dens, 0.08, 0, 0.85, 0.28, 0.0, 0.04, 0.04);
     const dx = cl.tipX - cl.elX, dy = cl.tipY - cl.elY, dz = cl.tipZ - cl.elZ;
     const openLift = (cl.open || 0.14) * cr * 2.1;
     if(frame){
      const digit=(f,lift)=>[cl.elX+dx*f+frame.ux*lift,cl.elY+dy*f+frame.uy*lift,cl.elZ+dz*f+frame.uz*lift];
      pushSegment(out,cl.elX,cl.elY,cl.elZ,...digit(1-shape.distal,0),hw*shape.palm,...a.accent,.98*dens,.08,0,.68,.24,0,.02,.05);
      for(const sign of [-1,1])pushSegment(out,...digit(shape.hinge,sign*cr*.23),...digit(1+shape.overhang,sign*openLift*.5),
       hw*shape.finger,...shape.digit,.98*dens,.08,0,.79,.22,0,.02,.05);
      continue;
     }
     const base=1-(shape.distal??0),lower=dy-openLift*.25;
     pushSegment(out,cl.elX,cl.elY,cl.elZ,cl.elX+dx*base,cl.elY+lower*base,cl.elZ+dz*base,
      hw*shape.palm,...a.accent,.98*dens,.07,0,.68,.24,0,.02,.05);
     if(shape.distal){
      // The fixed digit tapers out of the palm, below the hinged finger.
      pushSegment(out,cl.elX+dx*shape.hinge,cl.elY+lower*shape.hinge-.10*cr,cl.elZ+dz*shape.hinge,
       cl.tipX,cl.elY+lower,cl.tipZ,hw*shape.finger,...(shape.digit??fixedDigit),.98*dens,.07,0,.83,.24,0,.02,.05);
     }
     pushSegment(out, cl.elX + dx * shape.hinge, cl.elY + dy * shape.hinge + cr * 0.32, cl.elZ + dz * shape.hinge, cl.tipX + dx * shape.overhang, cl.tipY + openLift, cl.tipZ + dz * shape.overhang, hw * shape.finger, ...(shape.digit??hingedDigit), 0.97 * dens, 0.08, 0, 0.75, 0.22, 0.0, 0.02, 0.06);
    }
    if(frame)return;
    const eyeRaise = (form.eyeHeight??1)*(a.alertStage === 1 ? 1.55 : 1.22+.24*(a.gazeWeight||0));
    const eyeSpan=form.eyeSpan??.38,eye=hw*(form.eyeRadius??.15);
    const lean=Math.sin(a.gazeYaw||0)*(a.gazeWeight||0)*hw*.15;
    for (const s of [-1, 1]) {
     const ex = a.x + fx * hl * 0.68 + lx * s * hw * eyeSpan;
     const ez = a.z + fz * hl * 0.68 + lz * s * hw * eyeSpan;
     pushEllipsoid(out, ex+lx*lean*.5, a.y + ht * (eyeRaise * 0.78), ez+lz*lean*.5, lx*lean*.5, ht * 0.50, lz*lean*.5, lx * hw * 0.10, 0, lz * hw * 0.10, 0.9, a.color[0] * 0.85, a.color[1] * 0.82, a.color[2] * 0.78, 0.96 * dens, 0.08, 0, 0.26, 0.0, 0.0, 0.07);
     pushEllipsoid(out, ex+lx*lean, a.y + ht * (eyeRaise * 1.12), ez+lz*lean, 0, ht * (form.eyeRadius?.195:.24), 0, lx * eye, 0, lz * eye, 0.95, 0.03, 0.03, 0.04, 0.98 * dens, 0.07, 0, 0.10, 0.0, 0.0, 0.09);
    }
   } else if (detailMid&&!frame) {
    for (const s of [-1, 1]) {
     const legSpan = dimensions.width * 0.65;
     pushEllipsoid(out, a.x + lx * s * (hw + legSpan * 0.42), a.y - ht * 0.22, a.z + lz * s * (hw + legSpan * 0.42), lx * s * legSpan * 0.5, -ht * 0.45, lz * s * legSpan * 0.5, fx * hl * 0.68, 0, fz * hl * 0.68, 0.25, a.color[0] * 0.85, a.color[1] * 0.82, a.color[2] * 0.78, 0.92 * dens, 0.10, 0, 0.32, 0.0, shellTrans, 0.03);
    }
   }
   return;
  }

  if (a.speciesId === 'blue-crab' || a.speciesId === 'speckled-crab') {
   const isBlue = a.speciesId === 'blue-crab';
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const tiltP = a.pitch || 0, tiltR = a.roll || 0;
   // Sculpted fusiform kite carapace: central dome + swept antero-lateral carapace wings into white spines + tapered posterior apron (zero underwater soft edges)
   pushEllipsoid(out, a.x + fx * hl * 0.06, a.y, a.z + fz * hl * 0.06, lx * hw * (isBlue ? 0.84 : 0.92), tiltR * hw * 0.84, lz * hw * (isBlue ? 0.84 : 0.92), fx * hl * 0.92, tiltP * hl * 0.92, fz * hl * 0.92, ht / (hl * 0.92), a.color[0], a.color[1], a.color[2], 0.97 * dens, 0.06, uw, 0.20, 0.0, 0.0, 0.05);
   pushEllipsoid(out, a.x - fx * hl * 0.42, a.y - ht * 0.06, a.z - fz * hl * 0.42, lx * hw * 0.58, tiltR * hw * 0.58, lz * hw * 0.58, fx * hl * 0.48, tiltP * hl * 0.48, fz * hl * 0.48, (ht * 0.72) / (hl * 0.48), a.color[0] * 0.92, a.color[1] * 0.92, a.color[2] * 0.90, 0.96 * dens, 0.07, uw, 0.22, 0.0, 0.0, 0.04);
   if (detailFull) {
    for (const s of [-1, 1]) {
     // Continuous serrated antero-lateral carapace wing bridging into Callinectes lateral spine
     pushSpanEllipsoid(out, a.x + fx * hl * 0.36 + lx * s * hw * 0.22, a.y + tiltR * s * hw * 0.22, a.z + fz * hl * 0.36 + lz * s * hw * 0.22, a.x - fx * hl * 0.02 + lx * s * hw * (isBlue ? 1.24 : 1.06), a.y + tiltR * s * hw * 0.96 - ht * 0.05, a.z - fz * hl * 0.02 + lz * s * hw * (isBlue ? 1.24 : 1.06), fx * hl * (isBlue ? 0.26 : 0.34), tiltP * hl * 0.26, fz * hl * (isBlue ? 0.26 : 0.34), (ht * 0.44) / (hl * 0.26), isBlue ? 0.80 : a.color[0] * 0.94, isBlue ? 0.80 : a.color[1] * 0.94, isBlue ? 0.75 : a.color[2] * 0.92, 0.96 * dens, 0.06, uw, 0.22, 0.0, 0.0, 0.06);
     pushEllipsoid(out, a.x + fx * hl * 0.86 + lx * s * hw * 0.24, a.y + ht * 0.56, a.z + fz * hl * 0.86 + lz * s * hw * 0.24, fx * hw * 0.08, 0, fz * hw * 0.08, lx * hw * 0.08, 0, lz * hw * 0.08, 0.9, 0.04, 0.04, 0.04, 0.97 * dens, 0.06, uw, 0.12, 0.0, 0.0, 0.07);
    }
    if (!isBlue) {
     for (const [ox, oz] of [[-0.40, 0.14], [0.40, 0.14], [0, -0.18], [-0.24, -0.34], [0.24, -0.34]]) {
      pushEllipsoid(out, a.x + lx * ox * hw + fx * oz * hl, a.y + ht * 0.72, a.z + lz * ox * hw + fz * oz * hl, lx * hw * 0.15, 0, lz * hw * 0.15, fx * hl * 0.15, 0, fz * hl * 0.15, 0.35, 0.88, 0.84, 0.72, 0.94 * dens, 0.07, uw, 0.24, 0.0, 0.0, 0.06);
     }
    }
   }

   if (detailFull && a.crabRig) {
    const legs = a.crabRig.legs;
    const legR = hw * 0.095;
    for (let i = 0; i < legs.length; i++) {
     const leg = legs[i];
     pushSegment(out, leg.hipX, leg.hipY, leg.hipZ, leg.kneeX, leg.kneeY, leg.kneeZ, legR, a.accent[0], a.accent[1], a.accent[2], 0.95 * dens, 0.07, uw, 0.9, 0.24, 0.0, 0.0, 0.04);
     pushSegment(out, leg.kneeX, leg.kneeY, leg.kneeZ, leg.footX, leg.footY, leg.footZ, leg.isPaddle ? legR * 1.95 : legR * 0.76, a.accent[0], a.accent[1], a.accent[2], 0.95 * dens, 0.07, uw, leg.isPaddle ? 0.32 : 0.92, 0.22, 0.0, 0.0, 0.03);
    }
    const claws = a.crabRig.claws;
    for (let c = 0; c < claws.length; c++) {
     const cl = claws[c], shape = cheliped(a,cl.side);
     pushSegment(out, cl.shX, cl.shY, cl.shZ, cl.elX, cl.elY, cl.elZ, hw * shape.arm, a.accent[0], a.accent[1], a.accent[2], 0.96 * dens, 0.07, uw, 0.88, 0.22, 0.0, 0.0, 0.04);
     const dx = cl.tipX - cl.elX, dy = cl.tipY - cl.elY, dz = cl.tipZ - cl.elZ;
     const openLift = (cl.open || 0.14) * hw * 0.22;
     pushSegment(out, cl.elX, cl.elY, cl.elZ, cl.tipX, cl.tipY - openLift * 0.2, cl.tipZ, hw * shape.palm, a.clawTip[0], a.clawTip[1], a.clawTip[2], 0.97 * dens, 0.06, uw, 0.78, 0.20, 0.0, 0.0, 0.05);
     pushSegment(out, cl.elX + dx * shape.hinge, cl.elY + dy * shape.hinge + hw * 0.05, cl.elZ + dz * shape.hinge, cl.tipX + dx * shape.overhang, cl.tipY + openLift, cl.tipZ + dz * shape.overhang, hw * shape.finger, a.clawTip[0] * 0.95, a.clawTip[1] * 0.95, a.clawTip[2] * 0.95, 0.96 * dens, 0.06, uw, 0.78, 0.20, 0.0, 0.0, 0.06);
    }
   } else if(hasChelae(a)){
    for (const s of [-1, 1]) {
     pushEllipsoid(out, a.x + lx * s * hw * 0.72 + fx * hl * 0.92, a.y, a.z + lz * s * hw * 0.72 + fz * hl * 0.92, fx * hl * 0.65 + lx * s * hl * 0.35, 0, fz * hl * 0.65 + lz * s * hl * 0.35, lx * hw * 0.14, 0, lz * hw * 0.14, 0.8, a.accent[0], a.accent[1], a.accent[2], 0.96 * dens, 0.07, uw, 0.24, 0.0, 0.0, 0.04);
    }
   }
   return;
  }

  if (a.speciesId === 'sand-gnat') {
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const ws = dimensions.wingSpan * 0.5;
   pushEllipsoid(out, a.x, a.y, a.z, fx * hl, 0, fz * hl, lx * hw, 0, lz * hw, ht / hw, a.color[0], a.color[1], a.color[2], 0.96 * dens, 0.14, 0, 0.30, 0.0, 0.0, 0.08);
   if (!cameraPos || dist < 5.5) {
    const flutter = Math.sin(a.phase * 18.0 + a.id) * 0.42;
    pushEllipsoid(out, a.x, a.y + ht * 0.75, a.z, lx * ws, ws * flutter, lz * ws, fx * hl * 0.68, 0, fz * hl * 0.68, 0.22, a.accent[0], a.accent[1], a.accent[2], 0.58 * dens, 0.56, 0, 0.22, 0.08, 0.62, 0.10);
   }
   return;
  }

  if(a.speciesId===shoreFly.id){
   drawShoreFly(a,out,pushEllipsoid,pushSegment,dens,dist);
   return;
  }
  if (a.speciesId === 'kelp-fly') {
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const ws = dimensions.wingSpan * 0.5;
   pushEllipsoid(out, a.x - fx * hl * 0.32, a.y, a.z - fz * hl * 0.32, fx * hl * 0.68, 0, fz * hl * 0.68, lx * hw * 0.96, 0, lz * hw * 0.96, ht / hw, a.color[0] * 0.88, a.color[1] * 0.86, a.color[2] * 0.80, 0.96 * dens, 0.09, 0, 0.28, 0.12, 0.0, 0.06);
   pushEllipsoid(out, a.x + fx * hl * 0.45, a.y + ht * 0.14, a.z + fz * hl * 0.45, fx * hl * 0.42, 0, fz * hl * 0.42, lx * hw * 1.12, 0, lz * hw * 1.12, 0.92, a.color[0], a.color[1], a.color[2], 0.96 * dens, 0.08, 0, 0.24, 0.16, 0.0, 0.07);
   if (detailFull) {
    pushEllipsoid(out, a.x + fx * hl * 0.88, a.y + ht * 0.26, a.z + fz * hl * 0.88, fx * hw * 0.72, 0, fz * hw * 0.72, lx * hw * 0.98, 0, lz * hw * 0.98, 0.85, 0.48, 0.18, 0.08, 0.97 * dens, 0.08, 0, 0.14, 0.0, 0.0, 0.08);
   }
   const flutter = Math.sin(a.phase * 14.0) * 0.35;
   for (const s of [-1, 1]) {
    pushSpanEllipsoid(out, a.x + fx * hl * 0.10, a.y + ht * 0.65, a.z + fz * hl * 0.10, a.x - fx * hl * 0.42 + lx * s * ws, a.y + ht * 0.65 + ws * flutter, a.z - fz * hl * 0.42 + lz * s * ws, fx * hl * 0.64, 0, fz * hl * 0.64, 0.20, a.accent[0], a.accent[1], a.accent[2], 0.62 * dens, 0.56, 0, 0.20, 0.10, 0.58, 0.10);
   }
   return;
  }

  if (a.speciesId === 'bay-scallop') {
   const first=out.length;
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const gape = a.valveGape ?? 0.18;
   const lift = Math.sin(clamp(gape, 0.03, 0.58) * 0.95) * hl * 0.72;
   // Posterior hinge ears + cupped lower cream valve + upper valve hinged strictly at -fx * hl * 0.68
   pushEllipsoid(out, a.x - fx * hl * 0.72, a.y - ht * 0.08, a.z - fz * hl * 0.72, fx * hl * 0.20, 0, fz * hl * 0.20, lx * hw * 0.68, 0, lz * hw * 0.68, 0.21, a.accent[0] * 0.92, a.accent[1] * 0.90, a.accent[2] * 0.85, 0.97 * dens, 0.06, uw, 0.34, 0.0, 0.0, 0.02);
   pushEllipsoid(out, a.x + fx * hl * 0.06, a.y - ht * 0.16, a.z + fz * hl * 0.06, fx * hl * 0.92, 0, fz * hl * 0.92, lx * hw, 0, lz * hw, (ht * 0.62) / hw, a.accent[0], a.accent[1], a.accent[2], 0.97 * dens, 0.06, uw, 0.34, 0.0, 0.0, 0.02);
   // Upper valve pivots smoothly from posterior hinge (-0.72*hl) so hinge stays seated even when swimming
   pushSpanEllipsoid(out, a.x - fx * hl * 0.76, a.y + ht * 0.06, a.z - fz * hl * 0.76, a.x + fx * hl * 0.94, a.y + ht * 0.18 + lift, a.z + fz * hl * 0.94, lx * hw, 0, lz * hw, (ht * 0.56) / hw, a.color[0], a.color[1], a.color[2], 0.98 * dens, 0.06, uw, 0.36, 0.0, 0.0, 0.04);
   if (detailFull) {
    pushEllipsoid(out, a.x - fx * hl * 0.30, a.y + ht * 0.44 + lift * 0.25, a.z - fz * hl * 0.30, fx * hl * 0.52, lift * 0.28, fz * hl * 0.52, lx * hw * 0.66, 0, lz * hw * 0.66, 0.42, a.color[0] * 0.86, a.color[1] * 0.84, a.color[2] * 0.82, 0.97 * dens, 0.06, uw, 0.34, 0.0, 0.0, 0.04);
    if (gape > 0.12) {
     pushEllipsoid(out, a.x + fx * hl * 0.58, a.y + lift * 0.34, a.z + fz * hl * 0.58, fx * hl * 0.22, 0, fz * hl * 0.22, lx * hw * 0.72, 0, lz * hw * 0.72, 0.36, 0.76, 0.44, 0.24, 0.94 * dens, 0.08, uw, 0.36, 0.0, 0.0, 0.05);
     for (const s of [-0.62, -0.31, 0, 0.31, 0.62]) {
      const ang = s * 0.72;
      const ex = a.x + fx * hl * (0.86 * Math.cos(ang)) + lx * (hw * 0.86 * Math.sin(ang));
      const ez = a.z + fz * hl * (0.86 * Math.cos(ang)) + lz * (hw * 0.86 * Math.sin(ang));
      pushEllipsoid(out, ex, a.y + lift * 0.52, ez, fx * hl * 0.09, 0, fz * hl * 0.09, lx * hw * 0.09, 0, lz * hw * 0.09, 0.9, 0.10, 0.54, 0.96, 0.97 * dens, 0.06, uw, 0.12, 0.28, 0.0, 0.06);
     }
    }
   }
   const jump=a.jetLift??0;
   seatOnBed(out,first,a,displayBed,.37*dimensions.height+jump,Math.max(0,1-jump/.15),dimensions);
   return;
  }

  if (shorebirdForms[a.speciesId]) {
   const firstLobe=out.length;
   if(sim.shapedBeachBirds&&beachBirds[a.speciesId]){
    drawBeachBird(a,out,pushEllipsoid,dens,dist,dimensions,sim.land?.climate?.dayOfYear,calls?.gape(a),sim.birdMaterials);
   }else{
    renderShorebird(a,out,birdPrimitives,dens,detailFull,detailMid,featherDetail,dimensions,calls?.gape(a),
     sim.shapedBeachBirds?sim.birdMaterials??{feather:'bird-plumage'}:undefined,sim.land?.climate?.dayOfYear);
    if(!shorebirdForms[a.speciesId].longNeck)joinBodySkin(out,firstLobe,a,true,true,dimensions);
   }
   // Match the prop/terrain correction on the draw pose only. Feet and shadow
   // travel with the perch; camera-dependent ground LOD never enters the IK.
   if(!a.airborne&&a.state!=='afloat'&&groundContact?.land){
    const dy=a.onPerch?(a.perch?.displayOffset?.()??0)
     :groundContact.height(a.x,a.z)-(sim.land?.height(a.x,a.z)??groundContact.land.height(a.x,a.z));
    for(let i=firstLobe;i<out.length;i++)out[i].bedAligned=true;
    if(dy){
     let skin;
     for(let i=firstLobe;i<out.length;i++){out[i].cy+=dy;skin??=out[i].trunk;}
     if(skin)skin.y+=dy;
    }
   }
   return;
  }

  if (a.speciesId === 'atlantic-stingray') {
   drawStingray(out,a,displayBed,detailFull,detailMid,dens,pushEllipsoid,pushSegment,dimensions);
   return;
  }

  if (a.speciesId === 'bonnethead-shark') {
   drawBonnethead(out,a,detailFull,dens,pushEllipsoid,dimensions);
   return;
  }

  if (a.speciesId === 'dragonlet') {
   const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
   const ws = dimensions.wingSpan * 0.5;
   const perched = a.state === 'perched';
   const dp = a.pitch || 0;
   // Metallic segmented dragonfly abdomen + bulbous thorax + wrap-around eyes
   pushSpanEllipsoid(out, a.x - fx * hl * 0.12, a.y - dp * hl * 0.05, a.z - fz * hl * 0.12, a.x - fx * hl * 1.12, a.y - dp * hl * 0.58, a.z - fz * hl * 1.12, lx * hw * 0.86, 0, lz * hw * 0.86, ht / (hw * 0.86), a.color[0], a.color[1], a.color[2], 0.97 * dens, 0.07, 0, 0.24, 0.26, 0.0, 0.08);
   pushEllipsoid(out, a.x + fx * hl * 0.42, a.y + ht * 0.18, a.z + fz * hl * 0.42, fx * hl * 0.28, 0, fz * hl * 0.28, lx * hw * 1.55, 0, lz * hw * 1.55, 0.95, a.accent[0], a.accent[1], a.accent[2], 0.97 * dens, 0.07, 0, 0.22, 0.32, 0.0, 0.09);
   pushEllipsoid(out, a.x + fx * hl * 0.80, a.y + ht * 0.22, a.z + fz * hl * 0.80, fx * hw * 1.05, 0, fz * hw * 1.05, lx * hw * 1.65, 0, lz * hw * 1.65, 0.85, 0.10, 0.28, 0.34, 0.98 * dens, 0.07, 0, 0.10, 0.18, 0.0, 0.10);
   // Symmetric 4 gossamer wings attached directly to dorsal thorax
   const fore = perched ? -0.18 : (a.wingFore ?? Math.sin(sim.time * 36 + a.id) * 0.30);
   const hind = perched ? -0.26 : (a.wingHind ?? -fore * 0.92);
   for (const s of [-1, 1]) {
    const rfx = a.x + fx * hl * 0.48 + lx * s * hw * 0.65, rfy = a.y + ht * 0.58, rfz = a.z + fz * hl * 0.48 + lz * s * hw * 0.65;
    const rhx = a.x + fx * hl * 0.26 + lx * s * hw * 0.65, rhy = a.y + ht * 0.50, rhz = a.z + fz * hl * 0.26 + lz * s * hw * 0.65;
    pushSpanEllipsoid(out, rfx, rfy, rfz, rfx + lx * s * ws * 1.04 + fx * hw * 0.25, rfy + fore * ws * 0.62, rfz + lz * s * ws * 1.04 + fz * hw * 0.25, fx * hw * 1.48, 0, fz * hw * 1.48, 0.14, 0.76, 0.82, 0.84, 0.60 * dens, 0.50, 0, 0.18, 0.10, 0.62, 0.12);
    pushSpanEllipsoid(out, rhx, rhy, rhz, rhx + lx * s * ws * 0.94 - fx * hw * 0.68, rhy + hind * ws * 0.58, rhz + lz * s * ws * 0.94 - fz * hw * 0.68, fx * hw * 1.68, 0, fz * hw * 1.68, 0.14, 0.74, 0.80, 0.82, 0.58 * dens, 0.52, 0, 0.18, 0.10, 0.62, 0.12);
   }
   return;
  }

  // Size-scaled half-extents for juvenile -> adult growth & new small coastal fauna
  const hl = dimensions.len * 0.5, hw = dimensions.width * 0.5, ht = dimensions.height * 0.5;
  const baseY = a.y;
  const cB = a.color, cA = a.accent;

  if (a.speciesId === 'coquina-clam') {
   if(sim.coquinaValves){
    drawCoquina(out,a,dimensions,dens,detailFull,sim.time,pushEllipsoid,pushSegment);
    return;
   }
   const burrow = clamp((a.burrowDepth ?? 0) / 0.022, 0, 1);
   const cy = baseY;
   const tilt = burrow * 0.78;
   const cT = Math.cos(tilt), sT = Math.sin(tilt);
   // Wedge-shaped glossy pastel aragonite valve tilted into swash when digging
   pushEllipsoid(
    out, a.x, cy, a.z,
    fx * hl * cT, -hl * sT, fz * hl * cT,
    lx * hw, 0, lz * hw,
    ht / Math.max(1e-4, hw),
    cB[0], cB[1], cB[2], 0.97 * dens, 0.07, uw, 0.16, 0.02, 0.0, 0.01
   );
   pushEllipsoid(
    out, a.x - fx * hl * 0.16 * cT, cy + hl * 0.16 * sT + ht * 0.10, a.z - fz * hl * 0.16 * cT,
    fx * hl * 0.62 * cT, -hl * 0.62 * sT, fz * hl * 0.62 * cT,
    lx * hw * 0.86, 0, lz * hw * 0.86,
    0.72,
    cA[0], cA[1], cA[2], 0.94 * dens, 0.07, uw, 0.20, 0.02, 0.0, 0.01
   );
   if (detailFull && burrow < 0.72) {
    // Pale muscular wedge foot + twin short translucent siphons
    pushSegment(out, a.x + fx * hl * 0.45, cy - ht * 0.15, a.z + fz * hl * 0.45, a.x + fx * hl * 0.92, cy - ht * 0.68, a.z + fz * hl * 0.92, hw * 0.26, 0.86, 0.81, 0.72, 0.86 * dens, 0.10, uw, 0.85, 0.28, 0.0, 0.0, 0.0);
    pushSegment(out, a.x - fx * hl * 0.45, cy + ht * 0.12, a.z - fz * hl * 0.45, a.x - fx * hl * 0.78, cy + ht * 0.55, a.z - fz * hl * 0.78, hw * 0.14, 0.88, 0.84, 0.76, 0.82 * dens, 0.12, uw, 0.9, 0.25, 0.0, 0.0, 0.01);
   }
   return;
  }

  if (a.speciesId === 'hermit-crab') {
   return firstHermit(a,{l:hl,w:hw,h:ht},out,pushEllipsoid,pushSegment,dens,uw,detailFull);
  }

  if (a.speciesId === 'tiger-beetle') {
   if(sim.spectralWildlife && a.lifeStage!=='juvenile'){
    beachTigerBeetle(out,a,hl,hw,ht,dens,detailMid,detailFull,pushEllipsoid,pushSegment);
    return;
   }
   const by = baseY + ht * 0.14;
   // Ivory-white elytra abdomen & bronze-green iridescent thorax/head
   pushEllipsoid(out, a.x - fx * hl * 0.16, by, a.z - fz * hl * 0.16, fx * hl * 0.64, 0, fz * hl * 0.64, lx * hw * 0.88, 0, lz * hw * 0.88, (ht * 0.72) / Math.max(1e-4, hw * 0.88), cB[0], cB[1], cB[2], 0.97 * dens, 0.06, uw, 0.26, 0.05, 0.0, 0.02);
   pushSegment(out, a.x - fx * hl * 0.68, by + ht * 0.42, a.z - fz * hl * 0.68, a.x + fx * hl * 0.42, by + ht * 0.42, a.z + fz * hl * 0.42, hw * 0.12, cA[0], cA[1], cA[2], 0.88 * dens, 0.06, uw, 0.55, 0.24, 0.25, 0.0, 0.02);
   const thorax=pushEllipsoid(out, a.x + fx * hl * 0.58, by + ht * 0.06, a.z + fz * hl * 0.58, fx * hl * 0.34, 0, fz * hl * 0.34, lx * hw * 0.68, 0, lz * hw * 0.68, 0.82, cA[0], cA[1], cA[2], 0.96 * dens, 0.06, uw, 0.22, 0.38, 0.0, 0.02);
   const adultCuticle=a.lifeStage!=='juvenile';
   if(thorax && (adultCuticle || !sim.spectralWildlife))thorax.beetleCuticle=true;
   if (detailMid) {
    const footY = baseY - ht * 0.86;
    for (const side of [-1, 1]) {
     for (let k = 0; k < 3; k++) {
      const fOff = (1 - k) * hl * 0.28;
      const stride = Math.sin((a.phase || 0) * 18 + (k + (side > 0 ? 1 : 0)) * Math.PI) * hl * 0.24;
      const hx = a.x + fx * fOff + lx * side * hw * 0.32;
      const hz = a.z + fz * fOff + lz * side * hw * 0.32;
      const tx = hx + lx * side * hw * (1.25 - k * 0.12) + fx * (stride - k * hl * 0.18);
      const tz = hz + lz * side * hw * (1.25 - k * 0.12) + fz * (stride - k * hl * 0.18);
      pushSegment(out, hx, by - ht * 0.12, hz, tx, footY, tz, hw * 0.075, cA[0] * 0.9, cA[1] * 0.95, cA[2] * 0.9, 0.88 * dens, 0.06, uw, 0.9, 0.28, 0.28, 0.0, 0.0);
     }
    }
   }
   if (detailFull) {
    // Pale curved sickle mandibles
    for (const side of [-1, 1]) {
     pushSegment(out, a.x + fx * hl * 0.82 + lx * side * hw * 0.25, by - ht * 0.02, a.z + fz * hl * 0.82 + lz * side * hw * 0.25, a.x + fx * hl * 1.12 + lx * side * hw * 0.05, by - ht * 0.08, a.z + fz * hl * 1.12 + lz * side * hw * 0.05, hw * 0.08, 0.88, 0.85, 0.72, 0.90 * dens, 0.06, uw, 0.85, 0.26, 0.05, 0.0, 0.02);
    }
   }
   return;
  }

  if (a.speciesId === 'racerunner') {
   const firstLobe=out.length;
   const rig=a.stride?.reptile&&a.stride;
   if(rig&&a.lifeStage!=='juvenile'){
    drawRacerunner(a,out,pushSegment,pushEllipsoid,dens,uw,detailMid,detailFull);
    joinBodySkin(out,firstLobe,a,detailFull,false,dimensions);
    return;
   }
   // Smooth connected serpentine spine: snout -> striped trunk -> tapering whip tail
   // The original four-station skin (7160730). On the live beach the
   // snout looks around and each tail link can move out of the sand plane.
   const frame=rig&&reptileFrame(a),aim=rig&&reptileHead(a);
   const rawNodes=a.lizardSpine?.nodes;
   const hasValidSpine = Array.isArray(rawNodes) && rawNodes.length >= 4 && Number.isFinite(rawNodes[0]?.x) && Number.isFinite(rawNodes[rawNodes.length - 1]?.x);
   const nCount = hasValidSpine ? rawNodes.length : 6;
   const getN = (i) => {
    if (hasValidSpine) {
     const nd = rawNodes[i];
     return { x: nd.x, y: Math.max(nd.y ?? baseY, baseY - ht * 0.15), z: nd.z };
    }
    const u = i / (nCount - 1);
    const wave = Math.sin((a.phase || 0) * 11 - u * 4.4) * hw * (0.25 + u * 0.95);
    const back = (0.58 - u * 1.72) * hl;
    return { x: a.x + fx * back + lx * wave, y: baseY - ht * 0.08 * u, z: a.z + fz * back + lz * wave };
   };
   const n0=rig?aim.head:getN(0),n1=rig?axisPoint(a,(.34-.33)*.92*frame.length,0):getN(1);
   const n2=rig?axisPoint(a,frame.root,0):getN(2);
   // Narrow pointed wedge snout
   const tip=aim?aim.nose:{x:n0.x+fx*hl*.22,y:n0.y+ht*.04,z:n0.z+fz*hl*.22};
   pushSegment(out, tip.x,tip.y,tip.z, n0.x, n0.y + ht * 0.08, n0.z, hw * 0.62, cB[0], cB[1], cB[2], 0.96 * dens, 0.06, uw, 0.78, 0.34, 0.02, 0.0, 0.02);
   // Dark striped trunk segments
   pushSegment(out, n0.x, n0.y + ht * 0.06, n0.z, n1.x, n1.y + ht * 0.05, n1.z, hw * 0.88, 0.24, 0.24, 0.17, 0.97 * dens, 0.06, uw, 0.72, 0.38, 0.02, 0.0, 0.02);
   pushSegment(out, n1.x, n1.y + ht * 0.05, n1.z, n2.x, n2.y, n2.z, hw * 0.78, 0.24, 0.24, 0.17, 0.96 * dens, 0.06, uw, 0.74, 0.38, 0.02, 0.0, 0.02);
   // The old markings sat inside the smooth body. Keep the contrast
   // low where a flexed trunk exposes them, developing it during growth.
   const stripe=rig?cA.map((v,i)=>lerp(v,i===2?.17:.24,frame.juvenile)):cA;
   for (const side of [-1, 1]) {
    if(rig){
     // Keep pigment inside each trunk section as the animal flexes.
     // A single straight chord can leave the skin entirely on a turn.
     if(frame.juvenile===1)continue;
     const mark=(p,q,u,v)=>{
      const line=t=>[lerp(p.x,q.x,t)+lx*side*hw*u,lerp(p.y,q.y,t)+ht*v,lerp(p.z,q.z,t)+lz*side*hw*u];
      pushSegment(out,...line(.14),...line(.86),hw*.22*(1-frame.juvenile),...stripe,.92*dens,.06,uw,.65,.34,0,0,.02);
     };
     mark(n0,n1,.42,.36);mark(n1,n2,.36,.28);
    }else pushSegment(out, n0.x + lx * side * hw * 0.42, n0.y + ht * 0.36, n0.z + lz * side * hw * 0.42, n2.x + lx * side * hw * 0.36, n2.y + ht * 0.28, n2.z + lz * side * hw * 0.36, hw * 0.22, cA[0], cA[1], cA[2], 0.92 * dens, 0.06, uw, 0.65, 0.34, 0.0, 0.0, 0.02);
   }
   // Tapering whip tail
   if(rig)drawWhiptail(a,out,pushSegment,dens,uw,n2,cB);
   else for (let i = 2; i < nCount - 1; i++) {
    const p = getN(i), q = getN(i + 1);
    const tFrac = (i - 2) / Math.max(1, nCount - 3);
    const rad = hw * (0.52 * (1 - tFrac * 0.72));
    const tr = cB[0] * (1 - tFrac * 0.2) + 0.56 * tFrac * 0.25;
    const tg = cB[1] * (1 - tFrac * 0.1) + 0.60 * tFrac * 0.25;
    const tb = cB[2] + 0.22 * tFrac;
    pushSegment(out, p.x, p.y, p.z, q.x, q.y, q.z, Math.max(0.0025, rad), tr, tg, tb, 0.92 * dens, 0.07, uw, 0.92, 0.40, 0.0, 0.0, 0.02);
   }
   if(detailMid&&rig){
    // Preserve the broad simple limbs, with their ends on the actual
    // planted contacts. A flexed knee needs a second span.
    for(const [i,f] of rig.feet.entries()){
     const rear=frame.feet[i].rear,k=rear?.88:.9,r=hw*(rear?.28:.22);
     const stroke=(x,y,z,u,v,w)=>pushSegment(out,x,y,z,u,v,w,r,cB[0]*k,cB[1]*k,cB[2]*k,
      (rear?.93:.92)*dens,.06,uw,.88,.36);
     stroke(f.hx,f.hy,f.hz,f.kx,f.ky,f.kz);
     stroke(f.kx,f.ky,f.kz,f.x,f.y,f.z);
    }
   }else if (detailMid) {
    const footY = baseY - ht * 0.82;
    const gSwing = Math.sin((a.phase || 0) * 12) * hl * 0.14;
    for (const side of [-1, 1]) {
     // Forelimb & larger muscular hindlimb anchored flush to sand
     const fFoot = gSwing * side;
     pushSegment(out, n0.x - fx * hl * 0.06 + lx * side * hw * 0.55, n0.y - ht * 0.05, n0.z - fz * hl * 0.06 + lz * side * hw * 0.55, n0.x + fx * fFoot + lx * side * hw * 1.45, footY, n0.z + fz * fFoot + lz * side * hw * 1.45, hw * 0.22, cB[0] * 0.9, cB[1] * 0.9, cB[2] * 0.9, 0.92 * dens, 0.06, uw, 0.88, 0.36, 0.0, 0.0, 0.0);
     pushSegment(out, n2.x + fx * hl * 0.08 + lx * side * hw * 0.58, n2.y - ht * 0.06, n2.z + fz * hl * 0.08 + lz * side * hw * 0.58, n2.x - fx * fFoot - fx * hl * 0.12 + lx * side * hw * 1.72, footY, n2.z - fz * fFoot - fz * hl * 0.12 + lz * side * hw * 1.72, hw * 0.28, cB[0] * 0.88, cB[1] * 0.88, cB[2] * 0.88, 0.93 * dens, 0.06, uw, 0.88, 0.36, 0.0, 0.0, 0.0);
    }
   }
   if(rig)for(let i=firstLobe;i<out.length;i++)out[i].micro=true;
   joinBodySkin(out,firstLobe,a,detailFull,false,dimensions);
   return;
  }

  if(a.arrow)return drawArrow(a,out,dens,!cameraPos||dist<2,pushSegment,pushEllipsoid);
  if (a.speciesId === 'grass-shrimp') {
   // Strictly uw = 1.0 & soft <= 0.20 so zero underwater soft-edge halo artifacts
   const flip = clamp(a.tailFlex ?? 0, 0, 1);
   // Translucent glass cephalothorax & anterior carapace
   pushEllipsoid(out, a.x + fx * hl * 0.18, a.y + ht * 0.12, a.z + fz * hl * 0.18, fx * hl * 0.44, 0, fz * hl * 0.44, lx * hw * 0.85, 0, lz * hw * 0.85, 0.92, cB[0], cB[1], cB[2], 0.62 * dens, 0.12, uw, 0.14, 0.02, 0.25, 0.02);
   // Arched flexed abdomen tapering to uropod tail fan (curls sharply during caridoid escape)
   const midY = a.y + ht * (0.16 - 0.55 * flip);
   const tailY = a.y - ht * (0.28 + 0.95 * flip);
   const tailFwd = -hl * (0.85 - 0.68 * flip);
   pushSegment(out, a.x + fx * hl * 0.02, a.y + ht * 0.12, a.z + fz * hl * 0.02, a.x - fx * hl * 0.42, midY, a.z - fz * hl * 0.42, hw * 0.72, cB[0], cB[1], cB[2], 0.58 * dens, 0.12, uw, 0.88, 0.14, 0.02, 0.25, 0.02);
   pushSegment(out, a.x - fx * hl * 0.42, midY, a.z - fz * hl * 0.42, a.x + fx * tailFwd, tailY, a.z + fz * tailFwd, hw * 0.52, cA[0], cA[1], cA[2], 0.60 * dens, 0.14, uw, 0.45, 0.16, 0.02, 0.22, 0.02);
   if (detailFull) {
    const sweep=Math.sin(a.gazeYaw||0)*(a.gazeWeight||0)*.85;
    // Dark stalked eyes (`soft: 0.06` crisp sphere) + delicate swept-back antennae
    for (const side of [-1, 1]) {
     pushEllipsoid(out, a.x + fx * hl * 0.56 + lx * side * hw * 0.42, a.y + ht * 0.26, a.z + fz * hl * 0.56 + lz * side * hw * 0.42, fx * hw * 0.26, 0, fz * hw * 0.26, lx * hw * 0.26, 0, lz * hw * 0.26, 1.0, 0.09, 0.09, 0.10, 0.94 * dens, 0.06, uw, 0.12, 0.10, 0.0, 0.02);
     pushSegment(out, a.x + fx * hl * 0.58, a.y + ht * 0.15, a.z + fz * hl * 0.58, a.x - fx * hl * 0.65 + lx * (side+sweep) * hw * 1.9, a.y + ht * 0.42, a.z - fz * hl * 0.65 + lz * (side+sweep) * hw * 1.9, hw * 0.10, cA[0], cA[1], cA[2], 0.45 * dens, 0.14, uw, 0.9, 0.18, 0.0, 0.20, 0.02);
    }
   }
   return;
  }

  if (a.speciesId === 'marsh-periwinkle') {
   // Pale ribbed conical shell seated cleanly on substrate/stem
   const by = baseY;
   pushEllipsoid(out, a.x, by - ht * 0.10, a.z, fx * hw * 0.92, 0, fz * hw * 0.92, lx * hw * 0.92, 0, lz * hw * 0.92, 0.92, cB[0], cB[1], cB[2], 0.97 * dens, 0.07, uw, 0.56, 0.0, 0.0, 0.0);
   pushSegment(out, a.x, by + ht * 0.05, a.z, a.x - fx * hl * 0.35, by + ht * 0.88, a.z - fz * hl * 0.35, hw * 0.58, cA[0], cA[1], cA[2], 0.96 * dens, 0.07, uw, 0.95, 0.54, 0.0, 0.0, 0.0);
   if (detailFull) {
    // Moist pale muscular foot + twin cephalic tentacles
    pushEllipsoid(out, a.x + fx * hl * 0.14, by - ht * 0.72, a.z + fz * hl * 0.14, fx * hl * 0.62, 0, fz * hl * 0.62, lx * hw * 0.72, 0, lz * hw * 0.72, 0.25, 0.76, 0.72, 0.64, 0.88 * dens, 0.12, uw, 0.32, 0.0, 0.0, 0.0);
    for (const side of [-1, 1]) {
     pushSegment(out, a.x + fx * hl * 0.42 + lx * side * hw * 0.22, by - ht * 0.45, a.z + fz * hl * 0.42 + lz * side * hw * 0.22, a.x + fx * hl * 0.78 + lx * side * hw * 0.46, by - ht * 0.15, a.z + fz * hl * 0.78 + lz * side * hw * 0.46, hw * 0.09, 0.66, 0.62, 0.54, 0.86 * dens, 0.10, uw, 0.9, 0.34, 0.0, 0.0, 0.0);
    }
   }
   return;
  }

  const firstLobe=out.length;
  // Fish share articulated spine segments and species-specific proportions.
  const shaped=sim.shapedFish&&fishProfiles[a.speciesId];
  if(shaped||(predators[a.speciesId] && a.fishSpine && detailMid)){
   if(shaped)drawCoastalFish(out,a,dimensions.len,dens,dist,pushEllipsoid);
   else drawInshoreFish(out,a,dens,detailFull,dimensions);
   pitchFishLobes(out,firstLobe,a);
   if(a.speciesId==='southern-flounder'&&a.state==='ambushing'){
    const lift=Math.max(0,a.y-a.bedY-Math.max(.01,.46*dimensions.height));
    seatOnBed(out,firstLobe,a,displayBed,.4*dimensions.height+lift,Math.max(0,1-lift/.12),dimensions);
   }
   return;
  }
  const bank = a.roll || 0;
  const isAnchovy = a.speciesId === 'baitfish';
  const isPompano = a.speciesId === 'pompano';
  const isPinfish = a.speciesId === 'pinfish';
  const isKillifish = a.speciesId === 'killifish';
  const bodyRough = isAnchovy ? 0.16 : (isPompano ? 0.16 : (isPinfish ? 0.20 : 0.22));
  const bodyMetal = isAnchovy ? 0.30 : (isPompano ? 0.22 : (isPinfish ? 0.14 : 0.04));
  const nodes = a.fishSpine?.nodes;
  if (nodes && (!cameraPos || dist < 18)) {
   const n0 = nodes[0], n1 = nodes[1], n2 = nodes[2], n3 = nodes[3];
   // Continuous overlapping spine segments n0 -> n1 -> n2 -> n3
   pushSpanEllipsoid(out, n0.x + n0.fx * hl * 0.14, a.y + ht * 0.05, n0.z + n0.fz * hl * 0.14, n1.x - n1.fx * hl * 0.10, a.y + ht * 0.06, n1.z - n1.fz * hl * 0.10, n0.lx * hw, bank * hw * 0.6, n0.lz * hw, ht / hw, a.color[0], a.color[1], a.color[2], 0.97 * dens, 0.06, uw, bodyRough, bodyMetal, 0.0, 0.06);
   pushSpanEllipsoid(out, n0.x + n0.fx * hl * 0.08, a.y - ht * 0.22, n0.z + n0.fz * hl * 0.08, n1.x - n1.fx * hl * 0.08, a.y - ht * 0.20, n1.z - n1.fz * hl * 0.08, n0.lx * hw * 0.92, bank * hw * 0.5, n0.lz * hw * 0.92, (ht * 0.64) / (hw * 0.92), a.accent[0], a.accent[1], a.accent[2], 0.96 * dens, 0.06, uw, bodyRough, bodyMetal * 0.85, 0.0, 0.04);
   pushSpanEllipsoid(out, n1.x + n1.fx * hl * 0.12, a.y + ht * 0.02, n1.z + n1.fz * hl * 0.12, n2.x - n2.fx * hl * 0.10, a.y, n2.z - n2.fz * hl * 0.10, n2.lx * hw * 0.74, bank * hw * 0.4, n2.lz * hw * 0.74, (ht * 0.80) / (hw * 0.74), a.color[0] * 0.82 + a.accent[0] * 0.18, a.color[1] * 0.82 + a.accent[1] * 0.18, a.color[2] * 0.82 + a.accent[2] * 0.18, 0.96 * dens, 0.06, uw, bodyRough + 0.02, bodyMetal * 0.7, 0.0, 0.05);
   if (detailFull) {
    for (const s of [-1, 1]) {
     pushEllipsoid(out, n0.x - n0.fx * hl * 0.06 + n0.lx * s * hw * 0.86, a.y + ht * 0.16, n0.z - n0.fz * hl * 0.06 + n0.lz * s * hw * 0.86, n0.fx * hw * 0.24, 0, n0.fz * hw * 0.24, n0.lx * hw * 0.18, 0, n0.lz * hw * 0.18, 0.9, 0.03, 0.03, 0.035, 0.98 * dens, 0.06, uw, 0.10, 0.0, 0.0, 0.07);
    }
    if (isPompano) {
     pushSpanEllipsoid(out, n1.x + n1.fx * hl * 0.08, a.y + ht * 0.56, n1.z + n1.fz * hl * 0.08, n1.x - n1.fx * hl * 0.34, a.y + ht * 1.56, n1.z - n1.fz * hl * 0.34, n1.fx * hl * 0.20, 0, n1.fz * hl * 0.20, 0.16, a.color[0] * 0.80, a.color[1] * 0.84, a.color[2] * 0.88, 0.94 * dens, 0.07, uw, 0.22, 0.12, 0.0, 0.09);
     pushSpanEllipsoid(out, n1.x, a.y - ht * 0.42, n1.z, n2.x - n2.fx * hl * 0.22, a.y - ht * 1.18, n2.z - n2.fz * hl * 0.22, n1.fx * hl * 0.18, 0, n1.fz * hl * 0.18, 0.16, a.accent[0] * 0.88, a.accent[1] * 0.88, a.accent[2] * 0.82, 0.94 * dens, 0.07, uw, 0.24, 0.10, 0.0, 0.07);
    } else if (isPinfish) {
     const midX = (n0.x + n1.x) * 0.5, midZ = (n0.z + n1.z) * 0.5;
     pushEllipsoid(out, midX - n0.fx * hl * 0.04, a.y + ht * 0.22, midZ - n0.fz * hl * 0.04, n0.fx * hl * 0.14, 0, n0.fz * hl * 0.14, n0.lx * hw * 1.04, 0, n0.lz * hw * 1.04, 0.65, 0.08, 0.09, 0.07, 0.95 * dens, 0.07, uw, 0.24, 0.0, 0.0, 0.06);
     pushEllipsoid(out, n1.x, a.y + ht * 0.84, n1.z, n1.fx * hl * 0.36, 0, n1.fz * hl * 0.36, n1.lx * (-bank * hw * 0.5), ht * 0.38, n1.lz * (-bank * hw * 0.5), 0.18, 0.72, 0.76, 0.54, 0.94 * dens, 0.07, uw, 0.24, 0.0, 0.0, 0.08);
    }
   }
   // Tail fin rooted into peduncle n2 -> n3
   if (isKillifish) {
    pushSpanEllipsoid(out, n2.x, a.y, n2.z, n3.x - n3.fx * hl * 0.26, a.y, n3.z - n3.fz * hl * 0.26, n3.lx * hw * 0.28, 0, n3.lz * hw * 0.28, (ht * 1.18) / (hw * 0.28), a.accent[0] * 0.84, a.accent[1] * 0.84, a.accent[2] * 0.78, 0.94 * dens, 0.07, uw, 0.24, 0.0, 0.0, 0.05);
   } else {
    pushSpanEllipsoid(out, n2.x, a.y, n2.z, n3.x - n3.fx * hl * 0.30, a.y + ht * 0.52, n3.z - n3.fz * hl * 0.30, n3.lx * hw * 0.20, 0, n3.lz * hw * 0.20, (ht * 0.42) / (hw * 0.20), a.accent[0] * 0.90, a.accent[1] * 0.90, a.accent[2] * 0.86, 0.94 * dens, 0.07, uw, 0.22, bodyMetal * 0.6, 0.0, 0.06);
    pushSpanEllipsoid(out, n2.x, a.y, n2.z, n3.x - n3.fx * hl * 0.30, a.y - ht * 0.52, n3.z - n3.fz * hl * 0.30, n3.lx * hw * 0.20, 0, n3.lz * hw * 0.20, (ht * 0.42) / (hw * 0.20), a.accent[0] * 0.90, a.accent[1] * 0.90, a.accent[2] * 0.86, 0.94 * dens, 0.07, uw, 0.22, bodyMetal * 0.6, 0.0, 0.04);
   }
  } else {
   pushEllipsoid(out, a.x + fx * hl * 0.16, a.y, a.z + fz * hl * 0.16, fx * hl * 0.64, 0, fz * hl * 0.64, lx * hw, 0, lz * hw, ht / hw, a.color[0], a.color[1], a.color[2], 0.96 * dens, 0.06, uw, bodyRough, bodyMetal, 0.0, 0.06);
   pushEllipsoid(out, a.x + fx * hl * 0.10, a.y - ht * 0.24, a.z + fz * hl * 0.10, fx * hl * 0.52, 0, fz * hl * 0.52, lx * hw * 0.92, 0, lz * hw * 0.92, (ht * 0.62) / (hw * 0.92), a.accent[0], a.accent[1], a.accent[2], 0.95 * dens, 0.06, uw, bodyRough, bodyMetal * 0.8, 0.0, 0.04);
  }
  pitchFishLobes(out,firstLobe,a);
  joinBodySkin(out,firstLobe,a,detailFull,false,dimensions);
}

function uploadEllipsoidInstance(buffers, idx, e) {
 const {center:dstCenter, axis:dstAxis, side:dstSide, tint:dstTint, props:dstProps, mat:dstMat, core, axisFrame:axis}=buffers;
 const i3 = idx * 3, i4 = idx * 4;
 dstCenter[i3] = e.cx; dstCenter[i3 + 1] = e.cy; dstCenter[i3 + 2] = e.cz;
 dstAxis[i3] = e.ax; dstAxis[i3 + 1] = e.ay; dstAxis[i3 + 2] = e.az;
 dstSide[i3] = e.sx; dstSide[i3 + 1] = e.sy; dstSide[i3 + 2] = e.sz;
 dstTint[i4] = e.r; dstTint[i4 + 1] = e.g; dstTint[i4 + 2] = e.b;
 // Zero brush marks sub-centimetre detail. Its covariance needs finer tolerances.
 dstTint[i4 + 3] = e.mottle ? -.002 : e.veil ? -.001 : e.micro ? 0 : e.plumage ? (e.shortDown?.82:.94) : .09 + .31 * e.rough;
 dstProps[i4] = e.thirdRatio; dstProps[i4 + 1] = e.density; dstProps[i4 + 2] = e.skinParent!==undefined?-e.soft:e.soft; dstProps[i4 + 3] = e.bedAligned ? -1-e.underwater : e.underwater;
 const trunk=e.trunk;
 core[i4+3]=trunk?.width ?? 0;
 if(e.fish){core.set(e.fish.tag,i4);axis.set(e.fish.frame,i4);buffers.mate.set(e.fish.mate,i4);}
 if(e.mouse){core.set(e.mouse.tag,i4);axis.set(e.mouse.frame,i4);buffers.mate.set(e.mouse.pose,i4);}
 if(e.featherRoot||e.down?.plume){
  const p=e.featherRoot??e;
  core[i4]=p.cx;core[i4+1]=p.cy;core[i4+2]=p.cz;core[i4+3]=-.25;
  axis[i4+3]=e.barbSeed??(p.down.ordinal+p.down.rank);
 }
 else if(e.bird){core.set(e.bird.tag,i4);axis.set(e.bird.frame,i4);buffers.mate.set(e.bird.pose,i4);}
 if(e.scaleWing){
  core.set([+e.scaleWing.fore,e.scaleWing.side,e.scaleWing.pattern??0,-9.5],i4);
  axis.set(e.scaleWing.frame,i4);
 }
 if(e.terrapin)core.set(e.terrapin.tag,i4);
 if(e.barnacle)core.set(e.barnacle,i4);
 if(e.bandPigment||e.spotPigment){
  core.set([...(e.spotPigment??e.bandPigment),e.spotPigment?-.6875:-.625],i4);
  const u=1/(e.ax**2+e.ay**2+e.az**2),v=1/(e.sx**2+e.sy**2+e.sz**2);
  axis.set([e.ax*u,e.ay*u,e.az*u,e.bandSpacing??0],i4);
  buffers.mate.set([e.sx*v,e.sy*v,e.sz*v,e.spotSeed??0],i4);
 }
 if(e.reefPigment){
  const [u,v,k,f,seed,bars]=e.reefPigment;
  core.set([u,v,k,-.75],i4);axis.set([f,seed,bars,0],i4);
 }
 if(e.valve)core.set(e.valve,i4);
 if(e.clam)core.set(e.clam,i4);
 if(e.relief)core.set(e.relief,i4);
 if(e.cowl)core.set(e.cowl,i4);
 if(e.seaForm){
  // The two passes share an instance attribute. Opaque geometry
  // carries dimensions, thin volumes carry optical properties.
  const {tag,frame,aux,design,optics}=e.seaForm;
  core.set(tag,i4);
  if(design!==undefined)core[i4+1]=design;
  if(frame)axis.set(frame,i4);
  if(aux||optics)buffers.mate.set(optics??aux,i4);
 }
 if(e.porcelain){
  core.set(e.porcelain.shape,i4);
  buffers.mate.set(e.mouth,i4);
 }
 if(e.eye){
  const r=Math.hypot(e.ax,e.az);
  core.set([e.ax/r,e.az/r,1/r,-.5],i4);
 }
 if(e.iris){
  const l=Math.hypot(e.ax,e.az),w=Math.hypot(e.sx,e.sz);
  core.set([e.iris.f,e.iris.h,e.iris.side,-3.375],i4);
  buffers.mate[i4]=e.iris.sclera?2:e.iris.round?1:0;
  axis.set([e.ax/l,e.az/l,1/l,1/w],i4);
 }
 if(e.aggregate){
  core[i4]=e.aggregate.x;core[i4+1]=e.aggregate.y;core[i4+2]=e.aggregate.z;
 }
 if(e.coquina){core[i4]=e.coquina;core[i4+3]=-4;}
 if(e.nx !== undefined){
  core[i4]=e.nx;core[i4+1]=e.ny;core[i4+2]=e.nz;core[i4+3]=e.skin?-3:e.bend?-2:-1;
  if(e.bend)axis.set(e.bend,i4);
  if(e.etch){
   core[i4+3]=e.checkered?-3.125:-3.25;
   buffers.mate.set(e.etch,i4);
   buffers.mate[i4+3]=e.grainScale??0;
  }
 }
 if(e.featherMark){
  // Pigment in the lobe's forward and vertical coordinates. A head
  // carries the mark through gaze shifts with no extra raised geometry.
  const scale=1/(e.ax*e.ax+e.az*e.az);
  core.set([...e.featherMark.tint,-.875],i4);
  axis.set([e.ax*scale,1/(Math.hypot(e.sx,e.sz)*e.thirdRatio),e.az*scale,e.featherMark.kind],i4);
 }else if (trunk) {
  core[i4]=trunk.x;core[i4+1]=trunk.y;core[i4+2]=trunk.z;
  axis[i4]=trunk.forwardX;axis[i4+1]=trunk.forwardZ;
  axis[i4+2]=trunk.length;axis[i4+3]=trunk.height;
 }
 if(e.mate){
  // A negative fourth component selects the adjacent part's full posed
  // basis instead of the approximate horizontal torso frame.
  const b=e.mate,w=Math.hypot(b.sx,b.sy,b.sz),m=buffers.mate;
  core[i4]=b.cx;core[i4+1]=b.cy;core[i4+2]=b.cz;core[i4+3]=w;
  axis[i4]=b.ax;axis[i4+1]=b.ay;axis[i4+2]=b.az;axis[i4+3]=-w*b.thirdRatio;
  m[i4]=b.sx/w;m[i4+1]=b.sy/w;m[i4+2]=b.sz/w;
  m[i4+3]=packJoinPigment(b);
 }
 dstMat[i4] = e.rough ?? 0.42; dstMat[i4 + 1] = e.metal ?? 0.0; // Opaque eye lenses reuse the negative half of the transmission channel.
 if(e.squidIridophore)buffers.mate[i4]=e.coverage??.76;
 // Structural plates use the spare pose attribute for the finish and
 // physical pore pitch. Their local frame comes from the Gaussian axes.
 if(e.poreSpacing)buffers.mate.set([e.coating,(e.opticalScale??1)*e.spacing,e.poreSpacing,0],i4);
 dstMat[i4 + 2] = e.poreSpacing ? -4 : e.squidIridophore ? -2-(e.spacing??1) : e.beetleCuticle ? -2 : e.retroreflection ? -e.retroreflection : e.trans ?? 0.0; dstMat[i4 + 3] = e.bedClear ?? 0.05;
}

function updateFaunaInstances(mesh, count) {
 mesh.visible = count > 0;
 mesh.geometry.instanceCount = count;
 if (!count) return;
 for (const attribute of Object.values(mesh.geometry.attributes)) {
  if (!attribute.isInstancedBufferAttribute) continue;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
 }
}

export class CoastalFaunaView {
 constructor(view, lighting) {
  this.view = view;
  this.sim = new CoastalFaunaSim(2187);
  this.sim.spectralWildlife=!!view.spectralOptics;
  this.sim.smallBedWildlife=!!view.islandShore;
  this.sim.articulatedBirds=this.sim.articulatedWorms=!!view.islandShore;
  this.sim.habitatTravel=!!view.islandShore;
  this.sim.sketchWildlife=!!view.sketchWildlife;
  this.sim.subtidalLife=this.sim.sketchWildlife&&!!view.islandShore;
  this.sim.pelagicNight=this.sim.subtidalLife;
  this.sim.marineCarrion=!!view.islandShore;
  this.sim.joinAnimals=!!view.liveStudio;
  if(view.liveStudio)this.visibility=new PoseVisibility();
  this.sim.alignNests=!!view.islandShore;
  this.sim.nestCare=!!view.islandShore;
  this.sim.speciesCare=!!view.islandShore;
  this.sim.coquinaValves=!!view.islandShore;
  this.sim.shapedFish=!!view.islandShore;
  this.sim.shapedBeachBirds=!!view.islandShore;
  this.sim.shapedBeachMouse=!!view.islandShore;
  this.sim.shapedTerrapin=!!view.islandShore;
  this.ellipsoids = [];
  this.hover = new WildlifeHover({surfacePicking:!!view.islandShore});
  this.maxDist = 68;
  this._activeLand = null;

  const initInstanced = (capacity) => {
   const g = new T.InstancedBufferGeometry();
   g.setIndex([0, 1, 2, 0, 2, 3]);
   g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
   const bufs = {
    center: new Float32Array(capacity * 3),
    axis: new Float32Array(capacity * 3),
    side: new Float32Array(capacity * 3),
    tint: new Float32Array(capacity * 4),
    props: new Float32Array(capacity * 4),
    mat: new Float32Array(capacity * 4),
    mate:new Float32Array(capacity*4), core: new Float32Array(capacity * 4), axisFrame: new Float32Array(capacity * 4),
   };
   g.setAttribute('instCenter', new T.InstancedBufferAttribute(bufs.center, 3).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instAxis', new T.InstancedBufferAttribute(bufs.axis, 3).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instSide', new T.InstancedBufferAttribute(bufs.side, 3).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instTint', new T.InstancedBufferAttribute(bufs.tint, 4).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instProps', new T.InstancedBufferAttribute(bufs.props, 4).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instCore', new T.InstancedBufferAttribute(bufs.core, 4).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instFrame', new T.InstancedBufferAttribute(bufs.axisFrame, 4).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instMate',new T.InstancedBufferAttribute(bufs.mate,4).setUsage(T.DynamicDrawUsage));
   g.setAttribute('instMat', new T.InstancedBufferAttribute(bufs.mat, 4).setUsage(T.DynamicDrawUsage));
   g.instanceCount = 0;
   return {g, bufs};
  };

  const opaque = initInstanced(MAX_FAUNA_ELLIPSOIDS);
  // Reserve down separately so a close bird can't displace another animal.
  if(view.islandShore)this.featherCoat=new FeatherCoat();
  const softCapacity=MAX_SOFT_FAUNA_ELLIPSOIDS+(this.featherCoat?downLimit:0);
  const soft = initInstanced(softCapacity);
  this.geometry = opaque.g;
  this.skinBuffers=opaque.bufs;this.softSkinBuffers=soft.bufs;

  this.softGeometry = soft.g;
  this.softForward = new T.Vector3();
  this.softRows = [];
  this.softOrder = new Uint32Array(softCapacity);
  this.softDepth = new Float64Array(softCapacity);
  this.farFirst = (a,b) => this.softDepth[b] - this.softDepth[a];

  const g = opaque.g;

  if(view.islandShore){
   this.organismSurfaces=new OrganismSurfaces();
   this.sim.birdMaterials=birdMaterials;
  }
  this.uniforms = {
   ...this.organismSurfaces?.uniforms,
   ...wetlandSurfaceUniforms(),
   ...(view.islandShore?fishUniforms:{}),
   ...view.uniforms,
   sunDirection: view.uniforms.sunDirection ?? {value: new T.Vector3(-0.6, 1, 0.5).normalize()},
   sunColor: view.uniforms.sunColor ?? {value: new T.Color(1.1, 1.02, 0.88)},
   hazeColor: view.uniforms.hazeColor ?? {value: new T.Color(0.38, 0.45, 0.48)},
   hazeDensity: view.uniforms.hazeDensity ?? {value: 1},
   fadeDistance: {value: this.maxDist * 2.5},
   ...(view.islandShore?{wallColor:{value:null},wallDepth:{value:null},wallBackground:{value:false},surroundingIndex:{value:1.333}}:{}),
  };

  const vertexShader = projectionGLSL(this.uniforms)+(view.islandShore?'#define ISLAND_GRID 1\n':'')+wetlandSurfaceGLSL + coastalCovarianceFrame + shellFrameGLSL + `
   attribute vec3 instCenter, instAxis, instSide;
   ${view.islandShore?tissueFormsGLSL:''}
   attribute vec4 instTint,instCore,instFrame;
   attribute vec4 instProps, instMat, instMate;
   uniform vec2 viewport;
   uniform float fadeDistance;
   varying vec2 vGaussian;
   varying vec4 vCore,vFrame,vMate;
   flat varying vec3 vJoinTint;
   varying float vJoinRadius;
   varying vec4 vBrush;
   varying vec3 vTint, vCenter, vRimWorld, vRimNormal, vFlatN, vDomeNormal;
   varying vec2 vBrushFront;
   varying vec4 vMat;
   varying float vThick, vDensity, vSoft, vUnderwater, vFlatBlend;
   void main() {
    vec3 centerW = instCenter;
    #ifdef THIN_TISSUE
     // Down shares the skin's terrain displacement and grid shift. Keep
     // subpixel separation between barbs even at coarse wobble settings.
     bool down=instCore.w==-.25;
     if(down)centerW=instCore.xyz;
    #endif
    if (useWetlandSurface && instProps.w >= 0.) {
     float hBase = landHeight(centerW.xz);
     float groundSeat = 1.0 - smoothstep(0.32, 0.90, centerW.y - hBase);
     if (groundSeat > 0.001) {
      centerW.y += wetlandSurfaceDelta(centerW.xz, hBase) * groundSeat;
     }
    }
    #ifdef THIN_TISSUE
     vec3 anchor=centerW;
     if(down)centerW+=instCenter-instCore.xyz;
    #endif
    float dist = length(cameraPosition - centerW);
    if (instProps.y <= 0.002 || dist > fadeDistance + 4.0) {
     gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
     vDensity = 0.0;
     return;
    }
    vec3 crossAS = cross(instAxis, instSide);
    float cLen = length(crossAS);
    vec3 thirdDir = cLen > (instTint.a==0.0 ? 1e-15 : 1e-6) ? (crossAS / cLen) : vec3(0.0, 1.0, 0.0);
    float lA = length(instAxis), lB = length(instSide);
    float lC = max(instTint.a==0.0 ? 1e-7 : 1e-4, lB * max(0.05, instProps.x));
    vec3 third = thirdDir * lC;
    float reach = 2.6 * (lA + lB + lC);
    vec4 v = viewMatrix * vec4(centerW, 1.0);
    float z = -v.z;
    bool vaulted=(instCore.w == -11.125||instCore.w == -11.375)&&instCore.z>7.;
    // The tangent projection of a covariance is unbounded from
    // inside. In that case bound it by the viewport and clip each ray.
    bool interior=vaulted&&dist<2.25*lA;
    if (!interior&&(z < 0.03 || any(greaterThan(abs(v.xy), (z + reach) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]) + reach)))) {
     gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
     vDensity = 0.0;
     return;
    }
    if(interior)z=max(z,lA);
    mat3 M = mat3(instAxis, instSide, third);
    mat3 basis = mat3(viewMatrix) * M;
    vec2 slope = v.xy / z;
    #ifdef ISLAND_GRID
     // At grazing angles a near-camera patch can be entirely offscreen
     // while its projected covariance diverges. Linearize at the nearest
     // visible ray, leaving the projected center and depth unchanged.
     vec2 limit = 1. / vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
     slope = clamp(slope,-limit,limit);
    #endif
    vec3 px = vec3(1.0, 0.0, slope.x) * basis * (0.5 * projectionMatrix[0][0] * viewport.x / z);
    vec3 py = vec3(0.0, 1.0, slope.y) * basis * (0.5 * projectionMatrix[1][1] * viewport.y / z);
    float xx = dot(px, px) + 0.28, yy = dot(py, py) + 0.28, xy = dot(px, py);
    float a = sqrt(xx), b = xy / a;
    float minor = sqrt(max(0.005, yy - b * b));
    float softC = clamp(abs(instProps.z), 0.0, 1.0);
    float cutoff = mix(1.65, 2.25, softC)+(instCore.w>0.?.40:0.);
    #ifdef COASTAL_AGGREGATES
     cutoff=3.;
    #endif
    vGaussian = position.xy * cutoff;
    vec2 off = vec2(a * vGaussian.x, b * vGaussian.x + minor * vGaussian.y);
    vec4 clip = rasterClip(projectionMatrix * v);
    #ifdef THIN_TISSUE
     if(down){
      clip=projectionMatrix*v;
      clip.xy+=rasterShift(projectionMatrix*(viewMatrix*vec4(anchor,1.)))*clip.w;
     }
    #endif
    clip.xy += off * 2.0 / viewport * clip.w;
    gl_Position = clip;

    vec3 sNorm = px * (position.x / a) + (py - px * (b / a)) * (position.y / minor);
    vec3 sWorld = M * (sNorm * cutoff);
    vCenter = centerW;
    vRimWorld = sWorld;
    vec3 vFrontW=normalize(cameraPosition-centerW);
    mat3 gradients=gaussianGradientFrame(M);
    vec3 front=gaussianFront(gradients,vFrontW);
    vRimNormal=gradients*(sNorm*cutoff);
    vDomeNormal=gradients*front;
    if(instProps.z<0.){
     // Recover the gradient magnitude as well as the direction. A
     // normalized step along a long limb can span many limb widths.
     float invVolume=1./max(1.e-18,abs(dot(instAxis,gradients[0])));
     vRimNormal*=invVolume;
     vDomeNormal*=invVolume;
    }
    vec3 faceN = cLen > (instTint.a==0.0 ? 1e-15 : 1e-6) ? (-crossAS / cLen) : vFrontW;
    vFlatN = faceforward(faceN, -vFrontW, faceN);
    vFlatBlend = clamp((1. - smoothstep(0.14, 0.45, instProps.x)) * 0.55, 0.0, 0.65);
    vThick=length(M*front);
    vec3 radii=vec3(lA,lB,lC),localFront=front*radii;
    vBrush=vec4(sNorm*cutoff*radii,instTint.a);
    vBrushFront=vec2(localFront.x*.75+localFront.z*.28,localFront.y+localFront.z*.85);
    vCore=instCore;vFrame=instFrame;vMate=instMate;
    #ifdef ISLAND_FORMS
     if(instCore.w == -9.5){
      // Invert the projected wing tangents once per vertex. Derivatives
      // inside a clipped patch can straddle the two halves of its quad.
      float area=abs(px.x*py.y-px.y*py.x);
      vec2 scale=vec2(length(vec2(px.y,py.y)),length(vec2(px.x,py.x)))*instFrame.zw;
      vMate.x=min(.24,max(scale.x,scale.y)/max(area,1.e-6));
     }
    #endif
    #ifdef THIN_TISSUE
     if(down){
      // The ordered tangent and span give the outward vane normal. Keep
      // barb relief in this frame as the neck bends and the wings open.
      vFlatN=thirdDir;
      vFrame=vec4(instSide/lB,instFrame.w);
      vBrush.xy=sNorm.xy*cutoff;
      vBrushFront=front.xy;
     }
    #endif
    if(instMat.z == -4.){
     vCore=vec4(instAxis/lA,0.);
     vFrame=vec4(instSide/lB,0.);
    }
    // Decode before interpolation. Even a one-unit rounding error in
    // packed RGB can turn a saturated red channel into zero.
    if(instCore.w>0.&&instFrame.w<0.)vJoinTint=mod(floor(instMate.w/vec3(1.,256.,65536.)),256.)/255.;
    if(instCore.w == -3.25 || instCore.w == -3.125)vMate=mantleVolume(instMate.xy,sNorm*cutoff,front,instMate.zw,radii,vFrame.xy);
    if(instCore.w == -1.) vFlatN=instAxis/max(lA,.00001)*sNorm.x*cutoff;
    if(instCore.w < -1.5){
     vec2 uv=sNorm.xy*cutoff;
     vFlatN=instCore.xyz + instAxis/max(.00001,lA)*dot(uv,instFrame.xz)
                          + instSide/max(.00001,lB)*dot(uv,instFrame.wy);
    }
    // Scale the fillet to this limb. Thin feather tips and fins cannot inflate
    // to the width of a torso, even when their Gaussian bounds overlap it.
    if(instTint.a<0.){
     vFlatN=sNorm*cutoff;vBrushFront=front.xy;vFlatBlend=front.z;
    }
    #ifdef ISLAND_FORMS
     #ifdef THIN_TISSUE
     if(tissueForm(instCore.w)){
     #else
     if(instCore.w < -4.5){
     #endif
      vFlatN=sNorm*cutoff;vBrushFront=front.xy;vFlatBlend=front.z;
      vRimNormal=instAxis/lA;vDomeNormal=instSide/lB;vBrush=vec4(radii,0.);
     }
     #ifndef THIN_TISSUE
     else if(instCore.w == -4.){
      vFlatN=sNorm*cutoff;vBrushFront=front.xy;vFlatBlend=front.z;
      vFrame=vec4(instAxis/lA,lC/lA);vMate=vec4(instSide/lB,lC/lB);
     }
     #endif
    #endif
    if(vaulted){
     if(interior){
      gl_Position=vec4(position.xy,0.,1.);
      vGaussian=vec2(0.);
     }
     // Interpolate an unnormalised view ray in covariance coordinates.
     // This also handles the singular case of coincident eye and centre.
     mat3 worldToLocal=transpose(mat3(vRimNormal,vDomeNormal,thirdDir));
     vec2 ndc=gl_Position.xy/gl_Position.w;
     vec3 look=vec3(ndc/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.);
     vec3 reverse=worldToLocal*transpose(mat3(viewMatrix))*(-look)/radii;
     vFlatN=worldToLocal*(cameraPosition-centerW)/radii;
     vBrushFront=reverse.xy;vFlatBlend=reverse.z;
    }
    vJoinRadius=min(lA,min(lB,lC));
    vTint = instTint.rgb;
    vMat = instMat;
    vDensity = instProps.y * (1. - smoothstep(fadeDistance - 5.0, fadeDistance + 2.0, dist));
    #ifdef COASTAL_AGGREGATES
     // Preserve integrated extinction when the pixel filter widens small grains.
     vDensity*=min(1.,length(cross(px,py))/(a*minor));
    #endif
    // Explicit joint chains use one common contour for the solved
    // surface and for their neighbour, including at glancing angles.
    vSoft = instProps.z<0.?-softC:softC;
    vUnderwater = instProps.w<0. ? -1.-instProps.w : instProps.w;
   }
  `;

  const softDefines=view.islandShore?{ISLAND_FORMS:1,THIN_TISSUE:1}:{};
  const makeFrag = (isOpaque,inWater=false) => lighting + (inWater?suspendedLight:'') + (view.spectralOptics?studioSpectralGLSL+cuticleReliefGLSL:'') + aerialVeilGLSL + reflectedSurfaceClip + coastalBrush + shellGrainGLSL + bonnetheadPigment + (view.islandShore?seaSurfaceGLSL+(isOpaque?coquinaGLSL+fishGLSL+terrapinGLSL+barnacleGLSL+oysterGLSL+clamGLSL+reliefGLSL+cowlGLSL+porcelainGLSL+beachBirdGLSL+buckeyeWingGLSL+beachMouseGLSL:''):'') + `
   vec2 skinFields(float radial,float t,vec3 q,vec2 scale,bool connected,vec3 grad,vec3 invR){
    vec2 r=vec2(sqrt(radial+t*t),length(q));
    if(connected){
     // First-order distance in metres at each surface. Using only the
     // minor radius makes a blend bulge past the ends of slender bones.
     vec2 slope=vec2(length(grad)/1.21,length(q*invR));
     scale=max(scale,r/max(slope,vec2(.0001)));
    }
    return (r-1.)*scale;
   }
   float skinDistance(vec2 d,float width){
    float h=max(0.,1.-abs(d.x-d.y)/width);
    return min(d.x,d.y)-.25*width*h*h;
   }
   uniform vec3 hazeColor;
   uniform float hazeDensity;
   uniform mat4 projectionMatrix;
   ${view.islandShore&&!isOpaque?wallLightGLSL:''}
   varying vec2 vGaussian;
   varying vec4 vCore,vFrame,vMate;
   flat varying vec3 vJoinTint;
   varying float vJoinRadius;
   varying vec4 vBrush;
   varying vec3 vTint, vCenter, vRimWorld, vRimNormal, vFlatN, vDomeNormal;
   varying vec2 vBrushFront;
   varying vec4 vMat;
   varying float vThick, vDensity, vSoft, vUnderwater, vFlatBlend;
   void main() {
    if (vDensity <= 0.005) discard;
    bool connected=vSoft<0.;
    float softC = clamp(abs(vSoft), 0.0, 1.0);
    float g2 = dot(vGaussian, vGaussian);
    float cut = mix(1.65, 2.25, softC);
    if (g2 > (cut+.4)*(cut+.4)) discard;
    vec2 edgeUV=vec2(vBrush.x*.75+vBrush.z*.28,vBrush.y+vBrush.z*.85)*vec2(9.,23.);
    float pigmentDome=sqrt(max(0.,1.-g2/mix(1.75,cut*cut,softC)));
    edgeUV+=vBrushFront*vec2(9.,23.)*pigmentDome;
    #ifdef THIN_TISSUE
     bool down=vCore.w==-.25;
     if(down){
      // Fine overlapping barbs fan out away from the insertion. The
      // height map's mip levels smooth subpixel gaps between them.
      vec2 q=vBrush.xy+vBrushFront*pigmentDome;
      edgeUV=vec2(.036*q.x,.19*q.y*(1.-.19*q.x))+vFrame.w*vec2(.73,1.53);
     }
    #endif
    vec4 grainSample=texture2D(grainMap,edgeUV);
    float bristle=grainSample.a*2.-1.;
    vec3 vFrontW=normalize(cameraPosition-vCenter);
    if(!connected)g2/=1.+.48*bristle*vBrush.w*vBrush.w;
    float k = mix(0.84, 0.22, softC);
    float surf = exp(-0.5 * g2 - 0.5 * k * g2 * g2) * vDensity;
    float dome = sqrt(max(0.0, 1.0 - g2 / mix(1.75, cut * cut, softC)));
    vec3 rim=vCenter+vRimWorld;
    vec3 rimGradient=vRimNormal,domeGradient=vDomeNormal;
    float thick=vThick;
    if(connected){
     // In unit covariance space the projected sample is perpendicular
     // to the centre ray. Re-centre its chord on the actual pixel ray
     // so the two halves of a joint agree on depth and surface normal.
     float eye=length(cameraPosition-vCenter)/max(vThick,1.e-7);
     float invSpan=inversesqrt(eye*eye+g2);
     float shift=g2*invSpan;
     vFrontW=normalize(cameraPosition-rim);
     thick=length(cameraPosition-rim)*invSpan;
     rim+=vFrontW*(shift*thick);
     domeGradient=(eye*vDomeNormal-vRimNormal)*invSpan;
     rimGradient+=shift*domeGradient;
     g2=max(0.,g2-shift*shift);
    }
    float joinWeight=0.;
    bool paired=vCore.w>0. && vFrame.w<0.;
    vec3 forward=paired?normalize(vFrame.xyz):vec3(vFrame.x,0.,vFrame.y);
    vec3 side=paired?vMate.xyz:vec3(-vFrame.y,0.,vFrame.x);
    vec3 vert=paired?normalize(cross(forward,side)):vec3(0.,1.,0.);
    vec3 radii=paired?vec3(length(vFrame.xyz),vCore.w,-vFrame.w)*(connected?vec3(1.1):vec3(1.15,1.15,1.)):vec3(vFrame.z,vCore.w,vFrame.w);
    vec3 invR=1./max(radii,vec3(.00001));
    #ifdef ISLAND_FORMS
     #ifdef THIN_TISSUE
      bool shaped=tissueForm(vCore.w);
     #else
      bool shaped=vCore.w< -3.5;
     #endif
    #endif
    ${isOpaque ? `
    float aa=clamp(fwidth(surf),.002,.025);
    bool covered=surf>=.24-aa*.35;
    if(connected){
     covered=g2<=1.21&&vDensity>.24;
     dome=sqrt(max(0.,1.21-g2));
    }
    if(vCore.w>0. && vJoinRadius>.0001){
     vec3 offset=rim-vCore.xyz;
     vec3 coreRay=vec3(dot(vFrontW,forward),dot(vFrontW,side),dot(vFrontW,vert))*invR;
     vec3 coreBase=vec3(dot(offset,forward),dot(offset,side),dot(offset,vert))*invR;
     float coreScale=min(radii.x,min(radii.y,radii.z));
     vec2 scale=vec2(vJoinRadius,coreScale);
     float width=paired?(connected?1.36:.94)*min(vJoinRadius,coreScale):vJoinRadius*mix(.56,1.15,vBrush.w);
     // Solve the two local distance fields along the viewing ray. The ordinary
     // Gaussian supplies the rest of the limb. Only the transition can write
     // an additional hit, including on rays beyond the old limb silhouette.
     float iso=max(.05,(-1.+sqrt(max(1.,1.+8.*k*log(max(1.,vDensity/.24)))))/(2.*k));
     float radial=connected?g2/1.21:g2/iso, reach=1.+width/vJoinRadius;
     float chord=connected?1.1*thick:thick;
     float top=sqrt(max(0.,reach*reach-radial));
     float centerB=-dot(coreBase,coreRay)/max(.00001,dot(coreRay,coreRay)*chord);
     float inner=clamp(centerB,0.,top);
     // A ray outside the expanded torso cannot see a joint. The first
     // candidate is the nearest point on this ray to the torso.
     if(radial<reach*reach && length(coreBase+coreRay*(inner*chord)) < 1.+width/coreScale)
     for(int i=0;i<2;i++){
      float t=i==0?0.:inner;
      vec2 d=skinFields(radial,t,coreBase+coreRay*(t*chord),scale,connected,rimGradient+domeGradient*(1.1*t),invR);
      if(skinDistance(d,width)>0. )continue;
      float lo=t,hi=top;
      for(int j=0;j<7;j++){
       float m=.5*(lo+hi);
       d=skinFields(radial,m,coreBase+coreRay*(m*chord),scale,connected,rimGradient+domeGradient*(1.1*m),invR);
       if(skinDistance(d,width)>0.)hi=m;else lo=m;
      }
      float front=.5*(hi+lo);
      d=skinFields(radial,front,coreBase+coreRay*(front*chord),scale,connected,rimGradient+domeGradient*(1.1*front),invR);
      if(abs(d.x-d.y)<width && max(d.x,d.y)<width && hi<top-.0001){
       dome=max(covered?dome:0.,connected?1.1*front:front);covered=true;
       joinWeight=clamp(.5+.5*(d.x-d.y)/width,0.,1.);break;
      }
     }
    }
    #ifdef ISLAND_FORMS
     if(vCore.w< -3.5)covered=vDensity>.23&&g2<(vCore.w< -4.5?2.58:1.91);
    #endif
    if(!covered)discard;`
    : `float alpha=clamp(surf,0.,1.);
       #ifdef THIN_TISSUE
        if(down)alpha=clamp(alpha*(1.+4.8*(grainSample.r-.52)),0.,1.);
        // The covariance bounds a folded wall. Its density profile
        // must not fade the rim before the wall has been intersected.
        if(shaped){
         if(g2>=2.58)discard;
         alpha=clamp(vDensity,0.,1.);
        }
       #endif
       if(alpha<.03)discard;`}
    vec2 finish=vMat.xy;
    #ifdef ISLAND_FORMS
     #ifdef THIN_TISSUE
      WallPath wall;
     #endif
     vec3 formTint=vTint,formNormal,formOffset;
     if(shaped && vCore.w< -4.5){
      mat3 axes=mat3(vRimNormal,vDomeNormal,normalize(cross(vRimNormal,vDomeNormal)));
      // Each splat has its own centre ray. Reconstruct the ray through
      // this pixel so a close, foreshortened face meets both eye lenses.
      vec3 front=normalize(vec3(vBrushFront,vFlatBlend));
      bool vaulted=(vCore.w == -11.125||vCore.w == -11.375)&&vCore.z>7.;
      vec3 ray=vaulted?front:normalize(front*length(cameraPosition-vCenter)-vFlatN*vThick);
      if(vCore.w <= -14.)seaSurface(vFlatN,ray,axes,vBrush.xyz,vCore,vFrame,vMate,dome,formTint,formNormal,finish);
      #ifdef THIN_TISSUE
       vec3 offset=axes*(vBrush.xyz*(vFlatN+ray*dome));
       vec3 incident=normalize(vCenter+offset-cameraPosition);
       mat3 basis=mat3(axes[0],axes[1],-axes[2]);
       vec3 local=transpose(basis)*offset/vCore.xxz;
       float eta=(vUnderwater>.005?surroundingIndex:1.)/vMate.x;
       float limit=min(1.65*max(vCore.x,vCore.z),wallLimit(vCenter+offset,incident));
       wall=traceWall(local,transpose(basis)*incident,limit,vCore,vFrame,eta);
       if(vMate.w>0.){
        // Near a rounded silhouette, squared incidence falls linearly
        // with the projected distance to the tangent. Resolve one pixel
        // of coverage at the interface before applying bulk attenuation.
        float incidence=max(0.,dot(formNormal,-incident));
        float span=incidence*incidence;
        float edge=smoothstep(0.,clamp(1.1*fwidth(span),.001,.084),span);
        alpha*=mix(edge,1.,smoothstep(.8,3.2,wall.travel*vFrame.y));
       }
       wall.offset=basis*wall.offset;
       wall.outward=basis*wall.outward;
       wall.ray=basis*wall.ray;
      #else
      else if(vCore.w == -13.)cowlSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,dome,formTint,formNormal);
      else if(vCore.w == -12.)porcelainSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,vMate,dome,formTint,formNormal);
      else if(vCore.w == -11.25||vCore.w == -11.75)wildlifeSurface(vFlatN,ray,axes,vBrush.xyz,vCore,dome,formTint,formNormal);
      else if(vCore.w == -11.125||vCore.w == -11.375)clamSurface(vFlatN,ray,axes,vCore,dome,formTint,formNormal);
      else if(vCore.w == -11.5)oysterSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,dome,formTint,formNormal);
      else if(vCore.w == -11.)barnacleSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,dome,formTint,formNormal);
      else if(vCore.w == -10.)beachMouseSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,vFrame,vMate,dome,formTint,formNormal);
      else if(vCore.w == -9.5)buckeyeWing(vFlatN,ray,axes,vCore.xyz,vFrame,vMate.x,dome,formTint,formNormal);
      else if(vCore.w == -9.)beachBirdSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,vFrame,vMate,dome,formTint,formNormal);
      else if(vCore.w == -8.)terrapinSurface(vFlatN,ray,axes,vBrush.xyz,vCore.xyz,dome,formTint,formNormal);
      else if(vCore.w == -5.)fishBody(vFlatN,ray,axes,vBrush.xyz,vCore,vFrame,vMate,dome,formTint,formNormal);
      else fishDetail(vFlatN,ray,axes,vBrush.xyz,vCore,vFrame,vMate,dome,formTint,formNormal);
      #endif
      formOffset=axes*(vBrush.xyz*(vFlatN+ray*dome));
     }
     #ifndef THIN_TISSUE
     else if(vCore.w == -4.)coquinaValve(vFlatN,normalize(vec3(vBrushFront,vFlatBlend)),vFrame.xyz,vMate.xyz,
                                 vec2(vFrame.w,vMate.w),vCore.x,false,dome,formTint,formNormal);
     #endif
    #endif
    if(vCore.w==-.5){
     // Fine relief on the fixed socket breaks up its intersection with the
     // smooth globe. Sample in shell coordinates so neither gaze nor camera
     // motion scrolls the grain. Mipmaps average it away on distant eyes.
     vec3 q=(vRimWorld+vFrontW*(thick*dome))*vCore.z;
     vec3 local=vec3(dot(q.xz,vCore.xy),q.y,dot(q.xz,vec2(-vCore.y,vCore.x)));
     vec3 uv=local*.78,weight=local*local;
     vec2 grain=(texture2D(grainMap,uv.yz).gb*weight.x
                +texture2D(grainMap,uv.zx).gb*weight.y
                +texture2D(grainMap,uv.xy).gb*weight.z)/dot(weight,vec3(1.));
     dome+=.028*clamp(35.*(grain.x-grain.y),-1.,1.);
    }
    vec3 pSurf=rim+vFrontW*(thick*dome);
    #ifdef ISLAND_FORMS
     if(shaped && vCore.w< -4.5)pSurf=vCenter+formOffset;
    #endif
    if (clipWaves && belowReflector(pSurf)) discard;

    vec4 dclip=projectionMatrix*viewMatrix*vec4(pSurf,1.);
    gl_FragDepth = clamp(0.5 + 0.5 * dclip.z / dclip.w, 0.0, 1.0);

    vec3 rawRad = vRimWorld + vFrontW * (max(0.015, vThick) * dome * 0.92);
    vec3 nRad = dot(rawRad, rawRad) > 1e-8 ? normalize(rawRad) : normalize(vFrontW);
    vec3 nSurf = normalize(mix(nRad, normalize(vFlatN), vFlatBlend));

    bool feathered=vBrush.w>.8||vCore.w==-.25;
    if(feathered||vBrush.w<=0.||paired||connected)nSurf=normalize(rimGradient+domeGradient*dome);
    #ifdef THIN_TISSUE
     if(down){
      float slope=clamp(9.*(grainSample.b-.5),-.47,.47);
      nSurf=normalize(mix(vFlatN,nSurf,.23)-slope*vFrame.xyz);
     }
    #endif
    if(vCore.w<=-1.) nSurf=vCore.w < -1.5 ? normalize(vFlatN) : normalize(faceforward(vCore.xyz,-vFrontW,vCore.xyz)+vFlatN*.24/max(.42,dome));
    if(vCore.w>0.){
     vec3 offset=pSurf-vCore.xyz;
     vec3 invAxes=paired?invR:1./max(vec3(.001),radii);
     vec3 q=vec3(dot(offset,forward),dot(offset,side),dot(offset,vert))*invAxes;
     vec3 grad=q*invAxes;
     vec3 normal=forward*grad.x+side*grad.y+vert*grad.z;
     float blend=max(joinWeight,.68*(1.-smoothstep(.12,.72,abs(length(q)-1.))));
     normal*=inversesqrt(max(dot(normal,normal),.00001));
     nSurf=paired?normalize(mix(nSurf,normal,joinWeight)):normalize(nSurf+blend*normal);
    }
    #ifdef ISLAND_FORMS
     if(shaped)nSurf=formNormal;
    #endif
    vec3 pigment=vCore.w == -2. ? bonnetheadPigment(dot(nSurf,vTint)) : vTint;
    #ifdef ISLAND_FORMS
     if(vCore.w == -.875){
      vec3 q=(vRimWorld+vFrontW*(thick*dome))*vFrame.xyz;
      vec2 p=vec2(q.x+q.z,q.y);
      float edge;
      if(vFrame.w<1.5){
       // Narrow the white crescent above and below the line of sight.
       float y=(p.y-.13)/.69;
       edge=abs(p.x-.64+.23*y*y)-.156*(1.-y*y);
      }else if(vFrame.w<2.5){
       float y=p.y-.105-.062*p.x;
       edge=max(abs(y)-.099,abs(p.x+.13)-.64);
       pigment=mix(pigment,vec3(.78,.627,.415),.74*(1.-smoothstep(.045,.125,abs(y-.195))));
      }else{
       // Broken rows on the flanks are markings within the feathers.
       vec2 uv=p*vec2(6.2,3.5);
       uv.x+=.49*mod(floor(uv.y),2.);
       float jitter=sin(dot(floor(uv),vec2(4.7,2.1)));
       vec2 d=fract(uv)-.5+vec2(.04,.115)*jitter;
       edge=max(length(d*vec2(.79,1.))-.185-.063*jitter,abs(p.y)-.83);
      }
      float aa=clamp(fwidth(edge),.016,.48);
      pigment=mix(pigment,vCore.xyz,1.-smoothstep(-aa,aa,edge));
     }
     if(vCore.w == -.6875){
      // Irregular patches in the local cuticle. Vary their placement
      // between plates without adding raised geometry to the grab shape.
      vec3 q=vRimWorld+vFrontW*(thick*dome);
      vec2 p=vec2(dot(q,vFrame.xyz),dot(q,vMate.xyz));
      vec2 uv=p*.32+vMate.w*vec2(.83,.47);
      float blotch=.68*coastalMark(uv)+.32*coastalMark(uv*4.1);
      pigment=mix(pigment,vCore.xyz,.89*smoothstep(.035,.49,blotch));
     }
     if(vCore.w == -.625 && vFrame.w>0.){
      vec3 q=vRimWorld+vFrontW*(thick*dome);
      float u=dot(q,vFrame.xyz),v=dot(q,vMate.xyz);
      float t=(u-.043*v)*vFrame.w+.07;
      float edge=abs(abs(t)-.5)-.068;
      float aa=clamp(fwidth(t),.012,.38);
      float growth=.035*sin(54.*t+.5*v)*max(0.,1.-aa*10.);
      pigment=mix(pigment*(1.+growth),vCore.xyz,.73*(1.-smoothstep(-aa,aa,edge)));
     }
     else if(vCore.w == -.625){
      // Five pairs of interrupted bands. Pigment stays on the shell
      // through body turns and flexion, without raised spots.
      vec3 q=vRimWorld+vFrontW*(thick*dome);
      float x=dot(q,vFrame.xyz),side=abs(dot(q,vMate.xyz));
      float t=2.81*x+.19*side+.066*sin(7.*side);
      float gap=abs(t-round(t))-.161-.067*side;
      float edge=max(gap,max( .113+.04*x-side,abs(t)-2.32));
      float aa=clamp(fwidth(t),.013,.36);
      pigment=mix(pigment,vCore.xyz,1.-smoothstep(-aa,aa,edge));
     }
     if(vCore.w == -.75){
      // Body coordinates in units of total length, transported through
      // each caudal link. Pigment alone varies here, never the lighting.
      vec3 q=(vRimWorld+vFrontW*(thick*dome))*vCore.z;
      vec2 p=vec2(vFrame.x+dot(q.xz,vCore.xy),dot(q.xz,vec2(-vCore.y,vCore.x)));
      if(vFrame.z<-.5){
       // Fine veins and a pale longitudinal band on each claw.
       float vein=coastalMark(3.6*vec2(p.x,q.y)+vFrame.y);
       float aa=clamp(fwidth(q.y),.002,.09);
       float band=1.-smoothstep(.009-aa,.019+aa,abs(q.y+.014*vein));
       pigment=mix(pigment,vec3(.57,.395,.232),
        .57*band+.21*(1.-smoothstep(.0,.16,abs(vein))));
      }else if(vFrame.z>.5){
       float grain=coastalMark(vec2(p.x,q.y)*4.+vFrame.y);
       float bend=.17*sin(39.*q.y+vFrame.y)+.11*grain;
       float stripe=sin(77.*p.x+bend+vFrame.y);
       float edge=clamp(fwidth(stripe),.11,.93);
       float lightBar=smoothstep(.16-edge,.16+edge,stripe);
       pigment*=mix(vec3(.56,.52,.50),vec3(1.72,1.73,1.79),lightBar)*(1.+.18*grain);
       pigment=mix(pigment,1.68*vTint,smoothstep(.019,.072,-q.y));
      }else{
       float mottling=.65*coastalMark(.61*p+vFrame.y)+.35*coastalMark(2.6*p);
       pigment*=mix(vec3(.48,.44,.51),vec3(2.32,2.16,1.82),smoothstep(-.34,.55,mottling));
      }
     }
    #endif
    if(vCore.w == -3.375){
     // Position and normal on the curved lens in the animal's frame.
     // A dorsal iris flap closes over the pupil in bright conditions.
     vec3 q=pSurf-vCenter;
     vec2 lateral=vec2(-vFrame.y,vFrame.x)*vCore.z;
     vec3 local=normalize(vec3(dot(q.xz,vFrame.xy)*vFrame.z,q.y*vFrame.z,dot(q.xz,lateral)*vFrame.w));
     nSurf=normalize(vRimNormal+vDomeNormal*dome);
     vec3 pole=normalize(vec3(vCore.xy+vec2(.19,.13),1.));
     vec3 right=normalize(vec3(pole.z,0.,-pole.x));
     vec2 uv=vec2(dot(local,right),dot(local,cross(pole,right)));
     float rad=length(uv),aa=clamp(fwidth(rad),.009,.14);
     float light=smoothstep(.015,.49,sunDirection.y*dot(sunColor,vec3(.25,.6,.15)));
     float a=atan(uv.y,uv.x);
     float ray=.035*sin(36.*a+4.*rad)+.029*cos(61.*a-2.*rad);
     vec3 iris=mix(vec3(.74,.462,.212),pigment,smoothstep(.54,.78,rad))+ray;
     iris*=1.-.78*smoothstep(.78,.94,rad);
     bool roundPupil=vMate.x>.5;
     if(vMate.x>1.5){
      // The socket itself occludes the sclera. Only the pupil tracks.
      iris=pigment;
     }else if(roundPupil){
      iris=mix(vec3(.489,.394,.259),pigment,smoothstep(.56,.85,rad))+ray;
      iris*=1.-.84*smoothstep(.8,.96,rad);
     }
     float disk=length(uv*vec2(1.,1.+.2*light))-.642;
     float flap=uv.y+.12-.98*uv.x*uv.x-.93*(1.-light);
     float pupilRadius=vMate.x>1.5?.746-.064*light:.695-.104*light;
     float aperture=max(roundPupil?rad-pupilRadius:max(disk,flap),-dot(local,pole));
     pigment=mix(vec3(.006,.009,.012),iris,smoothstep(-aa,aa,aperture));
    }
    if(vCore.w == -3.125)pigment=aperturePigment(vec3(vMate.xy+vMate.zw*dome,vFrame.x+vFrame.y*dome),pigment);
    if(vCore.w == -3.25)pigment=mantlePigment(vec3(vMate.xy+vMate.zw*dome,vFrame.x+vFrame.y*dome),pigment,pSurf,nSurf);
    ${view.spectralOptics?`vec3 plate=vec3(0.);
    float spacing=vMate.y;
    if(vMat.z == -4.){
     mat3 basis=mat3(vCore.xyz,vFrame.xyz,cross(vCore.xyz,vFrame.xyz));
     plate=((vRimWorld+vFrontW*(thick*dome))*basis)/vMate.z;
     nSurf=basis*cuticleNormal(plate,nSurf*basis);
     spacing*=1.+.03*(nacreNoise(plate*.14)-.5);
    }`:''}
    float sunVis = sampleSunShadow(pSurf, nSurf);
    float fleck=0.;
    if(vBrush.w<-.0015){
     // Fine mottling stays attached to the shell across rotations.
     vec3 p=normalize(vFlatN+dome*vec3(vBrushFront,vFlatBlend));
     float grain=coastalMark((p.xy+p.z*vec2(.67,.36))*.88);
     pigment*=1.+.25*grain;
     pigment+=vec3(.22,.22,.185)*smoothstep(.43,.9,grain);
    }else if(vBrush.w<0.){
     // Two broken rows of blue-green flecks, mapped in mantle space.
     vec3 p=normalize(vFlatN+dome*vec3(vBrushFront,vFlatBlend));
     // A fixed distribution of platelet density, sampled
     // in mantle space and filtered by the same mip chain as the skin.
     if(vMat.z< -2.5){
      // Blend orthogonal projections to avoid streaks at the rim.
      vec3 weights=p*p;
      vec3 grain=vec3(coastalMark(p.yz),coastalMark(p.zx),coastalMark(p.xy));
      fleck=dot(smoothstep(.275,.58,grain),weights);
      pigment+=vec3(.15,.33,.57)*fleck;
     }
     float u=p.x+.045*sin(p.y*7.+3.*p.x);
     float v=abs(p.y)+.081*sin(5.*u+1.1)+.022*cos(14.*u);
     float lip=sin(11.*u+2.*p.y);
     float band=(u+.92)*5.6+.18*sin(5.*v+3.*u);
     vec2 spots=vec2(fract(band)-.5,(v-.47)*1.87);
     float bar=1.-smoothstep(.145,.342+.035*lip,length(spots));
     vec2 flecks=vec2(fract(band+.34)-.5,(v-.76)*3.6);
     float dotRow=1.-smoothstep(.016,.179,length(flecks));
     float back=smoothstep(-.12,.35,-p.z)*(1.-smoothstep(.56,.9,abs(u)));
     pigment+=vec3(.061,.115,.121)*back*(bar*(.8+.2*lip)+.68*dotRow);
     pigment*=.91+.12*smoothstep(-.4,.8,-p.z)+.03*cos(17.*v+u*3.);
    }
    if(paired&&joinWeight>0.)pigment=mix(pigment,vJoinTint,joinWeight);
    vec3 painted=coastalDye(pigment,bristle,vBrush.w);
    #ifdef ISLAND_FORMS
     if(shaped)painted=formTint;
    #endif
    vec4 material=vec4(finish,1.,0.);
    // Thin vanes transmit broad daylight to the reverse side. Pigment stays
    // attached as a wing turns through edge-on and reveals its underside.
    float scattering=feathered?vFlatBlend*1.45:0.;
    #ifdef STUDIO_RETRO
    vec3 lit=shadeCoating(painted,feathered?nSurf:faceforward(nSurf,pSurf-cameraPosition,nSurf),pSurf,material,sunVis,
                          scattering,(vMat.z >= -1.?max(0.,-vMat.z):0.));
    #else
    vec3 lit=feathered?shadeOriented(painted,nSurf,pSurf,material,sunVis,vFlatBlend*1.45)
                      :shadeLit(painted,nSurf,pSurf,material,sunVis);
    #endif

    ${view.spectralOptics?`if(vCore.w == -16.){
     vec3 normal=faceforward(nSurf,pSurf-cameraPosition,nSurf);
     lit=coatSurface(lit,vec2(3.,.984),pSurf-vCenter,pSurf,normal,vRimNormal,sunVis);
    }
    if(vMat.z == -4.){
     vec3 normal=faceforward(nSurf,pSurf-cameraPosition,nSurf);
     lit=coatSurface(lit,vec2(vMate.x,spacing),plate,pSurf,normal,vCore.xyz,sunVis,finish.x);
    }else if(vMat.z < -1.5){
     vec2 coat=vMat.z < -2.5?vec2(7.,-vMat.z-2.):vec2(5.,.98);
     vec3 outward=faceforward(nSurf,pSurf-cameraPosition,nSurf);
     vec3 iridescent=coatSurface(lit,coat,pSurf,pSurf,outward,vec3(1.,0.,0.),sunVis);
     lit=mix(lit,iridescent,coat.x==7.?min(1.,vMate.x+.55*fleck):.44);
    }`:''}
    if (vMat.z > 0.01) {
     vec3 sunD = normalize(sunDirection);
     vec3 viewDir = normalize(cameraPosition - pSurf);
     float back = pow(max(0.0, dot(viewDir, -sunD)), 2.2);
     float wrap = 0.5 + 0.5 * dot(nSurf, sunD);
     lit += vTint * sunColor * (back * 0.65 + wrap * 0.22) * vMat.z * (0.42 * cloudBeam(pSurf) + 0.58 * sunVis);
    }

    float ao = clamp(0.66 + 0.34 * smoothstep(0.0, 0.045, vMat.w), 0.65, 1.0);
    #ifdef ISLAND_FORMS
    // For conductors the tint is reflectance, never a diffuse fill.
    // Retain the scene lamp response. Replace the coaxial lamp's
    // Phong lobe with a normalized microfacet distribution.
    #ifndef THIN_TISSUE
    if(vMat.y>.999){
     vec3 n=faceforward(nSurf,pSurf-cameraPosition,nSurf);
     vec3 v=normalize(cameraPosition-pSurf),l=normalize(sunDirection);
     float r=vMat.x,ex=mix(160.,3.,r*r);
     vec3 spec;
     studioIrradiance(pSurf,n,v,r,spec);
     vec3 lampSpec,unused;
     vec3 lamp=cameraIrradiance(pSurf,n,v,r,lampSpec,0.,unused);
     spec=max(vec3(0.),spec-lampSpec);
     vec3 lightDir=normalize(studioEyeOrigin-pSurf);
     float nh=clamp(dot(n,normalize(lightDir+v)),0.,1.);
     float nv=max(.001,dot(n,v)),nl=max(.001,dot(n,lightDir));
     float a2=r*r;
     float b=1.+(a2-1.)*nh*nh;
     float mask=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
     float response=a2/(6.283185*b*b*mask);
     spec+=sunColor*sunVis*max(0.,dot(n,l))*pow(max(0.,dot(n,normalize(l+v))),ex);
     vec3 fresnel=mix(painted,vec3(1.),pow(1.-clamp(dot(n,v),0.,1.),5.));
     lit=fresnel*(mix(env(reflect(-v,n),0.),env(n,1.),r*r)+spec*((ex+8.)/25.13274)+lamp*response);
    }else
    #endif
    if(shaped && vCore.w<=-14.){
     #ifdef THIN_TISSUE
      vec3 through;
      float pass,occupied;
      lit=wallLight(wall,pSurf,nSurf,painted,vMate,vFrame.y,finish.x,through,pass,occupied);
      float cover=max(.000001,1.-pass);
      ${inWater?'lit=throughWater(lit/max(.000001,occupied),pSurf)*occupied;':''}
      lit=(lit+through)/cover;
      alpha*=cover;
     #endif
    }else
    #endif
    lit = lit * ao + vTint * vec3(0.86, 0.80, 0.68) * max(0.0, -nSurf.y) * (vMat.z == -4.?0.:0.14) * ao;

    #ifdef THIN_TISSUE
    if(!shaped){
    #endif
    #ifdef COASTAL_FOCUS
    float footprint=length(fwidth(pSurf));
    if(!clipWaves && vUnderwater>.005 && vMat.y<.999){
     vec3 sun=normalize(sunDirection);
     float focus=suspendedSunlight(pSurf,footprint,sun);
     float wrap=max(0.,.32+.68*dot(nSurf,sun));
     vec3 eye=normalize(cameraPosition-pSurf);
     float scales=smoothstep(.015,.22,vMat.y);
     float skyFacing=smoothstep(-.5,.58,reflect(-eye,nSurf).y);
     lit+=sunColor*sunVis*vec3(.52,.78,.98)*scales*(.17+.42*skyFacing)*(.7+max(-.45,focus));
     float silver=vMat.y*pow(max(0.,dot(reflect(-eye,nSurf),sun)*.5+.5),5.);
     lit+=sunColor*sunVis*(painted*wrap*max(-.48,focus*1.38)
       +vec3(.65,.91,1.)*silver*(.62+max(0.,focus)*1.8));
    }
    #endif
    if (vUnderwater > 0.005) {
     float subTone = clamp(vUnderwater * 0.16, 0.0, 0.16);
     lit *= mix(vec3(1.0), vec3(0.84, 0.96, 0.98), subTone);
    }

    float hazeV = ${view.beachDetail?'gaussianAerialVeil(length(cameraPosition-pSurf),hazeDensity)':'1.0-exp(-length(cameraPosition-pSurf)*.00028*max(1.0,hazeDensity))'};
    lit = mix(lit, hazeColor, hazeV);
    ${inWater?'lit=throughWater(lit,pSurf);':''}
    #ifdef THIN_TISSUE
    }
    #endif
    gl_FragColor = vec4(lit, ${isOpaque ? '1.0' : 'alpha'});
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `;

  this.material = new T.ShaderMaterial({
   defines:view.islandShore?{ISLAND_FORMS:1}:{},
   uniforms: this.uniforms,
   transparent: false,
   depthWrite: true,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader,
   fragmentShader: makeFrag(true),
  });

  this.softMaterial = new T.ShaderMaterial({
   defines:softDefines,
   uniforms: this.uniforms,
   transparent: true,
   depthWrite: false,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader,
   fragmentShader: makeFrag(false),
  });

  this.shadowMaterial = new T.ShaderMaterial({
   defines:view.islandShore?{ISLAND_FORMS:1}:{},
   uniforms: this.uniforms,
   colorWrite: false,
   depthWrite: true,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader: (view.islandShore?'#define ISLAND_GRID 1\n':'')+wetlandSurfaceGLSL + `
    attribute vec3 instCenter, instAxis, instSide;
    attribute vec4 instProps, instMat, instMate;
    #ifdef ISLAND_FORMS
     attribute vec4 instCore, instFrame;
     varying vec3 vPanel;
    #endif
    varying vec2 vG;
    varying float vCap;
    uniform vec2 viewport;
    void main() {
     vCap=0.;
     if (instProps.y <= 0.05 || instProps.z >= 0.42 || instMat.w < -0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vG = vec2(9.0);
      return;
     }
     vec3 centerW = instCenter;
     if (useWetlandSurface && granular && instProps.w >= 0.) {
      centerW.y += wetlandVertexSand(centerW.xz);
     }
     vec3 crossAS = cross(instAxis, instSide);
     float cLen = length(crossAS);
     vec3 thirdDir = cLen > 1e-6 ? (crossAS / cLen) : vec3(0.0, 1.0, 0.0);
     float lB = length(instSide);
     vec3 third = thirdDir * max(1e-4, lB * max(0.05, instProps.x));
     vec3 cV = (modelViewMatrix * vec4(centerW, 1.0)).xyz;
     vec3 av = mat3(modelViewMatrix) * instAxis;
     vec3 bv = mat3(modelViewMatrix) * instSide;
     vec3 cv = mat3(modelViewMatrix) * third;
     float pad=0.000025;
     #ifdef ISLAND_FORMS
      bool macro=projectionMatrix[3][3]>.5&&projectionMatrix[0][0]>1./${SHADOW_NEAR_RADIUS};
      if(macro){
       float filterRadius=.68/(viewport.x*projectionMatrix[0][0]);
       pad=filterRadius*filterRadius;
      }
     #endif
     float xx = av.x * av.x + bv.x * bv.x + cv.x * cv.x + pad;
     float yy = av.y * av.y + bv.y * bv.y + cv.y * cv.y + pad;
     float xy = av.x * av.y + bv.x * bv.y + cv.x * cv.y;
     float a = sqrt(xx), b = xy / a, minor = sqrt(max(min(0.000004,pad), yy - b * b));
     vG = position.xy * 1.25;
     #ifdef ISLAND_FORMS
      vPanel=vec3(0.);
      if(instCore.w == -9.5)vG=position.xy*1.65;
     #endif
     vec2 off = vec2(a * vG.x, b * vG.x + minor * vG.y);
     float depth=cV.z;
     #ifdef ISLAND_FORMS
      if(instCore.w == -9.5){
       // Invert the two projected wing axes in the sun's view. The
       // covariance padding bounds the quad and adds no wing thickness.
       float area=av.x*bv.y-bv.x*av.y;
       if(abs(area)<1.e-7*length(av)*length(bv))vPanel=vec3(-3.);
       else{
        vec2 uv=vec2(dot(off,vec2(bv.y,-bv.x)),dot(off,vec2(-av.y,av.x)))/area;
        vPanel=vec3(instFrame.xy+uv*instFrame.zw,instCore.x>.5?1.:-1.);
        depth+=dot(uv,vec2(av.z,bv.z));
       }
      }else if(macro||instCore.w <= -8.){
       // A small animal’s centre plane can lie within the beach shadow bias.
       // Cast from the sunward cap, including the depth slope of its
       // projected covariance on the bank.
       vec3 u=vec3(av.x,bv.x,cv.x)/a;
       vec3 v=(vec3(av.y,bv.y,cv.y)-b*u)/minor;
       vec3 z=vec3(av.z,bv.z,cv.z);
       depth+=dot(z,u*vG.x+v*vG.y);
       float cap=abs(dot(z,cross(u,v)));
       if(macro){
        // Reconstruct the front surface at each shadow texel. One
        // normalized depth unit spans the entire orthographic frustum.
        vCap=-.5*projectionMatrix[2][2]*cap;
       }else{
        depth+=.89*cap;
        // Keep the slope bias and cap the correction in the far cascade.
        depth+=min(.04,.00072/abs(projectionMatrix[2][2]));
        vG*=1.16;
       }
      }
     #endif
     gl_Position = projectionMatrix * vec4(cV.xy + off, depth, 1.0);
    }
   `,
   fragmentShader: (view.islandShore?wingBoundaryGLSL:'')+`varying vec2 vG;
    varying float vCap;
    #ifdef ISLAND_FORMS
     varying vec3 vPanel;
    #endif
    void main(){
     float r2=dot(vG,vG);
     #ifdef ISLAND_FORMS
      if(vPanel.z!=0.){
       if(wingBoundary(vPanel.xy,vPanel.z>0.)>0.)discard;
      }else
     #endif
     if(r2>1.45)discard;
     #ifdef ISLAND_FORMS
      gl_FragDepth=gl_FragCoord.z-vCap*sqrt(max(0.,1.-r2/1.45));
     #endif
     gl_FragColor=vec4(0.);
    }`,
  });

  this.geometry = g;
  this.mesh = new T.Mesh(g, this.material);
  this.mesh.frustumCulled = false;
  this.mesh.renderOrder = 2;
  view.scene.add(this.mesh);

  if(view.islandShore)this.wallCaster=wallShadow(this.softGeometry,this.uniforms,wetlandSurfaceGLSL);
  this.softMesh = new T.Mesh(this.softGeometry, this.softMaterial);
  this.softMesh.frustumCulled = false;
  this.softMesh.renderOrder = 3;
  view.scene.add(this.softMesh);

  // Translucent flocs need the water path to their own centres. A separate
  // draw keeps the opaque background depth available for the ocean resolve.
  if(view.liveStudio&&view.spectralOptics){
   const aggregate=initInstanced(AGGREGATE_LIMIT);
   this.aggregateBuffers=aggregate.bufs;
   this.aggregateRows=[];
   this.aggregateMesh=new T.Mesh(aggregate.g,new T.ShaderMaterial({
    defines:{COASTAL_AGGREGATES:1},uniforms:{...this.uniforms},
    transparent:true,depthWrite:false,depthTest:true,vertexShader,fragmentShader:lighting+aggregateFragment
   }));
   this.aggregateMesh.frustumCulled=false;
   this.aggregateMesh.visible=false;
   // Underwater, blending translucent tissue into the opaque capture
   // would scatter it over the distance to the seabed behind it.
   if(view.islandShore){
    this.waterSkin=new T.Mesh(this.softGeometry,new T.ShaderMaterial({
     defines:softDefines,
     uniforms:this.aggregateMesh.material.uniforms,transparent:true,depthWrite:false,depthTest:true,
     side:T.DoubleSide,vertexShader,fragmentShader:makeFrag(false,true)
    }));
    this.waterSkin.frustumCulled=false;
   }
  }
 }

 get activeAgentCount() {
  return this.sim.activeAgentCount;
 }

 get agents() {
  return this.sim.agents;
 }

 configure(land,ecology) {
  // The wetland is configured before it becomes the active garden.
  const shelf=this.view?.islandShore&&this.view.sand
   ?resolveEffectiveLand(land,{sandTerrain:{base:this.view.sand,version:0}}):land;
  this.sim.spawn(land,this.sim.habitatTravel?ecology:this.view?.garden?.ecology,shelf);
 }

 syncPlaced(library, land) {
  this.sim.syncPlaced(library, land);
 }

 animatePlaced(view, land, sea, wind) {
  land = this._activeLand ?? land;
  if (!view || view.mode !== 'world' || view.activePhysics || !this.sim.placedLinks.length || !land) return;
  const t = this.sim.time;
  const seaLevel = sea?.seaLevel ?? land.climate?.seaLevelOffset ?? 0;
  for (const link of this.sim.placedLinks) {
   const group = view.groups?.get(link.id);
   if (!group) continue;
   const inst = view.library?.world?.instances?.find(i => i.id === link.id);
   const isDragged = view.gizmo?.object === group;
   link.gizmoDragged = isDragged;
   if (isDragged) {
    if (inst) {
     const nx = inst.transform.position[0];
     const ny = inst.transform.position[1];
     const nz = inst.transform.position[2];
     link.vx = (nx - link.x) * 30;
     link.vz = (nz - link.z) * 30;
     link.speed = Math.hypot(link.vx, link.vz);
     link.x = nx;
     link.y = ny;
     link.baseY = ny;
     link.z = nz;
     link.anchorX = nx;
     link.anchorZ = nz;
     link.burrowX = nx;
     link.burrowZ = nz;
     link.yaw = Math.PI * 0.5 - ((inst.transform.rotation?.[1] ?? 0) * (Math.PI / 180));
    }
    group.position.set(link.x, link.baseY, link.z);
    group.rotation.order = 'YXZ';
    group.rotation.set(0, Math.atan2(Math.cos(link.yaw || 0), Math.sin(link.yaw || 0)), 0);
    group.updateMatrixWorld(true);
    continue;
   }
   // Ground/water seat compensation so canonical bottom aligns nicely on terrain/water
   const floor=this.groundContact?.land?this.groundContact:land;
   let py = link.y;
   if (link.medium === 'air' || link.airborne) {
    const groundY = groundSupportHeight(floor, link.x, link.z, 0.06);
    py = Math.max(groundY + 0.14, link.y);
   } else if(this.sim.coquinaValves&&link.speciesId==='coquina-clam'){
    py=floor.height(link.x,link.z)-(link.burrowDepth||0);
   } else if (link.speciesId==='bay-scallop'||link.speciesId==='atlantic-stingray'){
    // Library sculpt origins are at the sole, wild agents use body centres.
    const lift=link.speciesId==='bay-scallop' ? link.jetLift??0
     : Math.max(0,link.y-(link.bedY??link.y)-Math.max(.01,link.height*.31));
    py=floor.height(link.x,link.z)+lift;
   } else if (link.medium === 'submerged' || link.medium === 'swale-water') {
    const bed = groundSupportHeight(floor, link.x, link.z, Math.max(0.05, (link.width || 0.08) * 0.65));
    const wy = waterHeightAt(sea, land, link.x, link.z);
    py = wy - bed > 0.12 ? clamp(link.y, bed + 0.015, wy - 0.08) : bed + 0.014;
   } else {
    const groundY = groundSupportHeight(floor, link.x, link.z, Math.max(0.04, (link.width || 0.08) * 0.75));
    py = groundY - (digging(link)?link.burrowDepth || 0:0) + (link.crabRig?.comHeave || 0);
   }
   group.position.set(link.x, py, link.z);
   group.rotation.order = 'YXZ';
   group.rotation.set(
    clamp(link.pitch || 0, -0.35, 0.35),
    Math.atan2(Math.cos(link.yaw || 0), Math.sin(link.yaw || 0)),
    clamp(-(link.roll || 0), -0.35, 0.35)
   );
   group.updateMatrixWorld(true);
   const swings = computePlacedMarkSwings(link, link.speed || 0, t);
   if(this.sim.shapedFish&&fishProfiles[link.speciesId]?.tail[1]>.92){
    for(const i of [0,1,3,4])swings['tail-ray-'+i]=swings['tail-mid'];
   }
   if(this.sim.coquinaValves&&link.speciesId==='coquina-clam')swings['siphon-r']=swings.siphon;
   view.paintView?.setMarkSwings(link.id, swings);
  }
 }

 advance(land, camera, wind, sea, dt, ecology, physics = null, weather = null) {
  if (!land) return;
  const st = physics?.sandTerrain || null;
  let activeLand = land;
  if (st) {
   if (this._viewProxyBase !== land || this._viewProxySand !== st) {
    this._viewProxyBase = land;
    this._viewProxySand = st;
    this._viewProxyLand = resolveEffectiveLand(land, physics);
   }
   activeLand = this._viewProxyLand;
  }
  if(this.sim.habitatTravel&&physics)bindBarriers(activeLand,physics);
  this._activeLand = activeLand;
  const pos = camera?.position ?? camera;
  if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
   this.sim.ensureSectorsAround(pos.x, pos.z, activeLand, physics);
  }
  this.sim.step(dt, activeLand, wind, sea, ecology, physics, weather);
 }

 update(land, camera, wind, sea, dt, ecology, physics = null, weather = null, paused = false) {
  if (!land) return;
  if (!paused && !physics?.islandClock) this.advance(land, camera, wind, sea, dt, ecology, physics, weather);
  const pos = camera?.position ?? camera;
  const clock=physics?.islandClock;
  this.sim.poseLag=clock?.wildlifeStride?1-clock.animalSteps/clock.wildlifeStride:0;
  const focalPixels=this.view.beachDetail&&pos?pixelScale(this.view,camera):0;
  const decisions=clock?.decisions;
  if(this.sim.sketchWildlife&&sea&&this.sim.sectorRecords.size){
   // A paused survey streams habitat without advancing decisions or time.
   if((paused||clock?.surveyPaused)&&pos&&this.sim.streamKey(pos.x,pos.z,land)!==this.sim._lastStreamKey){
    this.sim.beforeWorldEdit?.('survey');
    if(this.sim.habitatTravel&&physics)bindBarriers(land,physics);
    this.sim.ensureSectorsAround(pos.x,pos.z,this.sim.land??land,physics);
   }
   if(!sea.stones){
    if(sea.previewShingle?.land!==land){
     sea.previewShingle=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
     sea.previewShingle.land=land;
    }
    establishCrescents(this.sim,sea.previewShingle);
   }else if(paused||clock?.surveyPaused)establishCrescents(this.sim,sea.stones);
  }
  const calls=this.view.birdCalls;
  calls?.sample();
  const publishing=decisions?.ready&&pos&&!this.sim.handSectors?.size&&!this.hand?.length;
  const now=publishing?performance.now():0;
  if(publishing)this.sim.poseLag=Math.max(0,1-(now-decisions.publishedAt)/(1000*clock.wildlifeStride/120))||0;
  if(this.view.followAnimal&&!this.view.followAnimal())this.view.followAnimal=null;
  const water=focalPixels?waterDetail(this.view,pos):null;
  if(publishing){
   // A worker may publish several poses together. Interpolate each new pose
   // once. Reuse the uploaded instances while waiting for the next one.
   const q=camera.quaternion,bed=this.groundContact;
   const key=[this.sim.time,this.sim.poseLag,decisions.epoch,calls?.revision,pos.x,pos.y,pos.z,q?.x,q?.y,q?.z,q?.w,
    camera.aspect,camera.fov,camera.zoom,this.maxDist,focalPixels,this.view.beachDetail.compactMidrange,water?.under,water?.level,bed?.editVersion,bed?.windVersion];
   if(now-this.modelBuiltAt<120&&this.modelKey?.every((value,i)=>value===key[i]))return;
   this.modelKey=key;this.modelBuiltAt=now;
  }else this.modelKey=null;
  this.hover.reset();
  const outside=focalPixels&&camera.isPerspectiveCamera?this.visibility?.update(camera,this.view.garden?.skyUniforms?.sunDirection?.value):null;
  const timer=this.view.studioClock;
  if(this.view.islandShore&&timer&&pos&&!this.view.firstPerson)this.orbitGaze??=new OrbitGaze(timer);
  else this.orbitGaze=null;
  collectFaunaEllipsoids(this.sim, pos, this.maxDist, this.ellipsoids,this.groundContact,this.hover.record,1,focalPixels,calls,this.view.garden?.props,outside,this.orbitGaze,sea);
  if(this.view.liveStudio&&this.view.spectralOptics&&this.groundContact?.land){
   if(ecology?.origins){
    const fronds=this.fronds??=new FrondView();
    drawRafts(land,sea,ecology,pos,worldAtShore,this.ellipsoids,pushSegment,this.hover.record,
     fronds.begin(focalPixels||600,this.maxDist,outside,water,MAX_FAUNA_ELLIPSOIDS));
   }
   drawTubeWorms(land,ecology,pos,this.groundContact,this.sim.time,this.ellipsoids,pushSegment,this.hover.record);
   drawMicroLife({land,eco:ecology,eye:pos,camera,bed:this.groundContact,time:this.sim.time,liveSwales:this.sim.articulatedWorms,
    level:sea?.seaLevel??land.climate.seaLevelOffset,
    pixels:focalPixels},this.ellipsoids,pushEllipsoid,this.hover.record);
  }

  if(physics?.beachHands){
   turnCarried(this.ellipsoids,this.hover.owners,this.hand);
   turnCarried(this.ellipsoids,this.hover.owners,physics.beachHands.parked.animals);
  }
  if(this.view.library)this.organismSurfaces?.apply(this.view.library.materials,this.ellipsoids);
  // Keep the full pose for contact and hover. Only compact the drawing stream.
  const drawRows=focalPixels?reduceActors(this.ellipsoids,this.hover.owners,pos,
   focalPixels,this.compactRows??=[],water,this.view.beachDetail.compactMidrange,!!outside):this.ellipsoids;
  let oCount = 0;
  const soft=this.softRows,coat=this.featherCoat;
  soft.length=0;
  coat?.begin();
  this.hasWalls=false;
  const forward = camera?.getWorldDirection?.(this.softForward);
  if(this.aggregateRows)this.aggregateRows.length=0;
  for (let i = 0; i < drawRows.length; i++) {
   const e = drawRows[i];
   if(e.aggregate){
    e.depth=forward?forward.x*e.cx+forward.y*e.cy+forward.z*e.cz:0;
    this.aggregateRows.push(e);
   }else if(coat&&e.down?.plume){
    coat.collect(e,pos,focalPixels||600);
   }else if (e.soft >= 0.42) {
    if (soft.length < MAX_SOFT_FAUNA_ELLIPSOIDS) {
     if(e.seaForm?.optics)this.hasWalls=true;
     soft.push(e);
    } else if(drawRows===this.ellipsoids)this.hover.owners[i]=undefined;
   } else if (oCount < MAX_FAUNA_ELLIPSOIDS) {
    uploadEllipsoidInstance(this.skinBuffers, oCount++, e);
    if(e.down)coat?.collect(e,pos,focalPixels||600);
   } else if(drawRows===this.ellipsoids)this.hover.owners[i]=undefined;
  }

  // Three sorts meshes, but the translucent bodies share one instanced draw.
  // Reorder only the upload so picking still indexes the original animal ranges.
  if(coat&&(coat.visible.length||coat.plumes.length)){
   const count=coat.finish(this.uniforms.featherTint.value);
   for(const e of coat.plumes)soft.push(e);
   for(let i=0;i<count;i++)soft.push(coat.pool[i]);
  }
  const sCount=soft.length;
  for(let i=0;i<sCount;i++){
   const e=soft[i];
   this.softOrder[i]=i;
   if(forward)this.softDepth[i]=forward.x*e.cx+forward.y*e.cy+forward.z*e.cz;
  }
  if (forward && sCount > 1) this.softOrder.subarray(0,sCount).sort(this.farFirst);
  for (let i = 0; i < sCount; i++) {
   uploadEllipsoidInstance(this.softSkinBuffers, i, soft[this.softOrder[i]]);
  }
  updateFaunaInstances(this.mesh, oCount);
  updateFaunaInstances(this.softMesh, sCount);
  if(this.aggregateRows){
   const particles=this.aggregateRows;
   particles.sort((a,b)=>b.depth-a.depth);
   for(let i=0;i<particles.length;i++)uploadEllipsoidInstance(this.aggregateBuffers,i,particles[i]);
   updateFaunaInstances(this.aggregateMesh,particles.length);
  }
 }

 drawSkin(renderer,camera,water,background){
  const u=this.uniforms;
  const mesh=water.submerged.value?this.waterSkin:this.softMesh;
  if(background){
   u.wallColor.value=background.texture;
   u.wallDepth.value=background.depthTexture;
   u.surroundingIndex.value=water.ior.value;
   u.wallBackground.value=true;
  }
  try{renderer.render(mesh,camera);}
  finally{
   if(background){
    u.wallBackground.value=false;
    u.wallColor.value=u.wallDepth.value=null;
   }
  }
 }

 drawAggregates(renderer,camera,water,background){
  const mesh=this.aggregateMesh;
  const skin=water.submerged.value&&this.waterSkin&&this.softMesh.visible;
  if(!mesh?.visible&&!skin)return;
  const u=mesh.material.uniforms;
  if(u.submerged!==water.submerged){
   for(const key of ['submerged','color','absorption','scattering','opacity','ior','columnState','columnOrigin',
    'columnBed','columnPigment','columnFlux','columnFluxOrigin','columnFocus'])u[key]=water[key];
  }
  if(skin)this.drawSkin(renderer,camera,water,background);
  if(mesh.visible)renderer.render(mesh,camera);
 }

 drawShadows(renderer, shadowCamera) {
  if (!this.mesh.visible) return;
  if(this.hasWalls&&this.wallCaster&&shadowCamera.isOrthographicCamera)renderer.render(this.wallCaster,shadowCamera);
  if(!this.geometry.instanceCount)return;
  this.mesh.material = this.shadowMaterial;
  renderer.render(this.mesh, shadowCamera);
  this.mesh.material = this.material;
 }

 pickGrab(ray,nearest,limit){
  return pickAnimal(this.sim,ray,nearest,limit,this.view.activePhysics,this.view.sea,this.groundContact,this.view.followAnimal?.subject);
 }

 beginGrab(point,radius,aimed){
  // Use the last published physical poses. Only a possible capture
  // requires a synchronous handoff from the decision worker.
  if(this.view?.islandShore){
   this.endGrab();
   const hand=[];
   const physics=this.view.activePhysics;
   collectHand(this.sim,point,radius,hand,aimed,physics,this.view.sea,this.groundContact);
   const caught=hand.length>0||!!physics?.sphereGrip?.items?.some(i=>i.record?.asset?.fauna);
   alertSculpts(physics?.shore,this.sim.placedLinks,point,radius,caught);
   if(!hand.length){
    // A near miss is still alarming. Let the worker process it in tick order.
    const decisions=physics?.islandClock?.decisions;
    if(!decisions?.queueGrab?.(point,radius,caught))alertNeighbors(this.sim,point,radius,caught);
    return 0;
   }
   // Reserve the physical contacts before replaying unpublished worker ticks.
   // Otherwise a fast swimmer can leave the hand during the handoff itself.
   this.hand=hand;
   this.sim.handSectors=new Set(hand.map(item=>item.sector));
   this.sim.beforeWorldEdit?.('grab');
   for(const {animal} of hand){
    animal.releaseAlarm=undefined;
    if(animal.arrow)holdArrow(animal,0,0);
   }
   hand[0].pickup={x:point.x,y:point.y,z:point.z,radius};
   alertNeighbors(this.sim,point,radius,true);
   return hand.length;
  }
  this.sim.beforeWorldEdit?.('grab');this.endGrab();this.hand=[];
  for(const animal of this.sim.agents){
   if(!animal.emerged||animal.visibility<.15||animal.alive===false)continue;
   const offset=new T.Vector3(animal.x,animal.y,animal.z).sub(point);
   if(offset.length()>radius+Math.max(.06,animal.len,animal.width))continue;
   animal.carried=true;this.hand.push({animal,offset});
  }
  return this.hand.length;
 }
 moveGrab(point,velocity){
  for(const item of this.hand??[]){
   const {animal,offset}=item;
   const pin=animal.spine?.body?.pin;
   if(pin){
    pin.x=point.x+offset.x;pin.y=point.y+offset.y;pin.z=point.z+offset.z;
    continue;
   }
   if(animal.baseId!=null){
    liftEncruster(animal,point.x+offset.x,point.y+offset.y,point.z+offset.z);
    continue;
   }
   if(animal.buzz?.feet||animal.arrow||animal.shellBody||animal.skate||animal.oars||animal.frog||animal.kind==='blue-winged-teal'||animal.kind==='lesser-scaup'||animal.kind==='redhead'||animal.kind==='scaled-sardine'){
    if(animal.frog)holdFrog(animal,0);
    if(animal.skate||animal.oars)delete animal.initialY;
    animal.vx=velocity?.x??0;animal.vy=velocity?.y??0;animal.vz=velocity?.z??0;
   }
   if(animal.jet)carryBell(animal,point.x+offset.x,point.y+offset.y,point.z+offset.z);
   animal.x=point.x+offset.x;animal.y=point.y+offset.y;animal.z=point.z+offset.z;
   if(item.pose)item.pose();
   else if(animal.stride?.feet)carryStride(animal);
  }
 }
 endGrab(){
  const first=this.hand?.[0],pickup=first?.pickup;
  if(pickup){
   // Warn a different group at the drop site. The whole handful is still
   // marked carried so nobody receives their own alarm.
   const a=first.animal;
   if(Math.hypot(a.x-pickup.x,a.y-pickup.y,a.z-pickup.z)>1.5+pickup.radius){
    alertNeighbors(this.sim,a,pickup.radius,true);
    alertSculpts(this.view.activePhysics?.shore,this.sim.placedLinks,a,pickup.radius,true);
   }
  }
  for(const {animal,sector} of this.hand??[]){
   if(animal.spine?.body)delete animal.spine.body.pin;
   if(animal.shellBody){
    animal.carried=false;
    if(animal.hinge)animal.alarm=1;
    continue;
   }
   if(animal.baseId!=null){releaseEncruster(animal,this.sim,sector);continue;}
   if(pickup&&animal.alive!==false){
    if(!animal.releaseAlarm)releaseWildAnimal(animal,this.view.camera?.position,undefined,this.sim.time);
    if(animal.releaseAlarm)rememberHand(animal,this.sim.time??0,35,true);
   }
   if(this.sim.habitatTravel&&this.sim.land&&!animal.bedAnimal){
    delete animal.confined;
    if(travelPocket(animal,this.sim.land,swaleWater(this.sim))){
     animal.confined=true;
     const rec=this.sim.sectorRecords.get(sector);
     if(rec&&animal.len==null)rec.hasConfinedSites=true;
    }
   }
   animal.carried=false;animal.forageX=animal.x;animal.forageZ=animal.z;
   if((animal.bedAnimal||animal.vault)&&this.sim.land?.shoreDistance){
    if(animal.bedAnimal&&!dorsalRig(animal))animal.falling=true;
    moveBedResident(animal,this.sim,Math.floor(alongFromWorld(animal.x,animal.z)/FAUNA_SECTOR_M),this.sim.land);
   }
   if(animal.kind&&this.sim.land)animal.bed=this.sim.land.height(animal.x,animal.z);
  }
  if(this.hand?.some(item=>item.animal.shellBody))rehomeShellBeds(this.sim);
  if(this.sim.handSectors&&this.sim.ecology?.origins){rehomeSwimmers(this.sim);transferVisitors(this.sim);}
  if(this.sim.handSectors){this.sim.handSectors=null;this.sim._lastStreamKey=null;}
  this.hand=null;
 }
 pick(ray, nearest) {
  const p = new T.Vector3();
  const closest = new T.Vector3();
  for(const sector of this.sim.sectorRecords.values())for(const residents of [sector.callSites,sector.grasshoppers,sector.darklings,sector.coffeeSnails,sector.marshIsopods,sector.isopods,sector.earwigs,sector.roveBeetles,sector.springtails,sector.carrionBeetles,sector.sweatBees,sector.buckeyes,sector.duneWings,sector.blueberryBees,sector.miningBees,sector.sandWasps,sector.pondhawks,sector.teal,sector.pinks,sector.scaup,sector.redheads,sector.sardines,sector.treefrogs,sector.striders,sector.backswimmers,sector.pondHunters,sector.anoles,sector.mockingbirds,sector.warblers,sector.duneSites])for(const a of residents??[]){
   if(!a.present||a.alive===false)continue;
   if(Math.abs(ray.origin.x-a.x)>15||Math.abs(ray.origin.z-a.z)>15)continue;
   const bed=this.groundContact?.land?this.groundContact:this.sim.land;
   const y=a.bipedRig||a.fishSpine||a.arrow||a.skate||a.oars||a.frog||a.lookout||a.stride?.reptile||a.stride?.hopper&&a.hop?a.y:residents!==sector.duneSites?insectDisplayY(a,this.groundContact?.land?bed:null)
    :(bed?.height(a.x,a.z)??a.bed)+(a.y-a.bed);
   p.set(a.x,y,a.z);
   if(p.distanceToSquared(ray.origin)>225||ray.distanceSqToPoint(p)>(a.kind==='mice'?.05:.026)**2)continue;
   ray.closestPointToPoint(p,closest);
   const distance=closest.distanceTo(ray.origin);
   if(nearest&&nearest.distance<=distance)continue;
   nearest={point:closest.clone(),normal:closest.clone().sub(p).normalize(),distance,
    materialId:a.bodyMaterial??(a.bipedRig?'bird-plumage':this.sim.materialByGuild?.[a.guild]??(a.kind==='sweat-bee'?greenShell:a.kind==='mice'||a.kind==='snakes'?'animal-hide':'insect-chitin')),propLabel:a.commonName+' ('+a.scientific+') · '+(a.adult===false?(a.lifeStage??'nymph')+' · ':'')+(singingInsects.has(a)?'calling':a.state)};
  }
  for (const a of this.sim.agents) {
   if (!a.emerged || a.visibility < 0.15) continue;
   p.set(a.x, a.y, a.z);
   const r = Math.max(0.06, a.len * 1.4, a.width * 1.2);
   const d2 = ray.distanceSqToPoint(p);
   if (d2 > r * r) continue;
   ray.closestPointToPoint(p, closest);
   const distance = closest.distanceTo(ray.origin);
   if (nearest && nearest.distance <= distance) continue;
   nearest = {
    point: closest.clone(),
    normal: closest.clone().sub(p).normalize(),
    distance,
    materialId: a.bodyMaterial ?? this.sim.materialByGuild?.[a.guild] ?? 'crab-chitin',
    propLabel: a.vault?'Giant hobbleshell':`${a.commonName} (${a.scientific}) · ${a.stateLabel}${a.attention&&a.gazeWeight>.35?' · attending to '+a.attention.kind:''}${(a.fear || 0) > 0.25 ? ` · fear ${Math.round(a.fear * 100)}%` : ''}`,
   };
  }
  return nearest;
 }

 activeCountsByGuild() {
  const counts = {};
  for (const a of this.sim.agents) {
   counts[a.guild] = (counts[a.guild] || 0) + (a.emerged && a.visibility > 0.2 ? 1 : 0);
  }
  return counts;
 }

 dispose() {
  this.mesh.removeFromParent();
  this.geometry.dispose();
  this.material.dispose();
  this.softMesh.removeFromParent();
  this.softGeometry.dispose();
  this.softMaterial.dispose();
  this.wallCaster?.material.dispose();
  this.waterSkin?.material.dispose();
  this.aggregateMesh?.geometry.dispose();
  this.aggregateMesh?.material.dispose();
  this.shadowMaterial.dispose();
 }
}
