import {bodyStroke,retreatDepth,siteFor} from './animal-earthwork.js';
import {hasChelae,strikeRadius} from './crab-form.js';
import {basketContact} from './pondhawk-body.js';
import {billLandmarks} from './beach-birds.js';
import {probeSpawn} from './shore-probes.js';
import {withinStrike} from './shelter-traits.js';
import {fishHead} from './fish-form.js';
import {probeTarget} from './bottom-probe.js';
import {bottomFood,gulfPassages} from './gulf-cohorts.js';
import {stepBedAnimal} from './coastal-bed-animals.js';
import {shoreSketchById} from './sketch-fauna/residents.js';
import {stepSketch} from './sketch-fauna/behavior.js';
import {feedingContact} from './sketch-fauna/posture.js';
import {observeDanger,respondToCue,advanceAlarm,power} from './wildlife-defence.js';
import {immersion,swimColumn,verticalRadius} from './island-shore/surface-swimming.js';
import {stepEscape,watchLanding} from './island-shore/release-response.js';
import {stepShoreFly} from './shore-fly.js';
import {fishingOrder} from './surface-fishers.js';
import {fishers,bladeContact} from './fishing-bill.js';
import {tidalHunters,huntShallows,inWadingRange} from './snowy-egret.js';
import {barrierTraits,stepBarrierResident} from './barrier-residents.js';
import {aquaticSpecies as AQUATIC_SPECIES,packReserves,reserveRates,advanceReserves,reserveInputs,reserveOutputs} from './wildlife-metabolism.js';
import {swimArrow} from './arrow-shrimp.js';
import {meadowSite} from './submerged-cover.js';
import {bayHermit,bladeAccess,restBout,shellProtection,withdrawHermit,seekHouse} from './coastal-hermits.js';
import {usableRefuge} from './coastal-dune-broods.js';
import {grazeBank,purple,climber,climbBank} from './bank-grazing.js';
import {climbStem,marshCover,stemIntact} from './coastal-periwinkles.js';
import {takeBite} from './coastal-carrion.js';
import {insectMass} from './coastal-insects.js';
import {isFlier,gnatsPerSector,fliesPerSector} from './coastal-fliers.js';
import {baitYield,pickEggs} from './coastal-baitfish.js';
import {fishLength,youngStage,youngSupply} from './coastal-fish-nursery.js';
import {isResidentFish,fishYield,feedingCapacity} from './coastal-resident-fish.js';
import {filtrationCapacity,isBivalve,isMollusk,molluskYield} from './coastal-mollusks.js';
import {hunterYield,isHunter} from './coastal-hunter-budget.js';
import {shoreYield,shoreMouths,bedMouths,isShoreCrab,shrimpYield,swimmerYield} from './coastal-crab-budget.js';
import {bedRevision,digging} from './fauna-contact.js';
import {moleYield} from './coastal-mole-crabs.js';
import {isDuneHunter,racerunnerActivityFloor,racerunnerExposed} from './coastal-dune-hunters.js';
import {hopperAccessible,hopperContact,probingHopper,shelterHopper,hopperYield,strandMouths} from './coastal-hoppers.js';
import {activeNest,broodTarget,raidBrood,spendReserve} from './coastal-reproduction.js';
import {tending,relieving} from './shorebird-families.js';
import {defendNest} from './coastal-nest-care.js';
import {digestRaidFood,spendRaidFood} from './coastal-raid-food.js';
import {predators as hunterProfiles,patrolDistance,finishCapture} from './coastal-predators.js';
import {intercept} from './raft-predation.js';
import {bedExposure,shrimpCover,swimmerExposure,availability,canHunt,dietFor,bedMeal,sanderlingDiet,patrolDiet,ambushAccess} from './coastal-diets.js';
const lifespanDays = {
 ...Object.fromEntries(Object.values(hunterProfiles).map(p=>[p.id,p.lifespan])),
 'sand-gnat': 22, 'kelp-fly': 32, 'shore-fly': 32, dragonlet: 105, 'beach-hopper': 270,
 'tiger-beetle': 480, 'coquina-clam': 680, 'mole-crab': 650, 'marsh-periwinkle': 1200,
 'grass-shrimp': 390, 'fiddler-crab': 780, 'gulf-marsh-fiddler': 780, [climber]: 960, [purple]: 960, 'hermit-crab': 1400, 'bead-hermit': 230, 'bay-hermit-crab': 490, 'ghost-crab': 920,
 'blue-crab': 960, 'speckled-crab': 920, 'bay-scallop': 640, baitfish: 640,
 killifish: 720, pinfish: 1825, pompano: 1080, racerunner: 1460,
 sanderling: 2920, 'laughing-gull': 5475, 'royal-tern': 6205,
 'atlantic-stingray': 3650, 'bonnethead-shark': 4380,
};

import {driveReptile,driveWalker} from './ground-stride.js';
import {mouthContact} from './reptile-anatomy.js';
import {advanceGaze,findMeal,notice,obscured,perceivePlayer,rememberMeal} from './animal-attention.js';
import {floatingCover} from './raft-habitat.js';
import {inspectRipple, swimDepth, fishStartle} from './fish-swimming.js';
import {calendarManaged} from './coastal-nurseries.js';
// Emergent coastal behavioral ecology, sensory StimulusField, homeostatic drives,
// optimal foraging, and predator-escape AI for wild and user-placed Wind Garden fauna.
//
// Grounded in:
// - Ydenberg & Dill (1986): Optimal Escape Theory (FID vs hunger & refuge distance)
// - Hemmi (2005) / Zeil & Hemmi (2006): angular looming, freeze -> home-run -> burrow & colony waves
// - Charnov (1976): Marginal Value Theorem (MVT) patch depletion & departure
// - Weissburg & Zimmer-Faust (1993): Callinectes cross-flow casting & chemotaxis
// - Couzin et al. (2002): 3-zone collective schooling & flash-expansion predator evasion
// - Domenici & Blake (1997): Mauthner-cell C-start escape trigger

import {INLAND_DIR_X, INLAND_DIR_Z} from './coastal-climate.js';
import {groundSupportHeight, feetExposed, stanceGrip, stepCrabIK, stepBipedIK, stepRayUndulation, stepScallopValves, solveFishSpine, solveLizardSpine} from './coastal-kinematics.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;

function detHash(n) {
 let x = (n | 0) ^ 0x9e3779b9;
 x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
 x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
 return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function wrapAngle(a) {
 while (a > Math.PI) a -= Math.PI * 2;
 while (a < -Math.PI) a += Math.PI * 2;
 return a;
}

const _birdSlopeOut = {supH: 0, slopeMag: 0, slopePitch: 0, slopeRoll: 0, downX: 0, downZ: 0, extraClear: 0};
const _localW = {exp: 1, spd: 0, wx: 0, wz: 0, surfChop: 0, saltation: 0};
const _leeOut = {gx: 0, gz: 0, exp: 1};
const _avoidZero = Object.freeze({avoidX: 0, avoidZ: 0, weight: 0});
const _avoidOut = {avoidX: 0, avoidZ: 0, weight: 0};
const _senseEmpty = Object.freeze({threat: 0, looming: 0, nearDist: Infinity, threatX: 0, threatZ: 0, kind: 'none'});
const reserveRow=new Float64Array(reserveInputs),localReserves=new Float64Array(reserveOutputs),rates=new Float64Array(reserveOutputs);

function cachedLandHeight(a, land) {
 if (!land) return a.bedY ?? 0;
 const sandVer = bedRevision(land,a.x,a.z);
 if (land._sandTerrainRef || typeof land.shoreDistance === 'function') {
  const dx = a.x - (a._chx ?? 1e9);
  const dz = a.z - (a._chz ?? 1e9);
  if (a._chLand === land && a._chSandVer === sandVer && dx === 0 && dz === 0) {
   return a._ch;
  }
 }
 const h = land.height(a.x, a.z);
 a._chLand = land;
 a._chSandVer = sandVer;
 a._chx = a.x;
 a._chz = a.z;
 a._ch = h;
 return h;
}

function cachedGroundSupport(a, land, radius = 0.05, margin = 0.012) {
 if (!land) return a.bedY ?? 0;
 const sandVer = bedRevision(land,a.x,a.z,Math.max(.02,radius));
 const dx = a.x - (a._gx ?? 1e9);
 const dz = a.z - (a._gz ?? 1e9);

 if (
  a._gLand === land &&
  a._gSandVer === sandVer &&
  dx === 0 && dz === 0 && a._gRad === radius && a._gMargin === margin
 ) {
  if (land._sandTerrainRef || typeof land.shoreDistance === 'function') {
   return a._gSup;
  }
  const hNow = land.height(a.x, a.z);
  if (Math.abs(hNow - (a._gRaw ?? 1e9)) <= 1e-4) return a._gSup;
 }
 const hNow = cachedLandHeight(a, land);
 a._gLand = land;
 a._gSandVer = sandVer;
 a._gx = a.x;
 a._gz = a.z;
 a._gRad = radius;
 a._gMargin = margin;
 a._gRaw = hNow;
 a._gSup = groundSupportHeight(land, a.x, a.z, radius, margin);
 return a._gSup;
}

// Test both soles at their own positions before allowing a resting pose.
export function plantGullOnPerch(a,surface,land,x,z){
 const stance=a.width*.28,dx=-Math.sin(a.yaw)*stance,dz=Math.cos(a.yaw)*stance;
 const left=surface.height(x+dx,z+dz),right=surface.height(x-dx,z-dz);
 if(left<=land.height(x+dx,z+dz)||right<=land.height(x-dx,z-dz))return false;
 a.onPerch=true;a.x=x;a.z=z;a.bedY=(left+right)*.5;
 a.y=a.bedY+a.bipedRig.legH+a.height*(a.sizeScale??1)*.35;
 a.roll=clamp(Math.atan2(left-right,2*stance),-.36,.36);a.pitch=0;
 a.stateLabel='loafing on '+a.perch.material;
 return true;
}

function birdDuneSlope(a, land, footRadius = 0.24) {
 const out = _birdSlopeOut;
 if (!land) {
  out.supH = a.bedY ?? 0;
  out.slopeMag = 0; out.slopePitch = 0; out.slopeRoll = 0;
  out.downX = 0; out.downZ = 0; out.extraClear = 0;
  return out;
 }
 const supH = cachedGroundSupport(a, land, footRadius, 0.018);
 const sandVer = bedRevision(land);
 const yaw = a.yaw || 0;
 const dx = a.x - (a._bx ?? 1e9), dz = a.z - (a._bz ?? 1e9);
 if (
  a._bLand === land &&
  a._bSandVer === sandVer &&
  dx * dx + dz * dz < 0.03 * 0.03 &&
  Math.abs(yaw - (a._bYaw ?? 1e9)) < 0.03 &&
  (land._sandTerrainRef || typeof land.shoreDistance === 'function')
 ) {
  out.supH = Math.max(supH, a._bSurfMax);
  out.slopeMag = a._bSlopeMag;
  out.slopePitch = a._bSlopePitch;
  out.slopeRoll = a._bSlopeRoll;
  out.downX = a._bDownX;
  out.downZ = a._bDownZ;
  out.extraClear = a._bExtraClear;
  return out;
 }
 const fx = Math.cos(yaw), fz = Math.sin(yaw);
 const lx = -fz, lz = fx;
 const fSpan = Math.max(0.14, footRadius * 0.95);
 const sSpan = Math.max(0.08, (a.width || 0.14) * 0.72);
 const hF = land.height(a.x + fx * fSpan, a.z + fz * fSpan);
 const hB = land.height(a.x - fx * fSpan, a.z - fz * fSpan);
 const hL = land.height(a.x + lx * sSpan, a.z + lz * sSpan);
 const hR = land.height(a.x - lx * sSpan, a.z - lz * sSpan);
 const fwdSlope = (hF - hB) / (2 * fSpan);
 const latSlope = (hL - hR) / (2 * sSpan);
 const slopeMag = Math.hypot(fwdSlope, latSlope);
 // Positive pitch tilts bill DOWN, so uphill (+fwdSlope) requires negative pitch
 const slopePitch = clamp(-fwdSlope * 0.58, -0.34, 0.34);
 const slopeRoll = clamp(latSlope * 0.20, -0.18, 0.18);
 const downX = -(fx * fwdSlope + lx * latSlope);
 const downZ = -(fz * fwdSlope + lz * latSlope);
 const extraClear = slopeMag * fSpan * 0.42;
 const bSurfMax = Math.max(hF + 0.016, hB + 0.016);
 a._bLand = land; a._bSandVer = sandVer; a._bx = a.x; a._bz = a.z; a._bYaw = yaw;
 a._bSurfMax = bSurfMax; a._bSlopeMag = slopeMag; a._bSlopePitch = slopePitch; a._bSlopeRoll = slopeRoll;
 a._bDownX = downX; a._bDownZ = downZ; a._bExtraClear = extraClear;
 out.supH = Math.max(supH, bSurfMax);
 out.slopeMag = slopeMag;
 out.slopePitch = slopePitch;
 out.slopeRoll = slopeRoll;
 out.downX = downX;
 out.downZ = downZ;
 out.extraClear = extraClear;
 return out;
}

const MAX_STIMULI = 48;

export class StimulusField {
 constructor() {
  this.slots = Array.from({length: MAX_STIMULI}, () => ({
   active: false,
   x: 0,
   y: 0,
   z: 0,
   vx: 0,
   vy: 0,
   vz: 0,
   radius: 3.5,
   intensity: 0,
   kind: 'vibration',
   ttl: 0,
   maxTtl: 1,
   sourceId: null,
  }));
  this.time=0;
  this.playerRevision=0;this.eventRevision=0;
  this._senseOut = {threat: 0, looming: 0, nearDist: Infinity, threatX: 0, threatZ: 0, kind: 'none'};
 }

 setPlayer(position,dt,aim=null){
  this._aim=aim;
  if(!position){this.player=null;return;}
  const {x,y,z}=position,old=this.player;
  const vx=old&&dt>0?(x-old.x)/dt:0,vz=old&&dt>0?(z-old.z)/dt:0;
  const p=old??{revision:++this.playerRevision};
  p.x=x;p.y=y;p.z=z;p.vx=vx;p.vz=vz;p.speed=Math.hypot(vx,vz);
  this.player=p;
 }

 get activeCount() {
  let c = 0;
  for (let i = 0; i < this.slots.length; i++) if (this.slots[i].active) c++;
  return c;
 }

 clear() {
  this.player=null;this._aim=null;this.time=0;this.eventsDirty=true;this.eventRevision++;
  for (let i = 0; i < this.slots.length; i++) this.slots[i].active = false;
 }

 emit(x, y, z, kind = 'vibration', intensity = 1, radius = 4.2, vx = 0, vy = 0, vz = 0, ttl = 0.9, sourceId = null) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  let chosen = null;
  let weakest = this.slots[0];
  let weakestScore = Infinity;

  for (let i = 0; i < this.slots.length; i++) {
   const s = this.slots[i];
   if (sourceId !== null && s.active && s.sourceId === sourceId && s.kind === kind) {
    chosen = s;
    break;
   }
   if (!s.active) {
    chosen ??= s;
    if(sourceId===null)break;
    continue;
   }
   const score = s.intensity * (s.ttl / Math.max(0.05, s.maxTtl));
   if (score < weakestScore) {
    weakestScore = score;
    weakest = s;
   }
  }
  const slot = chosen || weakest;
  this.eventRevision++;
  slot.active = true;
  slot.x = x;
  slot.y = y || 0;
  slot.z = z;
  slot.vx = vx || 0;
  slot.vy = vy || 0;
  slot.vz = vz || 0;
  slot.waveSpeed=0;
  slot.kind = kind;
  slot.intensity = clamp(intensity, 0.05, 3.0);
  slot.radius = clamp(radius, 0.4, kind === 'thunder' ? 260.0 : 18.0);
  slot.maxTtl = Math.max(0.12, ttl);
  slot.ttl = slot.maxTtl;
  slot.sourceId = sourceId;
  this.eventsDirty=true;
  return slot;
 }

 emitAlarmWave(x, y, z, sourceId = null) {
  return this.emit(x, y, z, 'alarm', 0.85, 1.35, 0, 0, 0, 0.45, sourceId);
 }

 step(dt,time=this.time+dt) {
  this.time=time;
  this.eventsDirty=true;
  for (let i = 0; i < this.slots.length; i++) {
   const s = this.slots[i];
   if (!s.active) continue;
   s.ttl -= dt;
   if (s.ttl <= 0) {
    s.active = false;
    s.intensity = 0;
   }
  }
 }

 harvestWorld(land, sea, physics, placedLinks, dt) {
  if (!land) return;
  // 1. Ocean ripples (splashes / water scoops)
  if (sea?.ripples?.length) {
   for (let i = 0; i < sea.ripples.length; i++) {
    const r = sea.ripples[i];
    const age = (sea.time || 0) - r.t;
    if (age >= 0 && age < 0.75) {
     const inten = clamp((r.scoop ? 0.95 : Math.abs(r.a) * 6.5) * (1 - age / 0.75), 0.18, 1.5);
     this.emit(r.x, sea.height?.(r.x, r.z) ?? sea.seaLevel ?? land.climate?.seaLevelOffset ?? 0, r.z, 'splash', inten, r.scoop ? 6.0 : 4.8, 0, 0, 0, 0.25, `ripple-${r.x.toFixed(1)}-${r.z.toFixed(1)}`);
    }
   }
  }
  // 2. Breaking wave crests along the swash line
  if (sea?.crests?.length) {
   for (let i = 0; i < sea.crests.length; i++) {
    const c = sea.crests[i];
    const age = (sea.time || 0) - c.t;
    if (age >= 0 && age < 0.55 && c.frame) {
     this.emit(c.frame.x, sea.height?.(c.frame.x, c.frame.z) ?? sea.seaLevel ?? land.climate?.seaLevelOffset ?? 0, c.frame.z, 'splash', 0.75 * (1 - age / 0.55), Math.max(3.5, c.span || 3.5), c.dx || 0, 0, c.dz || 0, 0.28, `crest-${i}`);
    }
   }
  }
  // 3. Fast moving / fallen Rapier physics rigid bodies or sand chunks
  if (physics?.bodies?.size) {
   for (const [key, rec] of physics.bodies) {
    const body = rec?.body;
    if (!body || body.isFixed?.()) continue;
    const t = body.translation();
    const lv = body.linvel?.();
    if (!t || !lv) continue;
    const spd = Math.hypot(lv.x, lv.y, lv.z);
    if (spd > 0.45) {
     const bedY = land.height(t.x, t.z);
     if (Math.abs(t.y - bedY) < 2.2) {
      this.emit(t.x, t.y, t.z, 'vibration', clamp(spd * 0.48, 0.35, 1.8), 4.5, lv.x, lv.y, lv.z, 0.35, `phys-${key}`);
     }
    }
   }
  }
  // 4. User-dragged placed assets (moving gizmo creates looming & substrate vibration)
  if (placedLinks?.length && dt > 0) {
   for (let i = 0; i < placedLinks.length; i++) {
    const pl = placedLinks[i];
    if (pl.gizmoDragged && (pl.speed || 0) > 0.15) {
     this.emit(pl.x, pl.y, pl.z, 'looming', clamp(pl.speed * 0.85, 0.4, 1.8), 3.6, pl.vx || 0, 0, pl.vz || 0, 0.30, `drag-${pl.id}`);
    }
   }
  }
 }

 senseThreat(agent, predators, seaLevel) {
  const out = this._senseOut;
  out.threat = 0;
  out.looming = 0;
  out.nearDist = Infinity;
  out.threatY = agent.y;
  out.threatX = agent.x;
  out.threatZ = agent.z;
  out.kind = 'none';
  out.sourceId=null;let strongest=0;

  const isAquatic = AQUATIC_SPECIES.has(agent.speciesId);
  const isAerial = !!(fishers[agent.guild]&&agent.airborne) || agent.speciesId === 'sand-gnat' || agent.speciesId === 'kelp-fly' || agent.speciesId === 'shore-fly' || agent.speciesId === 'dragonlet' || agent.speciesId === 'royal-tern' || ((agent.speciesId === 'sanderling' || agent.speciesId === 'laughing-gull' || agent.speciesId === 'tiger-beetle') && agent.airborne);
  const R = 0.22; // nominal threat visual half-radius for Hemmi (2005) retinal rate

  // Keep same-step alarms and player interactions synchronous.
  const queries=this.perception;
  if(queries && this.eventsDirty){
   queries.refresh(this.slots);
   this.eventsDirty=false;
  }
  const audible=this.wildlife?.audible(agent,this);
  const count=audible?.length??(queries ? queries.kernel.audible(queries.events.length,agent.x,agent.y,agent.z) : this.slots.length);
  for (let i = 0; i < count; i++) {
   const s = audible ? audible[i] : queries ? queries.events[queries.hits[i]] : this.slots[i];
   if (!s.active) continue;
   if (s.sourceId != null && (s.sourceId === agent.id || s.sourceId === agent.anchorId)) continue;
   if (s.kind === 'alarm' && agent.speciesId !== 'fiddler-crab' && agent.guild !== 'fiddlerCrabs') continue;
   if (isAerial && s.kind === 'vibration') continue;

   const dx = s.x - agent.x;
   const dy = (s.y - agent.y) * 0.65;
   const dz = s.z - agent.z;
   const d2 = dx * dx + dy * dy + dz * dz;
   if (d2 > s.radius * s.radius) continue;
   const dist = Math.sqrt(d2);
   // Each animal hears it on arrival, independently of the camera.
   if(s.waveSpeed&&Math.hypot(dx,s.y-agent.y,dz)>(s.maxTtl-s.ttl)*s.waveSpeed)continue;
   const decay = clamp(s.ttl / s.maxTtl, 0, 1);
   const spatial = Math.pow(clamp(1 - dist / s.radius, 0, 1), 1.6);
   const vApp = dist > 0.04 ? Math.max(0, -(dx * s.vx + dz * s.vz) / dist) : 0;
   const loom = (2 * R * vApp) / (d2 + R * R);
   const kindBoost = s.kind === 'thunder'
    ? (isAquatic ? 0.08 : 0.90)
    : (s.kind === 'splash' && isAquatic ? 1.45 : s.kind === 'alarm' ? 1.25 : 1.0);
   const score = s.intensity * decay * spatial * kindBoost + loom * 0.35;
   if (score > 0.05) {
    out.threat += score;
    out.looming = Math.max(out.looming, loom);
    if (score > strongest) {
     strongest=score;
     out.nearDist = dist;
     out.threatY = s.y;
     out.threatX = s.x;
     out.threatZ = s.z;
     out.kind = s.kind;out.sourceId=s.sourceId;
    }
   }
  }

  // Live predator threat + Hemmi angular looming rate
  if (predators?.length) {
   const horizon = isAquatic ? 2.6 : 2.3;
   const h2 = horizon * horizon;
   for (let i = 0; i < predators.length; i++) {
    const p = predators[i];
    if (p === agent || p.id === agent.id || p.alive === false || p.carried) continue;
    const dx = p.x - agent.x;
    const dz = p.z - agent.z;
    const dy = isAquatic ? (p.y ?? agent.y) - agent.y : 0;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > h2||this.sharedDefence!==false&&obscured(this.land,agent,p.x,p.y,p.z)) continue;
    const dist = Math.sqrt(d2);
    const rvx = (p.vx || 0) - (agent.vx || 0);
    const rvz = (p.vz || 0) - (agent.vz || 0);
    const vApp = dist > 0.03 ? Math.max(0, -(dx * rvx + dz * rvz) / dist) : 0;
    const prR = Math.max(0.05, (p.width || p.len || 0.08) * 0.85);
    const loom = (2 * prR * vApp) / (d2 + prR * prR);
    const prox = Math.pow(clamp(1 - dist / horizon, 0, 1), 1.8);
    const score = prox * 0.95 + loom * 0.42;
    if (score > 0.08) {
     out.threat += score;
     out.looming = Math.max(out.looming, loom);
     if (score > strongest) {
      strongest=score;
      out.nearDist = dist;
      out.threatY = p.y;
      out.threatX = p.x;
      out.threatZ = p.z;
      out.kind = 'predator';out.sourceId=p.id;
     }
    }
   }
  }
  // Historical scenes retain their original gaze scores and timing.
  if(this.sharedDefence===false&&out.kind!=='none')notice(agent,out.sourceId??out.kind,out.kind,
   out.threatX,out.threatY??agent.y,out.threatZ,.45+out.threat,this.time,1.2);
  const danger=perceivePlayer(agent,this,seaLevel);
  if(danger>.04){
   if(danger>strongest){const p=this.player;out.sourceId='player';out.threatX=p.x;out.threatY=p.y;out.threatZ=p.z;
    out.kind='player';out.nearDist=Math.hypot(p.x-agent.x,p.z-agent.z);}
   out.threat+=danger;
  }
  if(this.sharedDefence!==false&&out.kind!=='none')observeDanger(agent,out.kind,out.sourceId,
   {x:out.threatX,y:out.threatY,z:out.threatZ},out.threat,this.time);
  return out;
 }
}

/**
 * Closed-loop cybernetic ethology controller synthesizing:
 * - Powers (1973) Perceptual Control Theory (reference r_i vs perception p_i -> error e_i),
 * - McFarland & Houston (1981) / McFarland & Sibly (1975) state-space Behavioural Final Common Path
 *   with switching hysteresis to prevent motivational chatter,
 * - Tinbergen (1951) / Lorenz (1950) post-consummatory refractory damping.
 */
export function stepCyberneticLoop(agent, dt, percepts = {}, profile = {}) {
 if (!agent.cyber) {
  agent.cyber = {
   activeDrive: 'forage',
   errSafe: 0,
   errSat: 0,
   errRest: 0,
   refracForage: 0,
   refracEscape: 0,
   refracRest: 0,
   commitTime: 0,
  };
 }
 const c = agent.cyber;
 const safeDt = Math.max(0, dt || 0);
 c.commitTime += safeDt;
 c.refracForage = Math.max(0, c.refracForage - safeDt * (profile.forageDecay ?? 0.28));
 c.refracEscape = Math.max(0, c.refracEscape - safeDt * (profile.escapeDecay ?? 0.45));
 c.refracRest = Math.max(0, c.refracRest - safeDt * (profile.restDecay ?? 0.25));

 const rSafe = profile.refSafety ?? 0.92;
 const rSat = profile.refSatiation ?? 0.84;
 const rRest = profile.refRest ?? 0.80;

 const pSafe = clamp(1 - (percepts.threat ?? agent.fear ?? 0), 0, 1);
 const pSat = clamp(percepts.satiation ?? agent.energy ?? 0.65, 0, 1);
 const pRest = clamp(1 - (percepts.fatigue ?? agent.fatigue ?? 0), 0, 1);

 const eSafe = Math.max(0, rSafe - pSafe);
 const eSat = Math.max(0, rSat - pSat);
 const eRest = Math.max(0, rRest - pRest);

 c.errSafe = eSafe;
 c.errSat = eSat;
 c.errRest = eRest;

 const wSafe = profile.wSafe ?? 2.45;
 const wForage = profile.wForage ?? 1.25;
 const wRest = profile.wRest ?? 1.05;
 const wExplore = profile.wExplore ?? 0.36;

 const foodAvail = (percepts.foodAvail ?? agent.patchRichness ?? 0.7) * (agent.foodSupply ?? 1);
 const windEase = percepts.windEase ?? 1.0;
 const satRest = clamp((pSat - 0.62) / 0.30, 0, 1) * (profile.satiatedRest ?? 0.55);
 const restDemand = Math.max(eRest, satRest);

 const sEscape = eSafe * wSafe * (1 - 0.35 * c.refracEscape);
 const sForage = eSat * wForage * (0.45 + 0.55 * foodAvail) * (1 - 0.65 * c.refracForage);
 const sRest = restDemand * wRest * (1.25 - 0.25 * windEase) * (1 - 0.6 * c.refracRest);
 const sExplore = wExplore * clamp(1 - eSafe * 2.2, 0.1, 1.0) * (1 - eSat * 0.4);

 const cur = (c.activeDrive === 'escape' || c.activeDrive === 'forage' || c.activeDrive === 'rest' || c.activeDrive === 'explore')
  ? c.activeDrive : 'forage';
 const curScore = cur === 'escape' ? sEscape : cur === 'forage' ? sForage : cur === 'rest' ? sRest : sExplore;
 const hyst = profile.hysteresis ?? 0.14;
 const escapeOverride = eSafe > (profile.urgentSafeErr ?? 0.34);

 let bestDrive = cur;
 let bestScore = curScore + (escapeOverride && cur !== 'escape' ? 0 : hyst);
 if (cur !== 'escape' && sEscape > bestScore) { bestScore = sEscape; bestDrive = 'escape'; }
 if (cur !== 'forage' && sForage > bestScore) { bestScore = sForage; bestDrive = 'forage'; }
 if (cur !== 'rest' && sRest > bestScore) { bestScore = sRest; bestDrive = 'rest'; }
 if (cur !== 'explore' && sExplore > bestScore) { bestScore = sExplore; bestDrive = 'explore'; }

 if (bestDrive !== cur) {
  if (cur === 'forage' && pSat >= rSat - 0.06) c.refracForage = 0.85;
  if (cur === 'rest' && pRest >= rRest - 0.06) c.refracRest = 0.80;
  if (cur === 'escape' && eSafe < 0.10) c.refracEscape = 0.40;
  c.activeDrive = bestDrive;
  c.commitTime = 0;
 }
 return c;
}

/**
 * Initialize behavioral ecology, homeostatic drive, and escape state fields on an agent or placed link.
 */
