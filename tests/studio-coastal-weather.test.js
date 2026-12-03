import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {
 DEFAULT_COASTAL_CLIMATE,
 climateAtmosphere,
 coastalSkyMaterial,
 gulfTideState,
 lunarGeometry
} from '../src/asset-studio/coastal-climate.js';
import {
 WEATHER_MODES,
 CoastalWeatherSim,
 CoastalWeatherView,
 buildLightningBolt,
 hollandHurricaneProfile
} from '../src/asset-studio/coastal-weather.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {OceanView} from '../src/asset-studio/ocean-view.js';
import {WetlandView} from '../src/asset-studio/wetland-view.js';
import {groundSurface} from '../src/asset-studio/ground-surface.js';
import {material as studioMaterial} from '../src/asset-studio/model.js';

const mockLighting = 'uniform vec3 sunDirection,sunColor;float sampleSunShadow(vec3 p,vec3 n){return 1.;}vec3 shadeLit(vec3 b,vec3 n,vec3 p,vec4 pr,float v){return b;}vec3 shade(vec3 b,vec3 n,vec3 p,vec4 pr){return b;}vec3 env(vec3 r,float rough){return vec3(.5);}';

test('Lunar synodic astronomy, inverted barometer storm surge, and blowout low tides', () => {
 let minIllum = 1, maxIllum = 0, fullDay = 1, newDay = 1;
 for (let d = 1; d <= 32; d++) {
  const l = lunarGeometry({...DEFAULT_COASTAL_CLIMATE, dayOfYear: d, solarHour: 0});
  const norm = Math.hypot(...l.moonDirection);
  assert.ok(Math.abs(norm - 1) < 1e-6, 'moonDirection is normalized unit vector');
  assert.ok(l.phase >= 0 && l.phase < 1, 'synodic lunar phase in [0,1)');
  assert.ok(l.springNeap >= 0 && l.springNeap <= 1, 'springNeap bounded in [0,1]');
  if (l.illumination < minIllum) { minIllum = l.illumination; newDay = d; }
  if (l.illumination > maxIllum) { maxIllum = l.illumination; fullDay = d; }
 }
 assert.ok(minIllum < 0.02, `New moon illumination near zero (${minIllum.toFixed(3)} at day ${newDay})`);
 assert.ok(maxIllum > 0.98, `Full moon illumination near one (${maxIllum.toFixed(3)} at day ${fullDay})`);

 const fullMoon = lunarGeometry({...DEFAULT_COASTAL_CLIMATE, dayOfYear: fullDay, solarHour: 0});
 const newMoon = lunarGeometry({...DEFAULT_COASTAL_CLIMATE, dayOfYear: newDay, solarHour: 0});
 assert.ok(fullMoon.springNeap > 0.90 && newMoon.springNeap > 0.90, 'New and Full moons align with peak spring-neap alignment');
 assert.ok(fullMoon.elevationDeg > 25, `Full moon near local midnight stands high above horizon (${fullMoon.elevationDeg.toFixed(1)}°)`);

 // Backward compatibility at default sea-level pressure 1013.25 hPa
 const tDefault = gulfTideState(DEFAULT_COASTAL_CLIMATE, 0, {speed: 8, heading: 65});
 assert.equal(tDefault.barometricSurgeM, 0);
 assert.equal(tDefault.stormSurgeM, tDefault.windSetupM);

 // Cat 4 hurricane 948 hPa + 42 m/s onshore wind vs winter 1025 hPa offshore north blowout
 const cat4 = gulfTideState(DEFAULT_COASTAL_CLIMATE, 0, {speed: 42, heading: 65}, 948);
 const winterBlowout = gulfTideState(DEFAULT_COASTAL_CLIMATE, 0, {speed: 14, heading: -115}, 1025);
 assert.ok(cat4.barometricSurgeM > 0.60 && cat4.barometricSurgeM < 0.70, `Inverted barometer surge ~+0.65m (${cat4.barometricSurgeM.toFixed(3)})`);
 assert.ok(cat4.stormSurgeM > 1.3 && cat4.overwashRisk > 0.85, `Hurricane surge pushes overwash risk high (${cat4.stormSurgeM.toFixed(2)}m)`);
 assert.ok(winterBlowout.barometricSurgeM < -0.10 && winterBlowout.stormSurgeM < -0.20, `Winter blowout drops effective water level (${winterBlowout.stormSurgeM.toFixed(2)}m)`);
});

