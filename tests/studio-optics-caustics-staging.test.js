import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {WindSea} from '../src/asset-studio/ocean.js';
import {evaluateWaveCaustic, reflectedSurfaceClip, waveCaustics, waveHeight} from '../src/asset-studio/wave-surface.js';
import {sampleWaveContact} from '../src/asset-studio/fluid-forces.js';
import {PolishedView} from '../src/asset-studio/polished-view.js';
import {ReedTransparency} from '../src/asset-studio/reed-transparency.js';
import {WaterCapture} from '../src/asset-studio/water-capture.js';
import {
 StagingGizmo,
 applyUniformScale,
 computeAxisRotationDelta,
 computeAxisTranslationDelta,
 computeUniformScaleFactor
} from '../src/asset-studio/staging-gizmo.js';

test('wave caustic intensity is unity on calm flat water and focuses under wave crests vs troughs', () => {
 const calm = new WindSea(0, 0, 0);
 calm.sampleTime(1.0);
 assert.equal(evaluateWaveCaustic(calm, 4, -3, 0.8, [0, 1, 0]), 1);

 const windy = new WindSea(10.5, 18, 0.2);
 windy.sampleTime(2.5);
 const heights = [];
 const caustics = [];
 const deltas = [];
 for (let i = -8; i <= 8; i++) {
  const x = i * 0.8;
  const h = windy.bulk(x, 0);
  const lap = (windy.bulk(x + 0.625, 0) - 2 * h + windy.bulk(x - 0.625, 0)) / (0.625 * 0.625);
  heights.push(h);
  deltas.push(lap);
  caustics.push(evaluateWaveCaustic(windy, x, 0, 1.1, [0, 1, 0]));
 }
 const minC = Math.min(...caustics), maxC = Math.max(...caustics);
 assert.ok(maxC > 1.20 && minC < 0.94, `Expected clear wave caustic contrast, got [${minC.toFixed(3)}, ${maxC.toFixed(3)}]`);
 // Concave-down crests (negative curvature) should focus higher intensity than troughs.
 let crestSum = 0, crestCount = 0, troughSum = 0, troughCount = 0;
 for (let i = 0; i < deltas.length; i++) {
  if (deltas[i] < -0.02) { crestSum += caustics[i]; crestCount++; }
  else if (deltas[i] > 0.02) { troughSum += caustics[i]; troughCount++; }
 }
 assert.ok(crestCount > 0 && troughCount > 0, 'Expected both crests and troughs in wave sample');
 assert.ok(crestSum / crestCount > troughSum / troughCount, 'Wave crests must focus higher caustic intensity than troughs');
});

test('ball-drop splash ripple produces expanding concentric caustic peak matching surface ring radius', () => {
 const sea = new WindSea(0, 0, 0);
 sea.sampleTime(0.0);
 sea.splash(0, 0, 1.4, 0, 0, 1.6);
 // Advance 0.35 s so primary expanding ring sits at r = 2 * age = 0.70 m
 const age = 0.35;
 sea.sampleTime(age);
 const ringRadius = 2 * age;
 const atRingCrest = evaluateWaveCaustic(sea, ringRadius, 0, 0.65, [0, 1, 0]);
 const offRing = evaluateWaveCaustic(sea, ringRadius + 0.26, 0, 0.65, [0, 1, 0]);
 const farCalm = evaluateWaveCaustic(sea, 8.0, 0, 0.65, [0, 1, 0]);
 assert.ok(atRingCrest > 1.35, `Expected bright splash caustic on expanding ring crest, got ${atRingCrest}`);
 assert.ok(atRingCrest > offRing, `Expected ring crest caustic (${atRingCrest}) > neighboring trough (${offRing})`);
 assert.ok(Math.abs(farCalm - 1) < 1e-4, `Expected calm far from splash, got ${farCalm}`);

 // Lifting a water scoop creates a surface depression with diverging light (< 1.0)
 const scoopSea = new WindSea(0, 0, 0);
 scoopSea.sampleTime(1.0);
 scoopSea.lift(0, 0, 0.45);
 const underScoop = evaluateWaveCaustic(scoopSea, 0, 0, 0.55, [0, 1, 0]);
 assert.ok(underScoop < 0.98, `Expected diverging caustic under water scoop depression, got ${underScoop}`);
});