export function initAgentDrives(agent, rng = null, minGrowth = .20) {
 const r0 = rng ? rng() : detHash((agent.id || 1) * 13 + 7);
 const r1 = rng ? rng() : detHash((agent.id || 1) * 31 + 19);
 const rB = rng ? rng() : detHash((agent.id || 1) * 53 + 29);
 const rL = rng ? rng() : detHash((agent.id || 1) * 71 + 41);
 const sp = agent.speciesId;
 let initialDrive = 'forage';
 agent.energy = lerp(0.56, 0.88, r0);
 if (sp === 'atlantic-stingray') {
  const calm = rB < 0.72;
  agent.energy = calm ? lerp(0.72, 0.94, r0) : lerp(0.32, 0.62, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'laughing-gull') {
  const calm = rB < 0.62;
  agent.energy = calm ? lerp(0.72, 0.95, r0) : lerp(0.34, 0.65, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'royal-tern') {
  const calm = rB < 0.55;
  agent.energy = calm ? lerp(0.70, 0.92, r0) : lerp(0.34, 0.62, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'sanderling') {
  const calm = rB < 0.35;
  agent.energy = calm ? lerp(0.72, 0.92, r0) : lerp(0.28, 0.62, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'dragonlet') {
  const calm = rB < 0.80;
  agent.energy = calm ? lerp(0.72, 0.94, r0) : lerp(0.30, 0.58, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'kelp-fly' || sp === 'shore-fly') {
  const calm = rB < 0.70;
  agent.energy = calm ? lerp(0.70, 0.94, r0) : lerp(0.35, 0.62, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'ghost-crab' || sp === 'blue-crab' || sp === 'speckled-crab' || sp === 'hermit-crab' || agent.guild==='hermitCrabs' || sp === 'racerunner' || sp === 'tiger-beetle') {
  const calm = rB < 0.45;
  agent.energy = calm ? lerp(0.70, 0.92, r0) : lerp(0.34, 0.64, r0);
  initialDrive = calm ? 'rest' : 'forage';
 } else if (sp === 'bonnethead-shark') {
  initialDrive = 'forage';
 }
 agent.alive = agent.alive !== false;
 agent.satiation = clamp(agent.satiation ?? lerp(0.28, 0.72, r1), 0, 1);
 agent.stamina = clamp(agent.stamina ?? lerp(0.68, 1.0, r0), 0.1, 1);
 const isJuv = !isFlier(agent.guild) && (agent.lifeStage === 'juvenile' || (agent.lifeStage === undefined && rL < 0.22));
 agent.lifeStage = isJuv ? 'juvenile' : 'adult';
 agent.growth = isFlier(agent.guild)?1:clamp(agent.growth ?? (isJuv ? lerp(0.36, 0.78, rB) : 1.0), minGrowth, 1.0);
 agent.sizeScale = 0.60 + 0.40 * agent.growth;
 // Approximate demographic lifetimes in days, with individual variation.
 // Motion and handling stay on the interactive clock. Ages are in hours.
 const days = lifespanDays[sp] ?? 365;
 agent.maxAge ??= days * 24 * (.8 + .4 * rB);
 agent.age ??= agent.maxAge * r0 * (isJuv ? .08 : .92);
 agent.reproEnergy = agent.reproEnergy ?? lerp(0.05, 0.42, r1);
 agent.hunger = clamp(1 - (0.65 * agent.energy + 0.35 * agent.satiation), 0, 1);
 agent._calcHunger = agent.hunger;
 agent.fear = 0;
 agent.fatigue = clamp(1 - agent.stamina, 0, 1);
 agent.alertStage = 0; // 0: normal, 1: freeze, 2: flee/home-run, 3: burrow refuge
 agent.alertTimer = 0;
 agent.threatX = agent.x || 0;
 agent.threatZ = agent.z || 0;
 agent.fishAlarmAt = -Infinity;
 agent.inspectUntil = 0;
 agent.nextInspection = 0;
 agent.cStartTimer = 0;
 agent.cStartDir = 1;
 agent.patchRichness = lerp(0.65, 1.0, r1);
 agent.patchTime = 0;
 agent.forageX = agent.x || 0;
 agent.forageZ = agent.z || 0;
 agent.feedTimer = 0;
 agent.pelagicSwim = 0;
 agent.yawVel = 0;
 agent.smoothYawRate = 0;
 agent.yawRate = 0;
 agent.speed = agent.speed || 0;
 agent.pitch = 0;
 agent.roll = 0;
 agent.preyTarget = null;
 agent.homeX = agent.homeX ?? agent.burrowX ?? agent.x ?? 0;
 agent.homeZ = agent.homeZ ?? agent.burrowZ ?? agent.z ?? 0;
 agent.castBias = (r0 < 0.5 ? -1 : 1);
 agent.cyber = {
  activeDrive: initialDrive,
  errSafe: 0,
  errSat: 0,
  errRest: 0,
  refracForage: 0,
  refracEscape: 0,
  refracRest: 0,
  commitTime: 0,
 };
 return agent;
}

const smoothstep01 = (a, b, x) => {
 const u = clamp((x - a) / (b - a), 0, 1);
 return u * u * (3 - 2 * u);
};

function sampleLocalWindCached(a, land, bed, ctx) {
 const out = _localW;
 const windSpd = ctx.windSpd || 0;
 let exp = 1.0;
 const isAquatic = AQUATIC_SPECIES.has(a.speciesId);
 if (!isAquatic && windSpd > 0.01 && land?.windExposure) {
  const sandVer = land.windEditRevision?.(a.x,a.z,.65) ?? land._sandTerrainRef?.version ?? 0;
  const wdx = land.windDirX ?? 0, wdz = land.windDirZ ?? 0;
  const dx = a.x - (a._wx ?? 1e9), dz = a.z - (a._wz ?? 1e9);
  if (
   a._wLand === land &&
   a._wSandVer === sandVer &&
   a._wDirX === wdx &&
   a._wDirZ === wdz &&
   dx * dx + dz * dz < 0.65 * 0.65
  ) {
   exp = a._wExp;
  } else {
   exp = land.windExposure(a.x, a.z, bed);
   a._wLand = land;
   a._wSandVer = sandVer;
   a._wDirX = wdx;
   a._wDirZ = wdz;
   a._wx = a.x;
   a._wz = a.z;
   a._wExp = exp;
  }
 }
 const spd = windSpd * exp;
 out.exp = exp;
 out.spd = spd;
 out.wx = (ctx.windX || 0) * exp;
 out.wz = (ctx.windZ || 0) * exp;
 out.surfChop = clamp((windSpd - 4.5) / 10.5, 0, 1);
 out.saltation = (!isAquatic && bed > (ctx.seaLevel || 0) + 0.22) ? clamp((spd - 6.8) / 8.0, 0, 1) : 0;
 return out;
}

function leewardShelterGradient(land, x, z, step = 4.0, cacheAgent = null) {
 const out = _leeOut;
 if (!land?.windExposure) { out.gx = 0; out.gz = 0; out.exp = 1; return out; }
 const sandVer=land.windEditRevision?.(x,z,step+.85) ?? land._sandTerrainRef?.version ?? 0;
 if (cacheAgent) {
  const wdx = land.windDirX ?? 0, wdz = land.windDirZ ?? 0;
  const dx = x - (cacheAgent._lx ?? 1e9), dz = z - (cacheAgent._lz ?? 1e9);
  if (
   cacheAgent._lLand === land &&
   cacheAgent._lSandVer === sandVer &&
   cacheAgent._lDirX === wdx &&
   cacheAgent._lDirZ === wdz &&
   dx * dx + dz * dz < 0.85 * 0.85
  ) {
   out.gx = cacheAgent._lgx;
   out.gz = cacheAgent._lgz;
   out.exp = cacheAgent._lexp;
   return out;
  }
 }
 const eC = land.windExposure(x, z);
 const gx = (land.windExposure(x - step, z) - land.windExposure(x + step, z)) / (2 * step);
 const gz = (land.windExposure(x, z - step) - land.windExposure(x, z + step)) / (2 * step);
 const m = Math.hypot(gx, gz);
 out.gx = m < 1e-5 ? 0 : gx / m;
 out.gz = m < 1e-5 ? 0 : gz / m;
 out.exp = eC;
 if (cacheAgent) {
  cacheAgent._lLand = land;
  cacheAgent._lSandVer = sandVer;
  cacheAgent._lDirX = land.windDirX ?? 0;
  cacheAgent._lDirZ = land.windDirZ ?? 0;
  cacheAgent._lx = x;
  cacheAgent._lz = z;
  cacheAgent._lgx = out.gx;
  cacheAgent._lgz = out.gz;
  cacheAgent._lexp = out.exp;
 }
 return out;
}

function avoidShallowGradient(a, land, seaLevel, waterY, minDepth, lookDist, dt, isPlaced) {
 const curBed = cachedLandHeight(a, land);
 const curDepth = waterY - curBed;
 const yaw = a.yaw || 0;
 const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
 const ahead0 = seaLevel - land.height(a.x + cosY * lookDist, a.z + sinY * lookDist);
 if (curDepth > minDepth * 2.4 && ahead0 > minDepth * 2.0) {
  return _avoidZero;
 }
 let minAhead = curDepth < ahead0 ? curDepth : ahead0;
 for (let i = 0; i < 2; i++) {
  const ang = yaw + (i === 0 ? 0.52 : -0.52);
  const px = a.x + Math.cos(ang) * lookDist;
  const pz = a.z + Math.sin(ang) * lookDist;
  const dP = seaLevel - land.height(px, pz);
  if (dP < minAhead) minAhead = dP;
 }
 const eps = 0.65;
 // Gradient pointing toward LOWER bed height = DEEPER water
 const gx = -(land.height(a.x + eps, a.z) - land.height(a.x - eps, a.z)) / (2 * eps);
 const gz = -(land.height(a.x, a.z + eps) - land.height(a.x, a.z - eps)) / (2 * eps);
 const gm = Math.hypot(gx, gz);
 let ux = gm > 0.02 ? gx / gm : (a.band === 'bay' ? INLAND_DIR_X : -INLAND_DIR_X);
 let uz = gm > 0.02 ? gz / gm : (a.band === 'bay' ? INLAND_DIR_Z : -INLAND_DIR_Z);
 if (a.band === 'bay' && a.homeX !== undefined && curDepth < minDepth * 1.1) {
  const hx = a.homeX - a.x, hz = a.homeZ - a.z, hm = Math.hypot(hx, hz) || 1;
  ux = lerp(ux, hx / hm, 0.5);
  uz = lerp(uz, hz / hm, 0.5);
  const rm = Math.hypot(ux, uz) || 1;
  ux /= rm; uz /= rm;
 }
 const weight = smoothstep01(minDepth * 1.85, minDepth * 0.65, minAhead);
 if (!isPlaced && curDepth < minDepth * 0.45 && dt > 0) {
  // Soft depth cushion drift without touching yaw or teleporting backward
  const cushion = Math.min(0.28 * dt, Math.max(0, minDepth * 0.50 - curDepth) * 0.55);
  a.x += ux * cushion;
  a.z += uz * cushion;
 }
 _avoidOut.avoidX = ux;
 _avoidOut.avoidZ = uz;
 _avoidOut.weight = weight;
 return _avoidOut;
}

function smoothSteer(a, targetYaw, dt, {maxYawRate = 1.8, yawAccel = 4.2, targetSpeed = 0.6, speedRate = 3.0, rollGain = 0.22, maxRoll = 0.34, kp = 2.4, rateFilter = 6.0} = {}) {
 const err = wrapAngle(targetYaw - (a.yaw || 0));
 const desVel = clamp(err * kp, -maxYawRate, maxYawRate);
 const ay = 1 - Math.exp(-yawAccel * dt);
 a.yawVel = lerp(a.yawVel || 0, desVel, ay);
 a.yaw = wrapAngle((a.yaw || 0) + a.yawVel * dt);
 a.smoothYawRate = lerp(a.smoothYawRate || 0, a.yawVel, 1 - Math.exp(-rateFilter * dt));
 a.yawRate = a.smoothYawRate;
 a.speed = lerp(a.speed ?? targetSpeed, targetSpeed, 1 - Math.exp(-speedRate * dt));
 a.roll = lerp(a.roll || 0, clamp(-a.smoothYawRate * rollGain, -maxRoll, maxRoll), 1 - Math.exp(-5.0 * dt));
}

function scavenge(ctx, scavenger, car, dtStep) {
 if (ctx.scavengeCarcass) return ctx.scavengeCarcass(scavenger, car, dtStep);
 if (!car || car.nutrition <= 0.01) return 0;
 const request = Math.min(car.nutrition,dtStep*.22);
 const bite=ctx.ecology?.consumeRemains?takeBite(ctx.ecology,car,scavenger.guild,request):request;
 if(!(bite>0))return 0;
 if(!ctx.ecology?.consumeRemains)car.nutrition-=bite;
 scavenger.satiation = Math.min(1, (scavenger.satiation ?? 0.3) + bite);
 scavenger.energy = Math.min(1, scavenger.energy + bite * 0.35);
 scavenger.feedTimer = 0.5;
 return bite;
}

function grazingEffort(ctx,dt,mouths){
 // The first fauna step can precede the first ecosystem tick. Advance
 // one bite against future demand, then wait for the biological clock.
 const hours=ctx.elapsedHours===0&&ctx.time===dt?dt*.08:ctx.elapsedHours??dt*.08;
 return hours/mouths;
}
function grazeDiet(a,ctx,ration,dt){
 const diet=dietFor(a.guild,a.speciesId);
 const mouths=shoreMouths[a.guild]??strandMouths[a.guild]??bedMouths[a.guild];
 // A dense group shares the same local demand even after crossing a sector boundary.
 const present=ctx.bedCounts?.get(a.foodSector)?.[a.guild]??0;
 const effort=mouths?grazingEffort(ctx,dt,Math.max(mouths,present)):undefined;
 for(const key in diet){
  // A live pinfish must actually catch the shrimp. Background meals cover
  // encounters outside the active animal set.
  if(a.guild==='pinfish' && key==='seagrassShrimp')continue;
  graze(a,ctx,key,ration*diet[key],effort);
 }
}

function graze(a, ctx, source, ration, effort) {
 const eco=ctx.ecology;
 const stock=eco?.foodAt?.(source,a.foodSector)??eco?.resources?.[source]??eco?.guilds?.[source]??1;
 if(isResidentFish(a.guild))ration*=feedingCapacity(a.guild,a.guild==='pinfish'?marineOxygen(a,eco):eco?.cycles?.swaleDO??1);
 if(source==='phytoplankton' && isBivalve(a.guild)){
  const oxygen=eco?.foodAt?.('marineOxygen',a.foodSector)??1;
  ration*=filtrationCapacity(oxygen);
 }
 const meal = Math.min(1 - a.satiation, ration * availability(stock));
 if (!(meal > 0) || a.isPlaced) return;
 const site=a.foodSector??a.sectorKey;
 if(effort!==undefined&&site&&eco?.feedLocal){
  a.satiation+=meal*eco.feedLocal(a.guild,source,site,meal*.001,effort,a.speciesId);
  return;
 }
 const available = eco?.transfer?.(source, a.guild, meal * .001, a.guild==='baitfish'?baitYield:isShoreCrab(a.guild)?shoreYield:isResidentFish(a.guild)?fishYield:isMollusk(a.guild)?molluskYield:a.guild==='seagrassShrimp'?shrimpYield:a.guild==='swimmingCrabs'?swimmerYield:a.guild==='moleCrabs'?moleYield:a.guild==='beachHoppers'?hopperYield:isHunter(a.guild)?hunterYield:.28, undefined, a.foodSector) ?? 1;
 a.satiation += meal * available;
}

// Blades screen prey near the bed during both search and the final strike.
export function preyExposure(prey,ecology,hunter){
 if(prey.arrow){
  const b=prey.arrow.support;
  if(!b)return 1;
  // Alignment shortens the silhouette across a blade. Losing the grip
  // or the canopy restores an unobstructed strike.
  const cover=prey.bedCanopy??ecology?.canopyAt?.(prey.foodSector,prey.bedY)??.15;
  const aligned=Math.abs(Math.cos(prey.pitch)*Math.cos(b.pitch)*Math.cos(prey.yaw-b.yaw)+Math.sin(prey.pitch)*Math.sin(b.pitch));
  return 1-(1-shrimpCover(cover,hunter))*prey.arrow.grip*aligned;
 }
 if(prey.raftShade>0&&prey.y-prey.bedY>=.18)return bedExposure(prey.raftShade)**2;
 if(prey.speciesId===bayHermit.id&&prey.y-prey.bedY<.18)return bedExposure(prey.bedCanopy??ecology?.canopyAt?.(prey.foodSector,prey.bedY)??1);
 if(!(prey.y-prey.bedY<.18) || (prey.guild!=='bayScallops' && prey.guild!=='pinfish' && prey.guild!=='seagrassShrimp' && prey.guild!=='swimmingCrabs'))return 1;
 const grass=prey.bedCanopy??ecology?.canopyAt?.(prey.foodSector,prey.bedY)??ecology?.foodAt?.('seagrassHealth',prey.foodSector)??1;
 if(prey.guild==='bayScallops')return bedExposure(grass);
 if(prey.guild==='pinfish'){
  const exposure=bedExposure(grass);
  return prey.lifeStage==='juvenile'?exposure*exposure:exposure;
 }
 if(prey.guild==='swimmingCrabs'){
  const stock=ecology?.foodAt?.(prey.guild,prey.foodSector)??ecology?.guilds?.swimmingCrabs??1;
  // Juvenile blue crabs use blade cover. Speckled crabs bury in surf sand.
  const cover=Math.max(0,Math.min(1,(grass-.15)/.85));
  if(prey.speciesId==='blue-crab')return swimmerExposure(stock,grass)*(1-cover*(prey.lifeStage==='juvenile'?.65:.32));
  if(prey.speciesId==='speckled-crab')return swimmerExposure(stock,.15)*(prey.state==='hiding'?.55:1);
  return swimmerExposure(stock,grass);
 }
 // The live predator has already located an individual. Only the blades
 // between it and the shrimp affect the final strike.
 return shrimpCover(grass,hunter);
}

// A blue crab can probe a settled shell with its walking legs. Blend from
// blade-screened detection to direct contact as the near edge of the shell
// enters the sweep. An escaping scallop loses that advantage.
const crabReach=.22;
function shellExposure(hunter,shell,ecology,d2){
 const exposure=preyExposure(shell,ecology);
 if(hunter.speciesId!=='blue-crab'||shell.jetTimer>0||shell.state==='jet-swimming')return exposure;
 const radius=.5*shell.width*(shell.sizeScale??1);
 if(!(radius>0 && shell.y-shell.bedY<=2*radius))return exposure;
 const contact=clamp((strikeRadius(hunter,shell,crabReach)+radius-Math.sqrt(d2))/radius,0,1);
 return exposure+(1-exposure)*contact;
}

// Intercept mobile shrimp above the bed instead of probing along the bottom.
function crabSearchDistance2(crab,prey){
 const rise=prey.guild==='seagrassShrimp'?prey.y-(crab.bedY??crab.y):0;
 return (crab.x-prey.x)**2+(crab.z-prey.z)**2+rise*rise;
}

const beetleActivityFloor=.22;
// Each active hunter represents one of the reference mouths in a stretch.
const duneMouths={racerunners:2,tigerBeetles:5};

// The last few centimetres of wet bank are within claw reach. Horizontal
// proximity alone would allow a swimming crab to catch prey above a ledge.
function canReachFlat(a,p,ctx){
 if(fishers[a.guild])return bladeContact(a,p,ctx);
 if(tidalHunters[a.guild])return inWadingRange(a,p,ctx);
 if(a.guild==='swimmingCrabs' && (p.guild==='bayScallops'||p.guild==='seagrassShrimp') &&
    Math.abs(a.y-p.y)>strikeRadius(a,p,crabReach))return false;
 if(a.guild==='ghostCrabs' && (p.guild==='kelpFlies'||p.guild==='sandGnats')){
  const bed=ctx.land?.height?.(p.x,p.z)??p.bedY??p.y;
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  if(water>bed+.025 || p.y<bed || p.y>bed+.14)return false;
 }
 if(a.guild==='racerunners' && (isFlier(p.guild)||p.kind)){
  const bed=p.bed??ctx.land?.height?.(p.x,p.z)??p.bedY??p.y;
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  // Compare prey height with a lizard standing at the target, so a
  // climbable slope does not put the entire uphill patch out of reach.
  const scale=a.sizeScale??1;
  const stance=Math.max(.01,(a.height??.017)*scale*.68);
  if(water>bed+.005 || p.y<bed || p.y>bed+stance+.12*scale)return false;
 }
 // Check the swash at the target before its own AI has had a turn to flee.
 if(a.guild==='tigerBeetles' && ctx.ecology?.insects?.[p.kind]){
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  if(water>p.bed+.003 || Math.abs(a.y-p.y)>.075)return false;
 }
 if(p.guild==='tigerBeetles'||(a.guild==='tigerBeetles' && isFlier(p.guild))){
  const bed=ctx.land?.height?.(p.x,p.z)??p.bedY??p.y;
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  if(water>bed+.003)return false;
  if(isFlier(p.guild) && (p.y<bed || p.y>bed+.041))return false;
 }
 if(p.guild==='beachHoppers'){
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  // A jumping animal's centre is not the sand surface. Newly encountered
  // hoppers may not have a cached support sample yet.
  const bed=p.bedY??ctx.land?.height?.(p.x,p.z)??p.y;
  return hopperAccessible(a,p,water-bed);
 }
 // The wave at the prey can differ from the water under the hunter.
 // Use the same reach test during pursuit and again at contact.
 if(p.guild==='moleCrabs'||p.guild==='coquinaClams'||p.guild==='hermitCrabs'||p.guild==='ghostCrabs'){
  if(p.guild==='coquinaClams'){
   // Shell crown relative to the sand, using the same centre as aiCoquinaClam.
   // Estimated extra reach in metres for probing bills, claws and excavation.
   const cover=(p.burrowDepth??0)-1.15*(p.height||.008)*(p.sizeScale??1);
   const reach=a.guild==='rays'?.03:a.guild==='oystercatchers'?.026:a.guild==='shorebirds'?.011:
    a.guild==='swimmingCrabs'?.007:a.guild==='laughingGulls'?.004:0;
   if(cover>reach)return false;
  }
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??ctx.seaLevel;
  // A wave or a player can move prey before it has updated its cached bed.
  const bed=ctx.land?.height?.(p.x,p.z)??p.bedY??p.y;
  if(!Number.isFinite(water) || !Number.isFinite(bed))return true;
  const depth=water-bed;
  if(a.guild==='rays')return depth>=Math.max(.04,(a.width??0)*.12);
  if(a.guild==='oystercatchers')return depth<=.14;
  if(a.guild==='shorebirds')return depth<=.016;
  if(a.guild==='ghostCrabs')return depth<=.025;
  if(a.guild==='laughingGulls')return depth<=.09;
  if(a.guild==='swimmingCrabs')return depth>=-.025;
  if(a.guild==='redDrum'||a.guild==='surfFish')return water>=Math.max(bed,p.y??bed);
 }
 if(a.guild!=='swimmingCrabs' || (p.guild!=='fiddlerCrabs' && p.guild!=='marshPeriwinkles'))return true;
 const datum=ctx.seaLevel??ctx.ecology?.tide?.effectiveDatumM??0;
 const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,p.x,p.z)??datum;
 if(p.guild==='marshPeriwinkles'&&a.speciesId==='speckled-crab')return false;
 // Either kind of climber can get above the reach of a swimming crab.
 if((p.stem||p.forageStem||p.guild==='marshPeriwinkles')&&(p.y??water)>water+.025)return false;
 return (p.bedY??p.y??water)<=water+.025 && Math.abs((p.y??water)-(a.y??water))<.14;
}

function flightFloor(ctx,x,z){
 return Math.max(ctx.land?.height(x,z)??-Infinity,ctx.waterHeightAtFn?.(ctx.sea,ctx.land,x,z)??ctx.seaLevel??-Infinity);
}

export function consumePrey(predator, prey, energyGain, ctx) {
 const {ecology,time=0,bioHours=0}=ctx;
 if (!prey || predator.isPlaced || ctx.paused || time<(predator.digestUntil??0) ||
     !canHunt(predator,prey,ecology) || !canReachFlat(predator,prey,ctx) || ((prey.visibility??1)<=.05 && !probingHopper(predator,prey))) return false;
 // Use the solved bill when available. The body-radius approximation
 // cannot account for a neck unfolding beyond the torso.
 const bill=predator.bipedRig?.motion;
 if(bill){
  const requested=predator.bipedRig.intent;
  const pose=requested?{...predator,...requested}:predator;
  const {eye,tip,radius}=billLandmarks(pose);
  if(obscured(ctx.land,eye,prey.x,prey.y,prey.z))return false;
  const reach=radius+.5*(prey.width??prey.height??.2*prey.len)*(prey.sizeScale??1);
  if(!fishers[predator.guild]&&Math.hypot(tip.x-prey.x,tip.y-prey.y,tip.z-prey.z)>reach){
   if(requested&&!requested.quarry)requested.quarry={x:prey.x,y:prey.y,z:prey.z};
   return false;
  }
 }
 if(predator.stride?.biped==='skipper'){
  const lip=feedingContact(predator,prey);
  if(!lip||obscured(ctx.land,lip,prey.x,prey.y,prey.z))return false;
 }else if(predator.kind==='eastern-pondhawk'){
  if(!basketContact(predator,prey))return false;
 }else if(!bill&&!hasChelae(predator)&&Math.hypot(predator.x-prey.x,predator.z-prey.z,prey.y-predator.y)>strikeRadius(predator,prey,Infinity))return false;
 if(prey.refuge?.gap!=null&&!ctx.shelters?.canReach(predator,prey,true))return false;
 if(predator.guild==='racerunners'){
  if((predator.activity??1)<racerunnerActivityFloor || predator.state==='sheltered' ||
     predator.state==='wind-sheltering'||predator.state==='sprinting-cover'||predator.state==='basking')return false;
  const scale=predator.sizeScale??1;
  if(Math.hypot(predator.x-prey.x,predator.z-prey.z)>.25*scale ||
     Math.abs(predator.y-prey.y)>.12*scale)return false;
 }
 if(predator.guild==='tigerBeetles'){
  if(predator.airborne || predator.state==='resting'||predator.state==='wind-sheltering'||
     predator.state==='re-acquiring'||(predator.activity??1)<beetleActivityFloor)return false;
  if(Math.hypot(predator.x-prey.x,predator.z-prey.z)>.15 ||
     (isFlier(prey.guild) && Math.abs(predator.y-prey.y)>.035))return false;
 }
 if(predator.guild==='ghostCrabs' && (prey.guild==='kelpFlies'||prey.guild==='sandGnats') &&
    (Math.hypot(predator.x-prey.x,predator.z-prey.z)>.26||Math.abs(predator.y-prey.y)>.12))return false;
 if(prey.guild==='ghostCrabs' && (Math.hypot(predator.x-prey.x,predator.z-prey.z)>.55 ||
    Math.abs(predator.y-prey.y)>.35))return false;
 if(prey.guild==='beachHoppers' && !hopperContact(predator,prey))return false;
 if(prey.guild==='hermitCrabs'){
  const reach=predator.guild==='swimmingCrabs'?.22:predator.guild==='surfFish'?.25:.55;
  const exposed=1-shellProtection(prey);
  if(!exposed)return false;
  if(Math.hypot(predator.x-prey.x,predator.y-prey.y,predator.z-prey.z)>reach*Math.sqrt(exposed))return false;
 }
 if(prey.guild==='tigerBeetles' && (predator.guild==='racerunners'||predator.guild==='ghostCrabs')){
  if((prey.activity??1)<beetleActivityFloor || (predator.guild==='racerunners' && (predator.activity??1)<racerunnerActivityFloor))return false;
  const reach=predator.guild==='racerunners'?.25:.26;
  if(Math.hypot(predator.x-prey.x,predator.z-prey.z)>reach || Math.abs(predator.y-prey.y)>.12)return false;
 }
 if(predator.guild==='dragonlets'){
  if(predator.airborne===false || (predator.state && predator.state!=='hawking') || prey.airborne===false ||
     Math.hypot(predator.x-prey.x,predator.y-prey.y,predator.z-prey.z)>.16 ||
     prey.y<=flightFloor(ctx,prey.x,prey.z) || predator.y<=flightFloor(ctx,predator.x,predator.z))return false;
 }
 if(prey.guild==='pinfish' && hunterProfiles[predator.speciesId] && prey.y-prey.bedY<.18){
  const reach=.04+predator.len*(predator.sizeScale??1)*.38;
  if(Math.hypot(predator.x-prey.x,predator.y-prey.y,predator.z-prey.z)>reach*Math.sqrt(preyExposure(prey,ecology)))return false;
 }
 if(predator.guild==='coastalSharks' && Math.abs(predator.y-prey.y)>=.18)return false;
 // An encounter area scales with the square of the strike radius.
 const route=gulfPassages[predator.guild],bottom=route&&bottomFood(ecology,route);
 if(route?.ambush||route?.pursuit){
  const {eye,lip,radius}=fishHead(predator);
  const edge=.5*(prey.width??prey.height??0)*(prey.sizeScale??1);
  if(Math.hypot(lip.x-prey.x,lip.y-prey.y,lip.z-prey.z)>radius+edge||
     obscured(ctx.land,eye,prey.x,prey.y,prey.z))return false;
 }
 if(route?.probing&&!probeTarget(predator,prey,route.probing,ctx)?.contact)return false;
 if(bottom&&Math.abs(predator.y-prey.y)>=.22)return false;
 if(prey.guild==='bayScallops'||(bottom&&!route.probing&&prey.guild===bottom.prey)){
  const reach=predator.guild==='rays'?.36:predator.guild==='swimmingCrabs'?crabReach:predator.size??.46;
  const d2=(predator.x-prey.x)**2+(predator.z-prey.z)**2;
  if(d2>reach*reach*shellExposure(predator,prey,ecology,d2))return false;
  const water=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,prey.x,prey.z)??ctx.seaLevel;
  if(water<=prey.y)return false;
 }
 if(prey.guild==='swimmingCrabs' && prey.y-prey.bedY<.18){
  const reach=predator.guild==='rays'?.36:.48;
  if(Math.hypot(predator.x-prey.x,predator.z-prey.z)>reach*Math.sqrt(preyExposure(prey,ecology)))return false;
 }
 // A wader's view through vegetation limits detection before the strike.
 // Its physical bill contact above already measures the reach of the neck.
 if(!bill&&prey.guild==='seagrassShrimp' && prey.y-prey.bedY<.18){
  const reach=predator.guild==='pinfish'?.24:.32;
  if(Math.hypot(predator.x-prey.x,predator.z-prey.z)>reach*preyExposure(prey,ecology,predator.guild))return false;
 }
 const insect=ecology?.insects?.[prey.kind];
 const stage=insect ? (prey.adult?'adults':'nymphs') : youngStage(ecology,prey);
 if(insect)energyGain*=insectMass[stage]/insectMass.adults;
 else if(stage)energyGain*=(fishLength(prey)/.065)**3;
 // A probe samples a quarter-hour share of the flock's feeding.
 // Ghost crabs make larger strikes against their hourly ration.
 const effort=predator.guild==='shorebirds'?.25/strandMouths.shorebirds
  :predator.guild==='ghostCrabs'?1/strandMouths.ghostCrabs
  :predator.guild==='swimmingCrabs'?.25/bedMouths.swimmingCrabs
  :isDuneHunter(predator.guild) && !insect ? 1/duneMouths[predator.guild]
  :bedMeal(predator.guild,prey.guild)?.1:undefined;
 const fraction=ecology?.recordPredation?.(predator.guild,insect?prey.kind:prey.guild,energyGain,stage,prey.foodSector??prey.sectorKey??predator.foodSector,effort,
  prey.guild==='swimmingCrabs'?prey.speciesId:predator.speciesId)??1;
 if(!(fraction>0))return false;
 energyGain*=fraction;
 if(insect){
  prey.present=false;
  prey.vacantUntil=bioHours+6+12*prey.rank;
 }
 finishCapture(predator,prey,energyGain,time);
 return true;
}

function stepPhysiology(a, dt, ctx, isPlaced, exposure) {
 if (!(dt > 0) || a.alive === false) return;
 const sp=a.speciesId;
 packReserves(a,dt,ctx,exposure,reserveRow);
 const fromWorker=ctx.wildlife?.readReserves(a,reserveRow,rates);
 if(!fromWorker)reserveRates(reserveRow,0,rates,0);
 advanceReserves(reserveRow,rates,localReserves);
 if(a.raidFood)digestRaidFood(a,reserveRow,localReserves);
 a.energy=localReserves[0];
 if(!reserveRow[13])a.satiation=localReserves[1];
 // Active locomotion charges the fast reserve once, from actual exertion.
 if(!a.releaseAlarm)a.stamina=localReserves[2];
 if(!isPlaced && (a.state==='incubating'||a.state==='brood-guard'||a.state==='nest-defense') && activeNest(a.brood)){
  const cost=Math.min(a.energy,dt*(a.state==='nest-defense'?.003:a.state==='incubating'?.00065:.0009));
  if(a.raidFood)spendRaidFood(a,cost,'care');
  a.energy-=cost;
  if(ctx.ecology?.energyFlow)ctx.ecology.energyFlow.careCost+=cost;
 }
 if (isPlaced) a.energy = Math.max(0.08, a.energy);

 a.fatigue = clamp(1 - a.stamina, 0, 1);
 a.hunger = clamp(1 - (0.65 * a.energy + 0.35 * (a.satiation ?? 0)), 0, 1);
 a._calcHunger = a.hunger;

 // Ontogenetic growth (juvenile -> adult) & bounded energetic reproduction
 if (ctx.elapsedHours === undefined) a.age = (a.age || 0) + dt / 3600;
 // Standalone fauna previews can run before the ecology clock starts.
 // Once running, only the shared clock advances live and archived juveniles.
 const timedLizard=a.guild==='racerunners' && (ctx.elapsedHours>0 || ctx.ecology?.ecoHours>0);
 const nurseryResident=timedLizard||a.arrow||a.guild==='rays'||a.guild==='baitfish'||a.guild==='pinfish'||a.guild==='sheepsheadMinnows'||a.guild==='marshPeriwinkles'||a.guild==='hermitCrabs'||a.guild==='fiddlerCrabs'||a.guild==='swimmingCrabs'||!!hunterProfiles[a.speciesId]||a.speciesId==='bonnethead-shark'||a.speciesId==='pompano';
 if (a.crabStage==null && !a.bedAnimal && !a.natalSite && !nurseryResident && a.lifeStage === 'juvenile' && a.energy > 0.50) {
  a.growth = clamp((a.growth ?? 0.6) + dt * 0.022 * (a.energy - 0.35), 0.2, 1.0);
  a.sizeScale = 0.60 + 0.40 * a.growth;
  if (a.growth >= 0.995) {
   a.lifeStage = 'adult';
   a.growth = 1.0;
   a.sizeScale = 1.0;
  }
 }
 if (!isPlaced && !a.bedAnimal && !a.arrow && !isDuneHunter(a.guild) && !hunterProfiles[a.speciesId] && a.guild!=='pinfish' && a.guild!=='marshPeriwinkles' && (a.guild!=='hermitCrabs'||!ctx.smallBedWildlife&&!ctx.ecology) && a.guild!=='fiddlerCrabs' && a.guild!=='swimmingCrabs' && a.guild!=='moleCrabs' && a.guild!=='coquinaClams' && a.guild!=='bayScallops' && !isFlier(a.guild) && !calendarManaged(a.speciesId) && a.lifeStage === 'adult' && a.energy > 0.80 && (a.satiation ?? 0) > 0.42 && a.stamina > 0.48) {
  a.reproEnergy = (a.reproEnergy || 0) + dt * 0.065;
  if (a.reproEnergy >= 1.0 && ctx.onBirth) {
   a.reproEnergy = 0;
   if(ctx.onBirth(a)!==false)spendReserve(a,.28,ctx.ecology);
  }
 }
 if (!isPlaced && (a.energy <= 0.0005 || a.age >= (a.maxAge || 900))) {
  a.alive = false;
  a.visibility = 0;
  a.deathCause = a.energy <= 0.0005 ? 'starvation' : 'senescence';
  ctx.onDeath?.(a, a.deathCause);
 }
}

function advanceSidewaysYaw(currentYaw, vx, vz, dt = 0) {
 const mag = Math.hypot(vx, vz);
 if (mag < 1e-4) return currentYaw;
 const moveAng = Math.atan2(vz, vx);
 // Crabs run sideways with either left (+PI/2) or right (-PI/2) leading: choose closest side to avoid sudden 180 flip!
 const candA = moveAng - Math.PI * 0.5;
 const candB = moveAng + Math.PI * 0.5;
 const errA = Math.abs(wrapAngle(candA - currentYaw));
 const errB = Math.abs(wrapAngle(candB - currentYaw));
 const tgt = errA <= errB ? candA : candB;
 if (dt > 0) return wrapAngle(currentYaw + clamp(wrapAngle(tgt - currentYaw), -9.5 * dt, 9.5 * dt));
 return tgt;
}

// A returning adult can locate a hungry chick that has walked away from the scrape.
// An attending bird steers into the wind to maintain a ground track.
// Keep airspeed separate from the wind-displaced speed of the last frame.
function familyApproach(a,dx,dz,dist,dt,wind,cruise){
 const drift=.2*Math.min(1,dist/3),wx=wind.wx*drift,wz=wind.wz*drift;
 const scale=Math.min(cruise/dist,1.55);
 const x=dx*scale-wx,z=dz*scale-wz,heading=Math.atan2(z,x);
 const alignment=Math.max(.24,Math.cos(heading-a.yaw));
 a.speed=a.state==='landing'?(a.approachSpeed??a.speed):Math.min(cruise,a.speed||0);
 smoothSteer(a,heading,dt,{maxYawRate:3,yawAccel:6,targetSpeed:alignment*Math.min(cruise*1.3,Math.hypot(x,z)),
  speedRate:5,rollGain:.2,maxRoll:.38,kp:3});
 a.approachSpeed=a.speed;
 a.vx=Math.cos(a.yaw)*a.speed+wx;a.vz=Math.sin(a.yaw)*a.speed+wz;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 a.speed=Math.hypot(a.vx,a.vz);
}

function chickToProvision(adult) {
 if(adult.brood?.care&&adult.guild==='royalTerns'&&!(adult.billMeal>0))return;
 if(adult.brood?.phase!=='young'||(!(adult.billMeal>0) && adult.satiation<.38))return;
 return adult.brood.children?.find(chick=>chick.alive!==false&&!chick.carried&&
  (chick.hatchProgress??1)>=1&&(chick.satiation<.42||chick.state==='begging')&&
  Math.hypot(chick.x-adult.brood.x,chick.z-adult.brood.z)<(adult.brood.care?(adult.guild==='royalTerns'?36:9):3.5));
}

const _aiState = {
 idNum: 0,
 prevYaw: 0,
 bedRaw: 0,
 upwindYaw: 0,
 ecoTide: null,
 waterClarity: 0.85,
 swaleDO: 0.96,
 duneStab: 1.0,
 rainInt: 0,
};

function investigateGrain(a,ctx){
 if((a.fear||0)>.30||a.panicTimer>0||!ctx.movingGrainNear)return null;
 const time=ctx.time;
 if(time>=(a.nextGrainCheck??0)){
  a.nextGrainCheck=time+.24+.10*(a.rank??.5);
  const g=ctx.movingGrainNear(a,ctx.land,ctx.sea,time);
  if(g)notice(a,g.id,'rolling grain',g.x,g.y,g.z,.54+Math.min(.18,g.speed*.15),time,.85);
 }
 const f=a.attention;
 return f?.kind==='rolling grain'&&time<f.until?f:null;
}


// ---------------- MOLE CRAB (Emerita talpoida) ----------------
function aiMoleCrab(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, prevYaw} = s;
 const localW = _localW;
 const localGhostCrabs = ctx.nearList ? ctx.nearList('ghostCrabs', a) : ctx.ghostCrabs;
 const seaShift = -seaLevel * 7.2 - localW.surfChop * 1.4;
 const sense = stimuli ? stimuli.senseThreat(a, localGhostCrabs, seaLevel) : _senseEmpty;
 let flowSurf = 0;
 if (sea?.flow) {
  const sf = sea.flow(a.x, a.z);
  flowSurf = (sf.x * INLAND_DIR_X + sf.z * INLAND_DIR_Z) * 0.55;
 }
 const waveSurge = Math.sin(time * 0.85 + (a.homeAlong || 0) * 0.16) * (1.35 + 0.35 * localW.surfChop) + flowSurf;
 const targetD = isPlaced ? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) + waveSurge * 0.35 : (seaShift + (a.dOffset || 0) * 0.55 + waveSurge);
 const homeAlong = a.homeAlong ?? alongWorldFn(land, a.x, a.z);
 const [tx, tz] = worldAtShoreFn(land, targetD, homeAlong + Math.sin(time * 0.22 + idNum) * 0.7);
 const planted=siteFor(a,ctx)?.earth&&a.burrowDepth>0&&Math.abs(waveSurge)<=1.05;
 const nextX = planted?a.x:lerp(a.x, tx, Math.min(1, dt * 1.8));
 const nextZ = planted?a.z:lerp(a.z, tz, Math.min(1, dt * 1.8));
 a.vx = (nextX - a.x) / Math.max(1e-3, dt);
 a.vz = (nextZ - a.z) / Math.max(1e-3, dt);
 a.x = nextX;
 a.z = nextZ;
 a.speed = Math.hypot(a.vx, a.vz);

 const bed = cachedLandHeight(a, land);
 a.bedY = bed;
 const waterY = waterHeightAtFn(sea, land, a.x, a.z);
 const inWash = waterY > bed - 0.04;
 if (sense.threat > 0.28) a.fear = Math.min(1, Math.max(a.fear, sense.threat * 0.95));

 if (a.fear > 0.32 || sense.nearDist < 1.3) {
  a.state = 'burrowing';
  a.stateLabel = 'burrowing into wet sand';
  a.burrowDepth = lerp(a.burrowDepth || 0, (a.height || 0.015) * 0.92, Math.min(1, dt * 5.2));
 } else if (Math.abs(waveSurge) > 1.05 && inWash) {
  a.state = 'swash-riding';
  a.stateLabel = 'surfing swash wave';
  a.burrowDepth = 0;
 } else {
  a.state = 'filter-feeding';
  a.stateLabel = 'filter-feeding in backwash';
  a.burrowDepth = lerp(a.burrowDepth || 0, (a.height || 0.015) * 0.40, Math.min(1, dt * 3.0));
  if (inWash) grazeDiet(a, ctx, dt * 0.045,dt);
 }
 a.burrowDepth=bodyStroke(a,ctx,a.burrowDepth,dt,(a.height||.015)*(a.state==='burrowing'?.92:.40));
 const burFrac = clamp((a.burrowDepth || 0) / Math.max(0.004, a.height || 0.015), 0, 1);
 const tgtPitch = a.state === 'burrowing' ? 0.58 : a.state === 'filter-feeding' ? 0.28 : -0.06;
 a.pitch = lerp(a.pitch || 0, tgtPitch, Math.min(1, dt * 6));
 const scale=a.sizeScale??1, height=(a.height||.015)*scale;
 if(a.state==='swash-riding'){
  const radius=.5*scale*Math.max(a.len||.02,a.width||.02);
  a.y=cachedGroundSupport(a,land,radius,.0005)+.5*Math.hypot(height*Math.cos(a.pitch),scale*(a.len||.02)*Math.sin(a.pitch));
 }else a.y=bed+height*.48-(siteFor(a,ctx)?.earth?a.burrowDepth:height*.42*burFrac);
 a.yaw = Math.atan2(-INLAND_DIR_Z, -INLAND_DIR_X) + Math.sin(a.phase * 0.2) * 0.2;
 a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- BEACH HOPPER (Americorchestia megalophthalma) ----------------
function aiBeachHopper(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel, alongWorldFn, wrackDAt, carcasses} = ctx;
 const {idNum, prevYaw} = s;
 const localW = _localW;
 const localGhostCrabs = ctx.nearList ? ctx.nearList('ghostCrabs', a) : ctx.ghostCrabs;
  const water=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel;
  const flooded=!isPlaced && water>s.bedRaw+.004;
  const airborne=a.airY>0 || a.vy>0;
  // After an evasive landing, dig where stranded wrack provides cover.
  // Blowing sand also drives sheltering. A swash front flushes the refuge.
  const hiding=!isPlaced && !airborne && !flooded && (a.coverTime>0 ||
   ((a.state==='cryptic-freeze' || localW.saltation>.55) && (ecology?.foodAt?.('wrack',a.foodSector??a.sectorKey)??0)>.08));
  if(hiding){
   const height=(a.height||.008)*(a.sizeScale??1);
   const depth=Math.min(1.3*height+.004+.015*(a.rank??.5),(a.burrowDepth??0)+dt*.042);
   const remaining=a.coverTime>0?a.coverTime-dt:1.2+2.4*(a.rank??.5);
   a.bedY=s.bedRaw;
   a.alertTimer=0;
   const cut=bodyStroke(a,ctx,depth,dt,1.3*height+.004+.015*(a.rank??.5));
   shelterHopper(a,cut,Math.max(0,remaining));
   if(siteFor(a,ctx)?.earth&&cut<height){
    a.state='burrowing';a.stateLabel='digging beneath wrack';
    a.visibility=1-cut/height;
   }
   return;
  }
  if(a.state==='burrowed'||a.state==='burrowing')a.visibility=1;
  a.burrowDepth=0; a.coverTime=0;
  if (airborne) {
   a.vx += localW.wx * 0.28 * dt;
   a.vz += localW.wz * 0.28 * dt;
   a.x += a.vx * dt;
   a.z += a.vz * dt;
   a.airY += a.vy * dt;
   a.vy -= 9.81 * dt;
   a.speed = Math.hypot(a.vx, a.vz);
   a.airPitch = clamp(Math.atan2(a.vy, Math.max(0.25, a.speed)) * 0.72, -0.78, 0.78);
   a.pitch = a.airPitch;
   if (a.airY <= 0) {
    a.airY = 0; a.vy = 0; a.vx = 0; a.vz = 0; a.speed = 0; a.airPitch = 0; a.pitch = 0;
    a.state = a.fear > 0.3 ? 'cryptic-freeze' : 'scuttling';
    a.stateLabel = a.fear > 0.3 ? 'cryptic motionless landing' : 'scuttling wrack';
    a.alertTimer = a.fear > 0.3 ? 0.55 : 0;
    a.jumpCooldown = lerp(0.9, 3.4, detHash(idNum * 17 + Math.floor(time * 2)));
   }
  } else if (flooded) {
   a.alertTimer=0;
   a.vx=INLAND_DIR_X*.98; a.vz=INLAND_DIR_Z*.98; a.vy=1.65;
   a.yaw=Math.atan2(a.vz,a.vx);
   a.state='leaping'; a.stateLabel='escaping advancing swash';
  } else if (a.alertTimer > 0) {
   a.airPitch = 0; a.pitch = 0;
   a.alertTimer = Math.max(0, a.alertTimer - dt);
   a.vx = 0; a.vz = 0; a.speed = 0;
  } else {
   a.airPitch = 0; a.pitch = 0;
   a.jumpCooldown -= dt * (0.6 + (a.activity ?? 1) + a.hunger * 0.35);
   const sense = stimuli ? stimuli.senseThreat(a, localGhostCrabs, seaLevel) : _senseEmpty;
   let spooked = sense.threat > 0.32 || sense.nearDist < 1.25;
   if (!spooked && localGhostCrabs?.length) {
    let tx = sense.threatX, tz = sense.threatZ;
    for (let i = 0; i < localGhostCrabs.length; i++) {
     const gc = localGhostCrabs[i];
     if (gc.alive === false) continue;
     const dx = a.x - gc.x, dz = a.z - gc.z;
     if (dx * dx + dz * dz < 1.25 * 1.25) { spooked = true; tx = gc.x; tz = gc.z; break; }
    }
    if (spooked) { a._hxThreatX = tx; a._hxThreatZ = tz; }
   } else if (spooked) {
    a._hxThreatX = sense.threatX; a._hxThreatZ = sense.threatZ;
   }
   if (spooked || (a.jumpCooldown <= 0 && localW.saltation < 0.65)) {
    if (spooked) {
     a.fear = Math.min(1, Math.max(a.fear, 0.85));
     const dx = a.x - (a._hxThreatX ?? sense.threatX), dz = a.z - (a._hxThreatZ ?? sense.threatZ);
     const dist = Math.hypot(dx, dz);
     const ang = dist > 1e-4 ? Math.atan2(dz, dx) : a.yaw;
     a.vx = Math.cos(ang) * 1.05;
     a.vz = Math.sin(ang) * 1.05;
    } else {
     const ang = a.yaw + Math.sin(time * 2.1 + idNum) * 1.35;
     const hSpd = 0.45 + 0.4 * detHash(idNum * 29 + Math.floor(time));
     a.vx = Math.cos(ang) * hSpd;
     a.vz = Math.sin(ang) * hSpd;
    }
    a.vy = spooked ? 1.85 : lerp(1.15, 1.65, detHash(idNum * 19 + 3));
    a.yaw = Math.atan2(a.vz, a.vx);
    a.speed = Math.hypot(a.vx, a.vz);
    a.state = 'leaping';
    a.stateLabel = spooked ? 'evasive amphipod leap' : 'hopping across wrack';
   } else {
    a.patchTime += dt;
    if (a.patchRichness < 0.25 || a.patchTime > 5.5) {
     a.patchRichness = 0.85; a.patchTime = 0; a.yaw += 1.4;
    }
    const wrackTgt = isPlaced ? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) : wrackDAt(land, alongWorldFn(land, a.x, a.z), seaLevel);
    const dErr = clamp(wrackTgt + ((a.homeD ?? wrackTgt) - wrackTgt) * 0.5 - land.shoreDistance(a.x, a.z), -2, 2);
    const scuttle = (localW.saltation > 0.55 ? 0.04 : 0.085) * (a.activity ?? 1) * (0.7 + 0.6 * a.hunger);
    const lee = localW.saltation > 0.35 ? leewardShelterGradient(land, a.x, a.z, 3.0, a) : {gx: 0, gz: 0};
    a.yaw += Math.sin(a.phase * 0.7 + idNum) * 1.5 * dt;
    a.vx = Math.cos(a.yaw) * scuttle + INLAND_DIR_X * dErr * 0.14 + lee.gx * localW.saltation * 0.08;
    a.vz = Math.sin(a.yaw) * scuttle + INLAND_DIR_Z * dErr * 0.14 + lee.gz * localW.saltation * 0.08;
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.speed = Math.hypot(a.vx, a.vz);
    a.state = 'feeding';
    a.stateLabel = localW.saltation > 0.55 ? 'sheltering under sand wrack' : 'grazing wrack biofilm';
    let fed=false;
    for(const car of carcasses??[]){
     if(isPlaced || car.nutrition<=.01 || Math.hypot(car.x-a.x,car.z-a.z)>.06)continue;
     if(scavenge(ctx,a,car,dt)>0){
      a.stateLabel='scavenging stranded remains';
      fed=true;
      break;
     }
    }
    if(!fed)graze(a,ctx,'wrack',dt*.055,grazingEffort(ctx,dt,strandMouths[a.guild]));
   }
  }
  const supH = cachedGroundSupport(a, land, Math.max(0.03, (a.len || 0.018) * (a.sizeScale ?? 1) * 1.4));
  a.bedY = supH;
  a.y = supH + (a.airY || 0) + (a.height || 0.008) * (a.sizeScale ?? 1) * 0.72;
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- GHOST CRAB (Ocypode quadrata) ----------------
function aiGhostCrab(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel, alongWorldFn, wrackDAt, carcasses, predatorsSea} = ctx;
 const {idNum, prevYaw, rainInt, bedRaw} = s;
 const localW = _localW;
 const localHoppers = ctx.nearList ? ctx.nearList('hoppers', a) : ctx.hoppers;
 const localMoleCrabs = ctx.nearList ? ctx.nearList('moleCrabs', a) : ctx.moleCrabs;
 const localDunePrey = ctx.nearList ? ctx.nearList('dunePrey', a) : ctx.dunePrey;
  const bx = isPlaced ? (a.anchorX ?? a.burrowX ?? a.x) : (a.burrowX ?? a.x);
  const bz = isPlaced ? (a.anchorZ ?? a.burrowZ ?? a.z) : (a.burrowZ ?? a.z);
  const distBurrow = Math.hypot(bx - a.x, bz - a.z);

  const rim=Math.max(.012,(a.burrowRadius??.035)*.65);
  const exposed=(x,z)=>(ctx.waterHeightAtFn?.(ctx.sea,land,x,z)??seaLevel??0)<=land.height(x,z)+.025;
  const sense = stimuli ? stimuli.senseThreat(a, predatorsSea, seaLevel) : {threat: 0, looming: 0, nearDist: Infinity};
  if (sense.threat > 0.14) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat));
   a.threatX = sense.threatX;
   a.threatZ = sense.threatZ;
  }

  // A low gull can reach the berm even when the player is far away.
  for(const bird of ctx.nearList?.('birds',a)??ctx.birds??[]){
   if(bird.guild!=='laughingGulls'||bird.alive===false||bird.carried||bird.isPlaced||bird.visibility<=.05)continue;
   const d=Math.hypot(bird.x-a.x,bird.z-a.z);
   if(d>=1.5||Math.abs(bird.y-bedRaw)>.6)continue;
   const threat=1-d*.42;
   if(threat>=a.fear){a.fear=threat;a.threatX=bird.x;a.threatZ=bird.z;}
  }

  const fidThresh = (0.36 + 0.16 * a.hunger) / (1 + 0.04 * Math.min(8, distBurrow));

  if (a.alertStage === 3) {
   a.state = 'burrowed';
   a.stateLabel = localW.saltation > 0.55 ? 'sheltered inside burrow from blowing sand' : 'sheltered in sand burrow';
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.alertTimer -= dt;
   if (a.alertTimer <= 0 && a.fear < 0.20 && a.fatigue < 0.30 && localW.saltation < 0.65 && rainInt<=.52 && exposed(bx,bz)) {
    a.alertStage = 0;
    a.state = 'foraging';
    a.stateLabel = 'emerging from burrow';
   }
  } else if (a.fear > fidThresh && a.alertStage === 0) {
   a.alertStage = 1;
   a.alertTimer = clamp(0.45 + detHash(idNum * 11 + Math.floor(time)) * 0.45, 0.35, 0.9);
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.state = 'vigilant';
   a.stateLabel = 'alert freeze (assessing looming threat)';
  } else if (a.alertStage === 1) {
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.state = 'vigilant';
   a.stateLabel = 'alert freeze (eyestalks raised)';
   if (Number.isFinite(a.threatX) && Number.isFinite(a.threatZ)) {
    const faceThreat = Math.atan2(a.threatZ - a.z, a.threatX - a.x) + Math.sin(time * 2.2 + idNum) * 0.08;
    a.yaw = wrapAngle(a.yaw + clamp(wrapAngle(faceThreat - a.yaw), -3.5 * dt, 3.5 * dt));
   }
   a.alertTimer -= dt;
   if (a.fear > fidThresh * 1.55 || sense.nearDist < 1.35 || (a.alertTimer <= 0 && a.fear > fidThresh * 0.85)) {
    a.alertStage = 2;
   } else if (a.alertTimer <= 0 && a.fear <= fidThresh * 0.75) {
    a.alertStage = 0;
   }
  } else if (a.alertStage === 2) {
   const toBX = bx - a.x, toBZ = bz - a.z;
   const dB = Math.hypot(toBX, toBZ);
   const tx = a.threatX - a.x, tz = a.threatZ - a.z;
   const dT = Math.max(0.05, Math.hypot(tx, tz));
   const pathBlocked = a.fear>.25 && dB > 0.45 && dT < 1.15 && ((toBX * tx + toBZ * tz) / (dB * dT)) > 0.55;

   if (pathBlocked && hasChelae(a) && dT < 0.95) {
    a.state = 'threat-display';
    a.stateLabel = 'defensive meral claw spread';
    a.vx = -(tx / dT) * 0.25; a.vz = -(tz / dT) * 0.25;
    a.yaw = Math.atan2(tz, tx);
   } else if (dB <= rim && !isPlaced) {
    a.alertStage = 3;
    a.state = 'burrowed';
    a.stateLabel = 'retreated down burrow';
    a.vx = 0; a.vz = 0;
    a.alertTimer = 2.0 + detHash(idNum * 23) * 1.8;
   } else if (!isPlaced || dB > 0.18) {
    const sprintSpd = (1.12 - 0.35 * a.fatigue) * (0.75 + 0.35 * (a.activity ?? 1));
    a.vx = lerp(a.vx, (toBX / dB) * sprintSpd, Math.min(1, dt * 8));
    a.vz = lerp(a.vz, (toBZ / dB) * sprintSpd, Math.min(1, dt * 8));
    // Brake at the opening even when a long step could cross it.
    if(!isPlaced && dB<.2){
     const rate=Math.min(sprintSpd/dB,1/Math.max(dt,1e-6));
     a.vx=toBX*rate;a.vz=toBZ*rate;
    }
    a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
    a.state = 'dashing-burrow';
    a.stateLabel = isPlaced ? 'scuttling rapidly away from threat' : 'home-run sprint to burrow';
   } else {
    a.vx = lerp(a.vx, 0, Math.min(1, dt * 8));
    a.vz = lerp(a.vz, 0, Math.min(1, dt * 8));
    if (a.fear < 0.35) a.alertStage = 0;
   }
  } else {
   const windEase = clamp(1 - localW.saltation, 0.25, 1.0);
   const cyberGhost = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: a.patchRichness, windEase}, {wSafe: 2.6, satiatedRest: 0.72, hysteresis: 0.15});
   const airTNow = land.climate?.airTemperature ?? ecology?.airTempC ?? 27;
   const sandTNow = ecology?.sandTempC ?? (airTNow + 3);
   const thermalShelter = !isPlaced && ((sandTNow > 37.5 && airTNow >= 29 && a.energy > 0.45) || (airTNow < 16.5 && a.energy > 0.40));
   const rainShelter = !isPlaced && rainInt > 0.52;
   const wantBurrowRest = !isPlaced && (cyberGhost.activeDrive === 'rest' || localW.saltation > 0.58 || thermalShelter || rainShelter || ((a.activity ?? 1) < 0.55 && a.energy > 0.58));
   a.stateTimer -= dt;
   let best = null, bestD2 = isPlaced ? 36 : 120, bestIsCarcass = false;
   if (dt>0 && !ctx.paused && !isPlaced && !wantBurrowRest && carcasses?.length) {
    for (let i = 0; i < carcasses.length; i++) {
     const c = carcasses[i];
     if (c.nutrition <= 0.01 || c.ttl<=0 || c.portions?.ghostCrabs<=0) continue;
     const d2 = (c.x - a.x) ** 2 + (c.z - a.z) ** 2;
     if (d2 < bestD2 && exposed(c.x,c.z)) { bestD2 = d2; best = c; bestIsCarcass = true; }
    }
   }
   let stranded=null;
   if(dt>0&&!ctx.paused&&!isPlaced&&!wantBurrowRest&&a.hunger>.14&&ecology?.consumeDrifter){
    for(const v of ctx.nearList?.('drifters',a)??[]){
     if(v.state!=='stranded'||v.visibility<=0||v.speciesId!=='portuguese-man-o-war'||!(v.presence>.05))continue;
     const d2=(v.x-a.x)**2+(v.z-a.z)**2;
     if(d2<Math.min(9,bestD2)&&exposed(v.x,v.z)){bestD2=d2;best=stranded=v;bestIsCarcass=false;}
    }
   }
   if (!wantBurrowRest && !best) {
    // Compare distance and local diet share together. Changing the order of
    // the lists alone still selects the closest prey regardless of supply.
    const diet=dietFor('ghostCrabs');
    let bestScore=Infinity;
    for (const list of [localHoppers,localMoleCrabs,localDunePrey]) {
     if (!list?.length) continue;
     for (const p of list) {
      const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
      if(d2 >= (isPlaced ? 36 : 120))continue;
      if (!canReachFlat(a,p,ctx) || p === a || !canHunt(a, p, ecology) || (p.airY || 0) > 0.08) continue;
      const stock=ecology?.foodAt?.(p.guild,p.foodSector??a.foodSector)??1;
      const score=d2/(.1+(diet[p.guild]??0)*availability(stock));
      if(score<bestScore){bestScore=score;bestD2=d2;best=p;}
     }
    }
   }

   const raid=!isPlaced&&!wantBurrowRest&&!bestIsCarcass&&broodTarget(a,ctx,bestD2);
   if(raid){best=raid;stranded=null;}
   if (wantBurrowRest) {
    const dx = bx - a.x, dz = bz - a.z, d = Math.hypot(dx, dz);
    if (d > rim) {
     const spd = localW.saltation > 0.55 ? 0.52 : 0.28;
     a.vx = lerp(a.vx, (dx / d) * spd, Math.min(1, dt * 4));
     a.vz = lerp(a.vz, (dz / d) * spd, Math.min(1, dt * 4));
     a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
     a.state = 'returning';
     a.stateLabel = localW.saltation > 0.55 ? 'retreating to burrow shelter' : 'returning to burrow rim';
    } else if ((localW.saltation > 0.65 || rainShelter) && !isPlaced) {
     a.alertStage = 3; a.alertTimer = 2.4; a.vx = 0; a.vz = 0;
     a.state = 'burrowed'; a.stateLabel = rainShelter ? 'sheltered inside burrow from downpour' : 'sheltered inside burrow from blowing sand';
    } else {
     a.vx = 0; a.vz = 0;
     a.state = 'burrow-watching'; a.stateLabel = 'resting sentinel beside burrow';
    }
   } else if (best && a.hunger > 0.14 && distBurrow < (isPlaced ? 4.5 : 12.5)) {
    notice(a,best.id,'food',best.x,best.y??bedRaw,best.z,.6,time,.8);
    const dx = best.x - a.x, dz = best.z - a.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const reachable=!(stranded||bestIsCarcass) || Math.abs(land.height(best.x,best.z)-bedRaw)<.08;
    if (reachable && withinStrike(a,best,ctx,d < (stranded ? stranded.size+.04 : strikeRadius(a,best,.26)))) {
     if(stranded){
      const amount=ecology?.consumeDrifter?.(stranded,a);
      if(amount>0){
       const bite=Math.min(.35,amount*17500);
       a.satiation=Math.min(1,(a.satiation??0)+bite);
       a.energy=Math.min(1,a.energy+.35*bite);
       a.feedTimer=.8; a.state='feeding'; a.stateLabel='scavenging stranded man o’ war';
      }
     }else if(raid){
      raidBrood(a,raid,ctx);
     } else if (bestIsCarcass) {
      if(scavenge(ctx,a,best,dt)>0){
       a.feedTimer = 0.8; a.state = 'feeding'; a.stateLabel = 'scavenging beach carcass';
      }
     } else if (consumePrey(a, best, 0.36, ctx, 'consumed beach prey')) {
      a.state = 'feeding'; a.stateLabel = `consuming ${best.commonName || 'wrack prey'}`;
     }
     a.vx = lerp(a.vx, 0, Math.min(1, dt * 6));
     a.vz = lerp(a.vz, 0, Math.min(1, dt * 6));
    } else {
     const walkSpd = (d < 1.3 ? 0.24 : 0.44 + 0.18 * a.hunger) * (0.7 + 0.5 * (a.activity ?? 1));
     a.vx = lerp(a.vx, (dx / d) * walkSpd, Math.min(1, dt * 4.5));
     a.vz = lerp(a.vz, (dz / d) * walkSpd, Math.min(1, dt * 4.5));
     a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
     a.state = d < 0.9 ? 'lunging' : 'foraging';
     a.stateLabel = stranded?'approaching stranded man o’ war':raid?'approaching exposed brood':bestIsCarcass ? 'approaching stranded carcass' : (best.guild==='moleCrabs' ? 'stalking swash mole crabs' : 'foraging wrack prey');
    }
   } else {
    if (a.stateTimer <= 0) {
     const ang = detHash(idNum * 37 + Math.floor(time * 0.4)) * Math.PI * 2;
     const rad = isPlaced ? lerp(0.5, 2.2, detHash(idNum * 13 + Math.floor(time))) : lerp(1.0, 3.8, detHash(idNum * 13 + Math.floor(time)));
     a.forageX = bx + Math.cos(ang) * rad;
     a.forageZ = bz + Math.sin(ang) * rad;
     a.stateTimer = lerp(2.8, 5.5, detHash(idNum * 7));
    }
    const dx = (a.forageX ?? bx) - a.x, dz = (a.forageZ ?? bz) - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.22) {
     a.vx = lerp(a.vx, 0, Math.min(1, dt * 5)); a.vz = lerp(a.vz, 0, Math.min(1, dt * 5));
     a.state = 'vigilant'; a.stateLabel = 'alert carapace stance';
    } else {
     const spd = 0.30 * (0.65 + 0.5 * (a.activity ?? 1));
     a.vx = lerp(a.vx, (dx / d) * spd, Math.min(1, dt * 4));
     a.vz = lerp(a.vz, (dz / d) * spd, Math.min(1, dt * 4));
     a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
     a.state = 'foraging'; a.stateLabel = 'patrolling berm patch';
     if (ecology && (ecology.foodAt?.("wrack",a.foodSector)??ecology.resources.wrack) > 0.25 && distBurrow < 8 && Math.abs(land.shoreDistance(a.x, a.z) - wrackDAt(land, alongWorldFn(land, a.x, a.z), seaLevel)) < 2.2) {
      graze(a, ctx, 'wrack', dt * 0.025,grazingEffort(ctx,dt,strandMouths[a.guild]));
     }
    }
   }
  }

  a.x += a.vx * dt; a.z += a.vz * dt;
  const soil=siteFor(a,ctx)?.earth;
  if(soil)a.burrowDepth=!isPlaced&&a.alertStage===3?retreatDepth(a,ctx,dt):0;
  if(!isPlaced && a.alertStage===3){a.x=bx;a.z=bz;}
  a.speed = Math.hypot(a.vx, a.vz);
  const targetBurrow = isPlaced ? 0 : (a.alertStage === 3 ? (a.height || 0.025) * (a.sizeScale??1) * 1.35 : 0);
  if(!soil)a.burrowDepth = (!isPlaced && a.alertStage === 3) ? lerp(a.burrowDepth || 0, targetBurrow, Math.min(1, dt * 6)) : 0;
  const supGh = cachedGroundSupport(a, land, (a.width || 0.04) * (a.sizeScale ?? 1) * 1.25);
  const rawGh = a._gRaw ?? land.height(a.x, a.z);
  a.bedY = (!isPlaced && a.alertStage === 3) ? rawGh : supGh;
  const stance = (!isPlaced && a.alertStage === 3)
   ? (rawGh - a.burrowDepth + (a.height || 0.025) * (a.sizeScale ?? 1) * 0.60)
   : (supGh + (a.height || 0.025) * (a.sizeScale ?? 1) * 0.92);
  a.y = stance + (a.crabRig?.comHeave || 0);
  stepCrabIK(a, dt, land, a.vx, a.vz, a.speed, a.alertStage === 2, a.alertStage, time);
  a.y = stance + (a.crabRig?.comHeave || 0);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- FIDDLER CRAB (Leptuca pugilator) ----------------
