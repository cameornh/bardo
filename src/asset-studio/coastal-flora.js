// Procedural coastal dune, swale, marsh and back-barrier scrub flora calibrated
// to St. Andrews State Park / Shell Island, Florida (FNAI / UF-IFAS SGEB-75).
// Every species builds editable capsule stems, biomechanically scaled flexure joints,
// and surface-anchored Gaussian ribbon/dab attachments obeying all studio limits.
import {Euler, Quaternion, Vector3} from 'three';
import {material, part, stamp, LIMITS} from './model.js';
import {randomSequence} from './family.js';
import {brushFrame} from './gaussian-marks.js';
import {buildPalm, palmProfiles} from './coastal-palms.js';
import {nectarGuilds} from './coastal-phenology.js';
import {marshScale} from './salt-marsh.js';
import {jointDefaults} from './physics-data.js';
import {wrackMaterials} from './wrack-materials.js';

const TAU = 2 * Math.PI;
const GOLDEN = 2.399963229728653;
const UP = new Vector3(0, 1, 0);
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
const centered = rng => rng() + rng() - 1;
const gauss = (x, center, width) => Math.exp(-0.5 * ((x - center) / Math.max(1e-4, width)) ** 2);
const band = (x, lo, hi, soft = 0.25) => smooth((x - lo) / soft + 0.5) * smooth((hi - x) / soft + 0.5);

export const BITTER_PANIC_COLOR = '#80896d';

export function installCoastalMaterials(library,live=false) {
 // Update Wind Garden sand to bright Panhandle Appalachian quartz sugar-sand,
 // and ocean/swale water to clear Gulf emerald-turquoise.
 const sand = library.materials.find(m => m.id === 'sand');
 if (sand) {
  Object.assign(sand, {
   color: '#e8dec8', roughness: 0.94, grainDepth: 1.4, grainLength: 0.04, grainScale: 1.5,
   porosity: 0.40, permeability: 2e-10
  });
 }
 const water = library.materials.find(m => m.id === 'water');
 if (water) {
  Object.assign(water, {
   color: '#1da19c', absorption: 0.34, scattering: 0.13, opacity: 0.46, organicLoad: 0.24, roughness: 0.05
  });
 }

 const existing = new Set(library.materials.map(m => m.id));
 const fibre = library.materials.find(m => m.id === 'reed');
 const baseHerb = {
  porosity: 0.42, fuelEnergy: 1.5e7, burnRate: 0.02, smokeYield: 0.06,
  grainLength: 0.92, grainDepth: 1.0, roughness: 0.74, youngModulus: 8.4e7,
  tensileStrength: 4.5e6, yieldStress: 2.7e6, adhesion: 2.4e5, cohesion: 12000,
  density: 360, moisture: 0.14, waterAffinity: 0.48
 };
 if (fibre) Object.assign(fibre, {color: '#6a7e45', roughness: 0.72});

 const defs = [
  ['reed-blade', 'Reed blade', '#527839', {...baseHerb, roughness: 0.66, moisture: 0.28}],
  ['reed-husk', 'Reed husk', '#c4a86e', {...baseHerb, roughness: 0.90, moisture: 0.07, burnRate: 0.042, density: 270}],
  ['dune-culm', 'Sea-oat culm', '#7c8f52', {...baseHerb, density: 390, youngModulus: 1.4e8, roughness: 0.68, moisture: 0.14, grainLength: 0.95}],
  ['sea-oat-plume', 'Sea-oat spikelet', '#dcc27e', {...baseHerb, density: 260, roughness: 0.86, moisture: 0.06, burnRate: 0.048, fuelEnergy: 1.65e7}],
  ['glaucous-blade', 'Glaucous grass blade', '#5a867b', {...baseHerb, density: 370, roughness: 0.56, waterAffinity: 0.22, moisture: 0.24}],
  ['succulent-leaf', 'Coastal succulent', '#3f7840', {...baseHerb, density: 760, youngModulus: 4.8e7, tensileStrength: 2.2e6, roughness: 0.34, porosity: 0.62, moisture: 0.72, waterContent: 0.68, burnRate: 0.004, fuelEnergy: 4.5e6, waterAffinity: 0.68}],
  ['elder-leaf', 'Beach elder foliage', '#7c9b47', {...baseHerb, density: 620, youngModulus: 6.2e7, roughness: 0.52, moisture: 0.54, waterContent: 0.48, burnRate: 0.008, fuelEnergy: 8.0e6}],
  ['woolly-leaf', 'Pubescent goldenaster leaf', '#97a894', {...baseHerb, density: 350, roughness: 0.94, fiberLength: 0.008, moisture: 0.18, grainDepth: 1.8}],
  ['rush-stem', 'Black needlerush culm', '#42543a', {...baseHerb, density: 480, youngModulus: 2.6e8, tensileStrength: 9.0e6, roughness: 0.64, moisture: 0.34}],
  ['rush-tip', 'Needlerush bract', '#664e34', {...baseHerb, density: 340, roughness: 0.88, moisture: 0.12}],
  ['palmetto-frond', 'Saw palmetto frond', '#466f4f', {...baseHerb, density: 510, youngModulus: 2.8e8, tensileStrength: 1.1e7, roughness: 0.54, moisture: 0.22, fuelEnergy: 1.9e7, burnRate: 0.036}],
  ['rosemary-needle', 'Florida rosemary', '#4f6348', {...baseHerb, density: 460, youngModulus: 1.8e8, roughness: 0.78, moisture: 0.14, fuelEnergy: 2.1e7, burnRate: 0.055, smokeYield: 0.09}],
  ['scrub-bark', 'Coastal oak bark', '#74685c', {...baseHerb, density: 780, youngModulus: 7.5e9, tensileStrength: 1.8e7, yieldStress: 2.6e7, adhesion: 2.4e6, fractureGrain: 0.82, roughness: 0.92, grainDepth: 3.4, moisture: 0.15, fuelEnergy: 1.7e7, burnRate: 0.018}],
  ['oak-leaf', 'Sand live oak leaf', '#3d5a37', {...baseHerb, density: 580, youngModulus: 3.2e8, roughness: 0.50, moisture: 0.28, fuelEnergy: 1.65e7, burnRate: 0.025}],
  ['pine-bark', 'Coastal pine bark', '#6b4f3d', {...baseHerb, density: 740, youngModulus: 8.5e9, tensileStrength: 2.0e7, yieldStress: 2.8e7, adhesion: 2.6e6, fractureGrain: 0.85, roughness: 0.94, grainDepth: 3.8, moisture: 0.14, fuelEnergy: 1.85e7, burnRate: 0.022}],
  ['pine-needle', 'Pine needle fascicle', '#2c4e2c', {...baseHerb, density: 490, youngModulus: 3.0e8, roughness: 0.54, moisture: 0.24, fuelEnergy: 2.05e7, burnRate: 0.045, smokeYield: 0.08}],
  ['myrtle-leaf', 'Wax myrtle foliage', '#576e3e', {...baseHerb, density: 510, youngModulus: 2.4e8, roughness: 0.56, moisture: 0.26, fuelEnergy: 1.95e7, burnRate: 0.042}],
  ['vine-stem', 'Succulent stolon', '#7d5d46', {...baseHerb, density: 680, youngModulus: 5.2e7, roughness: 0.62, moisture: 0.60, waterContent: 0.54, burnRate: 0.006, fuelEnergy: 6.5e6}],
  ['dune-bloom-rose', 'Morning-glory petal', '#c9428f', {...baseHerb, density: 290, roughness: 0.48, moisture: 0.52, burnRate: 0.009, fuelEnergy: 6.0e6}],
  ['dune-bloom-gold', 'Dune ray blossom', '#eab924', {...baseHerb, density: 290, roughness: 0.60, moisture: 0.36, burnRate: 0.012, fuelEnergy: 7.0e6}],
  ['cactus-fruit', 'Prickly pear tuna', '#a53447', {...baseHerb, density: 790, roughness: 0.45, moisture: 0.74, waterContent: 0.72, burnRate: 0.003, fuelEnergy: 4.0e6}],
  ['driftwood', 'Bleached driftwood', '#b7b2a6', {...baseHerb, density: 480, youngModulus: 6.8e9, tensileStrength: 1.4e7, yieldStress: 2.0e7, fractureGrain: 0.92, grainLength: 0.96, grainDepth: 3.8, roughness: 0.92, moisture: 0.08, fuelEnergy: 1.65e7, burnRate: 0.024}],
  ['shell-calc', 'Shell calcite', '#ebe5d8', {porosity: 0.02, density: 2650, youngModulus: 6e10, tensileStrength: 4e6, yieldStress: 2.5e7, cohesion: 5e6, adhesion: 2e6, roughness: 0.42, grainDepth: 0.6, moisture: 0.02, fuelEnergy: 0, burnRate: 0}],
  ['coquina-rock', 'Coastal limestone', '#b5aa96', {porosity: 0.18, density: 2350, youngModulus: 3.5e10, crackOpening: .00004, tensileStrength: 2.5e6, yieldStress: 1.8e7, cohesion: 3e6, adhesion: 1.5e6, roughness: 0.88, grainDepth: 4.0, moisture: 0.06, fuelEnergy: 0, burnRate: 0}],
  ['pebble-quartz', 'Beach quartz pebble', '#9a9387', {porosity: 0.01, density: 2620, youngModulus: 7e10, crackOpening: .000012, tensileStrength: 6e6, yieldStress: 3.5e7, cohesion: 8e6, adhesion: 2e6, roughness: 0.58, grainDepth: 1.1, moisture: 0.01, fuelEnergy: 0, burnRate: 0}],
  ['pebble-dark', 'Dark mineral pebble', '#383532', {porosity: 0.01, density: 2950, youngModulus: 7.5e10, tensileStrength: 7e6, yieldStress: 4e7, cohesion: 9e6, adhesion: 2e6, roughness: 0.62, grainDepth: 1.3, moisture: 0.01, fuelEnergy: 0, burnRate: 0}],
  ...wrackMaterials.map(({id,name,color,properties})=>[id,name,color,{...baseHerb,...properties}]),
  ['seagrass-bed', 'Submerged turtle grass', '#2d5431', {...baseHerb, density: 920, roughness: 0.42, moisture: 0.86, waterContent: 0.82, fuelEnergy: 4e6, burnRate: 0.002}],
  ['sand-dollar', 'Sand dollar test', '#eae6dc', {porosity: 0.14, density: 2300, youngModulus: 4e10, tensileStrength: 2e6, yieldStress: 1.2e7, cohesion: 3e6, adhesion: 1e6, roughness: 0.72, grainDepth: 0.8, moisture: 0.02, fuelEnergy: 0, burnRate: 0}],
  ['sea-star', 'Dried sea star', '#9f7856', {porosity: 0.22, density: 1450, youngModulus: 1.5e9, tensileStrength: 2e6, yieldStress: 6e6, cohesion: 1e6, adhesion: 5e5, roughness: 0.78, grainDepth: 1.6, moisture: 0.08, fuelEnergy: 8e6, burnRate: 0.01}],
  ['pine-cone', 'Fallen pine cone', '#5d432e', {...baseHerb, density: 620, youngModulus: 4.5e9, roughness: 0.88, moisture: 0.11, fuelEnergy: 1.95e7, burnRate: 0.032}],
  ['sea-rocket-bloom', 'Sea rocket petal', '#d9b8e3', {...baseHerb, density: 280, roughness: 0.50, moisture: 0.50, burnRate: 0.008, fuelEnergy: 5.5e6}],
  ['bluestem-copper', 'Gulf bluestem plume', '#a86544', {...baseHerb, density: 310, roughness: 0.82, moisture: 0.09, burnRate: 0.044, fuelEnergy: 1.6e7}],
  ['purslane-stem', 'Sea purslane stolon', '#9d4b4a', {...baseHerb, density: 740, youngModulus: 4.6e7, roughness: 0.48, moisture: 0.66, waterContent: 0.62, burnRate: 0.005, fuelEnergy: 5.0e6}],
  ['cordgrass-blade', 'Smooth cordgrass blade', '#63823d', {...baseHerb, density: 420, youngModulus: 1.8e8, roughness: 0.62, moisture: 0.36, waterAffinity: 0.64}],
  ['palm-trunk', 'Cabbage palm trunk', '#847768', {...baseHerb, density: 680, youngModulus: 6.5e9, tensileStrength: 1.6e7, yieldStress: 2.4e7, adhesion: 2.2e6, fractureGrain: 0.86, roughness: 0.94, grainDepth: 4.2, moisture: 0.18, fuelEnergy: 1.65e7, burnRate: 0.016}],
  ['sunflower-leaf', 'Dune sunflower leaf', '#476e36', {...baseHerb, density: 460, roughness: 0.66, moisture: 0.28, burnRate: 0.018, fuelEnergy: 1.2e7}],
  ['shoal-grass', 'Shoal grass (Halodule)', '#4c7b38', {...baseHerb, density: 910, roughness: 0.44, moisture: 0.86, waterContent: 0.82, fuelEnergy: 4e6, burnRate: 0.002}],
  ['manatee-grass', 'Manatee grass (Syringodium)', '#5c853a', {...baseHerb, density: 910, roughness: 0.40, moisture: 0.86, waterContent: 0.82, fuelEnergy: 4e6, burnRate: 0.002}],
  ['limestone-ledge', 'Karstic Gulf limestone', '#8b8473', {porosity: 0.22, density: 2380, youngModulus: 3.8e10, tensileStrength: 2.8e6, yieldStress: 2.0e7, cohesion: 3.5e6, adhesion: 1.6e6, roughness: 0.90, grainDepth: 4.4, moisture: 0.18, fuelEnergy: 0, burnRate: 0}],
  ['sea-sponge', 'Gulf loggerhead sponge', '#986434', {porosity: 0.72, density: 1080, youngModulus: 1.2e6, roughness: 0.82, moisture: 0.82, waterContent: 0.78, fuelEnergy: 3e6, burnRate: 0.002}],
  ['sea-whip', 'Sea-whip gorgonian', '#9d6c32', {porosity: 0.18, density: 1220, youngModulus: 8.0e7, roughness: 0.56, moisture: 0.68, fuelEnergy: 4e6, burnRate: 0.004}],
  ['benthic-algae', 'Benthic marine macroalgae', '#5a312c', {...baseHerb, density: 940, roughness: 0.46, moisture: 0.88, waterContent: 0.84, fuelEnergy: 4e6, burnRate: 0.002}],
  ['live-sand-dollar', 'Live keyhole sand dollar', '#3d3a2c', {porosity: 0.08, density: 2250, youngModulus: 3.2e10, tensileStrength: 2.5e6, roughness: 0.76, moisture: 0.35, fuelEnergy: 0, burnRate: 0}],
  ['pen-shell', 'Stiff pen shell (Atrina)', '#302824', {porosity: 0.03, density: 2620, youngModulus: 5.5e10, tensileStrength: 4.5e6, roughness: 0.38, moisture: 0.20, fuelEnergy: 0, burnRate: 0}],
  ['crab-chitin', 'Crustacean carapace', '#b8a991', {porosity: 0.06, density: 1420, youngModulus: 2.8e9, tensileStrength: 1.2e7, roughness: 0.36, moisture: 0.28, fuelEnergy: 6e6, burnRate: 0.008}],
  ['fish-scale', 'Pelagic fish scales', '#9fb4bd', {porosity: 0.04, density: 1060, youngModulus: 6.5e7, roughness: 0.20, moisture: 0.72, waterContent: 0.68, fuelEnergy: 5e6, burnRate: 0.004}],
  ['insect-chitin', 'Coastal insect chitin', '#383630', {porosity: 0.08, density: 1180, youngModulus: 3.5e9, tensileStrength: 1.5e7, roughness: 0.38, moisture: 0.18, fuelEnergy: 9e6, burnRate: 0.02}],
  ['muhly-plume', 'Gulf muhly plume', '#b8688c', {...baseHerb, density: 260, roughness: 0.84, moisture: 0.10, burnRate: 0.044, fuelEnergy: 1.55e7}],
  ['broomsedge-straw', 'Broomsedge straw', '#c89c56', {...baseHerb, density: 310, roughness: 0.85, moisture: 0.08, burnRate: 0.046, fuelEnergy: 1.65e7}],
  ['pennywort-green', 'Dune pennywort leaf', '#4e8a3c', {...baseHerb, density: 680, youngModulus: 5.0e7, roughness: 0.32, porosity: 0.56, moisture: 0.68, waterContent: 0.64, burnRate: 0.005, fuelEnergy: 5.5e6}],
  ['lupine-blue', 'Gulf lupine petal', '#6e78c8', {...baseHerb, density: 290, roughness: 0.50, moisture: 0.48, burnRate: 0.010, fuelEnergy: 6.2e6}]
 ];

 // Color variants inherit the physical properties of their parent material.
 for (const [id,name,parent,tint] of [
  ['reef-chip','Eroded limestone','limestone-ledge'],
  ['pore-sponge','Porous reef sponge','sea-sponge'],
  ['algal-crust','Encrusting algae','benthic-algae'],
  ['ribbed-valve','Ribbed shell valve','shell-calc'],
  ['shell-grit','Broken shell gravel','shell-calc'],
  ['panic-blade','Bitter panicgrass blade','glaucous-blade',BITTER_PANIC_COLOR],
  ...live?[
   ['star-grass','Star grass','shoal-grass','#6ca03e'],
   ['widgeon-grass','Widgeon grass','shoal-grass','#639832'],
   ['red-stem','Red succulent stem','vine-stem','#ae4041'],
   ['herb-stem','Green herb stem','vine-stem','#84a343'],
   ['berry-pulp','Berry pulp','cactus-fruit','#ee8722']
  ]:[]
 ]) {
  const [, ,color,opts]=defs.find(([key])=>key===parent);
  defs.push([id,name,tint??color,opts]);
 }

 if(live){
  const algal=defs.find(([id])=>id==='benthic-algae');
  defs.push(['waxy-leaf','Leathery evergreen leaf','#33552a',{...baseHerb,density:540,
   youngModulus:3.1e8,roughness:.29,backColor:'#a66c34',backRoughness:.86,moisture:.29,waterAffinity:.16}],
   ['waxy-tepal','Waxy tepal','#fff8df',{...baseHerb,density:355,roughness:.46,
    moisture:.62,waterAffinity:.29,youngModulus:4.1e7}]);
  // Bulk properties of porous, tangled strands, including air between shoots.
  defs.push(['spanish-moss','Spanish moss','#a3a789',{...baseHerb,density:62,porosity:.88,
   fiberLength:.24,roughness:.85,moisture:.33,youngModulus:4e6,tensileStrength:8e5}]);
  defs.push(['sea-lettuce','Sea lettuce','#75af35',algal[3]]);
  // Imagined resinous protein axis. A low-soot vapour and a blue
  // trace emitter use the same spectral and thermal paths as other fuels.
  const axis={...baseHerb,density:840,porosity:.24,roughness:.67,moisture:.24,
   thermalConductivity:.55,ignitionTemperature:515,fuelEnergy:2.55e7,burnRate:.006,smokeYield:.001,
   flameEmitter:'blue',flameStrength:.86};
  defs.push(['palm-thatch','Palm thatch','#bfa574',{...baseHerb,density:135,porosity:.72,
   roughness:.92,moisture:.10,fiberLength:.4,youngModulus:4e7,tensileStrength:1.2e6,fuelEnergy:1.9e7,burnRate:.036}]);
  defs.push(['crown-coral','Salmon crown coral','#f96253',axis],
   ['white-coral','White antler coral','#e4eeeb',{...axis,fuelEnergy:0,burnRate:0,flameStrength:0}]);
  defs.push(['mermaids-wineglass','Mermaid’s wineglass','#a2d677',algal[3]],
   ['green-sea-grapes','Green sea grapes','#67a62b',algal[3]]);
 }
 for (const [id, name, color, opts] of defs) {
  const idx = library.materials.findIndex(m => m.id === id);
  if (idx >= 0) {
   if(live&&wrackMaterials.some(m=>m.id===id))continue;
   Object.assign(library.materials[idx], {color, ...opts});
  } else if (library.materials.length < LIMITS.materials) {
   library.materials.push(material(id, name, color, opts));
   existing.add(id);
  }
 }
}

export {makeSegment,mountOnCapsule,addRibbon,addDab,axisVec,worldDirToLocal};
function makeSegment(id, name, start, direction, length, radius, parentId, materialId, stiffness, damping, breakForce) {
 const r = Math.max(0.025, radius);
 const L = Math.max(0.052, length);
 const dir = direction.clone().normalize();
 const rot = new Quaternion().setFromUnitVectors(UP, dir);
 const rod = stamp('capsule', 'add', [0, L * 0.5, 0], [r, L * 0.5, r], materialId, 0);
 const section = part(name, [rod]);
 section.id = id;
 section.transform.position = start.toArray();
 section.transform.rotation = new Euler().setFromQuaternion(rot).toArray().slice(0, 3).map(x => x * 180 / Math.PI);
 section.joint = {
  ...jointDefaults(),
  parentId,
  anchor: start.toArray(),
  type: 'flexure',
  looseness: 0,
  stiffness: clamp(stiffness, 1.5, 450000),
  damping: clamp(damping, 0.15, 65000),
  breakForce: clamp(breakForce, 18, 1e8)
 };
 section.marks = [];
 return {section, tip: start.clone().addScaledVector(dir, L), dir, length: L, radius: r};
}

// Mount directly on the capsule cylinder (capPhi == null) or top hemisphere cap (0 <= capPhi <= PI/2)
// so SDF distance at mark.root is strictly zero (passes supportedMark cleanly).
function mountOnCapsule(section, y, azimuth, capPhi = null) {
 const s = section.stamps[0];
 const r = s.size[0], L = 2 * s.size[1];
 const cx = Math.cos(azimuth), sz = Math.sin(azimuth);
 if (capPhi === null) {
  return [r * cx, clamp(y, 0.002, L - 0.002), r * sz];
 }
 const phi = clamp(capPhi, 0.01, Math.PI * 0.49);
 return [r * Math.sin(phi) * cx, L + r * Math.cos(phi), r * Math.sin(phi) * sz];
}

function pushMark(section, mark) {
 if (section.marks.length >= 126) return;
 section.marks.push({
  ...mark,
  length: clamp(mark.length, 0.036, 3.8),
  width: clamp(mark.width, 0.042, 0.88),
  curl: clamp(mark.curl ?? 0, -0.98, 0.98),
  flex: clamp(mark.flex ?? 0.5, 0, 1),
  bias: clamp(mark.bias ?? 1, 0.26, 3.8),
  taper: clamp(mark.taper ?? 0.5, 0, 1)
 });
}

function addRibbon(section, id, root, direction, upHint, length, width, curl, flex, materialId, bias = 0.85, taper = 0.70, roll = 0) {
 pushMark(section, {
  id, kind: 'ribbon', materialId, root,
  ...brushFrame(direction, upHint, roll),
  length, width, curl, flex, bias, taper
 });
}

function addDab(section, id, root, direction, upHint, length, width, curl, flex, materialId, roll = 0) {
 pushMark(section, {
  id, kind: 'dab', materialId, root,
  ...brushFrame(direction, upHint, roll),
  length, width, curl, flex, bias: 1, taper: 0
 });
}

function axisVec(yaw, slope) {
 return new Vector3(slope * Math.cos(yaw), 1, slope * Math.sin(yaw)).normalize();
}

function worldDirToLocal(parentDir, worldDir) {
 const q = new Quaternion().setFromUnitVectors(UP, parentDir.clone().normalize()).invert();
 return worldDir.clone().normalize().applyQuaternion(q);
}

