import {doubleCrab,marshMudCrab} from './reef-traits.js';
import {bedExposure,bladeArea,bottomEncounter} from './coastal-bed-life.js';

// Habitat-scale nutrient pools support autonomous residents on 48 m food patches.
// Mass is in the marine ledger's nutrient equivalents. Rates are provisional
// ecological-hour rates, not estimates of wild abundance or turnover.
export const smallBed=[
 {id:'benthic-microalgae',pool:'bedDiatoms',name:'Benthic microalgae',scientific:'Microphytobenthos',form:'Diatom film on sand',span:.068,half:.068,bed:true,aggregate:true},
 {id:'sand-amphipod',rake:0.85,speed:.026,width:.29,height:.32,food:'phytoplankton',yield:.40,flux:'amphipodFeeding',reverse:true,pool:'sandAmphipods',name:'Burrowing sand amphipod',scientific:'Haustoriidae',form:'Filtering in wet sand',span:.009,half:.045,bed:true,animal:true},
 {id:'grass-cerith',speed:.0018,width:.35,height:.34,food:'epiphytes',yield:.43,flux:'cerithGrazing',meadow:true,reverse:true,pool:'grassCeriths',name:'Grass cerith',scientific:'Bittiolum varium',form:'Grazing blade algae',span:.0065,half:.036,bed:true,animal:true},
 {id:'dwarf-brittle-star',speed:.006,width:.84,height:.055,food:'sedimentFood',yield:.34,flux:'starGathering',pool:'brittleStars',name:'Dwarf brittle star',scientific:'Amphipholis squamata',form:'Collecting organic particles',span:.028,half:.04,bed:true,animal:true},
 {id:'ribbon-worm',speed:.009,width:.081,height:.062,food:'sandAmphipods',yield:.48,flux:'wormPredation',pool:'ribbonWorms',name:'Hunting ribbon worm',scientific:'Hoplonemertea',form:'Probing for small crustaceans',span:.033,half:.018,bed:true,animal:true},
 {id:'ghost-shrimp',rake:1.4,pool:'ghostShrimp',name:'Burrowing ghost shrimp',scientific:'Callichirus major',form:'Sorting sand at a burrow',span:.082,bed:true,animal:true,speed:.023,width:.19,height:.13,food:'sedimentFood',yield:.36,flux:'shrimpSorting'},
 {id:'clam-worm',rake:0.65,pool:'clamWorms',name:'Clam worm',scientific:'Alitta succinea',form:'Probing organic sediment',span:.067,bed:true,animal:true,speed:.014,width:.11,height:.053,food:'sedimentFood',yield:.38,flux:'clamProbing'},
 {id:'grass-isopod',pool:'grassIsopods',name:'Grass flat isopod',scientific:'Idoteidae',form:'Browsing epiphytes',span:.014,bed:true,animal:true,speed:.012,width:.26,height:.115,food:'epiphytes',yield:.39,flux:'isopodBrowsing',meadow:true},
 {id:'variegated-urchin',pool:'variegatedUrchins',name:'Variegated sea urchin',scientific:'Lytechinus variegatus',form:'Cropping seagrass',span:.086,bed:true,animal:true,speed:.0045,width:.98,height:.64,food:'seagrassHealth',yield:.35,flux:'urchinGrazing',meadow:true,cohort:2},
 {id:'florida-sea-cucumber',pool:'seaCucumbers',name:'Florida sea cucumber',scientific:'Holothuria floridana',form:'Sifting surface sediment',span:.174,bed:true,animal:true,speed:.0028,width:.255,height:.19,food:'sedimentFood',yield:.29,flux:'cucumberSifting',cohort:2},
 {id:'horseshoe-crab',pool:'horseshoeCrabs',name:'Atlantic horseshoe crab',scientific:'Limulus polyphemus',
  form:'Probing sand for worms, snails and crustaceans',span:.405,bed:true,animal:true,speed:.054,width:.51,height:.172,
  food:'clamWorms',yield:.44,flux:'horseshoeFeeding',cohort:3,walker:true,maxDepth:2.6,
  prey:{clamWorms:1,grassCeriths:.62,ghostShrimp:.74,grassIsopods:.43,sandAmphipods:.38}}
];
// Free swimmers share the benthic census and budget, outside the microscope survey.
export const pipefish={id:'gulf-pipefish',pool:'gulfPipefish',name:'Gulf pipefish',scientific:'Syngnathus scovelli',
 form:'Hunting among blades',span:.102,bed:true,animal:true,swimmer:true,meadow:true,speed:.078,width:.044,height:.065,
 food:'meiofauna',yield:.4,flux:'pipefishFeeding'};
