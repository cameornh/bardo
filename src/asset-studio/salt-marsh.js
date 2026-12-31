// A patch grows from a stable seed bank, independent of the render radius.
// Sample a representative year of the same Gulf tide used by the ocean.
// Eight-hour offsets drift through the diurnal cycle over the lunar month.
import {panamaTide} from './coastal-astronomy.js';

let highWater;
export function inundation(height){
 if(!highWater){
  highWater=Float64Array.from({length:365*3},(_,i)=>{
   const tide=panamaTide(i*8);
   return tide.astroTideM+tide.stericM;
  }).sort();
 }
 let lo=0,hi=highWater.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(highWater[mid]<height)lo=mid+1;else hi=mid;
 }
 return 1-lo/highWater.length;
}

// Broad, overlapping recruitment envelopes, not local survey measurements.
// Flood and salinity ranges are fractions. Spacing is in metres.
export const marshScale=1/3;
export const marshPlants=[
 {id:'sea-oxeye',name:'Sea oxeye',scientificName:'Borrichia frutescens',
  salt:[.19,.88],flood:[0,.13],spacing:.50,spread:.84,shoots:4,moisture:.10,
  note:'Silver-green leaves and yellow flower heads mark the better drained edge of the upper marsh.'},
 {id:'saltgrass',name:'Saltgrass',scientificName:'Distichlis spicata',
  salt:[.16,1],flood:[0,.28],spacing:.23,spread:1.25,shoots:9,moisture:.22,
  note:'Rhizomes send up rows of short, stiff blades in brackish and salty high marsh.'},
 {id:'perennial-glasswort',name:'Perennial glasswort',scientificName:'Salicornia ambigua',
  salt:[.46,1],flood:[.015,.45],spacing:.21,spread:.74,shoots:6,moisture:.55,
  note:'Jointed green shoots fork above a creeping base on damp salt flats. Older tips flush rusty red.'},
 {id:'saltwort',name:'Saltwort',scientificName:'Batis maritima',
  salt:[.34,1],flood:[.002,.34],spacing:.29,spread:1.03,shoots:6,moisture:.42,
  note:'Thick, opposite leaves crowd the arching stems of a spreading mat on the saline marsh margin.'},
 {id:'saltmarsh-bulrush',name:'Saltmarsh bulrush',scientificName:'Bolboschoenus robustus',
  salt:[.10,.64],flood:[.075,.51],spacing:.31,spread:1.39,shoots:8,moisture:.61,
  note:'Look for lines of upright stems on brackish banks that flood regularly. Long leaf blades project past a small cluster of chestnut spikelets.'}
];
// Root-zone depth relative to the fresh lens, in metres. The lens and
// pore-water salt index change together with the local moisture balance.
// Yearly recruitment and loss use the same wet bank as the visible
// shoots. A deep deposit can bury the growing tip even in suitable mud.
function bankRates(id,cover,burial,colonization,turnover){
 const emerges=depth=>ramp((burial-depth)/(burial-cover));
 const rates=e=>{
  const fit=marshSuitability(swaleById.get(id),e)*emerges(e.burial??0);
  return {arrival:colonization*fit,loss:turnover+1.17*(1-fit),fit};
 };
 return Object.assign(rates,{emerges});
}
export const spikerushRates=bankRates('gulf-coast-spikerush',.04,.17,1.25,.52);
export const arrowheadRates=bankRates('duck-potato',.03,.13,.91,.37);
export const cattailRates=bankRates('southern-cattail',.055,.25,1.42,.268);
export const maidencaneRates=bankRates('maidencane',.042,.18,1.42,.33);
// Sandy pond margins with a moist root zone but little standing water.
// The short rhizomes form dense tussocks instead of long rows of culms.
export const sandCordgrass={id:'sand-cordgrass',name:'Sand cordgrass',scientificName:'Spartina bakeri',
 salt:[0,.39],depth:[-.39,.12],moisture:.54,naturalScale:.41,
 rates:bankRates('sand-cordgrass',.045,.19,.76,.25),layer:'tall',gap:.56,scale:[.30,.13],
 survey:'bakeri',reach:154,stream:0x214a7639,buds:2,origin:'rhizome',
 note:'Look along damp sand behind the dunes for a fountain of fine, arching leaves. Small brown flower spikes rise through the middle in spring. The grass thins where salt builds up or deep water covers the bank.'};
