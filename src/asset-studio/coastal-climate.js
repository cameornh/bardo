import {galaxyGLSL} from './coastal-stars.js';
import {upperSkyGLSL} from './upper-sky-glsl.js';
import {northAngle,lunarClockHours,panamaTide,utcHours} from './coastal-astronomy.js';
// Coastal climate forcing, solar geometry, atmospheric optics and barrier-island
// hydrology calibrated to St. Andrews State Park / Shell Island, Florida (30.13°N, 85.73°W).
// References: Spencer (1971), Kasten & Young (1989), Priestley & Taylor (1972),
// Ghyben-Herzberg freshwater lens theory, Simpson (1994) sea breeze dynamics.
import * as THREE from 'three';
import {cloudSkyGLSL,densityGLSL} from './coastal-clouds.js';
import {coastalAirColumn,CLOUD_PERIOD,CLOUD_VERTICAL_PERIOD} from './coastal-air.js';
import {coastalMoon,partitionDaylight,balanceSkylight,surfaceIlluminant} from './coastal-irradiance.js';
import {projectSH} from '../sh.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const waterActivity = (tempC = 24.5) => clamp(Math.pow(1.45, (tempC - 24.5) / 10), 0.50, 1.45);

// World cross-shore inland unit vector is (0.422618, 0.906308), i.e. heading +65°
// (blowing from SSW Gulf toward NNE inland dunes; 0° -> +X, +90° -> +Z).
export const INLAND_DIR_X = 0.422618;
export const INLAND_DIR_Z = 0.906308;
export const ALONG_DIR_X = 0.906308;
export const ALONG_DIR_Z = -0.422618;

export const DEFAULT_COASTAL_CLIMATE = Object.freeze({
 latitude: 30.13,
 dayOfYear: 155,
 solarHour: 9.8,
 airTemperature: 27,
 relativeHumidity: 0.72,
 precipitation: 1.55,
 seaLevelOffset: 0.0,
 cloudCover: 0.15,
 surfacePressure: 1013.25,
 prevailingWindSpeed: 6.8,
 prevailingWindHeading: 65
});

const CLIMATE_RANGES = [
 ['latitude', -89, 89],
 ['dayOfYear', 1, 366],
 ['solarHour', 0, 24],
 ['lunarHours', 0, Number.MAX_SAFE_INTEGER],
 ['spinOffset', -24, 24],
 ['moonOffsetDeg', -180, 180],
 ['airTemperature', -30, 55],
 ['relativeHumidity', 0.02, 1],
 ['precipitation', 0.05, 5],
 ['seaLevelOffset', -1.5, 2.5],
 ['cloudCover', 0, 1],
 ['volcanicAod', 0, .5],
 ['showerMmHr', 0, 30],
 ['middleCover', 0, 1],
 ['iceCover', 0, 1],
 ['surfacePressure', 940, 1045],
 ['prevailingWindSpeed', 0, 100],
 ['prevailingWindHeading', -180, 180]
];

export function validateClimate(climate) {
 if (climate === undefined) return;
 if (!climate || typeof climate !== 'object' || Array.isArray(climate)) {
  throw Error('Library: invalid climate object');
 }
 for (const [key, lo, hi] of CLIMATE_RANGES) {
  const v = climate[key];
  if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi)) {
   throw Error('Library: invalid climate ' + key);
  }
 }
}

export function normalizeClimate(climate) {
 return {...DEFAULT_COASTAL_CLIMATE, ...(climate || {})};
}