// Both tube-snouted hunters draw from the regional seagrass fish guild.
export const seahorse={...pipefish,id:'lined-seahorse',name:'Lined seahorse',scientific:'Hippocampus erectus',
 form:'Taking prey from blades',span:.118,speed:.041,width:.115,height:.24,upright:true,minCover:.5,meadowDepth:2.6};
// The regional filtering amphipod budget supports open-sand burrowers
// and tube dwellers in vegetated sediment. No new food column or reserve.
export const tubeAmphipod={...smallBed.find(s=>s.pool==='sandAmphipods'),id:'tube-amphipod',
 name:'Tube-building amphipod',scientific:'Ampelisca abdita',form:'Filtering above a sediment pocket',
 span:.0076,width:.216,height:.382,speed:.011,reverse:false,meadow:true,builder:true,minCover:.29};
// Burrowing decapods and worms draw their settlers from the existing
// regional stocks. Their individual intakes sample suspended food.
export const ventilators=[
 {id:'burrowing-mud-shrimp',name:'Burrowing mud shrimp',scientific:'Upogebia affinis',
  form:'Fanning water through a mud burrow',span:.064,width:.213,height:.172,speed:.021,
  pool:'ghostShrimp',bed:true,animal:true,food:'phytoplankton',yield:.36,flux:'burrowFiltering',
  duct:{fans:4,hz:3.8,radius:.067,stroke:.091,lining:0,opening:.13,depth:.55,flare:.174},minSalt:.22,maxDepth:1.94},
 {id:'parchment-tube-worm',name:'Parchment tube worm',scientific:'Chaetopterus spp.',
  form:'Straining plankton through a mucus net',span:.114,width:.197,height:.095,speed:.035,
  pool:'bedWorms',bed:true,animal:true,food:'phytoplankton',yield:.36,flux:'tubeFiltering',
  duct:{fans:3,hz:1.65,radius:.081,stroke:.102,lining:1,opening:.115,depth:.433,flare:0},minSalt:.55,maxDepth:2.85}
];
// The existing grassIsopods column accounts for crustaceans browsing
// epiphytes. Resolve two more consumers against that finite inventory.
const browser=smallBed.find(s=>s.pool==='grassIsopods');
export const meadowGrazers=[
 {...browser,id:'longnose-spider-crab',name:'Longnose spider crab',scientific:'Libinia dubia',
  form:'Picking algae from lower blades',span:.067,width:.85,height:.54,speed:.032,
  browse:{reach:.89,stance:.74,density:1160,lifeDays:730,strokeRate:3.5}},
 {...browser,id:'skeleton-shrimp',name:'Skeleton shrimp',scientific:'Caprellidae',
  form:'Scraping a blade with hooked claws',span:.014,width:.094,height:.107,speed:.006,
  browse:{reach:.48,stance:.135,density:1050,lifeDays:120,strokeRate:6.4,clasp:true}}
];
// Resolve rock scrapers and sediment collectors within the existing
// grazer and deposit-feeder inventories. Length excludes spines.
export const urchins=[
 {id:'arbacia-urchin',name:'Arbacia sea urchin',scientific:'Arbacia punctulata',
  form:'Scraping attached film',span:.044,width:.98,height:.61,speed:.0036,
  bed:true,animal:true,pool:'variegatedUrchins',food:'bedDiatoms',yield:.35,flux:'rockScraping',
  urchin:{spine:.49,oral:0,dig:0,half:.094,density:1220,lifeDays:730}},
 {id:'heart-urchin',name:'Heart urchin',scientific:'Moira atropos',
  form:'Gathering buried detritus',span:.029,width:.88,height:.60,speed:.0016,
  bed:true,animal:true,pool:'seaCucumbers',food:'sedimentFood',yield:.29,flux:'depositGathering',
  urchin:{spine:.087,oral:.29,dig:.78,half:.31,density:1150,lifeDays:540}}
];
export const bedAnimals=smallBed.filter(s=>s.animal);