test('Holland hurricane radial profile and deterministic synoptic CoastalWeatherSim regimes', () => {
 assert.deepEqual(WEATHER_MODES, ['steady', 'auto', 'fair', 'fog', 'cold-front', 'thunderstorm', 'tropical-storm', 'hurricane']);

 const atRmax = hollandHurricaneProfile(26, 46, 26, 948);
 const inEye = hollandHurricaneProfile(4, 46, 26, 948);
 const outer = hollandHurricaneProfile(90, 46, 26, 948);
 assert.ok(Math.abs(atRmax.windSpeedMs - 46) < 1e-6, `Peak gradient wind occurs strictly at rMax (${atRmax.windSpeedMs})`);
 assert.ok(inEye.windSpeedMs < 5 && inEye.eyeClarity > 0.70 && inEye.pressureHpa < atRmax.pressureHpa, 'Inside calm eye wind drops, eye clears, pressure hits minimum');
 assert.ok(outer.windSpeedMs < atRmax.windSpeedMs && outer.pressureHpa > atRmax.pressureHpa, 'Outer bands decay in wind and recover pressure');

 // Twin-instance determinism
 const a = new CoastalWeatherSim(2187);
 const b = new CoastalWeatherSim(2187);
 a.setMode('thunderstorm');
 b.setMode('thunderstorm');
 for (let i = 0; i < 120; i++) {
  a.step(0.1, DEFAULT_COASTAL_CLIMATE, null, 1);
  b.step(0.1, DEFAULT_COASTAL_CLIMATE, null, 1);
 }
 assert.deepEqual(a.snapshot(), b.snapshot(), 'CoastalWeatherSim steps deterministically');
 assert.ok(a.rainRateMmHr > 25 && a.surfaceWetness > 0.35, 'Thunderstorm accumulates substantial rain & surface wetness');

 // Hurricane track transition: front onshore eyewall -> calm eye -> reversed back offshore eyewall
 const hSim = new CoastalWeatherSim(2187);
 hSim.setMode('hurricane');
 let minEyeWind = Infinity, peakWind = 0, minPress = 2000;
 let sawFrontOnshore = false, sawCalmEye = false, sawBackOffshore = false;
 for (let i = 0; i < 780; i++) {
  hSim.step(0.1, {...DEFAULT_COASTAL_CLIMATE, dayOfYear: 245}, null, 60);
  peakWind = Math.max(peakWind, hSim.windSpeed);
  minEyeWind = Math.min(minEyeWind, hSim.windSpeed);
  minPress = Math.min(minPress, hSim.pressureHpa);
  if (hSim.windSpeed > 32 && hSim.windHeading > 20 && hSim.windHeading < 100) sawFrontOnshore = true;
  if (hSim.eyeClarity > 0.55 && hSim.windSpeed < 16) sawCalmEye = true;
  if (hSim.windSpeed > 32 && (hSim.windHeading < -80 || hSim.windHeading > 160)) sawBackOffshore = true;
 }
 assert.ok(sawFrontOnshore && sawCalmEye && sawBackOffshore, `Hurricane traversed front eyewall -> eye -> reversed back eyewall (peak ${peakWind.toFixed(1)} m/s, minEye ${minEyeWind.toFixed(1)} m/s, minP ${minPress.toFixed(1)} hPa)`);
 assert.ok(minPress < 962, `Central pressure drops sharply inside hurricane core (${minPress.toFixed(1)} hPa)`);

 // Fog and Cold Front checks + forked lightning bolt + delayed thunder queue
 const fogSim = new CoastalWeatherSim(99);
 fogSim.setMode('fog');
 for (let i = 0; i < 40; i++) fogSim.step(0.1, DEFAULT_COASTAL_CLIMATE, null, 1);
 assert.ok(fogSim.fogDensity > 0.65 && fogSim.visibilityM < 800, `Marine fog cuts visibility cleanly (${fogSim.visibilityM} m)`);

 const cfSim = new CoastalWeatherSim(77);
 cfSim.setMode('cold-front');
 for (let i = 0; i < 80; i++) cfSim.step(0.1, {...DEFAULT_COASTAL_CLIMATE, dayOfYear: 25}, null, 240);
 assert.ok(cfSim.pressureHpa > 1013 || cfSim.tempDeltaC < -2, 'Cold front drops temperature and shifts to offshore high pressure');

 // Auto seasonal regime contrast (July afternoon vs January)
 const autoSummer = new CoastalWeatherSim(404);
 autoSummer.setMode('auto');
 let sawSummerStorm = false;
 for (let i = 0; i < 900; i++) {
  autoSummer.step(0.1, {...DEFAULT_COASTAL_CLIMATE, dayOfYear: 205, solarHour: 15.5, airTemperature: 31}, null, 600);
  if (autoSummer.regime === 'thunderstorm') sawSummerStorm = true;
 }
 assert.ok(sawSummerStorm, 'Auto synoptic mode spawns summer afternoon convective thunderstorms');

 // Procedural bolt geometry & delayed thunder event
 const segs = buildLightningBolt(25, -40, 0.4, 160, Math.random);
 assert.ok(segs.length >= 20, `Forked bolt constructs >=20 connected segments (${segs.length})`);
 const strikeSim = new CoastalWeatherSim(1234);
 strikeSim.triggerLightning(80, -30, 0.2);
 assert.equal(strikeSim.bolts.length, 1);
 strikeSim.step(0.02, DEFAULT_COASTAL_CLIMATE, null, 1);
 assert.ok(strikeSim.lightningFlash > 0.35, `Fresh bolt emits bright flash (${strikeSim.lightningFlash.toFixed(2)})`);
 for (let i = 0; i < 20; i++) strikeSim.step(0.05, DEFAULT_COASTAL_CLIMATE, null, 1);
 const thEvents = strikeSim.drainThunderEvents();
 assert.ok(thEvents.length >= 1 && thEvents[0].radius >= 150, 'Lightning bolt delivers delayed long-radius acoustic thunder wave');
 assert.equal(strikeSim.bolts.length, 0, 'Short flash decays cleanly after ~0.35s without lingering glow');
});