// Spencer (1971) solar declination + Kasten & Young (1989) optical air mass.
// Geographic compass alignment: inland cross-shore (0.422618, 0.906308) points NNE
// (~25° E of true North), so the open Gulf lies SSW.
export function solarDeclination(day){
 const gamma=TAU*(day-1)/365;
 return 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
  - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
  - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
}
const incidentSolarWm2=day=>1361*(1+0.033*Math.cos(TAU*day/365));
// Fraction of civil twilight below the local horizon. Clouds cannot
// produce a false night, and the boundary follows latitude and season.
export const nightFraction=elevationDeg=>clamp(-elevationDeg/6,0,1);
// Relative darkness for light-sensitive activity, from the same sky as
// the renderer. Use the visible lunar disk and cloud extinction. The
// solar horizon is a hard circadian gate even in a covered hollow.
export function nightLight(c,weather,elevation=solarGeometry(c).elevationDeg){
 const gate=nightFraction(elevation);
 if(!gate)return 0;
 const moon=lunarGeometry(c);
 const disk=clamp((moon.elevationDeg-1)/24,0,1)*moon.illumination;
 const cloud=clamp(weather?.cloudCover??c?.cloudCover??0,0,1);
 const sky=.3*clamp((12+elevation)/6,0,1)+.43*disk;
 return gate*(1-sky*(1-.72*cloud));
}
export function solarGeometry(climate = DEFAULT_COASTAL_CLIMATE, weather = null) {
 const c = normalizeClimate(climate);
 const lat = c.latitude * DEG;
 const decl = solarDeclination(c.dayOfYear);
 const hourAngle = 15 * (c.solarHour - 12) * DEG;
 const sinEl = clamp(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle), -1, 1);
 const el = Math.asin(sinEl);
 const cosEl = Math.max(1e-5, Math.cos(el));
 const cosAz = clamp((Math.sin(decl) - Math.sin(lat) * sinEl) / (Math.cos(lat) * cosEl), -1, 1);
 let az = Math.acos(cosAz);
 if (Math.sin(hourAngle) > 0) az = TAU - az;

 const horiz = Math.cos(Math.max(-0.18, el));
 const sunY = Math.max(-0.18, sinEl);
 const rawDir = [horiz * Math.sin(northAngle-az), sunY, horiz * Math.cos(northAngle-az)];
 const norm = Math.hypot(...rawDir) || 1;
 const sunDirection = rawDir.map(v => v / norm);

 const elDeg = el / DEG;
 const azDeg = az / DEG;
 let airMass = 38;
 let directWm2 = 0;
 let diffuseWm2 = 0, clearNormalWm2 = 0, cloudDiffuseWm2 = 0;
 if (elDeg > 0.2) {
  airMass = 1 / (sinEl + 0.50572 * Math.pow(Math.max(0.1, elDeg + 6.07995), -1.6364));
  const i0 = incidentSolarWm2(c.dayOfYear);
  // Marine subtropical clear-sky broadband attenuation (Linke turbidity ~3.2)
  const clearBeam = i0 * Math.exp(-0.105 * 3.2 * Math.pow(airMass, 0.85));
  clearNormalWm2 = clearBeam;
  const clearDiff = i0 * sinEl * (0.09 + 0.06 * (1 - Math.exp(-0.18 * airMass)));
  const column = coastalAirColumn(c,sinEl,c.prevailingWindSpeed,weather,weather?.cloudLayers?seasonalRegime(c.dayOfYear,c.airTemperature).waterTempC:undefined);
  const flux = partitionDaylight(clearBeam*sinEl,clearDiff,sinEl,column);
  directWm2 = flux.direct;
  diffuseWm2 = flux.diffuse;
  cloudDiffuseWm2 = flux.scattered;
 } else if (elDeg > -8) {
  diffuseWm2 = Math.max(0, 18 * (elDeg + 8) / 8.2 * (1 - 0.4 * c.cloudCover));
 }
 return {
  sunDirection,
  elevationDeg: elDeg,
  azimuthDeg: azDeg,
  airMass, clearNormalWm2, cloudDiffuseWm2,
  directWm2,
  diffuseWm2,
  globalWm2: directWm2 + diffuseWm2
 };
}