// Settle the fast display and gait cycle against the opening tide.
// Past intake belongs to the regional history. Do not bill it again.
export function surveyFiddler(a,land,eco,time,water,marshStand,elapsed){
 const ctx={land,seaLevel:water,time,ecology:eco,marshStand};
 const s={ecoTide:eco.tide,rainInt:0,history:true};
 if(elapsed==null)a.waveTimer=3.4*detHash(a.phase*41);
 // A feeding lap takes about 18 seconds. Cover a lap and at least
 // one more display cycle, or take the sheltered equilibrium directly.
 // A juvenile may have to ascend the entire rooted stem. For a
 // returning grip resume only the time which actually passed.
 const seconds=a.speciesId===climber?Math.min(elapsed??60,60):a.burrowY<=water+.005?1/24:24;
 if(!(seconds>0))return;
 const ticks=Math.ceil(seconds*24),dt=seconds/ticks;
 for(let i=ticks-1;i>=0;i--){
  ctx.time=time-i*dt;
  s.prevYaw=a.yaw;s.bedRaw=land.height(a.x,a.z);
  aiFiddlerCrab(a,dt,ctx,false,s);
  if(a.speciesId===purple||a.speciesId===climber)advanceGaze(a,dt,ctx.time);
 }
}

function aiFiddlerCrab(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel} = ctx;
 const {prevYaw,bedRaw,ecoTide,rainInt}=s;
 const climbing=a.speciesId===climber,cutter=climbing||a.speciesId===purple;
 const traction=cutter||a.speciesId==='gulf-marsh-fiddler';
 const idNum=traction?(a.displayPhase??a.phase)*100:s.idNum;
 const span=traction?a.width*(a.sizeScale??1):0;
 const entry=cutter?.27*span:.02;
 const vx=a.vx,vz=a.vz;
 const localW=s.history?{spd:0}:_localW;
 const localGhostCrabs = ctx.nearList ? ctx.nearList('ghostCrabs', a) : ctx.ghostCrabs;
  const bx = isPlaced ? (a.anchorX ?? a.burrowX ?? a.x) : (a.burrowX ?? a.x);
  const bz = isPlaced ? (a.anchorZ ?? a.burrowZ ?? a.z) : (a.burrowZ ?? a.z);
  const sense = stimuli ? stimuli.senseThreat(a, localGhostCrabs, seaLevel) : {threat: 0, nearDist: Infinity};
  if (sense.threat > 0.16) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.15));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }

  const waterAt=(x,z)=>ctx.waterHeightAtFn?.(ctx.sea,land,x,z)??seaLevel;
  const water=waterAt(a.x,a.z);
  // A blue crab at the advancing waterline can cut off the trip home.
  if (!isPlaced && a.alertStage!==3 && bedRaw-water<.09) {
   const swimmers=ctx.nearList ? ctx.nearList('swimmingCrabs',a) : ctx.swimmingCrabs;
   for (const p of swimmers??[]) {
    if (p.speciesId!=='blue-crab'||p.alive===false||p.isPlaced||p.carried) continue;
    const d=Math.hypot(a.x-p.x,a.z-p.z);
    if (d>.7 || Math.abs(p.y-bedRaw)>.14 || land.height(p.x,p.z)>waterAt(p.x,p.z)+.025) continue;
    const threat=.98-d*.75;
    if (threat>a.fear) {a.fear=threat;a.threatX=p.x;a.threatZ=p.z;}
   }
  }
  const fid = 0.34 + 0.12 * a.hunger;
  const rising=ecoTide?.phaseLabel==='flood';
  const lip=land.height(bx,bz);
  const floodRetreat=!climbing&&!isPlaced && (rainInt>.46 || bedRaw<=water ||
   lip<=waterAt(bx,bz)+(rising?.035:.005) || (rising && ecoTide.effectiveDatumM==null && ecoTide.astroTideM>.14));
  if(floodRetreat && Math.hypot(bx-a.x,bz-a.z)<=entry){
   a.x=bx;a.z=bz;a.alertStage=3;a.alertTimer=.35;
  }
  if(climbing){
   a.alertStage=0;
   const refuge=waterAt(a.forageStem.x,a.forageStem.z)>=land.height(a.forageStem.x,a.forageStem.z)-(rising?.035:.005)||a.fear>fid;
   const step=climbBank(a,dt,ctx,waterAt,refuge);
   if(step==='stepped')return;
   if(!step&&grazeBank(a,ctx,waterAt,s.history))grazeDiet(a,ctx,dt*.061,dt);
  }else if (a.alertStage === 3) {
   a.state = 'burrowed'; a.stateLabel = 'sheltered in swale burrow';
   a.vx = 0; a.vz = 0; a.speed = 0; a.alertTimer -= dt;
   if (!floodRetreat && a.alertTimer <= 0 && a.fear < 0.18) a.alertStage = 0;
  } else if (a.fear > fid && a.alertStage === 0) {
   a.alertStage = 1; a.alertTimer = 0.28; a.vx = 0; a.vz = 0;
   a.state = 'vigilant'; a.stateLabel = 'freeze on colony flat';
  } else if (a.alertStage === 1) {
   a.vx = 0; a.vz = 0;
   if (Number.isFinite(a.threatX) && Number.isFinite(a.threatZ)) {
    const faceThreat = Math.atan2(a.threatZ - a.z, a.threatX - a.x);
    a.yaw = wrapAngle(a.yaw + clamp(wrapAngle(faceThreat - a.yaw), -3.5 * dt, 3.5 * dt));
   }
   a.alertTimer -= dt;
   if (a.fear > fid * 1.25 || sense.nearDist < 1.1 || a.alertTimer <= 0) {
    a.alertStage = 2;
    stimuli?.emitAlarmWave(a.x, a.y, a.z, a.id);
   }
  } else if (a.alertStage === 2) {
   const dx = bx - a.x, dz = bz - a.z, dB = Math.hypot(dx, dz);
   if (dB <= entry && !isPlaced) {
    a.state='burrowed'; a.stateLabel='sheltered in swale burrow';
    a.alertStage = 3; a.vx = 0; a.vz = 0;
    a.alertTimer = 1.6 + detHash(idNum * 41) * 1.6;
   } else if (dB > (isPlaced ? .12 : entry)) {
    const spd = Math.min(.52,dB/Math.max(dt,1e-6));
    a.vx = (dx / dB) * spd; a.vz = (dz / dB) * spd;
    a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
    a.state = 'dashing-burrow'; a.stateLabel = 'bolting into colony burrow';
   } else {
    a.vx = 0; a.vz = 0;
    if (a.fear < 0.3) a.alertStage = 0;
   }
  } else if(cutter&&!floodRetreat){
   if(grazeBank(a,ctx,waterAt,s.history))grazeDiet(a,ctx,dt*.061,dt);
  } else {
   a.waveTimer = (a.waveTimer ?? 2) - dt * (ecoTide?.phaseLabel === 'ebb' ? 1.25 : 1.0);
   if (a.waveTimer <= 0) {
    if (!floodRetreat && hasChelae(a) && a.sex === 'M' && a.hunger < 0.65 && localW.spd < 10) {
     a.state = a.state === 'waving' ? 'feeding' : 'waving';
     a.stateLabel = a.state === 'waving' ? 'waving major claw' : 'deposit-feeding on mud rim';
    } else {
     a.state = 'feeding'; a.stateLabel = rainInt > 0.46 ? 'retreating into burrow from rain' : floodRetreat ? 'retreating to burrow ahead of flood tide' : 'deposit-feeding on mud rim';
    }
    a.waveTimer = lerp(2.0, 4.8, detHash(idNum * 47 + Math.floor(time * 0.5)));
   }
   if (floodRetreat) {
    const dx = bx - a.x, dz = bz - a.z, d = Math.hypot(dx, dz);
    if (d > entry) {
     const speed=Math.min(.22,d/Math.max(dt,1e-6));
     a.vx = (dx / d) * speed; a.vz = (dz / d) * speed;
     a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
    } else {
     a.vx = 0; a.vz = 0;
    }
    a.state = 'returning';
    a.stateLabel = rainInt > 0.46 ? 'retreating to burrow from rain' : 'retreating to burrow ahead of flood tide';
   } else if (a.state !== 'waving') {
    const radius=span?14*span:.42;
    const candX = bx + Math.cos(idNum + time * 0.35) * radius;
    const candZ = bz + Math.sin(idNum + time * 0.35) * radius;
    const dry = land.height(candX,candZ) >= waterAt(candX,candZ)+.01;
    const tgtX = dry ? candX : bx;
    const tgtZ = dry ? candZ : bz;
    const dx = tgtX - a.x, dz = tgtZ - a.z, d = Math.hypot(dx, dz);
    const spd = d > (span?1.5*span:.04) ? Math.min(span?4.8*span:.14, d * 1.4) : 0;
    a.vx = d > 1e-4 ? (dx / d) * spd : 0; a.vz = d > 1e-4 ? (dz / d) * spd : 0;
    if (spd > 0.02) a.yaw = advanceSidewaysYaw(a.yaw, a.vx, a.vz, dt);
    a.state = 'feeding'; a.stateLabel = 'deposit-feeding on mud rim';
    if(!s.history)grazeDiet(a, ctx, dt * 0.038,dt);
   } else {
    a.vx = lerp(a.vx, 0, Math.min(1, dt * 6)); a.vz = lerp(a.vz, 0, Math.min(1, dt * 6));
    a.yaw = Math.atan2(a.z - bz, a.x - bx) + Math.sin(time * 1.4 + idNum) * 0.35;
   }
  }

  if(traction&&a.alertStage!==3){
   // Limit the intended side-step and yaw by the loaded stance. Airborne
   // feet have no traction. Retain momentum between alternating supports.
   const grip=stanceGrip(a,land),dv=Math.hypot(a.vx-vx,a.vz-vz);
   const f=Math.min(1,grip*5.8*dt/Math.max(1e-8,dv));
   a.vx=vx+(a.vx-vx)*f;a.vz=vz+(a.vz-vz)*f;
   const turn=9.5*grip*dt;
   a.yaw=wrapAngle(prevYaw+clamp(wrapAngle(a.yaw-prevYaw),-turn,turn));
  }
  const nextX = a.x + a.vx * dt, nextZ = a.z + a.vz * dt;
  const nextBed = (a.vx === 0 && a.vz === 0) ? bedRaw : land.height(nextX, nextZ);
  if (climbing || isPlaced || floodRetreat || a.alertStage===2 || nextBed >= waterAt(nextX,nextZ)) { a.x = nextX; a.z = nextZ; }
  else { a.vx = 0; a.vz = 0; }
  a.speed = Math.hypot(a.vx, a.vz);
  stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: a.patchRichness}, {wSafe: 2.5, hysteresis: 0.14});
  a.burrowDepth = !isPlaced && a.alertStage === 3 ?
   (siteFor(a,ctx)?.earth?retreatDepth(a,ctx,dt):(a.height || 0.014) * (a.sizeScale ?? 1) * 1.3) : 0;
  if(!isPlaced&&a.alertStage===3){a.x=bx;a.z=bz;}
  const supGh = cachedGroundSupport(a, land, (a.width || 0.024) * (a.sizeScale ?? 1) * 1.25,traction?0:.012);
  const rawGh = a._gRaw ?? cachedLandHeight(a, land);
  a.bedY = (!isPlaced && a.alertStage === 3) ? rawGh : supGh;
  const stance = (!isPlaced && a.alertStage === 3)
   ? (rawGh - a.burrowDepth + (a.height || 0.014) * (a.sizeScale ?? 1) * 0.52)
   : (supGh + (a.height || 0.014) * (a.sizeScale ?? 1) * 0.92);
  a.y = stance + (a.crabRig?.comHeave || 0);
  stepCrabIK(a, dt, land, a.vx, a.vz, a.speed, a.alertStage === 2, a.alertStage, time);
  a.y = stance + (a.crabRig?.comHeave || 0);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- SWIMMING CRABS: BLUE & SPECKLED (Callinectes / Arenaeus) ----------------
