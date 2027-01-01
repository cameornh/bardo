import {growHammockTree} from './hammock-trees.js';
import {growYucca,growHoneycombhead} from './scrub-flowers.js';
import {marshPlants,swalePlants} from './salt-marsh.js';
import {beachBean,groundcherry,goldenrod,gopherApple,beachCroton,seasideSpurge,seabeachAmaranth,duneSandspur,blanketflower,duneBlueberry,woodyGoldenrod,frostweed,adamsNeedle,honeycombhead,beachPrimrose} from './drift-seed.js';
import {yaupon,sandHolly,redBay,sparkleberry,hammockTrees} from './woodland-edge.js';
import {myrtleOak,chapmanOak} from './dune-scrub.js';
import {initialRunup} from './barrier-geology.js';
// St. Andrews State Park / Shell Island coastal beach ecosystem assembly.
// All 20 botanical species and 13 coastal animal assets are generated procedurally
// so every flora & fauna specimen is an editable studio asset with joints & Gaussian marks.
import {installIslandFinishes} from './spectral-presets.js';
import {Wetland} from './wetland.js';
import {randomSequence} from './family.js';
import {DEFAULT_COASTAL_CLIMATE} from './coastal-climate.js';
import {
 COASTAL_SPECIES, SPECIES_BY_ID, growCoastalSpecies, growMarshPlant, growMyrtleOak, growChapmanOak, growHolly, growRedBay, growSparkleberry, growGopherApple, growDuneBlueberry, growWoodyGoldenrod, growFrostweed, growBeachBean, growGroundcherry, growGoldenrod, growCroton, growSpurge, growAmaranth, growSandspur, growBlanketflower, growBeachPrimrose,
 growCrown, growCoastalPalm, installCoastalMaterials, speciesSuitability
} from './coastal-flora.js';
import {installCoastalFaunaAssets, installCoastalFaunaMaterials} from './coastal-fauna-assets.js';

export const GARDEN_SEED = 2187;
export {growCrown};

const TAU = 2 * Math.PI;
// 3 focal hero flora species (14 parts) leaving 18 free preview part slots
// inside LIMITS.previewParts (32) so users can freely drop in animals & sculpts.
const FOCAL_IDS = [
 'coastal-reed',
 'sea-oats',
 'needlerush'
];

