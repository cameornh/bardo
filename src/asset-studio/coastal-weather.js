import {projectionGLSL} from './vertex-wobble.js';
// Synoptic & mesoscale coastal weather, hurricane radial vortex (Holland 1980),
// precipitation hydrology, procedural 3D forked lightning + thunder stimuli,
// and GPU WebGL 2 rain/mist/lightning rendering for Shell Island Beach (30.13°N).
import * as T from 'three';
import {writeChannelSegments} from './lightning-view.js';
import {StormElectricity} from './lightning-discharge.js';
import {advanceCloudLayers} from './coastal-cloud-evolution.js';
import {moistureAt,moistureField} from './coastal-cloud-field.js';
import {
 DEFAULT_COASTAL_CLIMATE,solarDeclination,seasonalRegime,
 INLAND_DIR_X,
 INLAND_DIR_Z,
 ALONG_DIR_X,
 ALONG_DIR_Z
} from './coastal-climate.js';
import {wetlandGLSL} from './wetland.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);

export const WEATHER_MODES = Object.freeze([
 'steady',
 'auto',
 'fair',
 'fog',
 'cold-front',
 'thunderstorm',
 'tropical-storm',
 'hurricane'
]);

const RAIN_NEAR_COUNT = 1400;
const RAIN_FAR_COUNT = 800;
const RAIN_TOTAL_COUNT = RAIN_NEAR_COUNT + RAIN_FAR_COUNT;
const MIST_COUNT = 84;
const MAX_BOLT_SEGMENTS = 128;

// Florida Climate Center, Pensacola daylight cloudiness (29 years).
// https://climatecenter.fsu.edu/products-services/data/other-normals/cloudiness
// Clear, partly cloudy, cloudy. Normalize each row because days are rounded.
const cloudDays = [
 [8,7,16],[9,7,13],[9,8,14],[10,9,11],[9,11,11],[7,15,8],
 [4,17,10],[6,15,10],[10,11,9],[13,9,9],[11,8,11],[9,7,16]
];
const monthEnds = [31,59,90,120,151,181,212,243,273,304,334,365];