function aiSwimmingCrab(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, prevYaw, waterClarity, bedRaw} = s;
 const localRaysSharks = ctx.nearList ? ctx.nearList('raysAndSharks', a) : ctx.raysAndSharks;
 const localScallops = ctx.nearList ? ctx.nearList('scallops', a) : ctx.scallops;
 const localShrimp = ctx.nearList ? ctx.nearList('shrimp', a) : ctx.shrimp;
 const localSnails = ctx.nearList ? ctx.nearList('snails', a) : ctx.snails;
 const localMoleCrabs = ctx.nearList ? ctx.nearList('moleCrabs', a) : ctx.moleCrabs;
  const sense = stimuli ? stimuli.senseThreat(a, localRaysSharks, seaLevel) : {threat: 0, nearDist: Infinity};
  if (sense.threat > 0.22) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.15));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }

  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: 0.72}, {wSafe: 2.5, wRest: 1.15, satiatedRest: 0.68, hysteresis: 0.15});
  const effH = (a.height || 0.03) * (a.sizeScale ?? 1);
  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  // Walking blue crabs can forage in a body depth of water. The normal
  // swimming clearance would steer them away before reaching a tidal flat.
  const clearance=a.speciesId==='blue-crab' ? effH : .11;
  let wading=false;
  let desVx = 0, desVz = 0;
  if (a.fear > 0.42 || cyber.activeDrive === 'escape') {
   a.alertStage = 2;
   a.pelagicSwim = lerp(a.pelagicSwim, 1, Math.min(1, dt * 6));
   const dx = a.x - a.threatX, dz = a.z - a.threatZ;
   const d = Math.max(0.05, Math.hypot(dx, dz));
   const awayIn = a.band === 'bay' ? 0 : -0.16;
   desVx = (dx / d) * 0.62 + INLAND_DIR_X * awayIn;
   desVz = (dz / d) * 0.62 + INLAND_DIR_Z * awayIn;
   a.yaw = advanceSidewaysYaw(a.yaw, desVx, desVz, dt);
   a.state = 'swimming-escape';
   a.stateLabel = 'paddle-swimming away from threat';
  } else if (cyber.activeDrive === 'rest') {
   a.alertStage = 0;
   a.pelagicSwim = lerp(a.pelagicSwim, 0, Math.min(1, dt * 4));
   desVx = 0; desVz = 0; a.vx = 0; a.vz = 0;
   a.state = 'hiding';
   a.stateLabel = a.speciesId === 'blue-crab' ? 'ambush-hiding in seagrass' : 'hiding cryptically in surf sand';
  } else {
   a.alertStage = 0;
   a.pelagicSwim = lerp(a.pelagicSwim, 0, Math.min(1, dt * 3.5));
   const flow = sea?.flow ? sea.flow(a.x, a.z) : {x: -INLAND_DIR_X * 0.25, z: -INLAND_DIR_Z * 0.25};
   const flowMag = Math.hypot(flow.x, flow.z);
   const fux = flowMag > 0.02 ? flow.x / flowMag : -INLAND_DIR_X;
   const fuz = flowMag > 0.02 ? flow.z / flowMag : -INLAND_DIR_Z;
   const crossX = -fuz, crossZ = fux;

   let preyTarget = null, bestD2 = 36;
   const lists = a.speciesId === 'blue-crab' ? [ctx.nearList?.('fiddlers',a)??ctx.fiddlers, localScallops, localShrimp, localSnails, localMoleCrabs] : [localMoleCrabs, localSnails, localShrimp];
   for (const list of lists) {
    if (!list?.length) continue;
    for (let i = 0; i < list.length; i++) {
     const p = list[i];
     if ((p.guild==='fiddlerCrabs'||p.guild==='hermitCrabs') && waterY0-bedRaw<clearance) continue;
     const d2 = crabSearchDistance2(a,p);
     if (d2 >= bestD2) continue;
     if (p === a || !canHunt(a, p, ctx.ecology) || !canReachFlat(a,p,ctx) || (p.visibility ?? 1) <= 0.1) continue;
     const exposure = p.guild==='bayScallops'?shellExposure(a,p,ecology,d2):preyExposure(p, ecology);
     const stock = ecology?.foodAt?.(p.guild,p.foodSector??a.foodSector)??1;
     // Scarcity shortens the search range. Within reach the crab has
     // already found this individual, though blades can still shelter it.
     const access = d2 < strikeRadius(a,p,crabReach)**2 ? 1 : Math.min(1, availability(stock));
     if (!access) continue;
     const searchCost = d2 / (exposure * exposure * access);
     if (searchCost < bestD2) { bestD2 = searchCost; preyTarget = p; }
    }
   }

   if (preyTarget && a.hunger > 0.20) {
    wading=preyTarget.guild==='fiddlerCrabs'||preyTarget.guild==='hermitCrabs';
    notice(a,preyTarget.id,'food',preyTarget.x,preyTarget.y??bedRaw,preyTarget.z,.6,time,.8);
    const dx = preyTarget.x - a.x, dz = preyTarget.z - a.z;
    const d = Math.max(0.04, Math.hypot(dx, dz));
    if (crabSearchDistance2(a,preyTarget)<strikeRadius(a,preyTarget,crabReach)**2 && consumePrey(a, preyTarget, 0.30, ctx, 'crab capture')) {
     a.state = 'feeding'; a.stateLabel = `${hasChelae(a)?'crushing':'feeding on'} ${preyTarget.commonName || 'benthic prey'}`;
    } else {
     const castOsc = Math.sin(time * 1.4 + idNum) * 0.45;
     desVx = (dx / d) * 0.26 - fux * 0.06 + crossX * castOsc * 0.12;
     desVz = (dz / d) * 0.26 - fuz * 0.06 + crossZ * castOsc * 0.12;
     a.state = 'prowling'; a.stateLabel = waterClarity < 0.55 ? 'tracking benthic odor plume in turbid surf' : 'tracking benthic odor plume up-current';
    }
   } else {
    const orbitAlong = (a.homeAlong ?? alongWorldFn(land, a.anchorX ?? a.x, a.anchorZ ?? a.z)) + Math.sin(time * 0.18 + idNum * 1.7) * (isPlaced ? 2.6 : 5.2);
    const baseD = a.band === 'bay' ? (a.homeD ?? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z)) : Math.min(-4.5, (a.homeD ?? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z)));
    const orbitD = baseD + Math.cos(time * 0.23 + idNum * 2.3) * (isPlaced ? 1.5 : 2.4);
    const [tx, tz] = worldAtShoreFn(land, orbitD, orbitAlong);
    const dx = tx - a.x, dz = tz - a.z, d = Math.max(0.05, Math.hypot(dx, dz));
    const spd = Math.min(0.28, d * 0.55);
    const castOsc = Math.sin(time * 1.1 + idNum) * 0.06;
    desVx = (dx / d) * spd + crossX * castOsc;
    desVz = (dz / d) * spd + crossZ * castOsc;
    a.state = 'foraging';
    a.stateLabel = a.speciesId === 'blue-crab' ? 'casting across seagrass bed' : 'foraging surf trough';
    if (time >= (a.digestUntil??0) && ecology && (ecology.foodAt?.("benthicAlgae",a.foodSector)??ecology.resources.benthicAlgae ?? 1) > 0.3 && d < 1.2) {
     graze(a, ctx, 'benthicAlgae', dt * 0.022,grazingEffort(ctx,dt,bedMouths.swimmingCrabs));
    }
   }
   a.yaw = advanceSidewaysYaw(a.yaw, desVx, desVz, dt);
  }

  const av = wading ? _avoidZero : avoidShallowGradient(a, land, seaLevel, waterY0, 0.24, 0.85, dt, isPlaced);
  if (av.weight > 0.01 && a.state !== 'hiding') {
   desVx = lerp(desVx, av.avoidX * 0.38, av.weight);
   desVz = lerp(desVz, av.avoidZ * 0.38, av.weight);
  }
  a.vx = a.state === 'hiding' ? 0 : lerp(a.vx, desVx, Math.min(1, dt * 4.5));
  a.vz = a.state === 'hiding' ? 0 : lerp(a.vz, desVz, Math.min(1, dt * 4.5));
  const nx=a.x+a.vx*dt,nz=a.z+a.vz*dt;
  if (wading && waterHeightAtFn(sea,land,nx,nz)-land.height(nx,nz)<clearance) {
   a.vx=0; a.vz=0;
  } else { a.x=nx; a.z=nz; }
  a.speed = Math.hypot(a.vx, a.vz);

  const bedNow = land.height(a.x,a.z);
  const supBed = bedNow;
  a.bedY = supBed;
  const waterNow = waterHeightAtFn(sea, land, a.x, a.z);
  if (!isPlaced && waterNow - bedNow < clearance) {
   outsideHabitat(a); a.y = supBed + effH * 0.82;
  } else if (waterNow - bedNow >= clearance) {
   const swimLift = a.pelagicSwim * 0.14;
   const targetY = a.state === 'hiding' ? supBed + effH * 0.68 : supBed + effH * 0.92 + swimLift;
   const clY = Math.min(waterNow - 0.08, Math.max(supBed + effH * 0.65, targetY));
   a.y = Math.max(supBed+effH*.65,lerp(a.y || clY, clY, 1 - Math.exp(-5.0 * dt)));
  } else {
   a.y = supBed + effH * 0.90;
  }
  stepCrabIK(a, dt, land, a.vx, a.vz, a.speed, a.alertStage === 2, a.alertStage, time);
  a.yawRate = lerp(a.yawRate || 0, wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt), Math.min(1, dt * 6));
}

// ---------------- SAND GNAT (Culicoides furens) ----------------
function aiSandGnat(a, dt, ctx, isPlaced, s) {
 const {land, stimuli, seaLevel, windSpd, gnatClouds} = ctx;
 const {idNum, prevYaw, rainInt} = s;
 const localW = _localW;
 const cloud = isPlaced ? {x: a.anchorX ?? a.x, z: a.anchorZ ?? a.z} : (a.cloudX !== undefined ? null : gnatClouds?.[a.cloudIdx || 0] || {x: a.x, z: a.z});
 const cx = a.cloudX !== undefined && !isPlaced ? a.cloudX : cloud.x;
 const cz = a.cloudZ !== undefined && !isPlaced ? a.cloudZ : cloud.z;
 let effWind = localW.spd;
 if (effWind <= 0 && windSpd > 0 && land?.windExposure) {
  const sandVer = land._sandTerrainRef?.version ?? 0;
  if (!a._cExpValid || a._cWindDirX !== (land.windDirX ?? 0) || a._cWindDirZ !== (land.windDirZ ?? 0) || a._cSandVer !== sandVer) {
   a._cExpValid = true; a._cWindDirX = land.windDirX ?? 0; a._cWindDirZ = land.windDirZ ?? 0; a._cSandVer = sandVer;
   a._cExp = land.windExposure(cx, cz);
  }
  effWind = windSpd * a._cExp;
 }
 const lee = effWind > 2.2 && !isPlaced ? leewardShelterGradient(land, a.x, a.z, 3.5, a) : _leeOut;
 const leeGx = effWind > 2.2 && !isPlaced ? lee.gx : 0;
 const leeGz = effWind > 2.2 && !isPlaced ? lee.gz : 0;
 const windShelterScale = clamp(1.0 - Math.max(0, effWind - 2.2) * 0.24 - Math.max(0, rainInt - 0.12) * 0.90, 0.12, 1.0);
 const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : _senseEmpty;
 const scare = sense.threat > 0.35;

 // A dry, vegetated swale margin offers shelter. A gnat still descending
 // through open air can be intercepted, even during a storm.
 const waterAt=(x,z)=>ctx.waterHeightAtFn?.(ctx.sea,land,x,z)??seaLevel??0;
 const storm=rainInt>.30||effWind>2.6;
 const bed=storm?land.height(a.x,a.z):0;
 const wet=storm&&waterAt(a.x,a.z)>bed+.002;
 const cover=storm&&!wet&&!scare&&(ctx.ecology?.foodAt?.('duneFloraVigor',a.foodSector)??1)>.28;
 if(cover){
  a.bedY=bed;
  a.y=Math.max(bed+.008,a.y-1.9*dt);
  a.vx=a.vz=a.speed=a.yawRate=a.zipTimer=0;
  a.airborne=a.y>bed+.009;
  a.state=a.airborne?'descending':'sheltering';
  a.stateLabel=a.airborne?'dropping into cover':'sheltering at the base of stems';
  return;
 }
 a.airborne=true;
 a.zipTimer = (a.zipTimer || 0) - dt;
 if (a.zipTimer <= 0 || a.zipTargetX === undefined) {
  a.zipSeed = (a.zipSeed || 0) + 1;
  const h0 = detHash(idNum * 79 + a.zipSeed * 37);
  const h1 = detHash(idNum * 113 + a.zipSeed * 53);
  const h2 = detHash(idNum * 157 + a.zipSeed * 71);
  const dartAng = h0 * Math.PI * 2;
  const maxR = (a.orbitR || 0.58) * windShelterScale * (scare ? 1.85 : 1.45);
  const dartR = lerp(0.14, Math.max(0.24, maxR), Math.sqrt(h1));
  const leeShift = effWind > 2.4 && !isPlaced ? clamp((effWind - 2.2) * 0.45, 0, 2.2) : 0;
  a.zipTargetX = cx + leeGx * leeShift + Math.cos(dartAng) * dartR;
  a.zipTargetZ = cz + leeGz * leeShift + Math.sin(dartAng) * dartR;
  a.zipAltOff = (h2 - 0.32) * 0.44 * windShelterScale;
  a.zipTimer = lerp(scare ? 0.09 : 0.15, scare ? 0.20 : 0.34, detHash(idNum * 199 + a.zipSeed));
 }

 const dx = a.zipTargetX - a.x, dz = a.zipTargetZ - a.z;
 const d = Math.max(0.01, Math.hypot(dx, dz));
 const desSpd = clamp(d * (scare ? 8.2 : 6.2), 0.75, scare ? 3.2 : 2.35) * (0.45 + 0.55 * windShelterScale);
 const desVx = (dx / d) * desSpd + localW.wx * 0.18;
 const desVz = (dz / d) * desSpd + localW.wz * 0.18;
 const gain = Math.min(1, dt * (scare ? 18 : 13));
 a.vx = lerp(a.vx || 0, desVx, gain);
 a.vz = lerp(a.vz || 0, desVz, gain);
 a.x += a.vx * dt; a.z += a.vz * dt;
 a.speed = Math.hypot(a.vx, a.vz);

 const ground = cachedGroundSupport(a, land, 0.04);
 a.bedY = ground;
 const water=waterAt(a.x,a.z);
 const flooded=water>(a._gRaw??ground)+.002;
 const baseAlt = 0.14 + (a.orbitH ?? 0.48) * windShelterScale + (a.zipAltOff || 0);
 // Short feeding sorties through low flowers alternate with swarm flight.
 // Nectar is shared at stretch scale with bees. No pollination is credited.
 const feeding=!isPlaced&&!scare&&!storm&&!flooded&&a.satiation<.9&&
  (ctx.ecology?.foodAt?.('dune.nectar',a.foodSector)??0)>0;
 const low=feeding&&Math.sin(ctx.time*1.7+(a.phase??idNum))>.35;
 const floor=Math.max(ground,water);
 const targetY=floor+(low?.024:Math.max(.12,baseAlt));
 const current=a.y??targetY;
 const climb=clamp((targetY-current)*11,-1.9,scare?3:1.65);
 a.y=Math.max(floor+(flooded?.12:.008),current+climb*dt);
 if (a.speed > 0.04) a.yaw = Math.atan2(a.vz, a.vx);
 let drinking=false;
 if(feeding&&a.y-ground<=.46){
  const sip=Math.min(1-a.satiation,dt*.025);
  const hours=ctx.elapsedHours??dt*.08;
  const effort=hours*(a.activity??1)/gnatsPerSector;
  const nectar=ctx.ecology.foodAt('dune.nectar',a.foodSector);
  const filled=ctx.ecology.sipNectar?.(a.foodSector,sip*.00001,effort)??0;
  a.satiation+=sip*filled*nectar/(nectar+.025);
  drinking=filled>0;
 }
 a.state=scare||storm?'scattering':drinking?'feeding':'zipping';
 a.stateLabel=scare?'zip-scattering from disturbance':storm?'seeking a dry sheltered margin':
  drinking?'sipping nectar':flooded?'skimming above water':'zipping mating swarm';
 a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- KELP FLY (Coelopa / Ephydridae) ----------------
function aiKelpFly(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, wrackDAt, carcasses} = ctx;
 const {idNum, prevYaw, rainInt} = s;
 const localW = _localW;
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  if (sense.threat > 0.30) a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.2));
  const windEase = clamp(1 - Math.max(0, localW.spd - 4.5) / 8.0, 0.08, 1);
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: 0.78, windEase}, {wSafe: 2.8, wForage: 1.15, wRest: 1.30, satiatedRest: 0.72, hysteresis: 0.16});

  const site=a.foodSector??a.sectorKey;
  const waterAt=(x,z)=>ctx.waterHeightAtFn?.(ctx.sea,land,x,z)??seaLevel??0;
  const groundHere=cachedLandHeight(a,land);
  const flooded=waterAt(a.x,a.z)>groundHere+.002;
  const flushing=flooded||sense.threat>.3||a.fear>.33;
  const storm=localW.spd>8.8||rainInt>.30;
  const resting=(cyber.activeDrive==='rest'||storm)&&a.fear<.24;
  const accessible=c=>c && !(c.ttl<=0||c.portions?.kelpFlies<=0) && waterAt(c.x,c.z)<=land.height(c.x,c.z)+.002;
  const meal=isPlaced||resting?null:findMeal(a,carcasses,time,dt,!flushing,5,accessible);
  const distance=meal?Math.hypot(meal.x-a.x,meal.z-a.z):Infinity;
  const atMeal=meal && meal!==a.mealMemory && distance<.055;
  const wrack=ecology?.foodAt?.('wrack',site)??1;
  const along=alongWorldFn?.(land,a.x,a.z)??a.homeAlong;
  const onWrack=!isPlaced && wrack>.02 && Math.abs(land.shoreDistance(a.x,a.z)-wrackDAt(land,along,seaLevel))<.9;
  // Stagger short feeding stops. Touch down before taking a bite, and
  // let the next advancing crest interrupt the visit immediately.
  const stop=(time+detHash(idNum*31)*3.7)%3.7<1.35;
  if(atMeal&&!flushing)rememberMeal(a,meal,time,8);
  if(!flushing && (resting || atMeal || (!meal && onWrack && stop && a.satiation<1))){
   a.vx=0;a.vz=0;a.speed=0;a.yawRate=0;a.bedY=groundHere;
   const surface=groundHere+Math.max(.002,(a.height??.004)*.65);
   a.y=Math.max(surface,a.y-dt*.85);
   if(a.y>surface+.001){
    a.airborne=true;a.state='landing';a.stateLabel='descending to the strand';
    return;
   }
   a.airborne=false;
   a.state=storm&&onWrack&&wrack>.45?'sheltering':'alighted';
   a.stateLabel=a.state==='sheltering'?'sheltered inside stranded wrack':'resting on the strand';
   if(resting||ctx.paused||!(dt>0))return;
   if(atMeal){
    notice(a,'meal','food',meal.x,meal.y??a.y,meal.z,.42,time,.5);
    if(scavenge(ctx,a,meal,dt*.055)>0)a.stateLabel='feeding on stranded remains';
   }else{
    const bite=Math.min(1-a.satiation,dt*.035*availability(wrack));
    const effort=(ctx.elapsedHours??dt*.08)*(a.activity??1)/fliesPerSector;
    const fraction=ecology?.feedFlier?.('kelpFlies','wrack',site,bite*.001,effort)??1;
    a.satiation+=bite*fraction;
    if(fraction>0)a.stateLabel='feeding on stranded wrack';
   }
   return;
  }

  const lee = localW.spd > 3.5 && !isPlaced ? leewardShelterGradient(land, a.x, a.z, 3.0, a) : {gx: 0, gz: 0};
  let tx, tz;
  if(flooded){
   tx=a.x+.8*INLAND_DIR_X;tz=a.z+.8*INLAND_DIR_Z;
  }else if(flushing){
   if(sense.threat>.3){a.threatX=sense.threatX;a.threatZ=sense.threatZ;}
   const away=Math.atan2(a.z-(a.threatZ??a.z),a.x-(a.threatX??a.x));
   tx=a.x+.65*Math.cos(away);tz=a.z+.65*Math.sin(away);
  }else if(meal){
   tx=meal.x;tz=meal.z;
  }
  if (tx === undefined) {
   const flyAlong = (a.homeAlong ?? alongWorldFn(land, a.anchorX ?? a.x, a.anchorZ ?? a.z)) + Math.sin(time * 1.3 + idNum * 2.1) * (isPlaced ? 0.65 : 1.4);
   const baseD = isPlaced ? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) : wrackDAt(land, flyAlong, seaLevel);
   const wrackD = baseD + Math.cos(time * 1.9 + idNum) * (sense.threat > 0.3 ? 1.2 : 0.7);
   [tx, tz] = worldAtShoreFn(land, wrackD, flyAlong);
  }
  // Flies compensate for drift as they approach a landing site.
  const drift=meal&&!flushing?clamp(distance-.08,0,1):1;
  tx += drift*lee.gx * clamp((localW.spd - 3.5) * 0.35, 0, 1.5);
  tz += drift*lee.gz * clamp((localW.spd - 3.5) * 0.35, 0, 1.5);
  const kFly = Math.min(1, dt * (sense.threat > 0.3 ? 4.8 : 2.5));
  const desVx = (tx - a.x) * (sense.threat > 0.3 ? 4.8 : 2.5) + drift*localW.wx * 0.16;
  const desVz = (tz - a.z) * (sense.threat > 0.3 ? 4.8 : 2.5) + drift*localW.wz * 0.16;
  a.vx = lerp(a.vx || 0, desVx, kFly);
  a.vz = lerp(a.vz || 0, desVz, kFly);
  a.x += a.vx * dt; a.z += a.vz * dt;
  a.speed = Math.hypot(a.vx, a.vz);
  const ground = cachedLandHeight(a, land);
  a.bedY = ground;
  const buzz = (a.hoverAlt ?? 0.22) * (0.45 + 0.55 * (a.activity ?? 1)) * clamp(1 - localW.spd * 0.04, 0.35, 1) + (sense.threat > 0.3 ? 0.28 : Math.abs(Math.sin(time * 5.2 + a.phase)) * 0.08);
  const base=Math.max(ground,waterAt(a.x,a.z));
  a.y = Math.max(base+.006,Math.min(base+buzz,a.y+dt*(flushing?3.8:1.25)));
  if (a.speed > 0.02) a.yaw = Math.atan2(a.vz, a.vx);
  a.airborne=true;
  a.state = flushing ? 'evading' : 'hovering';
  a.stateLabel = flooded?'lifting clear of swash':flushing?'flushing above wrack':meal?'checking the feeding site':'searching the strand';
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- SEASIDE DRAGONLET (Erythrodiplax berenice) ----------------
function aiDragonlet(a, dt, ctx, isPlaced, s) {
 const {time, land, stimuli, seaLevel} = ctx;
 const {idNum, prevYaw, rainInt} = s;
 const localW = _localW;
 const localDunePrey = ctx.nearList ? ctx.nearList('dunePrey', a) : ctx.dunePrey;
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  let supported=true;
  if(!isPlaced&&a.perch){
   const p=a.perch.read();
   supported=!!p;
   if(p){a.perchX=p.x;a.perchY=p.y+.008;a.perchZ=p.z;}
  }
  const px0 = isPlaced ? (a.anchorX ?? a.x) : (a.perchX ?? a.x);
  const pz0 = isPlaced ? (a.anchorZ ?? a.z) : (a.perchZ ?? a.z);
  const py0 = (a.perchY ?? (land.height(px0, pz0) + (a.hoverAlt ?? 0.65)));

  const floor=flightFloor(ctx,px0,pz0);
  const canLand=supported && py0>floor+.005;
  const resting=localW.spd>10.5 || rainInt>.28 || time<(a.digestUntil??0);
  if (sense.threat > 0.38) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }

  // Real aerial insect prey detection (gnats & kelp flies in dune/swale airspace)
  // A lookout waits for a close pass. Hunger makes a longer sally worthwhile.
  const range=a.state==='hawking'?3.8:.36+3.44*clamp((a.hunger-.38)/.43,0,1);
  let prey = null, bestPreyD2 = range * range;
  if (!resting && localDunePrey?.length && a.hunger > 0.14) {
   for (let i = 0; i < localDunePrey.length; i++) {
    const p = localDunePrey[i];
    const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2 + (p.y - a.y) ** 2;
    if (d2 >= bestPreyD2 || (p.speciesId !== 'sand-gnat' && p.speciesId !== 'kelp-fly' && p.speciesId !== 'shore-fly') || !canHunt(a, p, ctx.ecology) || (p.visibility ?? 1) <= 0.1) continue;
    if(p.airborne===false || p.y<=flightFloor(ctx,p.x,p.z))continue;
    if (d2 < bestPreyD2) { bestPreyD2 = d2; prey = p; }
   }
  }
  const windEase = clamp(1 - Math.max(0, localW.spd - 4.5) / 7.5, 0.1, 1);
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: prey ? 0.92 : 0.25, windEase}, {wSafe: 2.7, wForage: 1.15, wRest: 1.35, satiatedRest: 0.78, hysteresis: 0.18});

  if (cyber.activeDrive === 'escape' || a.fear > 0.38) {
   a.state = 'evading'; a.stateLabel = 'darting away from disturbance';
  } else if (cyber.activeDrive === 'rest' || resting || (!prey && (a.hunger<.6 || cyber.activeDrive !== 'explore'))) {
   const distPerch = Math.hypot(px0 - a.x, pz0 - a.z);
   if (canLand && distPerch < 0.08 && Math.abs((a.y ?? py0) - py0) < 0.08) {
    a.airborne=false; a.x = px0; a.y = py0; a.z = pz0; a.vx = 0; a.vz = 0; a.speed = 0;
    a.bedY = land.height(px0, pz0);
    a.state = 'perched'; a.stateLabel = rainInt > 0.28 ? 'perched sheltered under stem during rain' : (localW.spd > 10.5 ? 'perched sheltered against high wind' : 'perched lookout scanning for gnats');
    if(a.attention&&time<a.attention.until)a.yaw+=wrapAngle(Math.atan2(a.attention.z-a.z,a.attention.x-a.x)-a.yaw)*(-Math.expm1(-2.5*dt));
    a.wingFore = -0.18; a.wingHind = -0.26; a.pitch = 0.22; a.yawRate = 0;
    return;
   }
   a.state = 'returning'; a.stateLabel = canLand?'gliding back to perch':'hovering above flooded perch';
  } else {
   a.state = 'hawking';
  }

  a.airborne=true;
  let tx = px0, ty = canLand?py0:floor+.24, tz = pz0;
  if (a.state === 'evading') {
   const dx = a.x - a.threatX, dz = a.z - a.threatZ, d = Math.max(0.05, Math.hypot(dx, dz));
   tx = a.x + (dx / d) * 1.8; tz = a.z + (dz / d) * 1.8; ty = land.height(tx, tz) + 1.15;
  } else if (a.state === 'hawking') {
   if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
    tx = prey.x; tz = prey.z; ty = Math.max(flightFloor(ctx,tx,tz)+.05,prey.y);
    a.stateLabel = `sallying on ${prey.commonName || 'midge'}`;
    if (bestPreyD2 < 0.16 * 0.16 && consumePrey(a, prey, 0.26, ctx, 'aerial insect hawked')) {
     a.stateLabel = prey.speciesId==='shore-fly'?'snared airborne shore fly':prey.guild==='kelpFlies'?'snared airborne kelp fly':'snared airborne gnat';
    }
   } else {
    const lee = localW.spd > 3.5 && !isPlaced ? leewardShelterGradient(land, px0, pz0, 4.0, a) : {gx: 0, gz: 0};
    const ang = time * 1.65 + (a.phase || 0);
    tx = px0 + lee.gx * 1.2 + Math.cos(ang) * (isPlaced ? 1.4 : 2.4);
    tz = pz0 + lee.gz * 1.2 + Math.sin(ang) * (isPlaced ? 1.4 : 2.4);
    ty = Math.max(land.height(tx, tz), seaLevel) + 0.68 + Math.sin(ang * 2.5) * 0.20;
    a.stateLabel = 'patrolling swale airspace';
   }
  }
  const dx = tx - a.x, dz = tz - a.z;
  const blend = Math.min(1, dt * (a.state === 'evading' ? 4.8 : 3.2));
  // Cancel crosswind on final approach so the target remains reachable.
  const drift=Math.min(.22,2.4/Math.max(1,localW.spd))*clamp(Math.hypot(dx,dz)/1.6,0,1);
  a.vx = lerp(a.vx || 0, dx * 3.2 + localW.wx * drift, blend);
  a.vz = lerp(a.vz || 0, dz * 3.2 + localW.wz * drift, blend);
  a.x += a.vx * dt; a.z += a.vz * dt;
  a.speed = Math.hypot(a.vx, a.vz);
  a.bedY = cachedGroundSupport(a, land, 0.03);
  a.wingFore = Math.sin(time * 36 + idNum) * 0.34;
  a.wingHind = Math.sin(time * 36 + idNum + Math.PI * 0.78) * 0.34;
  a.pitch = lerp(a.pitch || 0, clamp((ty - a.y) * 0.45, -0.35, 0.35), Math.min(1, dt * 6));
  a.y = Math.max(flightFloor(ctx,a.x,a.z)+.05,a.bedY + 0.05, lerp(a.y, ty, blend));
  if (a.speed > 0.04) a.yaw = Math.atan2(a.vz, a.vx);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- SCHOOLING BAITFISH (Anchoa mitchilli) ----------------
function schoolDepth(a,top,bed,time,school,inspecting,grain,chop){
 if(inspecting)return Math.min(top-.07,grain?grain.y+.12:(a.inspectY??top)-.14);
 const band=.55+.17*Math.sin(time*.42+(a.podObj?.id??0)*1.7)+.10*Math.sin(time*.72+(a.rank??.5)*7);
 return bed+Math.max(0,top-bed)*band+(school?.y??0)*.68-chop*.12;
}