// Small crustaceans among the blades are a fraction of the bed's
// meiofauna. Encounter is limited by blade area and underwater daylight.
export function bladePrey(leaves,light,prey){
 return leaves>0&&light>0&&prey>0?prey*leaves/(.16+leaves)*light/(.085+light):0;
}
// A grazer spends active time either searching or handling food. Use the
// same half-saturation as the actual bites. Epiphyte density is per blade
// area, and without living blades even a thick residual film is inaccessible.
const grazerHalf={grassCeriths:.075,grassIsopods:.083,variegatedUrchins:.44};
export function handlingTime(s,grass,film){
 if(!(grass>0))return 0;
 const density=s.food==='epiphytes'?film/bladeArea(grass):grass;
 return density/(density+grazerHalf[s.pool]);
}
export const mealGain=.22;
export const mealInterval=(a,phase=a.phase)=>2.3+1.1*Math.cos(phase+a.gait);
export const aerobicScope=oxygen=>oxygen/(.16+oxygen);
export const meadowWalkers=new Map(bedAnimals.filter(s=>s.meadow).map(s=>[
 s.pool,(stock,key)=>aerobicScope(stock('marineOxygen',key))*
  (1-handlingTime(s,stock('seagrassHealth',key),stock('epiphytes',key)))
]));
const hunted=new Set(bedAnimals.flatMap(s=>s.prey?Object.keys(s.prey):[s.food]));
const diet=bedAnimals.find(s=>s.walker).prey;
export const bedPrey=new Set(bedAnimals.filter(s=>hunted.has(s.pool)).map(s=>s.pool));
// Sessile colonies share the seabed species index. Each fan lives on its
// own substrate tile and keeps its broken arms in the shore edit journal.
// They do not enter the mobile residents' patch migration or biomass pools.
export const crownCoral={
 id:'crown-coral',name:'Salmon crown coral',zone:'Nearshore',sessile:true,animal:true,
 depth:[1.48,5.25],offshore:[24,105],span:.85,
 note:'A wide trunk fans into flattened forks. Pale polyps catch zooplankton and fold their tentacles inward when touched. Drying can pull a polyp free from its tip while neighbouring polyps stay attached. Dry branches burn slowly with a blue flame. Rare waist-high bundles of seven cuttings stand on the upper beach and along tidal inlet banks. A slipped reed hitch holds them together. Windblown sand gathers around the cut ends.'
};
export const antlerCoral={
 id:'white-coral',name:'White antler coral',zone:'Nearshore',sessile:true,animal:true,
 note:'A pale stem curves up from the seabed or out of a submerged wall. It forks where the water brightens. The rounded tips often stand above the waves while lower polyps feed underwater.'
};
// Swales have their own nutrient, oxygen and recruitment pools.
export const swaleLarva={id:'swale-larvae',name:'Swale insect larvae',form:'Midge larva',pool:'swaleLarvae',
 half:.65,span:.012,bed:true,swale:true,width:.088,height:.073,speed:.007,cohort:4};
// These bottom grazers follow the moving water's edge. They can walk
// on exposed sand, so they share shore routes and wrack with strand fauna.
export const intertidalGrazers=[
 {id:'eyed-crab',name:'Eyed crab',guild:'eyedCrabs',length:.081,width:1.45,height:.63,pace:.129,
  intertidal:true,tidalRange:[-.035,.26],clubbed:true,densityKgM3:1150,food:{wrack:.68,benthicAlgae:.32},color:[.955,.819,.624],zone:'Open beach',
  note:'Look for an ivory crab with cream along the shell edge and leg joints. Approach from the front and watch the round black pupils turn toward you or a passing animal. The slate rims stay put, with a fine stippled edge against the whites. It grazes on washed-up plants and sidesteps across damp sand. When startled, it raises the blunt clubs at the ends of its long arms. Even the young have clubs and leave pale casts as they molt.'}
];
export const crestedOyster={id:'crested-oyster',name:'Crested oyster',scientific:'Ostrea equestris',
 zone:'Shallows',animal:true,sessile:true};
export const easternOyster={id:'eastern-oyster',name:'Eastern oyster',scientific:'Crassostrea virginica',
 zone:'Shallows',animal:true,sessile:true};
