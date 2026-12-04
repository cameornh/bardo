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
function cubic(x) {
 x = Math.abs(x);
 return x < 1 ? (4-6*x*x+3*x**3)/6 : Math.max(0,2-x)**3/6;
}

test('paired samples preserve visibility and edge position across a whole texel', () => {
 for (let i = 0; i <= 1024; i++) {
  const f = i / 1024, g = 1 - f;
  const a = g**3/6, d = f**3/6;
  const b = .5 + (g-f)*(2+f*g)/6 - a, c = 1-a-b-d;
  const left = (3*a+b)/4, right = (c+3*d)/4, mid = 1-left-right;
  const lo = a/(4*left), at = (b+2*c+d)/(4*mid), hi = d/(4*right);
  const weights = [left*lo, left*(1-lo), mid*(1-at), mid*at, right*(1-hi), right*hi];
  let sum = 0, offset = 0, variance = 0;
  for (let j = 0; j < 6; j++) {
   const x = j-2-f;
   const expected = (cubic(x-1)+2*cubic(x)+cubic(x+1))/4;
   assert.ok(weights[j] >= 0 && Math.abs(weights[j]-expected) < 1e-12);
   sum += weights[j];
   offset += x*weights[j];
   variance += x*x*weights[j];
  }
  assert.ok(Math.abs(sum-1) < 1e-12);
  assert.ok(Math.abs(offset) < 1e-12);
  assert.ok(Math.abs(variance-5/6) < 1e-12);
 }
});