function aiBaitfish(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, worldAtShoreFn, waterHeightAtFn, baitPodLists, baitPods} = ctx;
 const {prevYaw,bedRaw} = s;
 const localW = _localW;
 const free=ctx.habitatTravel&&!isPlaced;
 const waterY0=waterHeightAtFn(sea,land,a.x,a.z);
 const wet=free?immersion(a.y,waterY0,verticalRadius(a)):1;
 const alarm=free&&a.releaseAlarm;
 const localPredatorsSea = ctx.nearList ? ctx.nearList('predatorsSea', a) : ctx.predatorsSea;
  const school = ctx.fishNeighborhood?.observe(a, time);
  let podX = a.anchorX ?? a.x, podZ = a.anchorZ ?? a.z;
  if (!isPlaced) {
   const pod = a.podObj || (baitPods ? baitPods[a.podId || 0] : null);
   if (pod) {
    if (pod.worldX !== undefined) { podX = pod.worldX; podZ = pod.worldZ; }
    else [podX, podZ] = worldAtShoreFn(land, pod.centerD, pod.centerAlong);
   }
  }
  const hasNeighbors = school && school.nearest.length > 0;
  const homeGain = hasNeighbors ? .12 : .65;
  let ax = clamp((podX-a.x)*homeGain, -.8, .8) + (school?.x ?? 0);
  let az = clamp((podZ-a.z)*homeGain, -.8, .8) + (school?.z ?? 0);
  const sense = stimuli?.senseThreat(a, localPredatorsSea, seaLevel);
  if(alarm&&sense&&dt>0)respondToCue(a,a.attention,time);
  // Use apparent approach and proximity together. A distant, receding
  // predator inside the sensory radius need not exhaust the fast start.
  const direct = sense && (sense.threat > .36 || (!free && sense.kind === 'predator' && sense.nearDist < 2.2));
  const relayed = school && school.alarmAt > (a.fishAlarmAt ?? -Infinity);
  const wasFleeing = (a.panicTimer || 0) > 0;
  if (direct || relayed) {
   if (direct) {
    const dx = a.x-sense.threatX, dz = a.z-sense.threatZ;
    const d = Math.hypot(dx,dz);
    if(free){
     const dy=a.y-(sense.threatY??a.y);
     a.escapeY=dy/Math.max(.001,Math.hypot(d,dy));
    }else a.escapeY = sense.kind === 'predator' && sense.threatY < a.y-.12 ? 1 : -1;
    a.escapeX = d > .001 ? dx/d : Math.cos(prevYaw);
    a.escapeZ = d > .001 ? dz/d : Math.sin(prevYaw);
   } else {
    a.escapeX = school.escapeX; a.escapeY = school.escapeY; a.escapeZ = school.escapeZ;
   }
   // An indirect alarm may finish early. A new first-hand threat can then
   // trigger a start once the bend has finished, without looping one splash.
   const recovered=direct&&a.lastStartRelayed ? .24 : 1.25;
   if (!wasFleeing && time - (a.lastFastStart ?? -Infinity) > recovered) {
    a.lastStartRelayed=!direct;
    a.fishAlarmAt = direct ? time : school.alarmAt;
    a.lastFastStart = time;
    a.cStartTimer = .24;
    a.cStartDir = Math.cos(prevYaw)*a.escapeZ - Math.sin(prevYaw)*a.escapeX >= 0 ? 1 : -1;
   }
   a.panicTimer = direct ? .80 : Math.max(a.panicTimer || 0, .62 - (time-school.alarmAt));
   a.fear = Math.max(a.fear || 0, .75);
   a.inspectUntil = 0;
  }
  a.panicTimer = Math.max(0,(a.panicTimer || 0)-dt);
  a.cStartTimer = Math.max(0,(a.cStartTimer || 0)-dt);
  const grain=investigateGrain(a,ctx);
  const warning=a.jellyUntil>time?a.jellyRisk*Math.min(1,(a.jellyUntil-time)/.2):0;
  const sting=a.stingUntil>time?a.stingDose*(a.stingUntil-time)/1.6:0;
  const inspecting = !a.panicTimer && !warning && (grain||inspectRipple(a,sense,time));
  if (a.panicTimer > 0) {
   ax = ax*.25 + a.escapeX*2.6; az = az*.25 + a.escapeZ*2.6;
   a.state = 'evading'; a.stateLabel = 'breaking away from a disturbance';
  } else if (warning) {
   ax+=a.jellyX*warning*3;
   az+=a.jellyZ*warning*3;
   a.state='evading';
   a.stateLabel=sting?'recoiling from a sting':'steering clear of tentacles';
  } else if (inspecting) {
   const dx = (grain?.x??a.inspectX)-a.x, dz = (grain?.z??a.inspectZ)-a.z, d = Math.max(.01,Math.hypot(dx,dz));
   const approach = clamp((d-.32)*2,-.5,1.2), side = grain?0:.34*(a.castBias || 1);
   ax = ax*.4 + (approach*dx-side*dz)/d;
   az = az*.4 + (approach*dz+side*dx)/d;
   a.state = 'investigating'; a.stateLabel = grain?'watching a rolling grain':'inspecting a surface ripple';
  } else {
   a.state = 'schooling';
   a.stateLabel = hasNeighbors ? 'traveling with nearby fish' : 'regrouping in the trough';
  }
  if (a.band !== 'bay') {
   const dCurr = land.shoreDistance(a.x, a.z);
   if (dCurr > (a.podObj?.inSurf ? 2.5 : -4.0)) { ax -= INLAND_DIR_X * 3.2; az -= INLAND_DIR_Z * 3.2; }
   else if (dCurr < -26.5) { ax += INLAND_DIR_X * 2.2; az += INLAND_DIR_Z * 2.2; }
  }

  if(a.state==='schooling' && wet===1 && waterY0-a.bedY>=.11){
   const stage=youngStage(ecology,a);
   if(stage){
    // The patch solver pays larval intake. An additional adult bite would
    // take zooplankton a second time and put the gain in the wrong cohort.
    const key=a.foodSector??a.sectorKey;
    const supply=ecology.foodAt(stage,key)>0?youngSupply(ecology,key,fishLength(a)):0;
    a.satiation=Math.min(1,a.satiation+dt*.032*supply);
    if(supply>0)a.stateLabel=stage==='baitfish.early'?'picking at tiny plankton':'chasing larger plankton';
   }else{
    grazeDiet(a,ctx,dt*.032,dt);
    if(!a.isPlaced&&a.satiation<1&&ecology?.baitfishBudget?.eggs){
     const key=a.foodSector??a.sectorKey;
     const mouths=Math.max(bedMouths.baitfish,ctx.bedCounts?.get(key)?.baitfish??0);
     const supply=pickEggs(ecology,key,fishLength(a),grazingEffort(ctx,dt,mouths));
     a.satiation=Math.min(1,a.satiation+dt*.032*supply);
    }
   }
  }
  const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.24, 0.95, dt, isPlaced);
  ax += av.avoidX * av.weight * 4.2;
  az += av.avoidZ * av.weight * 4.2;

  // Steer toward a velocity, independent of integration step size.
  const tgtYaw = Math.atan2(az + Math.sin(prevYaw)*.22, ax + Math.cos(prevYaw)*.22);
  const stroke = Math.max(0, Math.sin(time*(1.8 + (a.rank ?? .5)) + (a.rank ?? .5)*13));
  // Keep normal following speed below the sustained escape pace.
  const cruise = Math.min(.64,.32 + .11*stroke*stroke + (school?.pace ?? 0));
  const pace=a.panicTimer>0 ? .70+1.15*Math.sin(Math.PI*a.cStartTimer/.24) : (inspecting?.30:cruise+.4*warning);
  const speedRate=a.cStartTimer>0?14:4;
  let targetSpeed=pace*(1-.65*sting),steering=dt;
  if(free){
   const top=Math.min(seaLevel,waterY0)-.065;
   const target=schoolDepth(a,top,bedRaw,time,school,inspecting,grain,localW.surfChop);
   // Follow the vertical component of an observed attack or a relayed
   // fast start. Once the threat passes, swim back toward the school.
   const flee=a.panicTimer>0&&(direct||relayed||a.cStartTimer>0);
   const swim=swimColumn(a,dt,bedRaw,waterY0,target,targetSpeed*power(a),speedRate,flee?a.escapeY:null);
   targetSpeed=swim.horizontal;
   steering=swim.wetTime;
  }
  if(!free||steering>0){
   smoothSteer(a,tgtYaw,steering,{maxYawRate:a.cStartTimer > 0 ? 13 : 3.5, yawAccel:14,
    kp:a.cStartTimer > 0 ? 12 : 3.4, targetSpeed, speedRate,rollGain:.14, maxRoll:.36});
   a.vx = Math.cos(a.yaw) * a.speed;
   a.vz = Math.sin(a.yaw) * a.speed;
  }else{
   a.vx??=0;a.vz??=0;
   a.speed??=Math.hypot(a.vx,a.vz);
  }
  a.x += a.vx * dt; a.z += a.vz * dt;

  const bed = cachedLandHeight(a, land);
  a.bedY = bed;
  const waterY = waterHeightAtFn(sea, land, a.x, a.z);
  if(free){
   const floor=bed+verticalRadius(a);
   if(a.y<floor){a.y=floor;a.vy=Math.max(0,a.vy);}
   if(waterY-bed<.11&&a.y<=floor)outsideHabitat(a);
   if(alarm&&dt>0)advanceAlarm(a,dt,steering/dt);
  } else if (!isPlaced && waterY - bed < 0.11) {
   outsideHabitat(a); a.y = bed + 0.015;
  } else if (waterY - bed >= 0.11) {
   const top = Math.min(seaLevel,waterY) - .065;
   const depth = Math.max(0,top-bed);
   let target=schoolDepth(a,top,bed,time,school,inspecting,grain,localW.surfChop);
   if (a.panicTimer > 0) target = bed + depth*(a.escapeY > 0 ? .85 : .16);
   swimDepth(a,dt,bed,top,target);
  } else {
   a.y = bed + 0.03;
  }
  const swimSpeed=free&&dt>0?Math.hypot(a.speed,a.vy)*steering/dt:a.speed;
  solveFishSpine(a,dt,swimSpeed,a.smoothYawRate||0,a.cStartTimer,a.cStartDir,time,ctx.wildlife);
}

const huntingGrounds=['forageFish','shrimp','swimmingCrabs','moleCrabs'];
export function aiInshoreHunter(a,dt,ctx,isPlaced,s){
 const {land,sea,seaLevel,time,ecology,waterHeightAtFn,alongWorldFn,worldAtShoreFn}=ctx;
 const profile=hunterProfiles[a.speciesId];
 const flat=a.speciesId==='southern-flounder';
 const trout=a.speciesId==='spotted-seatrout';
 const juvenile=a.lifeStage==='juvenile';
 const nearby=kind=>ctx.nearList?.(kind,a)??ctx[kind]??[];
 const sense=ctx.stimuli?.senseThreat(a,nearby('raysAndSharks'),seaLevel)??{threat:0};
 const burst=fishStartle(a,sense,.45,time,dt);
 const along=alongWorldFn(land,a.x,a.z);
 const home=isPlaced ? alongWorldFn(land,a.anchorX,a.anchorZ) : a.homeAlong??along;
 const radius=isPlaced?3:juvenile?4:18;
 if(Math.abs(along-home)>radius)a.patrolSign=Math.sign(home-along);
 const tide=s.ecoTide?.tideHeightM??0;
 const d=isPlaced ? land.shoreDistance(a.anchorX,a.anchorZ)
  : patrolDistance(profile,land.climate?.dayOfYear??155,tide,a.homeD??-9,juvenile);
 const [tx,tz]=worldAtShoreFn(land,d,along+(a.patrolSign||1)*2);
 let dx=tx-a.x,dz=tz-a.z;
 const relocating=Math.abs(land.shoreDistance(a.x,a.z)-d)>2 || Math.abs(along-home)>radius;
 const offset=(a.rank??.5)*2*Math.PI;
 const waiting=flat && !relocating && Math.sin(time*.39+offset)<.72;
 let speed=waiting?0:profile.cruise;
 const hunt=ctx.hunts?.get(a);
 let prey=null;
 if(a.fear>.38){
  dx=a.x-a.threatX; dz=a.z-a.threatZ;
  speed=1.35;
  a.state='evading'; a.stateLabel='escaping into deeper water';
 }else{
  const canopy=flat ? ecology?.canopyAt?.(a.foodSector??a.sectorKey,a.bedY)??1 : 1;
  const reach=profile.reach*(.46+.62*s.waterClarity)*(flat?Math.sqrt(ambushAccess(canopy)):1);
  let best=Infinity;
  if(!isPlaced && a.hunger>.14 && time>=(a.digestUntil??0)){
   const diet=patrolDiet(a.guild,ecology,a.foodSector??a.sectorKey)??profile.diet;
   const heightLimit=flat?a.bedY+.12+1.6*a.len*(a.sizeScale??1):Infinity;
   const rank=(d2,food,exposure)=>{
    const preference=juvenile&&food==='seagrassShrimp'?2.5:1;
    const learned=a.lastCatchGuild===food ? .35*Math.exp(-Math.max(0,time-a.lastCatchTime)/45) : 0;
    return d2/(diet[food]*preference*exposure*(1+learned));
   };
   for(const kind of huntingGrounds){
    for(const p of nearby(kind)){
     const weight=diet[p.guild];
     const dist2=(p.x-a.x)**2+(p.z-a.z)**2+(p.y-a.y)**2;
     if(dist2>reach*reach || p.y>heightLimit)continue;
     if(!weight || p.visibility<=.05 || (p.guild==='moleCrabs'?!canReachFlat(a,p,ctx):p.y>seaLevel) || !canHunt(a,p,ecology))continue;
     const cost=rank(dist2,p.guild,preyExposure(p,ecology));
     if(cost<best){best=cost;prey=p;}
    }
   }
   if(hunt)for(const choice of hunt.choices){
    const {p,from,exposure,foodClass,d2}=choice;
    if(!p.alive||from.y>heightLimit||d2>reach*reach*exposure)continue;
    const cost=rank(d2,foodClass,exposure);
    if(cost<best){best=cost;prey=p;hunt.target=choice;}
   }
  }
  if(prey){
   const goal=hunt?.target?.from??prey;
   dx=goal.x-a.x; dz=goal.z-a.z;
   const gap=Math.hypot(dx,dz,goal.y-a.y);
   notice(a,prey.id,'food',goal.x,goal.y,goal.z,.68,time,.6);
   a.state='hunting'; a.stateLabel='striking at '+prey.commonName;
   const limit=flat?1.9:trout?1.55:1.02;
   if(hunt?.target){
    const aim=intercept(a,hunt,limit);
    dx=aim.dx;dz=aim.dz;speed=aim.speed;
    hunt.tilt=aim.tilt;
   }else{
    speed=Math.min(limit,gap*3);
    if(gap<.04+a.len*a.sizeScale*.38&&consumePrey(a,prey,.28,ctx))speed=.1;
   }
  }else{
   a.state=waiting?'ambushing':'cruising';
   a.stateLabel=waiting?'lying in wait on sand':juvenile?'patrolling nursery cover':trout?'searching the water column':'searching the bed';
  }
 }
 const water=waterHeightAtFn(sea,land,a.x,a.z);
 const av=avoidShallowGradient(a,land,seaLevel,water,.29,1.12,dt,isPlaced);
 const distance=Math.max(.01,Math.hypot(dx,dz));
 const yaw=Math.atan2(lerp(dz/distance,av.avoidZ,av.weight),lerp(dx/distance,av.avoidX,av.weight));
 const aim=hunt?.target?.from;
 smoothSteer(a,!aim&&speed===0&&!av.weight?a.yaw:yaw,dt,{maxYawRate:flat?4:2.8,yawAccel:9,kp:aim?6:2.4,
  targetSpeed:burst+Math.max(speed,av.weight*.4),speedRate:flat||aim?7:4,rollGain:flat?0:.13,maxRoll:.28});
 a.vx=Math.cos(a.yaw)*a.speed; a.vz=Math.sin(a.yaw)*a.speed;
 const x=a.x+a.vx*dt,z=a.z+a.vz*dt;
 let top=Math.min(seaLevel,waterHeightAtFn(sea,land,x,z))-.065;
 const bed=land.height(x,z);
 if(top-bed>.06 || bed<a.bedY || isPlaced){a.x=x;a.z=z;a.bedY=bed;}
 else {
  a.vx=a.vz=0;
  a.patrolSign=-(a.patrolSign||1);
  a.bedY=land.height(a.x,a.z);
  top=Math.min(seaLevel,water)-.065;
 }
 const cruise=trout ? (top-a.bedY)*(.44+.14*Math.sin(time*.6+offset)) : flat ? .01 : .14;
 // In pursuit the body can enter the cruising margin beneath the surface.
 // Let it swim back down after a miss without a sudden depth correction.
 const ceiling=ctx.hunts?top+.065:top;
 swimDepth(a,dt,a.bedY,aim?ceiling:top,aim?.y??prey?.y??a.bedY+cruise,hunt?.tilt,ceiling);
 solveFishSpine(a,dt,a.speed,a.smoothYawRate,a.cStartTimer,a.cStartDir,time,ctx.wildlife);
}

// ---------------- FLORIDA POMPANO (Trachinotus carolinus) ----------------
function aiPompano(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, waterHeightAtFn, baitPodLists} = ctx;
 const {idNum, prevYaw, waterClarity} = s;
 const localRaysSharks = ctx.nearList ? ctx.nearList('raysAndSharks', a) : ctx.raysAndSharks;
 const localMoleCrabs = ctx.nearList ? ctx.nearList('moleCrabs', a) : ctx.moleCrabs;
 const localSnails = ctx.nearList ? ctx.nearList('snails', a) : ctx.snails;
 const localShrimp = ctx.nearList ? ctx.nearList('shrimp', a) : ctx.shrimp;
  const sense = stimuli ? stimuli.senseThreat(a, localRaysSharks, seaLevel) : {threat: 0, nearDist: Infinity};
  const burst = fishStartle(a,sense,.45,time,dt);

  const along = alongWorldFn(land, a.x, a.z), homeA = a.homeAlong ?? 0;
  if (!isPlaced) { if (along > homeA + 22) a.patrolSign = -1; if (along < homeA - 22) a.patrolSign = 1; }
  let dx = 0, dz = 0, hunting = false, preyY;
  if (a.fear > 0.38) {
   dx = a.x - a.threatX - INLAND_DIR_X * 1.4; dz = a.z - a.threatZ - INLAND_DIR_Z * 1.4;
   a.state = 'evading'; a.stateLabel = 'C-start surf-trough escape';
  } else {
   const surgeD = isPlaced ? clamp(land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) + Math.sin(time * 0.55) * 1.6, -12, -4.5) : clamp((a.homeD ?? -8.5) + Math.sin(time * 0.45 + idNum * 1.4) * 2.2, -11.0, -4.5);
   const tgtAlong = isPlaced ? alongWorldFn(land, a.anchorX ?? a.x, a.anchorZ ?? a.z) + Math.sin(time * 0.5 + idNum) * 2.2 : (along + (a.patrolSign || 1) * 3.2);
   const [tx, tz] = worldAtShoreFn(land, surgeD, tgtAlong);
   dx = tx - a.x; dz = tz - a.z;
   const visRange = 4.2 * clamp(0.55 + 0.55 * waterClarity, 0.45, 1.10);
   let prey = null, bestD2 = visRange * visRange;
   const preySources = [localMoleCrabs, localSnails, localShrimp];
   if (!isPlaced && a.hunger > 0.14 && time >= (a.digestUntil??0)) {
    prey = ctx.fishNeighborhood?.closestBait(a,Math.sqrt(bestD2));
    if(prey && !canHunt(a,prey,ctx.ecology))prey=null;
    if (prey) bestD2 = (prey.x-a.x)**2 + (prey.y-a.y)**2 + (prey.z-a.z)**2;
    // Prefer benthic food at comparable range. Always test contact in metres.
    const diet=dietFor('surfFish');
    let bestScore=prey?bestD2/(.25+diet.baitfish):Infinity;
    for (const src of preySources) {
     if (!src?.length) continue;
     for (let i = 0; i < src.length; i++) {
      const bf = src[i];
      const d2 = (bf.x-a.x)**2 + (bf.y-a.y)**2 + (bf.z-a.z)**2;
      if(d2>visRange*visRange)continue;
      if (bf === a || !canHunt(a, bf, ctx.ecology) || (bf.visibility ?? 1) <= 0.1) continue;
      const score=d2/(.25+(diet[bf.guild]??0));
      if(score<bestScore && ((bf.guild==='coquinaClams'||bf.guild==='moleCrabs')?canReachFlat(a,bf,ctx):bf.y<=waterHeightAtFn(sea,land,bf.x,bf.z))){bestScore=score;bestD2=d2;prey=bf;}
     }
    }
   }
   if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
    dx = prey.x - a.x; dz = prey.z - a.z; hunting = true; preyY = prey.y;
    if (bestD2 < 0.25 * 0.25) consumePrey(a, prey, 0.28, ctx, 'surf catch');
   }
   a.state = hunting ? 'hunting' : 'cruising';
   a.stateLabel = hunting ? `pursuing ${prey.commonName || 'silversides'}` : 'cruising breaking surf';
  }
  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.28, 1.15, dt, isPlaced);
  const dist = Math.max(0.01, Math.hypot(dx, dz));
  let dirX = lerp(dx / dist, av.avoidX, av.weight * 0.85);
  let dirZ = lerp(dz / dist, av.avoidZ, av.weight * 0.85);
  const desSpd = (a.fear > 0.38 ? 1.15 : (hunting ? 0.82 : 0.54));
  smoothSteer(a, Math.atan2(dirZ, dirX), dt, {maxYawRate: 2.5, yawAccel: 6.2, targetSpeed: burst + desSpd, speedRate: 3.4, rollGain: 0.16, maxRoll: 0.34});
  a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
  a.x += a.vx * dt; a.z += a.vz * dt;

  const bed = cachedLandHeight(a, land); a.bedY = bed;
  const waterY = waterHeightAtFn(sea, land, a.x, a.z);
  if (!isPlaced && waterY - bed < 0.11) {
   outsideHabitat(a); a.y = bed + 0.015;
  } else if (waterY - bed >= 0.11) {
   const top = Math.min(waterY,seaLevel)-.065;
   const cruiseBand = .42 + .18*Math.sin(time*.48 + idNum);
   swimDepth(a,dt,bed,top,preyY ?? bed+(top-bed)*(a.state === 'evading' ? .2 : cruiseBand));
  } else {
   a.y = bed + 0.04;
  }
  solveFishSpine(a, dt, a.speed, a.smoothYawRate, a.cStartTimer, a.cStartDir, time,ctx.wildlife);
}

// ---------------- GULF PINFISH (Lagodon rhomboides) ----------------
const marineOxygen=(a,eco)=>eco?.foodAt?.('marineOxygen',a.foodSector)??eco?.resources?.marineOxygen??1;
function aiPinfish(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, waterHeightAtFn} = ctx;
 const {idNum, prevYaw, waterClarity} = s;
 const localRaysSharks = ctx.nearList ? ctx.nearList('raysAndSharks', a) : ctx.raysAndSharks;
  const sense = stimuli ? stimuli.senseThreat(a, localRaysSharks, seaLevel) : {threat: 0};
  const burst = fishStartle(a,sense,.35,time,dt);

  const hypoxic=feedingCapacity(a.guild,marineOxygen(a,ecology))===0 && a.fear<=.35;
  const grain=hypoxic?null:investigateGrain(a,ctx);
  // Young reef fish can use an overhanging canopy when caught away
  // from bottom vegetation. The cost of the trip competes with nearby blades.
  const length=a.len*(a.sizeScale??1);
  const refuge=!hypoxic&&!grain&&a.fear<=.35&&a.lifeStage==='juvenile'&&ecology?.origins
   ?floatingCover(a,ctx,Math.min(2.25,24*length),1.2*length):null;
  const bedCover=(a.bedCanopy??1)*Math.exp(-Math.max(0,a.y-a.bedY-.18)/.28);
  const canopy=refuge&&refuge.score>bedCover+.13?refuge.site:null;
  if(refuge||a.raftShade)a.raftShade=canopy&&Math.hypot(a.x-canopy.x,a.z-canopy.z)<canopy.r&&canopy.distanceToEdge<2*length?refuge.score:0;
  if(canopy)notice(a,canopy.seed,'cover',canopy.x,canopy.y,canopy.z,refuge.score,time,.55);
  const ang = time * 0.44 + (a.phase || 0);
  const hx = isPlaced ? (a.anchorX ?? a.x) : (a.homeX ?? a.x);
  const hz = isPlaced ? (a.anchorZ ?? a.z) : (a.homeZ ?? a.z);
  const tx = canopy?canopy.x:grain?grain.x:a.fear > 0.35 ? hx : (hx + Math.cos(ang) * 1.4 + Math.sin(ang * 0.5) * 0.5);
  const tz = canopy?canopy.z:grain?grain.z:a.fear > 0.35 ? hz : (hz + Math.sin(ang * 0.85) * 1.4);
  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.25, 0.95, dt, isPlaced);
  const dx = tx - a.x, dz = tz - a.z, dm = Math.max(0.01, Math.hypot(dx, dz));
  const dirX = lerp(dx / dm, av.avoidX, av.weight * 0.85);
  const dirZ = lerp(dz / dm, av.avoidZ, av.weight * 0.85);
  const tgtSpd = canopy?Math.min(.42,dm*1.6):grain?clamp((dm-.16)*.7,0,.30):a.fear > 0.35 ? 0.62 : clamp(dm * 0.45, 0.14, 0.34);
  smoothSteer(a, Math.atan2(dirZ, dirX), dt, {maxYawRate: 2.7, yawAccel: 6.5, targetSpeed: burst + tgtSpd, speedRate: 3.5, rollGain: 0.15, maxRoll: 0.30});
  a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
  a.x += a.vx * dt; a.z += a.vz * dt;
  a.state = hypoxic?'surface-gulping':grain?'investigating':a.fear > 0.35 ? 'evading' : 'browsing';
  a.stateLabel = hypoxic?'rising for oxygen above the seagrass':grain?'watching a rolling grain':a.fear > 0.35 ? 'darting into seagrass shelter' : (waterClarity < 0.55 ? 'browsing seagrass shelter in turbid water' : 'browsing seagrass & reef');
  if(canopy){
   a.state='sheltering';
   a.stateLabel=a.raftShade?'sheltering under floating weed':'rising toward floating cover';
  }
  if (a.state === 'browsing') {
   grazeDiet(a, ctx, dt * 0.032,dt);
   if(!isPlaced && time>=(a.digestUntil??0) && a.satiation<.8){
    const nearby=ctx.nearList?.('shrimp',a)??ctx.shrimp;
    let target,nearest=.24;
    for(const p of nearby??[]){
     if(!canHunt(a,p,ecology) || (p.visibility??1)<.1)continue;
     const d=Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z);
     if(d<nearest && d<.24*preyExposure(p,ecology,a.guild)){nearest=d;target=p;}
    }
    if(target && consumePrey(a,target,.09,ctx)){
     a.stateLabel='picking a shrimp from the grass';
     notice(a,target.id,'prey',target.x,target.y,target.z,.65,time,.4);
    }
   }
  }

  const bed = cachedLandHeight(a, land); a.bedY = bed;
  const waterY = waterHeightAtFn(sea, land, a.x, a.z);
  if (!isPlaced && waterY - bed < 0.11) {
   outsideHabitat(a); a.y = bed + 0.015;
  } else if (waterY - bed >= 0.11) {
   const top = Math.min(waterY,seaLevel)-.065;
   const rise = .5+.5*Math.sin(time*.73 + idNum);
   const height = a.state === 'evading' ? .09 : .12 + .44*rise*rise;
   swimDepth(a,dt,bed,top,hypoxic?top:canopy?canopy.y-canopy.h-1.2*length:grain?grain.y+.09:bed+height, a.state === 'browsing' && rise < .35 ? .18 : 0);
  } else {
   a.y = bed + 0.04;
  }
  solveFishSpine(a, dt, a.speed, a.smoothYawRate, a.cStartTimer, a.cStartDir, time,ctx.wildlife);
}

// ---------------- SHEEPSHEAD MINNOW / KILLIFISH (Cyprinodon variegatus) ----------------
function aiKillifish(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel, swaleBasins} = ctx;
 const {idNum, prevYaw, swaleDO} = s;
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  const burst = fishStartle(a,sense,.30,time,dt);

  const basin = isPlaced ? {x: a.anchorX ?? a.x, z: a.anchorZ ?? a.z} : (a.basinX !== undefined ? {x: a.basinX, z: a.basinZ} : (swaleBasins[a.basinIdx || 0] || {x: a.homeX ?? a.x, z: a.homeZ ?? a.z}));
  const hypoxic = swaleDO < 0.45 && a.fear <= 0.30;
  const grain=hypoxic?null:investigateGrain(a,ctx);
  const ang = time * 0.55 + (a.phase || 0);
  const tx = grain?grain.x:a.fear > 0.30 ? basin.x : (basin.x + Math.cos(ang) * lerp(.16, .68, detHash(idNum * 47)));
  const tz = grain?grain.z:a.fear > 0.30 ? basin.z : (basin.z + Math.sin(ang * 1.2) * lerp(.16, .59, detHash(idNum * 31)));
  const dx = tx - a.x, dz = tz - a.z, dm = Math.max(0.01, Math.hypot(dx, dz));
  const tgtSpd = grain?clamp((dm-.16)*.7,0,.30):a.fear > 0.30 ? 0.45 : (hypoxic ? 0.14 : clamp(dm * 0.42, 0.10, 0.25));
  smoothSteer(a, Math.atan2(dz, dx), dt, {maxYawRate: 3.1, yawAccel: 7.5, targetSpeed: burst + tgtSpd, speedRate: 4.0, rollGain: 0.14, maxRoll: 0.28});
  a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
  a.x += a.vx * dt; a.z += a.vz * dt;
  a.state = grain?'investigating':a.fear > 0.30 ? 'evading' : (hypoxic ? 'surface-gulping' : 'foraging');
  a.stateLabel = grain?'watching a rolling grain':a.fear > 0.30 ? 'darting to deep pool center' : (hypoxic ? 'aquatic surface respiration (low swale O2)' : 'foraging swale pool');

  let bedNow = cachedLandHeight(a, land);
  if (!isPlaced && bedNow >= seaLevel - 0.11) {
   a.x = lerp(a.x, basin.x, dt * 3.0); a.z = lerp(a.z, basin.z, dt * 3.0);
   bedNow = cachedLandHeight(a, land);
  }
  a.bedY = bedNow;
  const swaleTop = Math.min(seaLevel,ctx.waterHeightAtFn(ctx.sea,land,a.x,a.z))-.05;
  const wet=bedNow<seaLevel-.08 && (bedNow<=seaLevel-.16 || (land.environment?.(a.x,a.z,bedNow)?.moisture??.92)>=.84);
  if(!isPlaced && !wet)outsideHabitat(a);
  if(wet && swaleTop>bedNow+.03 && a.state==='foraging')grazeDiet(a,ctx,dt*.036,dt);
  swimDepth(a,dt,bedNow,swaleTop,hypoxic ? swaleTop : grain?grain.y+.08:bedNow + .045 + .13*(.5+.5*Math.sin(time*.87+idNum)));
  solveFishSpine(a, dt, a.speed, a.smoothYawRate, a.cStartTimer, a.cStartDir, time,ctx.wildlife);
}