// ---------------------------------------------------------------------------
// 0. Coastal Wetland Reed (Phragmites / Cladium — upgraded phytomer grass)
// ---------------------------------------------------------------------------
export function growCrown(id, name, seed, age = 0.96, vigour = 1) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const shoots = age > 0.79 ? 3 : 2;
 const rot = rng() * TAU;
 for (let t = 0; t < shoots; t++) {
  const heading = rot + t * TAU / shoots + 0.42 * centered(rng);
  const reach = (t === 0 ? 0.055 : 0.14) + 0.06 * rng();
  const base = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const shootAge = age - t * (0.19 + 0.08 * rng());
  const maturity = smooth((shootAge - 0.17) / 0.80);
  const height = (0.48 + 2.38 * maturity) * vigour * Math.exp(0.085 * centered(rng));
  const radius = Math.max(0.025, 0.030 + 0.016 * Math.pow(height / 2.5, 0.72));
  const spread = 0.035 + 0.30 * (1 - maturity) + 0.08 * rng();
  const lowerDir = axisVec(heading, spread);
  const upperDir = axisVec(heading + 0.45 * centered(rng), spread + 0.065 + 0.14 * rng());

  const leafCount = 5 + Math.floor(4.2 * maturity);
  const nodeAt = i => 0.055 + (0.63 + 0.11 * (1 - maturity)) * Math.pow((i + 0.45) / leafCount, 1.22);
  const jointRank = Math.round(leafCount * 0.66);
  const split = nodeAt(jointRank);
  const weightMoment = 360 * Math.PI * radius * radius * height * height * 9.81 * 0.5;
  const stiffness = weightMoment * 2.8 + 16 * Math.pow(radius / 0.04, 4) / height;

  const basal = makeSegment('base-' + t, 'Basal stem ' + (t + 1), base, lowerDir, height * split, radius,
   'ground', 'reed', stiffness, 2.4 * height, 1250 * Math.pow(radius / 0.04, 3) / Math.sqrt(height));
  const upper = makeSegment('tip-' + t, 'Upper stem ' + (t + 1), basal.tip, upperDir, height * (1 - split), radius * 0.84,
   basal.section.id, 'reed', stiffness * 0.29, 0.94 * height, 1250 * Math.pow(radius * 0.84 / 0.04, 3) / Math.sqrt(height));
  asset.parts.push(basal.section, upper.section);

  const basalCount = 2 + Math.round(1 - maturity);
  for (let i = 0; i < basalCount; i++) {
   const angle = heading + (i - 1) * 1.92 + 0.55 * centered(rng);
   const rPos = mountOnCapsule(basal.section, 0.035 + 0.045 * i, angle);
   addRibbon(basal.section, 'sheath-' + i, rPos,
    new Vector3(Math.cos(angle) * Math.cos(0.68), Math.sin(0.68), Math.sin(angle) * Math.cos(0.68)),
    UP, (0.30 + 0.24 * rng()) * Math.pow(height, 0.48), 0.046 + 0.012 * rng(), -0.88, 0.84,
    i === 0 && shootAge > 0.82 ? 'reed-husk' : 'reed-blade', 0.82, 0.72);
  }

  const twist = 0.22 * centered(rng);
  let az = heading + 0.75 * centered(rng);
  for (let i = 0; i < leafCount; i++) {
   const rank = (i + 0.45) / leafCount;
   const node = nodeAt(i) + (i === jointRank ? 0 : 0.014 * centered(rng));
   const inBasal = node < split && i !== jointRank;
   const host = inBasal ? basal : upper;
   const localY = (node - (inBasal ? 0 : split)) * height;
   const bladeLen = Math.pow(height, 0.65) * (0.24 + 0.34 * Math.sin(Math.PI * rank)) * (1 + 0.11 * centered(rng));
   const el = 0.24 + 0.92 * rank + 0.11 * centered(rng);
   const leafMat = (i === 0 && shootAge > 0.84) ? 'reed-husk' : (rank > 0.65 ? 'reed-blade' : 'reed');
   const rPos = mountOnCapsule(host.section, i === jointRank ? 0.002 : localY, az);
   if (i === jointRank) rPos[1] = 0;
   addRibbon(host.section, 'leaf-' + i, rPos,
    new Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)),
    UP, bladeLen, 0.045 + 0.018 * Math.sin(Math.PI * rank), -0.94 + 0.62 * rank, 0.76 + 0.12 * (1 - rank),
    leafMat, 0.82, 0.74);
   az += Math.PI + twist + 0.22 * centered(rng);
  }

  const bloom = smooth((shootAge - 0.73) / 0.22);
  const topLen = upper.length;
  if (bloom < 0.9) {
   addRibbon(upper.section, 'rolled-tip', mountOnCapsule(upper.section, Math.max(0.02, topLen - 0.05 * height), az),
    new Vector3(Math.cos(az) * Math.cos(1.24), Math.sin(1.24), Math.sin(az) * Math.cos(1.24)),
    UP, (0.14 + 0.08 * (1 - maturity)) * height, 0.046, -0.35, 0.74, 'reed', 0.82, 0.72);
  }
  if (bloom > 0.07) {
   const plumeLen = height * (0.08 + 0.15 * bloom);
   const branches = Math.ceil(12 + 18 * bloom);
   for (let i = 0; i < branches; i++) {
    const rank = (i + 0.3 * rng()) / branches;
    const phi = az + i * GOLDEN + 0.22 * centered(rng);
    const el = 0.72 + 0.56 * rank + 0.12 * centered(rng);
    const rPos = mountOnCapsule(upper.section, Math.max(0.02, topLen - plumeLen * (1 - rank)), phi);
    addRibbon(upper.section, 'spikelet-' + i, rPos,
     new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
     UP, Math.max(0.045, plumeLen * (0.22 + 0.64 * (1 - rank)) * (0.86 + 0.24 * rng())),
     0.054 + 0.014 * rng(), -0.40, 0.48, 'reed-husk', 0.75, 0.68);
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 1. Sea Oats (Uniola paniculata — iconic Gulf foredune grass with nodding panicles)
//    Wagner (1964), Lonard et al. (2011): 1.0–2.1 m tall, arching blades, heavy nodding
//    golden panicle of laterally compressed flat oat-like spikelets.
// ---------------------------------------------------------------------------
function growSeaOats(id, name, seed, live=false) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;
 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.38 * centered(rng);
  const reach = (t === 0 ? 0.05 : 0.13) + 0.04 * rng();
  const base = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const maturity = t === 0 ? 0.96 : t === 1 ? 0.80 : 0.52;
  const height = (0.70 + 1.15 * maturity) * Math.exp(0.07 * centered(rng));
  const radius = live ? .025 : Math.max(0.025, 0.026 + 0.008 * maturity);
  const spread = 0.14 + 0.22 * (1 - maturity);
  const lowerDir = axisVec(heading, spread);
  // Sea oats nod gracefully under the weight of their spikelet panicle.
  const archAngle = heading + 0.25 * centered(rng);
  const upperDir = axisVec(archAngle, spread + (live ? .48 : .34) * maturity + 0.08 * rng());
  const split = 0.56;
  const weightMoment = 390 * Math.PI * radius * radius * height * height * 9.81 * 0.5;
  const stiffness = weightMoment * 3.0 + 24 * Math.pow(radius / 0.035, 4) / height;

  const basal = makeSegment('base-' + t, 'Culm base ' + (t + 1), base, lowerDir, height * split, radius,
   'ground', 'dune-culm', stiffness * 1.45, 3.2 * height, 1250);
  const upper = makeSegment('tip-' + t, 'Panicle culm ' + (t + 1), basal.tip, upperDir, height * (1 - split), .025,
   basal.section.id, 'dune-culm', stiffness * 0.38, 1.4 * height, 920);
  asset.parts.push(basal.section, upper.section);

  // Dense basal bunchgrass skirt framing each sea-oat clump
  for (let s = 0; s < 6; s++) {
   const phi = heading + s * GOLDEN + 0.3 * centered(rng);
   const el = 0.22 + 0.42 * (s / 5);
   addRibbon(basal.section, 'skirt-' + s, mountOnCapsule(basal.section, (0.04 + 0.16 * (s / 5)) * basal.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.34 + 0.20 * rng(), 0.050, -0.82, 0.80, !live && s < 2 ? 'sea-oat-plume' : 'dune-culm', 0.78, 0.82);
  }

  const leaves = 6 + Math.floor(3 * maturity);
  let az = heading + 0.6 * centered(rng);
  for (let i = 0; i < leaves; i++) {
   const rank = (i + 0.3) / leaves;
   const node = 0.06 + 0.60 * Math.pow(rank, 1.15);
   const inBasal = node < split;
   const host = inBasal ? basal : upper;
   const localY = (node - (inBasal ? 0 : split)) * height;
   const el = 0.32 + 0.72 * rank + 0.12 * centered(rng);
   const bladeLen = (0.36 + 0.32 * Math.sin(Math.PI * rank)) * Math.pow(height / 1.5, 0.6);
   const mat = !live && rank < 0.20 ? 'sea-oat-plume' : (i % 3 === 0 ? 'glaucous-blade' : 'dune-culm');
   addRibbon(host.section, 'leaf-' + i, mountOnCapsule(host.section, localY, az),
    new Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)),
    UP, bladeLen, 0.044 + 0.012 * (1 - rank), -0.92 + 0.35 * rank, 0.78, mat, 0.78, 0.80);
   az += Math.PI + 0.28 * centered(rng);
  }

  if (maturity > 0.62) {
   // Signature compressed golden-straw spikelets drooping from slender arching panicle branches
   const panicleStart = upper.length * 0.32;
   const branchCount = 7;
   for (let b = 0; b < branchCount; b++) {
    const u = b / (branchCount - 1);
    const phi = archAngle + b * GOLDEN;
    const brRoot = mountOnCapsule(upper.section, panicleStart + u * (upper.length - panicleStart) * 0.85, phi);
    const brDir = new Vector3(Math.cos(phi) * 0.65, 0.72 - 0.35 * u, Math.sin(phi) * 0.65).normalize();
    addRibbon(upper.section, 'panicle-' + b, brRoot, brDir, UP, 0.14 + 0.08 * (1 - u), 0.11, -0.58, 0.56, 'sea-oat-plume', 0.75, 0.70);
   }
   const spikeCount = Math.floor(14 + 8 * maturity);
   for (let i = 0; i < spikeCount; i++) {
    const u = i / (spikeCount - 1);
    const phi = archAngle + i * GOLDEN + 0.35 * centered(rng);
    const pedicel = new Vector3(Math.cos(phi) * 0.62, 0.32 - 0.68 * u, Math.sin(phi) * 0.62).normalize();
    const root = mountOnCapsule(upper.section, panicleStart + u * (upper.length - panicleStart), phi,
     u > 0.90 ? (1 - u) * 8 * Math.PI * 0.3 : null);
    addDab(upper.section, 'oat-' + i, root, pedicel, UP,
     (live ? .66 : 1)*(.075+.042*Math.sin(Math.PI*u)), .36+.10*rng(), -.42-.32*u, .65,
     'sea-oat-plume', 0.4 * centered(rng));
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 2. Bitter Panicgrass (Panicum amarum — stout glaucous sand-trapping grass)
//    Lonard & Judd (2011): 0.9–1.7 m stout blue-green culms, wide flat blades,
//    compact upright plume panicles.
// ---------------------------------------------------------------------------
function growBitterPanic(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;
 for (let t = 0; t < 2; t++) {
  const heading = rot + t * Math.PI + 0.45 * centered(rng);
  const reach = 0.055 + 0.045 * rng();
  const base = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const maturity = t === 0 ? 0.94 : 0.72;
  const height = (0.78 + 0.78 * maturity) * Math.exp(0.08 * centered(rng));
  const radius = Math.max(0.025, 0.029 + 0.008 * maturity);
  const lowerDir = axisVec(heading, 0.10 + 0.10 * rng());
  const upperDir = axisVec(heading + 0.3 * centered(rng), 0.16 + 0.12 * rng());
  const split = 0.58;
  const weightMoment = 370 * Math.PI * radius * radius * height * height * 9.81 * 0.5;
  const stiffness = weightMoment * 3.0 + 24 * Math.pow(radius / 0.035, 4) / height;

  const basal = makeSegment('base-' + t, 'Glaucous stem ' + (t + 1), base, lowerDir, height * split, radius,
   'ground', 'panic-blade', stiffness * 1.4, 2.8 * height, 1300);
  const upper = makeSegment('tip-' + t, 'Panicle stem ' + (t + 1), basal.tip, upperDir, height * (1 - split), 0.025,
   basal.section.id, 'panic-blade', stiffness * 0.38, 1.3 * height, 950);
  asset.parts.push(basal.section, upper.section);

  const leaves = 7 + Math.floor(3 * maturity);
  let az = heading + 0.5 * centered(rng);
  for (let i = 0; i < leaves; i++) {
   const rank = (i + 0.4) / leaves;
   const node = 0.05 + 0.68 * rank;
   const inBasal = node < split;
   const host = inBasal ? basal : upper;
   const localY = (node - (inBasal ? 0 : split)) * height;
   const el = 0.36 + 0.68 * rank + 0.10 * centered(rng);
   addRibbon(host.section, 'blade-' + i, mountOnCapsule(host.section, localY, az),
    new Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)),
    UP, 0.34 + 0.24 * Math.sin(Math.PI * rank), 0.082 + 0.035 * Math.sin(Math.PI * rank),
    -0.68 + 0.38 * rank, 0.68, 'panic-blade', 0.72, 0.68);
   az += Math.PI + 0.32 * centered(rng);
  }
  const plumeCount = 10 + Math.floor(8 * maturity);
  for (let i = 0; i < plumeCount; i++) {
   const u = i / plumeCount;
   const phi = az + i * GOLDEN;
   const el = 0.88 + 0.42 * u;
   addRibbon(upper.section, 'panicle-' + i, mountOnCapsule(upper.section, upper.length * (0.55 + 0.43 * u), phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.14 + 0.12 * (1 - u), 0.068, -0.25, 0.42, 'reed-husk', 0.68, 0.74);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 3. Railroad Vine (Ipomoea pes-caprae — sinuous prostrate stolons, notched bilobed
//    "goat's-foot" leaves & fluted rose-magenta morning-glory funnels)
//    Devall (1992): creeping sand-binding runners up to 2+ m per stolon pair.
// ---------------------------------------------------------------------------
function growRailroadVine(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const baseDir = axisVec(rng() * TAU, 0.22);
 const crown = makeSegment('crown', 'Rootstock crown', new Vector3(0, 0.016, 0), baseDir, 0.06, 0.026,
  'ground', 'vine-stem', 180, 3.0, 1600);
 asset.parts.push(crown.section);

 function dressStolon(seg, rIdx, segTag, yaw, nodes, hasFlowers) {
  const localUp = worldDirToLocal(seg.dir, UP);
  const sideWorld = new Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
  const upAz = Math.atan2(localUp.z, localUp.x);
  for (let i = 0; i < nodes; i++) {
   const u = (i + 0.45) / nodes;
   const sideSign = (i + rIdx) % 2 ? 1 : -1;
   const rootAz = upAz + sideSign * 0.55;
   const root = mountOnCapsule(seg.section, u * seg.length, rootAz);
   const petWorld = UP.clone().multiplyScalar(0.84)
    .addScaledVector(sideWorld, sideSign * 0.46)
    .addScaledVector(seg.dir, 0.22 * centered(rng)).normalize();
   const localPet = worldDirToLocal(seg.dir, petWorld);
   addRibbon(seg.section, `petiole-${rIdx}-${segTag}-${i}`, root, localPet, localUp,
    0.065 + 0.022 * rng(), 0.14, -0.25, 0.22, 'vine-stem', 0.7, 0.55);

   // Signature deeply bilobed "goat's-foot" leaf blades splayed from upper stem face
   const bladeDirW = UP.clone().multiplyScalar(0.66)
    .addScaledVector(sideWorld, sideSign * 0.72)
    .addScaledVector(seg.dir, 0.16 * centered(rng)).normalize();
   const localBlade = worldDirToLocal(seg.dir, bladeDirW);
   const bladeLen = 0.115 + 0.032 * rng();
   for (const lobe of [-1, 1]) {
    const lobeDir = localBlade.clone().applyAxisAngle(localUp, lobe * 0.44).normalize();
    addRibbon(seg.section, `leaf-${rIdx}-${segTag}-${i}-${lobe > 0 ? 'a' : 'b'}`, root,
     lobeDir, localUp, bladeLen, 0.48, -0.36, 0.28, 'succulent-leaf', 1.42, 0.16, lobe * 0.26);
   }
   // Fluted 3-petal rose-magenta morning-glory trumpet blossoms
   if (hasFlowers && i % 2 === 1 && rng() > 0.22) {
    const flRoot = mountOnCapsule(seg.section, Math.min(seg.length - 0.01, (u + 0.03) * seg.length), upAz);
    const axisW = UP.clone().multiplyScalar(0.95).addScaledVector(sideWorld, sideSign * 0.24).normalize();
    const localAx = worldDirToLocal(seg.dir, axisW);
    for (let p = 0; p < 3; p++) {
     const pAz = p * TAU / 3 + rng() * 0.4;
     const petalW = axisW.clone().multiplyScalar(0.72)
      .addScaledVector(new Vector3(Math.cos(pAz), 0, Math.sin(pAz)), 0.68).normalize();
     const localPetal = worldDirToLocal(seg.dir, petalW);
     addRibbon(seg.section, `bloom-${rIdx}-${segTag}-${i}-${p}`, flRoot,
      localPetal, localAx, 0.072 + 0.018 * rng(), 0.46, 0.44, 0.24, 'dune-bloom-rose', 1.35, 0.24);
    }
   }
  }
 }

 const baseAz = rng() * TAU;
 for (let r = 0; r < 2; r++) {
  const yawA = baseAz + (r ? Math.PI * (0.72 + 0.46 * rng()) : 0);
  const lenA = 0.88 + 0.24 * rng();
  const dirA = new Vector3(Math.cos(yawA), 0.022 + 0.016 * rng(), Math.sin(yawA)).normalize();
  const segA = makeSegment(`stolon-${r}a`, `Trailing stolon ${r + 1}A`, crown.tip, dirA, lenA, 0.026,
   crown.section.id, 'vine-stem', 58, 4.8, 2600);
  asset.parts.push(segA.section);
  dressStolon(segA, r, 'a', yawA, 5, true);

  const yawB = yawA + (r ? -1 : 1) * (0.38 + 0.34 * rng()) + 0.16 * centered(rng);
  const lenB = 0.82 + 0.28 * rng();
  const dirB = new Vector3(Math.cos(yawB), 0.016 + 0.014 * rng(), Math.sin(yawB)).normalize();
  const segB = makeSegment(`stolon-${r}b`, `Trailing stolon ${r + 1}B`, segA.tip, dirB, lenB, 0.025,
   segA.section.id, 'vine-stem', 44, 4.0, 2200);
  asset.parts.push(segB.section);
  dressStolon(segB, r, 'b', yawB, 5, true);
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 4. Beach Elder (Iva imbricata — embryo-dune succulent cushioned subshrub)
//    Colosi & McCormick (1978): 0.35–0.80 m mounding branches, densely imbricate fleshy leaves.
// ---------------------------------------------------------------------------
function growBeachElder(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;
 for (let b = 0; b < 3; b++) {
  const yaw = rot + b * TAU / 3 + 0.4 * centered(rng);
  const reach = 0.05 + 0.03 * rng();
  const base = new Vector3(reach * Math.cos(yaw), 0.015, reach * Math.sin(yaw));
  const len = (0.36 + 0.24 * rng());
  const dir = axisVec(yaw, 0.48 + 0.35 * rng());
  const stem = makeSegment('branch-' + b, 'Elder branch ' + (b + 1), base, dir, len, 0.027,
   'ground', 'elder-leaf', 85, 2.4, 920);
  asset.parts.push(stem.section);

  const count = 16;
  for (let i = 0; i < count; i++) {
   const u = (i + 0.6) / count;
   const phi = yaw + i * GOLDEN;
   const el = 0.22 + 0.62 * u + 0.14 * centered(rng);
   const leafDir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(stem.section, u * stem.length, phi, u > 0.88 ? (1 - u) * 5 : null);
   const isLeafDab = i % 2 === 0;
   if (isLeafDab) {
    addDab(stem.section, 'leaf-' + i, root, leafDir, UP, 0.075 + 0.025 * (1 - u * 0.3), 0.44, -0.18, 0.36, 'elder-leaf');
   } else {
    addRibbon(stem.section, 'leaf-' + i, root, leafDir, UP, 0.088 + 0.028 * (1 - u * 0.3), 0.34, -0.28, 0.42, 'elder-leaf', 1.25, 0.25);
   }
   if (u > 0.84) {
    addDab(stem.section, 'head-' + i, root, leafDir, UP, 0.044, 0.62, 0, 0.25, 'sea-oat-plume');
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 5. Godfrey's Goldenaster (Chrysopsis godfreyi — Panhandle endemic blowout wildflower)
//    Semple (1981): silvery-woolly basal rosette + ascending stems + golden daisy corymbs.
// ---------------------------------------------------------------------------
function growGoldenaster(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;
 const rosette = makeSegment('rosette', 'Woolly basal rosette', new Vector3(0, 0.015, 0), UP, 0.12, 0.028,
  'ground', 'woolly-leaf', 110, 2.2, 850);
 asset.parts.push(rosette.section);

 // Silvery-white pubescent basal leaf rosette hugging the bright sand
 for (let i = 0; i < 12; i++) {
  const phi = rot + i * GOLDEN;
  const el = 0.08 + 0.26 * (i / 12);
  addRibbon(rosette.section, 'rosette-' + i, mountOnCapsule(rosette.section, 0.02 + 0.08 * (i / 12), phi),
   new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
   UP, 0.14 + 0.05 * rng(), 0.22, -0.32, 0.55, 'woolly-leaf', 1.15, 0.42);
 }

 for (let s = 0; s < 2; s++) {
  const yaw = rot + s * Math.PI * 0.85 + 0.5 * centered(rng);
  const len = (s === 0 ? 0.38 : 0.29) + 0.10 * rng();
  const dir = axisVec(yaw, 0.22 + 0.18 * rng());
  const stalk = makeSegment('stalk-' + s, 'Flowering stalk ' + (s + 1), rosette.tip, dir, len, 0.025,
   rosette.section.id, 'woolly-leaf', 48, 1.4, 520);
  asset.parts.push(stalk.section);

  for (let i = 0; i < 7; i++) {
   const u = (i + 0.4) / 7;
   const phi = yaw + i * GOLDEN;
   addRibbon(stalk.section, 'bract-' + i, mountOnCapsule(stalk.section, u * stalk.length, phi),
    new Vector3(Math.cos(phi) * 0.72, 0.68, Math.sin(phi) * 0.72), UP,
    0.085 - 0.03 * u, 0.26, -0.25, 0.45, 'woolly-leaf', 1.0, 0.55);
  }

  // Terminal corymb of 3–4 golden ray flower heads
  const heads = s === 0 ? 4 : 3;
  for (let h = 0; h < heads; h++) {
   const phi = yaw + h * TAU / heads + 0.3 * centered(rng);
   const r = mountOnCapsule(stalk.section, stalk.length * (0.86 + 0.12 * (h / heads)), phi, h === 0 ? 0.18 : 0.72);
   const headDir = new Vector3(Math.cos(phi) * 0.42, 0.90, Math.sin(phi) * 0.42);
   addDab(stalk.section, 'bloom-' + h, r, headDir, UP, 0.068 + 0.015 * rng(), 0.82, 0.12, 0.35, 'dune-bloom-gold');
   for (let p = 0; p < 3; p++) {
    const pa = phi + p * TAU / 3;
    addRibbon(stalk.section, `ray-${h}-${p}`, r,
     new Vector3(Math.cos(pa) * 0.92, 0.38, Math.sin(pa) * 0.92), UP,
     0.064, 0.42, -0.15, 0.52, 'dune-bloom-gold', 1.2, 0.25);
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 6. Coastal Prickly Pear (Opuntia humifusa — articulated sprawling mat of thick
//    obovate succulent cladode pads, pale needle areoles & golden/maroon flowers)
//    Abrahamson & Rubinstein (1976): branching prostrate pads anchoring xeric dunes.
// ---------------------------------------------------------------------------
// The basal joint trails along the ground. Daughter pads grow from successive
// rims with their broad axes roughly in the plane of the parent.
function growDuneCactus(id,name,seed){
 const rng=randomSequence(seed),yaw=TAU*rng(),parts=[];
 const run=new Vector3(Math.cos(yaw),0,Math.sin(yaw));
 const across=new Vector3(-run.z,0,run.x);
 function pad(i,parent,rise,spread,turn,length){
  const dir=run.clone().multiplyScalar(Math.cos(rise)).addScaledVector(UP,Math.sin(rise))
   .addScaledVector(across,spread).normalize();
  const base=parent?parent.tip.clone().addScaledVector(parent.dir,-.009):new Vector3(0,.032,0);
  const seg=makeSegment('pad-'+i,'Cladode '+(i+1),base,dir,length,.025,
    parent?.section.id??'ground','succulent-leaf',i?210:320,4.5,1300);
  const p=seg.section;
  parts.push(p);
  const normal=worldDirToLocal(dir,across.clone().applyAxisAngle(UP,turn+.18*centered(rng)));
  const phi=Math.atan2(normal.z,normal.x);
  const width=.55+.15*rng();
  addRibbon(p,'cladode-face-'+i,mountOnCapsule(p,.002,phi),UP,normal,length,width,
   .08*centered(rng),.015,'succulent-leaf',1.31,.08);
  p.marks[0].color=['#77814b','#899655','#94a360','#82934f','#a0aa61'][i];
  // A single editable bristle brush seeds the paired rows on both faces.
  addDab(p,'areole-field-'+i,mountOnCapsule(p,length*.5,phi),normal,UP,.038,.06,0,0,'sea-oat-plume');
  if(i===2||i===4){
   const root=mountOnCapsule(p,length,phi,1.31);
   const pole=worldDirToLocal(dir,UP).addScaledVector(UP,1.3).normalize();
   const east=pole.clone().cross(normal).normalize(),north=east.clone().cross(pole);
   addDab(p,'bloom-calyx',mountOnCapsule(p,length-.019,phi),pole,east,.036,.38,0,.04,'succulent-leaf');
   p.marks.at(-1).color='#909849';
   for(let j=0;j<12;j++){
    const a=j*GOLDEN,radial=east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north,Math.sin(a));
    const petal=radial.clone().multiplyScalar(j<7?.86:.48).addScaledVector(pole,j<7?.55:.9);
    addDab(p,'bloom-petal-'+j,root,petal,pole,.04+.008*rng(),.32,.15,.08,'dune-bloom-gold');
    p.marks.at(-1).color=j<7?'#ffce48':'#ffdf63';
   }
   addDab(p,'bloom-heart',root,pole,east,.036,.4,0,.05,'dune-bloom-gold');
   p.marks.at(-1).color='#cc761b';
   addDab(p,'fruit-tuna',root,pole,east,.056,.42,0,.04,'cactus-fruit');
  }
  return seg;
 }
 const root=pad(0,null,.16,0,1.48,.194);
 const left=pad(1,root,.57,-.68,-.48,.179);
 pad(2,left,1.29,-.32,-.76,.159);
 const right=pad(3,root,1.68,.48,.45,.199);
 pad(4,right,2.13,.33,.92,.153);
 return {id,name,spacing:.05,duration:3,parts};
}

function growPricklyPear(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 function dressPad(seg, padIdx, padRot, bloomKind) {
  const padWidth = 0.14 + 0.04 * rng();
  const padW = clamp(padWidth / seg.length, 0.54, 0.72);
  // Crisp front/back obovate pad silhouette + orthogonal edge-thickness core ribbon
  for (const [tag, az] of [['a', padRot], ['b', padRot + Math.PI]]) {
   addRibbon(seg.section, `cladode-${tag}-${padIdx}`, mountOnCapsule(seg.section, 0.015, az),
    UP, new Vector3(Math.cos(az), 0, Math.sin(az)), seg.length * 1.03, padW,
    0.03, 0.04, 'succulent-leaf', 1.48, 0.10);
  }
  const coreAz = padRot + Math.PI * 0.5;
  addRibbon(seg.section, `cladode-core-${padIdx}`, mountOnCapsule(seg.section, 0.015, coreAz),
   UP, new Vector3(Math.cos(coreAz), 0, Math.sin(coreAz)), seg.length * 0.98, 0.24,
   0.02, 0.04, 'succulent-leaf', 1.35, 0.12);

  // Discrete golden-straw radiating spine tufts at spiral areole nodes
  const areoles = 8;
  for (let a = 0; a < areoles; a++) {
   const sideSign = a % 2 === 0 ? 1 : -1;
   const phi = padRot + (a % 2 === 0 ? 0 : Math.PI) + 0.35 * centered(rng);
   const yFrac = 0.22 + 0.66 * (a / (areoles - 1));
   const spineDir = new Vector3(Math.cos(phi) * 0.88, 0.46 + 0.22 * rng(), Math.sin(phi) * 0.88).normalize();
   addRibbon(seg.section, `areole-${padIdx}-${a}`,
    mountOnCapsule(seg.section, seg.length * yFrac, padRot + (sideSign > 0 ? 0 : Math.PI)),
    spineDir, UP, 0.038 + 0.010 * rng(), 0.055, 0, 0.04, 'sea-oat-plume', 0.4, 0.95);
  }
  if (bloomKind === 'flower') {
   const rimPhi = padRot + 0.3 * centered(rng);
   const rimRoot = mountOnCapsule(seg.section, seg.length, rimPhi, 0.42);
   for (let p = 0; p < 3; p++) {
    const pAz = rimPhi + p * TAU / 3;
    const petalDir = new Vector3(Math.cos(pAz) * 0.66, 0.75, Math.sin(pAz) * 0.66).normalize();
    addRibbon(seg.section, `bloom-${padIdx}-${p}`, rimRoot, petalDir, UP,
     0.056 + 0.014 * rng(), 0.48, 0.35, 0.14, 'dune-bloom-gold', 1.35, 0.22);
   }
  } else if (bloomKind === 'fruit') {
   const rimPhi = padRot + 0.35 * centered(rng);
   const rimRoot = mountOnCapsule(seg.section, seg.length, rimPhi, 0.38);
   addDab(seg.section, `fruit-${padIdx}`, rimRoot,
    new Vector3(Math.cos(rimPhi) * 0.28, 0.96, Math.sin(rimPhi) * 0.28), UP,
    0.055, 0.46, 0.08, 0.14, 'cactus-fruit');
  }
 }

 const rootPad = makeSegment('pad-0', 'Basal cladode', new Vector3(0, 0.016, 0), axisVec(rot, 0.65), 0.20, 0.030,
  'ground', 'succulent-leaf', 320, 6.0, 1800);
 asset.parts.push(rootPad.section);
 dressPad(rootPad, 0, rot, null);

 const pads = [rootPad];
 let hadReproductive = false;
 for (let c = 0; c < 4; c++) {
  const parentSeg = c < 3 ? rootPad : pads[1];
  const yaw = rot + (c - 1.2) * 1.15 + 0.35 * centered(rng);
  const padDir = axisVec(yaw, c === 3 ? 0.42 + 0.25 * rng() : 0.72 + 0.38 * rng());
  const padStart = parentSeg.tip.clone().addScaledVector(parentSeg.dir, -0.025);
  const pad = makeSegment('pad-' + (c + 1), 'Cladode pad ' + (c + 2), padStart, padDir, 0.17 + 0.05 * rng(), 0.028,
   parentSeg.section.id, 'succulent-leaf', 210, 4.5, 1300);
  asset.parts.push(pad.section);
  pads.push(pad);
  let kind = c >= 1 && rng() > 0.32 ? (rng() > 0.36 ? 'flower' : 'fruit') : null;
  if (c === 3 && !hadReproductive) kind = rng() > 0.4 ? 'flower' : 'fruit';
  if (kind) hadReproductive = true;
  dressPad(pad, c + 1, rot + c * 0.85, kind);
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 7. Black Needlerush (Juncus roemerianus — dense stiff cylindrical tussock with
//    dark bronze sub-apical bract clusters)
//    Eleuterius (1976): 0.8–1.5 m upright sharp dark olive-grey pith culms.
// ---------------------------------------------------------------------------
function growNeedlerush(id, name, seed, live=false) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let b = 0; b < 3; b++) {
  const yaw = rot + b * TAU / 3 + 0.3 * centered(rng);
  const base = new Vector3(0.05 * Math.cos(yaw), 0.015, 0.05 * Math.sin(yaw));
  const coreLen = 0.38 + 0.10 * rng();
  const coreDir = axisVec(yaw, 0.14 + 0.10 * rng());
  const core = makeSegment('tussock-' + b, 'Rush bundle ' + (b + 1), base, coreDir, coreLen, 0.032,
   'ground', 'rush-stem', 260, 4.2, 2200);
  asset.parts.push(core.section);

  const culms = 14;
  for (let i = 0; i < culms; i++) {
   const phi = yaw + i * GOLDEN + 0.2 * centered(rng);
   const tilt = 0.08 + 0.38 * (i / culms) + 0.08 * rng();
   const needleDir = new Vector3(Math.sin(tilt) * Math.cos(phi), Math.cos(tilt), Math.sin(tilt) * Math.sin(phi));
   const needleLen = (0.72 + 0.48 * (1 - 0.35 * (i / culms))) * (0.88 + 0.24 * rng());
   const root = mountOnCapsule(core.section, 0.03 + 0.22 * (i / culms), phi);
   addRibbon(core.section, 'needle-' + i, root, needleDir, UP,
    needleLen, 0.044, -0.10 - 0.14 * tilt, 0.42, !live && i % 4 === 0 ? 'rush-tip' : 'rush-stem', 0.45, 0.88);
   // Lateral sub-apical dark floral bract clusters near upper core cap
   if (i < 5) {
    addDab(core.section, 'bract-' + i, mountOnCapsule(core.section, core.length, phi, 0.35),
     needleDir, UP, 0.068, 0.36, 0, 0.3, 'rush-tip');
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// Palms share the same editable stems and surface mounts as the other flora.
export function growCoastalPalm(species, seed, options = {}) {
 const profile = palmProfiles[species];
 return buildPalm(species, options.id ?? 'example-' + species, options.name ?? profile.name,
  seed, options, {makeSegment, mountOnCapsule, addRibbon, addDab});
}

// ---------------------------------------------------------------------------
// 9. Florida Rosemary (Ceratiola ericoides — dense globose needle-leaf allelopathic shrub)
//    Hunter & Menges (2002): 0.8–1.7 m rounded evergreen crown of clustered ericoid needles.
// ---------------------------------------------------------------------------
function growRosemary(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.055, duration: 3, parts: []};
 const rot = rng() * TAU;
 const trunk = makeSegment('trunk', 'Rosemary trunk', new Vector3(0, 0.015, 0), axisVec(rot, 0.16), 0.34 + 0.08 * rng(), 0.040,
  'ground', 'scrub-bark', 1650, 145, 7200);
 asset.parts.push(trunk.section);

 for (let b = 0; b < 3; b++) {
  const yaw = rot + b * TAU / 3 + 0.35 * centered(rng);
  const bLen = 0.52 + 0.18 * rng();
  const bDir = axisVec(yaw, 0.58 + 0.24 * rng());
  const branch = makeSegment('bough-' + b, 'Rosemary bough ' + (b + 1), trunk.tip, bDir, bLen, 0.028,
   trunk.section.id, 'scrub-bark', 520, 48, 3800);
  asset.parts.push(branch.section);

  const tufts = 22;
  for (let i = 0; i < tufts; i++) {
   const u = 0.24 + 0.76 * (i / (tufts - 1));
   const phi = yaw + i * GOLDEN;
   const el = 0.15 + 0.85 * u + 0.25 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(branch.section, u * branch.length, phi, u > 0.90 ? (1 - u) * 4 : null);
   if (i % 3 === 0) {
    addRibbon(branch.section, 'needle-spray-' + i, root, dir, UP, 0.16 + 0.06 * rng(), 0.24, -0.15, 0.30, 'rosemary-needle', 0.85, 0.42, (i % 2 ? 0.55 : -0.55));
   } else {
    addRibbon(branch.section, 'spray-' + i, root, dir, UP, 0.19 + 0.08 * rng(), 0.28, -0.18, 0.34, 'rosemary-needle', 0.88, 0.40);
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 10. Sand Live Oak (Quercus geminata — wind-sculpted wide-spreading coastal krummholz oak)
//     FNAI Coastal Strand / Scrub: 3.5–6 m gnarled trunk, broad horizontal leeward boughs.
// ---------------------------------------------------------------------------
function growSandLiveOak(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.09, duration: 3, parts: []};
 const leanAz = rng() * TAU;
 const lowerTrunk = makeSegment('trunk-base', 'Gnarled oak trunk', new Vector3(0, 0.02, 0), axisVec(leanAz, 0.28 + 0.12 * rng()),
  1.25 + 0.35 * rng(), 0.160, 'ground', 'scrub-bark', 96000, 12000, 165000);
 const midStart = lowerTrunk.tip.clone().addScaledVector(lowerTrunk.dir, -0.20);
 const upperTrunk = makeSegment('trunk-mid', 'Upper oak trunk', midStart, axisVec(leanAz + 0.35 * centered(rng), 0.38 + 0.14 * rng()),
  1.15 + 0.35 * rng(), 0.130, lowerTrunk.section.id, 'scrub-bark', 58000, 7200, 105000);
 asset.parts.push(lowerTrunk.section, upperTrunk.section);

 // Basal flared buttress ribs around trunk foot
 for (let k = 0; k < 5; k++) {
  const phi = leanAz + k * TAU / 5;
  addRibbon(lowerTrunk.section, 'buttress-' + k, mountOnCapsule(lowerTrunk.section, 0.14, phi),
   new Vector3(Math.cos(phi) * 0.42, 0.90, Math.sin(phi) * 0.42), UP, 0.34, 0.38, -0.15, 0.04, 'scrub-bark', 0.55, 0.8);
 }

 const boughStart = upperTrunk.tip.clone().addScaledVector(upperTrunk.dir, -0.16);
 for (let b = 0; b < 3; b++) {
  const yaw = leanAz + (b - 1) * 1.55 + 0.28 * centered(rng);
  const bLen = (1.65 + 0.55 * rng()) * (b === 1 ? 1.15 : 0.94);
  const bDir = axisVec(yaw, 1.15 + 0.55 * rng());
  const bough = makeSegment('bough-' + b, 'Oak canopy bough ' + (b + 1), boughStart, bDir, bLen, 0.078,
   upperTrunk.section.id, 'scrub-bark', 21000, 2500, 52000);
  asset.parts.push(bough.section);

  const clusters = 30;
  for (let i = 0; i < clusters; i++) {
   const u = 0.24 + 0.76 * (i / (clusters - 1));
   const phi = yaw + i * GOLDEN;
   const el = -0.05 + 0.65 * u + 0.24 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(bough.section, u * bough.length, phi, u > 0.90 ? (1 - u) * 5 : null);
   if (i % 3 === 0) {
    addRibbon(bough.section, 'leaf-cluster-' + i, root, dir, UP, 0.44 + 0.16 * rng(), 0.42, -0.22, 0.22, 'oak-leaf', 0.90, 0.28, (i % 2 ? 0.48 : -0.48));
   } else {
    addRibbon(bough.section, 'twig-' + i, root, dir, UP, 0.46 + 0.16 * rng(), 0.46, -0.28, 0.26, 'oak-leaf', 0.85, 0.32);
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 11. Coastal Slash Pine (Pinus elliottii — 8–12 m straight trunk, open umbrella crown)
//     FNAI Maritime Hammock / Flatwoods: tall clear bole + distal tufted pine brooms.
// ---------------------------------------------------------------------------
function growSlashPine(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.12, duration: 3, parts: []};
 const leanAz = rng() * TAU;

 const t0 = makeSegment('trunk-0', 'Lower pine trunk', new Vector3(0, 0.02, 0),
  axisVec(leanAz, 0.06 + 0.04 * rng()), 3.15 + 0.55 * rng(), 0.185,
  'ground', 'pine-bark', 240000, 32000, 320000);
 const t1Start = t0.tip.clone().addScaledVector(t0.dir, -0.24);
 const t1 = makeSegment('trunk-1', 'Mid pine trunk', t1Start,
  axisVec(leanAz + 0.4 * centered(rng), 0.08 + 0.04 * rng()), 2.75 + 0.55 * rng(), 0.155,
  t0.section.id, 'pine-bark', 150000, 19500, 220000);
 const t2Start = t1.tip.clone().addScaledVector(t1.dir, -0.20);
 const t2 = makeSegment('trunk-2', 'Upper pine trunk', t2Start,
  axisVec(leanAz + 0.6 * centered(rng), 0.09 + 0.05 * rng()), 2.15 + 0.45 * rng(), 0.125,
  t1.section.id, 'pine-bark', 82000, 10500, 140000);
 asset.parts.push(t0.section, t1.section, t2.section);

 // Furrowed lower bark plates
 for (let k = 0; k < 4; k++) {
  const phi = leanAz + k * TAU / 4;
  addRibbon(t0.section, 'plate-' + k, mountOnCapsule(t0.section, 0.25, phi),
   new Vector3(Math.cos(phi) * 0.22, 0.97, Math.sin(phi) * 0.22), UP, 0.55, 0.26, -0.05, 0.02, 'pine-bark', 0.6, 0.7);
 }

 // Leader needle brooms across upper crown apex
 for (let a = 0; a < 18; a++) {
  const u = 0.35 + 0.65 * (a / 17);
  const phi = leanAz + a * GOLDEN;
  const el = 0.12 + 0.80 * u + 0.16 * centered(rng);
  const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
  addRibbon(t2.section, 'apex-' + a, mountOnCapsule(t2.section, u * t2.length, phi, u > 0.92 ? (1 - u) * 5 : null),
   dir, UP, 0.52 + 0.20 * rng(), 0.42, -0.26, 0.22, 'pine-needle', 1.15, 0.48, (a % 2 ? 0.35 : -0.35));
 }

 const boughConfigs = [
  {id: 'bough-low', label: 'Mid pine bough', parent: t1, yaw: leanAz + Math.PI * 0.75 + 0.45 * centered(rng), slope: 1.15 + 0.35 * rng(), len: 1.90 + 0.50 * rng(), rad: 0.068, startBack: 0.20, uMin: 0.30}
 ];
 for (let b = 0; b < 3; b++) {
  boughConfigs.push({
   id: 'bough-' + b,
   label: 'Pine umbrella bough ' + (b + 1),
   parent: t2,
   yaw: leanAz + b * TAU / 3 + 0.35 * centered(rng),
   slope: 1.15 + 0.45 * rng(),
   len: 2.0 + 0.65 * rng(),
   rad: 0.072,
   startBack: 0.18,
   uMin: 0.25
  });
 }
 for (const cfg of boughConfigs) {
  const boughStart = cfg.parent.tip.clone().addScaledVector(cfg.parent.dir, -cfg.startBack);
  const bough = makeSegment(cfg.id, cfg.label, boughStart,
   axisVec(cfg.yaw, cfg.slope), cfg.len, cfg.rad, cfg.parent.section.id, 'pine-bark', 22000, 2600, 56000);
  asset.parts.push(bough.section);

  const tufts = 26;
  for (let i = 0; i < tufts; i++) {
   const u = cfg.uMin + (1 - cfg.uMin) * (i / (tufts - 1));
   const phi = cfg.yaw + i * GOLDEN;
   const el = 0.06 + 0.85 * (u - 0.2) + 0.22 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(bough.section, u * bough.length, phi, u > 0.90 ? (1 - u) * 5 : null);
   if (i % 3 === 0) {
    addRibbon(bough.section, 'fascicle-fan-' + i, root, dir, UP, 0.50 + 0.22 * rng(), 0.40, -0.24, 0.22, 'pine-needle', 1.25, 0.48, (i % 2 ? 0.58 : -0.58));
   } else {
    addRibbon(bough.section, 'needle-tuft-' + i, root, dir, UP, 0.52 + 0.22 * rng(), 0.46, -0.28, 0.24, 'pine-needle', 1.25, 0.50, (i % 2 ? 0.28 : -0.28));
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 12. Coastal Sand Pine (Pinus clausa — 5.5–9 m crooked wind-sheared trunk with
//     persistent low lateral limbs hugging xeric scrub ridges)
// ---------------------------------------------------------------------------
function growSandPine(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.10, duration: 3, parts: []};
 const leanAz = rng() * TAU;

 const t0 = makeSegment('trunk-0', 'Crooked sand-pine trunk', new Vector3(0, 0.02, 0),
  axisVec(leanAz, 0.22 + 0.08 * rng()), 2.55 + 0.65 * rng(), 0.155,
  'ground', 'pine-bark', 145000, 18500, 210000);
 const t1Start = t0.tip.clone().addScaledVector(t0.dir, -0.20);
 const t1 = makeSegment('trunk-1', 'Upper crooked trunk', t1Start,
  axisVec(leanAz + 0.65 * centered(rng), 0.28 + 0.12 * rng()), 2.45 + 0.65 * rng(), 0.125,
  t0.section.id, 'pine-bark', 76000, 9600, 130000);
 asset.parts.push(t0.section, t1.section);

 // Persistent low lateral branch from lower trunk junction + two upper crown limbs
 const limbSpecs = [
  {parent: t0, yaw: leanAz + 2.1 + 0.5 * centered(rng), slope: 1.15, len: 1.65 + 0.50 * rng(), rad: 0.068},
  {parent: t1, yaw: leanAz - 0.7 + 0.4 * centered(rng), slope: 0.85, len: 1.55 + 0.48 * rng(), rad: 0.062},
  {parent: t1, yaw: leanAz + 1.3 + 0.4 * centered(rng), slope: 0.95, len: 1.50 + 0.45 * rng(), rad: 0.058}
 ];
 // Pine needle sprays directly along upper trunk-1
 for (let i = 0; i < 16; i++) {
  const u = 0.25 + 0.75 * (i / 15);
  const phi = leanAz + i * GOLDEN;
  const dir = new Vector3(Math.cos(phi) * 0.75, 0.66, Math.sin(phi) * 0.75).normalize();
  addRibbon(t1.section, 'crown-spray-' + i, mountOnCapsule(t1.section, u * t1.length, phi),
   dir, UP, 0.44 + 0.16 * rng(), 0.40, -0.24, 0.22, 'pine-needle', 1.1, 0.5, (i % 2 ? 0.35 : -0.35));
 }

 for (const [lIdx, spec] of limbSpecs.entries()) {
  const limbStart = spec.parent.tip.clone().addScaledVector(spec.parent.dir, -0.16);
  const limb = makeSegment('limb-' + lIdx, 'Sand-pine limb ' + (lIdx + 1), limbStart,
   axisVec(spec.yaw, spec.slope), spec.len, spec.rad, spec.parent.section.id, 'pine-bark', 16500, 2000, 46000);
  asset.parts.push(limb.section);
  const sprays = 26;
  for (let i = 0; i < sprays; i++) {
   const u = 0.24 + 0.76 * (i / (sprays - 1));
   const phi = spec.yaw + i * GOLDEN;
   const el = 0.05 + 0.72 * u + 0.25 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(limb.section, u * limb.length, phi, u > 0.90 ? (1 - u) * 5 : null);
   if (i % 3 === 0) {
    addRibbon(limb.section, 'fascicle-fan-' + i, root, dir, UP, 0.42 + 0.16 * rng(), 0.40, -0.20, 0.22, 'pine-needle', 1.15, 0.48, (i % 2 ? 0.56 : -0.56));
   } else {
    addRibbon(limb.section, 'fascicle-' + i, root, dir, UP, 0.44 + 0.18 * rng(), 0.46, -0.22, 0.22, 'pine-needle', 1.15, 0.48, (i % 2 ? 0.26 : -0.26));
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 13. Southern Wax Myrtle (Morella cerifera — 2.2–4 m multi-stemmed aromatic shrub/tree)
//     FNAI Coastal Swale / Strand: olive-green foliage ringing freshwater slack margins.
// ---------------------------------------------------------------------------
function growWaxMyrtle(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.075, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let s = 0; s < 4; s++) {
  const yaw = rot + s * TAU / 4 + 0.35 * centered(rng);
  const reach = 0.06 + 0.05 * rng();
  const base = new Vector3(reach * Math.cos(yaw), 0.015, reach * Math.sin(yaw));
  const len = 1.85 + 0.75 * rng();
  const stem = makeSegment('stem-' + s, 'Myrtle stem ' + (s + 1), base,
   axisVec(yaw, 0.26 + 0.18 * rng()), len, 0.048, 'ground', 'scrub-bark', 3600, 380, 9200);
  asset.parts.push(stem.section);

  const sprays = 24;
  for (let i = 0; i < sprays; i++) {
   const u = 0.32 + 0.68 * (i / (sprays - 1));
   const phi = yaw + i * GOLDEN;
   const el = 0.12 + 0.76 * u + 0.22 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(stem.section, u * stem.length, phi, u > 0.90 ? (1 - u) * 5 : null);
   if (i % 3 === 0) {
    addRibbon(stem.section, 'leaf-spray-' + i, root, dir, UP, 0.24 + 0.10 * rng(), 0.28, -0.20, 0.35, 'myrtle-leaf', 0.95, 0.55, (i % 2 ? 0.45 : -0.45));
   } else {
    addRibbon(stem.section, 'leaf-' + i, root, dir, UP, 0.26 + 0.10 * rng(), 0.34, -0.22, 0.38, 'myrtle-leaf', 0.95, 0.68);
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 14. Sea Rocket (Cakile constricta — succulent upper-berm Gulf pioneer brassica)
// ---------------------------------------------------------------------------
function growSeaRocket(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let b = 0; b < 4; b++) {
  const yaw = rot + b * TAU / 4 + 0.42 * centered(rng);
  const reach = 0.04 + 0.03 * rng();
  const base = new Vector3(reach * Math.cos(yaw), 0.015, reach * Math.sin(yaw));
  const len = 0.28 + 0.16 * rng();
  const stem = makeSegment('branch-' + b, 'Sea-rocket stem ' + (b + 1), base,
   axisVec(yaw, 0.55 + 0.32 * rng()), len, 0.026, 'ground', 'succulent-leaf', 72, 2.0, 760);
  asset.parts.push(stem.section);

  const leaves = 10;
  for (let i = 0; i < leaves; i++) {
   const u = 0.18 + 0.78 * (i / (leaves - 1));
   const phi = yaw + i * GOLDEN;
   const el = 0.24 + 0.60 * u + 0.14 * centered(rng);
   const dir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   const root = mountOnCapsule(stem.section, u * stem.length, phi, u > 0.90 ? (1 - u) * 5 : null);
   addRibbon(stem.section, 'leaf-' + i, root, dir, UP, 0.068 + 0.026 * (1 - 0.3 * u), 0.36, -0.32, 0.30, 'succulent-leaf', 1.20, 0.26);
   if (i >= 7) {
    addDab(stem.section, 'bloom-' + i, root, dir, UP, 0.038, 0.44, 0.08, 0.22, 'sea-rocket-bloom');
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 15. Gulf Bluestem (Schizachyrium maritimum — copper-plumed foredune/blowout bunchgrass)
// ---------------------------------------------------------------------------
function growGulfBluestem(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.38 * centered(rng);
  const reach = 0.04 + 0.05 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const height = 0.52 + 0.32 * rng();
  const radius = 0.025;
  const baseDir = axisVec(heading, 0.24 + 0.18 * rng());
  const tipDir = axisVec(heading + 0.28 * centered(rng), 0.36 + 0.22 * rng());

  const basal = makeSegment('base-' + t, 'Bluestem culm ' + (t + 1), basePos, baseDir, height * 0.54, radius,
   'ground', 'glaucous-blade', 78, 2.0, 620);
  const upper = makeSegment('tip-' + t, 'Bluestem plume ' + (t + 1), basal.tip, tipDir, height * 0.46, radius,
   basal.section.id, 'bluestem-copper', 34, 1.15, 380);
  asset.parts.push(basal.section, upper.section);

  for (let i = 0; i < 11; i++) {
   const u = 0.08 + 0.86 * (i / 10);
   const phi = heading + i * GOLDEN;
   const el = 0.20 + 0.50 * u;
   addRibbon(basal.section, 'leaf-' + i, mountOnCapsule(basal.section, u * basal.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.24 + 0.16 * rng(), 0.068, -0.62, 0.72, i % 3 === 0 ? 'broomsedge-straw' : 'glaucous-blade', 0.68, 0.82);
  }
  for (let b = 0; b < 5; b++) {
   const u = 0.25 + 0.75 * (b / 4);
   const phi = heading + b * GOLDEN;
   const brDir = new Vector3(Math.cos(phi) * 0.48, 0.88, Math.sin(phi) * 0.48).normalize();
   addRibbon(upper.section, 'panicle-' + b, mountOnCapsule(upper.section, u * upper.length, phi, b === 4 ? 0.22 : null),
    brDir, UP, 0.14 + 0.08 * rng(), 0.14, -0.30, 0.56, 'bluestem-copper', 0.76, 0.74);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 16. Beach Dune Sunflower (Helianthus debilis — spreading coastal back-berm aster)
// ---------------------------------------------------------------------------
function growDuneSunflower(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let s = 0; s < 4; s++) {
  const yaw = rot + s * TAU / 4 + 0.36 * centered(rng);
  const reach = 0.04 + 0.03 * rng();
  const base = new Vector3(reach * Math.cos(yaw), 0.015, reach * Math.sin(yaw));
  const len = 0.32 + 0.16 * rng();
  const stem = makeSegment('stem-' + s, 'Sunflower stem ' + (s + 1), base,
   axisVec(yaw, 0.62 + 0.28 * rng()), len, 0.025, 'ground', 'sunflower-leaf', 64, 1.8, 540);
  asset.parts.push(stem.section);

  for (let i = 0; i < 8; i++) {
   const u = 0.16 + 0.74 * (i / 7);
   const phi = yaw + i * GOLDEN;
   const el = 0.22 + 0.42 * u + 0.14 * centered(rng);
   const leafDir = new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
   addRibbon(stem.section, 'leaf-' + i, mountOnCapsule(stem.section, u * stem.length, phi),
    leafDir, UP, 0.095 + 0.035 * rng(), 0.54, -0.26, 0.42, 'sunflower-leaf', 1.15, 0.48);
  }
  const headRoot = mountOnCapsule(stem.section, stem.length * 0.96, yaw, 0.22);
  addDab(stem.section, 'head-disc-' + s, headRoot,
   new Vector3(Math.cos(yaw) * 0.35, 0.94, Math.sin(yaw) * 0.35), UP, 0.044, 0.65, 0.06, 0.25, 'pine-bark');
  for (let p = 0; p < 4; p++) {
   const pa = yaw + p * TAU / 4;
   addRibbon(stem.section, `bloom-${s}-${p}`, headRoot,
    new Vector3(Math.cos(pa) * 0.88, 0.48, Math.sin(pa) * 0.88), UP,
    0.068 + 0.012 * rng(), 0.48, -0.14, 0.48, 'dune-bloom-gold', 1.25, 0.26);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 17. Sea Purslane (Sesuvium portulacastrum — prostrate lower-berm / saline swale mat)
// ---------------------------------------------------------------------------
function growSeaPurslane(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let r = 0; r < 4; r++) {
  const yaw = rot + r * TAU / 4 + 0.35 * centered(rng);
  const base = new Vector3(0.03 * Math.cos(yaw), 0.015, 0.03 * Math.sin(yaw));
  const len = 0.44 + 0.24 * rng();
  const dir = new Vector3(Math.cos(yaw), 0.04 + 0.04 * rng(), Math.sin(yaw)).normalize();
  const stolon = makeSegment('stolon-' + r, 'Purslane runner ' + (r + 1), base, dir, len, 0.025,
   'ground', 'purslane-stem', 42, 2.6, 620);
  asset.parts.push(stolon.section);

  const localUp = worldDirToLocal(stolon.dir, UP);
  const localSide = worldDirToLocal(stolon.dir, new Vector3(-Math.sin(yaw), 0, Math.cos(yaw)));
  const pairs = 6;
  for (let i = 0; i < pairs; i++) {
   const u = 0.14 + 0.82 * (i / (pairs - 1));
   const yPos = u * stolon.length;
   const sideAz = yaw + (i % 2 ? Math.PI * 0.5 : -Math.PI * 0.5);
   for (const sideSign of [-1, 1]) {
    const root = mountOnCapsule(stolon.section, yPos, sideAz + (sideSign > 0 ? 0 : Math.PI));
    const bladeDir = localSide.clone().multiplyScalar(sideSign * 0.84).addScaledVector(localUp, 0.54).normalize();
    addRibbon(stolon.section, `leaf-${r}-${i}-${sideSign > 0 ? 'a' : 'b'}`, root,
     bladeDir, localUp, 0.066 + 0.022 * rng(), 0.44, -0.18, 0.24, 'succulent-leaf', 1.25, 0.22);
   }
   if (i === 3) {
    addDab(stolon.section, `bloom-${r}-${i}`, mountOnCapsule(stolon.section, yPos, yaw),
     localUp, localSide, 0.038, 0.36, 0.06, 0.18, 'sea-rocket-bloom');
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 18. Smooth Cordgrass (Spartina alterniflora — tall intertidal lagoon/swale marsh grass)
// ---------------------------------------------------------------------------
export const cordgrassRadius=.028;
function growSmoothCordgrass(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.055, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.34 * centered(rng);
  const reach = (t === 0 ? 0.04 : 0.12) + 0.05 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const height = (0.88 + 0.52 * (0.65 + 0.35 * rng()));
  const radius = cordgrassRadius;
  const basal = makeSegment('base-' + t, 'Cordgrass culm ' + (t + 1), basePos, axisVec(heading, 0.08 + 0.12 * rng()),
   height * 0.58, radius, 'ground', 'cordgrass-blade', 180, 3.1, 1100);
  const upper = makeSegment('tip-' + t, 'Cordgrass spike ' + (t + 1), basal.tip, axisVec(heading + 0.3 * centered(rng), 0.18 + 0.12 * rng()),
   height * 0.42, radius * 0.90, basal.section.id, 'cordgrass-blade', 64, 1.55, 680);
  asset.parts.push(basal.section, upper.section);

  for (let i = 0; i < 9; i++) {
   const u = 0.08 + 0.86 * (i / 8);
   const phi = heading + i * GOLDEN;
   const el = 0.28 + 0.46 * u;
   addRibbon(basal.section, 'leaf-' + i, mountOnCapsule(basal.section, u * basal.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.40 + 0.24 * rng(), 0.066, -0.70, 0.76, 'cordgrass-blade', 0.72, 0.78);
  }
  for (let i = 0; i < 2; i++) {
   const u = 0.22 + 0.60 * i;
   const phi = heading + i * GOLDEN;
   addRibbon(upper.section, 'leaf-u-' + i, mountOnCapsule(upper.section, u * upper.length, phi),
    new Vector3(Math.cos(phi) * 0.62, 0.78, Math.sin(phi) * 0.62), UP,
    0.26 + 0.12 * rng(), 0.060, -0.52, 0.74, 'cordgrass-blade', 0.70, 0.80);
  }
  addRibbon(upper.section, 'spikelet-' + t, mountOnCapsule(upper.section, upper.length, heading, 0.12),
   new Vector3(0.18 * Math.cos(heading), 0.98, 0.18 * Math.sin(heading)).normalize(), UP,
   0.18 + 0.06 * rng(), 0.062, -0.14, 0.60, 'reed-husk', 0.64, 0.84);
 }
 return asset;
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 20. Saltmeadow Cordgrass (Spartina patens — dense swirling cowlick dune-flat grass)
//     Lonard et al. (2010), FNAI Coastal Grassland / Dune Flat codominant.
// ---------------------------------------------------------------------------
function growSaltmeadowCordgrass(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.34 * centered(rng);
  const reach = 0.035 + 0.035 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const len = 0.40 + 0.22 * rng();
  const culm = makeSegment('culm-' + t, 'Saltmeadow tuft ' + (t + 1), basePos,
   axisVec(heading, 0.45 + 0.32 * rng()), len, 0.025, 'ground', 'cordgrass-blade', 44, 1.35, 520);
  asset.parts.push(culm.section);

  const blades = 22;
  for (let i = 0; i < blades; i++) {
   const u = 0.06 + 0.90 * (i / (blades - 1));
   const swirlPhi = heading + 0.45 + i * GOLDEN * 0.45 + 0.22 * centered(rng);
   const el = 0.14 + 0.44 * (1 - u * 0.45) + 0.12 * centered(rng);
   const mat = (i >= 18) ? 'reed-husk' : (i % 4 === 0 ? 'dune-culm' : 'cordgrass-blade');
   addRibbon(culm.section, 'blade-' + i, mountOnCapsule(culm.section, u * culm.length, swirlPhi),
    new Vector3(Math.cos(swirlPhi) * Math.cos(el), Math.sin(el), Math.sin(swirlPhi) * Math.cos(el)),
    UP, 0.28 + 0.20 * rng(), 0.056, -0.88, 0.84, mat, 0.72, 0.86);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 21. Seashore Dropseed (Sporobolus virginicus — low creeping dune-toe turf grass)
//     Lonard et al. (2013), FNAI Beach Dune & Coastal Grassland carpet species.
// ---------------------------------------------------------------------------
function growSeashoreDropseed(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.38 * centered(rng);
  const reach = 0.03 + 0.04 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const len = 0.26 + 0.12 * rng();
  const culm = makeSegment('culm-' + t, 'Dropseed runner ' + (t + 1), basePos,
   axisVec(heading, 0.72 + 0.35 * rng()), len, 0.025, 'ground', 'dune-culm', 36, 1.15, 480);
  asset.parts.push(culm.section);

  const blades = 14;
  for (let i = 0; i < blades; i++) {
   const u = 0.08 + 0.88 * (i / (blades - 1));
   const phi = heading + i * GOLDEN;
   const el = 0.26 + 0.62 * (1 - u * 0.3) + 0.12 * centered(rng);
   const mat = i % 3 === 0 ? 'glaucous-blade' : 'dune-culm';
   addRibbon(culm.section, 'blade-' + i, mountOnCapsule(culm.section, u * culm.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.18 + 0.12 * rng(), 0.068, -0.64, 0.76, mat, 0.74, 0.82);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 22. Gulf Muhly Grass (Muhlenbergia capillaris — rosy-purple plumed coastal fountain grass)
//     FNAI Coastal Grassland & Swale margin ornamental graminoid.
// ---------------------------------------------------------------------------
function growGulfMuhly(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 3; t++) {
  const heading = rot + t * TAU / 3 + 0.32 * centered(rng);
  const reach = 0.04 + 0.04 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const len = 0.38 + 0.16 * rng();
  const base = makeSegment('base-' + t, 'Muhly tussock ' + (t + 1), basePos,
   axisVec(heading, 0.28 + 0.16 * rng()), len, 0.027, 'ground', 'glaucous-blade', 62, 1.65, 560);
  asset.parts.push(base.section);

  for (let i = 0; i < 14; i++) {
   const u = 0.06 + 0.65 * (i / 13);
   const phi = heading + i * GOLDEN;
   const el = 0.24 + 0.62 * u;
   addRibbon(base.section, 'leaf-' + i, mountOnCapsule(base.section, u * base.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.34 + 0.20 * rng(), 0.045, -0.86, 0.80, i % 3 === 0 ? 'dune-culm' : 'glaucous-blade', 0.68, 0.88);
  }
  for (let p = 0; p < 12; p++) {
   const u = 0.56 + 0.42 * (p / 11);
   const phi = heading + p * GOLDEN + 0.2 * centered(rng);
   const el = 0.62 + 0.52 * ((p % 4) / 3);
   const root = mountOnCapsule(base.section, u * base.length, phi, p === 11 ? 0.22 : null);
   addRibbon(base.section, 'panicle-' + p, root,
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.32 + 0.18 * rng(), 0.26, -0.45, 0.66, 'muhly-plume', 0.84, 0.70, (p % 2 ? 0.32 : -0.32));
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 23. Bushy Broomsedge (Andropogon glomeratus — golden-straw coastal grassland bunchgrass)
//     FNAI Coastal Grassland & Moist Dune Swale thicket grass.
// ---------------------------------------------------------------------------
function growBroomsedge(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let t = 0; t < 2; t++) {
  const heading = rot + t * Math.PI + 0.42 * centered(rng);
  const reach = 0.045 + 0.04 * rng();
  const basePos = new Vector3(reach * Math.cos(heading), 0.015, reach * Math.sin(heading));
  const height = 0.72 + 0.38 * rng();
  const radius = 0.026;
  const basal = makeSegment('base-' + t, 'Broomsedge culm ' + (t + 1), basePos, axisVec(heading, 0.14 + 0.12 * rng()),
   height * 0.54, radius, 'ground', 'broomsedge-straw', 96, 2.2, 740);
  const upper = makeSegment('tip-' + t, 'Broomsedge broom ' + (t + 1), basal.tip, axisVec(heading + 0.22 * centered(rng), 0.16 + 0.12 * rng()),
   height * 0.46, 0.025, basal.section.id, 'bluestem-copper', 42, 1.15, 460);
  asset.parts.push(basal.section, upper.section);

  for (let i = 0; i < 12; i++) {
   const u = 0.06 + 0.88 * (i / 11);
   const phi = heading + i * GOLDEN;
   const el = 0.24 + 0.56 * u;
   addRibbon(basal.section, 'leaf-' + i, mountOnCapsule(basal.section, u * basal.length, phi),
    new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
    UP, 0.28 + 0.18 * rng(), 0.060, -0.66, 0.74, i % 3 === 0 ? 'glaucous-blade' : 'broomsedge-straw', 0.70, 0.82);
  }
  for (let p = 0; p < 10; p++) {
   const u = 0.16 + 0.82 * (p / 9);
   const phi = heading + p * GOLDEN;
   const brDir = new Vector3(Math.cos(phi) * 0.42, 0.90, Math.sin(phi) * 0.42).normalize();
   addRibbon(upper.section, 'panicle-' + p, mountOnCapsule(upper.section, u * upper.length, phi, p === 9 ? 0.20 : null),
    brDir, UP, 0.18 + 0.10 * rng(), 0.20, -0.26, 0.52, p % 2 === 0 ? 'broomsedge-straw' : 'bluestem-copper', 0.80, 0.72);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 24. Beach Pennywort (Hydrocotyle bonariensis — creeping sand/swale umbrella-leaf herb)
//     FNAI Beach Dune & Coastal Swale groundcover with glossy peltate parasols.
// ---------------------------------------------------------------------------
function growBeachPennywort(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 for (let s = 0; s < 3; s++) {
  const yaw = rot + s * TAU / 3 + 0.36 * centered(rng);
  const base = new Vector3(0.03 * Math.cos(yaw), 0.015, 0.03 * Math.sin(yaw));
  const len = 0.38 + 0.20 * rng();
  const dir = new Vector3(Math.cos(yaw), 0.03 + 0.03 * rng(), Math.sin(yaw)).normalize();
  const stolon = makeSegment('stolon-' + s, 'Pennywort stolon ' + (s + 1), base, dir, len, 0.025,
   'ground', 'vine-stem', 40, 2.4, 580);
  asset.parts.push(stolon.section);

  const localUp = worldDirToLocal(stolon.dir, UP);
  const localSide = worldDirToLocal(stolon.dir, new Vector3(-Math.sin(yaw), 0, Math.cos(yaw)));
  const upAz = Math.atan2(localUp.z, localUp.x);
  for (let i = 0; i < 5; i++) {
   const u = 0.16 + 0.80 * (i / 4);
   const root = mountOnCapsule(stolon.section, u * stolon.length, upAz + (i % 2 ? 0.28 : -0.28));
   const petDir = localUp.clone().multiplyScalar(0.92).addScaledVector(localSide, (i % 2 ? 0.32 : -0.32)).normalize();
   addRibbon(stolon.section, `petiole-${s}-${i}`, root, petDir, localSide,
    0.10 + 0.05 * rng(), 0.06, -0.10, 0.34, 'pennywort-green', 0.65, 0.60);
   addDab(stolon.section, `parasol-${s}-${i}`, root, localUp, localSide,
    0.056 + 0.018 * rng(), 0.86, 0.04, 0.22, 'pennywort-green');
   if (i === 2 || i === 4) {
    addDab(stolon.section, `umbel-${s}-${i}`, root, petDir, localSide, 0.038, 0.56, 0.06, 0.24, 'sea-oat-plume');
   }
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// 25. Gulf Coast Lupine (Lupinus westianus — Panhandle endemic indigo-spiked dune herb)
//     FNAI Florida Panhandle Beach Dune / Scrub endemic (30.1°N Bay County dunes).
// ---------------------------------------------------------------------------
function growGulfLupine(id, name, seed) {
 const rng = randomSequence(seed);
 const asset = {id, name, spacing: 0.05, duration: 3, parts: []};
 const rot = rng() * TAU;

 const rosette = makeSegment('rosette', 'Silvery lupine crown', new Vector3(0, 0.015, 0), UP, 0.18, 0.028,
  'ground', 'woolly-leaf', 140, 4.2, 920);
 asset.parts.push(rosette.section);

 for (let i = 0; i < 12; i++) {
  const phi = rot + i * GOLDEN;
  const el = 0.16 + 0.42 * (i / 11);
  addRibbon(rosette.section, 'leaf-' + i, mountOnCapsule(rosette.section, 0.02 + 0.14 * (i / 11), phi),
   new Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)),
   UP, 0.16 + 0.06 * rng(), 0.26, -0.24, 0.42, 'woolly-leaf', 1.1, 0.36);
 }

 for (let r = 0; r < 2; r++) {
  const yaw = rot + r * Math.PI * 0.92 + 0.4 * centered(rng);
  const len = (r === 0 ? 0.38 : 0.30) + 0.12 * rng();
  const raceme = makeSegment('raceme-' + r, 'Lupine flower spike ' + (r + 1), rosette.tip,
   axisVec(yaw, 0.18 + 0.16 * rng()), len, 0.025, rosette.section.id, 'woolly-leaf', 56, 2.4, 560);
  asset.parts.push(raceme.section);

  for (let i = 0; i < 4; i++) {
   const u = 0.06 + 0.28 * (i / 3);
   const phi = yaw + i * GOLDEN;
   addRibbon(raceme.section, 'bract-' + i, mountOnCapsule(raceme.section, u * raceme.length, phi),
    new Vector3(Math.cos(phi) * 0.72, 0.68, Math.sin(phi) * 0.72), UP,
    0.11, 0.26, -0.22, 0.40, 'woolly-leaf', 1.0, 0.45);
  }
  for (let f = 0; f < 12; f++) {
   const u = 0.38 + 0.60 * (f / 11);
   const phi = yaw + f * GOLDEN;
   const flDir = new Vector3(Math.cos(phi) * 0.76, 0.65, Math.sin(phi) * 0.76).normalize();
   const root = mountOnCapsule(raceme.section, u * raceme.length, phi, f === 11 ? 0.20 : null);
   addRibbon(raceme.section, 'petal-' + f, root, flDir, UP,
    0.062 + 0.014 * (1 - u * 0.4), 0.46, 0.12, 0.34, f % 4 === 1 ? 'dune-bloom-rose' : 'lupine-blue', 1.15, 0.32);
  }
 }
 return asset;
}

// ---------------------------------------------------------------------------
// Canonical Species Registry (indices 0..25) & Continuous Physiological Niche Functions
// Calibrated to St. Andrews / Shell Island / Perdido Key FNAI transect zones.
// ---------------------------------------------------------------------------
export const COASTAL_SPECIES = [
 {
  id: 'coastal-reed',
  spread:{fresh:1},
  name: 'Coastal wetland reed',
  scientificName: 'Phragmites / Cladium',
  guild: 'wetland',
  heightRange: [1.1, 2.7],
  spreadRadius: 1.75,
  ramets: [2, 5],
  minClearance: 0.70,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 340,
  windSculpt: 0.12,
  canopyTint: [0.16, 0.22, 0.08],
  grow: (id, name, seed) => growCrown(id, name, seed, 0.96, 1),
  suitability(e) {
   const shore = smooth((e.shoreDistance - 24) / 4);
   const water = band(e.elevation, -0.56, 0.52, 0.22);
   const moist = smooth((e.moisture - 0.52) / 0.26);
   const salt = 1 - smooth((e.salinity - 0.42) / 0.30);
   const spray = 1 - smooth((e.saltSpray - 0.52) / 0.30);
   const burial = 1 - smooth((e.sandMobility - 0.35) / 0.25);
   return shore * water * moist * salt * spray * burial * (1 - 0.85 * e.rosemaryInhibition);
  }
 },
 {
  id: 'sea-oats',
  lateralBud: .59,
  spread:{dune:.84},
  name: 'Sea oats',
  scientificName: 'Uniola paniculata',
  guild: 'foredune',
  heightRange: [0.95, 1.9],
  spreadRadius: 1.9,
  ramets: [3, 6],
  minClearance: 0.50,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 340,
  windSculpt: 0.15,
  canopyTint: [0.42, 0.40, 0.18],
  grow: growSeaOats,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 17.5) / 3.5);
   const dry = band(e.elevation, 0.72, 6.0, 0.34) * (1 - smooth((e.moisture - 0.45) / 0.22));
   // Sea oats thrive on blowing quartz sand (sand burial stimulates tillering, Wagner 1964)
   const burial = 0.28 + 0.72 * smooth((e.sandMobility - 0.08) / 0.34);
   const spray = 0.25 + 0.75 * band(e.saltSpray, 0.18, 1.35, 0.22);
   const salt = 1 - smooth((e.salinity - 0.58) / 0.28);
   return shore * dry * burial * spray * salt * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'bitter-panic',
  lateralBud: .53,
  spread:{dune:.80},
  name: 'Bitter panicgrass',
  scientificName: 'Panicum amarum',
  guild: 'foredune',
  heightRange: [0.85, 1.65],
  spreadRadius: 1.55,
  ramets: [2, 5],
  minClearance: 0.50,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 330,
  windSculpt: 0.12,
  canopyTint: [0.30, 0.33, 0.22],
  grow: growBitterPanic,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 16.5) / 3.5);
   const elev = band(e.elevation, 0.65, 5.2, 0.32);
   const moist = band(e.moisture, 0.02, 0.56, 0.18);
   const spray = 0.3 + 0.7 * band(e.saltSpray, 0.22, 1.35, 0.22);
   const mob = 0.32 + 0.68 * smooth((e.sandMobility - 0.06) / 0.30);
   return shore * elev * moist * spray * mob * (1 - 0.86 * e.rosemaryInhibition);
  }
 },
 {
  id: 'railroad-vine',
  name: 'Railroad vine',
  scientificName: 'Ipomoea pes-caprae',
  guild: nectarGuilds['railroad-vine'],
  heightRange: [0.16, 0.28],
  spreadRadius: 2.3,
  ramets: [1, 2],
  minClearance: 1.25,
  allelopathic: false,
  conform: 1.0,
  maxRenderDist: 185,
  windSculpt: 0.0,
  canopyTint: [0.16, 0.34, 0.16],
  grow: growRailroadVine,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 14.5) / 3.0);
   const berm = band(e.elevation, 0.56, 3.2, 0.28);
   const dry = 1 - smooth((e.moisture - 0.38) / 0.20);
   const spray = smooth((e.saltSpray - 0.28) / 0.28);
   const mob = 0.35 + 0.65 * smooth((e.sandMobility - 0.10) / 0.28);
   const flat = 1 - smooth((e.slope - 0.36) / 0.18);
   return shore * berm * dry * spray * mob * flat * (1 - 0.90 * e.rosemaryInhibition);
  }
 },
 {
  id: 'beach-elder',
  name: 'Beach elder',
  scientificName: 'Iva imbricata',
  guild: 'pioneer',
  heightRange: [0.35, 0.72],
  spreadRadius: 1.35,
  ramets: [1, 3],
  minClearance: 0.64,
  allelopathic: false,
  conform: 0.25,
  maxRenderDist: 270,
  windSculpt: 0.10,
  canopyTint: [0.32, 0.42, 0.18],
  grow: growBeachElder,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 15.5) / 3.0);
   const elev = band(e.elevation, 0.62, 3.6, 0.30);
   const dry = 1 - smooth((e.moisture - 0.46) / 0.20);
   const spray = smooth((e.saltSpray - 0.26) / 0.26);
   const mob = 0.3 + 0.7 * smooth((e.sandMobility - 0.08) / 0.30);
   return shore * elev * dry * spray * mob * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'goldenaster',
  name: "Godfrey's goldenaster",
  scientificName: 'Chrysopsis godfreyi',
  guild: nectarGuilds['goldenaster'],
  heightRange: [0.32, 0.58],
  spreadRadius: 1.15,
  ramets: [1, 3],
  minClearance: 0.52,
  allelopathic: false,
  conform: 0.25,
  maxRenderDist: 190,
  windSculpt: 0.08,
  canopyTint: [0.42, 0.44, 0.24],
  grow: growGoldenaster,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 20) / 4.0);
   const elev = band(e.elevation, 0.75, 5.5, 0.36);
   const dry = 1 - smooth((e.moisture - 0.34) / 0.18);
   const spray = band(e.saltSpray, 0.12, 0.90, 0.18);
   const mob = band(e.sandMobility, 0.04, 0.78, 0.18);
   return shore * elev * dry * spray * mob * (1 - 0.92 * e.rosemaryInhibition);
  }
 },
 {
  id: 'prickly-pear',
  name: 'Coastal prickly pear',
  scientificName: 'Opuntia humifusa',
  guild: 'scrub',
  heightRange: [0.24, 0.48],
  spreadRadius: 1.15,
  ramets: [1, 2],
  minClearance: 0.72,
  allelopathic: false,
  conform: 0.85,
  maxRenderDist: 185,
  windSculpt: 0.04,
  canopyTint: [0.16, 0.30, 0.14],
  grow: growPricklyPear,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 26) / 5.0);
   const elev = band(e.elevation, 0.95, 6.2, 0.40);
   const xeric = 1 - smooth((e.moisture - 0.28) / 0.18);
   const spray = 1 - smooth((e.saltSpray - 0.76) / 0.25);
   const stable = 1 - smooth((e.sandMobility - 0.48) / 0.25);
   return shore * elev * xeric * spray * stable * (1 - 0.72 * e.rosemaryInhibition);
  }
 },
 {
  id: 'needlerush',
  lateralBud: .86,
  name: 'Black needlerush',
  scientificName: 'Juncus roemerianus',
  guild: 'wetland',
  heightRange: [0.78, 1.45],
  spreadRadius: 1.65,
  ramets: [2, 5],
  minClearance: 0.65,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 320,
  windSculpt: 0.06,
  canopyTint: [0.14, 0.18, 0.09],
  grow: growNeedlerush,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 28) / 5.0);
   const elev = band(e.elevation, -0.36, 0.42, 0.22);
   const moist = smooth((e.moisture - 0.54) / 0.24);
   const brackish = 0.45 + 0.55 * smooth((e.salinity - 0.12) / 0.24);
   const spray = 1 - smooth((e.saltSpray - 0.70) / 0.28);
   const burial = 1 - smooth((e.sandMobility - 0.26) / 0.20);
   return shore * elev * moist * brackish * spray * burial * (1 - 0.85 * e.rosemaryInhibition);
  }
 },
 {
  id: 'saw-palmetto',
  lateralBud: .83,
  spread:{understory:.52},
  name: 'Saw palmetto',
  scientificName: 'Serenoa repens',
  guild: 'scrub',
  heightRange: [0.75, 1.45],
  spreadRadius: 2.35,
  ramets: [2, 4],
  minClearance: 1.10,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 350,
  windSculpt: 0.08,
  canopyTint: [0.14, 0.26, 0.14],
  grow: (id, name, seed) => growCoastalPalm('saw-palmetto', seed, {id, name}),
  suitability(e) {
   const shore = smooth((e.shoreDistance - 48) / 8.0);
   const elev = band(e.elevation, 0.42, 5.4, 0.35);
   const moist = band(e.moisture, 0.08, 0.72, 0.20);
   const spray = 1 - smooth((e.saltSpray - 0.56) / 0.24);
   const stable = 1 - smooth((e.sandMobility - 0.36) / 0.22);
   const salt = 1 - smooth((e.salinity - 0.40) / 0.22);
   return shore * elev * moist * spray * stable * salt * (1 - 0.48 * e.rosemaryInhibition);
  }
 },
 {
  id: 'rosemary',
  name: 'Florida rosemary',
  scientificName: 'Ceratiola ericoides',
  guild: 'scrub',
  heightRange: [0.85, 1.65],
  spreadRadius: 1.40,
  ramets: [1, 2],
  minClearance: 1.15,
  allelopathic: true,
  conform: 0.0,
  maxRenderDist: 350,
  windSculpt: 0.10,
  canopyTint: [0.18, 0.23, 0.14],
  grow: growRosemary,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 58) / 8.0);
   const high = smooth((e.elevation - 1.35) / 0.65);
   const xeric = 1 - smooth((e.moisture - 0.26) / 0.16);
   const spray = 1 - smooth((e.saltSpray - 0.46) / 0.22);
   const stable = 1 - smooth((e.sandMobility - 0.34) / 0.20);
   const salt = 1 - smooth((e.salinity - 0.28) / 0.18);
   return shore * high * xeric * spray * stable * salt;
  }
 },
 {
  id: 'sand-live-oak',
  name: 'Sand live oak',
  scientificName: 'Quercus geminata',
  guild: 'scrub',
  heightRange: [3.2, 5.8],
  spreadRadius: 2.8,
  ramets: [1, 2],
  minClearance: 2.4,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 375,
  windSculpt: 0.18,
  canopyTint: [0.12, 0.19, 0.10],
  grow: growSandLiveOak,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 64) / 10.0);
   const elev = smooth((e.elevation - 0.90) / 0.55);
   const moist = band(e.moisture, 0.06, 0.56, 0.20);
   const spray = 1 - smooth((e.saltSpray - 0.42) / 0.20);
   const shelter = 1 - smooth((e.windExposure - 1.08) / 0.35);
   const stable = 1 - smooth((e.sandMobility - 0.24) / 0.16);
   const salt = 1 - smooth((e.salinity - 0.26) / 0.18);
   return shore * elev * moist * spray * shelter * stable * salt * (1 - 0.45 * e.rosemaryInhibition);
  }
 },
 {
  id: 'slash-pine',
  name: 'Coastal slash pine',
  scientificName: 'Pinus elliottii',
  guild: 'woodland',
  heightRange: [8.0, 12.5],
  spreadRadius: 3.6,
  ramets: [1, 2],
  minClearance: 3.2,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 385,
  windSculpt: 0.06,
  canopyTint: [0.10, 0.18, 0.10],
  grow: growSlashPine,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 60) / 12.0);
   const elev = band(e.elevation, 0.48, 7.5, 0.35);
   const moist = band(e.moisture, 0.08, 0.72, 0.22);
   const spray = 1 - smooth((e.saltSpray - 0.36) / 0.20);
   const stable = 1 - smooth((e.sandMobility - 0.22) / 0.16);
   const salt = 1 - smooth((e.salinity - 0.24) / 0.16);
   return shore * elev * moist * spray * stable * salt * (1 - 0.55 * e.rosemaryInhibition);
  }
 },
 {
  id: 'sand-pine',
  name: 'Coastal sand pine',
  scientificName: 'Pinus clausa',
  guild: 'scrub',
  heightRange: [5.5, 9.2],
  spreadRadius: 2.9,
  ramets: [1, 2],
  minClearance: 2.6,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 380,
  windSculpt: 0.12,
  canopyTint: [0.12, 0.20, 0.11],
  grow: growSandPine,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 72) / 12.0);
   const high = smooth((e.elevation - 1.35) / 0.65);
   const xeric = 1 - smooth((e.moisture - 0.32) / 0.18);
   const spray = 1 - smooth((e.saltSpray - 0.42) / 0.20);
   const stable = 1 - smooth((e.sandMobility - 0.30) / 0.18);
   const salt = 1 - smooth((e.salinity - 0.24) / 0.16);
   return shore * high * xeric * spray * stable * salt * (1 - 0.35 * e.rosemaryInhibition);
  }
 },
 {
  id: 'wax-myrtle',
  name: 'Southern wax myrtle',
  scientificName: 'Morella cerifera',
  guild: 'wetland',
  heightRange: [2.2, 4.0],
  spreadRadius: 2.0,
  ramets: [1, 3],
  minClearance: 1.55,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 360,
  windSculpt: 0.12,
  canopyTint: [0.18, 0.25, 0.12],
  grow: growWaxMyrtle,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 38) / 8.0);
   const elev = band(e.elevation, -0.06, 1.85, 0.28);
   const moist = smooth((e.moisture - 0.34) / 0.22);
   const spray = 1 - smooth((e.saltSpray - 0.56) / 0.24);
   const salt = 1 - smooth((e.salinity - 0.42) / 0.24);
   const burial = 1 - smooth((e.sandMobility - 0.28) / 0.18);
   return shore * elev * moist * spray * salt * burial * (1 - 0.65 * e.rosemaryInhibition);
  }
 },
 {
  id: 'sea-rocket',
  name: 'Sea rocket',
  scientificName: 'Cakile constricta',
  guild: nectarGuilds['sea-rocket'],
  heightRange: [0.28, 0.52],
  spreadRadius: 1.05,
  ramets: [1, 3],
  minClearance: 0.52,
  allelopathic: false,
  conform: 0.45,
  maxRenderDist: 195,
  windSculpt: 0.06,
  canopyTint: [0.24, 0.38, 0.20],
  grow: growSeaRocket,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 12.5) / 2.2);
   const elev = band(e.elevation, 0.42, 2.8, 0.25);
   const dry = 1 - smooth((e.moisture - 0.48) / 0.22);
   const spray = smooth((e.saltSpray - 0.26) / 0.26);
   const mob = 0.35 + 0.65 * smooth((e.sandMobility - 0.08) / 0.28);
   return shore * elev * dry * spray * mob * (1 - 0.90 * e.rosemaryInhibition);
  }
 },
 {
  id: 'gulf-bluestem',
  name: 'Gulf bluestem',
  scientificName: 'Schizachyrium maritimum',
  guild: 'foredune',
  heightRange: [0.48, 0.88],
  spreadRadius: 1.30,
  ramets: [3, 6],
  minClearance: 0.44,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 280,
  windSculpt: 0.12,
  canopyTint: [0.32, 0.34, 0.22],
  grow: growGulfBluestem,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 16.0) / 3.5);
   const elev = band(e.elevation, 0.65, 5.2, 0.32);
   const dry = 1 - smooth((e.moisture - 0.42) / 0.20);
   const spray = band(e.saltSpray, 0.14, 1.15, 0.20);
   const mob = 0.30 + 0.70 * smooth((e.sandMobility - 0.06) / 0.32);
   return shore * elev * dry * spray * mob * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'dune-sunflower',
  name: 'Beach dune sunflower',
  scientificName: 'Helianthus debilis',
  guild: nectarGuilds['dune-sunflower'],
  heightRange: [0.30, 0.58],
  spreadRadius: 1.35,
  ramets: [1, 3],
  minClearance: 0.65,
  allelopathic: false,
  conform: 0.40,
  maxRenderDist: 205,
  windSculpt: 0.08,
  canopyTint: [0.28, 0.36, 0.16],
  grow: growDuneSunflower,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 18.0) / 3.5);
   const elev = band(e.elevation, 0.68, 4.8, 0.34);
   const moist = band(e.moisture, 0.04, 0.48, 0.18);
   const spray = band(e.saltSpray, 0.10, 0.92, 0.20);
   const mob = 0.25 + 0.75 * band(e.sandMobility, 0.02, 0.65, 0.18);
   return shore * elev * moist * spray * mob * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'sea-purslane',
  name: 'Sea purslane',
  scientificName: 'Sesuvium portulacastrum',
  guild: 'pioneer',
  heightRange: [0.10, 0.24],
  spreadRadius: 1.45,
  ramets: [1, 2],
  minClearance: 0.75,
  allelopathic: false,
  conform: 0.90,
  maxRenderDist: 175,
  windSculpt: 0.0,
  canopyTint: [0.24, 0.32, 0.18],
  grow: growSeaPurslane,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 12.5) / 2.2);
   const elev = band(e.elevation, 0.04, 1.45, 0.22);
   const moist = smooth((e.moisture - 0.12) / 0.24);
   const salTol = 0.35 + 0.65 * smooth((e.salinity - 0.08) / 0.26);
   const flat = 1 - smooth((e.slope - 0.34) / 0.16);
   return shore * elev * moist * salTol * flat * (1 - 0.90 * e.rosemaryInhibition);
  }
 },
 {
  id: 'smooth-cordgrass',
  lateralBud: .97,
  spread:{tidal:1},
  name: 'Smooth cordgrass',
  scientificName: 'Spartina alterniflora',
  guild: 'wetland',
  heightRange: [0.85, 1.55],
  spreadRadius: 1.60,
  ramets: [2, 5],
  minClearance: 0.62,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 330,
  windSculpt: 0.08,
  canopyTint: [0.24, 0.34, 0.14],
  grow: growSmoothCordgrass,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 30.0) / 5.0);
   const elev = band(e.elevation, -0.34, 0.46, 0.22);
   const moist = smooth((e.moisture - 0.52) / 0.22);
   const brackish = 0.35 + 0.65 * smooth((e.salinity - 0.08) / 0.24);
   const burial = 1 - smooth((e.sandMobility - 0.26) / 0.20);
   return shore * elev * moist * brackish * burial * (1 - 0.85 * e.rosemaryInhibition);
  }
 },
 {
  id: 'cabbage-palm',
  name: 'Coastal cabbage palm',
  scientificName: 'Sabal palmetto',
  guild: 'woodland',
  heightRange: [5.4, 8.6],
  spreadRadius: 2.80,
  ramets: [1, 1],
  minClearance: 2.50,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 380,
  windSculpt: 0.10,
  canopyTint: [0.14, 0.26, 0.14],
  grow: (id, name, seed) => growCoastalPalm('cabbage-palm', seed, {id, name}),
  suitability(e) {
   const shore = smooth((e.shoreDistance - 56.0) / 10.0);
   const elev = band(e.elevation, 0.45, 5.2, 0.32);
   const moist = band(e.moisture, 0.14, 0.78, 0.20);
   const spray = 1 - smooth((e.saltSpray - 0.44) / 0.20);
   const stable = 1 - smooth((e.sandMobility - 0.26) / 0.16);
   const salt = 1 - smooth((e.salinity - 0.30) / 0.18);
   return shore * elev * moist * spray * stable * salt * (1 - 0.60 * e.rosemaryInhibition);
  }
 },
 {
  id: 'saltmeadow-cordgrass',
  name: 'Saltmeadow cordgrass',
  scientificName: 'Spartina patens',
  guild: 'foredune',
  heightRange: [0.35, 0.72],
  spreadRadius: 1.45,
  ramets: [3, 6],
  minClearance: 0.42,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 245,
  windSculpt: 0.16,
  canopyTint: [0.30, 0.38, 0.16],
  grow: growSaltmeadowCordgrass,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 18.0) / 3.5);
   const elev = band(e.elevation, 0.28, 4.6, 0.30);
   const moist = band(e.moisture, 0.06, 0.68, 0.18);
   const spray = 0.25 + 0.75 * band(e.saltSpray, 0.08, 1.05, 0.20);
   const salt = 1 - smooth((e.salinity - 0.56) / 0.26);
   return shore * elev * moist * spray * salt * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'seashore-dropseed',
  name: 'Seashore dropseed',
  scientificName: 'Sporobolus virginicus',
  guild: 'foredune',
  heightRange: [0.18, 0.38],
  spreadRadius: 1.30,
  ramets: [3, 6],
  minClearance: 0.40,
  allelopathic: false,
  conform: 0.45,
  maxRenderDist: 175,
  windSculpt: 0.08,
  canopyTint: [0.32, 0.40, 0.20],
  grow: growSeashoreDropseed,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 14.5) / 2.6);
   const elev = band(e.elevation, 0.45, 3.8, 0.28);
   const moist = band(e.moisture, 0.02, 0.52, 0.18);
   const spray = 0.30 + 0.70 * band(e.saltSpray, 0.16, 1.25, 0.22);
   const mob = 0.35 + 0.65 * smooth((e.sandMobility - 0.05) / 0.28);
   return shore * elev * moist * spray * mob * (1 - 0.90 * e.rosemaryInhibition);
  }
 },
 {
  id: 'gulf-muhly',
  name: 'Gulf muhly grass',
  scientificName: 'Muhlenbergia capillaris',
  guild: 'wetland',
  heightRange: [0.55, 1.05],
  spreadRadius: 1.35,
  ramets: [2, 5],
  minClearance: 0.54,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 255,
  windSculpt: 0.12,
  canopyTint: [0.46, 0.28, 0.36],
  grow: growGulfMuhly,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 28.0) / 4.5);
   const elev = band(e.elevation, 0.05, 2.8, 0.28);
   const moist = band(e.moisture, 0.22, 0.76, 0.18);
   const salt = 1 - smooth((e.salinity - 0.44) / 0.24);
   const burial = 1 - smooth((e.sandMobility - 0.32) / 0.20);
   return shore * elev * moist * salt * burial * (1 - 0.85 * e.rosemaryInhibition);
  }
 },
 {
  id: 'broomsedge',
  name: 'Bushy broomsedge',
  scientificName: 'Andropogon glomeratus',
  guild: 'foredune',
  heightRange: [0.70, 1.30],
  spreadRadius: 1.40,
  ramets: [2, 5],
  minClearance: 0.50,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 285,
  windSculpt: 0.12,
  canopyTint: [0.44, 0.34, 0.18],
  grow: growBroomsedge,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 26.0) / 4.5);
   const elev = band(e.elevation, 0.30, 4.5, 0.32);
   const moist = band(e.moisture, 0.08, 0.64, 0.18);
   const spray = 1 - smooth((e.saltSpray - 0.72) / 0.25);
   const stable = 1 - smooth((e.sandMobility - 0.42) / 0.22);
   return shore * elev * moist * spray * stable * (1 - 0.86 * e.rosemaryInhibition);
  }
 },
 {
  id: 'beach-pennywort',
  name: 'Beach pennywort',
  scientificName: 'Hydrocotyle bonariensis',
  guild: 'pioneer',
  heightRange: [0.12, 0.24],
  spreadRadius: 1.35,
  ramets: [2, 4],
  minClearance: 0.56,
  allelopathic: false,
  conform: 0.90,
  maxRenderDist: 165,
  windSculpt: 0.0,
  canopyTint: [0.22, 0.42, 0.16],
  grow: growBeachPennywort,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 16.0) / 3.0);
   const elev = band(e.elevation, 0.15, 2.6, 0.26);
   const moist = band(e.moisture, 0.18, 0.72, 0.18);
   const flat = 1 - smooth((e.slope - 0.36) / 0.16);
   const salt = 1 - smooth((e.salinity - 0.48) / 0.24);
   return shore * elev * moist * flat * salt * (1 - 0.88 * e.rosemaryInhibition);
  }
 },
 {
  id: 'gulf-lupine',
  name: 'Gulf Coast lupine',
  scientificName: 'Lupinus westianus',
  guild: nectarGuilds['gulf-lupine'],
  heightRange: [0.42, 0.85],
  spreadRadius: 1.15,
  ramets: [1, 3],
  minClearance: 0.62,
  allelopathic: false,
  conform: 0.0,
  maxRenderDist: 210,
  windSculpt: 0.08,
  canopyTint: [0.30, 0.34, 0.48],
  grow: growGulfLupine,
  suitability(e) {
   const shore = smooth((e.shoreDistance - 22.0) / 3.5);
   const elev = band(e.elevation, 0.85, 5.6, 0.36);
   const dry = 1 - smooth((e.moisture - 0.36) / 0.18);
   const spray = band(e.saltSpray, 0.08, 0.85, 0.20);
   const mob = band(e.sandMobility, 0.03, 0.72, 0.18);
   return shore * elev * dry * spray * mob * (1 - 0.88 * e.rosemaryInhibition);
  }
 }
];