// Priestley-Taylor (1972) equilibrium PET + Ghyben-Herzberg freshwater lens head +
// porous beach sand capillary fringe (Nielsen 1990; van Genuchten 1980).
export function climateHydrology(climate = DEFAULT_COASTAL_CLIMATE, sandMaterial = null) {
 const c = normalizeClimate(climate);
 const T = c.airTemperature;
 const esKpa = 0.6108 * Math.exp(17.27 * T / (T + 237.3));
 const vpdKpa = esKpa * (1 - c.relativeHumidity);
 const delta = 4098 * esKpa / Math.pow(T + 237.3, 2);
 const gamma = 0.0665;
 // Mean daily net radiation proxy modulated by cloudiness and solar temperature regime.
 const dayFactor = clamp(0.62 + 0.38 * Math.cos(TAU * (c.dayOfYear - 172) / 365), 0.35, 1.1);
 const rnMJ = (16.5 * dayFactor * (1 - 0.52 * c.cloudCover)) * (0.72 + 0.28 * clamp((T + 5) / 35, 0.1, 1.4));
 const petMmDay = clamp(1.26 * (delta / (delta + gamma)) * (rnMJ / 2.45) * (0.78 + 0.22 * clamp(vpdKpa / 1.1, 0.2, 2.2)), 0.5, 12);
 const petMPerYr = petMmDay * 0.36525;
 const moistureIndex = clamp(c.precipitation / Math.max(0.35, petMPerYr), 0.15, 2.6);
 // Ghyben-Herzberg lens head above sea level datum in barrier interior (40:1 density ratio)
 const lensHeight = clamp(0.08 + 0.29 * Math.pow(moistureIndex, 0.85), 0.06, 0.90);
 const porosity = sandMaterial?.porosity ?? 0.40;
 const permeability = sandMaterial?.permeability ?? 2e-10;
 const capillaryFringe = clamp(
  0.24 + 0.14 * (0.42 / Math.max(0.15, porosity)) * Math.pow(2e-10 / Math.max(1e-12, permeability), 0.14)
   + 0.08 * clamp(moistureIndex - 0.8, -0.5, 0.7),
  0.18, 0.58
 );
 const waveDecayLen = clamp(
  10.5 * Math.pow(Math.max(1e-12, permeability) / 2e-10, 0.22) / Math.max(0.25, porosity / 0.40),
  5.0, 22.0
 );
 const vanGenuchtenAlpha = 1.65 / capillaryFringe;
 const windNorm = c.prevailingWindSpeed / 6.8;
 const saltScale = clamp(0.28 + 0.72 * Math.pow(Math.max(0.05, windNorm), 0.82), 0.18, 2.2);
 const sandScale = clamp(Math.pow(Math.max(0, windNorm), 1.4) * clamp(1.15 - 0.18 * (moistureIndex - 1), 0.55, 1.45), 0.1, 3.0);
 return {
  esKpa, vpdKpa, petMPerYr, moistureIndex, lensHeight,
  capillaryFringe, waveDecayLen, vanGenuchtenAlpha, porosity, permeability,
  saltScale, sandScale
 };
}

// Thermal sea breeze tendency (Simpson 1994): peaks mid-afternoon on warm clear days.
export function seaBreezeTendency(climate = DEFAULT_COASTAL_CLIMATE) {
 const c = normalizeClimate(climate);
 const thermal = clamp((c.airTemperature - 14) / 18, -0.3, 1.2);
 const solar = Math.sin(clamp((c.solarHour - 7.5) / 11.5, 0, 1) * Math.PI);
 const clear = 1 - 0.65 * c.cloudCover;
 const onshoreMs = clamp(4.6 * thermal * solar * clear - 0.6 * (1 - solar), -1.5, 6.5);
 const label = onshoreMs > 2.2 ? 'Strong Gulf sea breeze' : onshoreMs > 0.6 ? 'Gentle sea breeze' : onshoreMs < -0.2 ? 'Weak land breeze' : 'Neutral coastal flow';
 return {onshoreMs, label};
}

function circDayDist(day, peak) {
 const diff = Math.abs(day - peak);
 return Math.min(diff, 365 - diff);
}

// St. Andrews / Shell Island (30.13°N) annual climatology, Gulf shelf thermal inertia,
// steric sea level cycle, Sargassum influx, and terrestrial/coastal phenology.
export function seasonalRegime(dayOfYear = 155, airTemperature = null) {
 const day = (((Number(dayOfYear) || 155) - 1) % 365 + 365) % 365 + 1;
 const springFlush = Math.exp(-0.5 * (circDayDist(day, 115) / 34) ** 2);
 const summerPeak = Math.exp(-0.5 * (circDayDist(day, 200) / 42) ** 2);
 const autumnFlush = Math.exp(-0.5 * (circDayDist(day, 290) / 34) ** 2);
 const winterDormancy = Math.exp(-0.5 * (circDayDist(day, 20) / 38) ** 2);
 const seasonName = day >= 75 && day <= 154 ? 'Spring'
  : day >= 155 && day <= 244 ? 'Summer'
   : day >= 245 && day <= 324 ? 'Autumn'
    : 'Winter';

 const meanAirTempC = 20.8 + 7.8 * Math.sin(TAU * (day - 108) / 365);
 const baseWater = 22.6 + 6.9 * Math.sin(TAU * (day - 133) / 365);
 const airNudge = Number.isFinite(airTemperature) ? clamp(0.28 * (airTemperature - meanAirTempC), -4.5, 4.5) : 0;
 const waterTempC = clamp(baseWater + airNudge, 10, 33);
 const stericSeaOffset = 0.072 * Math.sin(TAU * (day - 165) / 365);
 const sargassumFlux = clamp(0.45 + 1.05 * Math.exp(-0.5 * (circDayDist(day, 185) / 56) ** 2), 0.40, 1.55);
 // Gulf wintering window. Stagger northbound departures and the longer
 // southbound passage. This controls travel, never a multiplier on growth.
 const passage=(start,length)=>{
  const t=clamp((day-start)/length,0,1);
  return t*t*(3-2*t);
 };
 const shorebirdMigration = 1-passage(112,36)+passage(201,68);
 const seabirdBreeding = clamp(0.65 + 0.65 * Math.exp(-0.5 * (circDayDist(day, 165) / 62) ** 2), 0.60, 1.35);
 const pelagicWarmth = clamp((waterTempC - 13.5) / 14.5, 0.25, 1.20);

 return {
  day,
  seasonName,
  springFlush,
  summerPeak,
  autumnFlush,
  winterDormancy,
  meanAirTempC,
  waterTempC,
  stericSeaOffset,
  sargassumFlux,
  shorebirdMigration,
  seabirdBreeding,
  pelagicWarmth
 };
}