// ---------------- BAY SCALLOP (Argopecten irradians — Cheng & DeMont 1996) ----------------
function aiBayScallop(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, waterHeightAtFn} = ctx;
 const {idNum, prevYaw} = s;
 const localRaysSharks = ctx.nearList ? ctx.nearList('raysAndSharks', a) : ctx.raysAndSharks;
 const localPredatorsSea = ctx.nearList ? ctx.nearList('predatorsSea', a) : ctx.predatorsSea;
 const localSwimmingCrabs = ctx.nearList ? ctx.nearList('swimmingCrabs', a) : ctx.swimmingCrabs;
  const threatPeers = localRaysSharks || localPredatorsSea || [];
  const sense = stimuli ? stimuli.senseThreat(a, threatPeers, seaLevel) : {threat: 0, nearDist: Infinity};
  let closeThreat = sense.threat, thx = sense.threatX, thz = sense.threatZ;
  if (localSwimmingCrabs?.length) {
   for (let i = 0; i < localSwimmingCrabs.length; i++) {
    const c = localSwimmingCrabs[i];
    if (c.alive === false) continue;
    const d2 = (c.x - a.x) * (c.x - a.x) + (c.z - a.z) * (c.z - a.z);
    if (d2 < 1.15 * 1.15) {
     const sc = (1 - Math.sqrt(d2) / 1.15) * 1.1;
     if (sc > closeThreat) { closeThreat = sc; thx = c.x; thz = c.z; }
    }
   }
  }
  if (closeThreat > 0.22) {
   a.fear = Math.min(1, Math.max(a.fear, closeThreat * 1.1));
   a.threatX = thx; a.threatZ = thz;
  }

  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: clamp(a.satiation ?? a.energy, 0, 1), fatigue: a.fatigue, foodAvail: 0.84}, {wSafe: 2.9, wForage: 1.0, hysteresis: 0.16});
  a.jetCooldown = Math.max(0, (a.jetCooldown || 0) - dt);
  if ((cyber.activeDrive === 'escape' || a.fear > 0.30) && (a.jetTimer || 0) <= 0 && a.jetCooldown <= 0 && (a.fatigue || 0) < 0.72) {
   a.jetTimer = 0.88; a.jetCooldown = 1.85;
   const awayX = a.x - (a.threatX ?? a.x), awayZ = a.z - (a.threatZ ?? a.z);
   const mag = Math.hypot(awayX, awayZ);
   const jetAng = mag > 0.03 ? Math.atan2(awayZ, awayX) : (a.yaw + Math.PI);
   a.yaw = jetAng; a.vx = Math.cos(jetAng) * 0.78; a.vz = Math.sin(jetAng) * 0.78;
  }

  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  let jetAlt = 0;
  const swimming = (a.jetTimer || 0) > 0;
  if (swimming) {
   stepScallopValves(a, dt, true, time);
   a.jetTimer = Math.max(0, a.jetTimer - dt);
   a.stamina = Math.max(0, (a.stamina ?? 0.8) - dt * 0.45);
   a.fatigue = clamp(1 - a.stamina, 0, 1);
   const prog = 1 - a.jetTimer / 0.88;
   const clapPulse = Math.max(0, 0.35 - (a.valveGape || 0.18)) * 0.14;
   jetAlt = Math.sin(Math.PI * clamp(prog, 0, 1)) * 0.22 + clapPulse;
   a.x += (a.vx || 0) * dt; a.z += (a.vz || 0) * dt;
   a.vx *= Math.exp(-dt * 1.2); a.vz *= Math.exp(-dt * 1.2);
   a.state = 'jet-swimming'; a.stateLabel = 'valve-clap jet escape';
  } else {
   a.vx = 0; a.vz = 0;
   const wary=a.attention?.kind==='player'&&time<a.attention.until;
   const submerged=waterY0>land.height(a.x,a.z)+(a.height||.024)*(a.sizeScale??1);
   const filtering=submerged && (ecology?.foodAt?.('marineOxygen',a.foodSector)??1)>.02 && (a.fatigue??0)<=.55;
   if(filtering){
    stepScallopValves(a,dt,false,time);
    if(wary)a.valveGape+=((.06-a.valveGape)*(a.gazeWeight||0))*(-Math.expm1(-18*dt));
   }else a.valveGape=(a.valveGape??.16)*Math.exp(-12*dt);
   // Recovery between claps remains in the settled feeding posture.
   a.state = filtering || (a.fatigue??0)>.55?'filter-feeding':'resting';
   a.stateLabel = !filtering?'valves closed on the bed':wary?'drawing valves together':'filter-feeding on seagrass bed';
   if(filtering)grazeDiet(a, ctx, dt * 0.042*(wary?.45:1),dt);
  }

  const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.20, 0.65, dt, isPlaced);
  if (swimming && av.weight > 0.1) { a.vx += av.avoidX * 0.35 * dt; a.vz += av.avoidZ * 0.35 * dt; }
  const bedNow = land.height(a.x,a.z);
  const waterNow = waterHeightAtFn(sea, land, a.x, a.z);
  a.bedY = bedNow;
  a.speed = Math.hypot(a.vx || 0, a.vz || 0);
  if (!isPlaced && waterNow - bedNow < 0.08) outsideHabitat(a);
  const effH = (a.height || 0.024) * (a.sizeScale ?? 1);
  const minCenterY = bedNow + Math.max(.01,effH * .39);
  const maxCenterY = waterNow - bedNow > 0.12 ? Math.max(minCenterY + 0.01, waterNow - 0.07) : minCenterY + 0.25;
  a.y = clamp(minCenterY + jetAlt, minCenterY, maxCenterY);
  a.jetLift = a.y - minCenterY;
  a.pitch = swimming ? -0.18 - 0.12 * Math.sin(time * 22 + idNum) : 0.04;
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- SANDERLING (Calidris alba — Myers, Connors & Pitelka 1979 swash PCT) ----------------
function aiSanderling(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, prevYaw, bedRaw, upwindYaw, ecoTide, rainInt} = s;
 const localW = _localW;
 const localMoleCrabs = ctx.nearList ? ctx.nearList('moleCrabs', a) : ctx.moleCrabs;
 const localSnails = ctx.nearList ? ctx.nearList('snails', a) : ctx.snails;
 const localHoppers = ctx.nearList ? ctx.nearList('hoppers', a) : ctx.hoppers;
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  if (sense.threat > 0.28) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.1));
   a.threatX = sense.threatX;
   a.threatZ = sense.threatZ;
  }
  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  const bed0 = land.height(a.x, a.z);
  const inSwashBand = waterY0 - bed0 >= -0.10 && waterY0 - bed0 <= 0.04;
  const ebbTide = ecoTide?.phaseLabel === 'ebb' || (ecoTide?.astroTideM ?? 0) < -0.04;
  const springHighRoost = (ecoTide?.astroTideM ?? 0) > 0.16 && (ecoTide?.springNeap ?? 0) > 0.65 && a.energy > 0.62;
  const sandFood = clamp((inSwashBand ? 0.86 : 0.58) + (ebbTide ? 0.12 : 0), 0.25, 1.0);
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: sandFood}, {wSafe: 2.7, wForage: 1.35, wRest: 1.15, satiatedRest: 0.62, hysteresis: 0.14});

  const flooded = waterY0-bed0 > (a.height || .055)*1.45;
  if ((flooded && (!a.airborne || a.flightTimer < .3)) || (cyber.activeDrive === 'escape' && !a.airborne && a.fear > 0.44)) {
   a.flightTimer = 2.6;
   a.airborne = true;
   a.flightAlt = 1.45 + detHash(idNum * 73) * 0.85;
  }
  if ((a.flightTimer || 0) > 0) a.flightTimer = Math.max(0, a.flightTimer - dt);

  let probing = false;
  a.preening = false;
  const waterY = waterY0;
  const bedHere = bed0;
  const waterDepth = waterY - bedHere;
  if(!isPlaced&&waterDepth<=.016&&probeSpawn(a,dt,ctx))return;

  if (a.airborne && ((a.flightTimer || 0) > 0 || a.fear > 0.30)) {
   const flyAng = (a.castBias || 1) > 0 ? Math.atan2(land.alongZ || 1, land.alongX || 0) : Math.atan2(-(land.alongZ || 1), -(land.alongX || 0));
   const orbitAlong = (a.anchorAlong ?? a.homeAlong ?? alongWorldFn(land, a.anchorX ?? a.x, a.anchorZ ?? a.z)) + Math.sin(time * 0.7 + idNum) * 9.0;
   const [tx, tz] = isPlaced ? [a.anchorX ?? a.x, a.anchorZ ?? a.z] : worldAtShoreFn(land, flooded ? 4 : 0.8 + Math.sin(time * 0.5 + idNum) * 1.5, orbitAlong);
   const dx = tx - a.x + Math.cos(flyAng) * 0.3, dz = tz - a.z + Math.sin(flyAng) * 0.3;
   smoothSteer(a, Math.atan2(dz, dx), dt, {maxYawRate: 3.4, yawAccel: 6.5, targetSpeed: 4.6, speedRate: 3.8, rollGain: 0.18, maxRoll: 0.36});
   a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.18;
   a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.18;
   a.x += a.vx * dt;
   a.z += a.vz * dt;
   a.speed = Math.hypot(a.vx, a.vz);
   a.state = 'flushing';
   a.stateLabel = 'wheeling along surf line';
  } else if (waterDepth < .016 && (cyber.activeDrive === 'rest' || localW.saltation > 0.45 || springHighRoost || rainInt > 0.45) && a.fear < 0.25) {
   a.airborne = false;
   let rx = isPlaced ? (a.anchorX ?? a.x) : (a.roostX ?? a.x);
   let rz = isPlaced ? (a.anchorZ ?? a.z) : (a.roostZ ?? a.z);
   if (!isPlaced && (localW.saltation > 0.45 || rainInt > 0.45)) {
    const lee = leewardShelterGradient(land, a.x, a.z, 4.5);
    const wShift = Math.max(localW.saltation, rainInt * 0.8);
    rx += lee.gx * 3.5 * wShift;
    rz += lee.gz * 3.5 * wShift;
   }
   const dx = rx - a.x, dz = rz - a.z;
   const distR = Math.hypot(dx, dz);
   if (distR > 0.45 && !isPlaced) {
    a.vx = lerp(a.vx || 0, (dx / distR) * 0.62, Math.min(1, dt * 6));
    a.vz = lerp(a.vz || 0, (dz / distR) * 0.62, Math.min(1, dt * 6));
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.speed = Math.hypot(a.vx, a.vz);
    if (a.speed > 0.04) a.yaw = Math.atan2(a.vz, a.vx);
    a.state = 'roosting-approach';
    a.stateLabel = rainInt > 0.45 ? 'trotting to lee shelter in rain' : (localW.saltation > 0.45 ? 'sheltering leeward from blowing sand' : 'trotting up berm to roost');
   } else {
    a.vx = 0; a.vz = 0; a.speed = 0;
    a.yaw = wrapAngle(a.yaw + wrapAngle(upwindYaw - a.yaw) * Math.min(1, dt * 3.5));
    a.preening = Math.sin(time * 0.55 + idNum * 2.1) > 0.72;
    a.state = 'roosting';
    a.stateLabel = rainInt > 0.45 ? 'hunkered windward in rainstorm' : (localW.saltation > 0.45 ? 'hunkered in lee shelter from saltation' : (a.preening ? 'preening windward on berm' : 'roosting windward on upper berm'));
   }
  } else {
   a.airborne = false;
   // PCT reference wet-sand water film: chase receding swash, sprint upslope from incoming surge
   const anchorAlong = isPlaced ? alongWorldFn(land, a.anchorX ?? a.x, a.anchorZ ?? a.z) : (a.homeAlong ?? alongWorldFn(land, a.x, a.z)) + Math.sin(time * 0.14 + idNum * 1.9) * 8.5;
   const anchorD = isPlaced ? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) : clamp(land.shoreDistance(a.x, a.z), -2.5, 4.8);
   const alongVecX = -INLAND_DIR_Z, alongVecZ = INLAND_DIR_X;
   let dirX = 0, dirZ = 0, tgtSpd = 0;

   const search=sanderlingDiet(ctx.ecology,a.foodSector??a.sectorKey);
   // Widen the search up the strand when buried prey are depleted.
   const extraEffort=search.beachHoppers-dietFor('shorebirds','sanderling').beachHoppers;
   const hopperRange=.45+1.35*clamp(extraEffort/.12,0,1);
   let nearPrey = null, bestPD2 = Infinity, bestCost=Infinity;
   for (const arr of [localMoleCrabs, localSnails, localHoppers]) {
    if (!arr?.length) continue;
    for (let i = 0; i < arr.length; i++) {
     const p = arr[i];
     if (p.speciesId === 'marsh-periwinkle' || p.guild==='hermitCrabs') continue;
     const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
     const hopper=p.guild==='beachHoppers';
     if(waterDepth<-.095 && !hopper)continue;
     if(d2>=(hopper?hopperRange*hopperRange:.45*.45) || !canReachFlat(a,p,ctx))continue;
     if (!canHunt(a, p, ctx.ecology) || ((p.visibility ?? 1) <= 0.1 && !probingHopper(a,p))) continue;
     const cost=d2/(search[p.guild]??.1);
     if (cost < bestCost) { bestCost=cost; bestPD2 = d2; nearPrey = p; }
    }
   }

   if (waterDepth > 0.016) {
    dirX = INLAND_DIR_X + alongVecX * (a.castBias || 1) * 0.35;
    dirZ = INLAND_DIR_Z + alongVecZ * (a.castBias || 1) * 0.35;
    tgtSpd = 1.42;
    a.state = 'outrunning-wave';
    a.stateLabel = 'sprinting upslope ahead of swash';
   } else if (waterDepth < -0.095 && nearPrey?.guild!=='beachHoppers') {
    const [wtX, wtZ] = worldAtShoreFn(land, isPlaced ? anchorD : 0.25, anchorAlong);
    dirX = wtX - a.x; dirZ = wtZ - a.z;
    tgtSpd = isPlaced && Math.hypot(dirX, dirZ) < 0.35 ? 0.18 : 0.88;
    a.state = 'chasing-swash';
    a.stateLabel = 'chasing receding swash wave';
   } else {
    const stitchOsc = Math.sin(time * 2.4 + idNum * 3.1);
    probing = !!nearPrey || stitchOsc > -0.15;
    if(nearPrey)notice(a,nearPrey.id,'prey',nearPrey.x,nearPrey.y,nearPrey.z,.65,time,.55);
    if (nearPrey && !withinStrike(a,nearPrey,ctx,bestPD2 <= 0.08 * 0.08)) {
     dirX = nearPrey.x - a.x; dirZ = nearPrey.z - a.z;
     tgtSpd = 0.62;
    } else {
     const sweepAlong = (a.castBias || 1) * (stitchOsc < 0 ? 1 : 0.35);
     dirX = alongVecX * sweepAlong - INLAND_DIR_X * 0.12;
     dirZ = alongVecZ * sweepAlong - INLAND_DIR_Z * 0.12;
     tgtSpd = probing ? 0.26 : 0.72;
    }
    a.state = probing ? 'probing' : 'scuttling';
    a.stateLabel = nearPrey?.guild==='beachHoppers'?'chasing beach hopper in wrack':probing ? 'stitch-probing wet sand' : 'trotting along swash edge';
    if (probing) {
     if (nearPrey && bestPD2 < 0.24 * 0.24 && consumePrey(a, nearPrey, 0.28, ctx, 'swash-probe')) {
      a.stateLabel = `captured ${nearPrey.commonName || 'swash invertebrate'}`;
     } else if (!nearPrey && time >= (a.digestUntil??0) && waterDepth >= -0.08) {
      const effort=grazingEffort(ctx,dt,strandMouths.shorebirds);
      for(const prey in search)graze(a,ctx,prey,dt*.015*search[prey],effort);
      a.feedTimer = Math.max(a.feedTimer || 0, 0.18);
     }
    }
   }
   const mag = Math.max(1e-4, Math.hypot(dirX, dirZ));
   a.vx = lerp(a.vx || 0, (dirX / mag) * tgtSpd, Math.min(1, dt * 8));
   a.vz = lerp(a.vz || 0, (dirZ / mag) * tgtSpd, Math.min(1, dt * 8));
   a.x += a.vx * dt;
   a.z += a.vz * dt;
   a.speed = Math.hypot(a.vx, a.vz);
   if (a.speed > 0.05) a.yaw = Math.atan2(a.vz, a.vx);
  }

  const scSz = a.sizeScale ?? 1;
  const dune = birdDuneSlope(a, land, Math.max(0.11, (a.len || 0.20) * scSz * 0.55));
  const legH = a.bipedRig?.legH || 0.046;
  const effH = (a.height || 0.055) * scSz;
  a.bedY = dune.supH;
  if (a.airborne) {
   const targetAltY = Math.max(dune.supH, seaLevel) + (a.flightAlt || 1.6);
   a.y = Math.max(Math.max(dune.supH, waterHeightAtFn(sea, land, a.x, a.z)) + 0.18, lerp(a.y || targetAltY, targetAltY, Math.min(1, dt * 3.2)));
   a.pitch = -0.06;
  } else {
   a.y = dune.supH + legH + effH * 0.54 + dune.extraClear;
   a.pitch = clamp(dune.slopePitch + (probing ? 0.24 * Math.max(0, Math.sin(time * 22 + idNum)) : 0), -0.34, 0.38);
  }
  stepBipedIK(a, dt, land, a.vx, a.vz, a.speed, a.airborne, probing, time);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- LAUGHING GULL (Leucophaeus atricilla) ----------------
function aiLaughingGull(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, waterHeightAtFn, ecology, stimuli, seaLevel, wrackDAt, wrackCenterFn, alongWorldFn, worldAtShoreFn, carcasses} = ctx;
 const {idNum, prevYaw, bedRaw, upwindYaw, rainInt} = s;
 const localW = _localW;
 const localHoppers = ctx.nearList ? ctx.nearList('hoppers', a) : ctx.hoppers;
 const localMoleCrabs = ctx.nearList ? ctx.nearList('moleCrabs', a) : ctx.moleCrabs;
 const localSnails = ctx.nearList ? ctx.nearList('snails', a) : ctx.snails;
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  if (sense.threat > 0.24) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.1));
   a.threatX = sense.threatX;
   a.threatZ = sense.threatZ;
  }
  if(ctx.nestCare&&!isPlaced&&defendNest(a,dt,ctx))return;
  const windEase = clamp(1 - localW.spd / 11, 0, 1);
  const meal=isPlaced?null:findMeal(a,carcasses,time,dt,a.state==='searching'&&a.fear<.22);
  const checkingSite=meal&&meal===a.mealMemory;
  const targetCarcass=checkingSite?null:meal;
  let targetPrey = null, bestPrD2 = 12 * 12;
  const fish=patrolDiet('laughingGulls',ecology,a.foodSector??a.sectorKey).baitfish
   ?ctx.nearList?.('forageFish',a)??ctx.forageFish:null;
  for (const arr of [localHoppers, localMoleCrabs, localSnails,ctx.nearList?.('ghostCrabs',a)??ctx.ghostCrabs,fish]) {
   if (!arr?.length || isPlaced) continue;
   for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
    if (d2 >= bestPrD2 || !canHunt(a, p, ctx.ecology) || ((p.visibility ?? 1) <= 0.12 && !probingHopper(a,p))) continue;
    if(p.guild==='baitfish'){
     const surface=waterHeightAtFn(sea,land,p.x,p.z);
     if(p.y>surface+.04 || surface-p.y>.09 || surface-land.height(p.x,p.z)>.18)continue;
    }
    if (d2 < bestPrD2 && canReachFlat(a,p,ctx)) { bestPrD2 = d2; targetPrey = p; }
   }
  }
  const egg=!isPlaced&&!meal&&!a.airborne&&broodTarget(a,ctx,bestPrD2);
  if(egg)targetPrey=egg;
  const wrackRes = ecology ? clamp((ecology.foodAt?.("wrack",a.foodSector)??ecology.resources.wrack) ?? 0.6, 0.05, 1.5) : 0.72;
  const availFood = clamp((meal ? 0.96 : 0) + (targetPrey ? 0.78 : 0) + wrackRes * 0.45, 0.25, 0.98);
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: availFood, windEase}, {wSafe: 2.5, wForage: 1.25, wRest: 1.25, wExplore: 0.65, satiatedRest: 0.68, hysteresis: 0.18});
  const breeding = activeNest(a.brood)&&(!a.brood.care||a.brood.phase!=='eggs'||tending(a));
  const galeGround = (localW.spd > 13.5 || rainInt > 0.46) && a.fear < 0.30;
  a.hood=clamp((Math.cos(2*Math.PI*((land.climate?.dayOfYear??155)-145)/365)+.32)*1.7,0,1);
  const seaY=waterHeightAtFn(sea,land,a.x,a.z);
  const wasAfloat=a.state==='afloat';
  const wasWashed=!a.airborne&&!wasAfloat&&seaY>Math.max(a.bedY??bedRaw,bedRaw)+(a.height||.11)*.86;
  const hungryChick=!isPlaced&&chickToProvision(a);
  const nearMeal=meal&&!a.airborne&&Math.hypot(meal.x-a.x,meal.z-a.z)<4;
  const resumeMeal=a.mealMemory&&meal&&(a.satiation??1)<.72&&(nearMeal||a.stamina>.20)&&cyber.activeDrive!=='escape';
  const guardEggs=breeding && a.brood.phase==='eggs' && (a.brood.care||a.energy>.48&&a.satiation>.32);
  const wantRest = ((cyber.activeDrive === 'rest'&&!resumeMeal) || guardEggs || hungryChick || galeGround || wasWashed || (wasAfloat && time<a.floatUntil)) && a.fear < 0.22;
  if(wasWashed)a.floatUntil=time+3;
  const lastY=a.y;

  let probing = false;
  a.tucked = false;
  a.preening = false;
  let landingSupport=null;
  a.onPerch=false;
  if (wantRest) {
   const targetNest = breeding && a.hasNest && !isPlaced && !galeGround;
   let rx = isPlaced ? (a.anchorX ?? a.x) : (targetNest ? (hungryChick?.x ?? a.nestX ?? a.roostX ?? a.x) : (a.roostX ?? a.x));
   let rz = isPlaced ? (a.anchorZ ?? a.z) : (targetNest ? (hungryChick?.z ?? a.nestZ ?? a.roostZ ?? a.z) : (a.roostZ ?? a.z));
   if(targetNest&&relieving(a))rx+=.38;
   const stayOnWater=(wasWashed||wasAfloat)&&seaY-bedRaw>(a.height||.11)*.38;
   const waterRest=!targetNest&&!galeGround&&!isPlaced&&a.waterRestX!==undefined;
   if(waterRest){rx=a.waterRestX;rz=a.waterRestZ;}
   let goAround=false;
   const perch=!waterRest&&!isPlaced&&!galeGround&&!targetNest&&a.perch?.read();
   if(perch){
    const wet=waterHeightAtFn(sea,land,perch.x,perch.z)>perch.y-.025;
    if(wet)a.perchRetryAt=time+.85;
    goAround=a.airborne&&(wet||time<(a.perchRetryAt??0));
    if(!wet&&time>=(a.perchRetryAt??0)){
     rx=perch.x;rz=perch.z;landingSupport=perch;
     notice(a,'roost','perch',rx,perch.y,rz,.43,time,.65);
    }
   }
   if (galeGround && !isPlaced) {
    const lee = leewardShelterGradient(land, rx, rz, 5.0);
    rx += lee.gx * 4.0;
    rz += lee.gz * 4.0;
   }
   if(goAround){
    // Fly past the flooded touchdown point with enough room to turn back.
    rx=perch.x+Math.cos(upwindYaw+Math.PI*.5)*3;
    rz=perch.z+Math.sin(upwindYaw+Math.PI*.5)*3;
    notice(a,'roost','perch',perch.x,perch.y,perch.z,.48,time,.7);
   }
   if(stayOnWater&&!landingSupport&&!(targetNest&&a.brood.care)){rx=a.x;rz=a.z;}
   const dx = rx - a.x, dz = rz - a.z;
   const dist = Math.hypot(dx, dz);
   a.landingRange=dist;
   if (goAround || dist > (landingSupport ? .18 : .55)) {
    if(a.brood?.care)familyApproach(a,dx,dz,dist,dt,localW,5.2);
    else{
     const spd = Math.min(5.2, Math.max(landingSupport ? .35 : 2.0, dist * 1.4));
     smoothSteer(a, Math.atan2(dz, dx), dt, {maxYawRate: 3.0, yawAccel: 5.5, targetSpeed: spd, speedRate: 3.2, rollGain: 0.20, maxRoll: 0.38});
     a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.20;
     a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.20;
     a.x += a.vx * dt; a.z += a.vz * dt;
     a.speed = Math.hypot(a.vx, a.vz);
    }
    a.airborne = true;
    a.state = goAround?'circling':'landing';
    a.stateLabel = goAround?'circling the flooded perch':galeGround ? 'dropping to lee shelter in gale' : (targetNest ? 'flying back to nest scrape' : 'gliding down toward roost');
   } else {
    a.airborne = false;
    a.vx = 0; a.vz = 0; a.speed = 0; a.yawVel = 0; a.smoothYawRate = 0;
    a.yaw = wrapAngle(a.yaw + wrapAngle((landingSupport&&dist>.045?Math.atan2(dz,dx):upwindYaw) - a.yaw) * Math.min(1, dt * 3.5));
    a.preening = Math.sin(time * 0.45 + idNum * 1.7) > 0.72;
    if(landingSupport){
     a.x+=dx*Math.min(1,dt*8);a.z+=dz*Math.min(1,dt*8);
     if(Math.hypot(rx-a.x,rz-a.z)<.006){a.x=rx;a.z=rz;}
    }
    if (targetNest) {
     if(a.brood.care){a.x+=dx*Math.min(1,dt*5);a.z+=dz*Math.min(1,dt*5);}
     a.tucked = a.brood.phase==='eggs'&&!relieving(a);
     a.state = a.tucked?'incubating':'brood-guard';
     a.stateLabel = a.tucked?'incubating nest scrape':relieving(a)?'relieving mate':'attending chicks';
    } else {
     a.state = 'loafing';
     a.stateLabel = galeGround ? 'sheltered low windward in storm' : (a.preening ? 'preening plumage windward' : 'loafing windward on berm');
    }
   }
  } else if ((resumeMeal||cyber.activeDrive === 'forage') && a.fear < 0.22 && (idNum % 2 === 0 || isPlaced || meal || targetPrey)) {
   let rx, rz;
   if (meal) {
    rx = meal.x; rz = meal.z;
   } else if (targetPrey) {
    rx = targetPrey.x; rz = targetPrey.z;
   } else if (isPlaced) {
    rx = a.anchorX ?? a.x; rz = a.anchorZ ?? a.z;
   } else {
    const along = (a.homeAlong ?? 0) + Math.sin(time * 0.12 + idNum) * 5.0;
    const wrD = wrackDAt ? wrackDAt(land, along, seaLevel) : lerp(1.5, 6.5, detHash(idNum * 43));
    [rx, rz] = worldAtShoreFn(land, wrD + lerp(-0.8, 1.4, detHash(idNum * 43)), along);
   }
   const dist = Math.hypot(rx - a.x, rz - a.z);
   if (dist > (meal ? 1.2 : 3.5) && a.airborne) {
    const spd = Math.min(5.2, dist * 1.2);
    smoothSteer(a, Math.atan2(rz - a.z, rx - a.x), dt, {maxYawRate: 3.0, yawAccel: 5.5, targetSpeed: spd, speedRate: 3.2, rollGain: 0.20, maxRoll: 0.38});
    a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.20;
    a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.20;
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.speed = Math.hypot(a.vx, a.vz);
    a.state = 'landing';
    a.stateLabel = targetCarcass ? 'descending to beach carcass' : 'gliding down to wrack line';
   } else {
    if(a.airborne){
     const braking=Math.min(1,.36/Math.max(.01,Math.hypot(a.vx||0,a.vz||0)));
     a.vx=(a.vx||0)*braking;a.vz=(a.vz||0)*braking;
    }
    a.airborne = false;
    const tx = (meal || targetPrey) ? rx : rx + Math.cos(time * 0.42 + idNum * 2.1) * (isPlaced ? 0.85 : 1.6);
    const tz = (meal || targetPrey) ? rz : rz + Math.sin(time * 0.42 + idNum * 2.1) * (isPlaced ? 0.85 : 1.6);
    const ldx = tx - a.x, ldz = tz - a.z;
    const ld = Math.max(0.04, Math.hypot(ldx, ldz));
    const walkSlope = birdDuneSlope(a, land, Math.max(0.24, (a.len || 0.40) * 0.65));
    let steerX = ldx / ld, steerZ = ldz / ld;
    if (walkSlope.slopeMag > 0.26) {
     const w = clamp((walkSlope.slopeMag - 0.26) * 2.4, 0, 1);
     const dMag = Math.hypot(walkSlope.downX, walkSlope.downZ) || 1;
     steerX = lerp(steerX, walkSlope.downX / dMag, w);
     steerZ = lerp(steerZ, walkSlope.downZ / dMag, w);
     const sNorm = Math.hypot(steerX, steerZ) || 1;
     steerX /= sNorm; steerZ /= sNorm;
    }
    const pace=.34*(meal?clamp((ld-.12)/.36,0,1):1);
    a.vx = lerp(a.vx || 0, steerX * pace, Math.min(1, dt * 4));
    a.vz = lerp(a.vz || 0, steerZ * pace, Math.min(1, dt * 4));
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.speed = Math.hypot(a.vx, a.vz);
    if (a.speed > 0.03) a.yaw = Math.atan2(a.vz, a.vx);
    if(checkingSite){
     a.state='searching';a.stateLabel=ld>.65?'returning to the last feeding site':'checking the feeding site';
    } else if (targetCarcass && ld < 0.48) {
     rememberMeal(a,targetCarcass,time);
     const watch=a.attention;
     if(watch?.kind==='player'&&time<watch.until&&watch.score>.56&&time>=(a.nextFoodScan??0)){
      a.pauseBiteUntil=time+.7;a.nextFoodScan=time+2.6+(a.rank??.5);
     }
     if(time<(a.pauseBiteUntil??0)){
      a.state='watching';a.stateLabel='watching beside the meal';
     }else{
      notice(a,'meal','food',targetCarcass.x,bedRaw,targetCarcass.z,.38,time,.5);
      probing = true;
      a.feedTimer = 0.45;
      scavenge(ctx, a, targetCarcass, dt);
      a.state = 'scavenging';
      a.stateLabel = 'scavenging beach carrion';
     }
    } else if (targetCarcass) {
     a.state='approaching';a.stateLabel='walking back to food';
    } else if (egg) {
     a.state='approaching';a.stateLabel='investigating an unattended scrape';
     probing=raidBrood(a,egg,ctx);
    } else if (targetPrey && ld < 0.55) {
     probing = consumePrey(a, targetPrey, 0.30, ctx, 'shore-prey');
     a.state = 'scavenging';
     a.stateLabel = probing ? `seized ${targetPrey.commonName || 'shore prey'}` : 'watching shore prey';
    } else {
     const onWrack = wrackCenterFn ? Math.abs(land.shoreDistance(a.x, a.z) - wrackCenterFn(alongWorldFn(land, a.x, a.z), seaLevel)) < 2.4 : true;
     probing = onWrack && wrackRes > 0.12 && Math.sin(time * 2.0 + idNum) > 0.25;
     if (probing) {
      a.feedTimer = 0.25;
      graze(a, ctx, 'wrack', dt * 0.045, grazingEffort(ctx,dt,2));
     }
     a.state = 'scavenging';
     a.stateLabel = 'scavenging wrack line';
    }
   }
  } else {
   a.airborne = true;
   const center = isPlaced ? {x: a.anchorX ?? a.x, z: a.anchorZ ?? a.z} : null;
   const ang = time * 0.48 + (a.phase || 0);
   let tx, tz;
   if (isPlaced) {
    const rad = 4.6 + Math.sin(ang * 1.7) * 1.4;
    tx = center.x + Math.cos(ang) * rad;
    tz = center.z + Math.sin(ang) * rad;
   } else {
    const soarD = a.band === 'bay' ? (245 + Math.cos(ang) * 12) : (-2.5 + Math.cos(ang) * 9.5);
    const soarAlong = (a.homeAlong ?? 0) + Math.sin(ang * 0.7) * 16.0;
    [tx, tz] = worldAtShoreFn(land, soarD, soarAlong);
   }
   if(cyber.activeDrive==='escape'&&Number.isFinite(a.threatX)){
    tx=a.x+(a.x-a.threatX);tz=a.z+(a.z-a.threatZ);
   }
   const flySpd = cyber.activeDrive === 'escape' ? 7.4 : 5.8;
   smoothSteer(a, Math.atan2(tz - a.z, tx - a.x), dt, {maxYawRate: 2.6, yawAccel: 4.8, targetSpeed: flySpd, speedRate: 3.0, rollGain: 0.24, maxRoll: 0.42});
   a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.22;
   a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.22;
   a.x += a.vx * dt; a.z += a.vz * dt;
   a.speed = Math.hypot(a.vx, a.vz);
   const slopeUpdraft = land.height(a.x, a.z) > seaLevel + 0.55 && localW.spd > 2.5 ? clamp((localW.spd - 2.0) * 0.04, 0, 0.25) : 0;
   if (slopeUpdraft > 0.05) a.stamina = Math.min(1, (a.stamina ?? 0.7) + dt * slopeUpdraft * 0.25);
   a.state = cyber.activeDrive === 'escape' ? 'flushing' : 'soaring';
   a.stateLabel = cyber.activeDrive === 'escape' ? 'flushing upward from threat' : (slopeUpdraft > 0.08 ? 'soaring dune ridge updrafts' : 'patrolling coastline for carrion & wrack');
  }

  const scSz = a.sizeScale ?? 1;
  const dune = birdDuneSlope(a, land, Math.max(0.24, (a.len || 0.40) * scSz * 0.65));
  const legH = a.bipedRig?.legH || 0.088;
  const effH = (a.height || 0.11) * scSz;
  a.bedY = dune.supH;
  if (a.airborne) {
   const cruiseAlt = (cyber.activeDrive === 'escape' ? 4.8 : 3.4) + Math.sin(time * 0.65 + idNum) * 0.75;
   const alt=a.state==='landing'&&wantRest?Math.min(cruiseAlt,.09+.23*a.landingRange):cruiseAlt;
   const targetY = Math.max(dune.supH, seaY) + alt;
   a.y = Math.max(dune.supH + legH, seaY+.05, lerp(a.y ?? targetY, targetY, Math.min(1, dt * 2.4)));
   a.pitch = a.state === 'landing' ? -0.24 : -0.04;
   a.headYaw = 0;
  } else if (a.tucked) {
   a.y = dune.supH + effH * 0.64 + dune.extraClear;
   a.roll = dune.slopeRoll;
   a.pitch = dune.slopePitch;
   a.headYaw = a.preening ? (1.65 + 0.22 * Math.sin(time * 6.5 + idNum)) : Math.sin(time * 0.85 + idNum * 1.3) * 0.32;
  } else {
   a.y = dune.supH + legH + effH * 0.56 + dune.extraClear;
   a.roll = dune.slopeRoll;
   a.pitch = clamp(dune.slopePitch + (probing ? 0.22 * Math.max(0, Math.sin(time * 16 + idNum)) : 0), -0.38, 0.44);
   a.headYaw = a.preening ? (1.65 + 0.22 * Math.sin(time * 6.5 + idNum)) : Math.sin(time * 0.85 + idNum * 1.3) * 0.32;
  }
  let footLand=land;
  if(a.state==='loafing'&&landingSupport){
   const support=landingSupport;
   if(plantGullOnPerch(a,support,land,a.x,a.z)){
    footLand=support;
   }else if(Math.hypot(a.x-support.x,a.z-support.z)>.006){
    a.airborne=true;a.state='landing';a.stateLabel='settling onto '+a.perch.material;
    const approachY=Math.max(support.y,dune.supH)+legH+effH*.35;
    a.y=lerp(lastY??approachY,approachY,-Math.expm1(-5*dt));
   }
  }
  if(!a.airborne){
   const water=waterHeightAtFn(sea,land,a.x,a.z);
   if(water-a.bedY>effH*(wasAfloat?.38:.85)){
    const flow=sea?.flow?.(a.x,a.z);
    const drag=-Math.expm1(-2.4*dt);
    a.swimVX=lerp(a.swimVX??0,(flow?.x??0)*.68+.012*localW.wx,drag);
    a.swimVZ=lerp(a.swimVZ??0,(flow?.z??0)*.68+.012*localW.wz,drag);
    a.vx=a.swimVX;a.vz=a.swimVZ;a.x+=dt*a.vx;a.z+=dt*a.vz;a.speed=Math.hypot(a.vx,a.vz);
    const waterline=waterHeightAtFn(sea,land,a.x,a.z);
    const radius=Math.max(.07,(a.len||.37)*.40),fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
    const bow=waterHeightAtFn(sea,land,a.x+radius*fx,a.z+radius*fz);
    const side=waterHeightAtFn(sea,land,a.x-radius*fz,a.z+radius*fx);
    a.pitch=clamp((waterline-bow)/radius,-.40,.40);a.roll=clamp((side-waterline)/radius,-.36,.36);
    a.y=Math.max(waterline+effH*.05,lerp(lastY??waterline,waterline+effH*.22,-Math.expm1(-9*dt)));
    a.onPerch=false;a.tucked=true;a.state='afloat';a.stateLabel='riding the swell with folded wings';
   }
  }
  stepBipedIK(a, dt, footLand, a.vx, a.vz, a.speed, a.airborne, probing, time);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- ROYAL TERN (Thalasseus maximus — Prey-gated plunge-diving & roosting) ----------------
// A surface swimmer can be partly in air while its lower body is
// reachable. Keep the search and the committed plunge on the same draft.
function plungeVisible(bird,p,land,surface,maxDepth,tracking=false){
 const depth=surface-p.y;
 if(depth>maxDepth)return false;
 if(!shoreSketchById.get(p.speciesId)?.swims)return depth>=(tracking?-.025:.015);
 const r=.5*p.height*(p.sizeScale??1);
 return depth>-r&&surface>p.bedY&&!obscured(land,bird,p.x,p.y,p.z);
}