export const SPECIES_BY_ID = new Map(COASTAL_SPECIES.map(s => [s.id, s]));

export function growCoastalSpecies(speciesId, seed, overrides = {}) {
 const spec = SPECIES_BY_ID.get(speciesId);
 if (!spec) throw Error('Unknown coastal species: ' + speciesId);
 const grow = overrides.live && speciesId==='prickly-pear' ? growDuneCactus : spec.grow;
 const id='example-'+spec.id,name=overrides.name??spec.name;
 const asset = overrides.live&&palmProfiles[speciesId]?growCoastalPalm(speciesId,seed,{id,name,live:true}):grow(id,name,seed,overrides.live);
 asset.speciesId = spec.id;
 return asset;
}

export function clonalGrowth(spec,habitat){
 let weight=0;
 for(const key in spec.spread)weight+=habitat[key]*spec.spread[key];
 return weight;
}

export function speciesSuitability(spec, env) {
 const pioneer = spec.guild==='pioneer' || spec.id==='bitter-panic' || spec.id==='sea-oats' || spec.id==='sea-rocket';
 return clamp(spec.suitability(env), 0, 1) * ((pioneer ? env.pioneerCover : env.duneCover) ?? 1);
}

// Phenotypic plasticity emerging from local physical stressors:
// - Salt spray + wind exposure cause aerodynamic stunting and leeward anemomorphosis
// - Favorable water + low salt boost vigour
export function phenotypicPlasticity(spec, env, rng) {
 const suit = speciesSuitability(spec, env);
 const windStress = clamp((env.windExposure - 0.75) * 0.45 + env.saltSpray * 0.28, 0, 1);
 const sizeScale = clamp((0.68 + 0.42 * suit + 0.16 * centered(rng)) * (1 - 0.24 * spec.windSculpt * windStress * 3), 0.52, 1.32);
 const bend = spec.windSculpt * clamp(env.windExposure, 0.2, 1.6) * (0.65 + 0.35 * rng());
 const leanX = (env.windDirX ?? 0.422618) * bend;
 const leanZ = (env.windDirZ ?? 0.906308) * bend;
 const vitality = clamp(0.76 + 0.36 * suit - 0.18 * windStress * (spec.guild === 'scrub' ? 1.2 : 0.4), 0.65, 1.15);
 return {sizeScale, leanX, leanZ, vitality};
}