const MOON_PHASE_LABELS = ['New', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];

// Synodic lunar astronomy matched to the St. Andrews world compass
// and spring-neap beat alignment.
export function lunarGeometry(climate = DEFAULT_COASTAL_CLIMATE, ecoHours = 0) {
 const {moonDirection,phase,illumination}=coastalMoon(normalizeClimate(climate),ecoHours);
 const springNeap = clamp(0.5 + 0.5 * Math.cos(2 * TAU * phase), 0, 1);
 const el=Math.asin(clamp(moonDirection[1],-1,1));
 const az=(northAngle-Math.atan2(moonDirection[0],moonDirection[2])+TAU)%TAU;
 const phaseIdx = Math.floor((phase * 8 + 0.5) % 8);
 return {
  moonDirection,
  elevationDeg: el / DEG,
  azimuthDeg: az / DEG,
  phase,
  illumination,
  springNeap,
  phaseLabel: MOON_PHASE_LABELS[phaseIdx]
 };
}

export function stationPressure(c,weather){
 return weather?.mode!=='steady' && Number.isFinite(weather?.pressureHpa)
  ? weather.pressureHpa : c.surfacePressure??1013.25;
}
// Physical range of the local water boundary. Keep the unbounded gauge
// prediction available for surge diagnostics and the storm record.
export const coastalDatum=tide=>clamp(tide.effectiveDatumM,-.65,1.85);

// NOAA 8729210 Panama City / St. Andrews diurnal K1+O1+M2 microtidal harmonic +
// steric seasonal anomaly + Ekman/onshore wind setup + inverted barometer surge.
export function gulfTideState(climate = DEFAULT_COASTAL_CLIMATE, ecoHours = 0, wind = null, pressureHpa = 1013.25) {
 const c = normalizeClimate(climate);
 const {astroTideM,tideRateMPerHr,springNeap,stericM}=panamaTide(utcHours(lunarClockHours(c)+ecoHours),c.spinOffset??0,c.moonOffsetDeg??0);

 const wSpeed = wind?.speed ?? c.prevailingWindSpeed;
 const wRad = (wind?.heading ?? c.prevailingWindHeading) * DEG;
 const onshoreMs = wSpeed * (Math.cos(wRad) * INLAND_DIR_X + Math.sin(wRad) * INLAND_DIR_Z);
 const windSetupM = clamp(0.0014 * onshoreMs * Math.abs(onshoreMs), -0.26, 1.05);
 const pHpa = Number.isFinite(pressureHpa) ? pressureHpa : 1013.25;
 const barometricSurgeM = clamp((1013.25 - pHpa) * 0.010, -0.14, 0.95);
 const stormSurgeM = windSetupM + barometricSurgeM;

 const tideHeightM = astroTideM + stericM;
 const effectiveDatumM = c.seaLevelOffset + tideHeightM + stormSurgeM;
 const waveRunupM = clamp(0.08 + 0.018 * Math.max(0, wSpeed - 3.0) * (0.55 + 0.45 * clamp(onshoreMs / Math.max(1, wSpeed), -0.3, 1)), 0.06, 1.10);
 const overwashRisk = clamp((effectiveDatumM + waveRunupM - 0.52) / 0.65, 0, 1);

 const phaseLabel = Math.abs(tideRateMPerHr) < 0.012
  ? (astroTideM >= 0 ? 'high slack' : 'low slack')
  : (tideRateMPerHr > 0 ? 'flood' : 'ebb');
 const regimeLabel = springNeap > 0.65 ? 'Tropic' : springNeap < 0.35 ? 'Equatorial' : 'Mid';
 const strandingPulse = clamp((astroTideM > 0 && tideRateMPerHr < 0 ? 0.35 + 0.65 * springNeap : 0.25 * springNeap) + 0.45 * overwashRisk, 0, 1.6);

 return {
  astroTideM,
  tideRateMPerHr,
  springNeap,
  windSetupM,
  barometricSurgeM,
  stormSurgeM,
  stericM,
  tideHeightM,
  effectiveDatumM,
  waveRunupM,
  overwashRisk,
  phaseLabel,
  regimeLabel,
  strandingPulse
 };
}

