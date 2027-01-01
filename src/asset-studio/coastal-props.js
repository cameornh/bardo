import {projectionGLSL} from './vertex-wobble.js';
import {weatheredTree,seatTree,strandTree} from './island-shore/weathered-tree.js';
import {appendRecruit,growPatch} from './island-shore/recruits.js';
import {antlerBed,antlerSite} from './island-shore/tidal-antlers.js';
import {resolveWeave,pinchWeave} from './island-shore/basket.js';
import {furnishYards} from './island-shore/mound-yard.js';
import {sitesNear} from './island-shore/mound-survey.js';
import {drawHuts,pickHut} from './island-shore/mound-huts.js';
import {bearing,court,raiseStela} from './island-shore/offshore-stelae.js';
import {CarvedBoundaries} from './island-shore/carved-boundary.js';
import {smooth2,reefGround,bedPatch,brackishShare,meadowSalt,fineRunners} from './submerged-cover.js';
import {applyRings,savedRings,sectionLog,timberSkin} from './island-shore/timber-sections.js';
import {appendBlade} from './island-shore/blade-cut.js';
import {coralRandom,noteColony} from './island-shore/reef-feeding.js';
import {wear,splitStock} from './island-shore/stock-heat.js';
import {solveStock,drawCord,refineCord} from './island-shore/stock-contact.js';
import {pigmentBed} from './individual-traits.js';
import {TimberWeather} from './island-shore/timber-weather.js';
import {TimberJoins,timberSurfaceGLSL,propRadiusSquared} from './island-shore/timber-surface.js';
import {charFibres} from './island-shore/fibre-heat.js';
import {coralSite,growCrown,originalBed,withdrawn} from './island-shore/crown-coral.js';
import {spongeFrame,spongeGLSL} from './sponge-surface.js';
import {trackRoof} from './shelter-geometry.js';
import {hollowSponges} from './refuge-interiors.js';
import {travelBedGroups} from './wildlife-paths.js';
import {coquinaGLSL,coquinaSeed,valveDepth} from './coquina.js';
import {dollarGLSL} from './sand-dollar.js';
import {WaterExchange} from './animal-water.js';
import {immerseLoose} from './island-shore/water-entry.js';
import {originPresent} from './coastal-origins.js';
import {greyStar} from './shore-sources.js';
import {pebbleSite} from './sketch-fauna/shingle.js';
import {shellFrameGLSL,shellGrainGLSL} from './sketch-fauna/shell-grain.js';
import {appendExuvia} from './horseshoe-crab.js';
import {appendWhorl,spiralHouse,occupied,whorls,whorlTint} from './hermit-house.js';
import {oldShell,appendShell} from './sketch-fauna/shell-remains.js';
import {joinSheet,bladeVertexGLSL,bladeFragmentGLSL} from './seagrass-blades.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {aerialVeilGLSL} from './coastal-clouds.js';
import {waterDetail,WATER_REACH} from './coastal-water-column.js';
import {pixelScale,reduceProps} from './gaussian-budget.js';
import {SettledEdits} from './settled-edits.js';
import {sandGrip,sandSupport} from './sand-support.js';
import {entrain} from './coastal-bubbles.js';
import {FAUNA_SECTOR_M,PATCH_COUNT,reserve,relocateWrack,wrackSupply} from './coastal-food.js';
import {referenceWeedShare} from './wrack-stock.js';
import {WrackSurfaces,wrackMaterials} from './wrack-materials.js';
import {CoastalGroundContact} from './coastal-ground-contact.js';
import {benthicHabitat, meadow, seaWhip, reefSponge, macroalga, benthicPoseGLSL, benthicWave} from './coastal-benthos.js';
import {posedLobe,overlapsLobe,woodClearance,displayShift,displayedLobe,wrackPose,seatLooseProp} from './island-shore/prop-contact.js';
import {solidBed} from './island-shore/structure.js';
import {poseHeld,detachPoint,heldPropFloor} from './island-shore/held-pose.js';
import {presentLayer} from './island-shore/gel-layers.js';
import {gels,gelDeposits,jellyDeposit,previousStranding} from './island-shore/gels.js';
import {facePlanes,jointPlanes,hitCell,rockTop,projectSurface} from './island-shore/rock-shape.js';
import {fallingSheets} from './island-shore/shelf-flow.js';
import {gripFronds,releaseFrond,appendFrond,selectable,washFronds,fallFree,settleBlades,resumeFlight} from './island-shore/fronds.js';
import {exposeBed,ledgeFringe,turfRange,SHELF_REACH} from './island-shore/shell-bed.js';
import {replayFracture} from './island-shore/rock-fracture.js';
import {applyCut,strandGrip,releaseLinks,pairWrack,grainSample} from './island-shore/strand-pull.js';
import {looseGrain,bindBedload,bedloadHeight,bedloadPose,hasBedPose,writeMovingPart,grainTravel,MAX_SWASH_TRAVEL} from './shore-bedload.js';
import {backshoreExtension,strandTrace} from './coastal-morphology.js';
import {wrackBanks,strandWrack, shedLitter, litterLabels} from './coastal-detritus.js';
import {coastalBrush,coastalDustGLSL,coastalCovarianceFrame} from './coastal-brush.js';
// Subtle, physically deposited static coastal detritus & benthic seafloor habitat
// for Shell Island / St. Andrews State Park:
// - 3D sculptural weathered driftwood across 6 archetypes & 4 weathering colorways
// - Heavy-mineral & deflation-lag small dark pebbles, quartz gravel & coquina cobbles
// - Wave-sorted bivalves, spiral whelks, bleached sand dollars & rare dried sea stars
// - Sinuous Sargassum & seagrass wrack windrows + shaded forest pine cones
// - Depth-zoned benthic seafloor: shoal/turtle/manatee seagrasses, karstic limestone
//   hardbottom ledges, loggerhead sponges, sea-whip gorgonians, benthic macroalgae,
//   live keyhole sand dollar beds, and stiff pen shell clusters.
import * as T from 'three';
import {wrackFronds,FROND_RANGE} from './strandline-fronds.js';
import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';
import {advanceShoots} from './island-shore/leaf-renewal.js';
import {canopy,contactLeaves,updateSponge} from './island-shore/leaf-contact.js';
import {localCanopy,findShoot,gripLeaf,liftGrowth,applyLift,missingLeaf,leafGroup,pickLeaves,drawRhizomes,liftRhizomes,appendRhizome} from './island-shore/rhizomes.js';
import {ALONG_DIR_X, ALONG_DIR_Z, INLAND_DIR_X, INLAND_DIR_Z} from './coastal-climate.js';
import {reflectedSurfaceClip} from './wave-surface.js';
import {wetlandSurfaceUniforms} from './wetland-surface.js';

const PROP_MAX_DIST = 86;
// Fixed outcrops can span several metres. Only their visual rows extend
// past the moving prop tiles. Keep the last 30% for the shader fade.
const SHELF_RANGE = 216;
const MAX_TILE_ELLIPSOIDS = 340;

export const PROP_LABELS = Object.freeze({
 ...litterLabels,
 'shell-grit':'Broken shell gravel',
 'reef-chip':'Eroded limestone',
 'algal-crust':'Algae on limestone',
 'pore-sponge':'Porous mound sponge',
 'ribbed-valve':'Ribbed shell valve',
 'fallen-tree':'Fallen tree',
 driftwood: 'Weathered driftwood',
 'shell-calc': 'Mollusk shell hash',
 'coquina-rock': 'Coastal limestone cobble',
 'pebble-quartz': 'Quartz pebbles',
 'pebble-dark': 'Dark mineral pebbles',
 'seagrass-bed': 'Submerged turtle grass',
 'star-grass': 'Star grass',
 'widgeon-grass': 'Widgeon grass',
 'shoal-grass': 'Shoal grass (Halodule)',
 'manatee-grass': 'Manatee grass (Syringodium)',
 'limestone-ledge': 'Gulf limestone hardbottom',
 'sea-sponge': 'Gulf reef sponge',
 'sea-whip': 'Sea-whip gorgonian',
 'benthic-algae': 'Benthic macroalgae',
 'sea-lettuce': 'Sea lettuce',
 'mermaids-wineglass': 'Mermaid’s wineglass',
 'green-sea-grapes': 'Green sea grapes',
 'live-sand-dollar': 'Live sand dollar bed',
 'live-sea-star': 'Gray sea star',
 'pen-shell': 'Stiff pen shell (Atrina)',
 'sand-dollar': 'Bleached sand dollar',
 'sea-star': 'Dried sea star',
 'pine-cone': 'Fallen pine cone'
});

function tileHash(tx, tz, salt) {
 let n = (Math.imul(tx, 1597334677) ^ Math.imul(tz, 3812015801) ^ salt) >>> 0;
 n = Math.imul(n ^ (n >>> 16), 2246822519);
 return (n ^ (n >>> 13)) >>> 0;
}

export {bedPatch};

function surfaceNormalAndSlope(land, x, z, h) {
 const dhx = (land.height(x + 0.35, z) - h) / 0.35;
 const dhz = (land.height(x, z + 0.35) - h) / 0.35;
 const inv = 1 / Math.hypot(-dhx, 1, -dhz);
 return {
  nx: -dhx * inv,
  ny: inv,
  nz: -dhz * inv,
  slope: Math.hypot(dhx, dhz)
 };
}

function makeAxes(nx, ny, nz, dx, dz, len, halfW, halfT) {
 const dot = dx * nx + dz * nz;
 let tx = dx - nx * dot;
 let ty = -ny * dot;
 let tz = dz - nz * dot;
 let tLen = Math.hypot(tx, ty, tz);
 if (tLen < 1e-4) {
  tx = 1 - nx * nx;
  ty = -ny * nx;
  tz = -nz * nx;
  tLen = Math.hypot(tx, ty, tz) || 1;
 }
 tx /= tLen; ty /= tLen; tz /= tLen;
 let sx = ny * tz - nz * ty;
 let sy = nz * tx - nx * tz;
 let sz = nx * ty - ny * tx;
 const sLen = Math.hypot(sx, sy, sz) || 1;
 sx /= sLen; sy /= sLen; sz /= sLen;
 const hl = len * 0.5;
 return [
  tx * hl, ty * hl, tz * hl,
  sx * halfW, sy * halfW, sz * halfW,
  nx * halfT, ny * halfT, nz * halfT
 ];
}

export function wrackCenter(along, sea) {
 return 9.8 + sea * 5.0 + 2.2 * Math.sin(along * 0.14) + 1.8 * Math.sin(along * 0.053 + 1.4);
}

function cuspTrough(along) {
 return 0.5 - 0.5 * Math.sin(along * 0.14);
}

const DARK_PEBBLE_PALETTE = [
 [0.046, 0.048, 0.052], // charcoal slate
 [0.078, 0.056, 0.040], // deep iron-umber chert
 [0.036, 0.036, 0.038], // blackened sub-fossil shell lag
 [0.042, 0.050, 0.044], // dark moss-slate
 [0.062, 0.056, 0.049]  // dark brown-grey phosphorite
];

const QUARTZ_PEBBLE_PALETTE = [
 [0.39, 0.36, 0.31],
 [0.46, 0.42, 0.36],
 [0.32, 0.28, 0.23]
];

const DRIFTWOOD_PALETTES = [
 // Damp storm-cast dark walnut / mahogany
 {rgb: [0.18, 0.125, 0.082], rough: 0.56},
 // Warm sun-baked Gulf cedar / chestnut
 {rgb: [0.31, 0.22, 0.145], rough: 0.84},
 // Aged grey-taupe weathered oak
 {rgb: [0.39, 0.35, 0.30], rough: 0.89},
 // Sun-bleached silver-ash pine/cypress
 {rgb: [0.49, 0.46, 0.41], rough: 0.92}
];

function stoneLabel(grain){
 const materialId=grain.stone;
 return {materialId,label:PROP_LABELS[materialId]};
}

function appendProp(ellipsoids,activeGroup,cx,cy,cz,axes,r,g,b,rough,maxRange,ecoKind){
  const [ax, ay, az, bx, by, bz, nx, ny, nz] = axes;
  const boundR = Math.hypot(ax, ay, az) + Math.hypot(bx, by, bz) + Math.hypot(nx, ny, nz);
  const idx = ellipsoids.length;
  ellipsoids.push({
   cx, cy, cz,
   ax, ay, az, bx, by, bz, nx, ny, nz,
   r, g, b, rough, maxRange, ecoKind, boundR, anchor:activeGroup
  });
  if (activeGroup) activeGroup.indices.push(idx);
}

function appendVacancy(tile,land,shell,append){
 if(shell.spiral)return appendWhorl(tile,land,shell,append);
 const g=appendShell(tile,land,shell,append);
 g.stoneId='released:'+g.stoneId;
 return g;
}

function appendGelDeposit({groups,items,ellipsoids},land,parts){
 if(!parts.length)return false;
 const sections=[];
 for(const p of parts){
  const {x,y,z,l,w,h,turn}=p,n=surfaceNormalAndSlope(land,x,z,y);
  if(n.slope>.36)return false;
  const c=Math.cos(turn),s=Math.sin(turn);
  const strokes=p.lobes.map(([u,v,da,a,b,d,detail])=>{
   const px=x+u*l*c-v*w*s,pz=z+u*l*s+v*w*c;
   const py=land.height(px,pz),normal=u||v?surfaceNormalAndSlope(land,px,pz,py):n;
   const axes=makeAxes(normal.nx,normal.ny,normal.nz,Math.cos(turn+da),Math.sin(turn+da),a*l,b*w,.54*d*h);
   const elevation=(detail==='ring'?.81:detail==='rim'?.48:.39*d)*h;
   return {px,pz,py:py+elevation,axes,detail,elevation};
  });
  sections.push({p,n,strokes});
 }
 // Bounded separately from existing prop budgets. The new groups append
 // after every pre-existing id, including the last stone on a full tile.
 for(const [section,{p,n,strokes}] of sections.entries()){
  const {id,x,z,l,w,h,key,source}=p,m=gels[id];
  const length=Math.sqrt(l*w*2/.75);
  const g={id:groups.length,x,z,baseH:p.y,r:.84*l,mass:Math.PI/6*l*2*w*h*1000*m.density,
   fixed:false,indices:[],itemIndices:[items.length]};
  groups.push(g);
  g.grain=looseGrain(length,h,m.density,n,false);
  // The footprint survives harvesting. New material at the same
  // coordinates has its own body and must never alias a carried piece.
  g.deposit=p;
  if(p.serial!=null||p.cycle)g.stoneId=key+'/'+(p.section??section);
  g.grain.gel=id;g.grain.matKey=key;g.grain.section=p.section??section;g.grain.mobility=0;g.gelSource=source;g.matCenter=p.center;
  if(p.center)g.matNormal=p.turn+Math.PI/2;
  for(const {px,py,pz,axes,detail,elevation} of strokes){
   const tint=detail==='ring'?[.72,.54,.448]:detail==='rim'?[.36,.46,.48]:m.tint;
   appendProp(ellipsoids,g,px,py,pz,axes,...tint,.12,-22,0);
   if(detail==='ring')ellipsoids.at(-1).jellyRing=true;
   ellipsoids.at(-1).gel=id;
   ellipsoids.at(-1).elevation=elevation;
  }
  items.push({x,y:strokes[0].py,z,r:g.r,materialId:id,label:m.label,anchor:g});
 }
 return true;
}

export function coastalPropsForTile(land, tx, tz, crownsForTile, spectralShells=false, liveShore=false, sketchWildlife=false) {
 return buildProps(land,tx,tz,crownsForTile,spectralShells,liveShore,sketchWildlife,false);
}

// Only regenerate the sparse candidate tiles for the wind survey. Use
// the same obstruction and occupancy tests as the physical world.
export function standingStock(land,i,j,crowns){
 if(land.coastVersion!==1)return [];
 if(!coralSite(land,i*REED_TILE,j*REED_TILE,REED_TILE,coralRandom(land,i,j,true),true))return [];
 return coastalPropsForTile(land,i,j,crowns,true,true,true).groups.filter(g=>g.footprint);
}

export function naturalShelf(land,i,j){
 if(!shelfRandom(land,i,j)||Math.abs(land.shoreDistance((i+.5)*REED_TILE,(j+.5)*REED_TILE)-2)>26)return;
 return buildProps(land,i,j,null,true,true,false,true);
}

// The dune front is single-valued in z. Trace the same datum at either
// end of each interval, including when its neighbour is unloaded.
function shorelineZ(land,x){
 let z=0;
 for(let i=0;i<4;i++)z+=(1-land.shoreDistance(x,z))/INLAND_DIR_Z;
 return z;
}

// A small fraction of the existing exposures are the centres of long
// resistant beds. Resolve the closest source from coordinates alone. The
// cache is bounded and independent of camera, load order and tide.
const outcropColumns=new WeakMap();
function regionalBed(land,tx,tz){
 if(land.coastVersion!==1)return;
 let cache=outcropColumns.get(land);
 if(!cache||cache.seed!==land.seed||cache.x!==land.x||cache.z!==land.z){
  cache={seed:land.seed,x:land.x,z:land.z,columns:[]};
  outcropColumns.set(land,cache);
 }
 let section=cache.columns[tx&127];
 if(!section||section.tx!==tx){
  section=cache.columns[tx&127]={tx};
  for(const offset of [0,-1,1,-2,2]){
   const i=tx+offset,j=Math.floor(shorelineZ(land,(i+.5)*REED_TILE)/REED_TILE);
   const draw=randomSequence(tileHash(i,j,land.seed^0x6d91a81))();
   if(draw>=(Math.abs(offset)===2?.006:.016))continue;
   const a=shorelineZ(land,tx*REED_TILE),b=shorelineZ(land,(tx+1)*REED_TILE);
   const z=(a+b)*.5,angle=Math.atan2(b-a,REED_TILE);
   const strength=tileHash(i,j,land.seed)/4294967296;
   section.tz=Math.floor(z/REED_TILE);
   section.bed={x:(tx+.5)*REED_TILE,z,angle,length:Math.hypot(REED_TILE,b-a),
    source:i,strength,phase:tileHash(i,j,land.seed^0x42151)*Math.PI/2147483648};
   break;
  }
 }
 return section.tz===tz?section.bed:undefined;
}

export function shelfRandom(land,tx,tz){
 const rng=randomSequence(tileHash(tx,tz,land.seed^0x6d91a81));
 return rng()<.17||regionalBed(land,tx,tz)?rng:null;
}

function segmentEmitter(pushEllipsoid){
 // Full 3D cylindrical spline segment helper with round volume & guaranteed sky-facing normal axis C
 const push3DSegment = (x0s, y0s, z0s, x1s, y1s, z1s, rad, col, rough, maxR, overlap = 1.56) => {
  const dx = x1s - x0s, dy = y1s - y0s, dz = z1s - z0s;
  const span = Math.hypot(dx, dy, dz);
  if (span < 1e-4) return false;
  const tx3 = dx / span, ty3 = dy / span, tz3 = dz / span;
  // Build horizontal side B = normalize(cross(T, UP)) so C = normalize(cross(T, B)) has C.y >= 0
  let bx = -tz3, by = 0, bz = tx3;
  let bLen = Math.hypot(bx, bz);
  if (bLen < 1e-4) {
   bx = 1; bz = 0; bLen = 1;
  }
  bx /= bLen; bz /= bLen;
  let cx3 = ty3 * bz - tz3 * by;
  let cy3 = tz3 * bx - tx3 * bz;
  let cz3 = tx3 * by - ty3 * bx;
  const cLen = Math.hypot(cx3, cy3, cz3) || 1;
  cx3 /= cLen; cy3 /= cLen; cz3 /= cLen;
  if (cy3 < 0) {cx3 = -cx3; cy3 = -cy3; cz3 = -cz3;}
  const hl = span * 0.5 * overlap;
  const axes = [
   tx3 * hl, ty3 * hl, tz3 * hl,
   bx * rad, by * rad, bz * rad,
   cx3 * rad * 0.93, cy3 * rad * 0.93, cz3 * rad * 0.93
  ];
  return pushEllipsoid(
   (x0s + x1s) * 0.5, (y0s + y1s) * 0.5, (z0s + z1s) * 0.5,
   axes, col[0], col[1], col[2], rough, maxR
  );
 };
 return push3DSegment;
}