// Low salt-marsh stands use the same rooted flexures as the dune flora.
// Heights and root spacing describe one shoot cluster, not the whole clone.
export function growMarshPlant(spec,seed){
 const {id,name,scientificName,naturalScale:scale=marshScale}=spec,rng=randomSequence(seed);
 const asset={id:'example-'+id,speciesId:id,name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'wetland',scientificName,maxRenderDist:110,conform:.75,naturalScale:scale}};
 const rot=TAU*rng();
 const shoot=(i,n,rise,radius,tilt,material,girth=.025)=>{
  const phi=rot+i*GOLDEN,rad=radius*Math.sqrt(i/n);
  const foot=new Vector3(rad*Math.cos(phi),.008,rad*Math.sin(phi));
  const segment=makeSegment('base-'+i,'Rooted shoot '+(i+1),foot,axisVec(phi,tilt),
   rise*(.82+.29*rng()),girth,'ground',material,42,1.6,310);
  asset.parts.push(segment.section);
  return segment;
 };
 const outward=(angle,y)=>new Vector3(Math.cos(angle),y,Math.sin(angle));
 if(id==='sea-oxeye'){
  for(let i=0;i<8;i++){
   const {section:s,length:L}=shoot(i,8,i<5?.51:.28,.10,.07+i*.097,'dune-culm');
   for(let j=0;j<10;j++)for(let side=0;side<2;side++){
    const phi=rot+i+j*1.57+side*Math.PI;
    addRibbon(s,'leaf-'+j+'-'+side,mountOnCapsule(s,L*(.075+.087*j),phi),
     outward(phi,.14+j*.08),UP,(.162-.007*j)*(.9+.2*rng()),.27,-.26,.42,'woolly-leaf',1.26,.05);
   }
   if(i>=5)continue;
   const tip=mountOnCapsule(s,L,rot,.01);
   addDab(s,'bloom-disc',tip,new Vector3(.1,1,.05),UP,.036,.65,.02,.17,'rush-tip');
   s.marks.at(-1).color='#c57a19';
   for(let j=0;j<11;j++){
    const phi=rot+j*TAU/11;
    addRibbon(s,'ray-'+j,tip,outward(phi,.48+.3*rng()),UP,
     .056+.009*rng(),.24,-.19,.4,'dune-bloom-gold',1.42,.02);
   }
  }
 }else if(id==='gulf-coast-spikerush'){
  // Unbranched, round culms. A young outer shoot has not yet borne a
  // terminal spike. The reddish basal sheaths stay as the seed ripens.
  for(let i=0;i<13;i++){
   const phi=rot+i*GOLDEN;
   const {section:s,length:L}=shoot(i,13,.65-.019*i,.074,.023+.014*i+.08*rng(),
    i%3?'cordgrass-blade':'herb-stem');
   for(let j=0;j<2;j++){
    const az=phi+j*Math.PI;
    addRibbon(s,'sheath-'+j,mountOnCapsule(s,.014*j,az),outward(az,18),UP,
     .092-.027*j,.073,-.04,.12,'reed-husk',.85,.62);
    s.marks.at(-1).color=j?'#946246':'#744043';
   }
   if(L<.457)continue;
   addDab(s,'spikelet-tip',mountOnCapsule(s,L,phi,.012),outward(phi,25),UP,
    .036,.13,.004,.14,'reed-husk');
   s.marks.at(-1).color=i%2?'#cfa663':'#ab7845';
  }
 }else if(id==='sand-cordgrass'){
  // Short outer tillers bend away from the tuft. The youngest blades
  // leave the sheath nearly upright, above a skirt of spent leaves.
  for(let i=0;i<10;i++){
   const az=rot+i*GOLDEN,head=i<2;
   const {section:s,length:L}=shoot(i,10,head?1.55:.67-.044*(i-2),.21,
    .035+.039*i,'cordgrass-blade');
   for(let j=0;j<16;j++){
    const t=j/15,phi=az+1.57*centered(rng)+(j%2?1:-1)*.54;
    const spent=j<3;
    const y=(head?.41:1)*L*(.07+.89*t);
    const length=(.54+.51*t+.45*Math.sin(Math.PI*t))*(.82+.21*rng());
    addRibbon(s,'blade-'+j,mountOnCapsule(s,y,phi),
     outward(phi,.24+2.05*t*t+.34*rng()),UP,length,.042,-.97+.26*t,.61,
     spent?'reed-husk':'cordgrass-blade',.87,.76,.18*centered(rng));
    s.marks.at(-1).color=spent?(i%2?'#b69a58':'#aa904c'):
     ['#6a8336','#768c39','#83933c','#8c9f48','#91a447'][(i+j)%5];
   }
   if(!head)continue;
   // Spikelets form two close ranks and ripen at the same attachment.
   for(let j=0;j<17;j++){
    const t=j/17,phi=az+Math.PI*j+.18*j;
    const base=mountOnCapsule(s,L*(.84+.155*t),phi);
    for(const seed of [false,true]){
     addDab(s,(seed?'fruit-':'spikelet-')+j,base,outward(phi,3+2*t),UP,
      (.078-.028*t)*(seed?.86:1),seed?.123:.086,.06,.26,'reed-husk');
     s.marks.at(-1).color=seed?'#ac8a4e':(j%3?'#896037':'#ad8055');
    }
   }
  }
 }else if(id==='maidencane'){
  // The blade leaves the culm at the top of its sheath. Alternate
  // attachments keep the two ranks visible even on a leaning shoot.
  for(let i=0;i<7;i++){
   const phi=rot+i*GOLDEN,head=i<2;
   const {section:s,length:L}=shoot(i,7,head?3.60:3.15-.19*(i-2),.246,
    .028+.045*i,'cordgrass-blade');
   const nodes=head?7:6;
   for(let j=0;j<nodes;j++){
    const az=phi+(j%2)*Math.PI+.11*j+.12*centered(rng);
    const t=j/(nodes-1),y=L*(.205+(head?.56:.76)*t),sleeve=L*.092;
    addRibbon(s,'sheath-'+j,mountOnCapsule(s,y-sleeve,az),outward(az,70),UP,
     sleeve,.076,-.014,.12,'reed-husk',1,.75);
    s.marks.at(-1).color=j?'#9eae56':'#b99959';
    addRibbon(s,'blade-'+j,mountOnCapsule(s,y,az),outward(az,.54+1.6*t),UP,
     (.55+.24*Math.sin(t*Math.PI)+.053*centered(rng)),.071,-.53+.28*t,.48,
     'cordgrass-blade',1.28,.07,.33*centered(rng));
    s.marks.at(-1).color=['#879044','#577830','#61843a','#78953a','#508234','#7a9e40','#93a948'][j];
   }
   if(!head)continue;
   for(let j=0;j<14;j++){
    const az=phi+j*GOLDEN,t=j/14;
    addDab(s,'panicle-'+j,mountOnCapsule(s,L*(.84+.155*t),az),
     outward(az,2.8+1.7*t),UP,.172-.109*t,.108,.09,.3,'reed-husk');
    s.marks.at(-1).color=j%2?'#b0a864':'#b6be71';
   }
  }
 }else if(id==='southern-cattail'){
  // Separate flexible culms and leaf sheaths. The lower cylinder
  // matures in place. Only the narrower upper portion sheds pollen.
  for(let i=0;i<8;i++){
   const phi=rot+i*GOLDEN,spike=i<3;
   const {section:s,length:L}=shoot(i,8,spike?2.17-.15*i:.75-.044*(i-3),.157,
    spike?.023+.071*i:.06+.048*(i-2),'cordgrass-blade',.03);
   for(let j=0;j<2;j++){
    const az=phi+j*Math.PI;
    addRibbon(s,'sheath-'+j,mountOnCapsule(s,.013,az),outward(az,26),UP,.235,.068,-.03,.22,'reed-husk');
    s.marks.at(-1).color='#b8bd7a';
   }
   for(let j=0;j<(spike?4:5);j++){
    const az=phi+(j%2)*Math.PI+.31*j;
    const t=spike?.03+.061*j:.17+.19*j;
    addRibbon(s,'blade-'+j,mountOnCapsule(s,L*t,az),outward(az,3.7+j*1.35),UP,
     (spike?L*.59:.83)*(.69+.104*j+.095*rng()),.052,-.17-.22*rng(),.37,
     'cordgrass-blade',1.45,.34,.29*centered(rng));
    s.marks.at(-1).color=['#769239','#6e872e','#90a742','#51742e','#8d9d3b'][j];
   }
   if(!spike)continue;
   // Rings of short overlapping fibres around the same central stem.
   for(let j=0;j<9;j++){
    const az=phi+TAU*j/9,low=mountOnCapsule(s,L-.51,az),high=mountOnCapsule(s,L-.19,az);
    for(const stage of ['bloom','fruit']){
     addDab(s,stage+'-spike-'+j,low,UP,outward(az,0),.261,.072,0,.04,'reed-husk');
     s.marks.at(-1).color=stage==='fruit'?['#965f37','#89562d','#a77245'][j%3]:['#834420','#98562c','#7a4120'][j%3];
    }
    addDab(s,'bloom-pollen-'+j,high,UP,outward(az,0),.191,.043,.008,.045,'reed-husk');
    s.marks.at(-1).color=j%2?'#dab059':'#d2a654';
   }
  }
 }else if(id==='duck-potato'){
  // Each petiole carries one tapered blade. The oldest leaves lean
  // outward below the two flower stalks in the middle of the rosette.
  for(let i=0;i<10;i++){
   const phi=rot+i*GOLDEN,flower=i<2;
   const {section:s,length:L}=shoot(i,10,flower?2.93-.26*i:1.53-.055*i,.165,
    flower?.04+.115*i:.055+.032*i,'herb-stem',flower?.048:.055);
   if(!flower){
    const end=mountOnCapsule(s,L,phi,.06),len=1.02+.34*rng();
    const blade=outward(phi,3.9-.255*i);
    addRibbon(s,'leaf-blade',end,blade,UP,len,.158,-.14,.34,'elder-leaf',.85,.17);
    s.marks.at(-1).color=['#428239','#507d31','#397837'][i%3];
    addRibbon(s,'midrib',end,blade,UP,len*.93,.016,-.136,.34,'elder-leaf',.85,.66);
    s.marks.at(-1).color='#779744';
    continue;
   }
   // Whorls of three. All petals share the same attachment and thus
   // give rise to a single seed head in the seasonal model.
   for(let tier=0;tier<3;tier++)for(let j=0;j<3;j++){
    const az=phi+(j+.5*tier)*TAU/3,id=tier+'-'+j;
    const base=mountOnCapsule(s,L-.29*tier,az);
    const normal=outward(az,.38+.31*(2-tier)).normalize();
    const across=new Vector3(-Math.sin(az),0,Math.cos(az));
    const vertical=across.clone().cross(normal);
    for(let k=0;k<3;k++){
     const a=TAU*k/3+.17*i+.23*tier;
     const dir=across.clone().multiplyScalar(Math.cos(a)).addScaledVector(vertical,Math.sin(a)).addScaledVector(normal,.44);
     addRibbon(s,'petal-'+id+'-'+k,base,dir,normal,.096,.86,.18,.17,'sea-rocket-bloom',1.46,.2);
     s.marks.at(-1).color='#fffcf0';
    }
    addDab(s,'bloom-'+id,base,normal,UP,.036,.42,0,.13,'dune-bloom-gold');
   }
  }
 }else if(id==='pickerelweed'){
  // Petioles fan from a short crown. A broad lamina and the two basal
  // lobes share a mount. The tallest stalks carry a spiral of florets.
  for(let i=0;i<9;i++){
   const spike=i<2,phi=rot+i*GOLDEN;
   const {section:s,length:L}=shoot(i,9,spike?.78:.51-.023*i,.106,
    spike?.046+.08*i:.10+.06*i,'cordgrass-blade');
   const u=spike?.68:1,tip=mountOnCapsule(s,u*L,phi,spike?null:.12);
   const rise=1.7+rng(),length=.205+.087*rng();
   const green=['#417538','#548337','#487f43'][i%3];
   addRibbon(s,'leaf-blade',tip,outward(phi,rise),UP,length,.59,-.32,.37,'elder-leaf',.61,.15);
   s.marks.at(-1).color=green;
   for(const side of [-1,1]){
    addRibbon(s,'leaf-lobe-'+side,tip,outward(phi+side*1.45,.20),UP,length*.26,.81,-.15,.32,'elder-leaf',1.28,.45);
    s.marks.at(-1).color=green;
   }
   if(!spike)continue;
   for(let j=0;j<39;j++){
    const k=j/38,az=phi+j*GOLDEN,root=mountOnCapsule(s,L-.145*(1-k),az,j===38?.15:null);
    addRibbon(s,'bloom-'+j,root,outward(az,.57+2.6*k*k),UP,.037,.55,.19,.19,'lupine-blue',1.42,.28);
    s.marks.at(-1).color=['#7d6cc0','#716cd2','#9882db','#6551b3'][j%4];
    addDab(s,'petal-'+j,root,outward(az,.24+1.16*k*k),UP,.036,.27,-.06,.23,'lupine-blue');
   }
  }
 }else if(id==='saltmarsh-bulrush'){
  // Three ranks of sheathing blades, with spreading involucral leaves
  // immediately below a compact head of one to five ovoid spikelets.
  for(let i=0;i<6;i++){
   const {section:s,length:L}=shoot(i,6,.84-.042*i,.125,.043+.055*i,'cordgrass-blade');
   const plane=rot+i*GOLDEN;
   for(let j=0;j<6;j++){
    const phi=plane+j*TAU/3+centered(rng)*.13;
    addRibbon(s,'blade-'+j,mountOnCapsule(s,L*(.14+.134*j),phi),
     outward(phi,1.25+1.3*rng()),UP,L*(.37+.20*rng()),.042,-.61+.36*rng(),.41,
     j===0&&i%2?'reed-husk':'cordgrass-blade',.77,.84);
   }
   for(let j=0;j<3;j++){
    const phi=plane+j*TAU/3;
    addRibbon(s,'blade-crown-'+j,mountOnCapsule(s,L*.986,phi),
     outward(phi,.34+1.2*rng()),UP,L*(.32-.074*j),.048,-.23,.42,'cordgrass-blade',.8,.89);
   }
   const count=1+Math.floor(rng()*5);
   for(let j=0;j<count;j++){
    const phi=plane+j*GOLDEN;
    addDab(s,'spikelet-'+j,mountOnCapsule(s,L,phi,.54),
     outward(phi,j?1.3+rng():7),UP,.038+.015*rng(),.26,.034,.14,'rush-tip');
    s.marks.at(-1).color=j%2?'#965434':'#71422b';
   }
  }
 }else if(id==='saltgrass'){
  for(let i=0;i<11;i++){
   const {section:s,length:L}=shoot(i,11,.30,.12,.12+rng()*.62,'cordgrass-blade');
   const plane=rot+i*GOLDEN;
   for(let j=0;j<10;j++){
    const phi=plane+Math.PI*(j%2)+centered(rng)*.14;
    addRibbon(s,'blade-'+j,mountOnCapsule(s,L*(.08+.092*j),phi),
     outward(phi,.27+j*.15),UP,(.167-.005*j)*(.85+.3*rng()),.051,-.32,.36,
     j===0?'reed-husk':i%3?'cordgrass-blade':'glaucous-blade',.78,.69);
   }
   if(i%2===0)for(let j=0;j<6;j++){
    const phi=plane+Math.PI*(j%2);
    addDab(s,'spikelet-'+j,mountOnCapsule(s,L*(.86+.026*j),phi),
     outward(phi,2.4),UP,.046,.15,.07,.31,'reed-husk');
   }
  }
 }else if(id==='perennial-glasswort'){
  for(let i=0;i<9;i++){
   const {section:s,length:L}=shoot(i,9,.17,.105,.14+.1*i,'succulent-leaf');
   // Opposing, nearly upright lateral shoots. Thicker green sleeves
   // overlap the fine central stem, leaving narrow necks at the joints.
   for(let j=0;j<5;j++){
    const phi=rot+i+j*1.54;
    addDab(s,'node-'+j,mountOnCapsule(s,L*j/5,phi),
     outward(phi,10),UP,.047,.28,.02,.18,'succulent-leaf');
    if(j%2)continue;
    for(let k=0;k<2;k++){
     const a=phi+k*Math.PI,root=mountOnCapsule(s,L*(j+.4)/5,a);
     const length=.105-.009*j+.025*rng(),dir=outward(a,1.15+.26*j);
     addDab(s,'fork-'+j+'-'+k,root,dir,UP,length,.116,.12,.24,'succulent-leaf');
     addDab(s,'joint-'+j+'-'+k,root,dir,UP,length*.51,.26,.10,.24,'elder-leaf');
    }
   }
   addDab(s,'bloom-tip',mountOnCapsule(s,L,rot,.01),outward(rot,7),UP,.052,.23,.05,.2,
    i%3?'elder-leaf':'purslane-stem');
   s.marks.at(-1).color=i%3?'#97a34a':'#ab6746';
  }
 }else if(id==='saltwort'){
  for(let i=0;i<9;i++){
   const {section:s,length:L}=shoot(i,9,.29,.115,.33+i*.18,'dune-culm');
   for(let j=0;j<7;j++)for(let k=0;k<2;k++){
    const a=rot+GOLDEN*i+j*1.55+k*Math.PI;
    addDab(s,'leaf-'+j+'-'+k,mountOnCapsule(s,L*(.14+j*.128),a),
     outward(a,.74+.15*j),UP,.087+.024*rng(),.165,.23,.33,j<2?'succulent-leaf':'elder-leaf');
   }
   addDab(s,'bloom-spike',mountOnCapsule(s,L,rot,.12),outward(rot,3),UP,.043,.32,.05,.2,'dune-culm');
  }
 }else throw Error('Unknown marsh plant '+id);
 // Author in larger local units so the studio's 25 mm minimum stamp
 // radius can represent slender culms. Keep each mount on the cylinder
 // or endcap. Planting applies the inverse scale to collision and drawing.
 for(const p of asset.parts){
  const stem=p.stamps[0],length=stem.size[1]*2;
  p.transform.position=p.transform.position.map(v=>v/scale);
  p.joint.anchor=p.transform.position.slice();
  stem.size[1]/=scale;
  stem.position[1]=stem.size[1];
  for(const m of p.marks){
   // Petals and paired shoots may share a mount in the source form.
   const [x,y,z]=m.root;
   m.root=[x,y+Math.min(length,y)*(1/scale-1),z];
   m.length/=scale;
  }
 }
 return asset;
}