test('sampleWaveContact falls back to splash ripple when vertical entry misses horizontal probe', () => {
 const sea = new WindSea(0, 0, 0);
 sea.sampleTime(1.0);
 const record = { entryImpact: true, probes: 0 };
 sampleWaveContact(sea, record, { x: 2.5, y: -0.25, z: -1.5 }, 0.35, { x: 0, y: -3.2, z: 0 }, () => null);
 assert.equal(sea.ripples.length, 1);
 assert.ok(Math.abs(sea.ripples[0].x - 2.5) < 1e-6 && Math.abs(sea.ripples[0].z - (-1.5)) < 1e-6);
});

test('waveCaustics GLSL chunk composes cleanly after reflectedSurfaceClip without duplicate declarations', () => {
 const combined = reflectedSurfaceClip + waveCaustics;
 assert.equal(combined.match(/float elevation\(/g)?.length, 1);
 assert.equal(combined.match(/uniform sampler2D height0\b/g)?.length, 1);
 assert.equal(combined.match(/uniform sampler2D slope0\b/g)?.length, 1);
 assert.ok(combined.includes('waterCausticIntensity'));
 assert.ok(waveHeight.includes('float elevation(vec2 p)'));
});

test('optics pipeline exposes plant depth-write and underwater clip uniforms safely', () => {
 const u = {
  environment: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  sunDirection: { value: new THREE.Vector3(0, 1, 0) },
  sunColor: { value: new THREE.Color(1, 1, 1) },
  skyColor: { value: new THREE.Color(0.5, 0.7, 0.9) },
  submerged: { value: 0 },
  sceneColor: { value: null }, sceneDepth: { value: null },
  bulkColor: { value: null }, bulkDepth: { value: null },
  clipHeights: { value: new THREE.Vector2(-1, 1) },
  bandMix: { value: new THREE.Vector3() },
  seaLevel: { value: 0 },
  coastalWater: { value: new THREE.Vector4() },
  rings: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) },
  ringAttenuation: { value: new Float32Array(12) },
  ringCount: { value: 0 },
  height0: { value: null }, height1: { value: null }, height2: { value: null },
  cameraWorld: { value: new THREE.Matrix4() }
 };
 const lighting = 'vec3 env(vec3 n,float d){return vec3(.5);} vec3 studioIrradiance(vec3 p,vec3 n,vec3 v,float r,out vec3 h){h=vec3(0);return vec3(0);} float sampleSunShadow(vec3 p,vec3 n){return 1.;}';
 const cap = new WaterCapture(u, lighting);
 assert.ok('opticsWaterSide' in cap.u);
 assert.ok('opticsHasBulk' in cap.u);
 assert.ok('hasOpticsBounce' in cap.u);
 assert.ok('forceOpticsFallback' in cap.u);
 assert.ok('bounceColor' in cap.u && 'bounceDepth' in cap.u);
 const polished = new PolishedView({
  uniforms: u,
  oceanView: { uniforms: cap.u },
  groundSurface: { color: '#999' }
 }, lighting);
 assert.ok(polished.material.fragmentShader.includes('fragBelowWater'));
 assert.ok(polished.material.fragmentShader.includes('opticsWaterSide'));
 assert.ok(polished.material.fragmentShader.includes('insideSelf'));
 const reeds = new ReedTransparency(new THREE.Group(), {}, 'void main(){}', '', 'vec3 reedLight(){return vec3(1.);}');
 assert.ok(reeds.resolve === undefined); // initialized lazily on WebGLRenderer
 polished.dispose();
 cap.dispose();
});