test('Weather couples wet WindSand suppression, ecology hydrology, fauna thunder/rain shelter, and shaders', () => {
 const land = new Wetland(2187, DEFAULT_COASTAL_CLIMATE);
 const sandMat = studioMaterial('sand', 'Sand', '#ddd6c7', {phase: 'granular', density: 1600, friction: 0.58, moisture: 0.01, cohesion: 0, adhesion: 0});

 // 1. Rain-soaked beach sand suppresses WindSand entrainment and saltation
 const dryLand = Object.assign(Object.create(land), {height: () => 2.5, shoreDistance: () => 25, surfaceWetness: 0});
 const wetLand = Object.assign(Object.create(land), {height: () => 2.5, shoreDistance: () => 25, surfaceWetness: 0.92});
 const drySand = new WindSand(dryLand);
 const wetSand = new WindSand(wetLand);
 const gale = {speed: 22, heading: 65};
 for (let i = 0; i < 45; i++) {
  drySand.advance(0.05, gale, sandMat);
  wetSand.advance(0.05, gale, sandMat);
 }
 assert.ok(drySand.grains.length > 5 && wetSand.grains.length < drySand.grains.length * 0.4, `Rain-soaked beach suppresses blowing sand (dry=${drySand.grains.length}, wet=${wetSand.grains.length})`);

 // 2. Ecology links barometric storm surge -> overwash and live rainfall -> lens recharge + insect damping
 const ecoDry = new CoastalEcologySim();
 const ecoHurr = new CoastalEcologySim();
 const hurrWeather = {pressureHpa: 950, rainRateMmHr: 65, rainIntensity: 0.85, surfaceWetness: 0.9, stormDarkness: 0.9, cloudCover: 0.98};
 ecoDry.step(40, DEFAULT_COASTAL_CLIMATE, {speed: 6, heading: 65}, null);
 ecoHurr.step(40, DEFAULT_COASTAL_CLIMATE, {speed: 38, heading: 65}, hurrWeather);
 assert.ok(ecoHurr.fluxes.overwashFlux > ecoDry.fluxes.overwashFlux + 0.5, 'Hurricane barometer surge amplifies coastal overwash');
 assert.ok(ecoHurr.activity('sandGnats', DEFAULT_COASTAL_CLIMATE, gale, hurrWeather) < ecoDry.activity('sandGnats', DEFAULT_COASTAL_CLIMATE, {speed: 1, heading: 65}, null) * 0.3, 'Downpour gates flying insect activity');

 // 3. Thunder stimulus scatters terrestrial birds/crabs without terrorizing deep fish; heavy rain shelters birds/gnats
 const fauna = new CoastalFaunaSim(2187);
 fauna.spawn(land);
 const gull = fauna.agents.find(a => a.speciesId === 'laughing-gull' && a.emerged);
 const fish = fauna.agents.find(a => a.speciesId === 'baitfish' && a.emerged);
 assert.ok(gull && fish);
 gull.fear = 0; fish.fear = 0;
 fauna.stimuli.emit(gull.x + 25, 0.5, gull.z, 'thunder', 1.6, 180, 0, 0, 0, 1.2);
 fauna.stimuli.emit(fish.x + 25, 0.5, fish.z, 'thunder', 1.6, 180, 0, 0, 0, 1.2);
 const gullThreat = fauna.stimuli.senseThreat(gull, null, 0).threat;
 const fishThreat = fauna.stimuli.senseThreat(fish, null, 0).threat;
 assert.ok(gullThreat > 0.45 && fishThreat < gullThreat * 0.25, `Thunder startles air fauna (${gullThreat.toFixed(2)}) far more than underwater fish (${fishThreat.toFixed(2)})`);

 const rainWeather = {rainIntensity: 0.85, windSpeed: 12, weatherClock: 3.0};
 const tern = fauna.agents.find(a => a.speciesId === 'royal-tern' && a.emerged);
 const gnat = fauna.agents.find(a => a.speciesId === 'sand-gnat' && a.emerged);
 fauna.stimuli.clear();
 if (tern) { tern.fear = 0; tern.divePhase = 'patrol'; }
 if (gnat) gnat.fear = 0;
 for (let i = 0; i < 12; i++) fauna.step(0.05, land, {speed: 8, x: 4, z: 6}, null, null, null, rainWeather);
 assert.ok(gnat.state === 'sheltering' || gnat.state === 'scattering', `Rain sends gnats into stem shelter (${gnat.stateLabel})`);
 if (tern) assert.ok(tern.state === 'roosting' || tern.state === 'landing', `Heavy rain grounds terns toward roost (${tern.state}: ${tern.stateLabel})`);

 // 4. Atmospheric optics + shader construction & neutral defaults
 const clearAtm = climateAtmosphere(DEFAULT_COASTAL_CLIMATE, sandMat, null);
 const stormAtm = climateAtmosphere(DEFAULT_COASTAL_CLIMATE, sandMat, hurrWeather);
 const fogAtm = climateAtmosphere(DEFAULT_COASTAL_CLIMATE, sandMat, {fogDensity: 0.9, cloudCover: 0.75});
 assert.equal(clearAtm.hazeDensity, 1);
 assert.ok(fogAtm.hazeDensity > 15 && stormAtm.hazeDensity > 8, 'Fog & rain increase atmospheric hazeDensity cleanly');
 assert.ok(stormAtm.sunColor[0] < clearAtm.sunColor[0] * 0.5, 'Storm overcast attenuates direct sunlight');

 const skyMat = coastalSkyMaterial({
  sunDirection: {value: new T.Vector3(0, 1, 0)},
  sunColor: {value: new T.Color()},
  skyZenith: {value: new T.Color()},
  skyHorizon: {value: new T.Color()},
  hazeColor: {value: new T.Color()},
  cloudCover: {value: 0.2}
 });
 assert.ok(skyMat.fragmentShader.includes('moonDir') && skyMat.fragmentShader.includes('lightningFlash'));
 skyMat.dispose();

 const ov = new OceanView(new T.Scene(), {value: Array.from({length: 9}, () => new T.Vector3())}, mockLighting);
 assert.deepEqual(ov.uniforms.weatherWater.value.toArray(), [0, 0, 0, 0]);
 assert.equal(ov.uniforms.hazeDensity.value, 1);
 ov.dispose();

 const mockHost = {
  uniforms: {sunDirection: {value: new T.Vector3(0, 1, 0)}, sunColor: {value: new T.Color()}, hazeColor: {value: new T.Color()}, hazeDensity: {value: 1}, grainMap: {value: null}, height0: {value: null}, height1: {value: null}, height2: {value: null}, bandMix: {value: new T.Vector3()}, rings: {value: []}, ringCount: {value: 0}, ringAttenuation: {value: new Float32Array(12)}, clipWaves: {value: false}, clipHeights: {value: new T.Vector2()}, clipFloor: {value: 0}, seaLevel: {value: 0}, coastalWater: {value: new T.Vector4()}},
  oceanView: {uniforms: {mirrorColor: {value: null}, mirrorVP: {value: new T.Matrix4()}}},
  sandView: {texture: null},
  scene: new T.Scene(),
  groundMaterial: new T.ShaderMaterial({uniforms: {color: {value: new T.Color()}, properties: {value: new T.Vector4()}}}),
 };
 groundSurface(mockHost, mockLighting);
 const wv = new WetlandView(mockHost, mockLighting);
 assert.ok(wv.weather instanceof CoastalWeatherSim && wv.weatherView instanceof CoastalWeatherView);
 assert.deepEqual(wv.uniforms.weatherA.value.toArray(), [0, 0, 0, 1]);
 assert.equal(wv.uniforms.hazeDensity.value, 1);
 wv.weatherView.update(wv.weather, new T.PerspectiveCamera(), land, 0, 0);
 assert.equal(wv.weatherView.rainMesh.visible, false);
 assert.equal(wv.weatherView.boltMesh.visible, false);
 wv.dispose();
 mockHost.finishMap?.dispose();
});

test('lunar transit drifts relative to noon and survives a solar edit or year wrap',()=>{
 const c={...DEFAULT_COASTAL_CLIMATE,dayOfYear:14,solarHour:9};
 assert.ok(lunarGeometry(c).elevationDeg>30);
 assert.ok(lunarGeometry({...c,solarHour:0}).elevationDeg<0);
 const start={...c,lunarHours:365*24-1};
 const end={...start,dayOfYear:1,solarHour:1,lunarHours:start.lunarHours+2};
 assert.deepEqual(lunarGeometry(start,2),lunarGeometry(end));
 assert.deepEqual(lunarGeometry(start),lunarGeometry({...start,solarHour:19}));
 const dot=(a,b)=>a.moonDirection.reduce((sum,v,i)=>sum+v*b.moonDirection[i],0);
 const now=lunarGeometry(c);
 assert.ok(dot(now,lunarGeometry(c,12))<-.5);
 assert.ok(dot(now,lunarGeometry(c,24.84))>dot(now,lunarGeometry(c,24)));
 assert.ok(Math.abs(now.illumination+lunarGeometry(c,29.530588*12).illumination-1)<.025);
});
