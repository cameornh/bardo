// Exact vertex-safe rendered-terrain height & chord matcher for Shell Island Beach.
// Matches groundGrid() triangles + granular WindSand vertex displacement identically
// across main camera, mirror reflection, and directional shadow passes (zero drift).
import {islandBedGLSL,packedHeightGLSL} from './island-shore/aeolian-view.js';
import {gridContactGLSL} from './island-shore/terrain-grid.js';
import * as T from 'three';
import {wetlandGLSL} from './wetland.js';
import {SAND_SIDE, SAND_METRES} from './wind-sand.js';
import {CELL} from './ground-tools.js';

const smoothstep01 = t => {
 const c = Math.max(0, Math.min(1, t));
 return c * c * (3 - 2 * c);
};

const snapCoord = (eye, s) => {
 const c = eye / s;
 const f = Math.floor(c);
 return (f + smoothstep01(c - f)) * s;
};

/**
 * Locate the exact 1D groundGrid() interval [a, b] containing p for camera anchor eye.
 * Covers nested levels 0..5 (0..283.5 m), matching groundGrid() vertices to < 1e-6 m.
 */
export function groundGridBounds1D(p, eye) {
 const s0 = snapCoord(eye, 0.375);
 const d0 = p - s0;
 if (Math.abs(d0) <= 4.5) {
  const k = Math.floor(d0 / 0.375);
  const a = s0 + k * 0.375, b = a + 0.375;
  return [a, b, (p - a) / (b - a)];
 }
 const sgn = d0 >= 0 ? 1 : -1;
 const s1 = snapCoord(eye, 0.75);
 const s2 = snapCoord(eye, 1.5);
 const s3 = snapCoord(eye, 3.0);
 const s4 = snapCoord(eye, 6.0);
 const s5 = snapCoord(eye, 12.0);
 const b0 = s0 + sgn * 4.5;
 const b1 = s1 + sgn * 13.5;
 const b2 = s2 + sgn * 31.5;
 const b3 = s3 + sgn * 67.5;
 const b4 = s4 + sgn * 139.5;
 const checkRing = (pPrevEdge, orig, base, step) => {
  const first = orig + sgn * (base + step);
  if ((p - first) * sgn <= 0) {
   const a = Math.min(pPrevEdge, first), b = Math.max(pPrevEdge, first);
   return [a, b, (p - a) / (b - a)];
  }
  const k = Math.min(11, Math.max(1, Math.floor((sgn * (p - orig) - base) / step)));
  const pA = orig + sgn * (base + k * step);
  const pB = orig + sgn * (base + (k + 1) * step);
  const a = Math.min(pA, pB), b = Math.max(pA, pB);
  return [a, b, (p - a) / (b - a)];
 };
 if ((p - b1) * sgn <= 0) return checkRing(b0, s1, 4.5, 0.75);
 if ((p - b2) * sgn <= 0) return checkRing(b1, s2, 13.5, 1.5);
 if ((p - b3) * sgn <= 0) return checkRing(b2, s3, 31.5, 3.0);
 if ((p - b4) * sgn <= 0) return checkRing(b3, s4, 67.5, 6.0);
 return checkRing(b4, s5, 139.5, 12.0);
}

/**
 * Exact barycentric height of the rendered groundGrid() triangle at (px, pz).
 */