test('staging gizmo builds T/R/S handles and computes exact translate, rotate, and uniform scale deltas', () => {
 const origin = new THREE.Vector3(2, 1, -3);
 const camDir = new THREE.Vector3(0, -0.4, -1).normalize();
 // 1. Translation along X axis
 const startRayT = new THREE.Ray(new THREE.Vector3(2, 2.5, 2), new THREE.Vector3(0, -0.27, -0.96).normalize());
 const curRayT = new THREE.Ray(new THREE.Vector3(3.4, 2.5, 2), new THREE.Vector3(0, -0.27, -0.96).normalize());
 const dx = computeAxisTranslationDelta(new THREE.Vector3(1, 0, 0), origin, startRayT, curRayT, camDir);
 assert.ok(Math.abs(dx - 1.4) < 1e-4, `Expected X translation ~1.4, got ${dx}`);

 // 2. Face-on rotation around Y axis by 90 degrees (+X -> -Z in right-handed +Y rule)
 const yCamDir = new THREE.Vector3(0, -1, 0);
 const startRayR = new THREE.Ray(new THREE.Vector3(3, 5, -3), new THREE.Vector3(0, -1, 0));
 const curRayR = new THREE.Ray(new THREE.Vector3(2, 5, -4), new THREE.Vector3(0, -1, 0));
 const dTheta = computeAxisRotationDelta(new THREE.Vector3(0, 1, 0), origin, new THREE.Vector3(3, 1, -3), startRayR, curRayR, yCamDir, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 });
 assert.ok(Math.abs(dTheta - Math.PI / 2) < 1e-5, `Expected +90 deg (+pi/2), got ${dTheta}`);

 // 3. Edge-on rotation fallback uses screen-space tangent smoothly
 const dEdge = computeAxisRotationDelta(new THREE.Vector3(0, 1, 0), origin, new THREE.Vector3(3, 1, -3), startRayR, curRayR, new THREE.Vector3(0, 0, -1), { x: 0.1, y: 0.2 }, { x: 0.6, y: 0.2 }, { x: 1, y: 0 });
 assert.ok(Math.abs(dEdge - 0.5 * Math.PI) < 1e-5, `Expected edge-on 0.5*pi, got ${dEdge}`);

 // 4. Uniform scale factor & clamp [0.01, 100]
 const scaleDir = new THREE.Vector3(1, 1, 1).normalize();
 const sRay0 = new THREE.Ray(origin.clone().addScaledVector(camDir, -5), camDir.clone());
 const sRay1 = new THREE.Ray(origin.clone().addScaledVector(scaleDir, 0.85).addScaledVector(camDir, -5), camDir.clone());
 const factor = computeUniformScaleFactor(scaleDir, origin, sRay0, sRay1, camDir, 1);
 assert.ok(Math.abs(factor - Math.E) < 1e-3, `Expected uniform scale factor ~e, got ${factor}`);
 assert.deepEqual(applyUniformScale([2, 2, 2], 1.5).map(v => Number(v.toFixed(4))), [3, 3, 3]);
 assert.deepEqual(applyUniformScale([50, 50, 50], 5), [100, 100, 100]);
 assert.deepEqual(applyUniformScale([0.05, 0.05, 0.05], 0.01), [0.01, 0.01, 0.01]);

 // 5. StagingGizmo hierarchy & lifecycle
 const cam = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
 cam.position.set(5, 4, 6);
 cam.lookAt(0, 0, 0);
 const gizmo = new StagingGizmo(cam, null, () => {}, () => {});
 const ids = gizmo.pickers.map(p => p.userData.handleId).sort();
 assert.deepEqual(ids, ['R:X', 'R:Y', 'R:Z', 'S:XYZ', 'T:X', 'T:Y', 'T:Z']);
 const obj = new THREE.Group();
 obj.position.set(1, 2, 3);
 gizmo.attach(obj);
 assert.equal(gizmo.group.visible, true);
 assert.ok(gizmo.group.position.distanceTo(obj.position) < 1e-6);
 gizmo.detach();
 assert.equal(gizmo.group.visible, false);
 gizmo.dispose();
});