function aiRoyalTern(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, prevYaw, upwindYaw, waterClarity, rainInt} = s;
 const localW = _localW;
 const localFishSurface = ctx.nearList ? ctx.nearList('fishSurface', a) : ctx.fishSurface;
 const localShrimp = ctx.nearList ? ctx.nearList('shrimp', a) : ctx.shrimp;
  a.hood=clamp((Math.cos(2*Math.PI*((land.climate?.dayOfYear??155)-130)/365)+.12)*1.8,0,1);
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  if (sense.threat > 0.28) a.fear = Math.min(1, Math.max(a.fear, sense.threat));
  if(ctx.nestCare&&!isPlaced&&defendNest(a,dt,ctx))return;
  const windEase = clamp(1 - localW.spd / 12, 0, 1);

  let detectedPrey = null;
  let bestScore = 1e9;
  const diet=patrolDiet('royalTerns',ctx.ecology,a.foodSector??a.sectorKey);
  const detR = 5.5 * clamp(1 - 0.65 * localW.surfChop, 0.22, 1.0) * clamp(0.45 + 0.68 * waterClarity, 0.35, 1.15);
  const detR2 = detR * detR;
  const maxPreyDepth = 0.52 * clamp(1 - 0.50 * localW.surfChop, 0.30, 1.0) * clamp(0.42 + 0.72 * waterClarity, 0.35, 1.15);
  if (!isPlaced) {
   for (const arr of [localFishSurface, localShrimp]) {
    if (!arr?.length) continue;
    for (let i = 0; i < arr.length; i++) {
     const p = arr[i];
     const dx = p.x - a.x, dz = p.z - a.z;
     const d2 = dx * dx + dz * dz;
     if (d2 > detR2) continue;
     if (!canHunt(a, p, ctx.ecology) || (p.visibility ?? 1) <= 0.08) continue;
     const wSurf = waterHeightAtFn(sea, land, p.x, p.z);
     const subDepth = wSurf - p.y;
     if (!plungeVisible(a,p,land,wSurf,maxPreyDepth)) continue;
     const score = (d2 + Math.max(0,subDepth) * 4.0)/(1+(diet[p.guild]??0));
     if (score < bestScore) { bestScore = score; detectedPrey = p; }
    }
   }
  }

  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: detectedPrey ? 0.92 : 0.22, windEase}, {wSafe: 2.4, wForage: 1.50, wRest: 1.25, wExplore: 0.75, satiatedRest: 0.64, hysteresis: 0.16});

  a.diveCooldown = Math.max(0, (a.diveCooldown || 0) - dt);
  if (!a.divePhase) a.divePhase = 'patrol';
  a.preening = false;
  a.tucked = false;

  const galeRoost = (localW.spd > 14.5 || rainInt > 0.48) && a.fear < 0.25 && a.divePhase === 'patrol';
  const atBrood=activeNest(a.brood)&&(!a.brood.care||a.brood.phase!=='eggs'||tending(a));
  const hungryChick=!isPlaced&&chickToProvision(a);
  if(a.billMeal>0 && !hungryChick){
   // The chick may have fledged, died or finished feeding during the trip.
   a.satiation=Math.min(1,a.satiation+a.billMeal);
   a.billMeal=0;
  }
  const rx=atBrood?(hungryChick?.x??a.nestX)+(relieving(a)?.4:0):a.roostX,rz=atBrood?(hungryChick?.z??a.nestZ):a.roostZ;
  const guardEgg=atBrood && a.brood.phase==='eggs' && (a.brood.care||a.energy>.48&&a.satiation>.32);
  const wantsRoost=(cyber.activeDrive==='rest'||guardEgg||hungryChick||galeRoost)&&a.fear<.25&&rx!==undefined;
  const roostFlooded=wantsRoost&&(waterHeightAtFn(sea,land,rx,rz)>land.height(rx,rz)+(a.height||.1)*.74 ||
   (!a.airborne && waterHeightAtFn(sea,land,a.x,a.z)>land.height(a.x,a.z)+(a.height||.1)*.74));
  const forcingFlight = roostFlooded || isPlaced || a.divePhase === 'diving' || a.divePhase === 'rising' || cyber.activeDrive === 'escape';
  if (!forcingFlight && wantsRoost) {
   const dx = rx-a.x, dz = rz-a.z;
   const dist = Math.hypot(dx, dz);
   if (dist > 0.65) {
    a.airborne = true;
    if(a.brood?.care)familyApproach(a,dx,dz,dist,dt,localW,5.6);
    else{
     const spd = Math.min(5.6, Math.max(2.0, dist * 1.4));
     smoothSteer(a, Math.atan2(dz, dx), dt, {maxYawRate: 2.8, yawAccel: 5.0, targetSpeed: spd, speedRate: 3.2, rollGain: 0.20, maxRoll: 0.36});
     a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.20;
     a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.20;
     a.x += a.vx * dt; a.z += a.vz * dt;
     a.speed = Math.hypot(a.vx, a.vz);
    }
    const supH = cachedGroundSupport(a, land, 0.08);
    a.bedY = supH;
    a.y = Math.max(supH + 0.18, waterHeightAtFn(sea,land,a.x,a.z)+.10, lerp(a.y || supH + 1.5, Math.max(supH, seaLevel) + Math.min(2.2, dist * 0.45), Math.min(1, dt * 2.5)));
    a.pitch = -0.24;
    a.headYaw = 0;
    a.state = 'landing';
    a.stateLabel = atBrood&&a.brood.care ? (hungryChick?'bringing a fish to the chick':'returning to the scrape') : galeRoost ? 'gliding to sheltered foreshore roost in gale' : 'gliding down to foreshore roost';
   } else {
    a.airborne = false;
    a.vx = 0; a.vz = 0; a.speed = 0; a.yawVel = 0; a.smoothYawRate = 0;
    a.yaw = wrapAngle(a.yaw + wrapAngle(upwindYaw - a.yaw) * Math.min(1, dt * 3.5));
    const scSz = a.sizeScale ?? 1;
    const ternDune = birdDuneSlope(a, land, Math.max(0.24, (a.len || 0.46) * scSz * 0.62));
    a.roll = ternDune.slopeRoll;
    a.pitch = ternDune.slopePitch;
    a.preening = Math.sin(time * 0.42 + idNum * 1.9) > 0.78;
    a.headYaw = a.preening ? (1.65 + 0.22 * Math.sin(time * 6.5 + idNum)) : Math.sin(time * 0.85 + idNum * 1.3) * 0.32;
    const legH = a.bipedRig?.legH || 0.068;
    const effH = (a.height || 0.10) * scSz;
    a.bedY = ternDune.supH;
    a.y = ternDune.supH + legH + effH * 0.56 + ternDune.extraClear;
    a.state = 'roosting';
    a.stateLabel = galeRoost ? 'roosting low windward in gale' : 'roosting windward in tern flock';
   }
   if(!a.airborne&&atBrood){
    a.x+=dx*Math.min(1,dt*4);a.z+=dz*Math.min(1,dt*4);
    a.tucked=a.brood.phase==='eggs'&&!relieving(a);a.state=a.tucked?'incubating':'brood-guard';a.stateLabel=a.tucked?'incubating a single egg':relieving(a)?'relieving mate':'attending chick';
    if(a.tucked)a.y=a.bedY+a.height*.62;
   }
   stepBipedIK(a, dt, land, a.vx, a.vz, a.speed, a.airborne, false, time);
   a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
   return;
  }

  a.headYaw = 0;
  a.airborne = true;
  if (a.divePhase === 'patrol') {
   const ang = time * 0.52 + (a.phase || 0);
   let tx, tz;
   if (isPlaced) {
    const cx = a.anchorX ?? a.x, cz = a.anchorZ ?? a.z;
    tx = cx + Math.cos(ang) * 5.2;
    tz = cz + Math.sin(ang * 0.9) * 5.2;
   } else {
    const pD = -13.5 + Math.cos(ang * 0.85) * 6.5;
    const pAlong = (a.homeAlong ?? 0) + Math.sin(ang * 0.65) * 16.0;
    [tx, tz] = worldAtShoreFn(land, pD, pAlong);
   }
   smoothSteer(a, Math.atan2(tz - a.z, tx - a.x), dt, {maxYawRate: 2.5, yawAccel: 4.5, targetSpeed: 6.8, speedRate: 3.2, rollGain: 0.24, maxRoll: 0.42});
   a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.20;
   a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.20;
   a.x += a.vx * dt; a.z += a.vz * dt;
   const supH = cachedGroundSupport(a, land, 0.08);
   a.bedY = supH;
   const tgtY = Math.max(supH, seaLevel) + 4.2 + Math.sin(time * 0.7 + idNum) * 0.65;
   a.y = lerp(a.y || tgtY, tgtY, Math.min(1, dt * 2.5));
   a.pitch = 0.08;
   a.y=Math.max(a.y,waterHeightAtFn(sea,land,a.x,a.z)+.16);
   a.state = 'patrolling';
   a.stateLabel = waterClarity < 0.55 ? 'scanning turbid surf for surface baitfish' : (localW.surfChop > 0.65 ? 'quartering rough chop for baitfish' : 'scanning nearshore for surface baitfish');

   if(detectedPrey)notice(a,detectedPrey.id,'prey',detectedPrey.x,detectedPrey.y,detectedPrey.z,.75,time,.6);
   // Strictly prey-gated dive trigger: zero empty-water swoops!
   if (detectedPrey && cyber.activeDrive === 'forage' && a.diveCooldown <= 0 && a.fear < 0.25 && localW.spd < 15.0) {
    a.preyTarget = detectedPrey;
    a.diveTargetX = detectedPrey.x;
    a.diveTargetZ = detectedPrey.z;
    a.divePhase = 'diving';
   }
  } else if (a.divePhase === 'diving') {
   if (a.preyTarget) {
    const p = a.preyTarget;
    const surfPrey = waterHeightAtFn(sea, land, p.x, p.z);
    if (!canHunt(a, p, ctx.ecology) || (p.visibility ?? 1) <= 0.05 ||
        !plungeVisible(a,p,land,surfPrey,maxPreyDepth,true) || p.y<land.height(p.x,p.z)) {
     a.preyTarget = null;
     a.divePhase = 'rising';
     a.diveCooldown = 2.0;
     a.state = 'climbing';
     a.stateLabel = 'aborting dive — prey sounded';
    } else {
     notice(a,p.id,'prey',p.x,p.y,p.z,.82,time,.5);
     a.diveTargetX = p.x;
     a.diveTargetZ = p.z;
    }
   }
   if (a.divePhase === 'diving') {
    const dx = (a.diveTargetX ?? a.x) - a.x;
    const dz = (a.diveTargetZ ?? a.z) - a.z;
    const hDist = Math.max(0.04, Math.hypot(dx, dz));
    const surfEst = waterHeightAtFn(sea, land, a.diveTargetX ?? a.x, a.diveTargetZ ?? a.z);
    const fallH = Math.max(0.15, a.y - (surfEst + 0.14));
    const diveTime = Math.max(0.12, fallH / 8.8);
    const horizSpd = hDist > 0.25 ? clamp(hDist / diveTime, 2.2, 8.8) : hDist * 2.5;
    smoothSteer(a, Math.atan2(dz, dx), dt, {maxYawRate: 5.5, yawAccel: 12.0, targetSpeed: horizSpd, speedRate: 11.0, rollGain: 0.16, maxRoll: 0.35});
    a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.10;
    a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.10;
    a.x += a.vx * dt; a.z += a.vz * dt;
    const sinkRate = hDist > 0.45 && fallH < hDist * 1.1 ? clamp(8.8 * (fallH / Math.max(0.35, hDist * 1.1)), 2.6, 8.8) : 8.8;
    a.y -= sinkRate * dt;
    a.pitch = 0.82;
    a.state = 'plunge-diving';
    a.stateLabel = a.preyTarget ? `plunge-diving on ${a.preyTarget.commonName || 'baitfish'}` : 'plunge-diving on fish';
    const surfY = waterHeightAtFn(sea, land, a.x, a.z);
    const supH = cachedGroundSupport(a, land, 0.08);
    a.bedY = supH;
    if (a.y <= Math.max(surfY + 0.14, supH + 0.16)) {
     a.y = Math.max(surfY + 0.10, supH + 0.16);
     stimuli?.emit(a.x, surfY, a.z, 'splash', 1.35, 5.5, 0, -4.5, 0, 0.85, a.id);
     sea?.ripple?.(a.x, a.z, 0.055, false, 4.5);
     const beforeCatch=a.satiation;
     if (a.preyTarget && a.preyTarget.alive !== false && Math.hypot(a.preyTarget.x - a.x, a.preyTarget.z - a.z) < 0.65 && consumePrey(a, a.preyTarget, 0.38, ctx, 'plunge-dive')) {
      // Set aside part of this strike before the adult digests it in flight.
      // Only the amount credited by consumePrey can travel in the bill.
      if(atBrood && a.brood.phase==='young'){
       a.billMeal=Math.min(.18,Math.max(0,a.satiation-beforeCatch));
       a.satiation-=a.billMeal;
      }
      a.stateLabel = 'climbing with silver catch';
     } else {
      a.stateLabel = 'climbing empty-billed after missed dive';
     }
     a.preyTarget = null;
     a.diveCooldown = 5.2;
     a.divePhase = 'rising';
    }
   }
  } else {
   a.x += (a.vx || 2.5) * dt;
   a.z += (a.vz || 2.5) * dt;
   a.y += 4.2 * dt;
   a.pitch = -0.34;
   a.state = 'climbing';
   if (!a.stateLabel) a.stateLabel = 'climbing from plunge dive';
   const supH = cachedGroundSupport(a, land, 0.08);
   a.bedY = supH;
   if (a.y >= Math.max(supH, seaLevel) + 3.4) a.divePhase = 'patrol';
  }

  a.speed = Math.hypot(a.vx || 0, a.vz || 0);
  if (a.speed > 0.1) a.yaw = Math.atan2(a.vz, a.vx);
  a.roll = clamp(-(a.smoothYawRate ?? a.yawRate ?? 0) * 0.22, -0.45, 0.45);
  stepBipedIK(a, dt, land, a.vx || 0, a.vz || 0, a.speed, true, false, time);
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- ATLANTIC STINGRAY (Hypanus sabinus — Cryptic burial & saltatory benthic foraging) ----------------
// Benthic hunters share the same canopy screening during search and strike.
// A ray follows the bottom. A cruising bonnethead can descend toward prey.
function bedTarget(a,groups,ctx,radius,clearance,effort){
 if(a.isPlaced || ctx.time<(a.digestUntil??0))return null;
 let best=null,cost=radius*radius;
 for(const group of groups){
  if(!group)continue;
  for(const p of group){
   const d2=(p.x-a.x)**2+(p.z-a.z)**2;
   if(d2>=cost || p.y-p.bedY>clearance)continue;
   if((p.visibility??1)<=.1 || !canHunt(a,p,ctx.ecology))continue;
   if(p.guild==='coquinaClams'?!canReachFlat(a,p,ctx):p.y>ctx.waterHeightAtFn(ctx.sea,ctx.land,p.x,p.z))continue;
   const priority=effort ? effort[p.guild]/Math.max(effort.swimmingCrabs,effort.seagrassShrimp) : 1;
   const score=(d2+(p.y-a.y)**2)/Math.max(.001,priority*preyExposure(p,ctx.ecology));
   if(score<cost){cost=score;best=p;}
  }
 }
 return best;
}

function aiStingray(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, waterHeightAtFn} = ctx;
 const {idNum, waterClarity} = s;
 const localRaysSharks = ctx.nearList ? ctx.nearList('raysAndSharks', a) : ctx.raysAndSharks;
 const localScallops = ctx.nearList ? ctx.nearList('scallops', a) : ctx.scallops;
 const localSwimmingCrabs = ctx.nearList ? ctx.nearList('swimmingCrabs', a) : ctx.swimmingCrabs;
 const localShrimp = ctx.nearList ? ctx.nearList('shrimp', a) : ctx.shrimp;
  const threatPeers = localRaysSharks ? localRaysSharks.filter(r => r.speciesId === 'bonnethead-shark') : [];
  const sense = stimuli ? stimuli.senseThreat(a, threatPeers, seaLevel) : {threat: 0};
  if (sense.threat > 0.22) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.15));
   a.threatX = sense.threatX;
   a.threatZ = sense.threatZ;
  }
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: 0.78}, {wSafe: 2.55, wForage: 1.20, wRest: 1.35, satiatedRest: 0.72, hysteresis: 0.16});

  const shX = isPlaced ? (a.anchorX ?? a.x) : (a.shelterX ?? a.x);
  const shZ = isPlaced ? (a.anchorZ ?? a.z) : (a.shelterZ ?? a.z);
  const distShelter = Math.hypot(shX - a.x, shZ - a.z);
  let desVx = 0, desVz = 0;

  if (cyber.activeDrive === 'escape' || a.fear > 0.34) {
   a.settleTimer = 0;
   const ax = a.x - (a.threatX ?? a.x);
   const az = a.z - (a.threatZ ?? a.z);
   const mag = Math.max(0.05, Math.hypot(ax, az));
   desVx = (ax / mag) * 0.92 + (shX - a.x) * 0.22;
   desVz = (az / mag) * 0.92 + (shZ - a.z) * 0.22;
   a.state = 'evading';
   a.stateLabel = 'rajiform jet burst off seabed';
  } else if ((a.settleTimer || 0) > 0) {
   a.settleTimer = Math.max(0, a.settleTimer - dt);
   a.vx = 0; a.vz = 0;
   a.state = a.settleTimer > 0.01 ? 'settling' : 'buried-resting';
   a.stateLabel = 'fluttering pectoral fins to cover disc with sand';
  } else if (cyber.activeDrive === 'rest') {
   if (distShelter > 1.25 && !isPlaced) {
    const inv = 1 / distShelter;
    desVx = (shX - a.x) * inv * 0.42;
    desVz = (shZ - a.z) * inv * 0.42;
    a.state = 'seeking-shelter';
    a.stateLabel = 'gliding to calm seagrass-edge sand shelter';
   } else if (a.state !== 'buried-resting' && Math.hypot(a.vx || 0, a.vz || 0) > 0.08) {
    a.settleTimer = 1.25;
    a.vx = 0; a.vz = 0;
    a.state = 'settling';
    a.stateLabel = 'fanning sand over disc to settle';
   } else {
    a.vx = 0; a.vz = 0;
    a.state = 'buried-resting';
    a.stateLabel = 'resting cryptically covered in sand beside seagrass';
   }
  } else {
   // Saltatory benthic electroreceptive foraging: short glides + benthic prey capture / sediment excavating
   const bout = (time + (a.phase || 0)) % 6.0;
   const shell=a.band==='bay'?'bayScallops':'coquinaClams';
   const sector=a.foodSector??a.sectorKey;
   const diet=patrolDiet('rays',ctx.ecology,sector);
   const worms=availability(ctx.ecology?.foodAt?.('bedWorms',sector)??1);
   const clams=availability(ctx.ecology?.foodAt?.(shell,sector)??1);
   // Spend more of the search gliding when the bed is depleted.
   const digging=Math.min(1,(clams*diet[shell]+worms*diet.bedWorms)/(.15+diet[shell]));
   if (bout > 6-2.1*digging && time>=(a.digestUntil??0) && !isPlaced && waterHeightAtFn(sea,land,a.x,a.z)>a.y) {
    a.vx = 0; a.vz = 0;
    a.feedTimer = 0.35;
    const effort=grazingEffort(ctx,dt,1);
    graze(a, ctx, shell, dt * 0.017,effort);
    graze(a, ctx, 'bedWorms', dt * 0.008,effort);
    a.state = 'excavating';
    a.stateLabel = 'electro-sensing & excavating benthic infauna';
   } else {
    const prey=isPlaced?null:bedTarget(a,[localScallops,localSwimmingCrabs,localShrimp,
     ctx.nearList?ctx.nearList('snails',a):ctx.snails],ctx,6.5,a.width*.38+.04);
    let tx, tz;
    if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
     tx = prey.x; tz = prey.z;
     if (Math.hypot(a.x-prey.x,a.z-prey.z) < .36 && Math.abs(a.y-prey.y)<a.width*.38) consumePrey(a, prey, 0.28, ctx, 'benthic-prey');
    } else {
     const ang = time * 0.22 + (a.phase || 0);
     if (isPlaced) {
      tx = shX + Math.cos(ang) * 2.2;
      tz = shZ + Math.sin(ang * 0.8) * 1.6;
     } else {
      tx = shX + Math.cos(ang) * 4.5;
      tz = shZ + Math.sin(ang * 1.1) * 4.5;
     }
    }
    const dx = tx - a.x, dz = tz - a.z;
    const d = Math.max(0.05, Math.hypot(dx, dz));
    const spd = clamp(d * 0.55, 0.24, 0.48);
    desVx = (dx / d) * spd;
    desVz = (dz / d) * spd;
    a.state = 'saltatory-foraging';
    a.stateLabel = waterClarity < 0.55 ? 'electro-sensing buried prey through turbid surf' : 'gliding low scanning benthic sand for prey';
   }
  }

  if (a.state === 'buried-resting' || a.state === 'settling' || a.state === 'excavating') {
   a.vx = 0; a.vz = 0; a.speed = 0; a.yawVel = 0; a.smoothYawRate = 0;
  } else {
   const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
   const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.30, 1.3, dt, isPlaced);
   const desSpd = Math.hypot(desVx, desVz);
   let tgtYaw = desSpd > 0.02 ? Math.atan2(desVz, desVx) : a.yaw;
   if (!isPlaced && av.weight > 0.02) {
    tgtYaw = Math.atan2(lerp(Math.sin(tgtYaw), av.avoidZ, av.weight), lerp(Math.cos(tgtYaw), av.avoidX, av.weight));
   }
   smoothSteer(a, tgtYaw, dt, {maxYawRate: 1.4, yawAccel: 3.6, targetSpeed: desSpd, speedRate: 2.8, rollGain: 0.14, maxRoll: 0.22});
   a.vx = Math.cos(a.yaw) * a.speed;
   a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt;
   a.z += a.vz * dt;
  }

  const scSz = a.sizeScale ?? 1;
  // Follow clearance above the moving bed. Filtering world height leaves
  // the ray hanging in space as it crosses a descending sand ripple.
  const bed = land.height(a.x,a.z);
  const depth = waterHeightAtFn(sea,land,a.x,a.z)-bed;
  if (!isPlaced && depth < .12) outsideHabitat(a);
  const height = (a.height || .045)*scSz;
  const down = ['buried-resting','resting','settling','excavating'].includes(a.state);
  const lift = down ? 0 : a.state==='evading' ? 3.1 : .48+.24*Math.sin(time*1.15+idNum);
  const rest = Math.max(.01,height*.31);
  const prior = a.bedY==null ? rest : a.y-a.bedY;
  a.bedY = bed;
  a.y = bed + clamp(lerp(prior,rest+lift*height,-Math.expm1(-6*dt)),rest,Math.max(rest,depth-.06));
  // The lower half of the disc sweeps farther than the resting body
  // sinks. The same sweep exposes prey on a feeding stop.
  if(siteFor(a,ctx)?.earth&&(a.state==='buried-resting'||a.state==='excavating')&&a.y<=bed+rest+.01*height)
   a.y-=bodyStroke(a,ctx,.19*height,dt,.5*height);
  stepRayUndulation(a, dt, a.speed, land);
}

// ---------------- JUVENILE BONNETHEAD SHARK (Sphyrna tiburo — Smooth obligate ram cruiser) ----------------
function aiBonnetheadShark(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, waterClarity} = s;
 const localSwimmingCrabs = ctx.nearList ? ctx.nearList('swimmingCrabs', a) : ctx.swimmingCrabs;
 const localShrimp = ctx.nearList ? ctx.nearList('shrimp', a) : ctx.shrimp;
  a.strikeCooldown = Math.max(0, (a.strikeCooldown || 0) - dt);
  const sense = stimuli ? stimuli.senseThreat(a, null, seaLevel) : {threat: 0};
  if (sense.threat > 0.32) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat));
   a.threatX = sense.threatX;
   a.threatZ = sense.threatZ;
  }
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: 0, foodAvail: 0.80}, {wSafe: 2.0, wForage: 1.45, wRest: 0, satiatedRest: 0, wExplore: 0.85, hysteresis: 0.15});

  const prey=!isPlaced && cyber.activeDrive==='forage' && a.fear<=.38
   ?bedTarget(a,[localSwimmingCrabs,localShrimp],ctx,8.5,Infinity,patrolDiet(a.guild,ctx.ecology,a.foodSector??a.sectorKey)):null;
  const range=prey?Math.hypot(prey.x-a.x,prey.z-a.z):Infinity;

  let desSpd = 0.64;
  let tgtYaw = a.yaw;
  if (cyber.activeDrive === 'escape' || a.fear > 0.38) {
   tgtYaw = Math.atan2(a.z - (a.threatZ ?? a.z) - INLAND_DIR_Z * 2, a.x - (a.threatX ?? a.x) - INLAND_DIR_X * 2);
   desSpd = 1.38;
   a.state = 'darting';
   a.stateLabel = 'burst swimming seaward';
  } else if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
   tgtYaw = Math.atan2(prey.z - a.z, prey.x - a.x);
   desSpd = range < 2.2 ? 1.15 : 0.86;
   if (range < .48 && Math.abs(a.y-prey.y)<.18 && a.strikeCooldown <= 0) {
    if (consumePrey(a, prey, 0.34, ctx, 'shark-strike')) a.strikeCooldown = 2.8;
   }
   a.state = 'hunting';
   a.stateLabel = prey.guild==='seagrassShrimp'?'pursuing grass shrimp':waterClarity < 0.55 ? 'tracking crab scent in turbid shallows' : 'stalking blue crab along seagrass edge';
  } else {
   const ang = time * 0.18 + (a.phase || 0);
   let tx, tz;
   if (isPlaced) {
    tx = (a.anchorX ?? a.x) + Math.cos(ang) * 3.8;
    tz = (a.anchorZ ?? a.z) + Math.sin(ang * 1.4) * 2.6;
   } else {
    const baseD = a.band === 'bay' ? (a.homeD ?? 250) : -15.5;
    [tx, tz] = worldAtShoreFn(land, baseD + Math.cos(ang * 1.1) * 5.2, (a.homeAlong ?? 0) + Math.sin(ang * 0.6) * 26.0);
   }
   tgtYaw = Math.atan2(tz - a.z, tx - a.x);
   desSpd = a.energy > 0.72 ? 0.58 : 0.74;
   a.state = 'cruising';
   a.stateLabel = 'ram-ventilating coastal cruise';
  }

  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.58, 2.8, dt, isPlaced);
  if (!isPlaced && av.weight > 0.02) {
   tgtYaw = Math.atan2(lerp(Math.sin(tgtYaw), av.avoidZ, av.weight), lerp(Math.cos(tgtYaw), av.avoidX, av.weight));
  }
  smoothSteer(a, tgtYaw, dt, {maxYawRate: 1.35, yawAccel: 2.6, targetSpeed: desSpd, speedRate: 2.0, rollGain: 0.24, maxRoll: 0.30, kp: 1.85, rateFilter: 4.0});
  a.vx = Math.cos(a.yaw) * a.speed;
  a.vz = Math.sin(a.yaw) * a.speed;
  a.x += a.vx * dt;
  a.z += a.vz * dt;

  const scSz = a.sizeScale ?? 1;
  const supBed = cachedGroundSupport(a, land, Math.max(0.14, (a.width || 0.22) * scSz * 0.75));
  const bedNow = a._gRaw ?? land.height(a.x, a.z);
  const waterNow = waterHeightAtFn(sea, land, a.x, a.z);
  a.bedY = supBed;
  if (!isPlaced && waterNow - bedNow < 0.24) outsideHabitat(a);
  const minSubY = supBed + (a.height || 0.11) * scSz * 0.78 + 0.05;
  const maxSubY = waterNow - bedNow > 0.28 ? Math.max(minSubY + 0.02, waterNow - 0.16) : minSubY + 0.15;
  const cruiseY = clamp(lerp(minSubY + 0.18, maxSubY, 0.5) + Math.sin(time * 0.65 + idNum) * 0.035, minSubY, maxSubY);
  const targetY=prey?lerp(cruiseY,clamp(prey.y+.075,minSubY,maxSubY),clamp((4-range)/2,0,1)):cruiseY;
  a.y = clamp(lerp(a.y ?? targetY, targetY, 1 - Math.exp(-3.2 * Math.max(dt, 0.001))), minSubY, maxSubY);
  a.headSweep = Math.sin((a.fishSpine?.swimPhase || 0) - 0.8) * 0.055;
  solveFishSpine(a, dt, a.speed, a.smoothYawRate, a.cStartTimer, a.cStartDir, time,ctx.wildlife);
}

// ---------------- VARIABLE COQUINA CLAM (Donax variabilis — Swash tidal migrator) ----------------
function aiCoquinaClam(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, stimuli, seaLevel, alongWorldFn, worldAtShoreFn, waterHeightAtFn} = ctx;
 const {idNum, prevYaw, bedRaw} = s;
 const localW = _localW;
 const localGhostCrabs = ctx.nearList ? ctx.nearList('ghostCrabs', a) : ctx.ghostCrabs;
 const seaShift = -seaLevel * 7.0;
 const sense = stimuli ? stimuli.senseThreat(a, localGhostCrabs, seaLevel) : _senseEmpty;
 let flowSurf = 0;
 if (sea?.flow) {
  const sf = sea.flow(a.x, a.z);
  flowSurf = (sf.x * INLAND_DIR_X + sf.z * INLAND_DIR_Z) * 0.45;
 }
 const waveSurge = Math.sin(time * 0.90 + (a.homeAlong || 0) * 0.18) * (1.2 + 0.3 * localW.surfChop) + flowSurf;
 const waterY = waterHeightAtFn(sea, land, a.x, a.z);
 const waterDepth = waterY - bedRaw;

  if (sense.threat > 0.22) a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.1));
  // Anchored clams can filter below the tumbling zone too.
  const open = waterDepth > 0.015 && a.fear < 0.25;
  // A returning wave can uncover a clam before its siphons resume feeding.
  const filtering = open && (a.burrowDepth??0)<=.010 && (ctx.ecology?.foodAt?.('marineOxygen',a.foodSector)??1)>.02;
  if (filtering) grazeDiet(a, ctx, dt * 0.035, dt);
  const swimmingWash = open && waterDepth < 0.22;
  if (swimmingWash) {
   const targetD = isPlaced ? land.shoreDistance(a.anchorX ?? a.x, a.anchorZ ?? a.z) + waveSurge * 0.25 : (seaShift + (a.dOffset || 0) * 0.45 + waveSurge);
   const [tx, tz] = worldAtShoreFn(land, targetD, a.homeAlong ?? alongWorldFn(land, a.x, a.z));
   const nextX = lerp(a.x, tx, Math.min(1, dt * 1.5));
   const nextZ = lerp(a.z, tz, Math.min(1, dt * 1.5));
   a.vx = (nextX - a.x) / Math.max(1e-3, dt);
   a.vz = (nextZ - a.z) / Math.max(1e-3, dt);
   a.x = nextX; a.z = nextZ;
   a.burrowDepth = bodyStroke(a,ctx,lerp(a.burrowDepth || 0, 0, Math.min(1, dt * 4.5)),0);
   a.state = 'swash-emerging';
   a.stateLabel = 'tumbling cleanly in thin swash';
   a.pitch = lerp(a.pitch || 0, 0.15, Math.min(1, dt * 5));
  } else {
   a.vx = 0; a.vz = 0;
   const targetBurrow = (a.fear > 0.25 || waterDepth <= 0.015) ? 0.022 : 0.006;
   a.burrowDepth=bodyStroke(a,ctx,lerp(a.burrowDepth || 0,targetBurrow,Math.min(1,dt*4.8)),dt,targetBurrow);
   a.state = a.burrowDepth > 0.010 ? 'burrowing' : filtering ? 'filter-feeding' : 'resting';
   a.stateLabel = a.burrowDepth > 0.010 ? 'burrowing rapidly foot-first in wet sand' : filtering ? 'filtering while anchored in foreshore sand' : 'anchored in foreshore sand';
   a.pitch = lerp(a.pitch || 0, a.burrowDepth > 0.010 ? 0.72 : 0.18, Math.min(1, dt * 5));
  }
  a.speed = Math.hypot(a.vx || 0, a.vz || 0);
  const bedNow = swimmingWash ? cachedLandHeight(a, land) : bedRaw;
  const supH = cachedGroundSupport(a, land, Math.max(0.024, (a.len || 0.016) * 1.1));
  a.bedY = bedNow;
  const effH = (a.height || 0.008) * (a.sizeScale ?? 1);
  a.y = (a.burrowDepth > 0.002 ? bedNow : Math.max(bedNow, supH)) + effH * 0.65 - (a.burrowDepth || 0);
  a.yaw = Math.atan2(-INLAND_DIR_Z, -INLAND_DIR_X) + Math.sin(idNum) * 0.25;
  a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

// ---------------- THIN-STRIPED HERMIT CRAB (Clibanarius vittatus — Shell-carrying scavenger) ----------------
function aiHermitCrab(a, dt, ctx, isPlaced, s) {
 const {time, land, stimuli, seaLevel, worldAtShoreFn, carcasses} = ctx;
 const {nearList, birds} = ctx;
 const localW = _localW;
 const localGhostCrabs = nearList ? nearList('ghostCrabs', a) : ctx.ghostCrabs;
  const threatPeers = localGhostCrabs || [];
  const sense = stimuli ? stimuli.senseThreat(a, threatPeers, seaLevel) : {threat: 0};
  const groundThreat=sense.threat,groundX=sense.threatX,groundZ=sense.threatZ;
  const birdSense = stimuli && birds?.length ? stimuli.senseThreat(a, nearList ? nearList('birds', a) : birds, seaLevel) : {threat: 0};
  const combThreat = Math.max(groundThreat, birdSense.threat);
  if (combThreat > 0.24) {
   a.fear = Math.min(1, Math.max(a.fear, combThreat * 1.15));
   a.threatX = birdSense.threat > groundThreat ? birdSense.threatX : groundX;
   a.threatZ = birdSense.threat > groundThreat ? birdSense.threatZ : groundZ;
  }
  // A submerged hunter across a dry ridge cannot trigger withdrawal.
  const hunters=nearList ? nearList('predatorsSea',a) : ctx.predatorsSea;
  for(const p of hunters??[]){
   if((p.guild!=='swimmingCrabs' && p.guild!=='surfFish') || p.alive===false || p.isPlaced || p.carried || (p.visibility??1)<.1)continue;
   const d=Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z);
   if(d>(p.guild==='surfFish'?.72:.38) || !canReachFlat(p,a,ctx))continue;
   a.fear=Math.max(a.fear,.55);
   break;
  }
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: 0.75}, {wSafe: 2.8, wForage: 1.15, wRest: 1.10, satiatedRest: 0.70, hysteresis: 0.16});

  const threatened=a.fear>.28 || cyber.activeDrive==='escape';
  const goal=!threatened&&!(a.shellWait>0)&&a.energy>.4&&localW.saltation<=.55&&seekHouse(a,ctx);
  const wait=threatened?1.2:Math.max(0,(a.shellWait??0)-dt);
  let car=null,bestC2=4*4;
  const grazer=a.speciesId===bayHermit.id;
  if(!grazer&&!wait&&!goal&&carcasses?.length&&!isPlaced){
   for(const c of carcasses){
    if(!c||c.nutrition<=.02)continue;
    const d2=(c.x-a.x)**2+(c.z-a.z)**2;
    if(d2<bestC2){bestC2=d2;car=c;}
   }
  }
  const rest=cyber.activeDrive==='rest';
  const quiet=a.hermit&&!wait&&!goal&&(localW.saltation>.55||a.softHours>0||
   restBout(a,dt,land,car?1-Math.sqrt(bestC2)/4:0,rest,seaLevel));
  // The feet must clear the aperture before they can push on the bed.
  const lifting=!feetExposed(a);
  const L=a.len*(a.sizeScale??1);
  const grip=a.hermit&&!wait&&!quiet&&!lifting?stanceGrip(a,land):1;
  // Limit stride frequency and yaw to what the planted legs can deliver.
  const pace=a.hermit?Math.min(1,L/.035)*grip:1;
  a.shellWait=wait;
  if (wait>0||quiet) {
   withdrawHermit(a,wait);
  } else if (lifting) {
   a.retracted=false;
   a.vx=a.vz=a.speed=0;
   a.state='emerging';a.stateLabel='testing the ground outside the shell';
  } else if (goal) {
   notice(a,goal.address,'shell',goal.x,goal.y,goal.z,.62,time,.45);
   const dx=goal.x-a.x,dz=goal.z-a.z,d=Math.hypot(dx,dz),yaw=Math.atan2(dz,dx);
   const speed=.095*pace*Math.sqrt(a.sizeScale)*Math.max(0,Math.cos(yaw-a.yaw));
   smoothSteer(a,yaw,dt,{maxYawRate:2.8*grip,yawAccel:6,targetSpeed:Math.min(d*2,speed),speedRate:5,rollGain:.05});
   a.vx=Math.cos(a.yaw)*a.speed;a.vz=Math.sin(a.yaw)*a.speed;
   a.x+=a.vx*dt;a.z+=a.vz*dt;
   a.retracted=false;a.state='inspecting-shell';a.stateLabel='approaching an empty shell';
  } else if (!a.hermit && (rest || localW.saltation > 0.55)) {
   a.retracted = false;
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.state = 'resting';
   a.stateLabel = 'resting at waterline tide margin';
  } else {
   a.retracted = false;
   let tx, tz;
   if (car) {
    tx = car.x; tz = car.z;
    if(a.hermit)notice(a,car.id,'food',car.x,car.y??a.bedY,car.z,.55,time,.45);
    const reach=a.hermit?Math.min(.20,.76*L+(car.radius??.035)):.20;
    if (bestC2 < reach*reach) {
     scavenge(ctx, a, car, dt);
    }
   } else {
    const ang = time * 0.22 + (a.phase || 0);
    const targD = a.band === 'bay' ? (a.homeD ?? 242) : lerp(-0.2, 2.6, 0.5 + 0.5 * Math.sin(ang * 0.5));
    [tx, tz] = isPlaced ? [(a.anchorX ?? a.x) + Math.cos(ang) * 0.8, (a.anchorZ ?? a.z) + Math.sin(ang) * 0.8] : worldAtShoreFn(land, targD, (a.homeAlong ?? 0) + Math.sin(ang) * 2.5);
   }
   // Resolve blade encounters at meadow-patch scale. At a loaded stance
   // the smaller claw samples the local film. An exposed or retracted
   // animal, bare sediment and a depleted food patch yield no bite.
   let scraping=0;
   if(grazer&&grip>0){
    const claw=a.crabRig?.claws.find(f=>f.side<0);
    const stock=ctx.ecology?.foodAt('epiphytes',a.foodSector??a.sectorKey)??0;
    if(claw&&claw.tipY<seaLevel&&stock>.02){
     const {tipX:x,tipY:y,tipZ:z}=claw;
     const cover=meadowSite(land,x,z).cover;
     const leaves=bladeAccess(a.bedCanopy??ctx.ecology.canopyAt(a.foodSector??a.sectorKey));
     scraping=grip*cover*leaves;
     if(scraping>0)notice(a,a.foodSector??a.sectorKey,'food',x,y,z,.37+scraping*.42,time,.35);
    }
   }
   const browse=1/(1+4*scraping);
   smoothSteer(a, Math.atan2(tz - a.z, tx - a.x), dt, {maxYawRate: 2.2*grip, yawAccel: 4.5, targetSpeed: pace*browse*(car ? 0.11 : 0.075), speedRate: 3.5, rollGain: 0.05});
   a.vx = Math.cos(a.yaw) * a.speed;
   a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt; a.z += a.vz * dt;
   if(scraping>0)grazeDiet(a,ctx,dt*.022*scraping,dt);
   else if(!car&&!grazer)grazeDiet(a,ctx,dt*.022,dt);
   a.state = 'foraging';
   a.stateLabel = grazer?(scraping>0?'scraping algae from seagrass':'searching for seagrass'):car ? 'scavenging carrion along foreshore' : 'grazing at the waterline';
  }
  const scSz = a.sizeScale ?? 1;
  const supBed = a.hermit?cachedLandHeight(a,land):cachedGroundSupport(a, land, Math.max(0.032, (a.len || 0.028) * scSz * 1.1));
  a.bedY = supBed;
  const effH = (a.height || 0.018) * scSz;
  a.y = supBed + (a.hermit?effH*.58:Math.max(0.008, effH * 0.58));
  if (a.crabRig) stepCrabIK(a, dt, land, a.vx, a.vz, a.speed, false, a.retracted ? 1 : 0, time);
}