function makeRng(seed) {
 let s = (seed >>> 0) || 1;
 return () => {
  s = (s + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 };
}

function wrapDeg(deg) {
 let d = ((deg % 360) + 360) % 360;
 if (d > 180) d -= 360;
 return d;
}

// Holland (1980) analytical tropical cyclone radial pressure & gradient-wind profile.
// Winds peak sharply at r = rMaxKm, collapse inside the eye (r << rMaxKm), and spiral outward.
export function hollandHurricaneProfile(
 distKm,
 maxWindMs = 46,
 rMaxKm = 26,
 centralPressureHpa = 948,
 ambientPressureHpa = 1013.25,
 B = 1.45
) {
 const r = Math.max(0.5, Math.abs(distKm));
 const rMax = Math.max(5, rMaxKm);
 const x = Math.pow(rMax / r, B);
 const pressureHpa = centralPressureHpa + (ambientPressureHpa - centralPressureHpa) * Math.exp(-x);
 const windSpeedMs = maxWindMs * Math.sqrt(x * Math.exp(1 - x));
 const eyeClarity = clamp(1 - r / (0.58 * rMax), 0, 1);
 const eyewallBand = Math.exp(-0.5 * Math.pow((r - 1.15 * rMax) / (0.65 * rMax), 2));
 const outerBand = Math.exp(-Math.max(0, r - rMax) / (2.8 * rMax)) * (1 - 0.85 * eyeClarity);
 const rainIntensity = clamp((0.88 * eyewallBand + 0.50 * outerBand) * (1 - 0.90 * eyeClarity), 0, 1);
 const stormDarkness = clamp((0.92 * eyewallBand + 0.68 * outerBand) * (1 - 0.72 * eyeClarity), 0.12, 1);
 const lightningRate = clamp(10.5 * eyewallBand * (1 - 0.92 * eyeClarity) + 2.2 * outerBand, 0, 16);
 return {
  distKm: r,
  pressureHpa,
  windSpeedMs,
  eyeClarity,
  rainIntensity,
  stormDarkness,
  lightningRate
 };
}

// Procedural multi-forked 3D cloud-to-ground lightning channel using midpoint displacement.
export function buildLightningBolt(x, z, groundY = 0, cloudY = 175, rng = Math.random) {
 const segments = [];
 const topX = x + (rng() - 0.5) * 32;
 const topZ = z + (rng() - 0.5) * 32;
 const mainSteps = 22;
 const pts = [];
 let walkX = 0, walkZ = 0;
 for (let i = 0; i <= mainSteps; i++) {
  const t = i / mainSteps;
  const env = i === 0 || i === mainSteps ? 0 : Math.sin(t * Math.PI);
  walkX = walkX * 0.55 + (rng() - 0.5) * 14.0 * env;
  walkZ = walkZ * 0.55 + (rng() - 0.5) * 14.0 * env;
  const px = lerp(topX, x, t) + walkX;
  const py = lerp(cloudY, groundY, t);
  const pz = lerp(topZ, z, t) + walkZ;
  pts.push([px, py, pz]);
 }
 for (let i = 0; i < mainSteps; i++) {
  const a = pts[i], b = pts[i + 1];
  segments.push({
   x0: a[0], y0: a[1], z0: a[2],
   x1: b[0], y1: b[1], z1: b[2],
   radius: 0.36,
   brightness: 1.0
  });
 }
 const branchCount = 4;
 for (let bIdx = 0; bIdx < branchCount; bIdx++) {
  const anchorIdx = 3 + Math.floor(rng() * (mainSteps - 6));
  const anchor = pts[anchorIdx];
  const branchSteps = 6;
  let cx = anchor[0], cy = anchor[1], cz = anchor[2];
  const ang = rng() * TAU;
  let driftX = Math.cos(ang) * 7.5, driftZ = Math.sin(ang) * 7.5;
  for (let s = 0; s < branchSteps; s++) {
   driftX += (rng() - 0.5) * 5.2;
   driftZ += (rng() - 0.5) * 5.2;
   const nx = cx + driftX;
   const ny = cy - lerp(10, 16, rng());
   const nz = cz + driftZ;
   const fade = 1 - (s / branchSteps) * 0.68;
   segments.push({
    x0: cx, y0: cy, z0: cz,
    x1: nx, y1: ny, z1: nz,
    radius: 0.20 * fade,
    brightness: 0.66 * fade
   });
   cx = nx; cy = ny; cz = nz;
   if (cy <= groundY + 4) break;
  }
 }
 return segments;
}

function boltEnvelope(age, duration) {
 if (age < 0 || age >= duration) return 0;
 const u = age / Math.max(0.05, duration);
 // Primary return stroke + two brief dart-leader restrikes
 const s0 = Math.exp(-u * 9.5);
 const s1 = Math.exp(-Math.pow((u - 0.34) / 0.075, 2)) * 0.72;
 const s2 = Math.exp(-Math.pow((u - 0.68) / 0.085, 2)) * 0.46;
 return clamp((s0 + s1 + s2) * (1 - Math.pow(u, 3.2)), 0, 1);
}

// Fraction of the surface store per second, with ambient rain and
// drainage/evaporation as open boundaries. This is also the sign of the
// long-time solution under a constant imposed climate.
function steadyWaterRate(rainIntensity,temperature,speed){
 const loss=.055*clamp(.6+.04*temperature+.04*speed,.4,2.2);
 return rainIntensity*.18-loss;
}

export class CoastalWeatherSim {
 constructor(seed = 2187,{evolvingClouds=false,electricity=false}={}) {
  this.electricity=electricity;
  this.evolvingClouds=evolvingClouds;
  this.reset(seed, 'steady');
 }

 reset(seed = 2187, mode = 'steady', climate = null, wind = null) {
  this.seed = seed >>> 0;
  this._rng = makeRng(this.seed ^ 0x51f9a3);
  if(this.electricity)this.storm=new StormElectricity(makeRng(this.seed^0xbe559b));
  this.mode = WEATHER_MODES.includes(mode) ? mode : 'steady';
  this.regime = 'fair';
  this.phaseLabel = 'Manual steady';
  this.weatherClock = 0;
  this.synopticHours = 0;
  this.cloudLayers=null;
  this.airXKm = this.airZKm = 0;
  this.moisture = moistureField(this.seed);
  this.regimeHours = 0;
  this._weatherRandom = makeRng(this.seed ^ 0x51f9a3);

  // Tropical cyclone / front kinematic track state
  this.stormTrackKm = -40;
  this.stormRMaxKm = 26;
  this.frontPhaseHours = 0;

  // Atmospheric fields
  this.pressureHpa = 1013.25;
  this.barometricSurgeM = 0;
  this.rainRateMmHr = 0;
  this.rainIntensity = 0;
  this.surfaceWetness = 0;
  this.fuelWetness = 0;
  this.cloudCover = DEFAULT_COASTAL_CLIMATE.cloudCover;
  this.stormDarkness = 0;
  this.fogDensity = 0;
  this.eyeClarity = 0;
  this.visibilityM = 14000;
  this.shadowSoftness = DEFAULT_COASTAL_CLIMATE.cloudCover;

  // Smooth weather wind & thermodynamic deltas
  this.windSpeed = DEFAULT_COASTAL_CLIMATE.prevailingWindSpeed;
  this.windHeading = DEFAULT_COASTAL_CLIMATE.prevailingWindHeading;
  this.windTurbulence = 0.25;
  const r0 = this.windHeading * DEG;
  this.wx = this.windSpeed * Math.cos(r0);
  this.wz = this.windSpeed * Math.sin(r0);
  this.cloudDriftX = 0;
  this.cloudDriftZ = 0;
  this.tempDeltaC = 0;
  this.rhOffset = 0;
  this.targetAirTemp = DEFAULT_COASTAL_CLIMATE.airTemperature;
  this.targetRH = DEFAULT_COASTAL_CLIMATE.relativeHumidity;

  // Lightning & delayed thunder queue
  this.lightningCooldown = 2.0;
  this.lightningRatePerMin = 0;
  this.lightningFlash = 0;
  this.lightningDir = [0, 0.45, -0.89];
  this.bolts = [];
  this.flashes = [];
  this.pendingThunder = [];
  this.thunderEvents = [];
  this._lastBoltPos = [0, 0];

  this.setMode(this.mode, true);
  if(climate&&this.mode==='steady'){
   // Only world generation supplies prior conditions. A new shower in a
   // running world starts with the actual water already on both surfaces.
   this.advanceAtmosphere(0,climate,wind,1);
   const rate=steadyWaterRate(this.rainIntensity,this.targetAirTemp,this.windSpeed);
   // The clamped integrator converges to the corresponding bound and
   // fine fuel follows it. At zero net input keep the dry initial store.
   this.surfaceWetness=this.fuelWetness=rate>0?1:0;
  }
 }

 needsWaterStep(climate){
  // Include the first drop and the drying tail after the surface drains.
  return climate?.showerMmHr>0||this.rainRateMmHr>0||this.surfaceWetness>0||this.fuelWetness>1e-6;
 }

 advect(seconds,wx,wz){
  this.airXKm+=seconds*wx*.001;
  this.airZKm+=seconds*wz*.001;
 }

 setMode(mode, initial = false) {
  const m = WEATHER_MODES.includes(mode) ? mode : 'steady';
  const changed = m !== this.mode || initial;
  this.mode = m;
  if (!changed) return;
  this.regimeHours = 0;
  if (m === 'steady') {
   this.cloudLayers=null;
   this.regime = 'fair';
   this.phaseLabel = 'Manual steady';
   this.lightningRatePerMin = 0;
   return;
  }
  if (m === 'auto') {
   this.regime = 'fair';
   this._weatherDay = null;
   this._autoStart = this.weatherClock;
   this.phaseLabel = 'Auto Gulf synoptic';
   return;
  }
  this.regime = m;
  if (m === 'hurricane') {
   this.stormRMaxKm = 26;
   this.stormTrackKm = -29; // Approaching front eyewall (~1.1x Rmax) for immediate drama -> eyewall -> calm eye -> back eyewall
   this.lightningCooldown = 1.6;
  } else if (m === 'tropical-storm') {
   this.stormRMaxKm = 38;
   this.stormTrackKm = -36;
   this.lightningCooldown = 2.4;
  } else if (m === 'cold-front') {
   this.frontPhaseHours = 0.25; // Just entering pre-frontal squall line -> veering cold blowout
   this.lightningCooldown = 2.8;
  } else if (m === 'thunderstorm') {
   this.lightningCooldown = 1.1;
  } else if (m === 'fog') {
   this.lightningRatePerMin = 0;
  } else if (m === 'fair') {
   this.lightningRatePerMin = 0;
  }
 }

 _autoSky(c, dtHours) {
  // Keep a single cloud class through the daylight hours. Lightning draws
  // and frame rate must never re-roll the weather. Accelerated phenology
  // can cross several months during one solar day, so reuse its quantile.
  const day = clamp(c.dayOfYear,1,365);
  const month = monthEnds.findIndex(end => day <= end);
  if (!this._weatherDay || this._weatherDay.hour >= 24) {
   const hour = this._weatherDay ? this._weatherDay.hour % 24 : c.solarHour % 24;
   const rand = this._weatherRandom;
   this._weatherDay = {hour, quantile:rand(), event:rand(), detail:rand(), onset:rand()};
  }
  const w = this._weatherDay;
  w.hour += dtHours;
  const [clear,partly,cloudy] = cloudDays[month];
  const rank = w.quantile * (clear+partly+cloudy);
  const open = rank < clear, deck = rank >= clear+partly;
  const summer = .5-.5*Math.cos(2*Math.PI*(day-18)/365);
  const afternoon = Math.exp(-.5*((c.solarHour-15)/2.9)**2);
  // Event odds conditional on the daily cloud class are model choices.
  const start = 12.5+3*w.onset;
  let regime = 'fair';
  if (!open) {
   if (deck && day>=152 && day<=334 && w.event<.008) {
    regime = w.event<.0015 ? 'hurricane' : 'tropical-storm';
   } else if (w.event<.48*summer**2 && w.hour>=start && w.hour<start+2.8) {
    regime = 'thunderstorm';
   } else if (deck && w.event>.99-.32*(1-summer) && w.hour>=start && w.hour<start+6) {
    regime = 'cold-front';
   } else if (w.event>.52 && w.event<.62 && w.hour>=4 && w.hour<8) {
    regime = 'fog';
   }
  }
  if (regime!==this.regime) {
   this.regime = regime;
   this.regimeHours = this.frontPhaseHours = 0;
   this.stormTrackKm = -56;
   this.lightningCooldown = 1.4;
  }
  if (open) return Math.max(0,w.detail-.24)*(.22+.10*summer*afternoon);
  if (deck) return .83+.15*w.detail;
  return .38+.14*w.detail+(.06+.21*summer)*afternoon;
 }

 triggerLightning(targetX = null, targetZ = null, groundY = 0) {
  if(this.storm)return this.storm.trigger(this,targetX,targetZ,groundY);
  let bx = targetX, bz = targetZ;
  if (!Number.isFinite(bx) || !Number.isFinite(bz)) {
   const along = (this._rng() - 0.5) * 160;
   const d = -100 + this._rng() * 160;
   bx = d * INLAND_DIR_X + along * ALONG_DIR_X;
   bz = d * INLAND_DIR_Z + along * ALONG_DIR_Z;
  }
  const cloudY = 140 + this._rng() * 65;
  const duration = 0.22 + this._rng() * 0.14;
  const intensity = 0.92 + this._rng() * 0.28;
  groundY = this.onGroundStrike?.(bx,bz,intensity) ?? groundY;
  const segments = buildLightningBolt(bx, bz, groundY, cloudY, this._rng);
  const bolt = {
   x: bx, z: bz, groundY, cloudY,
   segments,
   age: 0,
   duration,
   intensity,
   forked: true
  };
  this.bolts.push(bolt);
  this.flashes.push({
   x: bx, y: cloudY * 0.78, z: bz,
   age: 0,
   duration: duration * 1.15,
   intensity: bolt.intensity
  });
  this._lastBoltPos = [bx, bz];

  // Speed-of-sound acoustic thunder wave delay (~343 m/s) capped for responsive interaction
  const dist = Math.hypot(bx, bz);
  const delay = clamp(dist / 343, 0.12, 1.85);
  this.pendingThunder.push({
   delay,
   x: bx,
   y: groundY,
   z: bz,
   intensity: 1.55,
   radius: 195
  });
  return bolt;
 }

 _spawnSheetFlash(x = null, z = null) {
  if(this.storm)return this.storm.trigger(this,x,z,0,'cloud');
  const along = (this._rng() - 0.5) * 220;
  const d = -50 + (this._rng() - 0.5) * 130;
  const fx = Number.isFinite(x) ? x : d * INLAND_DIR_X + along * ALONG_DIR_X;
  const fz = Number.isFinite(z) ? z : d * INLAND_DIR_Z + along * ALONG_DIR_Z;
  const fy = 165 + this._rng() * 55;
  this.flashes.push({
   x: fx, y: fy, z: fz,
   age: 0,
   duration: 0.20 + this._rng() * 0.12,
   intensity: 0.55 + this._rng() * 0.30
  });
 }

 drainThunderEvents() {
  if (!this.thunderEvents.length) return [];
  const out = this.thunderEvents.slice();
  this.thunderEvents.length = 0;
  return out;
 }

 _stepFuelAndLightning(dt) {
  // Fine fuels take time to soak through and dry more slowly than exposed sand.
  const tau = this.surfaceWetness > this.fuelWetness ? 8 : 45;
  this.fuelWetness += (this.surfaceWetness - this.fuelWetness) * -Math.expm1(-dt/tau);
  if(this.storm)return this.storm.step(this,dt);
  let maxFlash = 0;
  let flashX = 0, flashY = 140, flashZ = -60;

  for (let i = this.bolts.length - 1; i >= 0; i--) {
   const b = this.bolts[i];
   b.age += dt;
   if (b.age >= b.duration) {
    this.bolts.splice(i, 1);
    continue;
   }
   const e = boltEnvelope(b.age, b.duration) * b.intensity;
   b.currentEnvelope = e;
   if (e > maxFlash) {
    maxFlash = e;
    flashX = b.x; flashY = b.cloudY * 0.65; flashZ = b.z;
   }
  }

  for (let i = this.flashes.length - 1; i >= 0; i--) {
   const f = this.flashes[i];
   f.age += dt;
   if (f.age >= f.duration) {
    this.flashes.splice(i, 1);
    continue;
   }
   const e = boltEnvelope(f.age, f.duration) * f.intensity;
   if (e > maxFlash) {
    maxFlash = e;
    flashX = f.x; flashY = f.y; flashZ = f.z;
   }
  }

  for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
   const th = this.pendingThunder[i];
   th.delay -= dt;
   if (th.delay <= 0) {
    this.pendingThunder.splice(i, 1);
    this.thunderEvents.push({
     x: th.x, y: th.y, z: th.z,
     intensity: th.intensity,
     radius: th.radius
    });
   }
  }

  this.lightningFlash = clamp(maxFlash, 0, 1);
  const fNorm = Math.hypot(flashX, flashY, flashZ) || 1;
  this.lightningDir = [flashX / fNorm, flashY / fNorm, flashZ / fNorm];

  if (this.lightningRatePerMin > 0.05 && this.mode !== 'steady') {
   this.lightningCooldown -= dt;
   if (this.lightningCooldown <= 0) {
    const meanInterval = 60 / this.lightningRatePerMin;
    this.lightningCooldown = clamp(meanInterval * (0.45 + 1.15 * this._rng()), 0.85, 22);
    if (this._rng() < 0.65) this.triggerLightning();
    else this._spawnSheetFlash();
   }
  }
 }

 step(dtSec, climate = DEFAULT_COASTAL_CLIMATE, baseWind = null, timeScale = 1) {
  const dt = clamp(Number(dtSec) || 0, 0, 0.12);
  if (!(dt > 0)) return this;
  this.advanceAtmosphere(dt,climate,baseWind,timeScale);
  this._stepFuelAndLightning(dt);
  return this;
 }

 // A reconstruction of past boundary conditions needs the same storm
 // and rain forcing without spawning bolts or advancing a live world.
 advanceAtmosphere(dt,climate,baseWind,timeScale){
  const c = {...DEFAULT_COASTAL_CLIMATE, ...(climate || {})};
  const scale = clamp(Number(timeScale) || 1, 0.1, 1800);
  this.weatherClock += dt;

  // Base ambient values (used as anchor for steady & fair transitions)
  const bSpd = baseWind?.speed ?? c.prevailingWindSpeed ?? 6.8;
  const bHdg = baseWind?.heading ?? c.prevailingWindHeading ?? 65;
  const bRad = bHdg * DEG;

  if (this.mode === 'steady') {
   this.windSpeed = bSpd;
   this.windHeading = bHdg;
   this.windTurbulence = baseWind?.turbulence ?? 0.25;
   this.wx = this.windSpeed * Math.cos(bRad);
   this.wz = this.windSpeed * Math.sin(bRad);
   this.cloudCover = c.cloudCover;
   this.pressureHpa = c.surfacePressure;
   this.barometricSurgeM = clamp((1013.25-this.pressureHpa)*.010,-.14,.95);
   this.rainRateMmHr = clamp(c.showerMmHr ?? 0, 0, 30);
   this.rainIntensity = Math.pow(this.rainRateMmHr / 98, 1 / 1.35);
   this.stormDarkness = 0;
   this.fogDensity = 0;
   this.eyeClarity = 0;
   this.lightningRatePerMin = 0;
   this.targetAirTemp = c.airTemperature;
   this.targetRH = c.relativeHumidity;
   // Wet sand drains & dries smoothly via sand permeability + VPD if returning from a storm
   const rate=steadyWaterRate(this.rainIntensity,c.airTemperature,this.windSpeed);
   this.surfaceWetness=clamp(this.surfaceWetness+rate*dt,0,1);
   this.cloudDriftX += this.wx * dt * 0.22;
   this.cloudDriftZ += this.wz * dt * 0.22;
   this.visibilityM = clamp(15000 - 3500 * this.cloudCover, 4000, 16000);
   this.shadowSoftness = clamp(this.cloudCover, 0, 1);
   this.phaseLabel = 'Manual steady';
   return this;
  }

  // Advance synoptic evolution clock smoothly (speed up cyclone/front progression so transitions are visible interactively)
  const synDtHours = (dt * scale) / 3600;
  this.synopticHours += synDtHours;
  this.regimeHours += synDtHours;

  const autoCover = this.mode==='auto' ? this._autoSky(c,synDtHours) : null;

  let tgtPressure = 1014.5;
  let tgtRainInt = 0;
  let tgtCloud = c.cloudCover;
  let tgtDark = 0;
  let tgtFog = 0;
  let tgtEye = 0;
  let tgtWx = bSpd * Math.cos(bRad);
  let tgtWz = bSpd * Math.sin(bRad);
  let tgtTurb = 0.25;
  let tgtTempDelta = 0;
  let tgtRH = c.relativeHumidity;
  let lightRate = 0;
  let phaseLabel = 'Fair sea breeze';

  const gustWave = Math.sin(this.weatherClock * 0.37) * 0.55 + Math.cos(this.weatherClock * 0.89) * 0.45;

  if (this.regime === 'fair') {
   const hr = c.solarHour ?? 10;
   const sb = Math.sin(clamp((hr - 8) / 11, 0, 1) * Math.PI) * clamp((c.airTemperature - 15) / 14, 0, 1.1);
   const cumulusAfternoon = 0.015 + 0.19 * Math.exp(-0.5 * ((hr - 14.5) / 3.2) ** 2);
   tgtPressure = 1016.5 - 1.2 * sb;
   const anomaly=moistureAt(this.moisture,-this.airXKm,-this.airZKm)-.5;
   tgtCloud = autoCover===null ? cumulusAfternoon : clamp(autoCover+1.1*anomaly*autoCover*(1-autoCover),0,1);
   tgtPressure -= 2*anomaly;
   tgtRainInt = 0;
   tgtDark = 0;
   tgtFog = 0;
   const spd = clamp(bSpd * (0.75 + 0.35 * sb) + gustWave * 0.65, 1.5, 11.5);
   const hdg = wrapDeg(65 + 12 * Math.sin(this.synopticHours * 0.4) - 18 * (1 - sb));
   tgtWx = spd * Math.cos(hdg * DEG);
   tgtWz = spd * Math.sin(hdg * DEG);
   tgtTurb = 0.20 + 0.10 * sb;
   tgtRH = clamp(0.68 - 0.10 * sb, 0.45, 0.85);
   tgtRH += .16*tgtCloud;
   tgtPressure -= 4*tgtCloud;
   phaseLabel = tgtCloud>.75 ? 'Cloud deck' : sb > 0.35 ? 'Gulf sea breeze' : 'Fair high pressure';
  } else if (this.regime === 'fog') {
   tgtPressure = 1015.8;
   tgtCloud = 0.72;
   tgtRainInt = 0.03; // light drizzle mist
   tgtDark = 0.12;
   tgtFog = 0.82 + 0.10 * Math.sin(this.weatherClock * 0.18);
   const spd = clamp(2.1 + gustWave * 0.5, 0.6, 3.8);
   const hdg = 45;
   tgtWx = spd * Math.cos(hdg * DEG);
   tgtWz = spd * Math.sin(hdg * DEG);
   tgtTurb = 0.06;
   tgtTempDelta = -2.2;
   tgtRH = 0.98;
   phaseLabel = 'Marine advection fog';
  } else if (this.regime === 'cold-front') {
   // Progress continuously through: 0..0.8h pre-frontal SW squall -> 0.8..3.5h sharp NNW cold surge & blowout low tide -> post-frontal clear high
   const fRateKm = Math.max(dt * 0.14, synDtHours * 18); // advance clearly in real time while scaling with cycle
   this.frontPhaseHours = this.mode==='auto' ? this.regimeHours : (this.frontPhaseHours + fRateKm * 0.22) % 6.0;
   const f = this.frontPhaseHours;
   if (f < 1.1) {
    // Pre-frontal squall line
    const sq = Math.exp(-0.5 * ((f - 0.55) / 0.35) ** 2);
    tgtPressure = 1007.5 - 3.5 * sq;
    tgtCloud = 0.86 + 0.14 * sq;
    tgtDark = 0.55 + 0.30 * sq;
    tgtRainInt = 0.32 + 0.55 * sq;
    tgtFog = 0.22 * sq;
    const spd = 11.5 + 7.5 * sq + gustWave * 2.2;
    const hdg = lerp(52, -75, clamp(f / 1.1, 0, 1)); // sharp SW -> NW shift as squall hits
    tgtWx = spd * Math.cos(hdg * DEG);
    tgtWz = spd * Math.sin(hdg * DEG);
    tgtTurb = 0.62;
    tgtTempDelta = 1.0 - 6.5 * clamp(f / 1.1, 0, 1);
    tgtRH = 0.92;
    lightRate = 3.5 * sq;
    phaseLabel = 'Frontal squall line';
   } else if (f < 3.4) {
    // Crisp post-frontal north wind blowout (strong offshore North wind -> negative surge!)
    const cold = clamp((f - 1.1) / 1.2, 0, 1);
    tgtPressure = lerp(1009, 1024.5, cold);
    tgtCloud = lerp(0.82, 0.22, cold);
    tgtDark = lerp(0.35, 0, cold);
    tgtRainInt = Math.max(0, 0.18 * (1 - cold * 1.4));
    tgtFog = 0.04 * (1 - cold);
    const spd = lerp(16.5, 11.5, cold) + gustWave * 1.8;
    // Offshore NNE -> SSW wind blowing out toward open Gulf (heading ~ -115 deg)
    const hdg = -112;
    tgtWx = spd * Math.cos(hdg * DEG);
    tgtWz = spd * Math.sin(hdg * DEG);
    tgtTurb = 0.45;
    tgtTempDelta = -8.5 * cold;
    tgtRH = lerp(0.82, 0.46, cold);
    phaseLabel = 'Cold-front offshore blowout';
   } else {
    // Crisp winter high pressure clearing
    tgtPressure = 1025.0;
    tgtCloud = 0.10;
    tgtRainInt = 0;
    tgtDark = 0;
    tgtFog = 0;
    const spd = 6.2 + gustWave * 0.9;
    const hdg = -95;
    tgtWx = spd * Math.cos(hdg * DEG);
    tgtWz = spd * Math.sin(hdg * DEG);
    tgtTurb = 0.18;
    tgtTempDelta = -6.0;
    tgtRH = 0.42;
    phaseLabel = 'Post-frontal clear high';
   }
  } else if (this.regime === 'thunderstorm') {
   const pulse = 0.72 + 0.28 * Math.sin(this.weatherClock * 0.28 + 0.6);
   tgtPressure = 1005.2 - 2.4 * pulse;
   tgtCloud = 0.96;
   tgtDark = 0.78 + 0.14 * pulse;
   tgtRainInt = clamp(0.62 + 0.34 * pulse, 0.35, 0.98);
   tgtFog = 0.28 + 0.14 * pulse;
   const spd = clamp(12.5 + 5.8 * pulse + gustWave * 3.1, 7.0, 24.0);
   const hdg = wrapDeg(58 + 26 * Math.sin(this.weatherClock * 0.19));
   tgtWx = spd * Math.cos(hdg * DEG);
   tgtWz = spd * Math.sin(hdg * DEG);
   tgtTurb = 0.78;
   tgtTempDelta = -4.2;
   tgtRH = 0.96;
   lightRate = 8.5;
   phaseLabel = pulse > 0.85 ? 'Severe convective downpour' : 'Subtropical thunderstorm';
  } else if (this.regime === 'tropical-storm' || this.regime === 'hurricane') {
   const isMajor = this.regime === 'hurricane';
   const maxW = isMajor ? 45.0 : 26.5;
   const rMax = isMajor ? 26.0 : 38.0;
   const minP = isMajor ? 948.0 : 988.0;
   this.stormRMaxKm = rMax;
   // Move track continuously so a live viewer observes eyewall -> eye -> back eyewall smoothly
   const trackRateKmPerSec = Math.min(2.2, Math.max(0.28, scale * 0.015));
   this.stormTrackKm += this.mode==='auto' ? 5.5*synDtHours : trackRateKmPerSec * dt;
   const maxTrack = rMax * 2.55;
   if (this.stormTrackKm > maxTrack) this.stormTrackKm = -maxTrack;

   const absR = Math.abs(this.stormTrackKm);
   const holland = hollandHurricaneProfile(absR, maxW, rMax, minP);
   tgtPressure = holland.pressureHpa;
   tgtRainInt = holland.rainIntensity;
   tgtDark = holland.stormDarkness;
   tgtEye = holland.eyeClarity;
   tgtCloud = clamp(0.98 - 0.62 * tgtEye, 0.34, 0.99);
   tgtFog = clamp(0.24 + 0.34 * tgtRainInt * (1 - 0.8 * tgtEye), 0, 0.65);

   // Cyclonic CCW circulation vector: approaching front eyewall pushes strong onshore ESE/SSW (+65..+35 deg);
   // passing the eye smoothly reverses wind heading 180° to strong offshore WNW/NNW (-115 deg)!
   const signTrack = this.stormTrackKm;
   const frontHdg = 58;
   const backHdg = -122;
   const smoothFlip = clamp(0.5 + 0.5 * Math.tanh(signTrack / (0.28 * rMax)), 0, 1);
   const hdg = frontHdg * (1 - smoothFlip) + backHdg * smoothFlip;
   const spd = Math.max(2.2, holland.windSpeedMs + gustWave * (1.2 + 0.08 * holland.windSpeedMs) * (1 - 0.7 * tgtEye));
   tgtWx = spd * Math.cos(hdg * DEG);
   tgtWz = spd * Math.sin(hdg * DEG);
   tgtTurb = clamp((isMajor ? 0.92 : 0.72) * (1 - 0.65 * tgtEye), 0.15, 1.0);
   tgtTempDelta = isMajor ? -3.0 + 1.8 * tgtEye : -2.2;
   tgtRH = clamp(0.97 - 0.14 * tgtEye, 0.78, 0.99);
   lightRate = holland.lightningRate;

   if (tgtEye > 0.45) phaseLabel = `${isMajor ? 'Hurricane' : 'Storm'} Eye (${absR.toFixed(0)} km)`;
   else if (signTrack < 0 && absR <= rMax * 1.45) phaseLabel = `Front Eyewall (${absR.toFixed(0)} km)`;
   else if (signTrack >= 0 && absR <= rMax * 1.45) phaseLabel = `Back Eyewall (${absR.toFixed(0)} km)`;
   else phaseLabel = `${signTrack < 0 ? 'Outer' : 'Trailing'} Rainband (${absR.toFixed(0)} km)`;
  }

  // Smooth exponential response prevents harsh jumps when toggling regimes
  const resp = 1 - Math.exp(-1.8 * dt);
  const windResp = 1 - Math.exp(-2.2 * dt);
  this.pressureHpa = lerp(this.pressureHpa, tgtPressure, resp);
  this.barometricSurgeM = clamp((1013.25 - this.pressureHpa) * 0.010, -0.14, 0.95);
  this.rainIntensity = lerp(this.rainIntensity, tgtRainInt, resp);
  this.rainRateMmHr = clamp(Math.pow(this.rainIntensity, 1.35) * 98, 0, 110);
  if (autoCover!==null && this.regime==='cold-front') tgtCloud = Math.max(tgtCloud,autoCover-.18);
  // Ease daily changes over the weather clock, including when the player
  // runs at real time. Explicit test regimes still respond immediately.
  const skyResponse = autoCover===null || this.weatherClock-this._autoStart<5 || this.regime!=='fair' ? resp : Math.min(resp,1-Math.exp(-synDtHours*2));
  this.cloudCover = lerp(this.cloudCover, tgtCloud, skyResponse);
  if (tgtCloud===0 && this.cloudCover<.0001) this.cloudCover=0;
  this.stormDarkness = lerp(this.stormDarkness, tgtDark, resp);
  this.fogDensity = lerp(this.fogDensity, tgtFog, resp);
  this.eyeClarity = lerp(this.eyeClarity, tgtEye, resp);
  this.tempDeltaC = lerp(this.tempDeltaC, tgtTempDelta, resp);
  this.targetAirTemp = clamp(c.airTemperature + (this.tempDeltaC - (c._appliedTempDelta ?? 0)), 3, 42);
  this.targetRH = lerp(this.targetRH, tgtRH, resp);
  this.lightningRatePerMin = lightRate;
  this.phaseLabel = phaseLabel;

  this.wx = lerp(this.wx, tgtWx, windResp);
  this.wz = lerp(this.wz, tgtWz, windResp);
  this.windSpeed = Math.hypot(this.wx, this.wz);
  this.windHeading = this.windSpeed > 0.05 ? Math.atan2(this.wz, this.wx) / DEG : bHdg;
  this.windTurbulence = lerp(this.windTurbulence, tgtTurb, resp);

  if(this.evolvingClouds){
   const lat=c.latitude*DEG,decl=solarDeclination(c.dayOfYear);
   const solarY=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos((c.solarHour-12)*15*DEG);
   const seaC=seasonalRegime(c.dayOfYear,this.targetAirTemp).waterTempC;
   // Use the synoptic background for convergence rather than feeding the
   // locally generated breeze back into its own forcing.
   const onshoreMs=bSpd*(Math.cos(bRad)*INLAND_DIR_X+Math.sin(bRad)*INLAND_DIR_Z);
   this.cloudLayers=advanceCloudLayers(this.cloudLayers,synDtHours,{solarY,airC:this.targetAirTemp,
    seaC,onshoreMs,windMs:bSpd,rain:this.rainIntensity,regime:this.regime});
  }

  // Surface beach-sand wetting accumulation & drainage/evaporation
  const wetGain = (this.rainRateMmHr / 14) * 0.72 + this.fogDensity * 0.04;
  const wetLoss = (1 - 0.85 * clamp(this.rainIntensity, 0, 1)) * 0.042 * clamp(0.65 + 0.035 * Math.max(0, c.airTemperature) + 0.03 * this.windSpeed, 0.4, 2.2);
  this.surfaceWetness = clamp(this.surfaceWetness + (wetGain - wetLoss) * dt, 0, 1);

  this.advect(synDtHours*3600,this.wx,this.wz);
  this.cloudDriftX += this.wx * dt * 0.24;
  this.cloudDriftZ += this.wz * dt * 0.24;
  this.visibilityM = clamp(15000 / (1 + 42 * Math.pow(this.fogDensity, 1.5) + 14 * Math.pow(this.rainIntensity, 1.35)), 65, 15000);
  this.shadowSoftness = clamp(Math.max(this.cloudCover, 0.94 * this.stormDarkness, 0.88 * this.fogDensity) * (1 - 0.55 * this.eyeClarity), 0, 1);

  return this;
 }

 snapshot() {
  return {
   mode: this.mode,
   regime: this.regime,
   phaseLabel: this.phaseLabel,
   ...(this.cloudLayers?{cloudLayers:{...this.cloudLayers}}:{}),
   pressureHpa: +this.pressureHpa.toFixed(2),
   barometricSurgeM: +this.barometricSurgeM.toFixed(3),
   rainRateMmHr: +this.rainRateMmHr.toFixed(1),
   rainIntensity: +this.rainIntensity.toFixed(3),
   surfaceWetness: +this.surfaceWetness.toFixed(3),
   cloudCover: +this.cloudCover.toFixed(3),
   stormDarkness: +this.stormDarkness.toFixed(3),
   fogDensity: +this.fogDensity.toFixed(3),
   eyeClarity: +this.eyeClarity.toFixed(3),
   visibilityM: Math.round(this.visibilityM),
   windSpeed: +this.windSpeed.toFixed(2),
   windHeading: +this.windHeading.toFixed(1),
   windTurbulence: +this.windTurbulence.toFixed(2),
   lightningFlash: +this.lightningFlash.toFixed(3),
   ...(this.storm?{electricity:this.storm.snapshot()}:{}),
   activeBolts: this.bolts.length,
   activeFlashes: this.flashes.length,
   shadowSoftness: +this.shadowSoftness.toFixed(3),
   stormTrackKm: +this.stormTrackKm.toFixed(2),
   weatherClock: +this.weatherClock.toFixed(2)
  };
 }
}