export const swalePlants=[
 {id:'pickerelweed',name:'Pickerelweed',scientificName:'Pontederia cordata',
  salt:[0,.18],depth:[-.045,.32],moisture:.83,spacing:.32,spread:1.18,shoots:7,
  note:'Blue-violet flower spikes rise above broad, heart-shaped leaves. Look along the shallow edges of fresh dune ponds. Shoots spread outward from a rooted patch, thinning where salt reaches the bank.'},
 {id:'gulf-coast-spikerush',name:'Gulf coast spikerush',scientificName:'Eleocharis cellulosa',
  salt:[0,.36],depth:[-.10,.37],moisture:.75,naturalScale:.10,
  rates:spikerushRates,layer:'understorey',gap:.155,scale:[.072,.028],survey:'eleocharis',reach:165,stream:0x790cb335,
  // Slender shoots can rise between the leaves of broad emergents.
  understorey:true,buds:9,origin:'rhizome',
  note:'Look for green, round stems rising in close ranks from the wet bank. A single straw-colored spikelet caps each flowering stem. Creeping rhizomes carry the stand into shallow water and the slightly salty margins of dune ponds.'},
 {id:'duck-potato',name:'Duck potato',scientificName:'Sagittaria lancifolia',
  salt:[0,.21],depth:[-.055,.32],moisture:.81,naturalScale:.36,
  rates:arrowheadRates,layer:'broadleaf',gap:.34,scale:[.235,.125],survey:'sagittaria',reach:165,stream:0x4186ae79,
  buds:5,origin:'corm',
  note:'Look for fans of long, pointed leaves in the shallows of fresh dune ponds. White flowers with three rounded petals open in tiers above the leaves. New shoots can sprout from underground corms in nearby wet sand.'},
 {id:'southern-cattail',name:'Southern cattail',scientificName:'Typha domingensis',
  salt:[0,.35],depth:[-.06,.56],moisture:.79,naturalScale:.42,
  rates:cattailRates,layer:'tall',gap:.31,scale:[.30,.14],survey:'typha',reach:177,stream:0x3271248f,
  buds:7,origin:'rhizome',
  note:'Look for narrow green blades and a tall cinnamon-brown spike in the shallows. A gap separates the dense lower flowers from the slimmer pollen-bearing tip. Underground stems send up new fans on wet banks.'},
 {id:'maidencane',name:'Maidencane',scientificName:'Panicum hemitomon',
  salt:[0,.17],depth:[-.13,.44],moisture:.75,naturalScale:.39,
  rates:maidencaneRates,layer:'tall',gap:.245,scale:[.29,.14],survey:'hemitomon',reach:177,stream:0x49af60db,
  // Narrow stems can emerge through mixed vegetation. Only other
  // shoots of the same grass fill a gap in its rhizome network.
  understorey:true,buds:8,origin:'rhizome',
  note:'Broad, pointed blades alternate up jointed stems. Look for narrow sprays of grain above the leaves in summer. Creeping rhizomes spread through saturated sand and shallow water along the fresher edges of dune ponds.'},
 sandCordgrass
];
export const swaleBank=swalePlants.filter(s=>!s.rates);
export const swaleById=new Map(swalePlants.map(p=>[p.id,p]));
export const marshById=new Map(marshPlants.map(p=>[p.id,p]));
const ramp=x=>Math.max(0,Math.min(1,x));
export function bankSoil(spec,moisture,salinity){
 return ramp((spec.salt[1]-salinity)/.06)*ramp((moisture-spec.moisture)/.11);
}
export function marshSuitability(spec,e,datum){
 if(spec.depth){
  // Emergent leaves must clear the water while the root stays saturated.
  // A salt-sensitive plant has no minimum salinity requirement.
  const depth=e.waterTable-e.elevation,[low,high]=spec.depth;
  return ramp((depth-low)/.085)*ramp((high-depth)/.10)*bankSoil(spec,e.moisture,e.salinity)*
   ramp((.43-e.slope)/.26)*(1-e.sandMobility)*(e.duneCover??1);
 }
 const dz=e.elevation-datum;
 if(dz<-.08||dz>.84||e.moisture<spec.moisture||e.salinity<spec.salt[0])return 0;
 const wet=inundation(dz),[low,high]=spec.flood;
 const flooding=ramp((high-wet)/.075)*(low?ramp((wet-low)/.035):1);
 return flooding*ramp((e.salinity-spec.salt[0])/.16)*ramp((spec.salt[1]+.09-e.salinity)/.13)*
  ramp((e.moisture-spec.moisture)/.18)*ramp((.53-e.slope)/.32)*
  (1-e.sandMobility)*(e.duneCover??1);
}