// ---------------- EASTERN BEACH TIGER BEETLE (Habroscelimorpha dorsalis — Stop-and-go hunter) ----------------
function aiTigerBeetle(a, dt, ctx, isPlaced, s) {
 const {time, land, stimuli, seaLevel, nearList, birds, worldAtShoreFn} = ctx;
 const {idNum, duneStab, rainInt} = s;
 const localW = _localW;
 const localDunePrey = nearList ? nearList('dunePrey', a) : ctx.dunePrey;
  const localBirds = nearList ? nearList('birds', a) : birds;
  const localLizards = nearList ? nearList('dunePredators', a) : ctx.dunePredators;
  const crabs=nearList ? nearList('ghostCrabs',a) : ctx.ghostCrabs;
  const peerList=[...(localBirds??[]),...(localLizards??[])];
  for(const crab of crabs??[]){
   if(crab.isPlaced || crab.visibility<=.05 || (crab.x-a.x)**2+(crab.z-a.z)**2>2.3**2)continue;
   if(canHunt(crab,a,ctx.ecology))peerList.push(crab);
  }
  const sense = stimuli ? stimuli.senseThreat(a, peerList, seaLevel) : {threat: 0};
  if (sense.threat > 0.30) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.1));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }
  // A wave can reach a hunting beetle well before the mean tide rises.
  const wash=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel;
  const flooded=!isPlaced && wash>land.height(a.x,a.z)+.003;
  if(flooded){
   a.airborne=true;
   a.flightTimer=.45;
   a.flightAlt=.22;
  }
  if ((a.flightTimer || 0) > 0) a.flightTimer = Math.max(0, a.flightTimer - dt);
  if (a.fear > 0.44 && !a.airborne && (a.flightTimer || 0) <= 0) {
   a.airborne = true;
   a.flightTimer = 1.05;
   a.flightAlt = 0.32 + detHash(idNum * 37) * 0.14;
  }
  if (a.airborne && (a.flightTimer || 0) <= 0) a.airborne = false;

  const airTBeetle = land.climate?.airTemperature ?? 27;
  const isColdDark = (a.activity ?? 1) < beetleActivityFloor || airTBeetle < 16.5;
  const blowoutMult = 1 + 0.18 * clamp(1 - duneStab, 0, 0.6);
  if (a.airborne) {
   const ax = flooded?INLAND_DIR_X:a.x - (a.threatX ?? a.x), az = flooded?INLAND_DIR_Z:a.z - (a.threatZ ?? a.z);
   const flyYaw = Math.hypot(ax, az) > 0.02 ? Math.atan2(az, ax) : a.yaw;
   smoothSteer(a, flyYaw, dt, {maxYawRate: 6.0, yawAccel: 10.0, targetSpeed: 2.2, speedRate: 6.0, rollGain: 0.12});
   a.vx = Math.cos(a.yaw) * a.speed + localW.wx * 0.24;
   a.vz = Math.sin(a.yaw) * a.speed + localW.wz * 0.24;
   a.x += a.vx * dt; a.z += a.vz * dt;
   a.state = 'flushing';
   a.stateLabel = flooded?'flying inland from swash':'buzzing low escape flight over dry beach';
  } else if (localW.saltation > 0.40 || rainInt > 0.28) {
   const lee = leewardShelterGradient(land, a.x, a.z, 3.5, a);
   smoothSteer(a, Math.atan2(lee.gz, lee.gx), dt, {maxYawRate: 5.0, yawAccel: 9.0, targetSpeed: 0.42, speedRate: 5.0});
   a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt; a.z += a.vz * dt;
   a.state = 'wind-sheltering';
   a.stateLabel = rainInt > 0.28 ? 'sheltering under grass tuft from rain' : 'retreating leeward from blowing sand';
  } else if (isColdDark) {
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.state = 'resting';
   a.stateLabel = 'sheltered dormant during cool night';
  } else {
   // Gilbert (1997) stop-and-go sprint -> pause visual re-acquisition loop
   if (!a.runPhase) { a.runPhase = 'sprint'; a.runPauseTimer = 0.34; }
   a.runPauseTimer = (a.runPauseTimer ?? 0) - dt;
   if (a.runPauseTimer <= 0) {
    if (a.runPhase === 'sprint') {
     a.runPhase = 'pause';
     a.runPauseTimer = 0.24 + detHash(idNum * 19 + Math.floor(time * 5)) * 0.10;
    } else {
     a.runPhase = 'sprint';
     a.runPauseTimer = 0.30 + detHash(idNum * 23 + Math.floor(time * 5)) * 0.16;
    }
   }

   let prey = null, bestD2 = 3.2 * 3.2;
   if (!isPlaced && localDunePrey?.length) {
    for (let i = 0; i < localDunePrey.length; i++) {
     const p = localDunePrey[i];
     if (p === a || (p.visibility ?? 1) <= 0.1 || p.speciesId === 'tiger-beetle' || p.speciesId === 'racerunner') continue;
     const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
     if (d2 >= bestD2 || !canHunt(a,p,ctx.ecology) || !canReachFlat(a,p,ctx)) continue;
     bestD2 = d2; prey = p;
    }
   }

   if (a.runPhase === 'pause') {
    a.vx = 0; a.vz = 0; a.speed = 0;
    if(prey)notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
    const focus=a.attention;
    if(focus&&time<focus.until){
     const turn=wrapAngle(Math.atan2(focus.z-a.z,focus.x-a.x)-a.yaw);
     a.yaw=wrapAngle(a.yaw+clamp(turn,-8*dt,8*dt));
    }
    a.state = 're-acquiring';
    a.stateLabel = 'pausing to visually re-acquire prey';
   } else {
    a.state = 'hunting';
    let tx, tz;
    if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
     tx = prey.x; tz = prey.z;
     if (bestD2 < 0.15 * 0.15) consumePrey(a, prey, 0.32, ctx, 'tiger-beetle-strike');
    } else {
     const ang = Math.floor(time * 1.4 + idNum) * 1.7 + (a.phase || 0);
     const [bx, bz] = isPlaced ? [a.anchorX ?? a.x, a.anchorZ ?? a.z] : worldAtShoreFn(land, lerp(3.0, 11.0, detHash(idNum * 29)), (a.homeAlong ?? 0));
     tx = bx + Math.cos(ang) * 2.2; tz = bz + Math.sin(ang) * 2.2;
    }
    smoothSteer(a, Math.atan2(tz - a.z, tx - a.x), dt, {maxYawRate: 7.5, yawAccel: 14.0, targetSpeed: (prey ? 0.98 : 0.78) * blowoutMult, speedRate: 9.0, rollGain: 0.04});
    a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.stateLabel = prey ? `sprinting after ${prey.commonName || 'prey'}` : 'cursorial stop-and-go patrolling';
   }
  }

  const scSz = a.sizeScale ?? 1;
  const sup = cachedGroundSupport(a, land, Math.max(0.035, (a.len || 0.015) * scSz * 1.4));
  a.bedY = sup;
  const effH = (a.height || 0.0055) * scSz;
  a.y = a.airborne ? (Math.max(sup,wash??sup) + (a.flightAlt || 0.35)) : (sup + Math.max(0.006, effH * 0.72));
  a.pitch = a.airborne ? -0.10 : 0.02;
}

// ---------------- SIX-LINED RACERUNNER (Aspidoscelis sexlineata — Diurnal foredune whiptail) ----------------
function aiRacerunner(a, dt, ctx, isPlaced, s) {
 const {time, land, ecology, stimuli, seaLevel, nearList, birds, worldAtShoreFn} = ctx;
 const {duneStab, rainInt} = s;
 const order=ctx.habitatTravel?{heading:a.yaw,speed:0}:null;
 let quarry;
 function move(heading,options,distance=Infinity){
  if(order){
   order.heading=heading;
   order.speed=Math.min(options.targetSpeed,distance/Math.max(.001,dt));
   return;
  }
  smoothSteer(a,heading,dt,options);
  a.vx=Math.cos(a.yaw)*a.speed;a.vz=Math.sin(a.yaw)*a.speed;
  const step=Math.min(distance,a.speed*dt);
  a.x+=Math.cos(a.yaw)*step;a.z+=Math.sin(a.yaw)*step;
 }
 const localW = _localW;
 const localDunePrey = nearList ? nearList('dunePrey', a) : ctx.dunePrey;
  const localBirds = nearList ? nearList('birds', a) : birds;
  const sense = stimuli ? stimuli.senseThreat(a, localBirds, seaLevel) : {threat: 0};
  if (sense.threat > 0.28) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.15));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }
  const airTRace = land.climate?.airTemperature ?? 27;
  const blowoutMultRace = 1 + 0.16 * clamp(1 - duneStab, 0, 0.6);
  const thermalOk = racerunnerExposed(ecology,airTRace,a);
  const cyber = stepCyberneticLoop(a, dt, {threat: a.fear, satiation: a.energy, fatigue: a.fatigue, foodAvail: thermalOk ? 0.82 : 0.15}, {wSafe: 2.8, wForage: 1.30, wRest: 1.30, satiatedRest: 0.65, hysteresis: 0.16});

  const water=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel??0;
  const flooded=water>land.height(a.x,a.z)+.005;
  const escape=cyber.activeDrive==='escape'||a.fear>.34;
  const root=a.duneRefuge??a.refuge;
  const rootWater=root?(ctx.waterHeightAtFn?.(ctx.sea,land,root.x,root.z)??seaLevel??0):water;
  const shelter=!isPlaced && usableRefuge(ecology,a.sectorKey,root,rootWater);
  const storm=rainInt>.30 || localW.saltation>.42;
  // A chilled animal basks in place until warm enough to seek cover.
  if(flooded || (shelter && (escape || (!thermalOk && airTRace>=21.5) || storm))){
   const dx=shelter?root.x-a.x:INLAND_DIR_X,dz=shelter?root.z-a.z:INLAND_DIR_Z;
   const distance=Math.hypot(dx,dz);
   if(shelter && distance<.16 && !flooded){
    if(!order)a.vx=a.vz=a.speed=0;
    a.state=storm?'wind-sheltering':'sheltered';a.stateLabel='resting at the base of dune vegetation';
   }else{
    move(Math.atan2(dz,dx),{maxYawRate:8,yawAccel:20,targetSpeed:escape||flooded?1.85:.72,speedRate:8},distance);
    a.state=storm&&!flooded?'wind-sheltering':'sprinting-cover';a.stateLabel=flooded?'escaping rising water':'heading for vegetation';
   }
  }else if (escape) {
   const ax = a.x - (a.threatX ?? a.x) + INLAND_DIR_X * 1.5;
   const az = a.z - (a.threatZ ?? a.z) + INLAND_DIR_Z * 1.5;
   move(Math.atan2(az, ax),{maxYawRate: 5.5, yawAccel: 11.0, targetSpeed: 1.85, speedRate: 7.5, rollGain: 0.05});
   a.state = 'sprinting-cover';
   a.stateLabel = 'sprinting inland from danger';
  } else if (localW.saltation > 0.42 || rainInt > 0.30) {
   const lee = leewardShelterGradient(land, a.x, a.z, 4.5, a);
   move(Math.atan2(lee.gz, lee.gx),{maxYawRate: 4.5, yawAccel: 9.0, targetSpeed: 0.65, speedRate: 5.0});
   a.state = 'wind-sheltering';
   a.stateLabel = rainInt > 0.30 ? 'sheltering beneath scrub clump during rain' : 'sheltering leeward of foredune crest';
  } else if (!thermalOk || cyber.activeDrive === 'rest') {
   if(!order)a.vx=a.vz=a.speed=a.yawVel=a.smoothYawRate=0;
   a.state = 'basking';
   a.stateLabel = thermalOk ? 'thermoregulating sunlit on open foredune sand' : 'resting on open sand';
  } else {
   a.state = 'foraging';
   let prey = null, bestD2 = 5.5 * 5.5;
   if (!isPlaced && localDunePrey?.length) {
    for (let i = 0; i < localDunePrey.length; i++) {
     const p = localDunePrey[i];
     if (p === a || (p.visibility ?? 1) <= 0.1 || p.speciesId === 'racerunner') continue;
     const d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
     if (d2 >= bestD2 || !canHunt(a,p,ctx.ecology) || !canReachFlat(a,p,ctx)) continue;
     bestD2 = d2; prey = p;
    }
   }
   let tx, tz;
   if (prey) {
    notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.63,time,.7);
    tx = prey.x; tz = prey.z;
    if(order)quarry=prey;
    else if (bestD2 < (.25*(a.sizeScale??1))**2) consumePrey(a, prey, 0.30, ctx, 'racerunner-strike');
   } else {
    const ang = time * 0.48 + (a.phase || 0);
    [tx, tz] = isPlaced ? [(a.anchorX ?? a.x) + Math.cos(ang) * 1.4, (a.anchorZ ?? a.z) + Math.sin(ang * 1.3) * 1.4] : worldAtShoreFn(land, clamp(20 + Math.cos(ang * 0.9) * 8.5, 11, 35), (a.homeAlong ?? 0) + Math.sin(ang * 0.7) * 9.0);
   }
   const approach=quarry?Math.max(0,Math.sqrt(bestD2)-.25*a.len*(a.sizeScale??1)):Infinity;
   move(Math.atan2(tz - a.z, tx - a.x),{maxYawRate: 4.5, yawAccel: 9.0, targetSpeed: Math.min((prey ? 0.88 : 0.56) * blowoutMultRace,approach*13), speedRate: 5.5, rollGain: 0.06});
   a.stateLabel = prey ? `pursuing ${prey.commonName || 'dune arthropod'}` : 'wide-foraging sunlit foredune sand';
  }

  if(order){
   driveReptile(a,dt,ctx,order);
   if(quarry&&mouthContact(a,quarry))consumePrey(a,quarry,.30,ctx,'racerunner-strike');
   return;
  }
  const scSz = a.sizeScale ?? 1;
  const sup = cachedGroundSupport(a, land, Math.max(0.07, (a.len || 0.17) * scSz * 0.45));
  a.bedY = sup;
  const effH = (a.height || 0.017) * scSz;
  a.y = sup + Math.max(0.010, effH * 0.68);
  solveLizardSpine(a, dt, a.speed, a.smoothYawRate, land);
}

// ---------------- DAGGERBLADE GRASS SHRIMP (Palaemonetes pugio — Seagrass caridoid tail-flipper) ----------------
function aiGrassShrimp(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, waterHeightAtFn} = ctx;
 const {idNum} = s;
 const localPredatorsSea = ctx.nearList ? ctx.nearList('predatorsSea', a) : ctx.predatorsSea;
  a.flipCooldown = Math.max(0, (a.flipCooldown || 0) - dt);
  a.tailFlipTimer = Math.max(0, (a.tailFlipTimer || 0) - dt);
  const sense = stimuli ? stimuli.senseThreat(a, localPredatorsSea, seaLevel) : {threat: 0};
  if (sense.threat > 0.22) {
   a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.2));
   a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  }
  if ((a.fear > 0.28 || sense.nearDist < 1.3) && a.tailFlipTimer <= 0 && a.flipCooldown <= 0) {
   a.tailFlipTimer = 0.28;
   a.flipCooldown = 1.5;
   const toThreatX = (a.threatX ?? a.x) - a.x, toThreatZ = (a.threatZ ?? a.z) - a.z;
   if (Math.hypot(toThreatX, toThreatZ) > 0.03) a.yaw = Math.atan2(toThreatZ, toThreatX); // face threat while tail-flipping backward away
   a.vx = -Math.cos(a.yaw) * 1.25;
   a.vz = -Math.sin(a.yaw) * 1.25;
  }

  const waterY0 = waterHeightAtFn(sea, land, a.x, a.z);
  if (a.tailFlipTimer > 0) {
   a.tailFlex = 1.0;
   a.x += (a.vx || 0) * dt; a.z += (a.vz || 0) * dt;
   a.speed = Math.hypot(a.vx || 0, a.vz || 0);
   a.state = 'tail-flipping';
   a.stateLabel = 'caridoid backward tail-flip escape';
  } else {
   a.tailFlex = lerp(a.tailFlex || 0, 0, Math.min(1, dt * 8));
   const ang = time * 0.55 + (a.phase || 0);
   const gx = (a.homeX ?? a.x) + Math.cos(ang) * (isPlaced ? 0.55 : 1.1);
   const gz = (a.homeZ ?? a.z) + Math.sin(ang * 1.2) * (isPlaced ? 0.55 : 1.1);
   let tgtYaw = Math.atan2(gz - a.z, gx - a.x);
   const av = avoidShallowGradient(a, land, seaLevel, waterY0, 0.22, 0.7, dt, isPlaced);
   if (!isPlaced && av.weight > 0.05) {
    tgtYaw = Math.atan2(lerp(Math.sin(tgtYaw), av.avoidZ, av.weight), lerp(Math.cos(tgtYaw), av.avoidX, av.weight));
   }
   smoothSteer(a, tgtYaw, dt, {maxYawRate: 3.5, yawAccel: 7.0, targetSpeed: 0.12, speedRate: 4.5, rollGain: 0.04});
   a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt; a.z += a.vz * dt;
   grazeDiet(a, ctx, dt * 0.032,dt);
   a.state = 'grazing';
   a.stateLabel = 'grazing epiphytes inside seagrass canopy';
  }

  const scSz = a.sizeScale ?? 1;
  const supBed = cachedGroundSupport(a, land, Math.max(0.03, (a.width || 0.008) * scSz * 1.4));
  const bedNow = a._gRaw ?? land.height(a.x, a.z);
  const waterNow = waterHeightAtFn(sea, land, a.x, a.z);
  a.bedY = supBed;
  if (!isPlaced && waterNow - bedNow < 0.10) outsideHabitat(a);
  const effH = (a.height || 0.008) * scSz;
  const minSubY = supBed + Math.max(0.014, effH * 0.85);
  const maxSubY = waterNow - bedNow > 0.14 ? Math.max(minSubY + 0.006, waterNow - 0.075) : minSubY + 0.05;
  const targetY = clamp(supBed + 0.065 + Math.sin(time * 1.8 + idNum) * 0.025, minSubY, maxSubY);
  a.y = clamp(lerp(a.y ?? targetY, targetY, 1 - Math.exp(-5.0 * Math.max(dt, 0.001))), minSubY, maxSubY);
}

// ---------------- SALTMARSH PERIWINKLE (Littoraria irrorata — Tidal & predator climber) ----------------
function aiMarshPeriwinkle(a, dt, ctx, isPlaced, s) {
 const {time, land, sea, ecology, stimuli, seaLevel, nearList, waterHeightAtFn} = ctx;
 const {prevYaw} = s;
 const localW = _localW;
 const localSwimmingCrabs = nearList ? nearList('swimmingCrabs', a) : ctx.swimmingCrabs;
  const sense = stimuli ? stimuli.senseThreat(a, localSwimmingCrabs??[], seaLevel) : {threat: 0};
  const waterY = waterHeightAtFn(sea, land, a.x, a.z);
  const bed = land.height(a.x, a.z);
  const risingWater = waterY - bed > -0.025;
  if (sense.threat > 0.25) a.fear = Math.min(1, Math.max(a.fear, sense.threat * 1.1));

  const threat=a.fear>.30 || sense.nearDist<1.2;
  const cover=stemIntact(a.stem,ctx.marshStand)?marshCover(ecology,a.foodSector??a.sectorKey):0;
  const onStem=!isPlaced && climbStem(a,waterY,bed,cover,dt,threat);
  if(onStem){
   a.pitch=1.2;
  } else if ((risingWater || threat) && !isPlaced) {
   const e = 0.25;
   const gx = (land.height(a.x + e, a.z) - land.height(a.x - e, a.z)) / (2 * e);
   const gz = (land.height(a.x, a.z + e) - land.height(a.x, a.z - e)) / (2 * e);
   const gm = Math.hypot(gx, gz);
   const upYaw = gm > 0.01 ? Math.atan2(gz, gx) : Math.atan2(INLAND_DIR_Z, INLAND_DIR_X);
   smoothSteer(a, upYaw, dt, {maxYawRate: 2.0, yawAccel: 4.0, targetSpeed: 0.024, speedRate: 4.0});
   a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt; a.z += a.vz * dt;
   a.state = 'climbing-shelter';
   a.stateLabel = 'climbing upslope above rising tide & crabs';
  } else if (localW.spd > 10.0) {
   a.vx = 0; a.vz = 0; a.speed = 0;
   a.state = 'estivating';
   a.stateLabel = 'sealed in shell during gale winds';
  } else {
   const ang = time * 0.14 + (a.phase || 0);
   const home=cover>0 && Math.hypot(a.x-a.stem.x,a.z-a.stem.z)>.05;
   const yaw=home?Math.atan2(a.stem.z-a.z,a.stem.x-a.x):a.yaw+Math.sin(ang)*.35;
   smoothSteer(a, yaw, dt, {maxYawRate: 1.2, yawAccel: 3.0, targetSpeed: 0.012, speedRate: 4.0});
   a.vx = Math.cos(a.yaw) * a.speed; a.vz = Math.sin(a.yaw) * a.speed;
   a.x += a.vx * dt; a.z += a.vz * dt;
   grazeDiet(a, ctx, dt * 0.025, dt);
   a.state = 'grazing';
   a.stateLabel = 'grazing algal film along swale rim';
  }
 const scSz = a.sizeScale ?? 1;
 const sup = cachedGroundSupport(a, land, Math.max(0.03, (a.len || 0.019) * scSz * 1.4));
 a.bedY = sup;
 const effH = (a.height || 0.015) * scSz;
 a.y = sup + Math.max(0.007, effH * 0.62) + (onStem?a.climb||0:0);
 if(!onStem)a.pitch = 0.05;
 a.yawRate = wrapAngle(a.yaw - prevYaw) / Math.max(1e-3, dt);
}

const SPECIES_HANDLERS = {
 'mole-crab': aiMoleCrab,
 'beach-hopper': aiBeachHopper,
 'ghost-crab': aiGhostCrab,
 'fiddler-crab': aiFiddlerCrab,
 'gulf-marsh-fiddler': aiFiddlerCrab,
 [climber]: aiFiddlerCrab,
 [purple]: aiFiddlerCrab,
 'blue-crab': aiSwimmingCrab,
 'speckled-crab': aiSwimmingCrab,
 'sand-gnat': aiSandGnat,
 'kelp-fly': aiKelpFly, 'shore-fly': stepShoreFly,
 'dragonlet': aiDragonlet,
 'baitfish': aiBaitfish,
 ...Object.fromEntries(Object.keys(hunterProfiles).map(id=>[id,aiInshoreHunter])),
 'pompano': aiPompano,
 'pinfish': aiPinfish,
 'killifish': aiKillifish,
 'bay-scallop': aiBayScallop,
 'sanderling': aiSanderling,
 'laughing-gull': aiLaughingGull,
 'royal-tern': aiRoyalTern,
 'atlantic-stingray': aiStingray,
 'bonnethead-shark': aiBonnetheadShark,
 'coquina-clam': aiCoquinaClam,
 'hermit-crab': aiHermitCrab, 'bead-hermit': aiHermitCrab, 'bay-hermit-crab': aiHermitCrab,
 'tiger-beetle': aiTigerBeetle,
 'racerunner': aiRacerunner,
 'grass-shrimp': aiGrassShrimp,
 'marsh-periwinkle': aiMarshPeriwinkle,
};

/**
 * Update one animal's behavioral AI + IK/spine locomotion. Works identically for
 * wild ecosystem agents and placed Asset Studio animals (`isPlaced = true`).
 */
// A failed water or substrate constraint removes the local body until the
// next habitat evaluation. Display opacity by itself has no such meaning.
function outsideHabitat(a){
 a.outOfHabitat=true;
 a.visibility=0;
}

export function updateAgentAI(a,dt,ctx,isPlaced=false){
 if(a.outOfHabitat)a.outOfHabitat=false;
 const escaping=a.releaseAlarm;
 runAgentAI(a,dt,ctx,isPlaced);
 // A fresh close threat can take over from routine avoidance. Keep the
 // species' own feeding, shelter, brood and patrol choices for weaker cues.
 if(a.attention?.risk&&ctx.resolveThreat&&!escaping&&!isPlaced&&a.alive!==false&&!a.bedAnimal&&!digging(a)&&
    a.attention.kind!=='hand'&&dt>0){
  respondToCue(a,a.attention,ctx.time);
 }
 // Movement and smoothing can finish on the uphill side of the starting sample.
 if(!escaping&&!a.buzz&&!a.worm&&!a.clubbed&&!a.stride?.reptile&&!a.stride?.biped&&ctx.land && a.refuge?.gap==null&&!a.coverGoal&&!a.coverRun&&a.alive!==false && !digging(a) && Number.isFinite(a.y)){
  a.y=Math.max(a.y,cachedLandHeight(a,ctx.land)+.5*(a.height||0)*(a.sizeScale??1));
 }
 if(!a.worm&&!a.clubbed&&!a.stride?.reptile&&!a.stride?.biped)advanceGaze(a,dt,ctx.time);
}

function runAgentAI(a, dt, ctx, isPlaced) {
 if (a.energy === undefined) initAgentDrives(a);
 if (a.alive === false) return;

 const sp = a.speciesId;
 const {land, ecology} = ctx;
 const idNum = typeof a.id === 'number' ? a.id : Math.floor((a.phase || 1) * 100);
 const prevYaw = a.yaw || 0;
 const bedRaw = cachedLandHeight(a, land);
 const localW = sampleLocalWindCached(a, land, bedRaw, ctx);
 const upwindYaw = localW.spd > 0.25 ? Math.atan2(-localW.wz, -localW.wx) : prevYaw;

 if (a.feedTimer > 0) a.feedTimer = Math.max(0, a.feedTimer - dt);
 stepPhysiology(a, dt, ctx, isPlaced, localW.exp);
 if (a.alive === false) return;

 const drive=a.worm?{heading:a.yaw,speed:0,tolerance:a.len*.12}:a.stride?.reptile?{heading:a.yaw,speed:0,tolerance:a.stride.length*.062}:null;
 if(!shoreSketchById.has(sp)&&ctx.shelters?.step(a,dt,ctx.time,(a.fear??0)>.27||a.alertTimer>0,
   a.feedTimer<=0&&a.satiation<.55,drive)){
  if(drive)driveWalker(a,dt,ctx,drive);
  if(a.hermit){
   a.retracted=!!a.refuge&&!a.coverRun;
   stepCrabIK(a,dt,land,a.vx??0,a.vz??0,a.speed??0,false,0,ctx.time);
  }
  // Normal movement handlers are paused under cover. Their startle
  // timers must still wind down or a frightened resident never feeds.
  if(a.alertTimer>0)a.alertTimer=Math.max(0,a.alertTimer-dt);
  if(!a.coverRun)a.fear=Math.max(0,(a.fear??0)-dt*.45);
  return;
 }
 if(sp==='shore-fly'){stepShoreFly(a,dt,ctx,isPlaced);return;}
 if(a.arrow){swimArrow(a,dt,ctx,grazeDiet);return;}
 if(a.bedAnimal){stepBedAnimal(a,dt,ctx);return;}
 if(a.releaseAlarm){
  // Keep tracking a school swimmer through a strong alarm. Only defer
  // to the general stranding response once it lands out of the water.
  if(sp==='baitfish'&&ctx.habitatTravel&&!isPlaced&&ctx.waterHeightAtFn&&
     (a.y>bedRaw+verticalRadius(a)||ctx.waterHeightAtFn(ctx.sea,land,a.x,a.z)>bedRaw+verticalRadius(a))){
   aiBaitfish(a,dt,ctx,false,{prevYaw,bedRaw});return;
  }
  if(ctx.resolveThreat&&ctx.stimuli&&dt>0){
   const r=a.releaseAlarm,p=r.kind==='predator'&&ctx.resolveThreat(r.sourceId,r);
   ctx.stimuli.senseThreat(a,p?[p]:null,ctx.seaLevel);
   respondToCue(a,a.attention,ctx.time);
  }
  stepEscape(a,dt,ctx);return;
 }
 if(a.handMemory&&watchLanding(a,dt,ctx))return;
 if(shoreSketchById.has(sp)){stepSketch(a,dt,ctx,isPlaced,consumePrey);return;}
 if(fishers[a.guild]){
  if(a.bipedRig?.intent&&dt>0)a.bipedRig.intent.order=fishingOrder(a,ctx);
  return;
 }
 if(tidalHunters[a.guild]){huntShallows(a,dt,ctx,isPlaced,consumePrey,preyExposure);return;}
 if(barrierTraits[sp]){stepBarrierResident(a,dt,ctx,isPlaced,consumePrey);return;}
 a.fear = Math.max(0, a.fear * Math.exp(-dt * (a.alertStage === 3 ? 0.45 : 0.72)) - dt * 0.02);
 const ecoC = ecology?.cycles;
 const s = _aiState;
 s.idNum = idNum;
 s.prevYaw = prevYaw;
 s.bedRaw = bedRaw;
 s.upwindYaw = upwindYaw;
 s.ecoTide = ecology?.tide;
 const localVision=hunterProfiles[sp]||sp==='pompano'||sp==='royal-tern'||sp==='pinfish';
 const haze=localVision && ecology?.turbidityAt
  ? ecology.turbidityAt(a.foodSector,bedRaw,ctx.alongWorldFn(land,a.x,a.z),
    ctx.sea?.coastal?.land?ctx.sea.coastalAttenuation?.(a.x,a.z)?.waveFactor:undefined)
  : ecoC?.waterTurbidity;
 s.waterClarity = clamp(1 - (haze??.15), .08, .98);
 s.swaleDO = ecoC?.swaleDO ?? 0.96;
 s.duneStab = ecoC?.duneStability ?? 1.0;
 s.rainInt = clamp(ctx.weather?.rainIntensity ?? 0, 0, 1);

 switch (sp) {
  case 'mole-crab': aiMoleCrab(a, dt, ctx, isPlaced, s); break;
  case 'beach-hopper': aiBeachHopper(a, dt, ctx, isPlaced, s); break;
  case 'ghost-crab': aiGhostCrab(a, dt, ctx, isPlaced, s); break;
  case climber: case purple: case 'gulf-marsh-fiddler': case 'fiddler-crab': aiFiddlerCrab(a, dt, ctx, isPlaced, s); break;
  case 'blue-crab':
  case 'speckled-crab': aiSwimmingCrab(a, dt, ctx, isPlaced, s); break;
  case 'sand-gnat': aiSandGnat(a, dt, ctx, isPlaced, s); break;
  case 'kelp-fly': aiKelpFly(a, dt, ctx, isPlaced, s); break;
  case 'dragonlet': aiDragonlet(a, dt, ctx, isPlaced, s); break;
  case 'baitfish': aiBaitfish(a, dt, ctx, isPlaced, s); break;
  case 'red-drum': case 'spotted-seatrout': case 'southern-flounder': aiInshoreHunter(a,dt,ctx,isPlaced,s); break;
  case 'pompano': aiPompano(a, dt, ctx, isPlaced, s); break;
  case 'pinfish': aiPinfish(a, dt, ctx, isPlaced, s); break;
  case 'killifish': aiKillifish(a, dt, ctx, isPlaced, s); break;
  case 'bay-scallop': aiBayScallop(a, dt, ctx, isPlaced, s); break;
  case 'sanderling': aiSanderling(a, dt, ctx, isPlaced, s); break;
  case 'laughing-gull': aiLaughingGull(a, dt, ctx, isPlaced, s); break;
  case 'royal-tern': aiRoyalTern(a, dt, ctx, isPlaced, s); break;
  case 'atlantic-stingray': aiStingray(a, dt, ctx, isPlaced, s); break;
  case 'bonnethead-shark': aiBonnetheadShark(a, dt, ctx, isPlaced, s); break;
  case 'coquina-clam': aiCoquinaClam(a, dt, ctx, isPlaced, s); break;
  case 'bay-hermit-crab': case 'bead-hermit': case 'hermit-crab': aiHermitCrab(a, dt, ctx, isPlaced, s); break;
  case 'tiger-beetle': aiTigerBeetle(a, dt, ctx, isPlaced, s); break;
  case 'racerunner': aiRacerunner(a, dt, ctx, isPlaced, s); break;
  case 'grass-shrimp': aiGrassShrimp(a, dt, ctx, isPlaced, s); break;
  case 'marsh-periwinkle': aiMarshPeriwinkle(a, dt, ctx, isPlaced, s); break;
  default: break;
 }
}