// GPU WebGL 2 renderer for camera-wrapped wind-slanted rain streaks, squall mist curtains,
// and additive procedural 3D forked lightning channels.
export class CoastalWeatherView {
 constructor(effectsScene, sharedUniforms = {}, wetlandUniforms = {}, lighting = '', electricity = false) {
  this.scene = effectsScene;
  const rng = makeRng(9127);

  const safeUniforms = {
   ...(sharedUniforms.vertexGrid?{vertexGrid:sharedUniforms.vertexGrid}:{}),
   environment: sharedUniforms.environment ?? {value: Array.from({length: 9}, () => new T.Vector3())},
   sunDirection: sharedUniforms.sunDirection ?? {value: new T.Vector3(0, 1, 0)},
   sunColor: sharedUniforms.sunColor ?? {value: new T.Color(1, 1, 1)},
   hazeColor: sharedUniforms.hazeColor ?? {value: new T.Color(0.38, 0.45, 0.48)},
   viewport: sharedUniforms.viewport ?? {value: new T.Vector2(1280, 800)},
   seaLevel: sharedUniforms.seaLevel ?? {value: 0},
   submerged: sharedUniforms.submerged ?? {value: 0},
   hazeDensity: sharedUniforms.hazeDensity ?? {value: 1},
   barrierRunup: wetlandUniforms.barrierRunup ?? {value:0},
   coastProfile: wetlandUniforms.coastProfile ?? {value: new T.Vector4()},
   survey: wetlandUniforms.survey ?? {value: new T.Vector2()},
   weatherRainA: {value: new T.Vector4(0, 0, 0, 0)}, // x=rainIntensity, y=weatherClock, z=windX, w=windZ
   weatherRainB: {value: new T.Vector4(0, 0, 0, 1)}, // x=lightningFlash, y=mistAlpha, z=hazeDensity, w=1
   boltEnvelope: {value: 0}
  };
  this.uniforms = safeUniforms;

  const hasLightingSun = typeof lighting === 'string' && lighting.includes('env(');
  const envPrefix = hasLightingSun
   ? lighting + '\n'
   : 'uniform vec3 sunDirection,sunColor;vec3 env(vec3 n,float d){return vec3(.45);}\n';

  // 1. Instanced GPU Rain Streaks (2 tiers: close detail + wide curtain)
  const rainGeo = new T.InstancedBufferGeometry();
  rainGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(RAIN_TOTAL_COUNT * 4);
  for (let i = 0; i < RAIN_TOTAL_COUNT; i++) {
   seeds[i * 4] = rng();
   seeds[i * 4 + 1] = rng();
   seeds[i * 4 + 2] = rng();
   seeds[i * 4 + 3] = i < RAIN_NEAR_COUNT ? (0.4 + 0.6 * rng()) : -(0.5 + 0.5 * rng());
  }
  rainGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 4));
  rainGeo.instanceCount = 0;

  const rainMat = new T.ShaderMaterial({
   uniforms: safeUniforms,
   transparent: true,
   depthWrite: false,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader: projectionGLSL(safeUniforms) + wetlandGLSL + `
    attribute vec4 aSeed;
    uniform vec2 viewport;
    uniform vec3 sunDirection;
    uniform float seaLevel,submerged;
    uniform vec4 weatherRainA,weatherRainB;
    varying vec2 vUv;
    varying float vAlpha,vMu,vDist;
    void main(){
     float rainInt=weatherRainA.x;
     if(rainInt<=.004||submerged>.5){
      gl_Position=vec4(2.,2.,2.,1.);vAlpha=0.;return;
     }
     bool isFar=aSeed.w<0.;
     float tierMix=abs(aSeed.w);
     vec3 box=isFar?vec3(96.,38.,96.):vec3(36.,22.,36.);
     float speedScale=.82+.36*tierMix;
     vec3 vel=vec3(weatherRainA.z*.45,-(10.8+4.6*rainInt)*speedScale,weatherRainA.w*.45);
     vec3 origin=aSeed.xyz*box+vel*weatherRainA.y;
     vec3 rel=mod(origin-cameraPosition+.5*box,box)-.5*box;
     vec3 wPos=cameraPosition+rel;
     float bedY=max(seaLevel,landHeight(wPos.xz));
     if(wPos.y<=bedY+.03){
      gl_Position=vec4(2.,2.,2.,1.);vAlpha=0.;return;
     }
     vec4 c=viewMatrix*vec4(wPos,1.);
     float z=-c.z;
     if(z<(isFar?6.5:.35)){
      gl_Position=vec4(2.,2.,2.,1.);vAlpha=0.;return;
     }
     vec3 tipW=wPos-vel*(isFar?.052:.032);
     vec4 clip0=rasterClip(projectionMatrix*c);
     vec4 clip1=rasterClip(projectionMatrix*(viewMatrix*vec4(tipW,1.)));
     vec2 ndc0=clip0.xy/max(.001,clip0.w);
     vec2 ndc1=clip1.w>.01?clip1.xy/clip1.w:ndc0+vec2(0.,.05);
     vec2 pxDelta=(ndc1-ndc0)*viewport*.5;
     float pxLen=length(pxDelta);
     vec2 dir=pxLen>.001?pxDelta/pxLen:vec2(0.,1.);
     vec2 perp=vec2(-dir.y,dir.x);
     float radWorld=isFar?.011:.0068;
     float pxW=max(.85,radWorld*projectionMatrix[1][1]*viewport.y*.5/z);
     float halfL=max(pxW*1.6,pxLen*.5);
     vec2 offPx=perp*pxW*position.x+dir*halfL*position.y;
     vec4 outClip=clip0;
     outClip.xy+=offPx*2./viewport*outClip.w;
     gl_Position=outClip;

     vUv=position.xy;
     float edgeXZ=max(abs(rel.x),abs(rel.z))/(.5*box.x);
     float edgeFade=smoothstep(1.,.64,edgeXZ)*smoothstep(.5*box.y,.30*box.y,abs(rel.y));
     float nearFade=isFar?smoothstep(6.5,14.,z):smoothstep(.35,1.6,z);
     float groundFade=smoothstep(bedY+.03,bedY+.40,wPos.y);
     float areaDim=min(1.,radWorld*projectionMatrix[1][1]*viewport.y*.5/(z*.9));
     vAlpha=rainInt*edgeFade*nearFade*groundFade*(isFar?.32:.48)*(.35+.65*areaDim);
     vec3 viewD=normalize(wPos-cameraPosition);
     vMu=max(0.,dot(viewD,normalize(sunDirection)));
     vDist=length(wPos-cameraPosition);
    }`,
   fragmentShader: envPrefix + `
    uniform vec3 hazeColor;
    uniform vec4 weatherRainB;
    varying vec2 vUv;
    varying float vAlpha,vMu,vDist;
    void main(){
     if(vAlpha<=.003)discard;
     float prof=exp(-2.8*vUv.x*vUv.x)*(1.-smoothstep(.45,1.0,abs(vUv.y)));
     float a=vAlpha*prof;
     if(a<.004)discard;
     vec3 amb=env(vec3(0.,1.,0.),.7);
     vec3 sunScat=sunColor*(.22+.45*pow(vMu,4.));
     vec3 flashCol=vec3(.72,.86,1.25)*weatherRainB.x*1.25;
     vec3 col=(amb*.92+sunScat*.85+flashCol)*vec3(.90,.94,1.0);
     float fog=1.-exp(-vDist*.00028*max(1.,weatherRainB.z));
     gl_FragColor=vec4(mix(col,hazeColor,fog*.75),a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  this.rainMesh = new T.Mesh(rainGeo, rainMat);
  this.rainMesh.frustumCulled = false;
  this.rainMesh.renderOrder = 4;
  this.rainMesh.visible = false;
  this.scene?.add(this.rainMesh);

  // 2. Instanced GPU Squall & Hurricane Sea-Spray Mist Sheets
  const mistGeo = new T.InstancedBufferGeometry();
  mistGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  mistGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const mistSeeds = new Float32Array(MIST_COUNT * 4);
  for (let i = 0; i < MIST_COUNT; i++) {
   mistSeeds[i * 4] = rng();
   mistSeeds[i * 4 + 1] = rng();
   mistSeeds[i * 4 + 2] = rng();
   mistSeeds[i * 4 + 3] = 0.55 + 0.85 * rng();
  }
  mistGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(mistSeeds, 4));
  mistGeo.instanceCount = MIST_COUNT;

  const mistMat = new T.ShaderMaterial({
   uniforms: safeUniforms,
   transparent: true,
   depthWrite: false,
   depthTest: true,
   side: T.DoubleSide,
   vertexShader: projectionGLSL(safeUniforms) + wetlandGLSL + `
    attribute vec4 aSeed;
    uniform vec2 viewport;
    uniform vec3 sunDirection;
    uniform float seaLevel,submerged;
    uniform vec4 weatherRainA,weatherRainB;
    varying vec2 vG;
    varying float vAlpha,vDist;
    void main(){
     float mistInt=weatherRainB.y;
     if(mistInt<=.01||submerged>.5){
      gl_Position=vec4(2.,2.,2.,1.);vAlpha=0.;return;
     }
     vec3 box=vec3(110.,14.,110.);
     vec3 vel=vec3(weatherRainA.z*.32,0.,weatherRainA.w*.32);
     vec3 origin=aSeed.xyz*box+vel*weatherRainA.y;
     vec3 rel=mod(origin-cameraPosition+.5*box,box)-.5*box;
     vec3 wPos=cameraPosition+rel;
     float bedY=max(seaLevel,landHeight(wPos.xz));
     wPos.y=bedY+.65+aSeed.y*7.5;
     vec4 c=viewMatrix*vec4(wPos,1.);
     float z=-c.z;
     if(z<3.5){
      gl_Position=vec4(2.,2.,2.,1.);vAlpha=0.;return;
     }
     float wLen=length(weatherRainA.zw);
     vec2 wDir2=wLen>.05?weatherRainA.zw/wLen:vec2(.42,.91);
     vec3 majW=vec3(wDir2.x,0.,wDir2.y)*(7.2*aSeed.w);
     vec3 sidW=vec3(-wDir2.y,0.,wDir2.x)*(3.0*aSeed.w);
     vec3 upW=vec3(0.,1.8*aSeed.w,0.);
     mat3 basis=mat3(viewMatrix)*mat3(majW,sidW,upW);
     vec3 px=vec3(1.,0.,c.x/z)*basis*(.5*projectionMatrix[0][0]*viewport.x/z);
     vec3 py=vec3(0.,1.,c.y/z)*basis*(.5*projectionMatrix[1][1]*viewport.y/z);
     float xx=dot(px,px)+.25,yy=dot(py,py)+.25,xy=dot(px,py);
     float a=sqrt(xx),b=xy/a,minor=sqrt(max(.01,yy-b*b));
     vG=position.xy*2.4;
     vec2 off=vec2(a*vG.x,b*vG.x+minor*vG.y);
     vec4 clip=rasterClip(projectionMatrix*c);
     clip.xy+=off*2./viewport*clip.w;
     gl_Position=clip;
     float edgeFade=smoothstep(1.,.55,max(abs(rel.x),abs(rel.z))/(.5*box.x));
     vDist=z;
     vAlpha=mistInt*.14*edgeFade*smoothstep(3.5,14.,z);
    }`,
   fragmentShader: envPrefix + `
    uniform vec3 hazeColor;
    uniform vec4 weatherRainB;
    varying vec2 vG;
    varying float vAlpha,vDist;
    void main(){
     if(vAlpha<=.002)discard;
     float r2=dot(vG,vG);
     if(r2>5.76)discard;
     float a=vAlpha*exp(-.55*r2);
     if(a<.003)discard;
     vec3 amb=env(vec3(0.,1.,0.),1.)+vec3(.36,.44,.65)*weatherRainB.x;
     vec3 col=mix(amb*.92,hazeColor,.55);
     gl_FragColor=vec4(col,a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  this.mistMesh = new T.Mesh(mistGeo, mistMat);
  this.mistMesh.frustumCulled = false;
  this.mistMesh.renderOrder = 4;
  this.mistMesh.visible = false;
  this.scene?.add(this.mistMesh);

  // 3. Instanced GPU 3D Forked Lightning Bolt Segments (additive plasma capsule)
  const boltGeo = new T.InstancedBufferGeometry();
  boltGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  boltGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const capacity=electricity?2048:MAX_BOLT_SEGMENTS;
  this._boltStarts = new Float32Array(capacity * 3);
  this._boltEnds = new Float32Array(capacity * 3);
  this._boltStyles = new Float32Array(capacity * 2);
  this._attrStart = new T.InstancedBufferAttribute(this._boltStarts, 3).setUsage(T.DynamicDrawUsage);
  this._attrEnd = new T.InstancedBufferAttribute(this._boltEnds, 3).setUsage(T.DynamicDrawUsage);
  this._attrStyle = new T.InstancedBufferAttribute(this._boltStyles, 2).setUsage(T.DynamicDrawUsage);
  boltGeo.setAttribute('aStart', this._attrStart);
  boltGeo.setAttribute('aEnd', this._attrEnd);
  boltGeo.setAttribute('aStyle', this._attrStyle);
  boltGeo.instanceCount = 0;

  const boltMat = new T.ShaderMaterial({
   defines:electricity?{CHANNEL_EXPOSURE:1}:{},forceSinglePass:electricity,
   uniforms: safeUniforms,
   transparent: true,
   depthWrite: false,
   depthTest: true,
   blending: T.AdditiveBlending,
   side: T.DoubleSide,
   vertexShader: projectionGLSL(safeUniforms) + `
    attribute vec3 aStart,aEnd;
    attribute vec2 aStyle;
    uniform vec2 viewport;
    uniform float boltEnvelope;
    varying vec2 vUv;
    varying float vRatio,vBright;
    void main(){
     if(boltEnvelope<=.01){
      gl_Position=vec4(2.,2.,2.,1.);vBright=0.;return;
     }
     vec3 v0=(viewMatrix*vec4(aStart,1.)).xyz;
     vec3 v1=(viewMatrix*vec4(aEnd,1.)).xyz;
     if(v0.z>-.2&&v1.z>-.2){
      gl_Position=vec4(2.,2.,2.,1.);vBright=0.;return;
     }
     if(v0.z>-.2){float t=(-.2-v0.z)/(v1.z-v0.z);v0=mix(v0,v1,t);}
     if(v1.z>-.2){float t=(-.2-v1.z)/(v0.z-v1.z);v1=mix(v1,v0,t);}
     vec4 c0=rasterClip(projectionMatrix*vec4(v0,1.));
     vec4 c1=rasterClip(projectionMatrix*vec4(v1,1.));
     vec2 n0=c0.xy/c0.w,n1=c1.xy/c1.w;
     vec2 dPx=(n1-n0)*viewport*.5;
     float lenPx=length(dPx);
     vec2 dir=lenPx>.001?dPx/lenPx:vec2(0.,1.);
     vec2 perp=vec2(-dir.y,dir.x);
     float zMid=.5*(-v0.z-v1.z);
     #ifdef CHANNEL_EXPOSURE
      float pxRad=min(64.,sqrt(21.+pow(aStyle.x*4.*projectionMatrix[1][1]*viewport.y/max(.1,zMid),2.)));
     #else
      float pxRad=max(2.6,aStyle.x*5.2*projectionMatrix[1][1]*viewport.y*.5/max(1.,zMid));
     #endif
     float halfSpan=lenPx*.5+pxRad;
     vec2 segCenter=(n0+n1)*.5;
     vec2 off=(perp*pxRad*position.x+dir*halfSpan*position.y)*2./viewport;
     #ifdef CHANNEL_EXPOSURE
      float zClip=mix(c0.z/c0.w,c1.z/c1.w,.5+.5*position.y);
     #else
      float zClip=.5*(c0.z/c0.w+c1.z/c1.w);
     #endif
     gl_Position=vec4(segCenter+off,zClip,1.);
     vRatio=lenPx/(2.*pxRad);
     vUv=vec2(position.x,position.y*(1.+vRatio));
     vBright=aStyle.y*boltEnvelope;
    }`,
   fragmentShader: `
    varying vec2 vUv;
    varying float vRatio,vBright;
    void main(){
     if(vBright<=.01)discard;
     float d=length(vec2(vUv.x,max(0.,abs(vUv.y)-vRatio)));
     if(d>1.)discard;
     #ifdef CHANNEL_EXPOSURE
     float core=exp(-d*d*62.);
     float halo=exp(-d*d*4.8);
     gl_FragColor=vec4((vec3(2.6,2.86,3.2)*core+vec3(.18,.27,.61)*halo)*vBright,1.);
     #else
     float core=exp(-d*d*22.);
     float corona=exp(-d*d*3.4)*.55;
     vec3 col=vec3(.55,.68,1.35)*corona+vec3(3.6,3.9,5.4)*core;
     gl_FragColor=vec4(col*vBright,clamp(core+corona*.75,0.,1.));
     #endif
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  this.boltMesh = new T.Mesh(boltGeo, boltMat);
  this.boltMesh.frustumCulled = false;
  this.boltMesh.renderOrder = 5;
  this.boltMesh.visible = false;
  this.scene?.add(this.boltMesh);

  this._enabled = true;
 }

 setVisible(on) {
  this._enabled = !!on;
  if (!on) {
   this.rainMesh.visible = false;
   this.mistMesh.visible = false;
   this.boltMesh.visible = false;
  }
 }

 update(weatherSim, camera = null, land = null, seaLevel = 0, submerged = 0) {
  if (!this._enabled || !weatherSim) {
   this.rainMesh.visible = this.mistMesh.visible = this.boltMesh.visible = false;
   return;
  }
  const u = this.uniforms;
  const rainInt = clamp(weatherSim.rainIntensity ?? 0, 0, 1);
  u.weatherRainA.value.set(rainInt, weatherSim.weatherClock || 0, weatherSim.wx || 0, weatherSim.wz || 0);
  const mistAlpha = clamp((rainInt - 0.28) * 0.95 + Math.max(0, (weatherSim.windSpeed || 0) - 18) / 26, 0, 1);
  u.weatherRainB.value.set(weatherSim.lightningFlash || 0, mistAlpha, u.hazeDensity?.value ?? 1, 1);

  const sub = submerged > 0.5 || (camera && land && camera.position.y < seaLevel);
  if (rainInt > 0.005 && !sub) {
   this.rainMesh.visible = true;
   this.rainMesh.geometry.instanceCount = RAIN_TOTAL_COUNT;
  } else {
   this.rainMesh.visible = false;
   this.rainMesh.geometry.instanceCount = 0;
  }

  this.mistMesh.visible = mistAlpha > 0.01 && !sub;

  let bSegCount = 0;
  let maxEnv = 0;
  const frame=weatherSim.storm?.frame;
  if(frame){
   u.weatherRainB.value.x=frame.light;
   maxEnv=1;
   if(!sub)bSegCount=writeChannelSegments(frame,weatherSim,camera.position,this._boltStarts,this._boltEnds,this._boltStyles);
  }else for (const bolt of weatherSim.bolts || []) {
   const env = bolt.currentEnvelope ?? boltEnvelope(bolt.age, bolt.duration);
   maxEnv = Math.max(maxEnv, env * bolt.intensity);
   for (const seg of bolt.segments || []) {
    if (bSegCount >= MAX_BOLT_SEGMENTS) break;
    const i3 = bSegCount * 3, i2 = bSegCount * 2;
    this._boltStarts[i3] = seg.x0;
    this._boltStarts[i3 + 1] = seg.y0;
    this._boltStarts[i3 + 2] = seg.z0;
    this._boltEnds[i3] = seg.x1;
    this._boltEnds[i3 + 1] = seg.y1;
    this._boltEnds[i3 + 2] = seg.z1;
    this._boltStyles[i2] = seg.radius;
    this._boltStyles[i2 + 1] = seg.brightness;
    bSegCount++;
   }
  }
  u.boltEnvelope.value = maxEnv;
  if (bSegCount > 0 && maxEnv > 0.01) {
   this.boltMesh.visible = true;
   this.boltMesh.geometry.instanceCount = bSegCount;
   for (const attr of [this._attrStart, this._attrEnd, this._attrStyle]) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, bSegCount * attr.itemSize);
    attr.needsUpdate = true;
   }
  } else {
   this.boltMesh.visible = false;
   this.boltMesh.geometry.instanceCount = 0;
  }
 }

 dispose() {
  for (const mesh of [this.rainMesh, this.mistMesh, this.boltMesh]) {
   mesh.removeFromParent();
   mesh.geometry.dispose();
   mesh.material.dispose();
  }
 }
}