export function recruitMarsh(land,tx,tz,tile,out,variants,rand,bank=marshPlants){
 // A founder must compete for a gap. Each new rooted shoot must still
 // survive its own flooding regime, including across a steep creek bank.
 const datum=land.climate.seaLevelOffset;
 const shore=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 const tidal=bank.every(s=>s.flood);
 if(tidal&&(shore<28||shore>335))return;
 for(let i=0;i<22;i++){
  const x=(tx+rand())*tile,z=(tz+rand())*tile;
  const y=land.height(x,z);
  if(tidal){
   if(y<datum-.08||y>datum+.84)continue;
  }else{
   // Cheap rejection before sampling slope, shelter and substrate.
   const depth=land.aquiferHead(land.shoreDistance(x,z))-y;
   if(!bank.some(s=>depth>=s.depth[0]&&depth<=s.depth[1]))continue;
  }
  const seedbed=land.environment(x,z,y);
  let total=0,spec;
  for(const s of bank){
   if(!variants.has(s.id))continue;
   const weight=marshSuitability(s,seedbed,datum);
   if(weight>0){total+=weight;if(rand()*total<weight)spec=s;}
  }
  if(!spec||rand()>total)continue;
  const heading=rand()*Math.PI*2,stem='stand/'+tx+'/'+tz+(tidal?'/marsh-':'/swale-')+i;
  for(let j=0;j<spec.shoots;j++){
   const angle=heading+(j%2?Math.PI:0)+(rand()-.5)*(spec.id==='saltgrass'?.54:2.7);
   const reach=spec.spread*Math.ceil(j/2)*2/spec.shoots;
   const px=x+Math.cos(angle)*reach,pz=z+Math.sin(angle)*reach;
   const e=j?land.environment(px,pz):seedbed;
   const fit=marshSuitability(spec,e,datum);
   const occupied=Math.floor(px/tile)!==tx||Math.floor(pz/tile)!==tz||
    out.some(p=>(p.x-px)**2+(p.z-pz)**2<spec.spacing**2);
   if(occupied||fit<=rand()*.72){if(!j)break;continue;}
   out.push({id:stem+'/'+j,speciesId:spec.id,variant:variants.get(spec.id),
    x:px,z:pz,y:e.elevation,terrainY:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
    size:marshScale*(.70+.34*fit)*(.86+rand()*.32),yaw:angle,subVariant:rand()<.5?0:1,
    vitality:fit,leanX:.06*e.windDirX,leanZ:.06*e.windDirZ,hueShift:(rand()-.5)*.13,
    origin:j?'vegetative spread':'seed bank',...(j?{parent:stem+'/0'}:{})});
  }
 }
}