export function effectiveCoastalWind(climate = DEFAULT_COASTAL_CLIMATE, baseWind = null, coupleSeaBreeze = false) {
 const c = normalizeClimate(climate);
 const baseSpd = baseWind?.speed ?? c.prevailingWindSpeed ?? 6.8;
 const baseHdg = baseWind?.heading ?? c.prevailingWindHeading ?? 65;
 const baseRad = baseHdg * DEG;
 let wx = baseSpd * Math.cos(baseRad);
 let wz = baseSpd * Math.sin(baseRad);
 const seaBreeze = seaBreezeTendency(c);
 if (coupleSeaBreeze) {
  wx += seaBreeze.onshoreMs * INLAND_DIR_X;
  wz += seaBreeze.onshoreMs * INLAND_DIR_Z;
 }
 const speed = Math.hypot(wx, wz);
 const heading = speed > 1e-4 ? Math.atan2(wz, wx) / DEG : baseHdg;
 return {speed, heading, wx, wz, seaBreezeMs: seaBreeze.onshoreMs};
}

function rgbMix(a, b, t) {
 const u = clamp(t, 0, 1);
 return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

// Compute physically coherent Rayleigh/Mie atmosphere, moonlight, storm attenuation, sun color, aerial haze and 9-band SH.
export function climateAtmosphere(climate = DEFAULT_COASTAL_CLIMATE, sandMaterial = null, weather = null) {
 const c = normalizeClimate(climate);
 const solar = solarGeometry(c,weather);
 const ecoHours = weather?.ecoHours ?? 0;
 const lunar = lunarGeometry(c, ecoHours);
 const hydrology = climateHydrology(c, sandMaterial);
 const sunDir = solar.sunDirection;
 const el = solar.elevationDeg;
 const day = clamp((el + 4) / 26, 0, 1);
 const high = clamp(el / 55, 0, 1);
 const twilight = Math.exp(-Math.pow((el - 1.5) / 6.2, 2));
 const humid = clamp((c.relativeHumidity - 0.35) / 0.65, 0, 1);
 const cloud = clamp(weather?.cloudCover ?? c.cloudCover, 0, 1);
 const stormDark = clamp(weather?.stormDarkness ?? 0, 0, 1);
 const fog = clamp(weather?.fogDensity ?? 0, 0, 1);
 const rain = clamp(weather?.rainIntensity ?? 0, 0, 1);
 const eyeClarity = clamp(weather?.eyeClarity ?? 0, 0, 1);
 // Live flashes light the current frame only. Do not bake them into the cached sky.
 const flash = weather?.storm?0:clamp(weather?.lightningFlash ?? 0, 0, 1);
 const pressureHpa = stationPressure(c,weather);

 // Nocturnal lunar irradiance factor when sun is down and moon is above horizon
 const nightMask = clamp(1 - (el + 4) / 6, 0, 1);
 const moonVis = nightMask * clamp((lunar.elevationDeg - 1) / 24, 0, 1);
 const moonGlow = moonVis * lunar.illumination * (1 - 0.72 * cloud) * (1 - 0.65 * fog);

 // Gulf subtropical sky palette in linear RGB: cerulean zenith, bright humid
 // aquamarine-blue horizon, amber-peach twilight glow near low sun elevations.
 let skyZenith = rgbMix([0.008, 0.015, 0.042], [0.032, 0.175, 0.56], Math.pow(day, 0.85));
 skyZenith = rgbMix(skyZenith, [0.22, 0.27, 0.33], cloud * 0.65 * day);

 let skyHorizon = rgbMix([0.025, 0.032, 0.062], [0.22, 0.46, 0.63], day);
 skyHorizon = rgbMix(skyHorizon, [0.48, 0.32, 0.38], twilight * 0.24 * (1 - cloud * 0.4) * (1 - 0.75 * stormDark));
 skyHorizon = rgbMix(skyHorizon, [0.38, 0.44, 0.49], (cloud * 0.58 + humid * 0.08) * day);

 if (moonGlow > 0.001) {
  skyZenith = [skyZenith[0] + 0.014 * moonGlow, skyZenith[1] + 0.020 * moonGlow, skyZenith[2] + 0.036 * moonGlow];
  skyHorizon = [skyHorizon[0] + 0.022 * moonGlow, skyHorizon[1] + 0.030 * moonGlow, skyHorizon[2] + 0.046 * moonGlow];
 }

 if (stormDark > 0.001) {
  const stormDay = 0.22 + 0.78 * day;
  const stormZ = [0.038 * stormDay, 0.050 * stormDay, 0.068 * stormDay];
  const stormH = [0.115 * stormDay, 0.135 * stormDay, 0.155 * stormDay];
  const darkWeight = stormDark * (1 - 0.55 * eyeClarity);
  skyZenith = rgbMix(skyZenith, stormZ, darkWeight * 0.84);
  skyHorizon = rgbMix(skyHorizon, stormH, clamp(darkWeight * 0.78 + rain * 0.18, 0, 0.92));
 }

 if (fog > 0.001) {
  const fogBase = rgbMix([0.028, 0.036, 0.050], [0.46, 0.51, 0.54], day);
  skyZenith = rgbMix(skyZenith, fogBase, fog * 0.68);
  skyHorizon = rgbMix(skyHorizon, fogBase, fog * 0.86);
 }

 const rainVeil = clamp(fog * 0.82 + rain * 0.46 + stormDark * 0.30, 0, 0.94);
 const hazeTarget = rgbMix([0.30, 0.48, 0.58], [0.22, 0.27, 0.32], clamp(stormDark + fog * 0.6, 0, 1));
 const hazeColor = rgbMix(skyHorizon, hazeTarget, 0.18 * day * (1 - twilight * 0.5) * (1 - 0.65 * rainVeil));

 const effCloudDirect = Math.max(cloud, stormDark * (1 - 0.65 * eyeClarity));
 const stormAttn = (1 - 0.84 * stormDark * (1 - 0.65 * eyeClarity)) * (1 - 0.58 * fog) * (1 - 0.30 * rain);
 // Direct sun radiance warms gently at low solar elevations via Rayleigh scattering.
 const sunIntensity = solar.clearNormalWm2 / 900 * stormAttn;
 // Scattering materials that integrate their own optical path must start
 // before broadband clear-air attenuation and display tint.
 const incidentSun=solar.clearNormalWm2>0?incidentSolarWm2(c.dayOfYear)/900*stormAttn:0;
 const sunTint = rgbMix([1.0, 0.30, 0.08], [1.04, 0.99, 0.94], clamp((el - 2) / 28, 0, 1));
 const sunColor = sunTint.map(v => v * sunIntensity);
 const keyLight = surfaceIlluminant(solar,sunColor,lunar,weather);

 // Ground bounce from bright Panhandle quartz sand + emerald shallows, darkened slightly when storm-soaked.
 const wetBounce = 1 - 0.34 * clamp(weather?.surfaceWetness ?? 0, 0, 1);
 const groundAlbedo = [
  (0.34 * day * wetBounce + 0.01 + 0.012 * moonGlow),
  (0.31 * day * wetBounce + 0.01 + 0.014 * moonGlow),
  (0.24 * day * wetBounce + 0.015 + 0.018 * moonGlow)
 ];
 const moonDir = lunar.moonDirection;
 const sh = projectSH(dir => {
  const up = clamp(dir[1], -1, 1);
  if (up < 0) {
   const g = Math.pow(clamp(-up, 0, 1), 0.5);
   const base = rgbMix(skyHorizon, groundAlbedo, 0.5 + 0.5 * g);
   return flash > 0.001 ? [base[0] + 0.14 * flash, base[1] + 0.17 * flash, base[2] + 0.26 * flash] : base;
  }
  const skyT = Math.pow(up, 0.56);
  let col = rgbMix(skyHorizon, skyZenith, skyT);
  const mu = clamp(dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2], 0, 1);
  const mie = Math.pow(mu, 8) * 0.35 * (0.4 + 0.6 * day) * (1 - 0.65 * effCloudDirect) * (1 - 0.6 * fog);
  col = [col[0] + sunColor[0] * mie, col[1] + sunColor[1] * mie, col[2] + sunColor[2] * mie];
  if (moonGlow > 0.001) {
   const mMu = clamp(dir[0] * moonDir[0] + dir[1] * moonDir[1] + dir[2] * moonDir[2], 0, 1);
   const mScatter = (0.015 + 0.045 * Math.pow(mMu, 6)) * moonGlow;
   col = [col[0] + 0.72 * mScatter, col[1] + 0.84 * mScatter, col[2] + 1.15 * mScatter];
  }
  if (flash > 0.001) {
   col = [col[0] + 0.36 * flash, col[1] + 0.44 * flash, col[2] + 0.68 * flash];
  }
  return col;
 });
 balanceSkylight(sh,solar,(1-day)*(.006+.010*lunar.illumination*Math.max(0,lunar.moonDirection[1]))*(1-.6*cloud));
 const environment = Array.from({length: 9}, (_, i) => new THREE.Vector3(sh[i * 3], sh[i * 3 + 1], sh[i * 3 + 2]));

 const hazeDensity = 1.0 + 36.0 * Math.pow(fog, 1.55) + 11.0 * Math.pow(rain, 1.35) + 2.8 * stormDark;
 const shadowSoftness = clamp(Math.max(effCloudDirect, 0.94 * stormDark, 0.88 * fog), 0, 1);
 const nightMoonFactor = moonVis * (0.15 + 0.85 * lunar.illumination) * (1 - 0.8 * effCloudDirect) * (1 - 0.7 * fog);

 return {
  climate: c,
  solar, lunar, keyLight,
  hydrology,
  seaBreeze: seaBreezeTendency(c),
  season: seasonalRegime(c.dayOfYear, c.airTemperature),
  tide: gulfTideState(c, ecoHours, null, pressureHpa),
  sunDirection: sunDir,
  incidentSun,pressureHpa,
  sunColor,
  skyZenith,
  skyHorizon,
  hazeColor,
  hazeDensity,
  shadowSoftness,
  nightVis: nightMask * (1 - 0.82 * effCloudDirect) * (1 - 0.85 * fog),
  nightMoonFactor,
  environment,
  highSun: high
 };
}