// Low evergreen scrub. Unequal shoots emerge together at the root crown.
// Alternate leafy sprays follow the local stem, shortening near its tip.
// Upright root sprouts with broad, rounded sprays. The young form has
// the same phyllotaxis without reproductive organs. Paired cups and nuts
// grow from the same leaf axil and shed together.
export function growChapmanOak(spec,seed,young){
 // Work in enlarged authoring coordinates so the acorn cups clear
 // the minimum brush size. Every placement applies the same reduction.
 const scale=1/spec.naturalScale;
 const rng=randomSequence(seed),turn=rng()*TAU;
 const asset={id:'example-'+spec.id+(young?'-young':''),speciesId:spec.id,name:spec.name,
  spacing:.05,duration:3,parts:[],ecology:{guild:'scrub',scientificName:spec.scientificName,
   maxRenderDist:240,naturalScale:spec.naturalScale,conform:.05,canopyTint:[.166,.229,.072]}};
 for(let i=0;i<8;i++){
  const yaw=turn+GOLDEN*i+.39*centered(rng),out=Math.sqrt(i/7);
  const base=new Vector3(.13*out*Math.cos(yaw),.004,.13*out*Math.sin(yaw));
  const rise=(1.72-.73*out*out)*(.86+.27*rng()),reach=out*(.56+.33*rng());
  const axis=new Vector3(reach*Math.cos(yaw),rise,reach*Math.sin(yaw));
  const {section:s,length:L}=makeSegment('bole-'+i,'Oak stem '+(i+1),base.multiplyScalar(scale),axis,axis.length()*scale,
   (.027+.017*(1-out))*scale,'ground','scrub-bark',1120,80,3520);
  asset.parts.push(s);
  for(let j=0;j<21;j++){
   const t=.22+.78*j/20,a=yaw+j*GOLDEN+.23*centered(rng);
   const root=mountOnCapsule(s,t*L,a),incline=.18+.74*t;
   const shoot=scale*(.14+.105*Math.sin(Math.PI*(t-.14)))*(.88+.29*rng());
   const dir=(angle,slope)=>new Vector3(Math.cos(angle),slope,Math.sin(angle));
   addRibbon(s,'wood-'+j,root,dir(a,incline),UP,shoot*.75,.043,.08,.07,'scrub-bark');
   for(let k=0;k<4;k++){
    const f=a+(k-1.5)*.47;
    addRibbon(s,'leaf-'+j+'-'+k,root,dir(f,incline+centered(rng)*.65),UP,
     shoot*(k===1||k===2?1.09:.73)*(.92+.19*rng()),.31+.14*rng(),
     -.38+.69*rng(),.29,'oak-leaf',1.72,.16,1.3*centered(rng));
    const flush=.64*t+.43*rng();
    s.marks.at(-1).color=flush>.89?'#b6ac5e':flush>.72?'#89994a':flush>.49?'#637838':'#43582d';
   }
   if(young||j<9||j%7!==2)continue;
   addRibbon(s,'bloom-'+j,root,dir(a,-1.9),UP,.073*scale,.125,.18,.65,'oak-leaf');
   s.marks.at(-1).color='#c2b366';
   for(const side of [-1,1]){
    const d=dir(a+.49*side,-.76);
    for(const [name,length,width,color] of [['green',.019,.46,'#94a14e'],['ripe',.02,.46,'#97532b'],['cup',.011,.81,'#958472']]){
     addDab(s,'fruit-'+name+'-'+j+'-'+side,root,d,UP,length*scale,width,0,.12,name==='cup'?'scrub-bark':'oak-leaf');
     s.marks.at(-1).color=color;
    }
   }
  }
 }
 return asset;
}