export function groundGridTriangleHeight(land, eyeX, eyeZ, px, pz) {
 const [x0, x1, fx] = groundGridBounds1D(px, eyeX);
 const [z0, z1, fz] = groundGridBounds1D(pz, eyeZ);
 const h10 = land.height(x1, z0);
 const h01 = land.height(x0, z1);
 if (fx + fz <= 1) {
  const h00 = land.height(x0, z0);
  return h00 + fx * (h10 - h00) + fz * (h01 - h00);
 }
 const h11 = land.height(x1, z1);
 return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

/**
 * Vertex-shader-safe GLSL snippet evaluating exact rendered terrain + WindSand delta.
 */
export const wetlandSurfaceGLSL = wetlandGLSL + /* glsl */`
uniform bool useWetlandSurface, granular, sandPatchActive;
uniform vec2 landEye, localOrigin;
uniform vec4 localExtent;
uniform sampler2D sandBed, localBed;

#ifdef ISLAND_GRID
${packedHeightGLSL}
${islandBedGLSL}
${gridContactGLSL}
#else
float wetlandSnap(float eye, float s){
 float c = eye / s;
 float f = floor(c);
 return (f + smoothstep(0.0, 1.0, c - f)) * s;
}

float wetlandSandHeight(vec2 q){
 vec2 h = texture2D(sandBed, q / ${SAND_METRES.toFixed(1)} + 0.5 / ${SAND_SIDE.toFixed(1)}).rg;
 return (dot(h, vec2(65280.0, 255.0)) / 65535.0 - 0.5) * 4.0;
}

#endif
bool wetlandLocalEdited(vec2 q){
 if(localExtent.z < localExtent.x) return false;
 vec2 p = q / ${CELL.toFixed(5)} - localOrigin;
 if(any(lessThan(p, localExtent.xy)) || any(greaterThan(p, localExtent.zw))) return false;
 ivec2 c = ivec2(floor(p)), last = textureSize(localBed, 0) - 1;
 float m = 0.0;
 for(int j = 0; j <= 1; j++) for(int i = 0; i <= 1; i++){
  m = max(m, abs(texelFetch(localBed, clamp(c + ivec2(i, j), ivec2(0), last), 0).r));
 }
 return m > 0.0003;
}

float wetlandVertexSand(vec2 q){
 if(!granular) return 0.0;
 float fade = 1.0 - smoothstep(25.0, 65.0, length(landEye - q));
 #ifdef ISLAND_GRID
 return sandHeight(q)*fade+islandRelief(q,landEye);
 #else
 return wetlandSandHeight(q) * fade;
 #endif
}

#ifndef ISLAND_GRID
vec3 wetlandGridRing(float p, float pPrevEdge, float orig, float base, float step, float sgn){
 float first = orig + sgn * (base + step);
 if((p - first) * sgn <= 0.0){
  float a = min(pPrevEdge, first), b = max(pPrevEdge, first);
  return vec3(a, b, (p - a) / max(1e-5, b - a));
 }
 float k = clamp(floor((sgn * (p - orig) - base) / step), 1.0, 11.0);
 float pA = orig + sgn * (base + k * step);
 float pB = orig + sgn * (base + (k + 1.0) * step);
 float a = min(pA, pB), b = max(pA, pB);
 return vec3(a, b, (p - a) / max(1e-5, b - a));
}

vec3 wetlandGridBounds1D(float p, float eye){
 float s0 = wetlandSnap(eye, 0.375);
 float d0 = p - s0;
 if(abs(d0) <= 4.5){
  float k = floor(d0 / 0.375);
  float a = s0 + k * 0.375, b = a + 0.375;
  return vec3(a, b, (p - a) / max(1e-5, b - a));
 }
 float sgn = d0 >= 0.0 ? 1.0 : -1.0;
 float s1 = wetlandSnap(eye, 0.75);
 float s2 = wetlandSnap(eye, 1.5);
 float s3 = wetlandSnap(eye, 3.0);
 float s4 = wetlandSnap(eye, 6.0);
 float s5 = wetlandSnap(eye, 12.0);
 float b0 = s0 + sgn * 4.5;
 float b1 = s1 + sgn * 13.5;
 float b2 = s2 + sgn * 31.5;
 float b3 = s3 + sgn * 67.5;
 float b4 = s4 + sgn * 139.5;
 if((p - b1) * sgn <= 0.0) return wetlandGridRing(p, b0, s1, 4.5, 0.75, sgn);
 if((p - b2) * sgn <= 0.0) return wetlandGridRing(p, b1, s2, 13.5, 1.5, sgn);
 if((p - b3) * sgn <= 0.0) return wetlandGridRing(p, b2, s3, 31.5, 3.0, sgn);
 if((p - b4) * sgn <= 0.0) return wetlandGridRing(p, b3, s4, 67.5, 6.0, sgn);
 return wetlandGridRing(p, b4, s5, 139.5, 12.0, sgn);
}

#endif
float wetlandSurfaceDelta(vec2 p, float hBase){
 if(!useWetlandSurface) return 0.0;
 float dEye = length(p - landEye);
 if(dEye >= 180.0) return 0.0;
 #ifdef ISLAND_GRID
 if(sandPatchActive && granular && wetlandLocalEdited(p))return wetlandVertexSand(p);
 return (islandTriangle(p,landEye)-hBase)*(1.-smoothstep(72.,180.,dEye));
 #else
 if(max(abs(p.x - landEye.x), abs(p.y - landEye.y)) <= 4.5){
  return granular ? wetlandVertexSand(p) : 0.0;
 }
 if(sandPatchActive && granular && wetlandLocalEdited(p)){
  return wetlandVertexSand(p);
 }
 vec3 bx = wetlandGridBounds1D(p.x, landEye.x);
 vec3 bz = wetlandGridBounds1D(p.y, landEye.y);
 float x0 = bx.x, x1 = bx.y, fx = bx.z;
 float z0 = bz.x, z1 = bz.y, fz = bz.z;
 vec2 p10 = vec2(x1, z0), p01 = vec2(x0, z1);
 float h10 = landHeight(p10) + wetlandVertexSand(p10);
 float h01 = landHeight(p01) + wetlandVertexSand(p01);
 float hTri;
 if(fx + fz <= 1.0){
  vec2 p00 = vec2(x0, z0);
  float h00 = landHeight(p00) + wetlandVertexSand(p00);
  hTri = h00 + fx * (h10 - h00) + fz * (h01 - h00);
 }else{
  vec2 p11 = vec2(x1, z1);
  float h11 = landHeight(p11) + wetlandVertexSand(p11);
  hTri = h11 + (1.0 - fx) * (h01 - h11) + (1.0 - fz) * (h10 - h11);
 }
 return (hTri - hBase) * (1.0 - smoothstep(72.0, 180.0, dEye));
 #endif
}
`;

export function wetlandSurfaceUniforms() {
 return {
  useWetlandSurface: {value: false},
  granular: {value: false},
  sandPatchActive: {value: false},
  barrierRunup: {value:0},
  coastProfile: {value: new T.Vector4()},
  survey: {value: new T.Vector2()},
  landEye: {value: new T.Vector2()},
  localOrigin: {value: new T.Vector2()},
  localExtent: {value: new T.Vector4(1, 1, -1, -1)},
  sandBed: {value: null},
  localBed: {value: null}
 };
}

export function bindWetlandSurfaceUniforms(target, source) {
 for (const key of ['driftOrigin','bedHeading','landCell','granular', 'sandPatchActive', 'survey', 'coastProfile', 'barrierRunup', 'landEye', 'localOrigin', 'localExtent', 'sandBed', 'localBed']) {
  if (source[key] !== undefined) target[key] = source[key];
 }
 if (!target.useWetlandSurface) target.useWetlandSurface = {value: true};
 else target.useWetlandSurface.value = true;
}