export function coastalSkyMaterial(uniforms = {}) {
 const matUniforms = {
  equatorToSky: {value:new THREE.Matrix3()},
  cloudDrift: {value: new THREE.Vector2()},
  stormParams: {value: new THREE.Vector4()},
  moonDir: {value: new THREE.Vector3(0, 1, 0)},
  moonParams: {value: new THREE.Vector4()},
  lightningDir: {value: new THREE.Vector3(0, 1, 0)},
  lightningFlash: {value: 0},
  ...uniforms
 };
 return new THREE.ShaderMaterial({
  uniforms: matUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: false,
  vertexShader: `
   varying vec3 worldDir;
   void main(){
    worldDir=position;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*(normalize(position)*500.),1.);
    #ifdef ISLAND_BACKGROUND
     gl_Position=clip.xyww;
    #else
     gl_Position=vec4(clip.xy,min(clip.z,clip.w*.999999),clip.w);
    #endif
   }`,
  fragmentShader: `
   uniform vec3 sunDirection,sunColor,skyZenith,skyHorizon,hazeColor,lightningDir;
   uniform vec4 stormParams;
   #ifdef STORM_ELECTRICITY
   ${densityGLSL}
   uniform vec2 cloudDriftKm;
   uniform vec3 channelEnds[2];
   // Sample the advected lower deck only while illuminated. A deep
   // column hides an embedded source, even when sky alpha saturates.
   float flashColumn(vec3 ray,float h){
    vec3 eye=.001*cameraPosition;
    float t=(cloudLayer.x+h*cloudLayer.y-eye.y)/(ray.y<0.?min(ray.y,-.001):max(ray.y,.001));
    if(t<0.||t>16.)return 0.;
    vec3 p=eye+t*ray;
    p.xz-=cloudDriftKm;
    // Preserve internal detail from the same two cloud octaves even
    // where the normal camera-facing column is completely opaque.
    vec3 q=p/vec3(${CLOUD_PERIOD.toFixed(1)},${CLOUD_VERTICAL_PERIOD.toFixed(1)},${CLOUD_PERIOD.toFixed(1)});
    float detail=texture(cloudNoise,q*vec3(5.,8.,5.)).b-.5;
    float eddy=texture(cloudNoise,q*vec3(2.,4.,2.)).g-.5;
    return (condensate(p)+.45*detail+.78*eddy)*(1.-smoothstep(10.,16.,t));
   }
   #elif defined(DIFFRACTING_SKY)
   uniform vec4 upperDecks;
   #endif
   uniform vec2 cloudDrift;
   uniform float cloudCover,lightningFlash;
   varying vec3 worldDir;
   ${cloudSkyGLSL}
   ${galaxyGLSL}
   #ifdef UPPER_SKY
    ${upperSkyGLSL}
   #endif
   void main(){
    vec3 d=normalize(worldDir);
    float up=clamp(d.y,0.,1.);
    float stormDark=clamp(stormParams.x,0.,1.);
    float fogDens=clamp(stormParams.y,0.,1.);
    float rainInt=clamp(stormParams.z,0.,1.);
    float eyeClear=clamp(stormParams.w,0.,1.);
    float effCloud=clamp(mix(cloudCover,max(cloudCover,.94),stormDark*.85),0.,1.);
    float eyeHole=eyeClear*smoothstep(.42,.92,up);
    effCloud=max(.04*cloudCover,effCloud*(1.-.86*eyeHole));

    vec3 col=mix(skyHorizon,skyZenith,pow(up,.48));
    vec3 sunD=normalize(sunDirection);
    float mu=max(0.,dot(d,sunD));
    float sunVisSky=(1.-stormDark*.82*(1.-eyeHole))*(1.-fogDens*.75);
    float horizonWarm=pow(1.-up,4.)*pow(mu,2.2)*(1.-.5*effCloud)*sunVisSky;
    float broadGlare=1.;
    #ifdef DIFFRACTING_SKY
     // In a thin diffracting veil the cloud pass supplies the forward lobe.
     broadGlare=(1.-.92*smoothstep(.12,.7,max(upperDecks.z,upperDecks.w)))*smoothstep(-.0145,.027,sunD.y);
    #endif
    col+=sunColor*(.28*horizonWarm+.24*pow(mu,12.)*(1.-.65*effCloud)*sunVisSky+.95*broadGlare*pow(mu,140.)*(1.-effCloud)*sunVisSky);
    float disk=smoothstep(.99968,.99990,mu)*smoothstep(-.04,.06,d.y);
    #ifdef DIFFRACTING_SKY
     float discEdge=clamp(fwidth(mu),.0000003,.000012);
     disk=smoothstep(.9999892-discEdge,.9999892+discEdge,mu)*smoothstep(-.04,.06,d.y);
    #endif
    col+=sunColor*disk*5.5;

    if(d.y>0.&&moonParams.z>.001)col+=galaxy(d)*moonParams.z;
    col=marineMoon(d,col,col,0.);
    #ifdef UPPER_SKY
     col+=upperRadiance(d);
    #endif
    if(d.y<0.)col=mix(hazeColor,skyHorizon*.55,clamp(-d.y*3.,0.,1.));
    vec4 atmosphere=cloudSky(d);
    #ifdef ISLAND_HORIZON
     // Below the horizontal the dome has no cloud texels. Extending row
     // zero paints vertical streaks into the gap beyond the water plane.
     float elevated=smoothstep(35.,1200.,cameraPosition.y);
     float veil=smoothstep(-.008-.032*elevated,.065*elevated,d.y);
     veil=mix(veil,1.,cloudBelow);
     atmosphere=mix(vec4(0.,0.,0.,1.),atmosphere,veil);
     col=mix(hazeColor,col,veil);
    #endif
    col=lowSunDisc(atmosphere.rgb+atmosphere.a*col,d,0.,atmosphere.a,fwidth(d.y));
    #ifdef UPPER_SKY
     col+=crystalLight(d,sunD)*sunVisSky;
    #endif
    #ifdef STORM_ELECTRICITY
     if(lightningFlash>.0001){
      float center=max(0.,dot(d,lightningDir));
      float a=max(0.,dot(d,channelEnds[0])),b=max(0.,dot(d,channelEnds[1]));
      float sheet=.042+.5*pow(center,4.)+.51*pow(center,26.)+.38*pow(a,34.)+.26*pow(b,29.);
      float mass=.5*flashColumn(d,.16)+.32*flashColumn(d,.23)+.18*flashColumn(d,.37);
      float through=mix(1.,clamp(1.32-.9*mass,.38,1.42),smoothstep(.04,.22,abs(d.y))*(1.-atmosphere.a));
      col+=vec3(.58,.69,1.)*lightningFlash*sheet*through*(.05+.95*(1.-atmosphere.a));
     }
    #else
     col+=vec3(.58,.72,1.10)*lightningFlash*(.25+.85*pow(max(0.,dot(d,normalize(lightningDir))),2.6))*(1.-atmosphere.a);
    #endif
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
}