export function growMyrtleOak(spec,seed){
 const rng=randomSequence(seed),turn=rng()*TAU;
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'scrub',scientificName:spec.scientificName,maxRenderDist:240,conform:.05,canopyTint:[.115,.193,.078]}};
 for(let i=0;i<9;i++){
  const yaw=turn+GOLDEN*i+.22*centered(rng),out=Math.sqrt(i/8);
  const foot=new Vector3(.085*out*Math.cos(yaw),.006,.085*out*Math.sin(yaw));
  const rise=(1.09-.55*out*out)*(.87+.26*rng()),reach=out*(.69+.23*rng());
  const dir=new Vector3(Math.cos(yaw)*reach,rise,Math.sin(yaw)*reach);
  const {section:s,length:L}=makeSegment('bole-'+i,'Coppice stem '+(i+1),foot,dir,dir.length(),
   .026+.013*(1-out),'ground','scrub-bark',960,72,3100);
  asset.parts.push(s);
  for(let j=0;j<17;j++){
   const t=.22+.78*j/16,a=yaw+j*GOLDEN+.24*centered(rng);
   const len=(.184+.111*Math.sin(Math.PI*t))*(.81+.34*rng());
   const root=mountOnCapsule(s,t*L,a);
   const slope=.22+.72*t;
   const branch=new Vector3(Math.cos(a),slope,Math.sin(a));
   addRibbon(s,'wood-'+j,root,branch,UP,len*.81,.047,.09,.09,'scrub-bark',.74,.62);
   for(let k=0;k<5;k++){
    const fan=(k-2)*.29,az=a+fan;
    const blade=new Vector3(Math.cos(az),slope+.44*centered(rng),Math.sin(az));
    addRibbon(s,'leaf-'+j+'-'+k,root,blade,UP,len*(.84+.35*rng()),.18+.108*rng(),
     -.32+.42*rng(),.28,'oak-leaf',1.38,.29,1.18*centered(rng));
    const flush=.62*t+.42*rng();
    s.marks.at(-1).color=flush>.85?'#9d9c55':flush>.68?'#818d45':flush>.49?'#627637':'#485b32';
   }
  }
 }
 return asset;
}

// Trailing stems with alternate trifoliate leaves and short, upright
// pea-flower clusters. Each group of petals shares a single fruit site.
export function growBeachBean(spec,seed){
 const rng=randomSequence(seed),turn=rng()*TAU;
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:155,conform:1,canopyTint:[.18,.38,.11]}};
 const crown=makeSegment('crown','Beach bean rootstock',new Vector3(0,-.028,0),UP,.12,.029,
  'ground','vine-stem',180,3,1600);
 asset.parts.push(crown.section);
 for(let i=0;i<4;i++){
  const yaw=turn+GOLDEN*i+centered(rng)*.33;
  const length=.59+.47*rng(),axis=new Vector3(Math.cos(yaw),-.035+.053*rng(),Math.sin(yaw)).normalize();
  const stalk=makeSegment('runner-'+i,'Beach bean runner',crown.tip,axis,length,.025,
   'crown','vine-stem',81,4.6,2150);
  const p=stalk.section,up=worldDirToLocal(stalk.dir,UP);
  const az=Math.atan2(up.z,up.x);
  asset.parts.push(p);
  for(let j=0;j<7;j++){
   const t=(j+.63)/7,s=j%2?1:-1;
   const root=mountOnCapsule(p,t*length,az+s*.47);
   const outer=axisVec(yaw+s*(1.36+.31*rng()),.83+.62*rng());
   addRibbon(p,'petiole-'+j,root,worldDirToLocal(axis,outer),up,.126,.095,-.18,.26,'vine-stem');
   for(const k of [-1,0,1]){
    const v=outer.clone().applyAxisAngle(UP,.78*k);
    const size=(.21+.044*rng())*(k?.82:1)*(1-.55*t**6);
    addRibbon(p,'leaf-'+j+'-'+k,root,worldDirToLocal(axis,v),up,size,.47,
     -.45+.12*rng(),.26,'succulent-leaf',1.62,.21,k*.23);
    p.marks.at(-1).color=t>.87?'#89a541':rng()>.6?'#57843b':'#427637';
   }
   if(j!==2&&j!==5)continue;
   const base=mountOnCapsule(p,t*length,az-.61*s);
   const pole=axisVec(yaw-s*1.5,.39);
   for(let k=0;k<5;k++){
    const petal=pole.clone().addScaledVector(axisVec(yaw+k*GOLDEN,20),.26+.21*rng()).normalize();
    addRibbon(p,'bloom-'+j+'-'+k,base,worldDirToLocal(axis,petal),up,
     .135+.033*rng(),.33,.21,.26,'dune-bloom-rose',1.81,.22,.38*centered(rng));
    p.marks.at(-1).color=['#c269a7','#d988ad','#af4e99','#c365aa','#e7a0c5'][k];
   }
  }
 }
 return asset;
}