export const hookedMussel={id:'hooked-mussel',name:'Hooked mussel',scientific:'Ischadium recurvum',
 zone:'Shallows',animal:true,sessile:true};
export const bedById=new Map([...bedAnimals,...ventilators,...meadowGrazers,...urchins,swaleLarva,pipefish,seahorse,tubeAmphipod,hookedMussel,doubleCrab,marshMudCrab,crownCoral,antlerCoral,easternOyster,crestedOyster,...intertidalGrazers].map(s=>[s.id,s]));

// A preferred stand for new arrivals and returning residents. A displaced
// animal can still swim outside it when no suitable plot remains.
export function meadowPlots(s,sand,level){
 return sand.filter(p=>p.patch>=(s.minCover??.36)&&level-p.bed<(s.meadowDepth??Infinity));
}
export function bedPlots(s,sand,level){
 if(!s.maxDepth)return sand;
 const shallow=sand.filter(p=>level-p.bed<s.maxDepth);
 const open=shallow.filter(p=>p.patch<.36);
 return open.length?open:shallow;
}

// The same ordered expansion defines the live solver columns and the
// reserve floors charged when an older beach first acquires these stocks.
// Attached filter feeders ride on weed and have no walking survey entry.
const partition=[
  ['bedDiatoms','marineNutrients',.14],['sandAmphipods','plankton',.09],
  ['grassCeriths','epiphytes',.12],['brittleStars','sedimentFood',.085],['ribbonWorms','bedWorms',.046],
  ['ghostShrimp','sedimentFood',.046],['clamWorms','bedWorms',.065],['grassIsopods','epiphytes',.074],
  ['variegatedUrchins','epiphytes',.075],['seaCucumbers','sedimentFood',.034],
  ['horseshoeCrabs','bedWorms',.027],
  // Attached microscopic filter feeders were pooled with suspended prey.
  ['raftFilm','plankton',.02],['gulfPipefish','meiofauna',.038]
];
export const bedPools=partition.map(([pool])=>pool);
const fishIndex=12+bedPools.indexOf(pipefish.pool);

export function splitBenthos(r,previous,budget){
 for(const [to,from,share] of partition){
  if(previous?.[to]!==undefined)continue;
  const split=share*Math.max(0,r[from]-.02);
  r[from]-=split;
  r[to]=.02+split;
  if(budget)budget.opening+=.02;
 }
}