function buildProps(land,tx,tz,crownsForTile,spectralShells,liveShore,sketchWildlife,shelfOnly,cuts,windBed){
 if (!land) return {ellipsoids: [], items: [], groups: []};
 land=land.depositionHabitat??land;
 const sea = land.climate?.seaLevelOffset ?? 0;

 // Fast 5-point tile envelope filter (corners + center)
 const x0 = tx * REED_TILE, z0 = tz * REED_TILE;
 const samplePts = [
  [x0, z0],
  [x0 + REED_TILE, z0],
  [x0, z0 + REED_TILE],
  [x0 + REED_TILE, z0 + REED_TILE],
  [x0 + REED_TILE * 0.5, z0 + REED_TILE * 0.5]
 ];
 let minD = Infinity, maxD = -Infinity, minH = Infinity, maxH = -Infinity;
 for (const [sx, sz] of samplePts) {
  const sd = land.shoreDistance(sx, sz);
  const sh = land.height(sx, sz);
  if (sd < minD) minD = sd;
  if (sd > maxD) maxD = sd;
  if (sh < minH) minH = sh;
  if (sh > maxH) maxH = sh;
 }
 const deep=maxD < -125 || maxH < Math.min(0,sea) - 6.6;
 const stelae=liveShore&&sketchWildlife&&!shelfOnly&&minD< -110&&court(land,tx,tz,REED_TILE);
 if (deep&&!stelae) return {ellipsoids: [], items: [], groups: []};

 const hasNearshore = minD < 2 && minH < -.14;
 const beachReach = land.coastProfile ? 30+land.coastProfile[0] : 28;
 const hasBeach = maxD > 0.5 && minD < beachReach;
 const hasBlowout = maxD > 20 && minD < 78;
 const hasScrub = maxD > 62 && minD < 226;
 const hasBay = maxD > 218;
 if (!hasNearshore && !hasBeach && !hasBlowout && !hasScrub && !hasBay) {
  return {ellipsoids: [], items: [], groups: []};
 }

 const rng = randomSequence(tileHash(tx, tz, (land.seed ^ 0x517cc1b7) >>> 0));
 const ellipsoids = [];
 let tileBudget=MAX_TILE_ELLIPSOIDS;
 const items = [];
 const groups = [];
 let activeGroup = null;
 const originX = land.x ?? 0, originZ = land.z ?? 0;

 const beginGroup = (gx, gz, r = 0.2, mass = 0.8, fixed = false) => {
  const g = {id: groups.length, x: gx, z: gz, baseH: land.height(gx, gz), r, mass, fixed, indices: [], itemIndices: []};
  groups.push(g);
  activeGroup = g;
  return g;
 };
 const pushItem = (it) => {
  const idx = items.length;
  it.anchor=activeGroup;
  items.push(it);
  if (activeGroup) activeGroup.itemIndices.push(idx);
  return idx;
 };

 const pushEllipsoid = (cx, cy, cz, axes, r, g, b, rough, maxRange, ecoKind = 0) => {
  if (ellipsoids.length >= tileBudget) return false;
  appendProp(ellipsoids,activeGroup,cx,cy,cz,axes,r,g,b,rough,maxRange,ecoKind);
  return true;
 };

 if(shelfOnly){
  if(hasBeach||hasNearshore)emitShelf();
  return finishProps(land,sea,liveShore,ellipsoids,groups,items);
 }

 const push3DSegment=segmentEmitter(pushEllipsoid);

 function reef(tile){
  if(!liveShore||!sketchWildlife||!hasNearshore||land.coastVersion!==1)return tile;
  tileBudget=Infinity;
  if(stelae)raiseStela(stelae,beginGroup,appendProp,pushItem,ellipsoids);
  const lot=antlerBed(land,tx,tz,REED_TILE);
  if(lot)growCrown(lot.site,lot.rand,beginGroup,push3DSegment,pushItem,ellipsoids);
  // Survey an exposed face of the surviving blocks. A few tall
  // offshore supports reach the same light band as the inner reef.
  const random=randomSequence(tileHash(tx,tz,land.seed^0xe11257));
  for(const g of groups.slice()){
   if(!g.outcrop||random()>(g.stela?.4:.62))continue;
   const block=g.indices.map(i=>ellipsoids[i]).filter(e=>e.planes&&!e.spent&&e.cy<sea-.46&&e.cy>sea-3.2);
   if(!block.length)continue;
   const e=block[Math.floor(random()*block.length)];
   const a=facePlanes(e);
   const face=a.find(f=>Math.abs(f.n.y)<.25&&f.n.x>.15);
   if(!face)continue;
   const n=face.n;
   const offset=e.carving?projectSurface(e,n,new T.Vector3()):n.clone().multiplyScalar(face.d);
   if(!offset)continue;
   const x=e.cx+offset.x,y=e.cy+offset.y,z=e.cz+offset.z;
   if(y<land.height(x,z)+.08||y>sea-.37||
     a.some(f=>(x-e.cx)*f.n.x+(y-e.cy)*f.n.y+(z-e.cz)*f.n.z>f.d+.0001))continue;
   if(g.indices.some(i=>ellipsoids[i]!==e&&ellipsoids[i].planes&&rockTop(ellipsoids[i]).height(x+.03*n.x,z+.03*n.z)>y))continue;
   const site=antlerSite({x,y,z,nx:n.x,ny:n.y,nz:n.z},sea,random);
   const colony=growCrown(site,random,beginGroup,push3DSegment,pushItem,ellipsoids);
   colony.footing={group:g.id,index:g.indices.find(i=>ellipsoids[i]===e)};
  }
  return tile;
 }
 if(deep)return reef({ellipsoids,items,groups});

 // Soft feathered AO sand-shadow beneath heavy trunks, root wads & arched limbs (negative maxRange flags soft pass)
 const pushContactShadow = (sx, sz, yaw, len, wid, maxR = 62) => {
  const sh = land.height(sx, sz);
  if (sh < sea + 0.01) return false;
  const sn = surfaceNormalAndSlope(land, sx, sz, sh);
  const axes = makeAxes(sn.nx, sn.ny, sn.nz, Math.cos(yaw), Math.sin(yaw), len, wid * 0.5, 0.004);
  return pushEllipsoid(sx, sh + 0.004, sz, axes, 0.30, 0.27, 0.21, 0.96, -maxR);
 };

 const pickWoodStyle = (h, d) => {
  const dampZone = h < sea + 0.55 || d < 12;
  const roll = rng();
  const idx = dampZone
   ? (roll < 0.48 ? 0 : roll < 0.80 ? 1 : 2)
   : (roll < 0.14 ? 0 : roll < 0.42 ? 1 : roll < 0.72 ? 2 : 3);
  const base = DRIFTWOOD_PALETTES[idx];
  const tone = 0.88 + 0.24 * rng();
  const col = [base.rgb[0] * tone, base.rgb[1] * tone, base.rgb[2] * tone];
  const crevice = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62];
  return {col, crevice, rough: base.rough};
 };

 const emitDriftwood = (px, pz, h, d, env, inScrubTwig) => {
  const prevGroup = activeGroup;
  beginGroup(px, pz, inScrubTwig ? 0.25 : 0.95, inScrubTwig ? 0.55 : 4.2, false);
  const done = (ok) => { activeGroup = prevGroup; return ok; };
  const yaw = rng() * Math.PI * 2;
  const alongBias = d < 28 || d > 218;
  const aOff = (rng() - 0.5) * 0.95;
  const dx = alongBias ? (ALONG_DIR_X * Math.cos(aOff) - ALONG_DIR_Z * Math.sin(aOff)) : Math.cos(yaw);
  const dz = alongBias ? (ALONG_DIR_X * Math.sin(aOff) + ALONG_DIR_Z * Math.cos(aOff)) : Math.sin(yaw);
  const {col, crevice, rough} = pickWoodStyle(h, d);

  const inLogWrack = d >= 9.5 + sea * 3 && d <= 27.5 + sea * 3 && h >= sea + 0.24 && h <= 2.25;
  const inBlowout = d > 25 && d < 70 && h >= 0.40 && (env?.sandMobility ?? 0) > 0.25;
  const inBay = d > 218 && h >= sea + 0.06 && h <= 1.35;

  if (inScrubTwig) {
   const stickLen = 0.22 + 0.28 * rng();
   const rad = 0.013 + 0.012 * rng();
   const hx = px + dx * stickLen * 0.5, hz = pz + dz * stickLen * 0.5;
   const xA = px - dx * stickLen * 0.5, zA = pz - dz * stickLen * 0.5;
   const hA = land.height(xA, zA), hB = land.height(hx, hz);
   const ok = push3DSegment(xA, hA + rad * 0.38, zA, hx, hB + rad * 0.38 + 0.015 * rng(), hz, rad, col, rough, 34);
   if (ok) {
    pushItem({x: px, y: h + rad * 0.8, z: pz, r: stickLen * 0.55, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
   return done(false);
  }

  const archRoll = rng();
  // Archetype 1: Massive weathered coastal trunk (2.2–4.2 m, proud 3D radius 0.09–0.16 m, lifted stubs & root buttresses)
  if ((inLogWrack || inBay || inBlowout) && archRoll < 0.20) {
   const logLen = 2.2 + 2.0 * rng();
   const baseRad = 0.09 + 0.07 * rng();
   const segs = 5;
   let px0 = px - dx * logLen * 0.5, pz0 = pz - dz * logLen * 0.5;
   let py0 = land.height(px0, pz0) + baseRad * 0.38;
   let curDx = dx, curDz = dz;
   let placed = false;
   const archPeak = 0.02 + 0.06 * rng();
   for (let s = 0; s < segs; s++) {
    const u = (s + 1) / segs;
    const stepLen = logLen / segs;
    const turn = (rng() - 0.5) * 0.24;
    const ca = Math.cos(turn), sa = Math.sin(turn);
    const nxD = curDx * ca - curDz * sa, nzD = curDx * sa + curDz * ca;
    curDx = nxD; curDz = nzD;
    const px1 = px0 + curDx * stepLen, pz1 = pz0 + curDz * stepLen;
    const rad = baseRad * (1.0 - 0.36 * u);
    const archLift = Math.sin(u * Math.PI) * archPeak;
    const midLogH = land.height((px0 + px1) * 0.5, (pz0 + pz1) * 0.5);
    const py1 = Math.min(land.height(px1, pz1) + rad * 0.38 + archLift, midLogH + rad * 0.42 + archLift);
    const segTone = 0.82 + 0.22 * u;
    const segCol = [col[0] * segTone, col[1] * segTone, col[2] * segTone];
    if (push3DSegment(px0, py0, pz0, px1, py1, pz1, rad, segCol, rough, 128, 1.58)) placed = true;
    // Integral dark damp-bark basal crevice strip along sand contact + weathered bark ridge
    if (s % 2 === 0) {
     const ribTone = [col[0] * 0.54, col[1] * 0.54, col[2] * 0.54];
     push3DSegment(px0, py0 - rad * 0.34, pz0, px1, py1 - rad * 0.34, pz1, rad * 0.56, ribTone, 0.94, 72, 1.44);
    }
    if (s === 1 || s === 3) {
     const crkCol = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72];
     push3DSegment(px0, py0 + rad * 0.52, pz0, px1, py1 + rad * 0.50, pz1, rad * 0.34, crkCol, 0.96, 68, 1.38);
    }
    // Root-buttress flares on basal segment
    if (s === 0) {
     const spurs = 2 + (rng() < 0.5 ? 1 : 0);
     for (let sp = 0; sp < spurs; sp++) {
      const sAng = Math.atan2(dz, dx) + Math.PI + (sp - 1) * 0.72 + (rng() - 0.5) * 0.3;
      const sLen = 0.28 + 0.24 * rng();
      const sLift = 0.04 + 0.22 * rng();
      const sx1 = px0 + Math.cos(sAng) * sLen, sz1 = pz0 + Math.sin(sAng) * sLen;
      push3DSegment(px0, py0, pz0, sx1, land.height(sx1, sz1) + sLift, sz1, baseRad * 0.52, segCol, rough, 115, 1.46);
     }
    }
    // Crooked upward-lifting limb stubs (pitch +0.25..+0.72 rad into 3D space)
    if (s >= 1 && s <= 3 && rng() < 0.75) {
     const limbYaw = Math.atan2(curDz, curDx) + (rng() < 0.5 ? 1 : -1) * (0.45 + 0.45 * rng());
     const limbLen = 0.30 + 0.36 * rng();
     const pitch = 0.25 + 0.47 * rng();
     const lx1 = px1 + Math.cos(limbYaw) * Math.cos(pitch) * limbLen;
     const lz1 = pz1 + Math.sin(limbYaw) * Math.cos(pitch) * limbLen;
     const ly1 = py1 + Math.sin(pitch) * limbLen;
     push3DSegment(px1, py1, pz1, lx1, ly1, lz1, rad * 0.54, segCol, rough, 118, 1.48);
    }
    px0 = px1; py0 = py1; pz0 = pz1;
   }
   if (placed) {
    pushItem({x: px, y: h + baseRad * 0.75, z: pz, r: logLen * 0.55, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
  }

  // Archetype 2: Gnarled upturned root-wad / stump (0.9–1.7 m span, 4–6 twisting 3D roots lifting 20–60 cm)
  if ((inLogWrack || inBay || inBlowout) && archRoll < 0.38) {
   const coreRad = 0.10 + 0.06 * rng();
   const cyCore = h + coreRad * 0.82;
   let placed = push3DSegment(
    px - dx * 0.22, cyCore - 0.04, pz - dz * 0.22,
    px + dx * 0.24, cyCore + 0.14 + 0.08 * rng(), pz + dz * 0.24,
    coreRad, crevice, rough, 112, 1.50
   );
   const roots = 4 + Math.floor(rng() * 3);
   for (let rIdx = 0; rIdx < roots; rIdx++) {
    const rYaw = yaw + (rIdx * Math.PI * 2) / roots + (rng() - 0.5) * 0.38;
    const reach1 = 0.32 + 0.26 * rng();
    const peakY = cyCore + 0.16 + 0.36 * rng();
    const mx = px + Math.cos(rYaw) * reach1 * 0.55;
    const mz = pz + Math.sin(rYaw) * reach1 * 0.55;
    const ex = px + Math.cos(rYaw + (rng() - 0.5) * 0.45) * (reach1 + 0.25 + 0.22 * rng());
    const ez = pz + Math.sin(rYaw + (rng() - 0.5) * 0.45) * (reach1 + 0.25 + 0.22 * rng());
    const rRad = coreRad * (0.42 + 0.18 * rng());
    if (push3DSegment(px, cyCore, pz, mx, peakY, mz, rRad, col, rough, 102, 1.54)) placed = true;
    const endH = land.height(ex, ez) + (rng() < 0.45 ? 0.12 + 0.18 * rng() : rRad * 0.5);
    push3DSegment(mx, peakY, mz, ex, endH, ez, rRad * 0.68, col, rough, 98, 1.54);
   }
   if (placed) {
    pushItem({x: px, y: h + 0.22, z: pz, r: 0.72, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
  }

  // Archetype 3: Crooked forked oak bough / Y-branch (1.1–2.3 m, main bough + 2–3 asymmetric lifted branches)
  if ((inLogWrack || inBay || inBlowout) && archRoll < 0.58) {
   const bLen = 1.1 + 1.2 * rng();
   const bRad = 0.045 + 0.040 * rng();
   let bx0 = px - dx * bLen * 0.45, bz0 = pz - dz * bLen * 0.45;
   let by0 = land.height(bx0, bz0) + bRad * 0.38;
   let cdx = dx, cdz = dz;
   let placed = false;
   for (let s = 0; s < 3; s++) {
    const step = bLen / 3;
    const bend = (rng() - 0.5) * 0.34;
    const ca = Math.cos(bend), sa = Math.sin(bend);
    const ndx = cdx * ca - cdz * sa, ndz = cdx * sa + cdz * ca;
    cdx = ndx; cdz = ndz;
    const bx1 = bx0 + cdx * step, bz1 = bz0 + cdz * step;
    const rad = bRad * (1 - 0.18 * s);
    const by1 = land.height(bx1, bz1) + rad * 0.40 + (s === 1 ? 0.03 + 0.045 * rng() : 0.015 * rng());
    const segTone = 0.86 + 0.16 * (s / 2);
    const segCol = [col[0] * segTone, col[1] * segTone, col[2] * segTone];
    if (push3DSegment(bx0, by0, bz0, bx1, by1, bz1, rad, segCol, rough, 98, 1.56)) placed = true;
    if (s >= 1) {
     const forkYaw = Math.atan2(cdz, cdx) + (s === 1 ? 1 : -1) * (0.45 + 0.40 * rng());
     const forkLen = 0.45 + 0.48 * rng();
     const pitch = 0.12 + 0.36 * rng();
     const fx = bx1 + Math.cos(forkYaw) * Math.cos(pitch) * forkLen;
     const fz = bz1 + Math.sin(forkYaw) * Math.cos(pitch) * forkLen;
     const fy = Math.max(land.height(fx, fz) + rad * 0.5, by1 + Math.sin(pitch) * forkLen);
     push3DSegment(bx1, by1, bz1, fx, fy, fz, rad * 0.62, segCol, rough, 92, 1.52);
    }
    bx0 = bx1; by0 = by1; bz0 = bz1;
   }
   if (placed) {
    pushItem({x: px, y: h + bRad * 0.75, z: pz, r: bLen * 0.52, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
  }

  // Archetype 4: Arched sun-warped bow-limb (0.75–1.55 m, settled with subtle arch)
  if ((inLogWrack || inBay || (d >= 8 && d <= 25 && h >= sea + 0.20)) && archRoll < 0.76) {
   const len = 0.75 + 0.80 * rng();
   const rad = 0.032 + 0.028 * rng();
   const bowH = 0.04 + 0.07 * rng();
   const sideYaw = yaw + Math.PI * 0.5;
   const xA = px - dx * len * 0.5, zA = pz - dz * len * 0.5;
   const xM1 = px - dx * len * 0.16 + Math.cos(sideYaw) * 0.08 * (rng() - 0.5);
   const zM1 = pz - dz * len * 0.16 + Math.sin(sideYaw) * 0.08 * (rng() - 0.5);
   const xM2 = px + dx * len * 0.16 + Math.cos(sideYaw) * 0.08 * (rng() - 0.5);
   const zM2 = pz + dz * len * 0.16 + Math.sin(sideYaw) * 0.08 * (rng() - 0.5);
   const xB = px + dx * len * 0.5, zB = pz + dz * len * 0.5;
   const yA = land.height(xA, zA) + rad * 0.36;
   const yM1 = land.height(xM1, zM1) + bowH;
   const yM2 = land.height(xM2, zM2) + bowH * 0.92;
   const yB = land.height(xB, zB) + rad * 0.36;
   const ok = push3DSegment(xA, yA, zA, xM1, yM1, zM1, rad, col, rough, 82, 1.56);
   push3DSegment(xM1, yM1, zM1, xM2, yM2, zM2, rad * 0.95, col, rough, 82, 1.56);
   push3DSegment(xM2, yM2, zM2, xB, yB, zB, rad * 0.82, col, rough, 82, 1.56);
   if (ok) {
    pushItem({x: px, y: h + bowH, z: pz, r: len * 0.52, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
  }

  // Archetype 5: Angular split driftwood knee / fractured stump chunk (0.38–0.85 m, wedged beam + upturned splinter + dark crevice)
  if ((inLogWrack || inBay || (d >= 7 && d <= 26)) && archRoll < 0.89) {
   const sLen = 0.38 + 0.46 * rng();
   const kRad = 0.046 + 0.036 * rng();
   const xA = px - dx * sLen * 0.5, zA = pz - dz * sLen * 0.5;
   const xM = px, zM = pz;
   const xB = px + dx * sLen * 0.5, zB = pz + dz * sLen * 0.5;
   const yA = land.height(xA, zA) + kRad * 0.36;
   const yM = land.height(xM, zM) + kRad * 0.58 + 0.02 * rng();
   const yB = land.height(xB, zB) + kRad * 0.75 + 0.04 * rng();
   const ok = push3DSegment(xA, yA, zA, xM, yM, zM, kRad, col, rough, 74, 1.50);
   push3DSegment(xM, yM, zM, xB, yB, zB, kRad * 0.72, col, rough, 74, 1.50);
   if (ok) {
    const spAng = yaw + (rng() - 0.5) * 0.65;
    const spLen = sLen * 0.62;
    push3DSegment(
     xM, yM - kRad * 0.20, zM,
     xM + Math.cos(spAng) * spLen, land.height(xM + Math.cos(spAng) * spLen, zM + Math.sin(spAng) * spLen) + kRad * 0.32, zM + Math.sin(spAng) * spLen,
     kRad * 0.52, crevice, rough, 68, 1.38
    );
    pushItem({x: px, y: h + kRad * 1.1, z: pz, r: sLen * 0.55, materialId: 'driftwood', label: PROP_LABELS.driftwood});
    return done(true);
   }
  }

  // Archetype 6: Crooked smaller 3D wrack stick / twig (0.18–0.48 m)
  const stickLen = 0.18 + 0.30 * rng();
  const rad = 0.012 + 0.012 * rng();
  const x0t = px - Math.cos(yaw) * stickLen * 0.5, z0t = pz - Math.sin(yaw) * stickLen * 0.5;
  const x1t = px + Math.cos(yaw) * stickLen * 0.5, z1t = pz + Math.sin(yaw) * stickLen * 0.5;
  const ok = push3DSegment(
   x0t, land.height(x0t, z0t) + rad * 0.38, z0t,
   x1t, land.height(x1t, z1t) + rad * 0.38 + (0.005 + 0.018 * rng()), z1t,
   rad, col, rough, 46, 1.32
  );
  if (ok) {
   pushItem({x: px, y: h + rad, z: pz, r: stickLen * 0.55, materialId: 'driftwood', label: PROP_LABELS.driftwood});
   return done(true);
  }
  return done(false);
 };

 const emitDarkOrQuartzPebble = (gx, gz, forceDark = false, sizeScale = 1, rangeBoost = 0) => {
  const prevGroup = activeGroup;
  const g = beginGroup(gx, gz, 0.04 * sizeScale, 0.08 * sizeScale, false);
  const gh = land.height(gx, gz);
  const {nx, ny, nz} = surfaceNormalAndSlope(land, gx, gz, gh);
  const yaw = rng() * Math.PI * 2;
  const isDark = forceDark || rng() < 0.75;
  const largeLag = isDark && rng() < 0.12;
  const len = (isDark ? (largeLag ? 0.045 + 0.030 * rng() : 0.014 + 0.024 * rng()) : 0.018 + 0.024 * rng()) * sizeScale;
  const halfW = len * (0.34 + 0.14 * rng());
  const halfT = len * (0.28 + 0.12 * rng());
  g.grain=looseGrain(len,2*halfT,isDark?3.05:2.65,{nx,ny,nz},land.shoreDistance(gx,gz)>135);
  g.grain.stone=isDark?'pebble-dark':'pebble-quartz';
  const axes = makeAxes(nx, ny, nz, Math.cos(yaw), Math.sin(yaw), len, halfW, halfT);
  const wet = gh < sea + 0.25 ? 0.72 : 1.0;
  const pal = isDark ? DARK_PEBBLE_PALETTE : QUARTZ_PEBBLE_PALETTE;
  const base = pal[Math.floor(rng() * pal.length)];
  const shade = (0.86 + 0.28 * rng()) * wet;
  const rough = gh < sea + 0.25 ? 0.24 : (isDark ? 0.62 + 0.16 * rng() : 0.56 + 0.12 * rng());
  const maxR = (largeLag ? 26 + 6 * rng() : 18 + 8 * rng()) + rangeBoost;
  const ok = pushEllipsoid(gx, gh + halfT * 0.12, gz, axes, base[0] * shade, base[1] * shade, base[2] * shade, rough, maxR);
  activeGroup = prevGroup;
  return {ok, gh, isDark, group: g};
 };

 const emitShell = (sx, sz, allowBlackened = true, maxRangeOver = 0) => {
  const sh = land.height(sx, sz);
  if (sh < sea - 2.6) return null;
  const prevGroup = activeGroup;
  const g = beginGroup(sx, sz, 0.06, 0.15, false);
  const {nx, ny, nz} = surfaceNormalAndSlope(land, sx, sz, sh);
  const yaw = rng() * Math.PI * 2;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const quantile=rng(),roll=rng();
  // Small whole whorls from younger gastropods have smaller openings.
  // Widen the lower tail of the same strandline without adding more shells.
  const size = .026+.036*quantile-(liveShore&&sketchWildlife&&roll<.20?.015*Math.max(0,1-quantile/.30):0);
  const wet = sh < sea + 0.25 ? 0.80 : 1.0;
  const rough = sh < sea + 0.25 ? 0.26 : 0.44;
  // The empty shell presents a large area for its submerged weight.
  if(liveShore)g.origin=roll<.20?'spiral-shell':'coquina-shell';
  g.grain=looseGrain(size, size*(roll<.20?.60:.28),1.53,{nx,ny,nz},land.shoreDistance(sx,sz)>135);
  if (roll < 0.20) {
   const mineral=liveShore&&sketchWildlife;
   const [bulb,tip]=mineral?whorls(size):[[0,.575,.36,.3],[-.68,.36,.18,.15]];
   const bodyAxes = makeAxes(nx, ny, nz, dx, dz, size * 2*bulb[1], size * bulb[2], size * bulb[3]);
   const spAxes = makeAxes(nx, ny, nz, dx, dz, size * 2*tip[1], size * tip[2], size * tip[3]);
   const tint = rng() < 0.5 ? [0.80, 0.72, 0.60] : [0.74, 0.65, 0.53];
   const main= mineral?whorlTint(tint,false,size):tint;
   const ok1 = pushEllipsoid(sx, sh + size * 0.05, sz, bodyAxes, main[0] * wet, main[1] * wet, main[2] * wet, rough, maxRangeOver || 26);
   if (ok1) {
    if(liveShore&&sketchWildlife){
     g.whorl=spiralHouse(size,tint);
     g.mass=g.whorl.mass;
    }
    const ox = sx + dx * size * tip[0], oz = sz + dz * size * tip[0];
    const oh = land.height(ox, oz);
    const spire=mineral?whorlTint(tint,true,size):[tint[0]*.94,tint[1]*.92,tint[2]*.90];
    pushEllipsoid(ox, oh + size * 0.025, oz, spAxes, spire[0]*wet, spire[1]*wet, spire[2]*wet, rough, maxRangeOver || 24);
   }
   activeGroup = prevGroup;
   return {ok: ok1, sh, group: g};
  }
  const outline = rng();
  const pRoll = rng();
  const col = allowBlackened && pRoll > 0.84
   ? [0.22 * wet, 0.22 * wet, 0.21 * wet]
   : pRoll < 0.44
    ? [0.84 * wet, 0.80 * wet, 0.72 * wet]
    : pRoll < 0.68
     ? [0.80 * wet, 0.66 * wet, 0.58 * wet]
     : [0.70 * wet, 0.67 * wet, 0.65 * wet];
  if(liveShore){
   // Reuse the original size and outline draws. Shell sorting, other
   // beach finds and saved group identities must keep the same sequence.
   const len=.012+.010*(size-.026)/.036,h=len*.22,y=sh+.5*h;
   const concave=outline<.38;
   const axes=makeAxes(nx,ny,nz,dx,dz,len,len*.34,valveDepth*h);
   if(concave)for(let i=3;i<9;i++)axes[i]*=-1;
   g.r=len*.6;
   g.grain=looseGrain(len,h,1.53,{nx,ny,nz},land.shoreDistance(sx,sz)>135);
   g.grain.roll=0;
   const ok=pushEllipsoid(sx,y,sz,axes,...col,rough,maxRangeOver||(20+8*rng()));
   if(ok)ellipsoids.at(-1).coquina=coquinaSeed(len);
   activeGroup=prevGroup;
   return {ok,sh,group:g,valve:{y,r:len*.5,viewAngle:yaw+Math.PI*.5,concave}};
  }
  const axes = makeAxes(nx, ny, nz, dx, dz, size * (0.95 + 0.22 * outline), size * 0.45, size * 0.18);
  const ok = pushEllipsoid(sx, sh + size * 0.015, sz, axes, col[0], col[1], col[2], rough, maxRangeOver || (20 + 8 * rng()));
  activeGroup = prevGroup;
  return {ok, sh, group: g};
 };

 // A colony is admitted whole, so reaching a tile budget cannot sever a
 // branch or leave an invisible pickup. Reserve room for shells and wrack.
 // Rooted colonies resist passive disturbance until deliberately lifted.
 // Keep the holdfast and its shoots together in the settlement journal.
 const anchorRange=(first,x,z,r,mass,rootY)=>{
  const g=beginGroup(x,z,r,mass,true);
  g.seat=(rootY??g.baseH)-g.baseH;
  for(let i=first;i<ellipsoids.length;i++){
   const e=ellipsoids[i];e.anchor=g;g.indices.push(i);
   g.r=Math.max(g.r,Math.hypot(e.cx-x,e.cy-g.baseH,e.cz-z)+e.boundR);
  }
 };
 const colony = (generate,rootY,substrate) => {
  const first=ellipsoids.length,limit=MAX_TILE_ELLIPSOIDS-24;
  if(first>=limit)return;
  const previousIndices=activeGroup?.indices.length;
  // Pack the two half-spans of a cylindrical stroke into one original
  // placement slot. Finer curves must not reroll other groups or edit IDs.
  let half;
  const second=[];
  const item=generate((x,y,z,axes,color,rough,range,root,trait,blade)=>{
   if(half){
    appendProp(second,null,x,y,z,axes,...color,rough,range,0);
    half.nextSpan=Object.assign(second.at(-1),{blade,grassRoot:root,benthic:[x-root[0],y-root[1],z-root[2],trait]});
    half=null;
    return;
   }
   if(pushEllipsoid(x,y,z,axes,...color,rough,range)&&trait){
    const e=ellipsoids[ellipsoids.length-1];
    if(blade)e.blade=blade;
    e.benthic=[x-root[0],y-root[1],z-root[2],trait];
    if(blade===7)half=e;
    if(Math.floor(trait)===1||blade)e.grassRoot=root;
   }
  });
  if(!item||ellipsoids.length>limit||ellipsoids.length===first){
   ellipsoids.length=first;
   if(activeGroup)activeGroup.indices.length=previousIndices;
   return;
  }
  const rooted=!activeGroup;
  if(rooted)anchorRange(first,item.x,item.z,item.r,Math.max(.05,45*item.r**3),rootY);
  for(const e of second)e.anchor=activeGroup;
  if(substrate)activeGroup.substrate=substrate;
  item.label=PROP_LABELS[item.materialId];
  pushItem(item);
  if(rooted)activeGroup=null;
  return item;
 };

 // Pen shells grow point-first into the bed. The open posterior margin
 // and the ends of the two ribbed valves are the exposed parts.
 const emitPenShell=(x,z,bed,angle,height,width)=>{
  if(height<.035||ellipsoids.length+8>MAX_TILE_ELLIPSOIDS)return;
  beginGroup(x,z,width,.2,true);
  const tx=Math.cos(angle),tz=Math.sin(angle),nx=-tz,nz=tx;
  for(const face of [-1,1]){
   const spread=face*width*.16;
   pushEllipsoid(x+nx*spread,bed-.26*height,z+nz*spread,
    [width*tx,0,width*tz,nx*spread*.6,1.26*height,nz*spread*.6,nx*width*.075,0,nz*width*.075],
    .24,.115,.047,.43,46);
   for(const rib of [-.65,0,.65]){
    const ex=tx*rib*width,ez=tz*rib*width,lift=height*Math.sqrt(1-rib*rib);
    const outward=1.55*spread;
    push3DSegment(x+ex*.54+nx*spread,bed-.16*height,z+ez*.54+nz*spread,
     x+ex+nx*outward,bed+lift*.93,z+ez+nz*outward,width*.036,[.34,.18,.069],.55,44,1.03);
   }
  }
  pushItem({x,y:bed+.38*height,z,r:Math.max(width,height),materialId:'pen-shell',label:PROP_LABELS['pen-shell']});
  activeGroup=null;
 };

 // ---------------------------------------------------------------------------
 // Layer A1: Submerged Seafloor Benthic Pass (stratified 5x5 when hasNearshore || hasBay)
 // ---------------------------------------------------------------------------
 if (hasNearshore || hasBay) {
  const meanSea=0;
  const order=tileHash(tx,tz,land.seed)%25;
  for (let i=0;i<25;i++) {
   const site=(order+11*i)%25,gx=site%5,gz=Math.floor(site/5);
   const rng=randomSequence(tileHash(5*tx+gx,5*tz+gz,land.seed^0x49cfda1b));
   if (ellipsoids.length >= MAX_TILE_ELLIPSOIDS) break;
   const px = (tx + (gx + 0.10 + 0.80 * rng()) / 5) * REED_TILE;
   const pz = (tz + (gz + 0.10 + 0.80 * rng()) / 5) * REED_TILE;
   const d = land.shoreDistance(px, pz);
   if (!((d >= -72 && d <= -2.8) || d > 222)) continue;
   const h = land.height(px, pz);
   if (h >= meanSea - 0.22 || h <= meanSea - 2.95) continue;
   const {slope} = surfaceNormalAndSlope(land, px, pz, h);
   if (slope > 0.38) continue;

   const patch = bedPatch(px + originX, pz + originZ);
   const depth = meanSea - h;

   const habitat=benthicHabitat(depth,d,slope,patch);
   // Keep the sparse survey's original colony slots and edit IDs. The
   // two fine runners have the same number of leaves and spans here.
   if(liveShore&&land.barrierRunup)fineRunners(habitat,brackishShare(meadowSalt(land,px,pz,h,d),depth));
   // 1. Craggy Karstic Gulf limestone reef outcrops + attached sponges & sea-whip gorgonians
   if (reefGround(px+originX,pz+originZ,d,depth) && rng()<.58) {
    const boulders = 6 + Math.floor(rng() * 3);
    const perches=[],ledgeStart=ellipsoids.length;
    for (let s = 0; s < boulders; s++) {
     const rx = px + (rng() - 0.5) * 0.68, rz = pz + (rng() - 0.5) * 0.68;
     const rh = land.height(rx, rz);
     const room = meanSea - 0.22 - rh;
     if (room < 0.10) continue;
     const rn = surfaceNormalAndSlope(land, rx, rz, rh);
     const yaw = rng() * Math.PI * 2;
     const tilt = (rng() - 0.5) * 0.65;
     const nrx = rn.nx + Math.cos(yaw) * tilt, nry = rn.ny, nrz = rn.nz + Math.sin(yaw) * tilt;
     const nLen = Math.hypot(nrx, nry, nrz) || 1;
     const len = 0.21 + 0.33 * rng();
     const wid = len * (0.45 + 0.22 * rng());
     const thk = Math.min(0.09 + 0.10 * rng(), room * 0.78);
     const axes = makeAxes(nrx / nLen, nry / nLen, nrz / nLen, Math.cos(yaw), Math.sin(yaw), len, wid * 0.5, thk * 0.5);
     const tCol = 0.78 + 0.44 * rng();
     if (pushEllipsoid(rx, rh + thk * 0.38, rz, axes, 0.048 * tCol, 0.056 * tCol, 0.036 * tCol, 0.94, 64)) {
      perches.push(perchTop(ellipsoids[ellipsoids.length-1]));
     }
    }
    if(perches.length){
     perches.sort((a,b)=>b.y-a.y);
     const high=perches[0];
     anchorRange(ledgeStart,px,pz,.46,85);
     const substrate=activeGroup;
     if(liveShore)substrate.hardbottom=true;
     pushItem({x:high.x,y:Math.min(meanSea-.16,high.y),z:high.z,r:.46,materialId:'limestone-ledge',label:PROP_LABELS['limestone-ledge']});
     activeGroup=null;
     if(rng()<.76){
      const root=[high.x,high.y,high.z];
      colony(emit=>seaWhip(root,meanSea-.11-high.y,habitat.scour,rng,emit,spectralShells),high.y,substrate);
     }
     const ledge=perches.find(p=>Math.hypot(p.x-high.x,p.z-high.z)>.20);
     if(ledge&&rng()<.61){
      colony(emit=>reefSponge([ledge.x,ledge.y,ledge.z],meanSea-.12-ledge.y,rng,emit),ledge.y,substrate);
     }
     continue;
    }
   }

   // Adjacent sites share suitability, while individual shoots and branches
   // vary within the patch. Loose red algae can lodge *inside* a grass bed.
   const placedGrass=rng()<habitat.cover*.86 &&
    colony(emit=>meadow(land,px,pz,meanSea,habitat,rng,emit,spectralShells,spectralShells&&liveShore));
   if (placedGrass) {
    if(rng()<.08+.26*habitat.cover){
     const ax=px+(rng()-.5)*.25,az=pz+(rng()-.5)*.25,ay=land.height(ax,az);
     if(ay<meanSea-.20){
      beginGroup(ax,az,.16,.25,false);
      if(!colony(emit=>macroalga([ax,ay,az],meanSea-.12-ay,true,rng,emit)))groups.pop();
      activeGroup=null;
     }
    }
    // Stiff pen shell clusters embedded vertically near seagrass edges
    if (depth >= 0.34 && depth <= 2.25 && rng() < 0.36) {
     const pens = 2 + Math.floor(rng() * 3);
     for(let p=0;p<pens;p++){
      const x=px+(rng()-.5)*.58,z=pz+(rng()-.5)*.58,bed=land.height(x,z);
      const height=Math.min(.045+.060*rng(),meanSea-.18-bed);
      emitPenShell(x,z,bed,rng()*Math.PI*2,height,.034+.025*rng());
     }
    }
    continue;
   }

   // 3. Live keyhole sand dollar beds resting in shallow clear sand troughs
   if (d >= -22 && d <= -4.0 && depth >= 0.32 && depth <= 1.55 && rng() < 0.34) {
    const dollars = 4 + Math.floor(rng() * 4);
    let addedDollar = false;

    for (let k = 0; k < dollars; k++) {
     const dxp = px + (rng() - 0.5) * 0.95, dzp = pz + (rng() - 0.5) * 0.95;
     const dh = land.height(dxp, dzp);
     if (dh >= meanSea - 0.24) continue;
     beginGroup(dxp, dzp, 0.05, 0.14, false);
     const dn = surfaceNormalAndSlope(land, dxp, dzp, dh);
     const rad = 0.032 + 0.016 * rng();
     const yaw=rng()*Math.PI*2;
     const axes = makeAxes(dn.nx, dn.ny, dn.nz, Math.cos(yaw), Math.sin(yaw), rad * 2, rad * (liveShore?.90:.96), liveShore?rad*.146:.008);
     const shade = 0.85 + 0.30 * rng();
     const y=dh+(liveShore?.074*rad:.004);
     if (pushEllipsoid(dxp, y, dzp, axes, (liveShore?.235:.16)*shade, (liveShore?.137:.13)*shade, .085*shade, .78, 46)) {
      if(liveShore)ellipsoids.at(-1).dollar=6;
      addedDollar = true;
      pushItem({x:dxp,y,z:dzp,r:rad,...(liveShore?{viewAngle:yaw+Math.PI*.5}:{}),materialId:'live-sand-dollar',label:PROP_LABELS['live-sand-dollar']});
     }
     activeGroup = null;
    }
    if(addedDollar)continue;
   }

   // Sediment-rooted green algae form upright strings of flattened segments.
   if(depth>.52 && patch>.31 && rng()<.20*(1-habitat.scour)){
    colony(emit=>macroalga([px,h,pz],depth-.14,false,rng,emit,false,liveShore&&sketchWildlife));
   }
  }
 }

 // ---------------------------------------------------------------------------
 // Layer A2: Terrestrial Macro & Meso Detritus (3D Driftwood, Cobbles, Pine Cones)
 // ---------------------------------------------------------------------------
 for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 4; gx++) {
  if (ellipsoids.length >= MAX_TILE_ELLIPSOIDS) break;
  const px = (tx + (gx + 0.12 + 0.76 * rng()) / 4) * REED_TILE;
  const pz = (tz + (gz + 0.12 + 0.76 * rng()) / 4) * REED_TILE;
  const d = land.shoreDistance(px, pz);
  if (d < -18 || d > 250) continue;
  const h = land.height(px, pz);
  if (h < sea - 1.35 || h > 4.2) continue;

  const {slope} = surfaceNormalAndSlope(land, px, pz, h);
  const env = (d > 22 && d < 74) || (d >= 64 && d <= 224) ? land.environment(px, pz, h) : null;

  // 1. Sculptural 3D Weathered Driftwood across 6 archetypes
  const onBeachWrack = d >= 7.5 + sea * 3 && d <= 27.5 + sea * 3 && h >= sea + 0.18 && h <= 2.25 && slope < 0.32;
  const onBlowout = d > 25 && d < 70 && h >= 0.40 && (env?.sandMobility ?? 0) > 0.25 && slope < 0.26;
  const onBayMargin = d > 218 && h >= sea + 0.06 && h <= 1.35 && slope < 0.28;
  const inScrubTwig = d >= 64 && d <= 224 && h > 0.85 && (env?.organicMatter ?? 0) > 0.20 && (env?.rosemaryInhibition ?? 0) < 0.35 && slope < 0.35;

  const woodProb = onBeachWrack ? 0.30 : (onBlowout ? 0.10 : (onBayMargin ? 0.22 : (inScrubTwig ? 0.11 : 0)));
  if (woodProb > 0 && rng() < woodProb) {
   if (emitDriftwood(px, pz, h, d, env, inScrubTwig)) continue;
  }

  // 2. Gulf limestone / coquina cobble clusters
  const cobbleBeach = d >= 1.2 && d <= 20.5 && h >= sea - 0.10 && h <= 1.35 && slope < 0.28;
  const cobbleBlowout = d >= 24 && d <= 62 && h >= 0.38 && (env?.sandMobility ?? 0) > 0.30 && slope < 0.24;
  const cobbleSubmerged = d >= -18 && d <= 1.2 && h >= sea - 1.30 && h <= sea - 0.05 && slope < 0.26;
  const cobbleProb = cobbleBeach ? 0.15 : (cobbleBlowout ? 0.065 : (cobbleSubmerged ? 0.08 : 0));
  if (cobbleProb > 0 && rng() < cobbleProb) {
   const count = 1 + Math.floor(rng() * 3.4);
   let placedCobble = false;
   for (let k = 0; k < count; k++) {
    const rx = px + (rng() - 0.5) * (k === 0 ? 0.1 : 0.48);
    const rz = pz + (rng() - 0.5) * (k === 0 ? 0.1 : 0.48);
    const rh = land.height(rx, rz);
    const rn = surfaceNormalAndSlope(land, rx, rz, rh);
    const yaw = rng() * Math.PI * 2;
    const len = (k === 0 ? 0.14 + 0.14 * rng() : 0.075 + 0.10 * rng());
    const wid = len * (0.54 + 0.26 * rng());
    const thk = len * (0.26 + 0.16 * rng());
    const eOff = len * 0.42;
    const minEdgeH = Math.min(
     land.height(rx - eOff, rz),
     land.height(rx + eOff, rz),
     land.height(rx, rz - eOff),
     land.height(rx, rz + eOff)
    );
    const seatH = Math.min(rh, 0.55 * rh + 0.45 * minEdgeH);
    const cobble=beginGroup(rx, rz, len * 0.65, Math.max(0.45, len * 12), false);
    cobble.grain=looseGrain(len,thk*1.3,2.35,rn,false);
    cobble.grain.stone='coquina-rock';
    if(liveShore)cobble.roughBed=true;
    const axes = makeAxes(rn.nx, rn.ny, rn.nz, Math.cos(yaw), Math.sin(yaw), len, wid * 0.5, thk * 0.65);
    // Some broad slabs lie obliquely with a buried heel and a clear rim.
    // Rotate the actual covariance frame before clipping its mineral faces.
    // Use existing variation so deposition and saved group IDs stay stable.
    let stoneY=seatH+thk*.08;
    if(liveShore&&k===0&&rh>sea+.045&&len>.163){
     const pitch=.36+.16*Math.sin(yaw*5)**2;
     const c=Math.cos(pitch),s=Math.sin(pitch),ratio=len/(1.3*thk);
     for(let i=0;i<3;i++){
      const a=axes[i],n=axes[i+6];
      axes[i]=a*c+n*ratio*s;
      axes[i+6]=n*c-a*s/ratio;
     }
     stoneY=seatH+Math.hypot(len*s*.5,thk*c*.65)*.86;
    }
    const isSub = rh < sea - 0.04;
    const wet = rh < sea + 0.28 ? 0.68 : 1.0;
    const tone = (0.86 + 0.24 * rng()) * wet;
    const col = isSub
     ? [0.32 * (0.85 + 0.25 * rng()), 0.35 * (0.85 + 0.25 * rng()), 0.25 * (0.85 + 0.25 * rng())]
     : [0.47 * tone, 0.43 * tone, 0.35 * tone];
    const ok = pushEllipsoid(rx, stoneY, rz, axes, col[0], col[1], col[2], rh < sea + 0.28 ? 0.34 : 0.88, 58 + 14 * rng());
    if (ok && !placedCobble) {
     pushItem({x: rx, y: seatH + thk * 0.16, z: rz, r: Math.max(0.28, len * 0.7), materialId: 'coquina-rock', label: PROP_LABELS['coquina-rock']});
     placedCobble = true;
    }
    activeGroup = null;
   }
   if (placedCobble && h >= sea - 0.02) {
    const basal = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < basal; k++) {
     emitDarkOrQuartzPebble(px + (rng() - 0.5) * 0.52, pz + (rng() - 0.5) * 0.52, true, 0.95, 4);
    }
    continue;
   }
  }

  // 3. Backdune slash / sand pine cones under sheltered pine/oak humus (never in rosemary balds)
  if (inScrubTwig && rng() < 0.12) {
   const cones = 2 + Math.floor(rng() * 2);
   let addedCone = false;
   for (let c = 0; c < cones; c++) {
    const cx = px + (rng() - 0.5) * 0.8, cz = pz + (rng() - 0.5) * 0.8;
    const ch = land.height(cx, cz);
    const cn = surfaceNormalAndSlope(land, cx, cz, ch);
    const yaw = rng() * Math.PI * 2;
    const len = 0.055 + 0.036 * rng();
    const rad = len * 0.33;
    beginGroup(cx, cz, len * 0.6, 0.14, false);
    const axes = makeAxes(cn.nx, cn.ny, cn.nz, Math.cos(yaw), Math.sin(yaw), len, rad, rad * 0.94);
    const tone = 0.82 + 0.32 * rng();
    const ok = pushEllipsoid(cx, ch + rad * 0.28, cz, axes, 0.19 * tone, 0.125 * tone, 0.075 * tone, 0.88, 22 + 6 * rng());
    if (ok && !addedCone) {
     pushItem({x: cx, y: ch + rad * 0.35, z: cz, r: 0.28, materialId: 'pine-cone', label: PROP_LABELS['pine-cone']});
     addedCone = true;
    }
    activeGroup = null;
   }
  }
 }

 // ---------------------------------------------------------------------------
 // Deposits share the existing physical groups, lighting and tile budget.
 // Reserve room for mineral and shell deposits even at the centre of a windrow.
 let litterLimit = Math.min(MAX_TILE_ELLIPSOIDS - 45, ellipsoids.length + 100);
 let shoreLitter=false,bank=false;
 const litterSink = {
  remaining: () => litterLimit - ellipsoids.length,
  height: (x,z) => land.height(x,z),
  begin: beginGroup,
  ribbon(x,y,z,ex,ey,ez,width,thickness,col,rough) {
   const dx=ex-x,dy=ey-y,dz=ez-z,span=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dz);
   if(flat<1e-6)return;
   const nx=-dx*dy/(span*flat),ny=flat/span,nz=-dz*dy/(span*flat);
   const axes=[dx*.55,dy*.55,dz*.55,-dz*width/flat,0,dx*width/flat,nx*thickness,ny*thickness,nz*thickness];
   pushEllipsoid((x+ex)*.5,(y+ey)*.5,(z+ez)*.5,axes,...col,rough,bank?68:38,bank?1.25:shoreLitter?1:0);
  },
  end(x,z,r,materialId,label,source){
   const mat=bank&&materialId==='sargassum-wrack';
   if(liveShore)activeGroup.wrackSurface=1+wrackMaterials.findIndex(m=>m.id===materialId);
   if(liveShore&&source!=='strandline'&&source!=='storm line')
    Object.defineProperty(activeGroup,'litter',{value:activeGroup.indices.map(i=>ellipsoids[i])});
   if(mat)activeGroup.wrackBank=true;
   if(source==='strandline'||source==='storm line'){
    if(liveShore)activeGroup.origin=materialId;
    // Waterlogged strands slide as a whole. Their thin profile gives little
    // leverage to roll them; intact logs and rooted plants stay anchored.
    const normal=surfaceNormalAndSlope(land,x,z,activeGroup.baseH);
    const bay=land.shoreDistance(x,z)>135;
    assignWrackSlot(activeGroup,x,z,bay,land.seed);
    activeGroup.grain=looseGrain(2*r,Math.max(.004,r*(mat?.23:.07)),1.12,normal,bay);
    activeGroup.grain.roll=0;
    if(mat)activeGroup.grain.mobility=1/(1+6*r);
   }
   pushItem({x,y:land.height(x,z)+.013,z,r,materialId,label,source});activeGroup=null;
  }
 };
 if(hasBeach||hasBay){
  if(hasBeach&&!hasBay){
   bank=true;
   litterLimit=Math.min(MAX_TILE_ELLIPSOIDS-90,ellipsoids.length+222);
   wrackBanks(land,x0,z0,REED_TILE,sea,wrackCenter,litterSink);
   litterLimit=Math.min(MAX_TILE_ELLIPSOIDS-45,ellipsoids.length+100);
   bank=false;
  }
  shoreLitter=true;strandWrack(land,x0,z0,REED_TILE,hasBay,sea,wrackCenter,litterSink);shoreLitter=false;
 }

 let snagSource;
 const logs=items.filter(it=>it.materialId==='driftwood'&&it.r>=.68);
 const litterRng=randomSequence(tileHash(tx,tz,land.seed^0x7f8912a3));
 if((hasScrub||hasBlowout||logs.length)&&litterSink.remaining()>=3){
  const sites=(hasScrub||hasBlowout)?(crownsForTile?.(tx,tz,land)??land.crowns?.(tx,tz)??[]):[];
  // A windthrow has one root plate and an asymmetric, partly buried crown.
  // Its orientation follows the long-term wind, not the current gust.
  const tree=sites.find(site=>['sand-live-oak','sand-pine','slash-pine'].includes(site.speciesId)&&site.y>sea+.45);
  snagSource=tree;
  if(tree&&litterRng()<.12&&litterSink.remaining()>=18){
   const angle=Math.atan2(land.windDirZ,land.windDirX)+(litterRng()-.5)*1.9;
   const dx=Math.cos(angle),dz=Math.sin(angle),len=(2.8+1.9*litterRng())*tree.size,rad=.036*len;
   const x=tree.x+.8*dz,z=tree.z-.8*dx,mx=x+dx*len*.5,mz=z+dz*len*.5;
   const {col,rough}=pickWoodStyle(tree.y,land.shoreDistance(x,z));
   const wood=beginGroup(mx,mz,len*.63,Math.max(12,400*len*rad*rad),false);
   const bow=(litterRng()-.5)*len*.19;
   let lastX=x,lastZ=z,lastY=land.height(x,z)+rad*.35;
   for(let k=1;k<=4;k++){
    const t=k/4,curve=bow*Math.sin(t*Math.PI),ex=x+dx*len*t-dz*curve,ez=z+dz*len*t+dx*curve;
    const ey=land.height(ex,ez)+rad*(.25+.55*Math.sin(t*Math.PI));
    push3DSegment(lastX,lastY,lastZ,ex,ey,ez,rad*(1-.88*t),col,rough,76,1.3);
    if(k>1){
     const f=.2+.72*litterRng(),sx=lastX+(ex-lastX)*f,sz=lastZ+(ez-lastZ)*f,sy=lastY+(ey-lastY)*f;
     const side=k%2?1:-1,dir=angle+side*(.32+.72*litterRng()),span=len*(.17+.13*litterRng());
     const bx=sx+Math.cos(dir)*span,bz=sz+Math.sin(dir)*span,by=land.height(bx,bz)+rad*(.6+1.2*litterRng());
     push3DSegment(sx,sy,sz,bx,by,bz,rad*(.45-.05*k),col,rough,66,1.22);
     for(const split of [-.36,.53]){
      const reach=span*(.26+.57*litterRng()),tx=bx+Math.cos(dir+split)*reach,tz=bz+Math.sin(dir+split)*reach;
      push3DSegment(bx,by,bz,tx,land.height(tx,tz)+rad*litterRng(),tz,rad*.12,col,rough,51,1.23);
     }
    }
    lastX=ex;lastZ=ez;lastY=ey;
   }
   for(let k=0;k<5;k++){
    const a=angle+Math.PI+(k-2)*.52,span=rad*(1.3+2*litterRng());
    const ex=x+Math.cos(a)*span,ez=z+Math.sin(a)*span;
    push3DSegment(x,land.height(x,z)+rad*.35,z,ex,land.height(ex,ez)+span*(.40+.58*litterRng()),ez,rad*.28,col,rough,60,1.25);
   }
   const fallen={x:mx,z:mz,y:wood.baseH+rad*.3,r:len*.57,materialId:'driftwood',label:'Fallen tree',source:tree.speciesId};
   pushItem(fallen);logs.push(fallen);
   activeGroup=null;
  }
  litterLimit=Math.min(litterLimit,ellipsoids.length+64);
  shedLitter(land,sites,logs,litterRng,sea,litterSink,liveShore);
 }
 // ---------------------------------------------------------------------------
 // Layer B1: Clean 5x5 Beach / Bay Micro-Texture Pass — Small Dark Pebbles & Shell Assemblage
 // ---------------------------------------------------------------------------
 if (hasBeach || hasBay) {
  for (let mz = 0; mz < 5; mz++) for (let mx = 0; mx < 5; mx++) {
   if (ellipsoids.length >= MAX_TILE_ELLIPSOIDS) break;
   const px = (tx + (mx + 0.10 + 0.80 * rng()) / 5) * REED_TILE;
   const pz = (tz + (mz + 0.10 + 0.80 * rng()) / 5) * REED_TILE;
   const d = land.shoreDistance(px, pz);
   if (!((d >= 1.4 && d <= (land.coastProfile?beachReach:26.5)) || d >= 220)) continue;
   const h = land.height(px, pz);
   if (h < sea - 0.05 || h > 2.4) continue;
   const {slope} = surfaceNormalAndSlope(land, px, pz, h);
   if (slope > 0.30) continue;

   const along = ALONG_DIR_X * (px + originX) + ALONG_DIR_Z * (pz + originZ);
   const cusp = cuspTrough(along);

   const onBerm = d >= 1.8 && d <= 26.5 && h >= sea + 0.01;
   const onBayShore = d >= 220 && h >= sea - 0.04 && h <= sea + 0.45;
   const darkProb = onBerm ? (0.72 + 0.22 * cusp) : (onBayShore ? 0.26 : 0);
   if (darkProb > 0 && rng() < darkProb) {
    const isSolo = rng() < 0.24;
    const count = isSolo ? (1 + (rng() < 0.45 ? 1 : 0)) : (2 + Math.floor(rng() * 3));
    const spread = isSolo ? 0.28 : (0.95 + 0.60 * rng());
    let firstItem = null;
    let firstIsDark = false;
    let firstG = null;
    for (let k = 0; k < count; k++) {
     const gx = px + (rng() - 0.5) * spread, gz = pz + (rng() - 0.5) * spread;
     const res = emitDarkOrQuartzPebble(gx, gz, isSolo ? true : (rng() < 0.76));
     if (res.ok && !firstItem) {
      firstItem = {x: gx, y: res.gh + 0.015, z: gz};
      firstIsDark = res.isDark;
      firstG = res.group;
     }
    }
    if (firstItem) {
     const matId = firstIsDark ? 'pebble-dark' : 'pebble-quartz';
     activeGroup = firstG;
     pushItem({...firstItem, r: 0.30, materialId: matId, label: PROP_LABELS[matId]});
     activeGroup = null;
    }
   }

   const extra=land.coastProfile?backshoreExtension(land.coastProfile,along):0;
   const lag=extra && d>10 && d<24+extra ? Math.max(strandTrace(along,d,extra,false),strandTrace(along,d,extra,true)) : 0;
   const inShellZone = d >= 1.2 && (d <= 21.5 || lag>.15) && h >= sea - 0.05 && h <= 1.35;
   const wrackDist = Math.abs(d - wrackCenter(along, sea));
   const shellProb = inShellZone ? (0.28 + 0.22 * cusp + (wrackDist < 3.0 ? 0.18 : 0) + .3*lag) : (onBayShore ? 0.12 : 0);
   if (shellProb > 0 && rng() < shellProb) {
    if (d >= 3.0 && d <= 15.5 && h >= sea + 0.03 && rng() < 0.11) {
     const dh = land.height(px, pz);
     const dn = surfaceNormalAndSlope(land, px, pz, dh);
     const yaw = rng() * Math.PI * 2;
     const rad = 0.028 + 0.014 * rng();
     const shell=beginGroup(px, pz, rad * 1.4, 0.12, false);
     shell.grain=looseGrain(2*rad,.010,1.40,dn,false);
     // Stranded discs slide flat. The rigid body still supplies rotation when active.
     if(liveShore)shell.grain.roll=0;
     const axes = makeAxes(dn.nx, dn.ny, dn.nz, Math.cos(yaw), Math.sin(yaw), rad * 2, rad * ((liveShore?.87:.94) + .06*rng()), liveShore?rad*.132:.005);
     const y=dh+(liveShore?.078*rad:.003);
     if (pushEllipsoid(px, y, pz, axes, .88, .85, .79, .72, 32)) {
      if(liveShore)ellipsoids.at(-1).dollar=5;
      pushItem({x:px, z:pz, ...(liveShore?{y,r:rad,viewAngle:yaw+Math.PI*.5}:{y:dh+.01,r:.22}), materialId: 'sand-dollar', label: PROP_LABELS['sand-dollar']});
     }
     activeGroup = null;
    }
    if (d >= 3.5 && d <= 13.5 && h >= sea + 0.04 && wrackDist < 3.5 && rng() < 0.025) {
     const sh = land.height(px, pz);
     const sn = surfaceNormalAndSlope(land, px, pz, sh);
     const baseYaw = rng() * Math.PI * 2;
     const armSpan = 0.036 + 0.014 * rng();
     beginGroup(px, pz, armSpan, 0.22, false);
     let okStar = false;
     for (let a = 0; a < 5; a++) {
      const ang = baseYaw + (a * Math.PI * 2) / 5 + (rng() - 0.5) * 0.14;
      const adx = Math.cos(ang), adz = Math.sin(ang);
      const ax = px + adx * armSpan * 0.42, az = pz + adz * armSpan * 0.42;
      const ah = land.height(ax, az);
      const axes = makeAxes(sn.nx, sn.ny, sn.nz, adx, adz, armSpan, 0.0085, 0.008);
      if (pushEllipsoid(ax, ah + 0.001, az, axes, 0.46, 0.31, 0.19, 0.78, 30)) okStar = true;
     }
     if (okStar) {
      pushItem({x: px, y: sh + 0.012, z: pz, r: 0.22, materialId: 'sea-star', label: PROP_LABELS['sea-star']});
     }
     activeGroup = null;
    }

    const shells = 3 + Math.floor(rng() * 3);
    let addedShell = false;
    for (let s = 0; s < shells; s++) {
     const sx = px + (rng() - 0.5) * 1.15, sz = pz + (rng() - 0.5) * 1.15;
     const res = emitShell(sx, sz, true);
     if (res?.ok && !addedShell) {
      activeGroup = res.group;
      if(liveShore)activeGroup.cupped=true;
      pushItem({x: sx, y: res.sh + 0.018, z: sz, r: 0.34, ...res.valve, materialId: 'shell-calc', label: PROP_LABELS['shell-calc']});
      activeGroup = null;
      addedShell = true;
     }
    }
   }
  }
 }

 // ---------------------------------------------------------------------------
 // Layer B2: Sparse 4x4 Aeolian Blowout Deflation & Swale Edge Pebbles
 // ---------------------------------------------------------------------------
 if (hasBlowout) {
  for (let bz = 0; bz < 4; bz++) for (let bx = 0; bx < 4; bx++) {
   if (ellipsoids.length >= MAX_TILE_ELLIPSOIDS) break;
   const px = (tx + (bx + 0.12 + 0.76 * rng()) / 4) * REED_TILE;
   const pz = (tz + (bz + 0.12 + 0.76 * rng()) / 4) * REED_TILE;
   const d = land.shoreDistance(px, pz);
   if (d < 25 || d > 72) continue;
   const h = land.height(px, pz);
   if (h < sea - 0.04 || h > 2.6) continue;
   const {slope} = surfaceNormalAndSlope(land, px, pz, h);
   if (slope > 0.28) continue;
   const onSwale = d >= 42 && h <= sea + 0.40;
   let prob = 0;
   if (onSwale) prob = 0.24;
   else {
    const mob = land.environment(px, pz, h).sandMobility;
    if (mob > 0.24) prob = Math.min(0.42, 0.10 + 0.38 * mob);
   }
   if (prob > 0 && rng() < prob) {
    const count = 2 + Math.floor(rng() * 3);
    let firstItem = null;
    let firstIsDark = false;
    let firstG = null;
    for (let k = 0; k < count; k++) {
     const gx = px + (rng() - 0.5) * 0.85, gz = pz + (rng() - 0.5) * 0.85;
     const res = emitDarkOrQuartzPebble(gx, gz, rng() < 0.76, 1, 0);
     if (res.ok && !firstItem) {
      firstItem = {x: gx, y: res.gh + 0.015, z: gz};
      firstIsDark = res.isDark;
      firstG = res.group;
     }
    }
    if (firstItem) {
     const matId = firstIsDark ? 'pebble-dark' : 'pebble-quartz';
     activeGroup = firstG;
     pushItem({...firstItem, r: 0.30, materialId: matId, label: PROP_LABELS[matId]});
     activeGroup = null;
    }
   }
  }
 }

 // Use an independent stream so a seam of gravel never changes a meadow,
 // wrack line or existing pick ID. Each patch trails off into smaller chips.
 if (hasNearshore || hasBay) {
  const random=randomSequence(tileHash(tx,tz,land.seed^0x357ba91));
  const room=()=>MAX_TILE_ELLIPSOIDS-ellipsoids.length;
  const outcrops=items.filter(item=>item.materialId==='limestone-ledge');
  for(let site=0;site<78 && room()>0;site++){
   const cx=x0+random()*REED_TILE,cz=z0+random()*REED_TILE;
   const wx=cx+originX,wz=cz+originZ;
   const hard=.68*bedPatch(wx,wz)+.32*smooth2(wx*.41,wz*.41);
   if(random()>.11+Math.max(0,hard-.31)*1.55)continue;
   const orientation=2.8*bedPatch(wx+11,wz-17)+.7*random();
   const reach=.98+random()*1.85;
   const count=5+Math.floor(12*hard*random());
   for(let i=0;i<count && room()>0;i++){
    const spread=i/count,angle=random()*Math.PI*2;
    const along=reach*spread*Math.cos(angle),across=.43*reach*spread*Math.sin(angle);
    const x=cx+along*Math.cos(orientation)-across*Math.sin(orientation);
    const z=cz+along*Math.sin(orientation)+across*Math.cos(orientation);
    const bed=land.height(x,z),depth=sea-bed;
    if(depth<.26 || depth>6.5 || random()<(depth-4)*.38)continue;
    const {nx,ny,nz,slope}=surfaceNormalAndSlope(land,x,z,bed);
    if(slope>.52)continue;
    const yaw=orientation+random()*3.14;
    const radius=.014+(.066+.18*hard)*(1-spread)**1.55*(.35+random());
    const stone=radius>.076,roll=random();
    if(stone && outcrops.some(other=>(other.x-x)**2+(other.z-z)**2<(other.r+radius)**2))continue;
    if(stone)outcrops.push({x,z,r:radius});
    const sponge=stone && hard>.47 && roll<.18 && room()>=3;
    const algae=stone && !sponge && roll<.55 && room()>=4;
    const valve=!stone && radius>.035 && roll<.28 && room()>=6;
    const materialId=sponge?'pore-sponge':algae?'algal-crust':stone?'reef-chip':valve?'ribbed-valve':'shell-grit';
    const group=beginGroup(x,z,radius,2200*radius**3,true);
    group.seafloor=true;
    if(liveShore){
     if(algae)group.roughBed=true;
     if(valve)group.cupped=true;
    }
    const axes=(a,b,c,dir=yaw)=>makeAxes(nx,ny,nz,Math.cos(dir),Math.sin(dir),2*a,b,c);
    const base=axes(radius,radius*(.45+.42*random()),radius*(sponge ? .16 : stone ? .31 : .24));
    const shade=stone ? .22+random()*.21 : .24+random()*.55;
    const y=bed+radius*(sponge ? -.025 : .075);
    pushEllipsoid(x,y,z,base,shade,shade*.91,shade*.73,.84,stone?38:16);
    // Offsets in the local bed frame keep encrustations seated on slopes.
    function detail(a,b,h,shape,color){
     pushEllipsoid(x+a*base[0]+b*base[3]+nx*h,y+a*base[1]+b*base[4]+ny*h,
      z+a*base[2]+b*base[5]+nz*h,shape,...color,.81,stone?34:14);
    }
    if(sponge){
     const r=.64*radius;
     detail(.12,-.1,r*.56,axes(r*1.08,r*.9,r*.84),[.60,.39,.18]);
     ellipsoids.at(-1).porous=true;
     detail(-.46,.16,r*.55,axes(r*.68,r*.73,r*.58),[.54,.33,.15]);
     ellipsoids.at(-1).porous=true;
    }else if(algae){
     for(let k=0;k<3;k++){
      const r=radius*(.23+.21*random());
      detail((k-1)*.48,.6*random()-.3,.30*radius,axes(r,.75*r,.55*r,yaw+k),
       [.105+.07*random(),.16+.09*random(),.058]);
     }
    }else if(stone && room()){
     detail(.61,-.42,radius*.11,axes(radius*.66,radius*.53,radius*.25,yaw+.7),
      [shade*.82,shade*.76,shade*.59]);
    }else if(valve){
     for(let k=-2;k<=2;k++){
      detail(.08,k*.24,radius*.19,axes(radius*.78,radius*.094,radius*.10,yaw-k*.15),[.84,.71,.55]);
     }
    }
    if(sponge || (algae && radius>.13)){
     // Broken rims grade into loose fragments on the surrounding sand.
     for(let k=0;k<6 && room();k++){
      const angle=k*2.4+roll,dist=radius*(1.02+k*.29);
      const px=x+dist*Math.cos(angle),pz=z+dist*Math.sin(angle);
      const r=radius*(.43-k*.043);
      pushEllipsoid(px,land.height(px,pz)+r*.14,pz,axes(r,r*.69,r*.54,angle+.6),
       shade*.77,shade*.73,shade*.53,.86,20);
     }
    }
    pushItem({x,y,z,r:radius,materialId,label:PROP_LABELS[materialId]});
    activeGroup=null;
   }
  }
 }

 // Detached valves accumulate beside existing pen shell beds. Append them so
 // old group indices and saved pickups remain stable across library versions.
 if(spectralShells){
  tileBudget=ellipsoids.length+6;
  const pens=items.filter(it=>it.materialId==='pen-shell');
  for(const pen of pens){
   const key=tileHash(Math.round(pen.x*100),Math.round(pen.z*100),land.seed??0);
   if(key%6!==0 || ellipsoids.length+3>tileBudget)continue;
   const theta=2*Math.PI*(key%997)/997,tx=Math.cos(theta),tz=Math.sin(theta);
   const x=pen.x+.20*tx,z=pen.z+.20*tz,bed=land.height(x,z),r=.064+.03*(key%31)/30;
   if(bed>=sea-.1)continue;
   const group=beginGroup(x,z,r,.024);
   group.seafloor=true;
   const incline=(land.height(x+r*tx,z+r*tz)-bed)/r;
   function shellMark(offset,lift,length,width,thick,color,nacre){
    pushEllipsoid(x+tx*offset,bed+incline*offset+lift,z+tz*offset,
     [tx*length,incline*length,tz*length,-tz*width,0,tx*width,0,thick,0],
     ...color,nacre?.23:.48,28);
    if(nacre)ellipsoids.at(-1).nacre=true;
   }
   shellMark(0,.006,r,r*.47,.005,[.31,.18,.095],false);
   shellMark(-r*.28,.010,r*.59,r*.34,.004,[.60,.55,.47],true);
   const blister=key%78===0;
   if(blister)shellMark(-r*.38,.017,.008,.006,.006,[.62,.50,.39],true);
   pushItem({x,y:bed+.011,z,r,materialId:'pen-nacre',
    label:blister?'Pen shell valve with a blister pearl':'Weathered pen shell · exposed nacre'});
   activeGroup=null;
  }
 }

 // A few eroded shell beds crop out through the sand. Append them on an
 // independent stream so existing finds retain their indices and positions.
 if(liveShore&&(hasBeach||hasNearshore))emitShelf();
 function emitShelf(){
  const random=shelfRandom(land,tx,tz);
  if(random){
   let place,loss=Infinity;
   for(let site=0;site<14;site++){
    const x=x0+2+random()*(REED_TILE-4),z=z0+2+random()*(REED_TILE-4);
    const d=land.shoreDistance(x,z);
    if(d< -9||d>11)continue;
    const bed=land.height(x,z),error=Math.abs(bed-sea-.24);
    if(bed<sea-.65||bed>sea+.65||error>=loss)continue;
    place={x,z,bed};loss=error;
    if(loss<.09)break;
   }
   // Saved fracture planes belong to the bed on which they were cut.
   const regional=!cuts?.some(c=>c.flake&&c.formation!==3)&&regionalBed(land,tx,tz);
   if(regional){
    const {x,z}=regional;
    place={x,z,bed:land.height(x,z)};
   }
   if(place){
    const {x,z,bed}=place;
    const axis=Math.atan2(ALONG_DIR_Z,ALONG_DIR_X)+.7*(random()-.5);
    const u=Math.cos(axis),v=Math.sin(axis),L=1.05+.85*random(),H=L*(.22+.10*random());
    const bank=beginGroup(x,z,L,1900*L*H*H,true);
    bank.outcrop=true;bank.roughBed=true;
    // Break up a sloping shell bed at uneven intervals. The thinner
    // upper layer pinches out and exposes ledges at the waterline.
    tileBudget=ellipsoids.length+22;
    const dip=(random()-.5)*.31;
    let volume=0;
    for(const course of [0,1])for(const bankSide of [-1,1]){
     const count=course?3:5;
     const spans=Array.from({length:count},()=>.39+random()**2*1.8);
     const length=L*(course?.81+.31*random():1.28+.2*random());
     const scale=length/spans.reduce((a,b)=>a+b);
     let start=-.5*length+L*(random()-.5)*.29;
     for(const span of spans){
      const along=start+span*scale*.5;
      start+=span*scale;
      const side=bankSide*L*(course?.08+.09*random():.12+.084*random())+.17*along;
      const edge=Math.abs(along/L)+.54*Math.abs(side/L);
      if(course&&edge>.48&&random()<.74)continue;
      const a=x+along*u-side*v,b=z+along*v+side*u;
      const h=H*(course?.13+.16*random():.26+.22*random());
      const y=bed+along*dip+H*(course?.39-.37*edge+.065*random():-.045-.26*edge);
      const dir=axis+.64*(random()-.5);
      const tone=.24+.14*random()-.028*course;
      const len=span*scale*(1.01+.28*random()),w=L*(.127+.11*random()-.06*edge);
      const normal=new T.Vector3(-dip*u+.23*(random()-.5),1,-dip*v+.25*(random()-.5)).normalize();
      const axes=makeAxes(normal.x,normal.y,normal.z,Math.cos(dir),Math.sin(dir),len,w,h);
      pushEllipsoid(a,y,b,axes,tone,tone*.84,tone*.61,.89,71);
      volume+=len*w*h*2.64;
     }
    }
    bank.mass=volume*2200;
    // The local coordinates of a saved fracture belong to its original bed.
    if(!cuts?.some(c=>c.flake&&!c.formation))exposeBed(bank,ellipsoids,axis,H,sea,makeAxes,land,cuts?.some(c=>c.flake&&c.formation===1),regional);
    tileBudget=Math.max(tileBudget,ellipsoids.length+2);
    pushItem({x,y:bed+.15,z,r:L*.67,materialId:'coquina-rock',label:'Exposed coquina shelf'});
    if(shelfOnly)return;
    // Smaller detached blocks start on the apron. Weight, not a grab
    // exception, limits how far the hand can lift each one.
    for(const side of [-1,1]){
     const a=x+side*u*L*.96-v*.32,b=z+side*v*L*.96+u*.32;
     const y=land.height(a,b),n=surfaceNormalAndSlope(land,a,b,y);
     const len=.38+.31*random(),w=len*(.58+.18*random()),h=len*(.37+.11*random());
     const block=beginGroup(a,b,len*.62,Math.PI/6*len*w*h*2200);
     block.grain=looseGrain(len,h,2.2,n,false);block.grain.stone='coquina-rock';block.roughBed=true;
     pushEllipsoid(a,y+h*.35,b,makeAxes(n.nx,n.ny,n.nz,u,v,len,w*.5,h*.5),
      .37,.30,.21,.86,62);
     pushItem({x:a,y:y+h*.27,z:b,r:len*.54,materialId:'coquina-rock',label:'Loose coquina block'});
    }
    activeGroup=null;
   }
  }
 }
 if(liveShore){
  pairWrack(groups);
  for(const g of groups)if(items[g.itemIndices[0]]?.materialId==='driftwood'){
   g.timber=true;
   Object.defineProperty(g,'woodSupport',{value:{g,tile:{ellipsoids}}});
  }
  const random=randomSequence(tileHash(tx,tz,land.seed^0x127bbe3));
  const emit=parts=>appendGelDeposit({groups,items,ellipsoids},land,parts);
  gelDeposits(groups,items,ellipsoids,land,sea,random,emit);
  if(hasBeach)previousStranding(land,sea,x0,z0,REED_TILE,randomSequence(tileHash(tx,tz,land.seed^0x261ec31)),emit);
 }

 // These are stable sampling sites. A change to the bed population or
 // strandline stock must never renumber a saved edit or wake a moved shell.
 if(liveShore){
  if(hasNearshore){
   tileBudget=ellipsoids.length+140;
   greyStar(land,x0,z0,REED_TILE,sea,randomSequence(tileHash(tx,tz,land.seed^0x4d36ec1)),beginGroup,push3DSegment,pushItem);
   activeGroup=null;
  }
  for(const g of groups){
   const it=items[g.itemIndices[0]],id=it?.materialId;
   if(id==='sand-dollar'||id==='sea-star'||id==='pen-nacre'||id==='ribbed-valve'||
     id==='live-sand-dollar'||id==='pen-shell'||id==='live-sea-star')g.origin=id;
   if(!g.origin)continue;
   g.originRank=originRank(g.x,g.z,land.seed);
   if(it)it.origin=g.origin;
  }
 }

 if(liveShore&&sketchWildlife)hollowSponges({ellipsoids,items,groups},appendProp);
 const tile=finishProps(land,sea,liveShore,ellipsoids,groups,items);
 if(liveShore&&sketchWildlife)pigmentBed(land.seed,tile);
 if(liveShore&&sketchWildlife&&(hasBeach||hasBay)&&minH<sea+1.14&&maxH>sea+.12){
  const shell=oldShell(land,x0,z0,REED_TILE,randomSequence(tileHash(tx,tz,land.seed^0x7cae421)));
  if(shell)appendShell(tile,land,shell,appendProp);
 }
 const lampHabitat=hasBeach||land.barrierRunup&&minD<241&&maxD>26;
 if(liveShore&&sketchWildlife&&(hasNearshore||lampHabitat)){
  for(const lamp of [false,true]){
   if(lamp?!lampHabitat:!hasNearshore)continue;
   const random=coralRandom(land,tx,tz,lamp);
   const site=coralSite(land,x0,z0,REED_TILE,random,lamp,groups);
   if(!site)continue;
   tileBudget=ellipsoids.length+1200;
   // Survey the initial bed once, including the loose layer. A later
   // edit or gust cannot reset an assembly's point of support.
   const first=groups.length;
   const floor=lamp&&land.coastVersion===1?originalBed(land):null;
   const bed=floor&&{height:(x,z)=>floor.height(x,z)+(windBed?.sample(x,z,1,1,true)??0)};
   if(bed)site.y=bed.height(site.x,site.z);
   growCrown(site,random,beginGroup,push3DSegment,pushItem,ellipsoids,bed);
   if(bed){
    for(let i=first;i<groups.length;i++)coatGroup(bed,groups[i],ellipsoids);
   }
   activeGroup=null;
  }
 }
 reef(tile);
 if(liveShore&&land.coastVersion===1){
  // Keep all existing group, item and stroke slots stable. In particular
  // the indices of unrelated saved cuts, shells and corals cannot move.
  const rebuild=(g,item,shape,random,standing=false)=>{
   const runs=weatheredTree(random,shape);
   if(runs.length<g.indices.length)return;
   const old=g.indices;
   g.indices=[];
   const emit=segmentEmitter((x,y,z,axes,r,green,b,rough,range)=>{
    const prior=old[g.indices.length];
    appendProp(ellipsoids,g,x,y,z,axes,r,green,b,rough,range,0);
    if(prior!==undefined){
     ellipsoids[prior]=ellipsoids.pop();
     g.indices[g.indices.length-1]=prior;
    }
    return true;
   });
   seatTree(land,g,item,runs,standing,emit);
   if(!g.woodSupport)Object.defineProperty(g,'woodSupport',{value:{g,tile:{ellipsoids}}});
   g.timber=true;
   coatGroup(land,g,ellipsoids);
  };
  for(const item of logs){
   const g=item.anchor;
   if(!g?.timber||item.r<.85||g.indices.length<4)continue;
   const first=ellipsoids[g.indices[0]];
   const random=randomSequence(tileHash(tx,tz,land.seed^Math.imul(1+g.id,0x785601)));
   const length=item.r*1.89,heading=Math.atan2(first.az,first.ax);
   rebuild(g,item,{length,heading,radius:length*(.024+.016*random()),
    rooted:!!item.source||random()<.57,pine:item.source?.endsWith('pine'),
    tilt:Math.PI*.5+.16*(random()-.5),wear:.3+.7*random()},random);
  }
  // Late additions have their own stream and cannot alter the litter
  // lottery. A remnant stand can leave exposed snags as well as windthrow.
  const place=(s,random,tree)=>{
   const g=beginGroup(s.x,s.z);
   const item={x:g.x,z:g.z,materialId:'driftwood',label:tree?'Standing dead tree':'Uprooted tree',source:tree?.speciesId};
   pushItem(item);
   rebuild(g,item,s,random,!!tree);
  };
  if(snagSource){
   const random=randomSequence(tileHash(tx,tz,land.seed^0x1fd762b1));
   const tree=snagSource,heading=Math.atan2(land.windDirZ,land.windDirX)+.8*(random()-.5);
   const distance=2.4+3*random(),x=tree.x-distance*Math.cos(heading),z=tree.z-distance*Math.sin(heading);
   const env=land.environment(x,z),exposure=env.saltSpray+env.sandMobility+.14*env.windExposure;
   if(env.elevation>sea+.12&&random()<Math.min(.34,exposure*.62)){
    const length=(3.8+2.9*random())*tree.size;
    place({x,z,length,heading,pine:tree.speciesId.endsWith('pine'),radius:.044*length,
     tilt:.05+random()*.55,wear:.18+.51*random()},random,tree);
   }
  }
  if(hasBeach&&minH<sea+.4){
   const random=randomSequence(tileHash(tx,tz,land.seed^0x71c1ae33));
   const deposited=strandTree(land,x0,z0,REED_TILE,sea,random);
   if(deposited)place(deposited,random);
  }
 }
 // Use the original summit for the inventory. Later changes to support
 // act on the same loose bodies, even across tile boundaries.
 if(liveShore&&land.barrierRunup&&maxH>12.5-.59*REED_TILE*.5)furnishYards(tile,land,x0,z0,REED_TILE,appendProp);
 return tile;
}

function coatGroup(land,group,ellipsoids){
 // Record the bed plane in each resting object's own axes. Picking a log up
 // carries its dusty underside with it. No terrain lookup is needed per frame.
 const slopeX=(land.height(group.x+.2,group.z)-group.baseH)/.2;
 const slopeZ=(land.height(group.x,group.z+.2)-group.baseH)/.2;
 group.slopeX=slopeX;
 group.slopeZ=slopeZ;
 for(const index of group.indices){
  const e=ellipsoids[index];
  if(e.benthic||e.wallOnly)continue;
  const bed=land.height(e.cx,e.cz);
  const gap=Math.max(-1,Math.min(1,e.cy-bed));
  // Negative w identifies sediment deposits. Positive w belongs to living benthos.
  e.deposit=[e.ay-slopeX*e.ax-slopeZ*e.az,e.by-slopeX*e.bx-slopeZ*e.bz,
   e.ny-slopeX*e.nx-slopeZ*e.nz,-2-gap];
 }
}

function finishProps(land,sea,liveShore,ellipsoids,groups,items){
 for(const group of groups){
  const item=items[group.itemIndices[0]];
  if(!item)continue;
  const loosePlant=item.source&&item.source!=='strandline'&&item.source!=='storm line';
  if(group.baseH>=sea+.025&&!group.seafloor&&!loosePlant&&!['driftwood','pine-cone','coquina-rock'].includes(item.materialId))continue;
  coatGroup(land,group,ellipsoids);
 }
 // Ungrouped ledges, pen shells and sand dollars also touch the bed.
 for(const e of ellipsoids){
  if(e.cy>=sea||e.benthic||e.deposit||e.wallOnly)continue;
  const h=land.height(e.cx,e.cz),gap=e.cy-h;
  if(gap>.4)continue;
  const sx=(land.height(e.cx+.1,e.cz)-h)*10,sz=(land.height(e.cx,e.cz+.1)-h)*10;
  e.deposit=[e.ay-sx*e.ax-sz*e.az,e.by-sx*e.bx-sz*e.bz,e.ny-sx*e.nx-sz*e.nz,-2-Math.max(-1,gap)];
 }
 if(liveShore)for(const g of groups){
  if(!g.outcrop&&g.grain?.stone!=='coquina-rock')continue;
  for(const i of g.indices)ellipsoids[i].planes??=jointPlanes(ellipsoids[i]);
  if(g.grain)g.grain.faceted=true;
 }
 return {ellipsoids,items,groups};
}

// A generated windrow describes potential landing sites. Thin whole clumps
// in a repeatable order, without registering food cells just by looking.
function wrackSector(x,z,bay){
 return (bay?'bay:':'gulf:')+Math.floor((x*ALONG_DIR_X+z*ALONG_DIR_Z)/FAUNA_SECTOR_M);
}

const originRank=(x,z,seed)=>tileHash(Math.floor(x*1000),Math.floor(z*1000),seed^0x774ba91)>>>27;
export function assignWrackSlot(group,x,z,bay,seed){
 group.wrackSector=wrackSector(x,z,bay);
 group.wrackRank=tileHash(Math.floor(x*1000),Math.floor(z*1000),seed)/4294967296;
 if(group.origin)group.originRank=originRank(x,z,seed);
 return group;
}

// Mean reference mass of generated wrack over 32 Gulf sectors at unit
// stock. Groups are visual samples of the pool, never additional biomass.
const massPerUnit=19/(1-reserve('wrack'));
export function wrackSize(group,ecology,manual=group?.manual){
 if((!manual||group?.whorl||group?.emptyShell)&&!originPresent(group,ecology))return 0;
 if(!group?.wrackSector||group.detachedAlgae||!ecology)return 1;
 if(group.spent)return 0;
 const floor=reserve('wrack');
 const id=ecology.origins&&group.origin;
 const available=wrackSupply(ecology,manual?.parcel?.sector??group.wrackSector,id);
 // A delivered parcel stays visible even on an otherwise empty strand.
 // Draw down its share as food disappears, without regrowing it on pickup.
 if(manual?.parcel){
  const {amount,supply}=manual.parcel;
  return amount>0&&available>0&&supply>0?Math.cbrt(amount*massPerUnit/group.mass*Math.min(1,available/supply)):0;
 }
 // Slot densities were sampled at the reference composition. Each set
 // now thins independently, without depending on the other constituent.
 const share=id==='sargassum-wrack'?referenceWeedShare:id==='seagrass-wrack'?1-referenceWeedShare:1;
 const stock=available/(share*(1-floor));
 const t=Math.min(1,Math.max(0,(stock-.68*group.wrackRank)/.32));
 const scale=t*t*(3-2*t)*Math.min(1.42,stock**.23);
 return scale<.01?0:scale;
}

// Wrack slides without rolling. Shrink every lobe and fine branch about
// the same bed contact, always starting from the unmodified source.
const wrackScratch={};
function writeWrack(a,i,load,e){
 const v=wrackPose(e,load,0,wrackScratch);
 a.propCenter.setXYZW(i,v.cx,v.cy,v.cz,v.maxRange);
 a.propAxisA.setXYZ(i,v.ax,v.ay,v.az);
 a.propAxisB.setXYZ(i,v.bx,v.by,v.bz);
 a.propAxisC.setXYZ(i,v.nx,v.ny,v.nz);
}

const propEcoGLSL = /* glsl */`
 attribute vec2 propEco;
 uniform vec4 ecoProps;
 float propFade(float maxRange,float dist,bool frond){
  return 1.-smoothstep(maxRange*(frond?.44:.70),maxRange,dist);
 }
 void applyPropEco(inout vec3 centerW, inout vec3 A, inout vec3 B, inout vec3 C, float rawC){
  if(propEco.x > 0.5 && propEco.x < 1.5){
   if(propEco.x>1.2&&propEco.x<1.3){
    float farMat=smoothstep(2.,12.,distance(cameraPosition,centerW));
    A*=mix(.76,.94,farMat); B*=mix(.61,.84,farMat); C*=mix(.45,.71,farMat);
   }
  }else if(propEco.x >= 1.5 && propEco.x < 2.5){
   float s = clamp(ecoProps.y, 0.42, 1.32);
   float oldLen = max(1e-4, length(A));
   vec3 u = A / oldLen;
   A *= s;
   centerW += u * ((s - 1.0) * oldLen * 0.55);
  }else if(propEco.x >= 2.5){
   float s = clamp(ecoProps.z, 0.45, 1.48);
   A *= s; B *= s; C *= s;
   centerW.y += (s - 1.0) * rawC * 0.35;
  }
 }`;

const propsVertex = spongeFrame + aerialVeilGLSL + benthicPoseGLSL + propEcoGLSL + coastalCovarianceFrame + shellFrameGLSL + /* glsl */`
 attribute float bedShift;attribute vec4 propCenter,propColor;
 attribute vec3 propAxisA,propAxisB,propAxisC;
 uniform vec2 viewport;
 uniform float hazeDensity;
 varying vec2 uvG;varying vec4 vBrushUV;
 varying vec2 vDustHeight;
  varying vec4 vEyeLocal;varying vec3 vRayLocal;
 varying vec3 worldPos,vFrontOffset,vBaseCol,vSurfNorm,vDomeNormal;
 varying float vFade,vSoft,vRough,vHaze,vFinish;
 #ifdef SHELL_SURFACES
  flat varying int vTimber;
  flat varying int vWrack;
  flat varying float woodBottom;
 #endif
 // Empty shells keep the animal's fitted tangent curvature as they roll.
 vec3 shellBend(mat3 axes,vec2 p){
  vec2 slope=benthicStroke.xy*p+benthicStroke.zz*p.yx;
  return normalize(axes[0])*slope.x+normalize(axes[1])*slope.y;
 }
 void main(){
  if(propCenter.w==0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float maxRange=abs(propCenter.w);
  float dist=length(cameraPosition-propCenter.xyz);
  bool frond=propEco.x==1.375;
  // Fade a shoot as one object at its root. Shrinking the long axis of
  // individual sections would separate adjacent pieces of a blade.
  bool rootedBlade=floor(benthicStroke.w)==1.&&maxRange<5.;
  #ifdef SHELL_SURFACES
   rootedBlade=rootedBlade||propColor.a>=4.;
  #endif
  float leafDist=rootedBlade?length(cameraPosition-(propCenter.xyz-benthicStroke.xyz)):dist;
  float fade=propFade(maxRange,leafDist,frond);
  if(fade<=.015){gl_Position=vec4(2.,2.,2.,1.);return;}
  vSoft=propCenter.w<0.?1.:0.;
  vec3 centerW=propCenter.xyz+vec3(0.,bedShift,0.);
  vec3 A=propAxisA,B=propAxisB,C=propAxisC;
  applyPropEco(centerW,A,B,C,length(propAxisC));
  // A fitted wall carries physical contact axes. Convert once to the
  // opaque Gaussian contour, including when the body rolls in the wash.
  bool measured=propEco.x==.125&&propEco.y>0.;
  if(measured){
   float unit=inversesqrt(${propRadiusSquared});
   A*=unit;B*=unit;C*=unit;
  }
  if(!frond&&!rootedBlade)A*=fade;
  B*=fade;C*=fade;
  vec3 tint=propColor.rgb;
  if(propEco.x>1.2&&propEco.x<1.5)tint*=1.+.16*(1.-smoothstep(.45,1.3,ecoProps.w));
  float rootY=centerW.y-benthicStroke.y;
  if(!poseBenthos(centerW,A,B,C,tint,(floor(benthicStroke.w)==1.?(propEco.x<0.?-propEco.x:ecoProps.y):(floor(benthicStroke.w)==4.?ecoProps.z:1.)))){gl_Position=vec4(2.,2.,2.,1.);return;}
  #ifdef SHELL_SURFACES
   spongeFrame(propColor.a,centerW,A,B,C);
  #endif
  vec4 v=viewMatrix*vec4(centerW,1.);
  float z=-v.z;
  float lA=length(A),lB=length(B),lC=length(C);
  float reach=1.78*(lA+lB+lC);
  vec2 focal=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  float nearDepth=projectionMatrix[3][2]/(projectionMatrix[2][2]-1.);
  mat3 M=mat3(A,B,C);
  mat3 basis=mat3(viewMatrix)*M;
  vec3 depthAxes=vec3(basis[0].z,basis[1].z,basis[2].z);
  float depthExtent=1.78*length(depthAxes);
  if(reach<=0.||z+depthExtent<=nearDepth||any(greaterThan(abs(v.xy),(z+reach)/focal+reach))){
   gl_Position=vec4(2.,2.,2.,1.);return;
  }
  #ifdef LIVE_BLADES
   float film=0.;
   if(propEco.y>0. && floor(benthicStroke.w)==1.){
    float age=fract(benthicDay*(5./365.)+fract(benthicStroke.w));
    film=propEco.y*smoothstep(.02,.26,benthicStroke.y+.10*age);
    tint=mix(tint,vec3(.32,.24,.077),film*.68);
   }
  #endif
  vBaseCol=tint;
  vRough=propColor.a>=2.?propColor.a-2.:abs(propColor.a);
  // -1 living, 0 mineral or litter, 1 porous, 2 tangled wrack.
  vFinish=propColor.a>=2.?3.:propEco.x==1.25?2.:propColor.a<0.?1.:benthicStroke.w>=1.?-1.:0.;
  if(propColor.a==3.5||propColor.a==3.75){
   vFinish=4.;vRough=propColor.a==3.75?.18:.10;
   // Rounded sections and upright filaments intercept more light than
   // the flat film on the bed. Retain the low opacity of an intact mat.
   vSoft+=max(smoothstep(.32,.8,abs(A.y)/max(.0001,lA)),smoothstep(.37,.81,lC/max(.0001,lA)));
  }
  #ifdef SHELL_SURFACES
   // Negative tags keep both forms out of the seagrass blade range.
   if(propColor.a<=-5.){vFinish=-propColor.a;vRough=vFinish>=10.?.84:vFinish>7.?.32:vFinish==6.?.78:.72;}
  #endif
  vFade=fade;
  #ifdef SHELL_SURFACES
   // Flat blades return before the ray-intersection path. Never let an
   // uninitialised wood index override their normal and pigment.
   vTimber=-1;woodBottom=0.;
   vWrack=propEco.x>.5&&propEco.x<1.5?int(propEco.y)-1:-1;
  #endif
  #ifdef LIVE_BLADES
  ${bladeVertexGLSL}
  #endif
  bool coated=benthicStroke.w<-.5||vFinish==4.;
  vec3 bedAxes=coated?benthicStroke.xyz:vec3(A.y,B.y,C.y);
  float bedGap=coated?-2.-benthicStroke.w:centerW.y-rootY;
  // A holdfast on hard substrate can be well above the sediment.
  if(floor(benthicStroke.w)==4.)bedGap+=max(0.,propEco.y);
  vec2 grainFrequency=vec2(length(propAxisA)*2.4,length(propAxisB)*7.);
  if(vFinish>=10.){
   bedGap+=bedAxes.z*(.385/.104);
   if(vFinish>10.5)bedGap+=bedAxes.x*(.46/.59/.51);
   bedAxes*=vec3(vFinish>10.5?1.66:1.,1.,.5)/vec3(.51,.51,.104);
  }
  mat3 gradients=gaussianGradientFrame(M);
  // A single tangent projection can expand without bound when the camera
  // grazes a long Gaussian. Bound the visible volume first, then intersect
  // each pixel ray in its unit covariance space.
  bool useRay=z<nearDepth+8.*depthExtent;
  #ifdef SHELL_SURFACES
   float finish=measured?propEco.y:propEco.x;
   if(finish==.25)vFinish=.25;
   if(finish==.375){
    vFinish=.75;
    woodBottom=centerW.y-sqrt(${propRadiusSquared})*length(vec3(A.y,B.y,C.y));
   }
   vTimber=propEco.y>=2.&&propEco.x>=0.&&propEco.x<.5?int(propEco.y)-2:-1;
   useRay=useRay||measured||vFinish>4.5||vTimber>=0;
  #endif
  if(useRay){
   if(abs(determinant(basis))<=max(1.e-28,1.e-7*lA*lB*lC)){
    gl_Position=vec4(2.,2.,2.,1.);return;
   }
   vec2 halfXY=1.78*sqrt(basis[0].xy*basis[0].xy+basis[1].xy*basis[1].xy+basis[2].xy*basis[2].xy);
   float frontZ=max(nearDepth,z-depthExtent),backZ=z+depthExtent;
   vec2 low=v.xy-halfXY,high=v.xy+halfXY,shift=projectionMatrix[2].xy;
   // Clip in the original ray frame, then translate the whole footprint.
   vec2 move=rasterShift(projectionMatrix*v);
   vec2 lo=max(vec2(-1.)-move,min(low/frontZ,low/backZ)*focal-shift);
   vec2 hi=min(vec2(1.)-move,max(high/frontZ,high/backZ)*focal-shift);
   if(any(greaterThanEqual(lo,hi))){gl_Position=vec4(2.,2.,2.,1.);return;}
   vec2 ndc=mix(lo,hi,position.xy*.5+.5);
   vec3 rayView=vec3((ndc+shift)/focal,-1.);
   mat3 toLocal=inverse(basis);
   vEyeLocal=vec4(toLocal*(-v.xyz),1.);
   vRayLocal=toLocal*rayView;
   worldPos=rayView*mat3(viewMatrix);
   vBrushUV=vec4(propCenter.xz*.37,grainFrequency);
   vDustHeight=(coated||vFinish<0.)?vec2(bedGap+dot(vEyeLocal.xyz,bedAxes),dot(vRayLocal,bedAxes)):vec2(2.,0.);
   vSurfNorm=coated?gradients*vEyeLocal.xyz:C/max(1.e-9,lC);
   vDomeNormal=coated?gradients*vRayLocal:vec3(0.);
   if(benthicStroke.w==.5){
    vSurfNorm+=shellBend(M,vEyeLocal.xy);
    vDomeNormal=shellBend(M,vRayLocal.xy);
    if(propEco.x<0.){vFinish=.5;vBrushUV=mantleVolume(propEco,vEyeLocal.xyz,vRayLocal,vDustHeight);}
   }
   #ifdef ISLAND_AERIAL
    vHaze=gaussianAerialVeil(dist,hazeDensity);
   #else
    vHaze=1.-exp(-dist*.00028*max(1.,hazeDensity));
   #endif
   uvG=vec2(0.);vFrontOffset=vec3(0.);
   #ifdef SHELL_SURFACES
    if(vTimber>=0){
     vSurfNorm=gradients[0];vDomeNormal=gradients[1];vFrontOffset=gradients[2];
    }else if(vFinish>4.5){
     vFrontOffset=A/lA;
     if(vFinish>7.){vSurfNorm=C/lC;vDomeNormal=vec3(0.);}
     vBrushUV=vec4(lC/lA,lC/lB,length(propAxisA)*371.,0.);
    }
   #endif
   gl_Position=vec4(ndc,0.,1.);gl_Position.xy+=move;return;
  }
  vEyeLocal=vec4(0.);vRayLocal=vec3(0.);
  vec3 px=vec3(1.,0.,v.x/z)*basis*(.5*projectionMatrix[0][0]*viewport.x/z);
  vec3 py=vec3(0.,1.,v.y/z)*basis*(.5*projectionMatrix[1][1]*viewport.y/z);
  float xx=dot(px,px)+.20,yy=dot(py,py)+.20,xy=dot(px,py);
  float a=sqrt(xx),b=xy/a;
  float minor=sqrt(max(.005,yy-b*b));
  uvG=position.xy*1.78;
  vec2 off=vec2(a*uvG.x,b*uvG.x+minor*uvG.y);
  vec3 sCoord=px*(uvG.x/a)+(py-px*(b/a))*(uvG.y/minor);
  worldPos=centerW+M*sCoord;
  vec3 front=gaussianFront(gradients,normalize(cameraPosition-centerW));
  vBrushUV=vec4(propCenter.xz*.37+sCoord.xy*grainFrequency,front.xy*grainFrequency);
  vFrontOffset=M*front;
  vec3 uHat=A/max(1e-5,lA),vHat=B/max(1e-5,lB),nHat=C/max(1e-5,lC);
  float endCurve=(1.-smoothstep(1.05,1.45,lA/max(1e-5,lB)));
  vSurfNorm=normalize(nHat+.32*(uHat*clamp(sCoord.x,-1.2,1.2)*endCurve+vHat*clamp(sCoord.y,-1.2,1.2)));
  if(benthicStroke.w==.5){
   vSurfNorm=nHat+shellBend(M,sCoord.xy);
   if(propEco.x<0.){vFinish=.5;vBrushUV=mantleVolume(propEco,sCoord,front,vDustHeight);}
  }
  // A round living axis has continuous shading across internodes.
  float living=step(1.,benthicStroke.w);
  vSurfNorm=normalize(mix(vSurfNorm,vec3(0.,1.,0.),living*.45));
  #ifdef ISLAND_AERIAL
   vHaze=gaussianAerialVeil(length(cameraPosition-worldPos),hazeDensity);
  #else
   vHaze=1.-exp(-length(cameraPosition-worldPos)*.00028*max(1.,hazeDensity));
  #endif
  // Uncoated shell walls use this pair for the third growth coordinate.
  if(vFinish!=.5)vDustHeight=(coated||vFinish<0.)?vec2(bedGap+dot(sCoord,bedAxes),dot(front,bedAxes)):vec2(2.,0.);
  // Coated wood is solid. Evaluate its rounded surface at the same point used
  // for pigment, depth and illumination. Other marks keep their authored normal.
  vDomeNormal=vec3(0.);
  if(coated){
   vSurfNorm=gradients*sCoord;vDomeNormal=gradients*front;
  }
  vec3 vViewPos=(viewMatrix*vec4(worldPos,1.)).xyz;
  vec4 clip=rasterClip(projectionMatrix*v);
  clip.xy+=off*2./viewport*clip.w;
  vec4 pointClip=projectionMatrix*vec4(vViewPos,1.);
  clip.z=pointClip.z/max(.03,pointClip.w)*clip.w;
  gl_Position=clip;
 }`;

const propsShadowVertex = spongeFrame + benthicPoseGLSL + propEcoGLSL + /* glsl */`
 attribute float bedShift;attribute vec4 propCenter,propColor;
 attribute vec3 propAxisA,propAxisB,propAxisC;
 varying vec2 vG;
 #ifdef SHORE_SHADOWS
  uniform vec3 propEye;
 #endif
 void main(){
  if(propCenter.w < 0.0 || (length(propAxisC) < 0.014 && benthicStroke.w!=.5 && propColor.a> -10. && !(propEco.x==.125&&propEco.y>0.))){
   gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
   vG = vec2(9.0);
   return;
  }
  vec3 centerW=propCenter.xyz+vec3(0.,bedShift,0.);
  vec3 A = propAxisA, B = propAxisB, C = propAxisC;
  applyPropEco(centerW, A, B, C, length(propAxisC));
  #ifdef SHORE_SHADOWS
   spongeFrame(propColor.a,centerW,A,B,C);
   // Use the viewer's range, not distance to the light's shadow camera.
   bool frond=propEco.x==1.375;
   bool rootedBlade=floor(benthicStroke.w)==1.&&propCenter.w<5.;
   #ifdef SHORE_SHADOWS
    rootedBlade=rootedBlade||propColor.a>=4.;
   #endif
   vec3 rootOffset=rootedBlade?benthicStroke.xyz:vec3(0.);
   float fade=propFade(max(.001,propCenter.w),length(propEye-propCenter.xyz+rootOffset),frond);
   if(propCenter.w==0.||fade<=.02){gl_Position=vec4(2.,2.,2.,1.);vG=vec2(9.);return;}
   if(!frond&&!rootedBlade)A*=fade;
   B*=fade;C*=fade;
  #endif
  vec3 tint=propColor.rgb;
  if(!poseBenthos(centerW,A,B,C,tint,(floor(benthicStroke.w)==1.?(propEco.x<0.?-propEco.x:ecoProps.y):(floor(benthicStroke.w)==4.?ecoProps.z:1.)))){gl_Position=vec4(2.,2.,2.,1.);vG=vec2(9.);return;}
  vec3 wPos = centerW + A * position.x + (propColor.a>=9.&&position.x>0.?C:B) * position.y;
  vG = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(wPos, 1.0);
 }`;

function makePropsGeometry(cap = 64) {
 const g = new T.InstancedBufferGeometry();
 g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
 g.setIndex([0, 1, 2, 0, 2, 3]);
 for (const [k, n] of [['bedShift',1], ['benthicStroke', 4], ['propCenter', 4], ['propAxisA', 3], ['propAxisB', 3], ['propAxisC', 3], ['propColor', 4], ['propEco', 2]]) {
  g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(cap * n), n));
 }
 g.instanceCount = 0;
 return g;
}

const movingAttributes=['propCenter','propAxisA','propAxisB','propAxisC'];

// Refresh per-shoot scale and film together as ecological time advances. Geometry,
// including root positions, stays resident for both color and shadow passes.
function refreshGrass(mesh,eco,land,sea){
 const shoots=mesh.userData.shoots;
 if(!shoots?.length||!eco?.canopyAt)return;
 const tick=Math.floor(eco.ecoHours*4);
 if(mesh.userData.grassTick===tick)return;
 mesh.userData.grassTick=tick;
 const attr=mesh.geometry.attributes.propEco;
 for(const shoot of shoots){
  canopy(shoot.root,eco,land,sea);
  for(let i=shoot.start;i<shoot.end;i++)attr.setXY(i,-shoot.root.biomass,shoot.root.film);
 }
 attr.needsUpdate=true;
}

function uploadPropRows(mesh, rows) {
 const shoots=mesh.userData.shoots=[];
 mesh.userData.grassTick=undefined;
 const g = mesh.geometry;
 g.userData.rows=rows;
 if (g.attributes.propCenter.count < rows.length) {
  const cap = 2 ** Math.ceil(Math.log2(Math.max(64, rows.length)));
  g.setAttribute('bedShift',new T.InstancedBufferAttribute(new Float32Array(cap),1));
  g.setAttribute('benthicStroke', new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('propCenter', new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('propAxisA', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('propAxisB', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('propAxisC', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('propColor', new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('propEco', new T.InstancedBufferAttribute(new Float32Array(cap*2), 2));
  delete g._maxInstanceCount;
 }
 const cAttr = g.attributes.propCenter, aAttr = g.attributes.propAxisA, bAttr = g.attributes.propAxisB, nAttr = g.attributes.propAxisC, colAttr = g.attributes.propColor, ecoAttr = g.attributes.propEco;
 for (let idx = 0; idx < rows.length; idx++) {
  const e = rows[idx];
  if(e.grassRoot&&e.benthic[3]<2){
   const last=shoots.at(-1);
   if(last?.root===e.grassRoot&&last.end===idx)last.end++;
   else shoots.push({root:e.grassRoot,start:idx,end:idx+1});
  }
  const mark=e.anchor?.frond?null:e.benthic??e.deposit??e.shellBend;
  const folded=e.polyp&&e.anchor.coral.retract>0&&e.benthic;
  g.attributes.benthicStroke.setXYZW(idx,mark?.[0]??0,mark?.[1]??0,mark?.[2]??0,folded?8:(mark?.[3]??0));
  cAttr.setXYZW(idx, e.cx, e.cy, e.cz, e.carving?0:e.maxRange);
  aAttr.setXYZ(idx, e.ax, e.ay, e.az);
  bAttr.setXYZ(idx, e.bx, e.by, e.bz);
  nAttr.setXYZ(idx, e.nx, e.ny, e.nz);
  if(e.blade>=9)joinSheet(bAttr,nAttr,idx,e,rows[idx-1]);
  const film=e.anchor?.treatment;
  const fade=film?.bleach?film.bleach*(.5+.4*film.flake):0;
  const white=film?.white??0;
  const char=e.char??0,albedo=char?1-.058*char:1;
  colAttr.setXYZW(idx, (e.r*albedo+fade*(.64-e.r))*(1-white)+.92*white, (e.g*albedo+fade*(.53-e.g))*(1-white)+.895*white, (e.b*albedo+fade*(.24-e.b))*(1-white)+.81*white, e.sponge?-9-e.sponge:e.dollar?-e.dollar:e.coquina?-7-e.coquina:e.jellyRing?3.75:e.gel?3.5:e.blade ?? (e.nacre ? 2+e.rough : e.porous ? -e.rough : e.rough));
  // .125 marks measured wall patches. The second channel then
  // supplies the surface finish instead of a join or facet index.
  if(e.etch)ecoAttr.setXY(idx,e.etch[0],e.etch[1]);
  else if(e.anchor?.walls)ecoAttr.setXY(idx,.125,e.ecoKind);
  else if(e.anchor?.wrackSurface)ecoAttr.setXY(idx,e.ecoKind||1,e.anchor.wrackSurface);
  else ecoAttr.setXY(idx,e.anchor?.timber ? .375 : (e.anchor?.footprint?.r??e.ecoKind??0),e.scratch!=null?-2-e.scratch:e.shoreStone?-1:e.holdfastHeight??0);
 }
 if (rows.length > 0) {
  for(const name of movingAttributes)g.attributes[name].clearUpdateRanges();
  g.attributes.benthicStroke.needsUpdate=true;
  cAttr.needsUpdate = aAttr.needsUpdate = bAttr.needsUpdate = nAttr.needsUpdate = colAttr.needsUpdate = ecoAttr.needsUpdate = true;
 }
 g.instanceCount = rows.length;
 mesh.visible = rows.length > 0;
}

// Top of the actual tilted ellipsoid, including its horizontal offset.
function perchTop(e){
 const part=e.movingPart,p=part?.load.pose;
 if(hasBedPose(p)){
  const v=part.rotated,pivot=part.load.parts[0].source,h=Math.hypot(v[4],v[7],v[10]);
  return {x:pivot.cx+p.dx+v[0]+(v[3]*v[4]+v[6]*v[7]+v[9]*v[10])/h,
   y:pivot.cy+p.dy+v[1]+h,z:pivot.cz+p.dz+v[2]+(v[5]*v[4]+v[8]*v[7]+v[11]*v[10])/h};
 }
 const h=Math.hypot(e.ay,e.by,e.ny)||.0001;
 return {x:e.cx+(e.ax*e.ay+e.bx*e.by+e.nx*e.ny)/h,y:e.cy+h,z:e.cz+(e.az*e.ay+e.bz*e.by+e.nz*e.ny)/h};
}
// Vertical intersection with the opaque Gaussian envelope. Projecting the three
// axes onto xz gives the footprint and the slope of its central plane.
export {propRadiusSquared};
export function perchSurface(e){
 const part=e.movingPart, pose=part?.load.pose, rolling=hasBedPose(pose);
 const v=rolling?part.rotated:null, pivot=rolling?part.load.parts[0].source:e;
 const x=rolling?pivot.cx+pose.dx+v[0]:e.cx, y=rolling?pivot.cy+pose.dy+v[1]:e.cy, z=rolling?pivot.cz+pose.dz+v[2]:e.cz;
 const ax=v?.[3]??e.ax,ay=v?.[4]??e.ay,az=v?.[5]??e.az;
 const bx=v?.[6]??e.bx,by=v?.[7]??e.by,bz=v?.[8]??e.bz;
 const cx=v?.[9]??e.nx,cy=v?.[10]??e.ny,cz=v?.[11]??e.nz;
 const xx=ax*ax+bx*bx+cx*cx,zz=az*az+bz*bz+cz*cz,xz=ax*az+bx*bz+cx*cz;
 const xy=ax*ay+bx*by+cx*cy,yz=ay*az+by*bz+cy*cz,yy=ay*ay+by*by+cy*cy;
 const det=xx*zz-xz*xz;
 if(det<1e-16||yy<1e-12)return null;
 const slopeX=(zz*xy-xz*yz)/det,slopeZ=(xx*yz-xz*xy)/det;
 const h=Math.sqrt(Math.max(0,yy-xy*slopeX-yz*slopeZ)),top=Math.sqrt(propRadiusSquared/yy);
 return unpackPerchSurface([x,y,z,xx,zz,xz,det,slopeX,slopeZ,h,xy*top,yy*top,yz*top]);
}

// A worker evaluating both feet needs the same ellipsoid, including its tilt.
export function unpackPerchSurface(shape){
 const [x,y,z,xx,zz,xz,det,slopeX,slopeZ,h,tx,ty,tz]=shape;
 return {shape,x:x+tx,y:y+ty,z:z+tz,height(px,pz,lower=false){
  const dx=px-x,dz=pz-z;
  const cap=propRadiusSquared-(zz*dx*dx-2*xz*dx*dz+xx*dz*dz)/det;
  return cap<0?-Infinity:y+slopeX*dx+slopeZ*dz+(lower?-h:h)*Math.sqrt(cap);
 }};
}
// The cut faces of a coquina block can be well below its Gaussian envelope.
// Send a point to the decision worker, just as for a dragonlet on a twig.
function stoneSeat(e,side){
 const part=e.movingPart,p=part?.load.pose;
 if(hasBedPose(p)){
  const v=part.rotated,pivot=part.load.parts[0].source;
  e={planes:e.planes,cx:pivot.cx+p.dx+v[0],cy:pivot.cy+p.dy+v[1],cz:pivot.cz+p.dz+v[2],
   ax:v[3],ay:v[4],az:v[5],bx:v[6],by:v[7],bz:v[8],nx:v[9],ny:v[10],nz:v[11]};
 }
 const surface=rockTop(e);
 const d=side*Math.min(.42,.082/Math.max(.01,Math.hypot(e.ax,e.az)));
 for(const k of [d,0]){
  const x=e.cx+k*e.ax,z=e.cz+k*e.az,y=surface.height(x,z);
  if(Number.isFinite(y))return {x,y,z};
 }
}

// Tiny residents need a clear strip of bark, not just the top of one
// ellipsoid. At a fork a second limb can cover the whole walking surface.
function barkTrack(tile,g,i,land,animal){
 const support=perchSurface(tile.ellipsoids[i]);
 if(!support)return;
 const [x,,z,xx,zz,xz]=support.shape;
 const theta=.5*Math.atan2(2*xz,xx-zz);
 const radius=Math.sqrt((xx+zz+Math.hypot(xx-zz,2*xz))*.5);
 const dx=radius*Math.cos(theta),dz=radius*Math.sin(theta);
 const neighbors=g.indices.filter(j=>j!==i&&tile.ellipsoids[j].maxRange>=0)
  .map(j=>perchSurface(tile.ellipsoids[j])).filter(Boolean);
 const step=.1;
 let run=0,best=0,end=0;
 for(let j=-10;j<=10;j++){
  const px=x+j*step*dx,pz=z+j*step*dz,y=support.height(px,pz);
  if(y>land.height(px,pz)+.011&&y>land.climate.seaLevelOffset+.013&&
     neighbors.every(p=>p.height(px,pz)<y-.004))run++;
  else run=0;
  if(run>best){best=run;end=j;}
 }
 if((best-1)*step*radius<animal.len*1.4)return;
 const center=step*(end-.5*(best-1)),span=Math.min(.27/radius,step*(best-1)*.42);
 return {center,span};
}

export function chooseCoastalSupport(tile,a,land){
 const gull=a.speciesId==='laughing-gull',crab=a.speciesId==='ghost-crab';
 const timber=a.speciesId==='pink-thread'||a.speciesId==='petal-mite';
 const x=a.roostX??a.burrowX??a.perchX,z=a.roostZ??a.burrowZ??a.perchZ;
 let best=null,score=gull?14:crab?4:a.speciesId==='dragonlet'?1.4:timber?14:8;
 for(const g of tile.groups??[]){
  const it=tile.items[g.itemIndices[0]];
  if(!it||!['driftwood','coquina-rock'].includes(it.materialId)||timber&&it.materialId!=='driftwood')continue;
  for(const i of g.indices){
   const e=tile.ellipsoids[i],radius=Math.hypot(e.bx,e.by,e.bz);
   if(e.maxRange<0||radius<(timber?.012:gull?.048:crab?.025:a.speciesId==='violet-lookout'?.022:.006)||Math.abs(e.ay)>.60*Math.hypot(e.ax,e.az))continue;
   const p=perchTop(e),d=Math.hypot(p.x-x,p.z-z);
   if(d>=score||p.y<Math.max(land.height(p.x,p.z)+.015,(land.climate?.seaLevelOffset??0)+.04))continue;
   const track=timber?barkTrack(tile,g,i,land,a):null;
   if(timber&&!track)continue;
   best={...p,i,radius,material:it.materialId,...(track?{track}:{})};score=d;
  }
 }
 return best;
}

export class CoastalPropsView {
 constructor(view, lighting) {
  this.view=view;
  this.contact=new CoastalGroundContact();this.contactStamp=0;
  const g = makePropsGeometry(64);
  const softG = makePropsGeometry(32);
  this.uniforms = {
   ...wetlandSurfaceUniforms(),
   ...view.uniforms,
   benthicFeeding:{value:new T.Vector2(0,1)},benthicDay:{value:155},benthicDatum:{value:0},benthicHeading:{value:new T.Vector2()},
   benthicWaveA:{value:new T.Vector4()},benthicWaveB:{value:new T.Vector4()},
   ecoProps: {value: new T.Vector4(1, 1, 1, 1)},
   hazeDensity: view.uniforms.hazeDensity ?? {value: 1},
   sunDirection: view.uniforms.sunDirection,
   sunColor: view.uniforms.sunColor,
   hazeColor: view.uniforms.hazeColor
  };
  if(view.islandShore){
   this.uniforms.timberJoins=new TimberJoins();
   this.wrackSurfaces=new WrackSurfaces(this.uniforms);
  }
  this.uniforms.rootDustAmount={value:1};
  this.uniforms.rootSandColor=view.groundMaterial?.uniforms?.color??{value:new T.Color(0xe8dec8)};
  const makeFrag = (isOpaque) => lighting + (view.spectralOptics?studioSpectralGLSL:'') + reflectedSurfaceClip + coastalBrush + shellGrainGLSL + coastalDustGLSL + (isOpaque&&view.islandShore?dollarGLSL+coquinaGLSL+spongeGLSL+timberSurfaceGLSL(propRadiusSquared):'') + `
   uniform vec2 viewport;
   uniform mat4 projectionMatrix;
   uniform vec3 hazeColor;
   varying vec2 uvG;varying vec4 vBrushUV;
   uniform float benthicDatum,rootDustAmount;uniform vec3 rootSandColor;
   varying vec2 vDustHeight;
  varying vec4 vEyeLocal;varying vec3 vRayLocal;
   varying vec3 worldPos,vFrontOffset,vBaseCol,vSurfNorm,vDomeNormal;
   varying float vFade,vSoft,vRough,vHaze,vFinish;
   #ifdef SHELL_SURFACES
    flat varying int vWrack;
    uniform vec4 wrackTint[2];
    uniform vec2 wrackMetal;
   #endif
   void main(){
    if(vFade<=.02)discard;

    bool closeView=vEyeLocal.w>.5;
    float r2=dot(uvG,uvG),along=0.,rayLength=1.;
    vec3 toEye=vec3(0.),closest=vec3(0.);
    #ifdef LIVE_BLADES
    ${bladeFragmentGLSL}
    #endif
    if(closeView){
     rayLength=length(vRayLocal);
     toEye=-vRayLocal/rayLength;
     along=dot(toEye,vEyeLocal.xyz);
     closest=vEyeLocal.xyz-toEye*along;
     r2=dot(closest,closest);
    }
    if(r2>3.1684)discard;
    float surfaceDepth=sqrt(max(0.,${isOpaque ? `${propRadiusSquared}-r2` : '1.-r2/3.1684'}));
    float rough=vRough,metal=0.;
    vec2 grainOrigin=vBrushUV.xy;
    #ifdef SHELL_SURFACES
     vec2 patina=vec2(0.);
     vec3 shellPigment=vBaseCol,shellNormal=vec3(0.);
     vec3 grain=vec3(0.,1.,rough);
     if(vTimber>=0){
      vec3 grad;
      int addr=int(woodData(vTimber).y);
      if(addr>0)grainOrigin=woodData(addr-1).yz;
      bool joined=timberSurface(closest,toEye,r2,surfaceDepth,shellPigment,grad,grain,patina);
      if(joined)r2=min(r2,1.);
      else{
       grad=closest+toEye*surfaceDepth;
       patina=woodHistory(addr,grad);
      }
      shellNormal=normalize(mat3(vSurfNorm,vDomeNormal,vFrontOffset)*grad);
      rough=grain.z;
     }else if(vFinish>=10.){
      spongeSurface(closest,toEye,vFrontOffset,vSurfNorm,vBrushUV.xy,vFinish>10.5,surfaceDepth,shellPigment,shellNormal);
      r2=min(r2,1.);
     }else if(vFinish>7.){
      coquinaValve(closest,toEye,vFrontOffset,cross(vSurfNorm,vFrontOffset),vBrushUV.xy,
                   vFinish-7.,true,surfaceDepth,shellPigment,shellNormal);
      r2=min(r2,1.);
     }else if(vFinish>4.5){
      keyholeDollar(closest,toEye,vFrontOffset,vSurfNorm,vBrushUV.xyz,vFinish-5.,surfaceDepth,shellPigment,shellNormal);
     }
    #endif
    vec2 grainOffset=closeView?(closest.xy+surfaceDepth*toEye.xy):vec2(surfaceDepth);
    float mark=coastalMark(grainOrigin+grainOffset*vBrushUV.zw),brush=mix(.18,.88,smoothstep(.25,.85,rough));
    #ifdef SHELL_SURFACES
     if(vTimber>=0)mark=grain.x+grain.y*mark;
    #endif
    vec2 raftUV=grainOrigin+grainOffset*vBrushUV.zw;
    if(vFinish==2.){
     // Cross the two brush directions so lobes read as a loose tangle.
     raftUV*=vec2(1.8,.62);
     mark=coastalMark(raftUV)*.74+coastalMark(raftUV.yx*1.37)*.56;
     float gaps=coastalMark(raftUV*.21+mark*.011);
     r2=r2*1.24+smoothstep(.03,.48,-gaps-.34*mark)*1.92;
    }
    r2/=1.+mark*.46*brush*brush;
    float w=exp(-.5*r2*(1.+.45*r2));
    ${isOpaque
     ? `if(vSoft>.5)discard;float aa=clamp(fwidth(w),.004,.04);if(w<.22-aa*.35)discard;`
     : `if(vSoft<.5)discard;float fadeAlpha=smoothstep(.02,.35,vFade);float alpha=exp(-.75*r2)*.22*fadeAlpha;if(alpha<.02)discard;`}
    ${!isOpaque&&view.islandShore?`if(vFinish==4.){
     // Irregular hydrated margins, stable in the local material frame.
     vec2 uv=closeView?closest.xy:uvG;
     float rim=coastalMark(vBrushUV.xy+uv*.036);
     r2*=1.+.37*rim+.17*coastalMark(vBrushUV.yx+uv*.092+rim*.012);
     if(r2>1.)discard;
     surfaceDepth=sqrt(max(0.,1.-r2));
    }`:''}
    float hit=closeView?(along-surfaceDepth)/rayLength:surfaceDepth;
    vec3 surface=closeView?cameraPosition+hit*worldPos:worldPos+hit*vFrontOffset;
    if(clipWaves&&belowReflector(surface))discard;
    vec4 dclip=projectionMatrix*viewMatrix*vec4(surface,1.);
    if(dclip.w<=0.||abs(dclip.z)>dclip.w)discard;
    gl_FragDepth=.5+.5*dclip.z/dclip.w;
    float gap=vFinish==.5?2.:vDustHeight.x+hit*vDustHeight.y;
    if(surface.y<benthicDatum && gap<1. && vFinish>=0.){
     mark=coastalMark(surface.xz*.83+surface.y*vec2(.47,-.42));
     brush=.70;
    }
    vec3 painted=coastalDye(vBaseCol,mark,brush);
    #ifdef LIVE_BLADES
     if(vFinish==-7.){
      vec2 uv=vec2(vBrushUV.x*1.8,uvG.y*.46);
      float cells=coastalMark(uv*2.6)+.5*coastalMark(uv*6.8);
      painted*=vec3(.91,1.,.87)+vec3(.33,.26,.21)*cells;
     }
     if(vFinish<-2. && vFinish>-3.){
      float rib=1.-smoothstep(.025,.072+fwidth(uvG.y),abs(uvG.y));
      painted=mix(painted,vec3(.28,.42,.109),.68*rib);
     }
     if(vFinish<=-2. && vBrushUV.w>0.){
      // Scatter small colonies in leaf space so they move with the blade.
      // Filter to the average film tint as individual flecks go subpixel.
      vec2 blade=vec2(uvG.x*vBrushUV.z,uvG.y);
      vec2 cells=blade*1.9+fract(vBrushUV.xy*13.);
      vec3 seed=fract((floor(cells).xyx+vBrushUV.xyx)*vec3(.1031,.11369,.13787));
      seed+=dot(seed,seed.yzx+19.19);
      vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
      vec2 offset=fract(cells)-.5+.53*(rnd.xy-.5);
      float aa=clamp(length(fwidth(cells))*.45,.035,.38);
      float radius=.06+.28*rnd.z;
      float spots=1.-smoothstep(radius-aa,radius+aa,length(offset));
      float mask=mix(spots,.14,smoothstep(.12,.35,aa));
      painted=mix(painted,vec3(.63,.52,.27),mask*min(1.,1.8*vBrushUV.w));
     }
    #endif
    // Stationary encrusting lobes share one field across their overlap.
    if(vFinish==2.){
     float tangle=coastalMark(raftUV.yx*4.6+mark*.024);
     painted*=clamp(.86+1.35*mark+1.85*tangle,.19,2.7);
     painted+=vec3(.22,.143,.03)*smoothstep(.32,.74,tangle+.42*mark);
    }
    #ifdef SHELL_SURFACES
     if(vFinish>=10.||vTimber>=0)painted=coastalDye(shellPigment,mark,brush);
    #endif
    if(vFinish==1.||vFinish>=10.){
     vec3 q=surface*${view.sketchWildlife&&view.islandShore?'145.':'65.'};
     q+=.46*sin(q.zxy*.84+sin(q.yzx*.64));
     vec3 rnd=fract(floor(q)*.1031);
     rnd+=dot(rnd,rnd.yzx+33.33);
     rnd=fract((rnd.xxy+rnd.yzz)*rnd.zyx);
     vec3 delta=fract(q)-.5+.26*(rnd-.5);
     float aa=clamp(length(fwidth(q))*.28,.02,.38);
     ${view.sketchWildlife&&view.islandShore?`
     float radius=.115+.165*rnd.y;
     float pore=1.-smoothstep(radius-aa,radius+aa,length(delta));
     painted*=clamp(.98+.31*mark-.56*pore,.28,1.2);`:`
     float pore=1.-smoothstep(.29-aa,.29+aa,length(delta));
     painted*=1.-.86*pore;`}
    }
    #ifdef SHELL_SURFACES
    if(vFinish==.25){
     // Split leaf fibres follow the long axis of each sheaf. The grain
     // atlas mipmaps filter these fine strands away at a distance.
     vec2 fibre=raftUV*vec2(.28,4.5);
     fibre.y+=.045*coastalMark(fibre*.28);
     float blades=coastalMark(fibre)+.46*coastalMark(fibre*vec2(1.65,2.1));
     painted*=clamp(1.+.62*blades,.47,1.34);
    }
    if(vFinish==.75){
     // Axial checking in the local fibre frame. A thin, darker meniscus
     // follows the incident wave. Capillary rise softens the tide mark.
     vec2 fibre=raftUV*vec2(.43,2.83);
     fibre.y+=.025*coastalMark(fibre*.23);
     float fissure=coastalMark(fibre)+.34*coastalMark(fibre*vec2(.39,4.1));
     float level=benthicDatum;
     if(abs(surface.y-level)<1.2)level=surfaceHeight(surface.xz,.05);
     float groove=smoothstep(.14,.77,-fissure);
     float soaked=max(woodWetness(surface.y,level,groove),sqrt(clamp(patina.x,0.,1.)));
     // The same mass of extractives gives a higher optical depth in
     // checks. Dry stain absorbs light without the gloss of a water film.
     float stain=patina.y*(.82+.78*groove-.27*fissure);
     painted*=exp(-vec3(1.72,2.10,2.42)*stain);
     painted*=clamp(1.+.64*fissure-.41*smoothstep(.39,.77,-fissure),.23,1.52);
     painted*=mix(vec3(1.),vec3(.28,.24,.22),soaked);
     // In a wet check, some diffuse rays hit the opposite wall again
     // before escaping. Keep the specular return of the surface film.
     painted*=mix(vec3(1.),min(painted,vec3(1.)),groove*soaked);
     rough=mix(rough,.31,soaked);
    }
    #endif
    if(gap<1. && surface.y<benthicDatum && vFinish==0.){
     vec2 mineral=surface.xz+surface.y*vec2(-.67,.87);
     float fleck=coastalMark(mineral*3.7+mark*.012);
     painted*=.78+.38*mark+.36*fleck;
    }
    vec3 normal=normalize(vSurfNorm+vDomeNormal*hit);
    if(vFinish==.5)painted=mantlePigment(vec3(vBrushUV.xy+hit*vBrushUV.zw,vDustHeight.x+hit*vDustHeight.y),vBaseCol,surface,normal);
    #ifdef SHELL_SURFACES
     if(vTimber>=0)normal=shellNormal;
     else if(vFinish>4.5){if(vFinish<10.)painted=shellPigment;normal=shellNormal;}
    #endif
    #ifdef SHELL_SURFACES
     if(vWrack>=0){
      vec4 sampleTint=wrackTint[vWrack];
      painted*=sampleTint.rgb;
      rough=clamp(rough+sampleTint.a,0.,1.);
      metal=wrackMetal[vWrack];
     }
    #endif
    float dust=filteredSandDust(gap,.5*fwidth(gap),mark)*smoothstep(.025,.38,surface.y-benthicDatum);
    // Sediment gathers against the bed and catches on upper ledges. Keep
    // the coating thin on flexible shoots and preserve sponge openings.
    float wet=1.-smoothstep(-.18,.03,surface.y-benthicDatum);
    float up=smoothstep(.22,.94,normal.y);
    float skirt=1.-smoothstep(.004,.115+.045*mark,gap);
    float cap=up*(1.-smoothstep(.06,.36,gap));
    float silt=vFinish<0.? .16*skirt : (.43*skirt+.19*cap)*(vFinish>.5?.58:1.);
    dust=rootDustAmount*clamp(dust+wet*silt*clamp(.92+.75*mark,.25,1.4),0.,1.);
    painted=mix(painted,coastalDye(rootSandColor,mark,.38),dust*.87);
    vec4 material=vec4(mix(rough,.91,dust),metal*(1.-dust),1.,0.);
    vec3 radiance=dot(vDomeNormal,vDomeNormal)>0.
     ?shadeOriented(painted,normal,surface,material,sampleSunShadow(surface,normal),0.)
     :shade(painted,normal,surface,material);
    ${view.spectralOptics?'if(vFinish==3.){vec3 coated=coatSurface(radiance,vec2(3.,.98),surface,surface,normal,vec3(1.,0.,0.),sampleSunShadow(surface,normal));radiance=mix(radiance,coated,1.-dust);}':''}
    #ifdef COASTAL_FOCUS
    float footprint=length(fwidth(surface));
    if(!clipWaves && surface.y<benthicDatum+1.){
     float focus=suspendedSunlight(surface,footprint,sunDirection);
     radiance+=painted*sunColor*max(-.58,focus*1.24)*max(0.,dot(normal,normalize(sunDirection)))*sampleSunShadow(surface,normal);
    }
    #endif
    ${!isOpaque&&view.islandShore?`if(vFinish==4.){
     // Approximate the optical path through the projected ellipsoid.
     // Beer attenuation plus a broad transmitted lobe and a wet skin.
     vec3 eye=normalize(cameraPosition-surface);
     float fresnel=.031+.78*pow(1.-clamp(dot(eye,normal),0.,1.),4.);
     float path=surfaceDepth*(.96+.1*mark);
     float scatter=1.-exp(-1.1*path);
     float direct=sampleSunShadow(surface,normal);
     float forward=pow(max(0.,dot(-eye,sunDirection)),3.);
     vec3 irradiance=env(normal,1.)+.55*env(-normal,1.)+direct*sunColor*(.14+.38*forward);
     vec3 body=vBaseCol*irradiance*(.55+.53*scatter);
     vec3 reflected=reflect(-eye,normal);
     float sky=smoothstep(-.2,.6,reflected.y);
     vec3 skin=env(reflected,0.)*(1.+1.1*sky)+direct*sunColor*pow(max(0.,dot(reflected,sunDirection)),82.)*9.;
     // Broad reflected sky and forward-scattered edge through the gel.
     skin+=env(vec3(0.,1.,0.),1.)*(.26+.83*sky);
     // Skylight transmitted through the back of the wet folds.
     body+=vBaseCol*sky*.15*min(vec3(1.),sunColor+env(vec3(0.,1.,0.),1.));
     radiance=mix(body,skin,.048+.82*fresnel)+radiance*.19;
     // A single translucent film is thin. Overlapping folds build up
     // optical depth while letting the grains and wrack beneath show through.
     // A few entrained air pockets catch light inside a wet fold.
     vec2 cells=(vBrushUV.xy+(closeView?(closest.xy+surfaceDepth*toEye.xy)*vBrushUV.zw:surfaceDepth*vBrushUV.zw))*vec2(18.,7.);
     vec3 seed=fract(floor(cells).xyx*vec3(.1031,.103,.0973));
     seed+=dot(seed,seed.yzx+33.33);
     vec3 pocket=fract((seed.xxy+seed.yzz)*seed.zyx);
     vec2 q=fract(cells)-.5+.65*(pocket.xy-.5);
     float aa=max(.014,length(fwidth(cells))*.44);
     float rim=abs(length(q)-.109*pocket.z);
     float glint=(1.-smoothstep(.009,.017+aa,rim))*(1.-smoothstep(.07,.25,aa))*smoothstep(.75,.98,pocket.z);
     radiance+=glint*(.4+2.4*smoothstep(-.06,.04,q.y))*env(vec3(0.,1.,0.),1.);
     alpha=clamp(.23*scatter+.25*fresnel+.19*glint,.015,.42)*smoothstep(.0,.24,path)*fadeAlpha;
     float lifted=clamp(vSoft-1.,0.,1.);
     alpha=min(.49,alpha*(1.+1.14*lifted));
     radiance+=lifted*(.18*skin+.14*vBaseCol*irradiance);
     if(vRough>.14){
      vec2 uv=closeView?closest.xy+surfaceDepth*toEye.xy:uvG;
      float ring=1.-smoothstep(.115,.245,abs(length(uv)-.67));
      alpha=min(.62,alpha*2.45)*ring*(1.-smoothstep(.3,.7,uv.x));
     }
    }`:''}
    vec3 lit=mix(radiance,hazeColor,vHaze);
    gl_FragColor=vec4(lit,${isOpaque ? '1.0' : 'alpha'});
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`;
  const mat = new T.ShaderMaterial({
   uniforms: this.uniforms,
   transparent: false,
   depthWrite: true,
   side: T.DoubleSide,
   defines: {...(view.beachDetail?{ISLAND_AERIAL:1}:{}),...(view.spectralOptics?{LIVE_BLADES:1}:{}),...(view.islandShore?{SHELL_SURFACES:1}:{})},
   vertexShader: projectionGLSL(this.uniforms)+propsVertex,
   fragmentShader: makeFrag(true)
  });
  this.softMaterial = new T.ShaderMaterial({
   uniforms: this.uniforms,
   transparent: true,
   depthWrite: false,
   side: T.DoubleSide,
   defines: {...(view.beachDetail?{ISLAND_AERIAL:1}:{}),...(view.spectralOptics?{LIVE_BLADES:1}:{})},
   vertexShader: projectionGLSL(this.uniforms)+propsVertex,
   fragmentShader: makeFrag(false)
  });
  if(view.islandShore)this.uniforms.propEye={value:new T.Vector3()};
  this.shadowMaterial = new T.ShaderMaterial({
   defines:view.islandShore?{SHORE_SHADOWS:1}:{},
   uniforms: this.uniforms,
   colorWrite: false,
   depthWrite: true,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader: propsShadowVertex,
   fragmentShader: 'varying vec2 vG; void main(){ if(dot(vG,vG) > 1.35) discard; gl_FragColor = vec4(0.0); }',
  });
  this.renderMat = mat;
  this.mesh = new T.Mesh(g, mat);
  this.mesh.frustumCulled = false;
  this.mesh.visible = false;
  view.scene.add(this.mesh);
  if(view.islandShore)this.carvings=new CarvedBoundaries(this.mesh,this.uniforms,lighting);
  this.softMesh = new T.Mesh(softG, this.softMaterial);
  this.softMesh.frustumCulled = false;
  this.softMesh.visible = false;
  this.softMesh.renderOrder = 1;
  view.scene.add(this.softMesh);
  this.frustum = new T.Frustum();
  this.vp = new T.Matrix4();
  this.bounds = new T.Box3();
  this.tiles = new Map();
  this.distantShelves = new Map();
  this.visibleItems = [];
  this.lastSeed = undefined;
  this.lastCamWorld = new T.Matrix4();
  this.lastCamProj = new T.Matrix4();
  this.camDir = new T.Vector3();
  this.movingRows=[];this.gelRows=[];
  this.poseStamp=0;
  this.dynamicGroups = new Map();
  this.settledEdits = new SettledEdits();
  this.cuts=new Map();this.lastStranding=0;
  this.lastCasing={shell:0,exuvia:0,carapace:0};
  this._lastSandVersion = 0;
 }

 strandView(land,origin,kind){
  const tx=Math.floor(origin[0]/REED_TILE),tz=Math.floor(origin[2]/REED_TILE);
  const survey=kind==='coquina-flat'||kind==='coquina-high';
  const rock=kind==='coquina'||survey,wood=kind==='timber',gel=gels[kind];
  let best,matNormal,score=-Infinity;
  for(let r=0;r<=(survey?28:rock?18:gel?10:6)&&(!best||rock&&score<0||gel&&score<.12);r++)for(let j=tz-r;j<=tz+r;j++)for(let i=tx-r;i<=tx+r;i++){
   if(Math.max(Math.abs(i-tx),Math.abs(j-tz))!==r)continue;
   if(rock&&!shelfRandom(land,i,j))continue;
   const x=(i+.5)*REED_TILE,z=(j+.5)*REED_TILE;
   if(Math.abs(land.shoreDistance(x,z)-8)>27)continue;
   const key=i+','+j;
   const tile=this.tiles.get(key)??(gel&&this.cuts.has(key)?this._loadTile(key,land,this.view.sand):
    coastalPropsForTile(land,i,j,this.crownsForTile,this.view.spectralOptics,true,this.view.sketchWildlife));
   for(const g of tile.groups){
    if(!(gel?g.grain?.gel===kind&&g.matCenter&&presentLayer(g,this.ecology,this.view.sea?.stones):rock?g.outcrop:wood?g.timber&&g.indices.length>3:g.wrackBank&&wrackSize(g,this.ecology)>.4))continue;
    if(survey){
     const p=g.platform;
     if(!p||(kind==='coquina-high'?p.strength<.55:p.strength>.16||g.baseH<.025))continue;
     const d=p.length*.89;
     return {position:[p.x+d*(.34*INLAND_DIR_X+.96*ALONG_DIR_X),p.y+d*.47,p.z+d*(.34*INLAND_DIR_Z+.96*ALONG_DIR_Z)],target:[p.x,p.y,p.z]};
    }
    const it=tile.items[g.itemIndices[0]];
    const s=gel?it.y-(this.view.sea?.seaLevel??0):rock?it.y-(this.view.sea?.seaLevel??land.climate?.seaLevelOffset??0)-.15:it.r+g.indices.length*.025;
    if(s>score){
     best=it;score=s;
     if(gel){
      matNormal=g.matNormal;
      const b=this.view.sea?.stones?.body(g);
      if(b&&Number.isFinite(b.floor))best={x:b.px,y:b.floor+b.lift+.5*b.thickness,z:b.pz};
      else{
       // Both the preview and the first physics tick seat the patch on
       // today's sand, which can be well above the original strand.
       best={x:g.x,z:g.z,y:it.y-g.baseH+bedloadHeight(land,this.view.sand,g.x,g.z)};
      }
     }
    }
   }
  }
  if(!best)return;
  const {x,y,z}=best,d=gel?(kind==='shell-glue'?.32:.47):rock?3.6:wood?Math.max(1.35,2.1*best.r):1.25;
  if(gel)return {position:[x+d*.8*Math.cos(matNormal),y+d*.98,z+d*.8*Math.sin(matNormal)],target:[x,y,z]};
  return {position:[x+d*INLAND_DIR_X,y+d*.71,z+d*INLAND_DIR_Z],target:[x,y,z]};
 }

 washView(land,origin){
  const tx=Math.floor(origin[0]/REED_TILE),tz=Math.floor(origin[2]/REED_TILE);
  const datum=land.climate?.seaLevelOffset??0;
  let best,cost=Infinity;
  for(let radius=0;radius<=3&&!best;radius++)for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dz))!==radius)continue;
   const tile=this.tiles.get((tx+dx)+','+(tz+dz))??coastalPropsForTile(land,tx+dx,tz+dz,this.crownsForTile,this.view?.spectralOptics,!!this.view?.islandShore);
   for(const g of tile.groups??[]){
    if(!g.grain||!g.indices.length||Math.abs(g.baseH-datum)>.19)continue;
    const score=Math.abs(g.baseH-datum+.035)+.001*Math.hypot(g.x-origin[0],g.z-origin[2])+.012/g.indices.length;
    if(score<cost){cost=score;best=g;}
   }
  }
  if(!best)return;
  const travel=grainTravel(best,this.view.sea,land,this.view.activePhysics?.sandTerrain??this.view.sand);
  const body=this.view.sea?.stones?.body(best);
  const x=body?.px??best.x+best.grain.ux*travel,z=body?.pz??best.z+best.grain.uz*travel,y=land.height(x,z);
  return {target:[x,y+.01,z],position:[x+2.1*INLAND_DIR_X+.7*ALONG_DIR_X,y+.53,z+2.1*INLAND_DIR_Z+.7*ALONG_DIR_Z]};
 }

 offshoreView(land,origin,stone){
  const tx=Math.floor(origin[0]/REED_TILE),tz=Math.floor(origin[2]/REED_TILE);
  for(let r=0;r<=(stone?48:10);r++)for(let i=tx-r;i<=tx+r;i++)for(let j=tz-r;j<=tz+r;j++){
   if(Math.max(Math.abs(i-tx),Math.abs(j-tz))!==r)continue;
   if(stone){
    const sites=court(land,i,j,REED_TILE);
    if(!sites||sites.length<3&&r<30)continue;
    const {x,z,y,h,width}=sites[0],a=bearing(sites,sites[0])+.32;
    const distance=width*2.78;
    return {target:[x,y+h-.78-.67*width,z],
     position:[x+distance*Math.cos(a),Math.min(-.82,y+h-.78-1.03*width),z+distance*Math.sin(a)]};
   }
   const lot=antlerBed(land,i,j,REED_TILE);
   if(!lot||lot.site.h+lot.site.y<(r<5?.89:.26))continue;
   const {x,y,z,h,a}=lot.site,d=Math.max(1.25,1.24*h);
   return {target:[x,y+.78*h,z],position:[x-d*Math.sin(a),1.18,z+d*Math.cos(a)]};
  }
 }
 coralView(land,origin,lamp,bank=false){
  const tx=Math.floor(origin[0]/REED_TILE),tz=Math.floor(origin[2]/REED_TILE);
  const bed=land.depositionHabitat??land;
  // Search only the perimeter of each ring. Rare finds can be several
  // inlets away. Only materialize actual candidates in the scene.
  const limit=lamp&&bed.coastVersion===1?256:15;
  for(let ring=0;ring<=limit;ring++)for(let dx=-ring;dx<=ring;dx++)
   for(let dz=-ring;dz<=ring;dz+=Math.abs(dx)===ring?1:2*ring){
   const i=tx+dx,j=tz+dz;
   const site=coralSite(bed,i*REED_TILE,j*REED_TILE,REED_TILE,coralRandom(bed,i,j,lamp),lamp);
   if(!site||lamp&&bank!==site.bank)continue;
   const tile=this._loadTile(i+','+j,land,this.view?.activePhysics?.sandTerrain);
   const g=tile.groups.find(g=>g.coral?.lamp===lamp&&(lamp?g.coral.colony.bank===bank:g.coral.attached));
   if(!g)continue;
   const {x,y,z,viewAngle:a}=g.coral.colony;
   // Frame the actual fans. The longest cutting can extend well above
   // the nominal stock size when the first fork sits low on its parent.
   let h=g.coral.colony.h;
   if(g.footprint)for(const id of g.coral.colony.arms)for(const k of tile.groups[id].indices){
    const e=tile.ellipsoids[k];
    h=Math.max(h,e.cy-y+Math.sqrt(propRadiusSquared)*Math.hypot(e.ay,e.by,e.ny));
   }
   const cx=x+(g.manual?.dx??0),cy=y+(g.manual?.dy??0)+.5*h,cz=z+(g.manual?.dz??0);
   const range=h*(lamp?2.14:1.84);
   return {target:[cx,cy-(lamp?.067:0)*h,cz],position:[cx+range*Math.cos(a),cy+(lamp?.5:.24)*h,cz+range*Math.sin(a)]};
  }
 }
 habitatView(land, origin, key){
  if(key==='star-grass'){
   const it=findShoot(land,origin,key,(k,cell)=>this.tiles.get(k)?.liftedRoots?.has(cell)||
    this.cuts.get(k)?.some(e=>e.rhizome?.cell===cell));
   if(!it)return;
   const {x,y,z}=it;
   return {position:[x+.048,y+.103,z+.056],target:[x,y,z]};
  }
  const tx=Math.floor(origin[0]/REED_TILE),tz=Math.floor(origin[2]/REED_TILE);
  const bleached=key==='sand-dollar',dollar=bleached||key==='live-sand-dollar';
  const shoal=key==='shoal'||key==='widgeon-grass',meadow=key==='meadow',nacre=key==='nacre';
  const wanted=dollar||key==='live-sea-star'||key==='widgeon-grass'?key:shoal?'shoal-grass':nacre?'pen-nacre':meadow?'seagrass-bed':'sea-whip';
  const sea=land.climate?.seaLevelOffset??0;
  let best,site,score=-Infinity;
  for(let ring=0;ring<=3&&!best;ring++)for(let dz=-ring;dz<=ring;dz++)for(let dx=-ring;dx<=ring;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dz))!==ring)continue;
   const tileKey=(tx+dx)+','+(tz+dz),loaded=this.tiles.get(tileKey);
   const tile=loaded??coastalPropsForTile(land,tx+dx,tz+dz,this.crownsForTile,this.view?.spectralOptics,!!this.view?.islandShore,this.view?.sketchWildlife);
   if(!loaded&&this.view?.islandShore)this._travelBed(tile,tileKey,land,this.view.physics?.sandTerrain);
   for(const it of tile.items){
    if(it.materialId!==wanted||!originPresent(it.anchor,this.ecology)||it.stage==='recruit')continue;
    if(bleached?it.y-sea<.16:sea-it.y<.41)continue;
    if(dollar&&it.anchor.manual)continue;
    const quality=it.r-.001*Math.hypot(it.x-origin[0],it.z-origin[2]);
    if(quality>score){score=quality;best=it;site=tileKey;}
   }
  }
  if(!best)return;
  const {x,y,z}=best,angle=best.viewAngle??.65;
  // Survey tiles can be temporary. The live group retains its address
  // when it is first loaded and when carried by either hand.
  let subject=this.tiles.has(site)?best.anchor:null;
  const track=(key==='live-sea-star'||key==='live-sand-dollar')?()=>{
   const tile=this.tiles.get(site);
   if(!tile)return subject?undefined:best;
   subject??=tile.groups[best.anchor.id];
   if(subject?.origin!==key||subject.originRank!==best.anchor.originRank||
      tile.groups[subject.id]!==subject||!originPresent(subject,this.ecology))return;
   const item=tile.items[subject.itemIndices[0]];
   if(item)return {x:item.x,y:item.y+(subject.shift??0),z:item.z};
  }:undefined;
  if(dollar){
   // Find a naturally occupied patch, including any travel since stranding.
   const g=best.anchor,water=this.view.sea,sand=this.view.activePhysics?.sandTerrain??this.view.sand;
   const body=bleached&&water?.stones?.body(g);
   const slide=bleached&&!body?grainTravel(g,water,land,sand):0;
   const cx=body?body.px:x+slide*(g.grain?.ux??0),cz=body?body.pz:z+slide*(g.grain?.uz??0);
   const cy=bedloadHeight(land,sand,cx,cz)+y-g.baseH+(body?.lift||0);
   const reach=best.r*1.35;
   return {track,sample:true,position:[cx+reach*Math.cos(angle),cy+best.r*2.95,cz+reach*Math.sin(angle)],target:[cx,cy,cz]};
  }
  const distance=key==='live-sea-star'?best.r*2.72:shoal?.32:nacre?.27:meadow?(this.view?.spectralOptics?.62:.92):
   Math.max(.46,best.r*(this.view?.spectralOptics?3.45:4.5));
  const px=x+distance*Math.cos(angle),pz=z+distance*Math.sin(angle);
  const py=Math.max(land.height(px,pz)+.09,Math.min(sea-.18,y+distance*(key==='live-sea-star'?1.26:nacre?.83:.43)));
  return {track,position:[px,py,pz],target:[x,y+(shoal?-.045:nacre||key==='live-sea-star'?0:meadow?.025:.04),z]};
 }

 // Sample physical grain positions regardless of which tiles the renderer drew.
 movingGrainNear(a,land,sea,time){
  if(!sea||Math.abs(a.y-(a.bedY??a.y))>1.15||Math.abs((a.bedY??a.y)-sea.seaLevel)>1.35)return null;
  const range=1.2,pad=range+MAX_SWASH_TRAVEL;
  const sand=this.view.activePhysics?.sandTerrain??this.view.sand;
  const cache=this.sensoryGrains??=new Map();
  // Spread discovery over simulation steps when a school reaches new tiles.
  if(time!==this.grainDiscoveryTime){this.grainDiscoveryTime=time;this.newGrainTiles=2;}
  let best=sea.stones?.nearest(a,range)??null;
  let nearest=best?(a.x-best.x)**2+(a.y-best.y)**2+(a.z-best.z)**2:range*range;
  const homeX=Math.floor(a.x/REED_TILE),homeZ=Math.floor(a.z/REED_TILE);
  const xEdge=a.x-homeX*REED_TILE<REED_TILE/2?-1:1,zEdge=a.z-homeZ*REED_TILE<REED_TILE/2?-1:1;
  // Discover the fish's own tile first, then only the touching neighbours.
  for(let ix=0;ix<2;ix++)for(let iz=0;iz<2;iz++){
    const tx=homeX+ix*xEdge,tz=homeZ+iz*zEdge;
    if((tx+1)*REED_TILE<a.x-pad||tx*REED_TILE>a.x+pad||(tz+1)*REED_TILE<a.z-pad||tz*REED_TILE>a.z+pad)continue;
    const key=tx+','+tz;
    let grains=cache.get(key);
    if(!grains){
     if(this.newGrainTiles<=0)continue;
     this.newGrainTiles--;
     const tile=this.tiles.get(key)??coastalPropsForTile(land._baseLandForSand??land,tx,tz,this.crownsForTile,this.view?.spectralOptics,!!this.view?.islandShore);
     const fragments=this.strandFragments?.get(key);
     grains=[];
     for(const g of tile.groups??[]){
      if(!g.grain||fragments?.has(g.id))continue;
      const group=grainSample(g);
      if(g.tangle&&!fragments?.has(g.tangle.id))group.tangle=grainSample(g.tangle);
      grains.push({group,id:key+':'+g.id,t:-Infinity});
     }
     for(const g of fragments?.values()??[])grains.push({group:grainSample(g),id:key+':'+g.id,t:-Infinity});
     if(cache.size>=96)cache.delete(cache.keys().next().value);
     cache.set(key,grains);
    }
    for(const cue of grains){
     const g=cue.group,manual=this.dynamicGroups.get(cue.id)??this.settledEdits.get(cue.id);
     if(!wrackSize(g,this.ecology,manual)||sea.stones?.body(g))continue;
     const cx=g.x+(manual?.dx??0),cz=g.z+(manual?.dz??0);
     if(Math.abs(a.x-cx)>pad||Math.abs(a.z-cz)>pad)continue;
     if(time-cue.t>=.12){
      if(g.tangle){
       const peer=key+':'+g.tangle.id;
       g.tangle.manual=this.dynamicGroups.get(peer)??this.settledEdits.get(peer);
      }
      const travel=grainTravel(g,sea,land,sand,manual);
      const x=cx+travel*g.grain.ux,z=cz+travel*g.grain.uz,elapsed=time-cue.t;
      cue.speed=elapsed<1?Math.hypot(x-cue.x,z-cue.z)/elapsed:0;
      cue.x=x;cue.z=z;cue.y=sand?.height?.(x,z)??(land.faunaHeight?.(x,z)??land.height(x,z));
      cue.wet=sea.height(x,z)>cue.y+.012;cue.t=time;
     }
     const d=(a.x-cue.x)**2+(a.y-cue.y)**2+(a.z-cue.z)**2;
     if(cue.wet&&cue.speed>.025&&d<nearest){best=cue;nearest=d;}
    }
  }
  return best;
 }

 assignSupport(a,land,sectorCache){
  if(!['laughing-gull','ghost-crab','dragonlet','violet-lookout','pink-thread','petal-mite'].includes(a.speciesId))return;
  const x=a.roostX??a.burrowX??a.perchX,z=a.roostZ??a.burrowZ??a.perchZ;
  if(!Number.isFinite(x+z))return;
  const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE),key=tx+','+tz;
  let tile=this.tiles.get(key)??sectorCache.get(key);
  if(!tile){tile=coastalPropsForTile(land._baseLandForSand??land,tx,tz,this.crownsForTile,this.view?.spectralOptics,!!this.view?.islandShore);sectorCache.set(key,tile);}
  const p=chooseCoastalSupport(tile,a,land);if(!p)return;
  if(a.speciesId==='ghost-crab'){
   const e=tile.ellipsoids[p.i],width=Math.hypot(e.bx,e.bz)||1;
   const bx=p.x+e.bx/width*(p.radius+.10),bz=p.z+e.bz/width*(p.radius+.10);
   const by=land.height(bx,bz);
   if(by>(land.climate?.seaLevelOffset??0)+.03){
    a.x=a.burrowX=a.targetX=bx;a.z=a.burrowZ=a.targetZ=bz;a.burrowY=a.bedY=by;a.y=by+a.height*.7;
   }
  }else{
   const original=tile.ellipsoids[p.i];
   const surface=a.speciesId==='dragonlet'?perchTop(original):perchSurface(original)?.shape;
   a.perch={...p,tileKey:key,surface};
   if(a.speciesId==='violet-lookout'){
    a.pebbleSite=pebbleSite(tile,key,p,land);
    // Retain the physical branch envelopes, including forks. The detailed
    // grain strokes are cosmetic and must not make a new obstacle.
    const wood=[];
    for(const g of tile.groups){
     if(tile.items[g.itemIndices[0]]?.materialId!=='driftwood')continue;
     for(const i of g.indices){
      const e=tile.ellipsoids[i];
      if(e.maxRange<0||Math.hypot(e.bx,e.by,e.bz)<.011||Math.hypot(e.cx-p.x,e.cz-p.z)>5.7)continue;
      const shape=perchSurface(e)?.shape;
      if(shape)wood.push({i,shape});
     }
    }
    a.perch.wood=wood;
   }
   this.bindPerch(a,original);
   if(a.speciesId==='dragonlet'){
    a.perchX=p.x;a.perchZ=p.z;a.perchY=p.y+.008;
    if(a.state==='perched'){a.x=p.x;a.z=p.z;a.y=a.perchY;a.bedY=land.height(p.x,p.z);}
   }
  }
 }

 bindPerch(a,original){
  const p=a.perch,dragonlet=a.speciesId==='dragonlet';
  const fallback=dragonlet?p.surface:p.surface&&unpackPerchSurface(p.surface);
  const current=()=>this.tiles.get(p.tileKey)?.ellipsoids[p.i]??original;
  p.read=()=>{
   const e=current();
   if(!e)return fallback;
   if(a.speciesId==='violet-lookout'&&e.planes)return stoneSeat(e,a.seatSide);
   return dragonlet?perchTop(e):perchSurface(e);
  };
  if(p.wood?.length)p.readWood=()=>{
   const tile=this.tiles.get(p.tileKey);
   return p.wood.map(({i,shape})=>{
    const e=tile?.ellipsoids[i];
    return e?e.maxRange<0?null:perchSurface(e)?.shape:shape;
   }).filter(Boolean);
  };
  p.displayOffset=()=>displayShift(current());
 }

 configure(land) {
  if(this.view.islandShore&&land)this.timberWeather=new TimberWeather({props:this,sea:this.view.sea},land);
  this.lastCasing={shell:0,exuvia:0,carapace:0};
  this.sensoryGrains?.clear();
  this.movingRows=[];this.gelRows=[];
  this.tiles.clear();this.distantShelves.clear();
  this.visibleItems = [];
  this.signature = undefined;
  this.lastSeed = undefined;
  this.dynamicGroups.clear();
  this.leafContacts=null;this.spongeSurfaces?.clear();
  this.settledEdits.clear();this.cuts.clear();this.colonies?.clear();this.settlementBases=undefined;this.strandFragments?.clear();this.sensoryGrains?.clear();this.links=null;
  this._lastSandVersion = 0;
  this.carvings?.update([]);
  this.mesh.geometry.instanceCount = 0;
  this.softMesh.geometry.instanceCount = 0;
  if(this.spillMesh)this.spillMesh.visible=false;
  this.turf=[];this.heldFronds?.clear();
  this.mesh.visible = false;
  this.softMesh.visible = false;
 }

 resetDisturbances() {
  this.lastCasing={shell:0,exuvia:0,carapace:0};
  if(this.cuts.size||[...this.dynamicGroups.values()].some(st=>st.g.sections||st.g.dryMass!=null)){
   this.tiles.clear();this.distantShelves?.clear();
  }
  this.hand=null;
  for (const st of this.dynamicGroups.values()) {
   st.g.manual=null;
   if(st.g.load)st.g.load.manual=null;
   for (const o of st.origEllipsoids) {
    Object.assign(st.tile.ellipsoids[o.idx], o.vals);
   }
   for (const oi of st.origItems) {
    const it = st.tile.items[oi.idx];
    it.x = oi.x; it.y = oi.y; it.z = oi.z;
   }
  }
  this.dynamicGroups.clear();
  this.leafContacts=null;this.spongeSurfaces?.clear();
  this.settledEdits.clear();this.cuts.clear();this.colonies?.clear();this.settlementBases=undefined;this.strandFragments?.clear();this.sensoryGrains?.clear();this.links=null;
  this._lastSandVersion = 0;
  this.signature = undefined;
 }

 _activateGroup(tileKey, tile, g) {
  const key = tileKey + ':' + g.id;
  let st = this.dynamicGroups.get(key);
  if (st) return st;
  st = {
   key, tile, g,
   dx: 0, dy: 0, dz: 0,
   vx: 0, vy: 0, vz: 0,
   pitch: 0, roll: 0, vPitch: 0, vRoll: 0,
   sleeping: false,
   origEllipsoids: g.indices.map(idx => {
    const e = tile.ellipsoids[idx];
    return {idx, vals: {cx: e.cx, cy: e.cy, cz: e.cz, ax: e.ax, ay: e.ay, az: e.az, bx: e.bx, by: e.by, bz: e.bz, nx: e.nx, ny: e.ny, nz: e.nz, benthic:e.benthic}};
   }),
   origItems: g.itemIndices.map(idx => {
    const it = tile.items[idx];
    return {idx, x: it.x, y: it.y, z: it.z};
   }),
  };
  if(this.view?.islandShore&&(g.timber||tile.items[g.itemIndices[0]]?.materialId==='driftwood'))st.wood=true;
  const settled = this.settledEdits.get(key);
  if (settled) {
   if(g.coral){
    Object.assign(g.coral,{attached:!!settled.attached,shed:settled.shed,char:settled.char,loss:settled.loss});
    g.fixed=g.coral.attached;
    if(!g.fixed)for(const i of g.indices)if(!tile.ellipsoids[i].polyp)tile.ellipsoids[i].benthic=null;
   }
   g.manual=st;
   if(settled.rings)applyRings(tile,g,settled.rings);
   else if(settled.fibres)charFibres(tile,g,...settled.fibres);
   if(settled.fuel)for(const k of g.sections??[])if(settled.fuel[k.id])wear(tile,g,k,...settled.fuel[k.id]);
   if(g.cord&&settled.severed){
    g.cord.cuts=settled.severed.slice();
    for(const i of g.cord.cuts)tile.ellipsoids[g.indices[i]].severed=true;
   }
   st.water=settled.water??(settled.fill?[settled.fill]:undefined);
   if(st.water)g.restoreSurvey?.(st.water,this.view.activePhysics);
   st.savedCord=settled.cord;st.reed=settled.reed;
   st.validateContacts=settled.supportedByBody;
   st.parcel=settled.parcel;
   if(settled.velocity)[st.vx,st.vy,st.vz,st.vPitch,st.vRoll]=settled.velocity;
   st.onSand=settled.onSand;st.embedded=settled.embedded;
   if(st.onSand&&g.grain)st.swashHeld={travel:0,dx:0,dy:0,dz:0};
   st.depositOrigin=settled.depositOrigin;st.depositAtRelease=settled.depositAtRelease;
   st.dx = settled.dx; st.dy = settled.dy; st.dz = settled.dz; st.pitch = settled.pitch; st.roll = settled.roll;st.yaw=settled.yaw??0;
  }
  if(g.load){if(!settled)st.swashHeld={...g.load.pose};g.load.manual=st;}
  g.manual=st;
  this.dynamicGroups.set(key, st);
  return st;
 }

 _applyGroupTransform(st) {
  if(st.g.cord)return drawCord(st);
  const {g, dx, dy, dz, pitch, roll} = st;
  // The wash quaternion can stay constant while a hand rotates the
  // source axes underneath it. Invalidate their cached contact pose.
  if(g.load?.projection&&this.view?.islandShore)g.load.projection=null;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cy=Math.cos(st.yaw??0),sy=Math.sin(st.yaw??0);
  const rot = (x, y, z) => {
   const y1 = y * cp - z * sp;
   const z1 = y * sp + z * cp;
   const x1=x*cr-y1*sr;
   return [x1*cy+z1*sy,x*sr+y1*cr,z1*cy-x1*sy];
  };
  const pivX = g.x, pivY = g.baseH, pivZ = g.z;
  for (const o of st.origEllipsoids) {
   const v = o.vals, e = st.tile.ellipsoids[o.idx];
   const [rx, ry, rz] = rot(v.cx - pivX, v.cy - pivY, v.cz - pivZ);
   e.cx = pivX + dx + rx;
   e.cy = pivY + dy + ry;
   e.cz = pivZ + dz + rz;
   [e.ax, e.ay, e.az] = rot(v.ax, v.ay, v.az);
   [e.bx, e.by, e.bz] = rot(v.bx, v.by, v.bz);
   [e.nx, e.ny, e.nz] = rot(v.nx, v.ny, v.nz);
   if(v.benthic)e.benthic=[...rot(v.benthic[0],v.benthic[1],v.benthic[2]),v.benthic[3]];
  }
  for (const oi of st.origItems) {
   const it = st.tile.items[oi.idx];
   const [rx, ry, rz] = rot(oi.x - pivX, oi.y - pivY, oi.z - pivZ);
   it.x = pivX + dx + rx;
   it.y = pivY + dy + ry;
   it.z = pivZ + dz + rz;
  }
 }

 // Append along with cuts and fractures so a tile rebuild preserves
 // both a moved section and a younger layer at its original position.
 addLayer(key,parts,land,sandTerrain,stones){
  const tile=this._loadTile(key,land,sandTerrain),first=tile.groups.length;
  if(!appendGelDeposit(tile,land.depositionHabitat??land,parts))return false;
  const edits=this.cuts.get(key)??[];
  edits.push({layer:parts});this.cuts.set(key,edits);
  for(let i=first;i<tile.groups.length;i++)stones.track(tile.groups[i],key,this.ecology?.gelStock);
  this.sensoryGrains?.delete(key);
  this.signature=undefined;
  return true;
 }

 syncDeposits(land,sandTerrain,stones){
  const stock=this.ecology?.gelStock;
  if(stock)stones.layers.advance(stock,(key,part)=>this.addLayer(key,[part],land,sandTerrain,stones));
  this.syncJellyStrandings(land,sandTerrain,stones);
 }

 // Read committed wildlife events without consuming the worker queue.
 // Identical landing coordinates are possible on successive tides.
 syncJellyStrandings(land,sandTerrain,stones){
  const rows=this.ecology?.jellyStrandings;
  if(!rows?.length||rows.at(-1).serial===this.lastStranding)return;
  for(const event of rows){
   if(event.serial<=this.lastStranding)continue;
   this.lastStranding=event.serial;
   const {x,z}=event,key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
   if(this.cuts.get(key)?.some(e=>(e.layer??e.jelly)?.[0].serial===event.serial))continue;
   const parts=jellyDeposit(event,land.depositionHabitat??land);
   if(!this.addLayer(key,parts,land,sandTerrain,stones))this.exportedBells=(this.exportedBells??0)+(event.share??1);
  }
 }

 // Read the worker's committed deaths once. Journal shells alongside
 // cuts and jelly deposits so a handled shell keeps its group on reload.
 syncEmptyShells(land,sandTerrain,stones){
  if(this.view?.sketchWildlife)this.syncCasings(this.ecology?.emptyHobbleshells,'shell',appendShell,land,sandTerrain,stones);
  if(this.view?.islandShore){
   this.syncCasings(this.ecology?.benthicBrood?.casts,'exuvia',appendExuvia,land,sandTerrain,stones);
   const life=this.ecology?.crabCuticle;
   this.syncCasings(life?.casts,'carapace',appendExuvia,land,sandTerrain,stones);
   this.syncCasings(life?.empties,'vacancy',appendVacancy,land,sandTerrain,stones);
   // A shell is either a carried part of an animal or a loose rigid body.
   // Preserve terrain group indices and suppress both grabs and wave motion.
   if(life?.claimed&&this.lastCasing.claimed!==life.changes){
    for(const id of Object.keys(life.claimed)){
     const body=stones.local?.get(id);
     if(body){
      const key=body.tile+':'+body.groupId;
      this.dynamicGroups.delete(key);this.settledEdits.delete(key);
      stones.local.delete(id);
     }
    }
    this.lastCasing.claimed=life.changes;
    this.signature=undefined;
   }
  }
 }

 syncCasings(events,kind,append,land,sandTerrain,stones){
  if(!events?.length){this.lastCasing[kind]=0;return;}
  if(events.at(-1).serial===this.lastCasing[kind])return;
  for(const shell of events){
   if(shell.serial<=(this.lastCasing[kind]??0))continue;
   this.lastCasing[kind]=shell.serial;
   const key=Math.floor(shell.x/REED_TILE)+','+Math.floor(shell.z/REED_TILE);
   const edits=this.cuts.get(key)??[];
   if(edits.some(e=>e[kind]?.serial===shell.serial))continue;
   const tile=this._loadTile(key,land,sandTerrain);
   const g=append(tile,land.depositionHabitat??land,shell,appendProp);
   edits.push({[kind]:shell});this.cuts.set(key,edits);
   if(!occupied(this.ecology,g))trackRoof(stones.track(g,key),tile,g);
   this.sensoryGrains?.delete(key);
   this.signature=undefined;
  }
 }

 _travelBed(tile,key,land,sandTerrain){
  const sim=this.view.garden?.fauna?.sim;
  const seconds=Math.max(sim?.time??0,(this.ecology?.ecoHours??0)/.08);
  travelBedGroups(tile,key,land,seconds,this.settledEdits,sandTerrain);
 }

 releaseColony(key,tile,g){
  if(g.recruit&&!g.recruit.detached&&leafGroup(tile,g))liftGrowth(this,tile,g);
  const st=this._activateGroup(key,tile,g);
  if(g.recruit){
   g.recruit.detached=true;
   if(g.openings)updateSponge(this,tile,g);
  }
  if(g.coral){noteColony(this,g,[]);g.coral.attached=false;}
  g.fixed=false;st.locked=false;st.support=null;st.sleeping=false;
  this._savePose(st);
  this.signature=undefined;
 }
 setRecruit(land,sand,p,scale){
  const journal=this.colonies??=new Map();
  let desc=journal.get(p.id);
  if(!desc&&!scale)return;
  if(desc&&scale&&scale-desc.scale<.015)return;
  const key=Math.floor(p.x/REED_TILE)+','+Math.floor(p.z/REED_TILE);
  const tile=this._loadTile(key,land,sand);
  if(!desc){
   desc={root:{...p},datum:land.climate?.seaLevelOffset??0,shore:land.shoreDistance(p.x,p.z),scale};
   if(p.kind==='grass'&&land.barrierRunup){
    desc.salt=meadowSalt(land,p.x,p.z,p.y,desc.shore);
    desc.understory=true;
   }
   if(p.owner?.startsWith?.(key+':')){
    const i=Number(p.owner.slice(key.length+1)),support=tile.groups[i];
    if(support?.hardbottom||support?.outcrop||support?.grain?.stone)desc.support=i;
   }
   const g=appendRecruit(tile,desc,appendProp,segmentEmitter,PROP_LABELS);
   desc.group=g.id;
   const edits=this.cuts.get(key)??[];
   edits.push({recruit:desc});this.cuts.set(key,edits);
   journal.set(p.id,desc);
   if(g.coral)noteColony(this,g,g.sections,true);
  }else{
   const g=tile.groups[desc.group];
   if(!scale)journal.delete(p.id);
   if(g?.recruit!==desc)return;
   if(!scale){
    this.releaseColony(key,tile,g);
   }else if(!desc.detached&&!g.manual&&!g.shaft?.cut&&!g.sections?.some(k=>k.spent)){
    growPatch(tile,g,scale);desc.scale=scale;
    if(g.coral)noteColony(this,g,g.sections,true);
   }
  }
  if(scale&&p.kind==='sponge')updateSponge(this,tile,tile.groups[desc.group]);
  this.signature=undefined;
 }
 _loadTile(key,land,sandTerrain){
  let tile = this.tiles.get(key);
  if (!tile) {
   const [x,z]=key.split(',').map(Number);
   tile=buildProps(land,x,z,this.crownsForTile,this.view?.spectralOptics,!!this.view?.islandShore,this.view?.sketchWildlife,false,this.cuts.get(key),
    sandTerrain?.base?.aeolian??this.view?.sand?.aeolian);
   for(const cut of this.cuts.get(key)??[]){
    if(cut.recruit){
     const g=appendRecruit(tile,cut.recruit,appendProp,segmentEmitter,PROP_LABELS);
     if(cut.recruit.loose)applyLift(tile,g);
    }
    else if(cut.sectionLog!=null)sectionLog(tile,tile.groups[cut.sectionLog]);
    else if(cut.rhizome)appendRhizome(tile,cut.rhizome,land,appendProp,PROP_LABELS);
    else if(cut.fringe)appendFrond(tile,cut.fringe);
    else if(cut.blade)appendBlade(tile,cut.blade);
    else if(cut.vacancy||cut.shell){
     const add=cut.vacancy?appendVacancy:appendShell;
     const g=add(tile,land.depositionHabitat??land,cut.vacancy??cut.shell,appendProp);
     // A journaled shell has no procedurally generated counterpart.
     // Rebind its physical mouth after restoring a beach or tile.
     const stones=this.view.sea?.stones;
     if(stones?.track&&!occupied(this.ecology,g))trackRoof(stones.track(g,key),tile,g);
    }
    else if(cut.exuvia||cut.carapace)appendExuvia(tile,land.depositionHabitat??land,cut.exuvia??cut.carapace,appendProp);
    else if(cut.weave)resolveWeave(tile,cut.weave);
    else if(cut.cordCut)refineCord(tile,cut.cordCut);
    else if(cut.stockCut||cut.burnThrough)splitStock(tile,cut.stockCut??cut.burnThrough);
    else if(cut.layer||cut.jelly)appendGelDeposit(tile,land.depositionHabitat??land,cut.layer??cut.jelly);
    else (cut.rock?replayFracture:applyCut)(tile,cut);
   }
   if(this.view?.islandShore)this._travelBed(tile,key,land,sandTerrain);
   this.view.sea?.stones?.motion?.rocks?.marks.bind(key,tile);
   this.view?.islandShore?.markStones?.(tile);
   this.tiles.set(key, tile);
   for (const g of tile.groups || []) {
    const gKey = key + ':' + g.id;
    if(occupied(this.ecology,g))continue;
    if (this.settledEdits.has(gKey)) {
     const st = this._activateGroup(key, tile, g);
     this._applyGroupTransform(st);
     st.sleeping = !st.reed?.velocity&&!this.settledEdits.get(gKey).velocity&&
      (st.wood||!!this.view.sea?.stones?.body(g)||!(sandTerrain?.version>0&&Math.abs(sandTerrain.offset(g.x+st.dx,g.z+st.dz))>.010));
     resumeFlight(st);
    } else if (!g.fixed && originPresent(g,this.ecology) && !g.timber && !this.view.sea?.stones?.body(g) && sandTerrain?.version > 0 && Math.abs(sandTerrain.offset(g.x,g.z))>.010) {
     const st = this._activateGroup(key, tile, g);
     st.sleeping = false;
    }
   }
   this.timberWeather?.bind(key,tile);
  }
  return tile;
 }

 disturb(ev, land, sandTerrain = null) {
  if (!ev || !land) return;
  if (this.lastSeed === undefined) {
   this.lastSeed = land.seed;
  }
  const reach = ev.reach || 1.4;
  const localCut=this.view?.islandShore&&ev.kind==='excavate';
  const rad = reach + 2.2 + MAX_SWASH_TRAVEL;
  const tx0 = Math.floor((ev.point.x - rad) / REED_TILE), tx1 = Math.floor((ev.point.x + rad) / REED_TILE);
  const tz0 = Math.floor((ev.point.z - rad) / REED_TILE), tz1 = Math.floor((ev.point.z + rad) / REED_TILE);
  let touched = false;
  const nearby=new Set();
  this.view.sea?.stones?.includeSources(nearby,ev.point.x,ev.point.z,rad);
  for(let tz=tz0;tz<=tz1;tz++)for(let tx=tx0;tx<=tx1;tx++)nearby.add(tx+','+tz);
  for(const [id,edit] of this.settledEdits.nearby(ev.point.x,ev.point.z,rad)){
   if(Math.hypot(edit.x-ev.point.x,edit.z-ev.point.z)<=rad)nearby.add(id.split(':')[0]);
  }
  for(const key of nearby){
   const tile=this._loadTile(key,land,sandTerrain);
   for (const g of tile.groups || []) {
    if ((g.fixed&&!g.manual)||!wrackSize(g,this.ecology)||!presentLayer(g,this.ecology,this.view.sea?.stones)) continue;
    const current=this.dynamicGroups.get(key+':'+g.id);
    if(current?.held||g.timber&&ev.kind!=='impulse')continue;
    const x=g.x+(current?.dx??0),z=g.z+(current?.dz??0);
    const span=reach+g.r+(localCut?.15:.85);
    const body=this.view.sea?.stones?.body(g);
    if(body?.held)continue;
    // Tracked bodies sample the changed support on the next water tick.
    // A cut must not reset their momentum or rebuild the entire prop list.
    if(body&&ev.kind!=='impulse')continue;
    if(localCut&&!body){
     // A swash grain travels along its bed slope. Reject the entire
     // possible path before evaluating waves and rolling a shell.
     const dx=ev.point.x-x,dz=ev.point.z-z;
     if(g.grain?Math.abs(dx*g.grain.uz-dz*g.grain.ux)>span:dx*dx+dz*dz>span*span)continue;
    }
    if(body?Math.hypot(body.px-ev.point.x,body.pz-ev.point.z)>span:
       Math.hypot(x-ev.point.x,z-ev.point.z)>span+MAX_SWASH_TRAVEL)continue;
    const p=this.grainPose(g,tile,land,sandTerrain);
    const gx=x+(p?.dx??0),gz=z+(p?.dz??0);
    const dist = Math.hypot(gx - ev.point.x, gz - ev.point.z);
    if (dist > span) continue;
    const st=body??this._activateGroup(key,tile,g);
    if(!body&&p){st.swashHeld={...p};delete st.swashReleaseTime;this.view.sea?.stones?.carry(g,st);}
    if(!body)st.sleeping=false;
    if (ev.kind === 'impulse') {
     if(st.wood)this.view.activePhysics?.shore?.strandBed?.remove(st.key);
     const fall = Math.exp(-dist / Math.max(0.45, reach * 0.45));
     const spd = Math.min(4.8, Math.sqrt(Math.max(100, ev.force || 1500) / 1400) * 1.9 / Math.sqrt(Math.max(0.35, g.mass))) * fall;
     const nx = dist > 1e-4 ? (gx - ev.point.x) / dist : 0;
     const nz = dist > 1e-4 ? (gz - ev.point.z) / dist : 0;
     st.vx += nx * spd * 0.85;
     st.vy += Math.max(0.35, spd * 1.15);
     st.vz += nz * spd * 0.85;
     if(body){
      body.wz-=nx*spd*1.4;body.wx+=nz*spd*1.4;
      body.speed=Math.hypot(body.vx,body.vz);
      continue;
     }
     st.vRoll += -nx * spd * 1.4;
     st.vPitch += nz * spd * 1.4;
    }
    const stones=this.view.activePhysics?.shore?.stones;
    if(stones&&g.grain&&!g.wrackSector){
     stones.release(st);
     this._applyGroupTransform(st);this._savePose(st);
    }
    touched = true;
   }
  }
  if (touched) this.signature = undefined;
 }

 beginGrab(point,radius,target,slot){
  this.endGrab();
  this.hand=[];
  const liveShore=this.view?.islandShore,lobe={};
  const sim=this.view.activePhysics,shore=liveShore&&sim?.shore;
  // Only the historical viewer without a simulation lifts a whole runner.
  if(liveShore&&!shore&&this.land?.barrierRunup)liftRhizomes(this,point,radius,target,appendProp,PROP_LABELS);
  if(shore){
   shore.trackShore?.(point.x,point.z,radius);
   if(target?.weave&&radius<=.03){
    target=pinchWeave(this,target,slot,point);
    if(!target)return 0;
   }
   if(gripLeaf(this,point,radius,target,appendProp,PROP_LABELS,slot)){
    strandGrip(this,sim,point,radius,wrackSize);
    return this.hand.length;
   }
   if(!target||target.frond)gripFronds(this,point,radius,overlapsLobe,target);
  }
  for(const [key,tile] of this.tiles)for(const g of tile.groups??[]){
   if(g.outcrop||shore&&leafGroup(tile,g))continue;
   // A ray identifies one object. Retain its attached growth and the
   // other parts of a wound colony. A scoop without a hit still uses volume.
   if(shore&&target&&g!==target&&g.substrate!==target){
    const colony=target.coral?.colony;
    const sameWeave=target.weaveSource!=null&&tile.groups[target.id]===target&&g.weaveSource===target.weaveSource;
    if(!sameWeave&&(!colony||g.coral?.colony!==colony&&!(tile.groups[target.id]===target&&g.id===colony.cord)))continue;
   }
   // At finger scale pick one continuous piece of cord at a crossing.
   if(target?.cord&&radius<=.03&&g!==target)continue;
   const size=wrackSize(g,this.ecology);
   if(!size||!presentLayer(g,this.ecology,this.view.sea?.stones))continue;
   const current=this.dynamicGroups.get(key+':'+g.id);
   const center=new T.Vector3(g.x+(current?.dx??0),g.baseH+(current?.dy??0),g.z+(current?.dz??0));
   const body=this.view.sea?.stones?.body(g);
   // A pinch on a mat holds the selected section. Neighboring folds
   // overlap it visually but should yield to tension, not share the latch.
   if(g!==target&&g.grain?.matKey&&g.grain.matKey===target?.grain?.matKey){
    if(body?.held)continue;
    const reach=Math.hypot((body?.px??g.x)-point.x,(body?.pz??g.z)-point.z,
     (body?.floor!=null?body.floor+body.lift:tile.items[g.itemIndices[0]].y)-point.y);
    if(reach>radius)continue;
   }
   // Include the longest intact neck when checking a distant ray hit.
   const bound=g.grain?.matKey?Math.max(g.r,.46):g.r*size;
   if(g!==target&&Math.hypot((body?.px??center.x)-point.x,(body?.pz??center.z)-point.z)>radius+bound+(body?0:MAX_SWASH_TRAVEL))continue;
   const p=this.land?this.grainPose(g,tile,this.land,this.sand):null;
   // The broad bound includes tall branches. Test the actual lobes so
   // picking a nearby shell doesn't uproot the entire meadow.
   if(liveShore&&(!g.fixed||g.coral&&g!==target)){
    if(!g.indices.some(i=>!withdrawn(tile.ellipsoids[i])&&overlapsLobe(displayedLobe(tile.ellipsoids[i],lobe,size),point,radius)))continue;
   }else if(g.fixed && g!==target){
    if(g===target?.substrate&&radius<g.r*.4)continue;
    if(g.substrate?.manual?.held&&!current){
     // A lifted ledge takes its still-attached growth with it.
     const st=this._activateGroup(key,tile,g);st.held=true;
     this.hand.push({st,offset:center.sub(point),size});continue;
    }
    if(!g.indices.some(i=>{
     const e=tile.ellipsoids[i];
     if(withdrawn(e))return false;
     return Math.hypot(e.cx-point.x,e.cy+(g.shift??0)-point.y,e.cz-point.z)<=radius+Math.max(Math.hypot(e.ax,e.ay,e.az),Math.hypot(e.bx,e.by,e.bz),Math.hypot(e.nx,e.ny,e.nz));
    }))continue;
   }else if(g!==target&&Math.hypot(center.x+(p?.dx??0)-point.x,center.y+(p?.dy??0)-point.y,
     center.z+(p?.dz??0)-point.z)>radius+g.r*size)continue;
   const st=this._activateGroup(key,tile,g);st.sleeping=false;st.held=true;st.onSand=false;
   if(shore){st.supported=false;st.immersion=null;}
   if(g.coral&&!g.coral.shed){g.coral.retract=3;noteColony(this,g);this.signature=undefined;}
   if(liveShore&&g.shift){st.dy+=g.shift;center.y+=g.shift;g.shift=0;this._applyGroupTransform(st);}
   if(p){
    st.swashHeld={...p};delete st.swashReleaseTime;
    const stones=this.view.sea?.stones;
    stones?.carry(g,st);
    // Carry may have just promoted background roll to a tracked body.
    // Latch in its actual frame, including the first hand on a new tile.
    if(liveShore&&!p.rotation&&stones?.body(g)?.rotation){
     st.swashHeld.rotation=stones.body(g).rotation;
     this.grainPose(g,tile,this.land,this.sand);
    }
   }
   this.hand.push({st,offset:center.sub(point),size});
  }
  if(liveShore&&this.view.activePhysics?.shore)strandGrip(this,this.view.activePhysics,point,radius,wrackSize);
  return this.hand.length;
 }
 woodFloor(st,point,offset,sim){
  if(st.locked)return -Infinity;
  const item=st.handles?.size===1&&st.handles.values().next().value;
  if(item?.swing?.dt)return heldPropFloor(this,item,point,sim);
  const dx=point.x+offset.x-st.g.x-st.dx,dz=point.z+offset.z-st.g.z-st.dz;
  const stn=sim.sandTerrain;
  const clearance=woodClearance(st,(x,z)=>solidBed(stn,x,z,sim.matter.groundHeight(sim,x,z)),dx,0,dz);
  return st.g.baseH+st.dy-offset.y-clearance;
 }
 moveGrab(point){
  for(const item of this.hand??[]){
   const {st,offset}=item;
   if(item.knuckles){item.next.copy(point);continue;}
   if(st.locked||poseHeld(this,item,point))continue;
   st.dx=point.x+offset.x-st.g.x;st.dy=point.y+offset.y-st.g.baseH;st.dz=point.z+offset.z-st.g.z;
   st.vx=st.vy=st.vz=0;this._applyGroupTransform(st);this.signature=undefined;
  }
 }
 endGrab(){
  releaseLinks(this);
  for(const item of this.hand??[]){
   const {st,size}=item,drape=st.drape;
   if(detachPoint(item))continue;
   if(st.g.frond){releaseFrond(this,st,wrackSector(st.g.x,st.g.z,false),drape);continue;}
   if(st.g.detachedAlgae&&drape)fallFree(st,drape);
   st.held=false;st.sleeping=false;
   if(st.g.coral?.attached){st.locked=false;st.sleeping=true;noteColony(this,st.g);continue;}
   if(st.wood){
    st.embedded=!!st.locked;st.locked=false;
    if(st.embedded){st.sleeping=true;this._savePose(st);continue;}
   }
   const stones=this.view.activePhysics?.shore?.stones;
   if(stones&&st.g.grain&&!st.g.wrackSector){
    stones.release(st);
    this._applyGroupTransform(st);this.signature=undefined;
   }
   this._placeWrack(st,this.land,size);
   this._savePose(st);
  }
  this.hand=null;
 }
 _placeWrack(st,land,size){
  const {g}=st,eco=this.ecology;
  if(!g.wrackSector||g.detachedAlgae||!eco||!land)return;
  const x=g.x+st.dx,z=g.z+st.dz;
  const from=st.parcel?.sector??g.wrackSector,to=wrackSector(x,z,land.shoreDistance(x,z)>135);
  if(from===to)return;
  this.view.garden?.fauna.sim.beforeWorldEdit?.('wrack transfer');
  const volume=(size??wrackSize(g,eco))**3;
  const amount=relocateWrack(eco,from,to,g.mass*volume/massPerUnit,g.origin);
  st.parcel={sector:to,amount,supply:wrackSupply(eco,to,g.origin)};
 }
 burnWrack(g,kg){
  const eco=this.ecology;
  if(!eco?.origins||!g.wrackSector||!g.origin||!(kg>0))return;
  const parcel=g.manual?.parcel,sector=parcel?.sector??g.wrackSector;
  this.view.garden?.fauna.sim.beforeWorldEdit?.('wrack combustion');
  const before=wrackSupply(eco,sector,g.origin);
  const lost=eco.burnWrack(sector,g.origin,kg/(massPerUnit*PATCH_COUNT))*PATCH_COUNT;
  if(parcel&&lost>0){
   // The thermal solver already reduced the parcel's physical mass.
   // Carry forward only its uneaten remainder at the new local supply.
   const amount=parcel.supply>0?parcel.amount*Math.min(1,before/parcel.supply):0;
   g.manual.parcel={sector,amount:Math.max(0,amount-lost),supply:wrackSupply(eco,sector,g.origin)};
  }
 }
 _savePose(st){
  this.settledEdits.set(st.key,{dx:st.dx,dy:st.dy,dz:st.dz,pitch:st.pitch,roll:st.roll,yaw:st.yaw,
   ...(this.view?.activePhysics?.shore&&!st.sleeping&&!st.held&&!st.falling&&!st.wood&&!st.g.shaft&&!st.g.cord?
    {velocity:[st.vx,st.vy,st.vz,st.vPitch,st.vRoll]}:{}),
   onSand:st.onSand,embedded:st.embedded,depositOrigin:st.depositOrigin,depositAtRelease:st.depositAtRelease,parcel:st.parcel,
   ...(st.g.sections?{fuel:Object.fromEntries(st.g.sections.map(k=>[k.id,[k.fuel??1,k.charFuel??0,k.shed,k.moisture]]))}:{}),
   ...(st.g.rings?{rings:savedRings(st.tile,st.g)}:st.g.dryMass!=null?{fibres:[st.g.fuel,st.g.charFuel]}:{}),
   ...(st.restingOn?.length?{supportedByBody:true}:{}),
   ...(st.water?{water:st.water}:{}),
   ...(st.line&&st.g.cord.bend?{reed:{
    frames:st.line.rod.edges.map(e=>e.frame.toArray()),
    velocity:st.sleeping?null:st.line.rod.vel.map(v=>v.toArray()),
    omega:st.sleeping?null:st.line.rod.edges.map(e=>e.omega.toArray())
   }}:{}),
   ...(st.line?{cord:st.line.rod.p.map(p=>p.toArray()),severed:st.g.cord.cuts?.slice()}:{}),
   ...(st.g.coral?{coral:true,attached:st.g.coral.attached,shed:st.g.coral.shed,loss:st.g.coral.loss}:{}),
   wrack:!!st.g.wrackSector,x:st.g.x+st.dx,z:st.g.z+st.dz});
 }
 rootedContacts(blades,dt){
  return localCanopy(this,appendProp,dt,blades);
 }
 canopyWater(dt){
  localCanopy(this,appendProp,dt);
 }
 stepDynamic(dt, land, sandTerrain = null) {
  advanceShoots(this,land,sandTerrain);
  let anyMoved = solveStock(this,dt,land,sandTerrain);
  const eStep = 0.24;
  const sim=this.view?.activePhysics,islands=sim?.matter?.capillary?.islands;
  const sea=sim?.shore&&(sim.pondSea??this.view.sea);
  const gravity=sim?.shore?-(sim.world?.gravity?.y??-9.81):9.81;
  const hAt=(x,z)=>sandTerrain?.height?.(x,z)??land.height(x,z)+(sandTerrain?.offset(x,z)??0);
  let water,falling;
  for (const st of this.dynamicGroups.values()) {
   if(st.g.footprint)sandTerrain?.base?.aeolian?.checkFootprint?.(st);
   if(!st.held&&st.g.coral?.retract>0){
    st.g.coral.retract-=dt;
    if(st.g.coral.retract<=0)this.signature=undefined;
   }
   if (st.g.spent || st.held || st.stockStep || st.g.shaft || st.g.cord || (st.sleeping&&!st.onSand)) continue;
   // Once a stone rolls off a built support, bedload owns its new
   // contact. Rechecking the abandoned seat would teleport it back.
   if(st.sleeping&&st.g.grain?.stone&&this.view.sea?.stones?.distance(st.g))continue;
   if(st.falling){(falling??=[]).push(st);anyMoved=true;continue;}
   const before=st.g.baseH+st.dy+(st.g.seat??0);
   const {g} = st;
   const incoming=-st.vy;
   st.vy-=gravity*dt;
   if(sea?.height&&!st.wood){
    const id=st.tile.items[g.itemIndices[0]]?.materialId;
    const material=sim.materialWorld?.palette?.get(id)??this.view.library?.materials?.find(m=>m.id===id);
    water??=new WaterExchange({sea},dt);
    immerseLoose(st,water,hAt,dt,gravity,material?.density);
   }
   st.dx += st.vx * dt;
   st.dy += st.vy * dt;
   st.dz += st.vz * dt;
   st.pitch += st.vPitch * dt;
   st.roll += st.vRoll * dt;

   let wx = g.x + st.dx, wz = g.z + st.dz;
   let pile=null,grip=0;
   if(islands?.length){
    // A wave may already have carried the shell several metres from its origin.
    const x=wx+(st.swashHeld?.dx??0),z=wz+(st.swashHeld?.dz??0);
    const allowance=st.onSand ? .08 : Math.min(.08,.012+g.r*.45);
    pile=sandSupport(islands,x,z,hAt(x,z),hAt,before+allowance,sim.groundMaterial?.id);
    if(pile&&g.baseH+st.dy+(g.seat??0)<=pile.height+.002){
     const id=st.tile.items[g.itemIndices[0]]?.materialId;
     const mat=this.view.library?.materials.find(m=>m.id===id);
     const scale=wrackSize(g,this.ecology);
     grip=sandGrip(pile,g.r*scale,g.mass*scale**3,mat?.roughness);
     // Bake travel into the new seat. A stone can then roll
     // over or off the deposit from that point.
     if(g.grain&&!st.onSand){
      st.dx=x-g.x;st.dz=z-g.z;wx=x;wz=z;
      st.swashHeld={travel:0,dx:0,dy:0,dz:0};
      delete st.swashReleaseTime;
     }
    }else pile=null;
   }
   if(g.wrackSector&&st.vy<=0){
    const base=g.baseH+st.dy+(g.seat??0);
    const top=sim?.materialWorld?.liquids?.support(sim,wx,wz,before,base);
    if(top>(pile?.height??hAt(wx,wz)))pile={height:top,hx:0,hz:0};
   }
   const groundNow=pile?.height??hAt(wx,wz);
   const hx = pile?.hx??(hAt(wx + eStep, wz) - hAt(wx - eStep, wz)) / (2 * eStep);
   const hz = pile?.hz??(hAt(wx, wz + eStep) - hAt(wx, wz - eStep)) / (2 * eStep);
   const slopeMag=Math.hypot(hx,hz),sliding=slopeMag>.34+2.8*grip;
   if(st.sleeping&&pile&&!sliding&&Math.abs(before-groundNow)<.001){
    st.dy=before-g.baseH-(g.seat??0);st.vy=0;
    continue;
   }
   st.sleeping=false;
   st.onSand=!!pile;
   if(!st.supported&&this.view?.sea&&(this.onWaterEntry||this.view.sea.shoreBreak)&&st.vy<-.12&&wrackSize(g,this.ecology)){
    const level=this.view.sea.height(wx,wz),bottom=g.baseH+st.dy;
    if(level>groundNow+.01&&bottom<=level&&bottom-st.vy*dt>level){
     entrain(this.view.sea,wx,wz,Math.min(1.6,-st.vy*g.r),.12*st.vx,.12*st.vz);
     this.onWaterEntry?.(st.tile.items[g.itemIndices[0]]?.materialId,{x:wx,y:level,z:wz},g.r,g.mass,-st.vy);
    }
   }
   let floorDy = groundNow - g.baseH - (g.seat??0);
   if(st.wood){
    this._applyGroupTransform(st);
    floorDy=st.dy-woodClearance(st,(x,z)=>solidBed(sandTerrain,x,z,hAt(x,z)));
   }
   st.basePitch??=-Math.atan((land.height(g.x,g.z+eStep)-land.height(g.x,g.z-eStep))/(2*eStep));
   st.baseRoll??=Math.atan((land.height(g.x+eStep,g.z)-land.height(g.x-eStep,g.z))/(2*eStep));
   const targetPitch = -Math.atan(hz)-st.basePitch;
   const targetRoll = Math.atan(hx)-st.baseRoll;

   st.supported=st.dy<=floorDy||(st.dy<=floorDy+.002&&(!sim?.shore||st.vy<=0));
   if (st.supported) {
    // Continuous support should never sound like a new landing.
    const arrival=sim?.shore?Math.min(incoming,-st.vy):-st.vy-9.81*dt;
    if(arrival>.12&&wrackSize(g,this.ecology))this.onLand?.(st.tile.items[g.itemIndices[0]]?.materialId,
     {x:wx,y:groundNow+.006,z:wz},g.r,g.mass,arrival);
    st.dy = floorDy;
    // A long frame can add more than the bounce threshold in gravity alone.
    // Sustained contact at a long frame interval otherwise bounces
    // every resting shell and rebuilds the full visible prop list.
    const impact=pile||sim?.shore?arrival:-st.vy;
    st.vy = impact>.5 ? impact*.18*(1-grip) : 0;
    const damp = Math.exp(-(10+45*grip) * dt);
    st.vx *= damp;
    st.vz *= damp;
    if (sliding) {
     st.vx -= hx * 2.2 * dt;
     st.vz -= hz * 2.2 * dt;
    }
    const rotBlend = Math.min(1, dt * 10);
    st.pitch += (targetPitch - st.pitch) * rotBlend;
    st.roll += (targetRoll - st.roll) * rotBlend;
    st.vPitch *= Math.exp(-12 * dt);
    st.vRoll *= Math.exp(-12 * dt);
    if ((!pile||!sliding) && st.vy === 0 && Math.hypot(st.vx, st.vz) < 0.025 && Math.abs(st.pitch - targetPitch) < 0.015 && Math.abs(st.roll - targetRoll) < 0.015) {
     st.pitch = targetPitch;
     st.roll = targetRoll;
     st.vx = 0; st.vz = 0; st.vPitch = 0; st.vRoll = 0;
     st.sleeping = true;
     this.view?.sea?.stones?.settle(g,st);
     if(!pile&&g.grain&&st.swashHeld)grainTravel(g,this.view.sea,land,sandTerrain,st,true);
    }
   }
   this._applyGroupTransform(st);
   if(st.wood&&st.supported){
    st.dy-=woodClearance(st,(x,z)=>solidBed(sandTerrain,x,z,hAt(x,z)));
    this._applyGroupTransform(st);
   }
   if(st.wood&&st.sleeping)sim?.shore?.strandBed?.index(st.key,st.tile,g);
   if(st.supported)this._placeWrack(st,land);
   this._savePose(st);
   anyMoved = true;
  }
  water?.finish();
  if(falling)settleBlades(this,falling,dt);
  return anyMoved;
 }

 grainPose(g,tile,land,sand){
  if(!g.grain||!g.indices.length)return null;
  const load=g.load??bindBedload(tile,g);
  if(g.manual&&this.view.sea?.stones)load.manual=g.manual;
  return bedloadPose(load,this.view.sea,land,sand??this.view.sand,load.manual,this.ecology?.gelStock);
 }

 updateWash(land,sand,fullUpload=false){
  if(this.gelRows.length){
   const geometry=this.softMesh.geometry,first=geometry.instanceCount-this.gelRows.length;
   const stamp=++this.poseStamp;
   for(const [i,part] of this.gelRows.entries()){
    const {load}=part;
    if(load.stamp!==stamp){
     bedloadPose(load,this.view.sea,land,sand??this.view.sand,load.manual,this.ecology?.gelStock);
     load.stamp=stamp;
    }
    writeMovingPart(geometry,first+i,load,part);
   }
   if(fullUpload){
    this.fullGelUploadPending=true;
    geometry.attributes.propCenter.onUpload(()=>{this.fullGelUploadPending=false;});
   }else for(const name of movingAttributes){
    const attr=geometry.attributes[name];
    if(!this.fullGelUploadPending)attr.addUpdateRange(first*attr.itemSize,this.gelRows.length*attr.itemSize);
    attr.needsUpdate=true;
   }
  }
  washFronds(this.mesh.geometry,this.turf,this.turfFirst,this.view.sea,fullUpload||this.fullWashUploadPending);
  const rows=this.movingRows;
  if(!rows.length)return;
  const stamp=++this.poseStamp,geometry=this.mesh.geometry,first=geometry.instanceCount-rows.length;
  let dirtyStart=Infinity,dirtyEnd=0;
  for(let i=0;i<rows.length;i++){
   const part=rows[i],load=part.load;
   if(load.stamp!==stamp){
    const {travel,dy}=bedloadPose(load,this.view.sea,land,sand??this.view.sand,load.manual);
    load.changed=travel!==load.drawTravel||dy!==load.drawHeight||load.pose.revision!==load.drawRevision;
    load.drawRevision=load.pose.revision;
    if(load.group.wrackSector){
     const size=wrackSize(load.group,this.ecology);
     if(fullUpload||load.drawSize===undefined||Math.abs(size-load.drawSize)>.001){
      load.drawSize=size;
      load.changed=true;
     }
    }
    load.drawTravel=travel;load.drawHeight=dy;
    load.stamp=stamp;
   }
   if(!fullUpload&&!load.changed)continue;
   if(load.group.wrackSector)writeWrack(geometry.attributes,first+i,load,part.source);
   else writeMovingPart(geometry,first+i,load,part);
   if(part.source.blade>=9){
    const {propAxisB:b,propAxisC:c}=geometry.attributes;
    joinSheet(b,c,first+i,part.source,rows[i-1]?.source);
   }
   dirtyStart=Math.min(dirtyStart,first+i);dirtyEnd=first+i+1;
  }
  if(!fullUpload&&dirtyEnd)for(const name of movingAttributes){
   const a=geometry.attributes[name];
   // Preserve any full upload pending from a fresh visibility list.
   if(!this.fullWashUploadPending)a.addUpdateRange(dirtyStart*a.itemSize,(dirtyEnd-dirtyStart)*a.itemSize);
   a.needsUpdate=true;
  }
  if(fullUpload){
   this.fullWashUploadPending=true;
   geometry.attributes.propCenter.onUpload(()=>{this.fullWashUploadPending=false;});
  }
 }

 // The reference coast, mobile sand and camera-centred terrain triangles
 // have different heights. Apply their difference to each resting support
 // and its shadow together, without feeding visual LOD back into swash.
 updateContact(land,eye,sand,full=false){
  const changed=this.contact.update(land,eye,this.view.sand,sand);
  const stamp=++this.contactStamp;
  for(const mesh of [this.mesh,this.softMesh]){
   const geometry=mesh.geometry,rows=geometry.userData.rows;
   if(!rows?.length)continue;
   const shift=geometry.attributes.bedShift;
   const first=full||changed?0:rows.length-(mesh===this.mesh?this.movingRows.length:this.gelRows.length);
   let dirty=false;
   for(let i=first;i<rows.length;i++){
    const e=rows[i];
    if(!e.anchor){
     const x=e.cx-(e.benthic?.[0]??0),z=e.cz-(e.benthic?.[2]??0);
     e.anchor={x,z,baseH:land.height(x,z)};
    }
    // Undisturbed encrusters and their support must share a single
    // displacement even on a coarse render bed or a sloping bank.
    const root=this.view.islandShore&&e.anchor.substrate&&!e.anchor.manual
     ?e.anchor.substrate:e.anchor.carrier?.anchor??e.anchor;
    if(root.sampleStamp!==stamp){
     root.sampleStamp=stamp;
     const manual=root.manual,wash=root.load?.pose;
     const x=root.x+(manual?.dx??0),z=root.z+(manual?.dz??0);
     const wx=x+(wash?.dx??0),wz=z+(wash?.dz??0);
     // The pose owns the rolling lift and the bed difference along its trip.
     const reference=root.baseH+(manual?.dy??0)+(manual?root.seat??0:0)+(wash?.bedRise??0);
     // A settled root on the terrain uses the same visual height correction
     // as the sediment. A loose pile or a raised support owns its own pose.
     const inBed=root.fixed&&root.recruit?.root.soft&&Math.abs(reference-(sand?.height?.(wx,wz)??land.height(wx,wz)))<.003;
     const offBed=root.footing||manual?.falling||root.recruit&&!inBed||root.outcrop||root.timber||root.shaft?.cut||root.cord||manual?.g?.shaft||manual?.wood||manual?.onSand||manual?.held||manual&&!manual.sleeping&&!manual.supported;
     // The terrain triangles omit three-dimensional piles. Keep the actual
     // support while flying or resting above the terrain on packed sand.
     // A skipper and its load share the display bed, even during the lift.
     const supported=!offBed&&wash?.rotation&&!wash.skipper&&(wash.lift>0||sand?.shoreBed?.islands?.length&&reference>sand.height(wx,wz)+.01);
     root.shift=offBed||supported?0:this.contact.height(wx,wz)-reference;
     if(this.view.islandShore){
      const resting=!offBed&&!supported&&!wash?.skipper&&!root.fixed&&!root.grain?.gel;
      root.seatMat=resting&&root.wrackBank;
      // A log can bridge a hollow. Keep the physical support for sand and
      // perches, lowering the display only if the entire span is clear.
      const restingWood=root.woodSupport&&(!manual||manual.sleeping&&!manual.held&&!manual.onSand);
      root.restDrop=0;
      if(restingWood||resting&&(root.load||root.litter))seatLooseProp(root,this.contact);
     }
    }
    if(root!==e.anchor)e.anchor.shift=root.shift;
    let offset=root.seatMat||root.restDrop?displayShift(e):root.shift;
    if(e.grassRoot && (e.blade||e.grassRoot.bedY!=null) && e.benthic[3]<2 && !root.manual && !root.load && !root.recruit){
     // Each shoot has its own rhizome node. A bed ripple can hide a whole
     // short blade if every shoot inherits the height of the patch center.
     const node=e.grassRoot;
     if(node.contactStamp!==stamp){
      node.contactStamp=stamp;
      node.bedOffset=this.contact.height(node[0],node[2])-(node.bedY??node[1]);
     }
     offset=node.bedOffset;
    }
    const value=Math.fround(offset);
    if(value!==shift.array[i]){shift.array[i]=value;dirty=true;}
   }
   if(dirty)shift.needsUpdate=true;
   if(this.view.islandShore)contactLeaves(this,geometry,full);
  }
  const falls=this.view.sea?.pools?.falls;
  const water=this.view.sea?.shoreWater;
  if(falls?.length||water?.contacts.size||this.spillMesh?.visible){
   const sheets=fallingSheets(falls,this.view.camera.position,this.sheets??=[]);
   const fallsCount=sheets.length;
   water?.rows(this.view.camera.position,sheets);
   if(sheets.length&&!this.spillMesh){
    this.spillMesh=new T.Mesh(makePropsGeometry(),this.softMaterial);
    this.spillMesh.frustumCulled=false;
    this.spillMesh.renderOrder=this.softMesh.renderOrder;
    this.view.scene.add(this.spillMesh);
   }
   if(this.spillMesh)uploadPropRows(this.spillMesh,sheets);
   sheets.length=fallsCount;
  }
  if(this.carvings?.moving.length)this.carvings.updateMoving();
 }

 // The same independent seed produces a sparse draw-only ring. Never load
 // a distant physics tile, register a collider or bring a detached flake back
 // to its source. Only edited beds need the original indices for replay.
 _distantShelves(land,cx,cz,eye,keep){
  const cache=this.distantShelves,rad=Math.ceil((SHELF_RANGE+SHELF_REACH)/REED_TILE);
  if(this.shelfX!==cx||this.shelfZ!==cz||!cache.size){
   this.shelfX=cx;this.shelfZ=cz;
   for(const [key,t] of cache)if(Math.abs(t.x-cx)>rad||Math.abs(t.z-cz)>rad)cache.delete(key);
   for(let x=cx-rad;x<=cx+rad;x++)for(let z=cz-rad;z<=cz+rad;z++){
    if(!shelfRandom(land,x,z))continue;
    const key=x+','+z;
    if(!cache.has(key))cache.set(key,{x,z,key});
   }
  }
  const near=new Set(keep.map(t=>t.key));
  for(const entry of cache.values()){
   const {x,z,key}=entry;
   if(near.has(key))continue;
   this.bounds.min.set(x*REED_TILE-SHELF_REACH,-3,z*REED_TILE-SHELF_REACH);
   this.bounds.max.set((x+1)*REED_TILE+SHELF_REACH,3,(z+1)*REED_TILE+SHELF_REACH);
   if(this.bounds.distanceToPoint(eye)>SHELF_RANGE||!this.frustum.intersectsBox(this.bounds))continue;
   const cuts=this.cuts.get(key);
   if(!entry.tile||entry.edits!==(cuts?.length??0)){
    const chipped=cuts?.some(c=>c.flake);
    const tile=buildProps(land,x,z,this.crownsForTile,this.view.spectralOptics,true,false,!chipped,cuts);
    if(chipped)for(const cut of cuts)if(cut.flake)replayFracture(tile,cut);
    const bank=tile.groups.find(g=>g.outcrop);
    const ellipsoids=bank?bank.indices.map(i=>tile.ellipsoids[i]):[];
    for(const row of ellipsoids)row.shoreStone=true;
    entry.tile={groups:[],items:[],ellipsoids};
    entry.edits=cuts?.length??0;
   }
   if(entry.tile.ellipsoids.length)keep.push(entry);
  }
 }

 update(land, camera, dt = 0, sandTerrain = null) {
  this.land=land;this.sand=sandTerrain;
  if (!land) {this.mesh.visible = false; this.softMesh.visible = false;if(this.spillMesh)this.spillMesh.visible=false;return;}
  const sea = land.climate?.seaLevelOffset ?? 0;
  const water=this.view?.sea,u=this.uniforms;
  this.wrackSurfaces?.update(this.view.library?.materials);
  if(u?.benthicDay){
   u.benthicFeeding.value.set(this.view.activePhysics?.time??water?.time??0,Math.min(1,this.ecology?.resources?.plankton??1));
   u.benthicDay.value=land.climate?.dayOfYear??155;u.benthicDatum.value=sea;
   u.benthicHeading.value.set(water?.wx??0,water?.wz??0);
   benthicWave(water?.bands?.[0],water?.time??0,u.benthicWaveA.value);
   benthicWave(water?.bands?.[1],water?.time??0,u.benthicWaveB.value);
  }
  if (land.seed !== this.lastSeed) {
   this.hand=null;
   this.tiles.clear();this.distantShelves.clear();
   this.dynamicGroups.clear();
   this.leafContacts=null;this.spongeSurfaces?.clear();
   this.settledEdits.clear();this.cuts.clear();this.colonies?.clear();this.settlementBases=undefined;this.strandFragments?.clear();this.sensoryGrains?.clear();this.links=null;
   this._lastSandVersion = 0;
   this.signature = undefined;
   this.lastSeed = land.seed;
   this.lastStranding=0;this.exportedBells=0;
   this.lastCasing={shell:0,exuvia:0,carapace:0};
  }
  if (!sandTerrain && this.dynamicGroups.size > 0) {
   this.resetDisturbances();
  }
  if (sandTerrain && sandTerrain.version !== this._lastSandVersion) {
   this._lastSandVersion = sandTerrain.version;
   let activated=false;
   for (const [key, tile] of this.tiles.entries()) {
    for (const g of tile.groups || []) {
     if ((g.fixed&&!g.manual)||!originPresent(g,this.ecology)) continue;
     const current=g.manual;
     if(current?.held||water?.stones?.body(g))continue;
     if(g.timber){
      // A deposit covers the wood. Only loss of its footing wakes it.
      const x=g.x+(current?.dx??0),z=g.z+(current?.dz??0);
      if((current&&!current.sleeping)||sandTerrain.offset(x,z)>=-.012)continue;
      const state=current??this._activateGroup(key,tile,g);
      if(woodClearance(state,(u,v)=>sandTerrain.height(u,v))>.008){
       this.view.activePhysics?.shore?.strandBed?.remove(state.key);
       state.sleeping=false;state.embedded=false;activated=true;
      }
      continue;
     }
     const dx=current?.dx??0,dz=current?.dz??0;
     const changed=current?.sleeping&&!current.onSand&&Math.abs((sandTerrain.height?.(g.x+dx,g.z+dz)??land.height(g.x+dx,g.z+dz)+sandTerrain.offset(g.x+dx,g.z+dz))-g.baseH-current.dy-(g.seat??0))>.006;
     if(changed||(!current&&Math.abs(sandTerrain.offset(g.x+dx,g.z+dz))>.010)){
      const st = this._activateGroup(key, tile, g);
      st.sleeping = false;
      activated=true;
     }
    }
   }
   if(activated||!this.view.islandShore)this.signature = undefined;
  }
  if (this.dynamicGroups.size > 0 && dt > 0 && this.view.activePhysics?.shore?.props!==this) {
   if (this.stepDynamic(dt, land, sandTerrain)) {
    this.signature = undefined;
   }
  }
  camera.updateMatrixWorld();
  u.propEye?.value.copy(camera.position);
  this.uniforms.timberJoins?.refresh();
  const scale=this.view.beachDetail?pixelScale(this.view,camera):0;
  const medium=scale?waterDetail(this.view,camera.position):null;
  const level=medium?Math.round(medium.level*10):0;
  const originsVersion=this.ecology?.origins?.version;
  if(originsVersion!==this.originsVersion){this.originsVersion=originsVersion;this.signature=undefined;}
  const motionRevision=water?.stones?.motion?.revision;
  if(motionRevision!==this.motionRevision){this.motionRevision=motionRevision;this.signature=undefined;}
  if(scale!==this.lastScale||medium?.under!==this.lastUnder||level!==this.lastLevel){
   this.signature=undefined;this.lastScale=scale;this.lastUnder=medium?.under;this.lastLevel=level;
  }
  if (
   this.signature !== undefined &&
   camera.matrixWorld.equals(this.lastCamWorld) &&
   camera.projectionMatrix.equals(this.lastCamProj)
  ) {
   refreshGrass(this.mesh,this.ecology,land,water);
   refreshGrass(this.softMesh,this.ecology,land,water);
   this.updateWash(land,sandTerrain);
   this.updateContact(land,camera.position,sandTerrain);
   this.mesh.visible = this.mesh.geometry.instanceCount > 0||!!this.carvings?.active.size;
   this.softMesh.visible = this.softMesh.geometry.instanceCount > 0;
   return;
  }

  const eye = camera.position;
  const ex = eye.x, ey = eye.y, ez = eye.z;
  const cx = Math.floor(ex / REED_TILE), cz = Math.floor(ez / REED_TILE);
  this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const tilePad=2+MAX_SWASH_TRAVEL;
  const rad = Math.ceil((PROP_MAX_DIST + tilePad) / REED_TILE);
  const keep = [];
  // A moved clump still owns geometry in its birth tile. Stream that tile
  // by the new position as well, including when returning from far away.
  const displaced=new Set();
  for(const st of this.heldFronds??[])displaced.add(st.tileKey);
  water?.stones?.includeSources(displaced,ex,ez,PROP_MAX_DIST+tilePad);
  for(const [id,edit] of this.settledEdits.nearby(ex,ez,PROP_MAX_DIST+tilePad)){
   if(Math.hypot(edit.x-ex,edit.z-ez)<PROP_MAX_DIST+tilePad)displaced.add(id.split(':')[0]);
  }
  for(const st of this.dynamicGroups.values()){
   if(!st.sleeping)displaced.add(st.key.split(':')[0]);
  }
  const includeTile=(x,z)=>{
    const key=x+','+z;
    const tile=this._loadTile(key,land,sandTerrain);
    if (tile.ellipsoids.length || tile.items.length) keep.push({key, tile});
  };
  // A tile on a summit can be wholly above the old 8 m canopy box.
  const mounds=this.view.islandShore?sitesNear(land,ex,ez,PROP_MAX_DIST+60):[];
  if (ey < 140 && ey > -40) {
   for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
    const x = cx + i, z = cz + j;
    const pad=this.view.islandShore&&shelfRandom(land,x,z)?Math.max(SHELF_REACH,tilePad):tilePad;
    this.bounds.min.set(x * REED_TILE - pad, this.view.islandShore?-13:-7, z * REED_TILE - pad);
    const onTop=mounds.some(s=>Math.abs(s.x-(x+.5)*REED_TILE)<46&&Math.abs(s.z-(z+.5)*REED_TILE)<46);
    this.bounds.max.set((x + 1) * REED_TILE + pad, onTop?20:8, (z + 1) * REED_TILE + pad);
    if (this.bounds.distanceToPoint(eye) > PROP_MAX_DIST || !this.frustum.intersectsBox(this.bounds)) continue;
    if(!displaced.has(x+','+z))includeTile(x,z);
   }
  }
  for(const key of displaced)includeTile(...key.split(',').map(Number));
  if(this.view.islandShore&&scale&&Math.abs(ey)<SHELF_RANGE+3)
   this._distantShelves(land,cx,cz,eye,keep);
  camera.getWorldDirection(this.camDir);
  const dirQuant = [Math.round(this.camDir.x * 16), Math.round(this.camDir.y * 16), Math.round(this.camDir.z * 16)].join(',');
  const quant=scale?4:1;
  const sig = [Math.floor(ex*quant), Math.floor(ey*quant), Math.floor(ez*quant)].join(',') + '/' + dirQuant + '/' + keep.map(t => t.key).join('|') + '/' + land.seed;
  if (sig === this.signature) {
   refreshGrass(this.mesh,this.ecology,land,water);
   refreshGrass(this.softMesh,this.ecology,land,water);
   this.updateWash(land,sandTerrain);
   this.updateContact(land,camera.position,sandTerrain);
   this.lastCamWorld.copy(camera.matrixWorld);
   this.lastCamProj.copy(camera.projectionMatrix);
   return;
  }
  this.signature = sig;
  this.lastCamWorld.copy(camera.matrixWorld);
  this.lastCamProj.copy(camera.projectionMatrix);

  for (const key of this.tiles.keys()) {
   const [x, z] = key.split(',').map(Number);
   if (!displaced.has(key)&&(Math.abs(cx - x) > rad || Math.abs(cz - z) > rad)) {
    const tile=this.tiles.get(key);
    if(tile.fireSites?.some(s=>s.burning||s.t>350)||tile.groups.some(g=>g.manual?.water))continue;
    if(tile.groups.some(g=>g.cord?.bend&&g.manual&&!g.manual.sleeping))continue;
    this.tiles.delete(key);
    const pref = key + ':';
    for (const dk of this.dynamicGroups.keys()) {
     if (dk.startsWith(pref)) this.dynamicGroups.delete(dk);
    }
   }
  }

  const planes = this.frustum.planes;
  const p0 = planes[0], p1 = planes[1], p2 = planes[2], p3 = planes[3], p4 = planes[4], p5 = planes[5];
  const n0x = p0.normal.x, n0y = p0.normal.y, n0z = p0.normal.z, c0 = p0.constant;
  const n1x = p1.normal.x, n1y = p1.normal.y, n1z = p1.normal.z, c1 = p1.constant;
  const n2x = p2.normal.x, n2y = p2.normal.y, n2z = p2.normal.z, c2 = p2.constant;
  const n3x = p3.normal.x, n3y = p3.normal.y, n3z = p3.normal.z, c3 = p3.constant;
  const n4x = p4.normal.x, n4y = p4.normal.y, n4z = p4.normal.z, c4 = p4.constant;
  const n5x = p5.normal.x, n5y = p5.normal.y, n5z = p5.normal.z, c5 = p5.constant;

  let rows = [];
  let softRows = [];
  const turf=[],carvings=[];
  const items = [];
  this.movingRows=[];this.gelRows=[];
  for (const {key,tile} of keep) {
   for(const g of tile.groups??[]){
    if(g.grain&&g.indices.length&&!g.load){
     const load=bindBedload(tile,g);
     load.manual=this.dynamicGroups.get(key+':'+g.id);
    }
   }
   for (const e of tile.ellipsoids) {
    if(e.wallOnly||withdrawn(e)||missingLeaf(tile,e))continue;
    if((e.anchor?.origin||e.anchor?.emptyShell||e.anchor?.whorl)&&!originPresent(e.anchor,this.ecology))continue;
    const body=e.movingPart&&water?.stones?.body(e.movingPart.load.group);
    const dx=e.cx+(body?.dx??0)-ex,dy=(body&&!body.held?(body.floor??e.cy)+body.lift:e.cy)-ey,dz=e.cz+(body?.dz??0)-ez;
    const motionPad=e.movingPart?MAX_SWASH_TRAVEL:0;
    let range=Math.abs(e.maxRange);
    if(scale&&e.maxRange>0){
     range=Math.max(range,Math.min(PROP_MAX_DIST,(e.anchor?.r??e.boundR)*scale*.62));
     // Some long trunks had authored ranges beyond the tile they live in.
     // Complete their fade before eviction, even at a corner of the tile.
     if(this.view.islandShore)range=e.anchor?.outcrop&&!e.anchor.stela?SHELF_RANGE:Math.min(range,PROP_MAX_DIST);
    }
    const lim = range + 2 + motionPad;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > lim * lim) continue;
    // Keep original tiles, contact and pickup records. Only omit draw rows
    // beyond the fully opaque water path, allowing for bed edits and motion.
    if(medium?.under&&e.cy+e.boundR<medium.level&&d2>(WATER_REACH+2+e.boundR+motionPad)**2)continue;
    const pad = motionPad + e.boundR + Math.max(1.5, Math.sqrt(d2) * 0.14);
    if (!body&&(
     n0x * e.cx + n0y * e.cy + n0z * e.cz + c0 < -pad ||
     n1x * e.cx + n1y * e.cy + n1z * e.cz + c1 < -pad ||
     n2x * e.cx + n2y * e.cy + n2z * e.cz + c2 < -pad ||
     n3x * e.cx + n3y * e.cy + n3z * e.cz + c3 < -pad ||
     n4x * e.cx + n4y * e.cy + n4z * e.cz + c4 < -pad ||
     n5x * e.cx + n5y * e.cy + n5z * e.cz + c5 < -pad
    )) continue;
    if(e.carving&&this.carvings){carvings.push(e);if(!e.movingPart)continue;}
    if(e.bedding&&e.anchor.outcrop&&!e.anchor.stela&&d2<(turfRange+e.boundR+2)**2){
     for(const blade of ledgeFringe(e,tile))if(!blade.anchor.manual&&d2<(blade.maxRange+e.boundR+2)**2)turf.push(blade);
    }
    if(e.movingPart){
     if(e.gel){this.gelRows.push(e.movingPart);continue;}
     this.movingRows.push(range!==e.maxRange?{...e.movingPart,source:{...e,maxRange:range}}:e.movingPart);
     if(e.anchor?.wrackBank&&d2<(FROND_RANGE+motionPad+2)**2){
      for(const part of wrackFronds(e)){
       if(d2<(part.source.maxRange+motionPad+2)**2)this.movingRows.push(part);
      }
     }
    }
    else if (e.maxRange < 0) softRows.push(e);
    else if(e.axialShare)rows.push(timberSkin(e,range));
    else {
     rows.push(range!==e.maxRange?{...e,maxRange:range}:e);
     if(e.nextSpan)rows.push(range!==e.maxRange?{...e.nextSpan,maxRange:range}:e.nextSpan);
    }
   }
   for (const it of tile.items) {
    if(!originPresent(it.anchor,this.ecology))continue;
    const body=it.load&&water?.stones?.body(it.load.group);
    if(Math.hypot(it.x+(body?.dx??0)-ex,it.z+(body?.dz??0)-ez)<=55+(it.load?MAX_SWASH_TRAVEL:0))items.push(it);
   }
  }
  this.visibleItems = items;
  if(scale){
   const compact=this.view.beachDetail.compactMidrange;
   rows=reduceProps(rows,eye,scale,false,medium,compact,!!this.view.islandShore);
   softRows=reduceProps(softRows,eye,scale,false,medium,compact);
   this.movingRows=reduceProps(this.movingRows,eye,scale,true,medium,compact,!!this.view.islandShore);
  }
  if(this.view.islandShore&&land.barrierRunup)drawRhizomes(this.tiles,land,eye,this.frustum,rows,appendProp);
  if(this.view.islandShore)drawHuts(land,eye,rows,this.view.library);
  this.turf=turf;this.turfFirst=rows.length;
  for(const blade of turf)rows.push(blade);
  for(const st of this.heldFronds??[])for(const e of st.g.rows)rows.push(e);
  // updateWash writes all moving poses into the contiguous tail.
  for(const part of this.movingRows)rows.push(part.source);
  uploadPropRows(this.mesh, rows);
  if(carvings.length||this.carvings?.active.size){
   this.carvings.update(carvings,eye);
   if(carvings.length)this.mesh.visible=true;
  }
  this.uniforms.timberJoins?.upload(this.mesh.geometry,rows,eye,scale,this.timberWeather);
  this.view.islandShore?.rocks?.upload(this.mesh.geometry,rows);
  for(const part of this.gelRows)softRows.push(part.source);
  uploadPropRows(this.softMesh, softRows);
  this.updateWash(land,sandTerrain,true);
  refreshGrass(this.mesh,this.ecology,land,water);
  refreshGrass(this.softMesh,this.ecology,land,water);
  this.updateContact(land,camera.position,sandTerrain,true);
 }

 pick(ray, nearest, grab=false) {
  // A colony's label sphere can cover empty water or miss a long branch.
  // On a deliberate grab, intersect the transformed lobes themselves.
  const liveShore=this.view?.islandShore,lobe={};
  if(grab||liveShore){
   const transform=new T.Matrix4(),inverse=new T.Matrix4(),local=new T.Ray();
   const unit=new T.Sphere(new T.Vector3(),1),hit=new T.Vector3();
   for(const tile of this.tiles.values())for(const g of liveShore?selectable(tile,ray,this.view.sea):tile.groups){
    if(g.fixed?!grab&&!(liveShore&&(g.sections||g.stela)):!liveShore)continue;
    if(g.site){
     hit.set(g.x,g.baseH+(g.shift??0),g.z);
     if(ray.distanceSqToPoint(hit)>(g.r+.08)**2)continue;
    }
    const it=g.site?g.item:g.frond?{materialId:g.materialId,label:'Intertidal algal turf'}:tile.items[g.itemIndices[0]]??(liveShore&&g.grain?.stone?stoneLabel(g.grain):null);
    if(!it||liveShore&&(!wrackSize(g,this.ecology)||!presentLayer(g,this.ecology,this.view.sea?.stones)))continue;
    const leaves=liveShore&&(this.view.liveStudio||this.view.activePhysics?.shore)&&leafGroup(tile,g)?pickLeaves(this,tile,g,ray):null;
    for(const i of leaves?leaves.keys():g.indices){
     const source=g.frond||g.site?g.rows[i]:tile.ellipsoids[Math.floor(i)];
     if(withdrawn(source)||missingLeaf(tile,source))continue;
     const e=leaves?.get(i)??(liveShore?displayedLobe(source,lobe):posedLobe(source,g.shift??0,lobe)),y=e.cy;
     hit.set(e.cx,y,e.cz);
     if(hit.distanceToSquared(ray.origin)>(Math.abs(e.maxRange)+2)**2||ray.distanceSqToPoint(hit)>e.boundR**2)continue;
     transform.set(e.ax,e.bx,e.nx,e.cx,e.ay,e.by,e.ny,y,e.az,e.bz,e.nz,e.cz,0,0,0,1);
     if(!transform.determinant())continue;
     local.copy(ray).applyMatrix4(inverse.copy(transform).invert());
     if(!(e.planes?hitCell(local,e.planes,hit,source.carving):local.intersectSphere(unit,hit)))continue;
     hit.applyMatrix4(transform);
     const distance=hit.distanceTo(ray.origin);
     if(!nearest||distance<nearest.distance)nearest={point:hit.clone(),normal:new T.Vector3(0,1,0),distance,materialId:it.materialId,propLabel:it.label??PROP_LABELS[it.materialId],propGroup:g,propSlot:leaves||g.weave?i:undefined,propSection:source.section};
    }
   }
  }
  const p = new T.Vector3(), q = new T.Vector3();
  for (const it of this.visibleItems) {
   if(grab&&it.anchor?.fixed||liveShore&&it.anchor&&(!it.anchor.fixed||it.anchor.sections||it.anchor.stela))continue;
   const size=wrackSize(it.anchor,this.ecology);
   if(!size)continue;
   const wash=it.load?.pose;
   p.set(it.x+(wash?.dx??0), it.y+(wash?.dy??0)+(it.anchor?.shift??0), it.z+(wash?.dz??0));
   if (ray.distanceSqToPoint(p) > it.r * it.r * size * size) continue;
   ray.closestPointToPoint(p, q);
   const dist = q.distanceTo(ray.origin);
   if (nearest && nearest.distance <= dist) continue;
   nearest = {point: q.clone(), normal: new T.Vector3(0, 1, 0), distance: dist, materialId: it.materialId, propLabel: it.label,propGroup:it.anchor};
  }
  return liveShore?pickHut(this.land,ray,nearest):nearest;
 }

  dispose() {
   this.uniforms.timberJoins?.dispose();
   this.carvings?.dispose();
   this.mesh.removeFromParent();
   this.mesh.geometry.dispose();
   this.mesh.material.dispose();
   this.spillMesh?.removeFromParent();
   this.spillMesh?.geometry.dispose();
   this.softMesh.removeFromParent();
   this.softMesh.geometry.dispose();
   this.softMaterial.dispose();
   this.shadowMaterial.dispose();
   this.tiles.clear();this.distantShelves.clear();
  }

  drawShadows(renderer, shadowCamera) {
   if (!this.mesh.visible || !this.mesh.geometry.instanceCount&&!this.carvings?.active.size) return;
   const orig = this.mesh.material;
   this.mesh.material = this.shadowMaterial;
   this.carvings?.shadows(true);
   renderer.render(this.mesh, shadowCamera);
   this.carvings?.shadows(false);
   this.mesh.material = orig;
  }
 }
