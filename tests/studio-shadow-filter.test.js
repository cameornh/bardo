import test from 'node:test';
import assert from 'node:assert/strict';
import {LessEqualCompare, LinearFilter} from 'three';
import {CoastalShadowSystem, SHADOW_GLSL} from '../src/asset-studio/coastal-shadows.js';

test('active and inactive cascades filter visibility separately from cloud color', () => {
 const shadows = new CoastalShadowSystem();
 const u = shadows.uniforms;
 try {
  assert.match(SHADOW_GLSL, /sampler2DShadow shadowMapNear, shadowMapFar/);
  for (const map of [u.shadowMapNear.value, u.shadowMapFar.value,
                     shadows.nearTarget.depthTexture, shadows.farTarget.depthTexture]) {
   assert.notEqual(map, u.marineShadow.value);
   assert.equal(map.isDepthTexture, true);
   assert.equal(map.compareFunction, LessEqualCompare);
   assert.equal(map.minFilter, LinearFilter);
   assert.equal(map.magFilter, LinearFilter);
   assert.equal(map.generateMipmaps, false);
  }
 } finally {
  shadows.dispose();
  u.marineShadow.value.dispose();
 }
});

// Reference for either axis of the separable shader filter. A hardware
// lookup mixes the two adjacent visibility samples at its fractional offset.
test('paired visibility samples reproduce cubic weights across a whole texel', () => {
 for (let i = 0; i <= 1024; i++) {
  const f = i / 1024, g = 1 - f;
  const left = .5 + (g-f)*(2+f*g)/6, right = 1-left;
  const lo = g**3/(6*left), hi = f**3/(6*right);
  const weights = [left*lo, left*(1-lo), right*(1-hi), right*hi];
  for (let j = 0; j < 4; j++) {
   const x = Math.abs(j-1-f);
   const cubic = x < 1 ? (4-6*x*x+3*x**3)/6 : (2-x)**3/6;
   assert.ok(weights[j] >= 0 && Math.abs(weights[j]-cubic) < 1e-12);
  }
 }
});