// Called before the plankton step credits production. Pass only the
// remaining uncommitted food so simultaneous demands cannot double-spend.
export function feedBenthos(row,h,temp,light,air,lift,share,b,n,p,s,coat,leaves,meio){
 const d=row[12]-.02,a=row[13]-.02,c=row[14]-.02,t=row[15]-.02,w=row[16]-.02;
 const active=h*temp*air;
 const eat=(stock,food,rate,half)=>Math.min(food,active*rate*stock*food/(half+food));
 // Aerobic scope limits feeding well before resting demand goes unmet.
 // Both costs follow the same temperature factor. The critical fraction
 // is a model assumption in normalized oxygen units, shared across the bed.
 const maintenance=.35*temp;
 const deficit=Math.max(0,maintenance-air)/.35;
 const loss=x=>Math.min(x,h*x*(.004*temp+.091*x+.021*deficit));
 // Smaller prey left after worm grazing. Today's brood and sediment
 // returns enter the next interval, just as for the other residents.
 const fish=row[fishIndex]-.02,deadFish=loss(fish);
 const suction=eat(fish,bladePrey(leaves,light,meio),.21,.033);
 row[9]-=suction;
 row[fishIndex]+=pipefish.yield*suction-deadFish;
 row[4]+=(1-pipefish.yield)*suction+deadFish;
 b.pipefishFeeding+=share*suction;
 const fix=Math.min(n,h*temp*.64*d*light/(.18+light)*n/(.4+n)/(1+3*d));
 const scour=Math.min(d,h*(.018+.075*lift+.045*d)*d);
 const filter=eat(a,p,.143,.25);
 // A mouth sweeps an area of blade. Use the same film per leaf area as
 // light transmission, with only the film remaining after sloughing.
 const area=bladeArea(leaves),exposure=bedExposure(row[11]);
 const scrape=leaves>0?eat(c,coat,.094,grazerHalf.grassCeriths*area):0;
 const collect=eat(t,s,.052,.35);
 const graze=eat(t,d-scour,.056,.16);
 const deadA=loss(a),deadC=loss(c),deadT=loss(t),deadW=loss(w);
 // Search the surviving stock, before applying the predator's handling
 // time. A failed probe does not consume prey or create an energy gain.
 const found=x=>x*bottomEncounter(x);
 const hunt=eat(w,found(a-deadA),.079,.085);
 const shrimp=row[17]-.02,clam=row[18]-.02,isopod=row[19]-.02;
 const sort=eat(shrimp,s-collect,.081,.37);
 const probe=eat(clam,s-collect-sort,.089,.29);
 const browse=leaves>0?eat(isopod,coat-scrape,.076,grazerHalf.grassIsopods*area):0;
 // Charge grazing against surviving blades and sifting against sediment
 // left by the other deposit feeders. Rejected material stays on the bed.
 const urchin=row[20]-.02,cucumber=row[21]-.02;
 const cut=eat(urchin,leaves,.066,grazerHalf.variegatedUrchins);
 const sift=eat(cucumber,Math.max(0,s-collect-sort-probe),.085,.28);
 const deadU=loss(urchin),deadCuke=loss(cucumber);
 row[11]-=cut;
 row[20]+=.35*cut-deadU;
 row[21]+=.29*sift-deadCuke;
 row[4]+=deadU+deadCuke+.65*cut-.29*sift;
 b.urchinGrazing+=share*cut;
 b.cucumberSifting+=share*sift;
 const deadS=loss(shrimp),deadL=loss(clam),deadI=loss(isopod);
 row[17]+=.36*sort-deadS;
 // A single handling-time budget shared across the remaining prey.
 // Remove prior deaths and ribbon worm kills before computing availability.
 const crab=row[22]-.02,deadH=loss(crab);
 const worms=found(clam-deadL)*diet.clamWorms,ceriths=found(c-deadC)*diet.grassCeriths*exposure;
 const shrimpLeft=found(shrimp-deadS)*diet.ghostShrimp,bugs=found(isopod-deadI)*diet.grassIsopods*exposure;
 const pods=found(a-deadA-hunt)*diet.sandAmphipods;
 const supply=worms+ceriths+shrimpLeft+bugs+pods;
 const forage=eat(crab,supply,.081,.057);
 const taken=forage/(supply||1);
 row[13]-=taken*pods;
 row[14]-=taken*ceriths;
 row[17]-=taken*shrimpLeft;
 row[19]-=taken*bugs;
 row[18]+=.38*probe-deadL-taken*worms;
 row[22]+=.44*forage-deadH;
 row[4]+=.56*forage+deadH;
 b.horseshoeFeeding+=share*forage;
 row[19]+=.39*browse-deadI;
 row[4]+=deadS+deadL+deadI-.36*sort-.38*probe+.61*browse;
 row[6]-=browse;
 b.shrimpSorting+=share*sort;
 b.clamProbing+=share*probe;
 b.isopodBrowsing+=share*browse;
 row[12]+=fix-scour-graze;
 row[13]+=.40*filter-deadA-hunt;
 row[14]+=.43*scrape-deadC;
 row[15]+=.34*(collect+graze)-deadT;
 row[16]+=.48*hunt-deadW;
 row[0]-=fix;
 row[1]-=filter;
 row[6]-=scrape;
 row[4]+=scour+deadA+deadC+deadT+deadW+.60*filter+.57*scrape-.34*collect+.66*graze+.52*hunt;
 b.diatomGrowth+=share*fix;
 b.amphipodFeeding+=share*filter;
 b.cerithGrazing+=share*scrape;
 b.starGathering+=share*(collect+graze);
 b.wormPredation+=share*hunt;
 return {use:.085*(suction+filter+scrape+collect+graze+hunt+sort+probe+browse+cut+sift+forage),gain:.38*fix};
}
export const bedFluxes={pipefishFeeding:0,diatomGrowth:0,amphipodFeeding:0,cerithGrazing:0,starGathering:0,wormPredation:0,shrimpSorting:0,clamProbing:0,isopodBrowsing:0,urchinGrazing:0,cucumberSifting:0,horseshoeFeeding:0};