// Alternating leaves follow low branching axes. A short upright floral
// tube at a leaf axil supports the four petals, stamens and later capsule.
export function growBeachPrimrose(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:83,naturalScale:.18,
   conform:.82,canopyTint:[.37,.47,.29]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.24,0),UP,.279,.042,'ground','vine-stem',190,4,1200);
 asset.parts.push(root.section);
 function blossom(stem,yaw,open){
  const dir=axisVec(yaw,.14+.31*rng());
  const tube=makeSegment('tube-'+asset.parts.length,'Flower tube',stem.tip,dir,.135+.051*rng(),.025,
   stem.section.id,'herb-stem',64,3,690);
  const p=tube.section,L=tube.length;
  asset.parts.push(p);
  const tip=mountOnCapsule(p,L,0,.01);
  const across=new Vector3(1,0,0);
  if(open){
   addDab(p,'bloom-throat',tip,UP,across,.048,.84,0,.14,'dune-bloom-gold');
   const length=.094+.022*rng();
   for(let k=0;k<4;k++){
    const a=yaw+TAU*k/4;
    addRibbon(p,'petal-'+k,tip,axisVec(a,2.57+.62*rng()),UP,length,.88,-.42,.19,'dune-bloom-gold',1.24,.31,.09*centered(rng));
    p.marks.at(-1).color=k%2?'#ffed80':'#ffe774';
    for(let j=0;j<2;j++){
     addDab(p,'bloom-stamen-'+k+'-'+j,tip,axisVec(a+j*.785,.47),UP,.047,.084,0,.22,'dune-bloom-gold');
     p.marks.at(-1).color='#eeb333';
    }
   }
   addDab(p,'bloom-style',tip,UP,across,.055,.088,0,.15,'dune-bloom-gold');
   p.marks.at(-1).color='#fff4a4';
  }else{
   addDab(p,'bud',tip,UP,across,.081,.32,0,.21,'woolly-leaf');
   p.marks.at(-1).color='#91a65d';
  }
  addDab(p,'fruit-capsule',tip,UP,across,.125,.21,.18,.14,'woolly-leaf');
  p.marks.at(-1).color='#9e7340';
 }
 function branch(parent,yaw,L,slope){
  const dir=axisVec(yaw,slope),up=worldDirToLocal(dir,UP);
  const stem=makeSegment('runner-'+asset.parts.length,'Trailing stem',parent.tip,dir,L,.025,
   parent.section.id,'vine-stem',71,3,728);
  const p=stem.section;
  asset.parts.push(p);
  const count=Math.ceil(L/.093);
  for(let j=0;j<count;j++){
   const t=(j+.81)/count,side=j%2?1:-1;
   const angle=yaw+side*(1.36-.37*t+.18*centered(rng));
   const leaf=worldDirToLocal(dir,axisVec(angle,1.28+2.48*rng()));
   const node=mountOnCapsule(p,t*L,Math.atan2(leaf.z,leaf.x));
   addRibbon(p,'leaf-'+j,node,leaf,up,(.211-.061*t)*(.8+.4*rng()),.34+.071*rng(),-.35-.5*rng(),.33,
    'woolly-leaf',1.23,.43,side*(.13+.34*rng()));
   p.marks.at(-1).color=rng()<.45?'#82996d':'#94a880';
  }
  return stem;
 }
 for(let i=0;i<5;i++){
  const yaw=turn+TAU*i/5+.57*centered(rng);
  const runner=branch(root,yaw,.51+.36*rng(),6+7*rng());
  const bend=yaw+.85*centered(rng);
  const fork=branch(runner,bend,.43+.27*rng(),4+5*rng());
  blossom(fork,bend,i!==2);
  branch(fork,bend-.61,.35+.38*rng(),2.8+3.9*rng());
  if(i%2)branch(runner,yaw+.88,.56+.24*rng(),3.1+2*rng());
 }
 return asset;
}

// One composite head per stem. The red bases and flared yellow tips
// grow from the same receptacle as the disc and eventual seed head.
export function growBlanketflower(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'foredune',scientificName:spec.scientificName,maxRenderDist:108,naturalScale:.34,
   conform:.66,canopyTint:[.32,.43,.17]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.27,0),UP,.3,.05,'ground','vine-stem',216,4,1620);
 asset.parts.push(root.section);
 for(let i=0;i<7;i++){
  const yaw=turn+i*GOLDEN,dir=axisVec(yaw,.14+.19*i),L=.95+.32*rng();
  const stem=makeSegment('shoot-'+i,'Flowering stem',root.tip,dir,L,.014,'root','herb-stem',94,4,1230);
  const p=stem.section,up=worldDirToLocal(dir,UP);
  asset.parts.push(p);
  for(let j=0;j<11;j++){
   const t=.08+.066*j,az=yaw+j*GOLDEN;
   const leaf=worldDirToLocal(dir,axisVec(az,.8+2.5*(1-t)+rng()));
   const base=mountOnCapsule(p,t*L,Math.atan2(leaf.z,leaf.x));
   addRibbon(p,'leaf-'+j,base,leaf,up,(.32-.18*t)*(.87+.38*rng()),.2+.12*rng(),
    -.55+.34*t,.42,'woolly-leaf',1.34,.49,.4*centered(rng));
   p.marks.at(-1).color=rng()<.48?'#748550':'#87985f';
  }
  const tip=mountOnCapsule(p,L,yaw,.01),normal=UP.clone().lerp(up,.51).normalize();
  const across=new Vector3(1,0,0).cross(normal).normalize(),along=normal.clone().cross(across);
  addDab(p,'bloom-disc',tip,normal,across,.063,.86,0,.13,'dune-bloom-gold');
  p.marks.at(-1).color='#66212d';
  const count=11+Math.floor(4*rng()),red=.68+.17*rng();
  for(let j=0;j<count;j++){
   const phi=yaw+j*TAU/count,r=.13+.022*rng();
   const ray=across.clone().multiplyScalar(Math.cos(phi)).addScaledVector(along,Math.sin(phi));
   const axis=ray.clone().addScaledVector(normal,.18+.11*rng()).normalize();
   addRibbon(p,'ray-tip-'+j,tip,axis,normal,r,.32,-.22,.24,'dune-bloom-gold',1.72,.19);
   p.marks.at(-1).color='#ffbf22';
   addRibbon(p,'ray-base-'+j,tip,axis.clone().addScaledVector(normal,.045),normal,
    r*red,.31/red,-.133,.24,'dune-bloom-gold',1.42,.18);
   p.marks.at(-1).color=j%3?'#bf3119':'#a92222';
   const floret=normal.clone().addScaledVector(ray,.74);
   addDab(p,'bloom-rim-'+j,tip,floret,across,.063,.16,0,.12,'dune-bloom-gold');
   p.marks.at(-1).color='#bd591a';
   addDab(p,'fruit-seed-'+j,tip,floret,across,.079,.24,.07,.24,'woolly-leaf');
   p.marks.at(-1).color=j%2?'#aa8556':'#846136';
  }
  addDab(p,'fruit-core',tip,normal,across,.089,.58,.04,.14,'woolly-leaf');
  p.marks.at(-1).color='#987245';
 }
 return asset;
}

// Paired, folded succulent leaves along a low branching fan. Each fork
// continues from its parent's tip. A cyathium and its later capsule use
// the same axil, leaving the leaf pair in place through both seasons.
export function growSpurge(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:74,naturalScale:.138,
   conform:.74,canopyTint:[.34,.45,.28]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.16,0),UP,.195,.042,
  'ground','vine-stem',182,4,1360);
 asset.parts.push(root.section);
 function shoot(parent,yaw,slope,L,tip){
  const dir=axisVec(yaw,slope),local=v=>worldDirToLocal(dir,v),up=local(UP);
  const stem=makeSegment('shoot-'+asset.parts.length,'Spurge stem',parent.tip,dir,L,.025,
   parent.section.id,'herb-stem',76,3,790);
  const p=stem.section,n=Math.round(L/.084);
  asset.parts.push(p);
  for(let j=0;j<n;j++){
   const t=(j+.68)/n,theta=yaw+.19*centered(rng);
   const len=(.133-.042*t*t)*(.8+.32*rng());
   const red=rng()<(tip?.13+.24*t:.075);
   for(const side of [-1,1]){
    const leaf=local(axisVec(theta+side*(1.19-.44*t),1.3+1.7*rng()));
    const node=mountOnCapsule(p,L*t,Math.atan2(leaf.z,leaf.x));
    addRibbon(p,'leaf-'+j+'-'+side,node,leaf,up,len,.48,.24,.18,'succulent-leaf',1.33,.4,side*(.2+.37*rng()));
    p.marks.at(-1).color=red?'#a56048':t>.74?'#92a956':rng()<.5?'#577c50':'#6a915d';
   }
   if(!tip||j<n-3)continue;
   const node=mountOnCapsule(p,L*t,Math.atan2(up.z,up.x));
   addDab(p,'bloom-gland-'+j,node,up,UP,.04,.4,0,.12,'dune-bloom-gold');
   for(let k=0;k<3;k++){
    const axis=local(axisVec(yaw+TAU*k/3,.8));
    addDab(p,'bloom-'+j+'-'+k,node,axis,UP,.042,.32,.08,.12,'sea-rocket-bloom');
    p.marks.at(-1).color='#fff4da';
    addDab(p,'fruit-'+j+'-'+k,node,axis.clone().lerp(up,.53),UP,.047,.34,0,.14,'succulent-leaf');
    p.marks.at(-1).color='#948544';
   }
  }
  return stem;
 }
 for(let i=0;i<7;i++){
  const yaw=turn+GOLDEN*i;
  const stem=shoot(root,yaw,1.26+5.4*rng(),.42+.34*rng(),false);
  for(const side of [-1,1])shoot(stem,yaw+side*(.28+.44*rng()),.75+3.6*rng(),.4+.31*rng(),true);
 }
 return asset;
}

// Separate, low tillers turn up at the knees. The spikelets and the
// mature burs share nodes, with each whorl of spines rooted on the rachis.
export function growSandspur(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.055,duration:3,parts:[],
  ecology:{guild:'foredune',scientificName:spec.scientificName,maxRenderDist:75,naturalScale:.19,
   conform:.48,canopyTint:[.44,.51,.21]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.174,0),UP,.206,.042,
  'ground','reed',156,4,900);
 asset.parts.push(root.section);
 for(let i=0;i<7;i++){
  const az=turn+i*GOLDEN,angle=az+.32*centered(rng);
  const base=makeSegment('base-'+i,'Trailing culm',root.tip,axisVec(az,2.3+4.6*rng()),
   .31+.49*rng(),.025,'root','reed',62,3,590);
  const ripe=i%3!==2,dir=axisVec(angle,.18+.68*rng());
  const stem=makeSegment('tip-'+i,'Ascending culm',base.tip,dir,ripe?.8+.73*rng():.31,.025,
   base.section.id,'reed',42,2.5,360);
  asset.parts.push(base.section,stem.section);
  for(let j=0;j<6;j++){
   const host=j<3?base:stem;
   const t=j<3?(j+.42)/3:(j-3+.24)*.19;
   const a=angle+1.45+j*Math.PI+.45*centered(rng);
   const blade=worldDirToLocal(host.dir,axisVec(a,2.4-.34*j));
   const node=mountOnCapsule(host.section,t*host.length,Math.atan2(blade.z,blade.x));
   addRibbon(host.section,'leaf-'+j,node,blade,worldDirToLocal(host.dir,UP),.49+.31*rng(),
    .064+.023*rng(),-.94+j*.076,.75,'reed-blade',.94,.88,.45*centered(rng));
   host.section.marks.at(-1).color=j===0?'#988847':rng()<.5?'#719238':'#597830';
  }
  if(!ripe)continue;
  const part=stem.section,n=6+Math.floor(3*rng());
  for(let j=0;j<n;j++){
   const a=j*GOLDEN+az,node=mountOnCapsule(part,stem.length-.003-.048*j,a);
   const color=j<2?'#9faa48':'#b8a054';
   for(const stage of ['spikelet-','fruit-']){
    const green=stage==='spikelet-';
    const along=axisVec(a,1.42);
    addDab(part,stage+j,node,along,UP,.063,.69,.04,.09,'reed-husk');
    part.marks.at(-1).color=green?'#99ac44':color;
    for(let k=0;k<6;k++){
     const ray=axisVec(a+(k-2.5)*.605,.5+4.1*rng());
     addRibbon(part,stage+j+'-'+k,node,ray,UP,(green?.079:.093)+.023*rng(),
      .182,0,.1,'reed-husk',.7,1);
     part.marks.at(-1).color=green?k%2?'#b4bb57':'#829833':k%2?'#d3ba74':color;
    }
   }
  }
 }
 return asset;
}

// Spreading, reddish stems turn upwards near the ends. Alternate leaves
// crowd into small fans there. Reproductive clusters occupy the axils.
export function growAmaranth(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:75,naturalScale:.184,
   conform:.86,canopyTint:[.29,.44,.19]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.21,0),UP,.243,.047,
  'ground','vine-stem',159,4,1230);
 asset.parts.push(root.section);
 function branch(parent,yaw,slope,len,terminal){
  const dir=axisVec(yaw,slope),local=v=>worldDirToLocal(dir,v);
  const stem=makeSegment('shoot-'+asset.parts.length,'Spreading stem',parent.tip,dir,len,terminal?.025:.031,
   parent.section.id,'red-stem',62,3,640);
  const part=stem.section,up=local(UP),count=terminal?9:5;
  asset.parts.push(part);
  for(let i=0;i<count;i++){
   const t=i/count,fraction=1-(1-t)**1.35;
   const az=yaw+(i%2?1:-1)*(1.95-1.58*t+.28*centered(rng));
   const leaf=local(axisVec(az,1.5+3.6*(1-t)*rng()));
   const node=mountOnCapsule(part,len*(.095+.89*fraction),Math.atan2(leaf.z,leaf.x));
   const l=(.16+.036*rng())*(1-.45*t**4);
   addRibbon(part,'leaf-'+i,node,leaf,up,l,.75,.14+.13*rng(),.22,'succulent-leaf',1.48,.21,.36*centered(rng));
   part.marks.at(-1).color=t>.8?'#779643':rng()<.5?'#345929':'#426d36';
   if(!terminal||i<3||i>7)continue;
   for(let k=0;k<3;k++){
    const axis=local(axisVec(az+2.1*k,.32+.59*rng()));
    addDab(part,'bloom-'+i+'-'+k,node,axis,UP,.049,.35,.08,.1,'succulent-leaf');
    part.marks.at(-1).color=k?'#a3ae47':'#c5b966';
    addDab(part,'fruit-'+i+'-'+k,node,axis,UP,.043,.31,0,.09,'succulent-leaf');
    part.marks.at(-1).color=k?'#81602d':'#58321c';
   }
  }
  return stem;
 }
 for(let i=0;i<6;i++){
  const yaw=turn+GOLDEN*i;
  const stem=branch(root,yaw,4+7*rng(),.34+.28*rng(),false);
  branch(stem,yaw+.46*centered(rng),1.4+3.5*rng(),.32+.21*rng(),true);
  if(i%3===0)branch(stem,yaw+.98,2+.73*rng(),.295+.116*rng(),true);
 }
 return asset;
}

// Beach croton branches from the root crown. Alternate leaves crowd the
// shoot tips below the short racemes. Seasonal capsules share their axils.
export function growCroton(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:110,naturalScale:.46,
   conform:.58,canopyTint:[.39,.47,.29]}};
 const root=makeSegment('root','Root crown',new Vector3(0,-.115,0),UP,.155,.053,
  'ground','vine-stem',216,4,1620);
 asset.parts.push(root.section);
 for(let i=0;i<14;i++){
  const yaw=turn+i*GOLDEN,spread=i/13;
  const dir=axisVec(yaw,.12+1.65*spread),L=.81+rng()*.21+.17*spread;
  const stem=makeSegment('shoot-'+i,'Croton stem',root.tip,dir,L,.022,'root','herb-stem',94,4,1230);
  const p=stem.section,local=v=>worldDirToLocal(dir,v),up=local(UP);
  asset.parts.push(p);
  for(let j=0;j<13;j++){
   const t=.14+.73*j/12,az=yaw+j*GOLDEN+.26*centered(rng);
   const leaf=local(axisVec(az,1.1+2.3*(1-t)+.54*rng()));
   const node=mountOnCapsule(p,L*t,Math.atan2(leaf.z,leaf.x));
   const len=(.23+.13*Math.sin(t*Math.PI))*(.85+.3*rng());
   addRibbon(p,'leaf-'+j,node,leaf,up,len,.32+.08*rng(),-.41+.25*rng(),.28,
    'woolly-leaf',1.23,.4,centered(rng)*.47);
   p.marks.at(-1).color=t+.16*rng()>.86?'#b5bb91':rng()<.48?'#82946e':'#91a28b';
  }
  for(let j=0;j<8;j++){
   const az=yaw+j*GOLDEN,axis=new Vector3(Math.cos(az),.4+.29*j,Math.sin(az));
   const node=mountOnCapsule(p,L*(.88+.017*j),az);
   addDab(p,'bloom-'+j,node,axis,UP,.05+.012*rng(),.33,0,.16,'sea-rocket-bloom');
   p.marks.at(-1).color=j<3?'#b0af68':'#eee4bc';
  }
 }
 return asset;
}

// Low spreading shoots. Each axil bears a single flower, then an inflated
// five-part calyx around the berry. Both stages share the same attachment.
export function growGroundcherry(spec,seed){
 const rng=randomSequence(seed),turn=rng()*TAU;
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'pioneer',scientificName:spec.scientificName,maxRenderDist:92,naturalScale:.31,
   conform:.85,canopyTint:[.25,.39,.10]}};
 const root=makeSegment('root','Thickened root',new Vector3(0,-.134,0),UP,.16,.044,
  'ground','vine-stem',175,3,1540);
 asset.parts.push(root.section);
 for(let i=0;i<4;i++){
  const yaw=turn+i*1.57+centered(rng)*.37;
  const L=.68+.34*rng(),dir=axisVec(yaw,.46+i*.52);
  const stem=makeSegment('shoot-'+i,'Groundcherry shoot',root.tip,dir,L,.025,'root','herb-stem',66,3,1190);
  const p=stem.section,local=v=>worldDirToLocal(dir,v),up=local(UP);
  asset.parts.push(p);
  for(let j=0;j<9;j++){
   const t=(j+1)/9,side=(j%2?1:-1),a=yaw+side*(1.62-.77*t+.17*rng());
   const leaf=local(axisVec(a,1.5+2*rng()));
   const node=mountOnCapsule(p,t*L,Math.atan2(leaf.z,leaf.x));
   addRibbon(p,'leaf-'+j,node,leaf,up,(.38+.132*rng())*(1-.48*t**5),
    .122+.026*rng(),-.52+.36*rng(),.43,'elder-leaf',1.18,.57,centered(rng)*.24);
   p.marks.at(-1).color=t>.84?'#98ad47':rng()<.56?'#638535':'#46702e';
   if(j!==3&&j!==6)continue;
   const outward=new Vector3(Math.cos(a),0,Math.sin(a));
   const across=new Vector3(-Math.sin(a),0,Math.cos(a));
   const axis=outward.clone().addScaledVector(UP,.47).normalize();
   const hanger=outward.clone().addScaledVector(UP,-1.35).normalize();
   const petalUp=across.clone().cross(axis).normalize();
   const huskUp=across.clone().cross(hanger).normalize();
   for(let k=0;k<5;k++){
    const angle=k*TAU/5;
    const radial=v=>v.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
    const petal=radial(petalUp);
    addRibbon(p,'bloom-'+j+'-'+k,node,local(axis.clone().addScaledVector(petal,.59)),local(petal),
     .112,.43,.24,.26,'dune-bloom-gold',1.56,.14);
    p.marks.at(-1).color=k%2?'#ffd838':'#fbc637';
    const wall=radial(huskUp);
    addRibbon(p,'fruit-husk-'+j+'-'+k,node,local(hanger.clone().addScaledVector(wall,.53)),local(wall),
     .136,.25,-.94,.18,'reed-husk',1.05,.78);
    p.marks.at(-1).color=k%2?'#cdaa4a':'#b59b45';
   }
   addDab(p,'bloom-center-'+j,node,local(axis),up,.104,.24,0,.12,'dune-bloom-gold');
   p.marks.at(-1).color='#bc7620';
   addDab(p,'fruit-berry-'+j,node,local(hanger),up,.104,.48,0,.14,'berry-pulp');
   p.marks.at(-1).color='#ee8722';
  }
 }
 return asset;
}

// A leafy flowering stalk with an ascending, mostly one-sided panicle.
// Each raceme is a bending branch. Heads and later seed tufts share nodes.
export function growGoldenrod(spec,seed){
 const rng=randomSequence(seed),turn=rng()*TAU;
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'foredune',scientificName:spec.scientificName,maxRenderDist:115,naturalScale:.25,
   conform:.8,canopyTint:[.23,.405,.073]}};
 const root=makeSegment('root','Perennial crown',new Vector3(0,-.46,0),UP,.49,.071,'ground','vine-stem',305,4,1870);
 const stalk=makeSegment('stem','Leafy stalk',root.tip,axisVec(turn,.12),2.97,.028,'root','herb-stem',88,3,820);
 asset.parts.push(root.section,stalk.section);
 for(let j=0;j<30;j++){
  const t=(j+.42)/30,a=turn+j*GOLDEN;
  const dir=axisVec(a,.72+3.85*(1-t)**2);
  const p=stalk.section,node=mountOnCapsule(p,stalk.length*t,a);
  addRibbon(p,'leaf-'+j,node,worldDirToLocal(stalk.dir,dir),worldDirToLocal(stalk.dir,UP),
   (.39+.49*(1-t))*(.81+.32*rng()),.137+.044*(1-t),-.87+.48*t,.4,'succulent-leaf',1.32,.57,.22*centered(rng));
  p.marks.at(-1).color=t>.73?'#89a638':rng()<.5?'#456e24':'#38612c';
 }
 for(let j=0;j<7;j++){
  const t=j/6,a=turn+j*GOLDEN;
  const origin=root.tip.clone().addScaledVector(stalk.dir,stalk.length*(.73+.27*t));
  const ray=axisVec(a,.16+(1-t)*1.46),length=.66+.31*(1-t)+rng()*.14;
  const branch=makeSegment('spray-'+j,'Flower spray',origin,ray,length,.025,'stem','herb-stem',46,2.8,460);
  const p=branch.section;
  asset.parts.push(p);
  for(let i=0;i<14;i++){
   const f=i/13,u=length*(.1+.9*f),side=(i%2?1:-1);
   const yaw=a+side*(1.23+.38*rng()),slope=.72+.38*rng();
   const v=worldDirToLocal(ray,axisVec(yaw,slope));
   const node=mountOnCapsule(p,u,Math.atan2(v.z,v.x));
   const stem=.074+.067*(1-f);
   addRibbon(p,'blade-'+i,node,v,UP,stem*1.22,.135,-.34,.34,'succulent-leaf');
   const across=new Vector3(-v.z,0,v.x).normalize(),rise=v.clone().cross(across);
   for(let k=0;k<6;k++){
    const theta=TAU*k/6;
    const edge=across.clone().multiplyScalar(Math.cos(theta)).addScaledVector(rise,Math.sin(theta));
    const dir=v.clone().addScaledVector(edge,.69+.19*rng());
    addDab(p,'bloom-'+i+'-'+k,node,dir,edge,stem*(.94+.26*rng()),.26+.065*rng(),.14,.28,'dune-bloom-gold');
    p.marks.at(-1).color=['#ffbf09','#ffe331','#ffaf06','#ffdb14'][Math.floor(rng()*4)];
   }
   addDab(p,'bloom-disc-'+i,node,v,across,stem*1.1,.28,.13,.21,'dune-bloom-gold');
   p.marks.at(-1).color='#f9b008';
  }
 }
 return asset;
}