export function populateWindGarden(library, place, seed = GARDEN_SEED, climateOverrides = null, live=false) {
 const rng = randomSequence(seed);
 const family = library.families.find(f => f.id === 'example-rushes');
 const seasonal=library.families.filter(f=>['example-panhandle-palms','example-salt-marsh','example-dune-scrub','example-strand','example-swale','example-dune-herbs'].includes(f.id));
 const oldIds=[...family.members,...seasonal.flatMap(f=>f.members)].map(m=>m.assetId);
 library.families=library.families.filter(f=>!seasonal.includes(f));
 library.assets = library.assets.filter(a => !oldIds.includes(a.id));

 const climate = {...DEFAULT_COASTAL_CLIMATE, ...(climateOverrides || {})};
 library.world.climate = climate;
 library.world.wind = {
  speed: climate.prevailingWindSpeed,
  heading: climate.prevailingWindHeading,
  turbulence: 0.72
 };
 installCoastalMaterials(library,live);
 installCoastalFaunaMaterials(library);

 if(live){library.world.coastVersion=1;library.world.barrierRunup=initialRunup;}
 const landscape = new Wetland(seed, climate, library.materials.find(m => m.id === 'sand'),library.world.coastVersion,library.world.barrierRunup);
 library.world.wetlandSeed = landscape.seed;

 family.name = 'Coastal dune flora';
 family.members = [];
 const generated = new Map();
 for (const spec of COASTAL_SPECIES) {
  const assetSeed = Math.floor(rng() * 4294967296);
  const a = growCoastalSpecies(spec.id, assetSeed, {live});
  a.ecology = {
   guild: spec.guild,
   scientificName: spec.scientificName,
   maxRenderDist: spec.maxRenderDist,
   conform: spec.conform ?? 0,
   canopyTint: spec.canopyTint
  };
  library.assets.push(a);
  family.members.push({assetId: a.id, weight: 1});
  generated.set(spec.id, a);
 }
 // The St. Andrews inventory records saw and cabbage palms. Dwarf and needle
 // palms also establish in sheltered freshwater hammocks in the live beach.
 const palmMembers = ['saw-palmetto', 'cabbage-palm'].map(id=>({assetId:'example-'+id, weight:1}));
 const addPalm = (species, suffix, label, options, role) => {
  const id='example-'+species+suffix;
  const asset=growCoastalPalm(species,seed ^ (0x47d42e1*(palmMembers.length+1)),{...options,id,name:label,live});
  asset.ecology={...generated.get(species)?.ecology, scientificName:asset.palm.scientificName, palmRole:role, maxRenderDist:role==='recruit'?120:220};
  library.assets.push(asset);
  palmMembers.push({assetId:id,weight:1});
 };
 addPalm('saw-palmetto','-young','Young saw palmetto',{maturity:.15},'recruit');
 addPalm('cabbage-palm','-young','Trunkless cabbage palm',{maturity:.42},'recruit');
 addPalm('dwarf-palmetto','','Dwarf palmetto',{},'regional');
 addPalm('needle-palm','','Needle palm · female',{sex:'female'},'regional');
 addPalm('needle-palm','-male','Needle palm · male',{sex:'male'},'regional');
 addPalm('dwarf-palmetto','-young','Young dwarf palmetto',{maturity:.15},'regional');
 addPalm('needle-palm','-young','Young needle palm',{maturity:.15},'regional');
 library.families.push({id:'example-panhandle-palms',name:'Panhandle palms',members:palmMembers});
 if(live){
  const members=marshPlants.map((spec,i)=>{
   const a=growMarshPlant(spec,seed^Math.imul(0x1be5ae7,i+1));
   library.assets.push(a);
   return {assetId:a.id,weight:1};
  });
  library.families.push({id:'example-salt-marsh',name:'Salt marsh',members});
  const shrub=growMyrtleOak(myrtleOak,seed^0x253ba42);
  const bean=growBeachBean(beachBean,seed^0x54ba9cd);
  const apple=growGopherApple(gopherApple,seed^0x1977c43);
  const chapmans=[false,true].map(young=>growChapmanOak(chapmanOak,seed^0x7183e57,young));
  const berries=[0,1,2].map(stage=>growSparkleberry(sparkleberry,seed^0x4d3138b,stage));
  const bays=[false,true].map(young=>growRedBay(redBay,seed^0x14fced3,young));
  const sandHollies=[0,1,2].map(stage=>growHolly(sandHolly,seed^0x7c5acba,stage));
  const hollies=[0,1,2].map(stage=>growHolly(yaupon,seed^0x5c2b17d,stage));
  library.assets.push(shrub,bean,apple);
  const swale=swalePlants.map((spec,i)=>{
   const a=growMarshPlant(spec,seed^Math.imul(0x2454aab,i+1));
   library.assets.push(a);
   return {assetId:a.id,weight:1};
  });
  const herb=growGroundcherry(groundcherry,seed^0x421a507);
  const herbs=[herb,growGoldenrod(goldenrod,seed^0x1ac4b6f)];
  const croton=growCroton(beachCroton,seed^0x47151cd);
  const blanket=growBlanketflower(blanketflower,seed^0x32b876d);
  const verbesina=growFrostweed(frostweed,seed^0x58af903);
  const chrysoma=growWoodyGoldenrod(woodyGoldenrod,seed^0x64c71a9);
  const blueberry=growDuneBlueberry(duneBlueberry,seed^0x54d90ec);
  const spurge=growSpurge(seasideSpurge,seed^0x5ab82fb);
  const amaranth=growAmaranth(seabeachAmaranth,seed^0x276c1b4);
  const sandspur=growSandspur(duneSandspur,seed^0x451bdfa);
  const primrose=growBeachPrimrose(beachPrimrose,seed^0x24abe27);
  const gaps=[growYucca(adamsNeedle,seed^0x89d1cf3,false),growYucca(adamsNeedle,seed^0x89d1cf3,true),
   growHoneycombhead(honeycombhead,seed^0x4eb02ca)];
  const hammock=hammockTrees.flatMap(tree=>[false,true].map(young=>growHammockTree(tree,seed,young)));
  library.assets.push(...herbs,...hollies,croton,blanket,blueberry,spurge,primrose,amaranth,sandspur,...sandHollies,...chapmans,chrysoma,verbesina,...bays,...berries,...gaps,...hammock);
  herbs.push(blanket,primrose);
  library.families.push({id:'example-woodland',name:'Woodland edge',members:[...hollies,...sandHollies,...chapmans,chrysoma,verbesina,...bays,...berries,...hammock].map(a=>({assetId:a.id,weight:1}))});
  library.families.push({id:'example-dune-herbs',name:'Dune herbs',members:herbs.map(a=>({assetId:a.id,weight:1}))});
  library.families.push({id:'example-swale',name:'Freshwater swale',members:swale});
  library.families.push({id:'example-strand',name:'Open strand',members:[{assetId:bean.id,weight:1},{assetId:croton.id,weight:1},{assetId:spurge.id,weight:1},{assetId:amaranth.id,weight:1},{assetId:sandspur.id,weight:1}]});
  library.families.push({id:'example-dune-scrub',name:'Dune scrub',members:[{assetId:shrub.id,weight:1},{assetId:apple.id,weight:1},{assetId:blueberry.id,weight:1},...gaps.map(a=>({assetId:a.id,weight:1}))]});
 }
 installCoastalFaunaAssets(library, seed, live);
 if(live)installIslandFinishes(library);

 // Place a curated 6-species focal transect near the opening swale/foredune bank
 // totaling 28 parts (<= 32 LIMITS.previewParts), while all 14 species populate
 // the unbounded surrounding barrier island.
 const placed = [];
 for (const [idx, speciesId] of FOCAL_IDS.entries()) {
  const spec = SPECIES_BY_ID.get(speciesId);
  const asset = generated.get(speciesId);
  let bestX = (idx - 3) * 1.4, bestZ = 0, bestScore = -Infinity;
  const searchRadius = speciesId === 'coastal-reed' || speciesId === 'needlerush' ? 8 : 26;
  for (let attempt = 0; attempt < 96; attempt++) {
   const angle = rng() * TAU;
   const dist = Math.sqrt(rng()) * searchRadius;
   const cx = dist * Math.cos(angle), cz = dist * Math.sin(angle);
   const clearance = placed.reduce((min, p) => Math.min(min, Math.hypot(cx - p.x, cz - p.z)), Infinity);
   if (clearance < 1.30) continue;
   const env = landscape.environment(cx, cz);
   const suit = speciesSuitability(spec, env);
   const score = suit * 4 - dist * 0.045 + Math.min(2.0, clearance) * 0.15;
   if (score > bestScore) { bestX = cx; bestZ = cz; bestScore = score; }
   if (suit > 0.78 && clearance > 2.0 && dist < 14) break;
  }
  placed.push({x: bestX, z: bestZ});
  const y = landscape.height(bestX, bestZ);
  const size = 0.86 + 0.24 * rng();
  place(speciesId, bestX, y, bestZ, rng() * 360, size, speciesId + '-' + (idx + 1));
 }
}