// Alternate leaves carry narrow wings down the main stem. The outer
// pedicels start lower but end at about the height of the inner heads.
export function growFrostweed(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'scrub',scientificName:spec.scientificName,maxRenderDist:100,conform:.32,
   naturalScale:.32,canopyTint:[.21,.32,.14]}};
 const trunk=makeSegment('root','Winged stem',new Vector3(0,-.12,0),axisVec(turn,.085),3.22,
  .034,'ground','herb-stem',382,13,1260);
 asset.parts.push(trunk.section);
 const greens=['#496d32','#375d29','#3e672e','#507837','#567638'];
 function foliage({section:s,length:L},n,length){
  for(let j=0;j<n;j++){
   const t=(j+.8)/(n+.6),phi=turn+GOLDEN*j+.16*centered(rng);
   const node=mountOnCapsule(s,t*L,phi);
   const dir=new Vector3(Math.cos(phi),.17+.5*t,Math.sin(phi));
   const size=length*(.75+.28*Math.sin(t*Math.PI)-.22*t*t)*(.88+.2*rng());
   addRibbon(s,'leaf-'+j,node,dir,UP,size,.408,-.65+.24*t,.36,'elder-leaf',1.43,.62,.26*centered(rng));
   s.marks.at(-1).color=greens[Math.floor(rng()*greens.length)];
   const wing=new Vector3(.055*dir.x,-1,.055*dir.z);
   addRibbon(s,'leaf-wing-'+j,node,wing,dir,L/(n+1),.114,0,.06,'elder-leaf',.54,.43);
   s.marks.at(-1).color='#719143';
  }
 }
 foliage(trunk,14,.86);
 for(let i=0;i<6;i++){
  const az=turn+GOLDEN*i,spread=Math.sqrt(i/5);
  const start=trunk.tip.clone().addScaledVector(trunk.dir,-.74*spread);
  const v=new Vector3(.93*spread*Math.cos(az),.86+.42*spread+.13*rng(),.93*spread*Math.sin(az));
  const branch=makeSegment('spray-'+i,'Flowering branch '+(i+1),start,v,v.length(),
   .025,'root','herb-stem',193,7,540);
  const {section:s,length:L,dir}=branch;
  asset.parts.push(s);
  foliage(branch,5,.45);
  const local=v=>worldDirToLocal(dir,v);
  for(let j=0;j<15;j++){
   const phi=az+j*GOLDEN,d=Math.sqrt(j/14);
   const below=.072*d,node=mountOnCapsule(s,L-below,phi);
   // Spread the smaller heads across a common flowering plane.
   const reach=.295*d,raise=.106+.042*rng()+below*dir.y;
   const axis=local(axisVec(phi,reach/raise)),r=Math.hypot(raise,reach);
   const side=local(new Vector3(-Math.sin(phi),0,Math.cos(phi)));
   const up=local(UP);
   addRibbon(s,'pedicel-'+j,node,axis,side,r,.055,0,.21,'herb-stem');
   const head=axis.clone().multiplyScalar(r);
   for(let k=0;k<4;k++){
    const theta=phi+TAU*k/4;
    const ray=local(axisVec(theta,4));
    const petal=head.clone().addScaledVector(ray,.039);
    addDab(s,'bloom-ray-'+j+'-'+k,node,petal,ray,petal.length(),.038/r,0,.14,'dune-bloom-gold');
    s.marks.at(-1).color=rng()<.5?'#fffcf0':'#f6f5e9';
   }
   const centre=head.addScaledVector(up,.019);
   addDab(s,'bloom-disc-'+j,node,centre,side,centre.length(),.034/r,0,.12,'dune-bloom-gold');
   s.marks.at(-1).color='#f0ead0';
   addDab(s,'bloom-anther-'+j,node,centre,side,centre.length()+.021,.014/r,0,.11,'dune-bloom-gold');
   s.marks.at(-1).color='#473040';
  }
 }
 return asset;
}

// A short woody stool fans out into evergreen shoots. The smaller
// terminal corymbs sit above the leaves, with rays around each disc.
export function growWoodyGoldenrod(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'scrub',scientificName:spec.scientificName,maxRenderDist:120,conform:.4,
   naturalScale:.27,canopyTint:[.24,.36,.18]}};
 const root=makeSegment('root','Woody base',new Vector3(0,-.22,0),UP,.75,.092,'ground','scrub-bark',920,38,2410);
 asset.parts.push(root.section);
 const leaves=['#70915b','#799361','#5f8258','#88a379','#72916c'];
 for(let i=0;i<8;i++){
  const az=turn+i*GOLDEN,spread=Math.sqrt(i/7),axis=axisVec(az,.11+1.18*spread);
  const {section:s,length:L,dir}=makeSegment('shoot-'+i,'Shoot '+(i+1),root.tip,axis,2.1+.51*rng()-.15*spread,
   .032,'root','scrub-bark',475,16,1320);
  asset.parts.push(s);
  const local=v=>worldDirToLocal(dir,v);
  for(let j=0;j<29;j++){
   const t=.07+.87*j/28,phi=az+GOLDEN*j+.17*centered(rng);
   const node=mountOnCapsule(s,t*L,phi),v=axisVec(phi,2.1-1.5*t);
   const length=(.229+.092*Math.sin(t*Math.PI))*(.83+.23*rng());
   addRibbon(s,'leaf-'+j,node,v,UP,length,.315,-.21,.34,'woolly-leaf',1.5,.41,.31*centered(rng));
   s.marks.at(-1).color=leaves[Math.floor(rng()*leaves.length)];
   if(j%4||j>24)continue;
   addRibbon(s,'twig-'+j,node,v,UP,.415,.052,.18,.16,'scrub-bark');
   for(let k=-2;k<=2;k++){
    addRibbon(s,'spray-'+j+'-'+k,node,axisVec(phi+.26*k,1.55+.35*k),UP,
     .405+.14*rng(),.155,.16,.32,'woolly-leaf',2.9,.39,.24*k);
    s.marks.at(-1).color=leaves[Math.floor(rng()*leaves.length)];
   }
  }
  // 29 leaves, 7 six-mark side shoots and 9 six-mark flower heads
  // fit the 126-mark limit without dropping the terminal buds.
  for(let j=0;j<9;j++){
   const t=j/8,phi=az+GOLDEN*j;
   const axis=local(axisVec(phi,1.75*(1-t))),node=mountOnCapsule(s,L*(.906+.094*t),Math.atan2(axis.z,axis.x));
   const r=.103+.126*(1-t);
   const across=local(new Vector3(-Math.sin(phi),0,Math.cos(phi))),rise=axis.clone().cross(across);
   addRibbon(s,'stalk-'+j,node,axis,across,r,.07,0,.24,'herb-stem');
   for(let k=0;k<4;k++){
    const theta=TAU*k/4,ray=across.clone().multiplyScalar(Math.cos(theta)).addScaledVector(rise,Math.sin(theta));
    const v=axis.clone().addScaledVector(ray,.052/r);
    addDab(s,'bloom-ray-'+j+'-'+k,node,v,ray,r+.025,.044/r,.09,.21,'dune-bloom-gold');
    s.marks.at(-1).color=rng()<.5?'#f9c516':'#ffdf29';
   }
   addDab(s,'bloom-disc-'+j,node,axis,across,r+.033,.052/r,.1,.21,'dune-bloom-gold');
   s.marks.at(-1).color='#ec9905';
  }
 }
 return asset;
}

// Darrow's blueberry. Each cane forks below its terminal raceme.
// Suspended flowers and the two stages of fruit share the same mounts.
export function growDuneBlueberry(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'scrub',scientificName:spec.scientificName,maxRenderDist:120,conform:.42,
   naturalScale:.28,canopyTint:[.16,.31,.22]}};
 const leaf=['#4b836e','#659783','#8bad98','#548471','#80a798'];
 for(let i=0;i<9;i++){
  const az=turn+i*GOLDEN,spread=Math.sqrt(i/8);
  const ray=new Vector3(Math.cos(az),0,Math.sin(az));
  const base=ray.clone().multiplyScalar(.18*spread);
  const axis=ray.multiplyScalar(1.03*spread).addScaledVector(UP,1.68+.24*rng()-.76*spread);
  const {section:s,length:L,dir}=makeSegment('cane-'+i,'Cane '+(i+1),base,axis,axis.length(),
   .025,'ground','scrub-bark',690,42,1750);
  asset.parts.push(s);
  for(let j=0;j<31;j++){
   const t=.19+.8*j/30,phi=az+j*GOLDEN+.19*centered(rng);
   const node=mountOnCapsule(s,L*t,phi);
   const v=new Vector3(Math.cos(phi),.34+.7*t,Math.sin(phi));
   const len=(.159+.084*Math.sin(Math.PI*t))*(.8+.28*rng());
   addRibbon(s,'leaf-'+j,node,v,UP,len,.398,-.18,.27,'myrtle-leaf',1.46,.38,.48*centered(rng));
   s.marks.at(-1).color=t>.88&&rng()<.46?'#b78367':leaf[Math.floor(leaf.length*rng())];
   if(j%3!==0||j>21)continue;
   addRibbon(s,'twig-'+j,node,v,UP,.37,.046,.1,.16,'scrub-bark');
   for(let k=-2;k<=2;k++){
    const blade=new Vector3(Math.cos(phi+k*.27),v.y+.12*k,Math.sin(phi+k*.27));
    addRibbon(s,'spray-'+j+'-'+k,node,blade,UP,.37+.084*rng(),.158,.18,.32,'myrtle-leaf',3.2,.44,.38*k);
    s.marks.at(-1).color=leaf[Math.floor(leaf.length*rng())];
   }
  }
  for(let j=0;j<14;j++){
   const phi=az+GOLDEN*j,node=mountOnCapsule(s,L*(.765+.018*j),phi);
   const down=worldDirToLocal(dir,new Vector3(Math.cos(phi),-1.06-.4*rng(),Math.sin(phi)));
   const stalk=.061+.026*rng();
   addDab(s,'bloom-bell-'+j,node,down,UP,stalk,.429,.07,.14,'sea-rocket-bloom');
   s.marks.at(-1).color=j%3?'#fff1e6':'#f4ced2';
   addDab(s,'bloom-calyx-'+j,node,down,UP,.037,.54,.04,.14,'sea-rocket-bloom');
   s.marks.at(-1).color='#c27880';
   if(j%3===2)continue;
   for(const stage of ['green','ripe']){
    addDab(s,'fruit-'+stage+'-'+j,node,down,UP,stalk,.584,.05,.14,'berry-pulp');
    s.marks.at(-1).color=stage==='green'?'#8caa69':j%2?'#485381':'#384470';
   }
  }
 }
 return asset;
}

// Short upright shoots, with stiff alternate blades and a terminal spray.
// Both reproductive stages share the same sites on the stem.
export function growGopherApple(spec,seed){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  // Low rhizomes share the dune ground layer's response to disturbance.
  ecology:{guild:'foredune',scientificName:spec.scientificName,maxRenderDist:120,conform:.55,
   naturalScale:.215,canopyTint:[.18,.29,.075]}};
 for(let i=0;i<7;i++){
  const yaw=turn+GOLDEN*i,spread=Math.sqrt(i/6);
  const radial=new Vector3(Math.cos(yaw),0,Math.sin(yaw));
  const foot=radial.clone().multiplyScalar(.48*spread);
  const dir=radial.multiplyScalar(.36*spread).addScaledVector(UP,1.2+.34*rng()-.52*spread);
  const {section:s,length:L}=makeSegment('bole-'+i,'Shoot '+(i+1),foot,dir,dir.length(),
   .025,'ground','scrub-bark',840,50,2150);
  asset.parts.push(s);
  for(let j=0;j<12;j++){
   const t=.17+.7*j/11,az=yaw+j*GOLDEN+.22*centered(rng);
   const blade=new Vector3(Math.cos(az),.14+.76*t+.14*centered(rng),Math.sin(az));
   const len=(.28+.16*Math.sin(t*Math.PI))*(.87+.24*rng());
   addRibbon(s,'leaf-'+j,mountOnCapsule(s,L*t,az),blade,UP,len,.32+.08*rng(),
    -.16+.21*rng(),.19,'oak-leaf',1.34,.28,.52*centered(rng));
   s.marks.at(-1).color=t+.29*rng()>.91?'#9da653':rng()<.5?'#657f37':'#526f35';
  }
  for(let j=0;j<17;j++){
   const az=yaw+j*GOLDEN,node=mountOnCapsule(s,L*(.88+.0075*j),az,j>=14?.4+.28*(j-14):null);
   const v=new Vector3(Math.cos(az),.36+.14*j,Math.sin(az));
   addDab(s,'bloom-'+j,node,v,UP,.097+.041*rng(),.38,0,.12,'sea-rocket-bloom');
   s.marks.at(-1).color=j%3?'#fff7dd':'#e9db95';
   if(j%6)continue;
   addDab(s,'fruit-'+j,node,v,UP,.103,.41,0,.11,'berry-pulp');
   s.marks.at(-1).color=rng()<.58?'#f9edcf':'#eab7a1';
  }
 }
 return asset;
}

// A short, multi-stemmed evergreen at the exposed edge of the hammock.
// Each spray represents leafy twigs. The small dabs at its leaf axils
// stand for clusters. All three stages grow from the same node.
export function growHolly(spec,seed,stage){
 const dry=spec.id==='sand-holly';
 const rng=randomSequence(seed),turn=TAU*rng();
 const suffix=['','-flowering','-young'][stage];
 const asset={id:'example-'+spec.id+suffix,speciesId:spec.id,name:spec.name+['',' · flowers only',' · young'][stage],
  spacing:.05,duration:3,parts:[],ecology:{guild:'woodland',scientificName:spec.scientificName,
   maxRenderDist:265,conform:.045,canopyTint:[.076,.158,.058]}};
 function spray(s,lo,n){
  for(let i=0;i<n;i++){
   const phi=GOLDEN*i+turn+.27*centered(rng),t=lo+(1-lo)*(i+.85)/n;
   const root=mountOnCapsule(s.section,t*s.length,phi),len=(.31+.14*rng())*(1-.44*t*t);
   const at=(angle,y)=>new Vector3(Math.cos(angle),y,Math.sin(angle));
   const axis=at(phi,dry?.14+.46*t:.27+.64*t);
   addRibbon(s.section,'wood-'+i,root,axis,UP,.83*len,.05,.08,.19,'scrub-bark',.81,.71);
   // Alternate pointed leaves along the open crown. Each blade has a
   // separate attachment so bare winter twigs remain on the same axes.
   if(dry)for(let j=0;j<4;j++){
    const a=phi+(j%2?1:-1)*(.22+.19*j),leaf=at(a,.06+.56*t+.53*centered(rng));
    const base=mountOnCapsule(s.section,t*s.length+.016*(j-1),a);
    addRibbon(s.section,'leaf-'+i+'-'+j,base,leaf,UP,len*(.81+.31*rng()),.24+.1*rng(),
     -.28+.22*centered(rng),.39,'myrtle-leaf',1.08,.82,1.14*centered(rng));
    s.section.marks.at(-1).color=t+.52*rng()>1.24?'#93a745':rng()>.48?'#607c32':'#496635';
   }else for(let j=0;j<5;j++){
    const a=phi+.38*(j-2),leaf=at(a,.24+.49*t+.62*centered(rng));
    addRibbon(s.section,'leaf-'+i+'-'+j,root,leaf,UP,len*(.74+.39*rng()),.25+.11*rng(),
     -.14+.28*centered(rng),.31,'myrtle-leaf',1.33,.31,1.36*centered(rng));
    s.section.marks.at(-1).color=t+.62*rng()>1.29?'#738838':rng()>.54?'#44642e':'#31502b';
   }
   const flower=rng()<.69;
   if(stage===2||!flower)continue;
   const hang=at(phi,dry?-.76:-.51);
   addDab(s.section,'bloom-'+i,root,axis,UP,.061,.43,0,.18,'herb-stem');
   s.section.marks.at(-1).color='#f3efd7';
   if(stage===0)for(const [phase,color] of [['green','#809140'],['ripe','#bc271a']]){
    addDab(s.section,'fruit-'+phase+'-'+i,root,hang,UP,dry?.096:.083,.49,0,.12,'berry-pulp');
    s.section.marks.at(-1).color=color;
   }
  }
 }
 for(let i=0;i<3;i++){
  const yaw=turn+TAU*i/3;
  const start=new Vector3(.066*Math.cos(yaw),0,.066*Math.sin(yaw));
  const stem=makeSegment('stem-'+i,dry?'Sand holly trunk':'Yaupon trunk',start,axisVec(yaw,(dry?.15:.19)+.18*rng()),(dry?2.36:1.92)+.63*rng(),.048,'ground','scrub-bark',3600,340,9400);
  asset.parts.push(stem.section);
  spray(stem,dry?.43:.34,13);
  for(let j=0;j<2;j++){
   const root=start.clone().addScaledVector(stem.dir,stem.length*(.27+.27*j+.07*rng()));
   const b=makeSegment('arm-'+i+'-'+j,'Spreading branch',root,axisVec(yaw+(j?1:-1)*.99,(dry?1.48:1.8)-.53*j),(dry?1.03:.75)+.45*rng(),.028,
    stem.section.id,'scrub-bark',450,41,1380);
   asset.parts.push(b.section);
   spray(b,.09,13);
  }
 }
 return asset;
}

// Low forks, an evergreen crown of spreading laterals and axillary
// clusters. A spray samples several twigs sharing a cord of wood.
export function growRedBay(spec,seed,young){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id+(young?'-young':''),speciesId:spec.id,name:spec.name+(young?' · young':''),
  spacing:.06,duration:3,parts:[],ecology:{guild:'woodland',scientificName:spec.scientificName,
   maxRenderDist:340,conform:.03,canopyTint:[.052,.127,.062]}};
 function spray(s,lo){
  for(let i=0;i<13;i++){
   const phi=GOLDEN*i+turn+.34*centered(rng),t=lo+(1-lo)*(i+.7)/13;
   const root=mountOnCapsule(s.section,t*s.length,phi);
   const at=(angle,y)=>new Vector3(Math.cos(angle),y,Math.sin(angle));
   const twig=at(phi,.23+.52*t),len=(.68+.29*rng())*(1-.31*t*t);
   addRibbon(s.section,'wood-'+i,root,twig,UP,.8*len,.048,.06,.14,'scrub-bark',.82,.7);
   s.section.marks.at(-1).color='#774f40';
   for(let j=0;j<6;j++){
    const a=phi+(j%2?1:-1)*(.14+.17*j),leaf=at(a,.09+.5*t+.58*centered(rng));
    const base=mountOnCapsule(s.section,t*s.length+.022*(j-2),a);
    addRibbon(s.section,'leaf-'+i+'-'+j,base,leaf,UP,len*(.78+.35*rng()),.19+.09*rng(),
     -.32+.18*centered(rng),.31,'myrtle-leaf',1.15,.34,.88*centered(rng));
    s.section.marks.at(-1).color=t+.42*rng()>1.17?'#769347':rng()>.5?'#3a693c':'#2a5235';
   }
   if(young||i<2||t<.38||rng()>.66)continue;
   addDab(s.section,'bloom-'+i,root,twig,UP,.083,.52,0,.18,'herb-stem');
   s.section.marks.at(-1).color='#dcdc94';
   for(const [phase,color] of [['green','#81a347'],['ripe','#283452']]){
    addDab(s.section,'fruit-'+phase+'-'+i,root,at(phi,-.7),UP,.098,.54,0,.12,'berry-pulp');
    s.section.marks.at(-1).color=color;
   }
  }
 }
 for(let i=0;i<3;i++){
  const yaw=turn+TAU*i/3,start=new Vector3(.065*Math.cos(yaw),0,.065*Math.sin(yaw));
  const trunk=makeSegment('stem-'+i,'Red bay trunk',start,axisVec(yaw,.14+.19*rng()),4.35+1.19*rng(),.128,
   'ground','scrub-bark',6800,620,18900);
  asset.parts.push(trunk.section);
  spray(trunk,.42);
  for(let j=0;j<3;j++){
   const root=start.clone().addScaledVector(trunk.dir,trunk.length*(.28+.184*j+.05*rng()));
   const branch=makeSegment('arm-'+i+'-'+j,'Spreading branch',root,axisVec(yaw+(j-1)*1.12,1.49-.36*j),2.36+.57*rng()-.16*j,.068,
    trunk.section.id,'scrub-bark',1080,98,3600);
   asset.parts.push(branch.section);
   spray(branch,.16);
  }
 }
 return asset;
}

// Several low, crooked trunks with ascending forks. Each tuft stands
// for a leafy spray, each pendant cluster shares a node through ripening.
export function growSparkleberry(spec,seed,stage){
 const rng=randomSequence(seed),turn=TAU*rng();
 const asset={id:'example-'+spec.id+['','-flowering','-young'][stage],speciesId:spec.id,
  name:spec.name+['',' · flowers only',' · young'][stage],spacing:.05,duration:3,parts:[],
  ecology:{guild:'woodland',scientificName:spec.scientificName,maxRenderDist:288,conform:.041,canopyTint:[.083,.155,.049]}};
 const vector=(phi,y)=>new Vector3(Math.cos(phi),y,Math.sin(phi));
 function spray(s,lo){
  const wood=s.section;
  for(let i=0;i<11;i++){
   const t=lo+(1-lo)*(i+.75)/11,phi=turn+i*GOLDEN+.4*centered(rng);
   const node=mountOnCapsule(wood,t*s.length,phi),axis=vector(phi,.26+.59*t);
   const len=(.42+.16*rng())*(1-.41*t*t);
   addRibbon(wood,'wood-'+i,node,axis,UP,len*.88,.049,.12,.17,'scrub-bark');
   wood.marks.at(-1).color='#995c3a';
   for(let j=0;j<5;j++){
    const angle=phi+(j-2)*.45;
    const leaf=vector(angle,.20+.38*t+.72*centered(rng));
    const base=mountOnCapsule(wood,t*s.length+.017*(j-2),angle);
    addRibbon(wood,'leaf-'+i+'-'+j,base,leaf,UP,len*(.58+.37*rng()),.266+.105*rng(),
     -.18+.27*centered(rng),.32,'myrtle-leaf',1.56,.17,1.24*centered(rng));
    wood.marks.at(-1).color=t+.51*rng()>1.29?'#99a249':rng()>.54?'#506e37':'#40592b';
   }
   // Leave the basal node vegetative. Even the fullest branch has
   // 66 leaf and wood marks plus at most 60 flower and fruit marks.
   if(rng()>.53||stage===2||i===0)continue;
   for(let k=0;k<2;k++){
    const a=phi+.42*k,hanging=vector(a,-.78-.63*k),base=mountOnCapsule(wood,t*s.length-.041*k,a);
    addDab(wood,'bloom-'+i+'-'+k,base,hanging,UP,.079,.39,.14,.29,'herb-stem');
    wood.marks.at(-1).color='#f6efd9';
    if(stage===0)for(const [phase,col] of [['green','#96a44a'],['ripe','#32314a']]){
     addDab(wood,'fruit-'+phase+'-'+i+'-'+k,base,hanging,UP,.084,.56,0,.18,'berry-pulp');
     wood.marks.at(-1).color=col;
    }
   }
  }
 }
 for(let i=0;i<3;i++){
  const yaw=turn+TAU*i/3,origin=vector(yaw,0).multiplyScalar(.083);
  const stem=makeSegment('stem-'+i,'Sparkleberry trunk',origin,axisVec(yaw,.34+.35*rng()),1.19+.61*rng(),.066,
   'ground','scrub-bark',4450,419,12800);
  const fork=makeSegment('fork-'+i,'Crooked leader',stem.tip,axisVec(yaw+1.96,.22+.31*rng()),1.42+.84*rng(),.046,
   stem.section.id,'scrub-bark',1860,175,4890);
  asset.parts.push(stem.section,fork.section);
  spray(fork,.14);
  for(let j=0;j<2;j++){
   const parent=j?fork:stem;
   const from=parent.tip.clone().addScaledVector(parent.dir,-parent.length*(.19+.31*rng()));
   const arm=makeSegment('arm-'+i+'-'+j,'Fruiting bough',from,axisVec(yaw+(j?.83:-.63),1.79-.79*j),1.09+.54*rng(),.031,
    parent.section.id,'scrub-bark',524,60,1860);
   asset.parts.push(arm.section);
   spray(arm,.04);
  }
 }
 return asset;
}
