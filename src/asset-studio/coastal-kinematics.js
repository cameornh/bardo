import {wadingBirds} from './snowy-egret.js';
import {stepAperture} from './hermit-house.js';
import {crabAnatomy,clawPose,chelaRadius,toeRadius,hasChelae} from './crab-form.js';
import {spineOffsets} from './wildlife-spines.js';
import {bedRevision} from './fauna-contact.js';
// Analytical inverse kinematics, decentralized arthropod gait coordination,
// and Lighthill / C-start aquatic propulsion for St. Andrews / Shell Island fauna.
//
// Grounded in:
// - Barnes (1975): crab sideways alternating tetrapod / metachronal coordination
// - Blickhan & Full (1987): Ocypode quadrata pendulum walk -> bouncing run gait
// - Cruse (1990): decentralized PEP/AEP rules with neighbor stance inhibition
// - Sfakiotakis, Lane & Davies (1999) / Lighthill (1971): carangiform vs subcarangiform waves
// - Domenici & Blake (1997): Mauthner-cell C-start escape kinematics

const _claw={};
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => {
 const u = clamp(t, 0, 1);
 return u * u * (3 - 2 * u);
};

/**
 * Sample 5-point terrain envelope around (x, z) so non-burrowing animals
 * clear discrete terrain grid chord sag and surface grain micro-relief.
 */
export function groundSupportHeight(land, x, z, radius = 0.05, margin = 0.012) {
 if (!land) return 0;
 const r = Math.max(0.02, radius);
 const d = r * 0.72;
 return Math.max(
  land.height(x, z),
  land.height(x + r, z),
  land.height(x - r, z),
  land.height(x, z + r),
  land.height(x, z - r),
  land.height(x + d, z + d),
  land.height(x - d, z + d),
  land.height(x + d, z - d),
  land.height(x - d, z - d)
 ) + margin;
}

/**
 * Exact closed-form 3D two-link inverse kinematics using the Law of Cosines.
 * Guarantees |knee - hip| === L1 and |foot - knee| === L2 while bending cleanly
 * toward the anatomical pole vector (px, py, pz).
 */
export function solveTwoLinkIK(hx, hy, hz, tx, ty, tz, L1, L2, px, py, pz, out = {}) {
 let dx = tx - hx;
 let dy = ty - hy;
 let dz = tz - hz;
 let dRaw = Math.hypot(dx, dy, dz);

 if (dRaw < 1e-6) {
  const pLen = Math.hypot(px, py, pz) || 1;
  dx = px / pLen;
  dy = py / pLen;
  dz = pz / pLen;
  dRaw = 1e-6;
 } else {
  const invD = 1 / dRaw;
  dx *= invD;
  dy *= invD;
  dz *= invD;
 }

 const total = Math.max(1e-5, L1 + L2);
 const dMin = Math.max(1e-5, Math.abs(L1 - L2) + 0.02 * total, 0.12 * total);
 const dMax = total * 0.994;
 const d = clamp(dRaw, dMin, dMax);

 const fx = hx + dx * d;
 const fy = hy + dy * d;
 const fz = hz + dz * d;

 // Law of Cosines for hip angle alpha
 const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
 const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
 const along = L1 * cosA;
 const perp = L1 * sinA;

 // Gram-Schmidt projection of pole vector onto plane perpendicular to target dir
 const dotP = px * dx + py * dy + pz * dz;
 let ux = px - dx * dotP;
 let uy = py - dy * dotP;
 let uz = pz - dz * dotP;
 let uLen = Math.hypot(ux, uy, uz);
 if (uLen < 1e-5) {
  // Collinear pole fallback: cross dir with world Y or X
  const refX = Math.abs(dy) > 0.85 ? 1 : 0;
  const refY = Math.abs(dy) > 0.85 ? 0 : 1;
  const refZ = 0;
  ux = dy * refZ - dz * refY;
  uy = dz * refX - dx * refZ;
  uz = dx * refY - dy * refX;
  uLen = Math.hypot(ux, uy, uz) || 1;
 }
 const invU = 1 / uLen;
 ux *= invU;
 uy *= invU;
 uz *= invU;

 out.kx = hx + dx * along + ux * perp;
 out.ky = hy + dy * along + uy * perp;
 out.kz = hz + dz * along + uz * perp;
 out.fx = fx;
 out.fy = fy;
 out.fz = fz;
 out.reachRatio = dRaw / total;
 out.kneeBend = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
 return out;
}

export function buildBodyBasis(agent, out) {
 const yaw = agent.yaw || 0;
 const cosY = Math.cos(yaw);
 const sinY = Math.sin(yaw);
 if(agent.climbAngle){
  const u=Math.cos(agent.climbAngle),v=Math.sin(agent.climbAngle);
  return Object.assign(out,{fx:u*cosY,fy:v,fz:u*sinY,lx:-sinY,ly:0,lz:cosY,ux:-v*cosY,uy:u,uz:-v*sinY});
 }
 const fx0 = cosY;
 const fz0 = sinY;
 const lx0 = -sinY;
 const lz0 = cosY;

 const pitch = clamp(agent.pitch || 0, -0.48, 0.48);
 const roll = clamp(agent.roll || 0, -0.48, 0.48);
 const sinP = Math.sin(pitch);
 const sinR = Math.sin(roll);
 const cosPR = Math.sqrt(Math.max(0.25, 1 - Math.min(0.75, sinP * sinP + sinR * sinR)));

 let ux = fx0 * sinP + lx0 * sinR;
 let uy = cosPR;
 let uz = fz0 * sinP + lz0 * sinR;
 const uInv = 1 / (Math.hypot(ux, uy, uz) || 1);
 ux *= uInv;
 uy *= uInv;
 uz *= uInv;

 // Forward orthogonalized against tilted up vector
 const fDotU = fx0 * ux + fz0 * uz;
 let fx = fx0 - ux * fDotU;
 let fy = -uy * fDotU;
 let fz = fz0 - uz * fDotU;
 const fInv = 1 / (Math.hypot(fx, fy, fz) || 1);
 fx *= fInv;
 fy *= fInv;
 fz *= fInv;

 // Left = Up x Forward in right-handed Y-up (wait: +Y x +X = +Z, and at pitch=0,roll=0: ux=0,uy=1,uz=0; fx=1,fy=0,fz=0 => u x f = (0,0,-1); we want lx0 = -sinY = 0, lz0 = 1 -> f x u gives -Z? Wait: (1,0,0)x(0,1,0)=(0,0,1)!)
 // Check: f x u = (fy*uz - fz*uy, fz*ux - fx*uz, fx*uy - fy*ux). At yaw=0 (f=(1,0,0), u=(0,1,0)) -> (0,0,1) = lx0,lz0=(0,1)! Exact!
 let lx = fy * uz - fz * uy;
 let ly = fz * ux - fx * uz;
 let lz = fx * uy - fy * ux;
 const lInv = 1 / (Math.hypot(lx, ly, lz) || 1);
 lx *= lInv;
 ly *= lInv;
 lz *= lInv;

 out.fx = fx; out.fy = fy; out.fz = fz;
 out.lx = lx; out.ly = ly; out.lz = lz;
 out.ux = ux; out.uy = uy; out.uz = uz;
 return out;
}

const _basis = {};
const _ik = {};
const _crabDrifts = new Float32Array(8);
const _crabTargetX = new Float32Array(8);
const _crabTargetY = new Float32Array(8);
const _crabTargetZ = new Float32Array(8);
const _bipedAX = new Float32Array(2);
const _bipedAY = new Float32Array(2);
const _bipedAZ = new Float32Array(2);
const _bipedDrifts = new Float32Array(2);

function cachedHeightAt(cache, land, x, z) {
 const sandVer = bedRevision(land,x,z);
 const dx = x - (cache._hx ?? 1e9);
 const dz = z - (cache._hz ?? 1e9);
 if (cache._hLand === land && cache._hSandVer === sandVer && dx === 0 && dz === 0) {
  return cache._hy;
 }
 const h = land.height(x, z);
 cache._hLand = land;
 cache._hSandVer = sandVer;
 cache._hx = x;
 cache._hz = z;
 cache._hy = h;
 return h;
}

/**
 * Only walking pairs supply support. In shell carriers the two rear
 * pairs grip the case instead of taking steps.
 */
export function createCrabRig(agent, land = null) {
 const scale = agent.crabStage==null&&!agent.hermit?1:agent.sizeScale;
 const width = (agent.width || 0.04)*scale;
 const len = agent.len?agent.len*scale:width*.82;
 const height = agent.height?agent.height*scale:width*.45;
 const hw = width * 0.5;
 const hl = len * 0.5;
 const ht = height * 0.5;
 const form=crabAnatomy(agent);
 const isSwimming = !!form?.paddles;
 const isGhost = agent.speciesId === 'ghost-crab';

 const legs = [];
 const pairs = agent.hermit ? 2 : 4;
 for (const side of [-1, 1]) {
  for (let index = 0; index < pairs; index++) {
   const isPaddle = isSwimming && index === 3;
   const spanScale = index === 1 || index === 2 ? 1.08 : 0.94;
   const early=form?.early,half=early?hl*form.span:hl,w=early?half*form.width:hw;
   const reach = early?w*(.92+.10*index):(isPaddle ? width * 0.46 : width*(form?.reach??(isGhost?.68:.58))) * spanScale;
   const L1 = reach * 0.48;
   const L2 = reach * 0.66;
   const hipSide = side * w * (early?.26:isPaddle?.78:.88);
   const hipFwd = half * (early?.42-.18*index:.56-index*(pairs===2?.69:.42));
   const hipUp = early?-.10*half*form.height:-ht*.14;
   const restSide = side * (early?w*(.95+index*.12):hw*.88+reach*(isPaddle?.70:.74));
   const restFwd = early?hipFwd-.12*half:hl*(form?.fan?(1.5-index)*form.fan:.80-index*(pairs===2?1.18:.54));

   const yaw = agent.yaw || 0;
   const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
   const fX = cosY, fZ = sinY, lX = -sinY, lZ = cosY;
   const footX = agent.x + lX * restSide + fX * restFwd;
   const footZ = agent.z + lZ * restSide + fZ * restFwd;
   const footY = (land ? land.height(footX, footZ) : (agent.bedY ?? agent.y - ht)) + (early?toeRadius(w):hw*(form?.toeScale??0));

   const leg = {
    side,
    index,
    isPaddle,
    phaseGroup: ((side > 0) !== (index % 2 === 0)) ? 0 : 1,
    hipSide,
    hipFwd,
    hipUp,
    restSide,
    restFwd,
    reach,
    L1,
    L2,
    hipX: agent.x + lX * hipSide + fX * hipFwd,
    hipY: agent.y + hipUp,
    hipZ: agent.z + lZ * hipSide + fZ * hipFwd,
    footX,
    footY,
    footZ,
    startX: footX,
    startY: footY,
    startZ: footZ,
    targetX: footX,
    targetY: footY,
    targetZ: footZ,
    kneeX: footX,
    kneeY: agent.y + ht * 0.6,
    kneeZ: footZ,
    inSwing: false,
    swingT: 0,
    swingDur: 0.14,
    swingLift: ht * 0.9,
    restKneeAngle: 0,
   };
   // Evaluate initial IK so joints are valid before the first step
   const poleX = lX * (side * 0.55);
   const poleY = 1.25;
   const poleZ = lZ * (side * 0.55);
   solveTwoLinkIK(leg.hipX, leg.hipY, leg.hipZ, footX, footY, footZ, L1, L2, poleX, poleY, poleZ, _ik);
   leg.kneeX = _ik.kx;
   leg.kneeY = _ik.ky;
   leg.kneeZ = _ik.kz;
   leg.footX = _ik.fx;
   leg.footY = _ik.fy;
   leg.footZ = _ik.fz;
   leg.restKneeAngle = Math.atan2(leg.kneeY - leg.hipY, Math.hypot(leg.kneeX - leg.hipX, leg.kneeZ - leg.hipZ));
   legs.push(leg);
  }
 }

 const claws = [];
 if(hasChelae(agent))for (const side of [-1, 1]) {
  claws.push({
   side,
   shX: agent.x, shY: agent.y, shZ: agent.z,
   elX: agent.x, elY: agent.y, elZ: agent.z,
   tipX: agent.x, tipY: agent.y, tipZ: agent.z,
   waveAngle: 0,
  });
 }

 const rig = {
  legs,
  claws,
  gaitClock: (agent.phase || 0) * 0.5,
  comHeave: 0,
  pelagicSwim: 0,
  supportCount: legs.length,
 };
 agent.crabRig = rig;
 return rig;
}

// Estimate the available horizontal reaction from stance contacts. A limb
// lifted clear or beyond its reach cannot propel the carapace. A diagonal
// pair suffices on level, firm ground. Near full reach the toes slip.
export function stanceGrip(a,land){
 const legs=a.crabRig?.legs;
 if(!legs||!land)return 1;
 let load=0;
 for(const f of legs){
  if(f.inSwing)continue;
  const gap=f.footY-cachedHeightAt(f._fCache??={},land,f.footX,f.footZ);
  const extension=Math.hypot(f.footX-f.hipX,f.footY-f.hipY,f.footZ-f.hipZ)/(f.L1+f.L2);
  load+=clamp(2-gap/(f.reach*.19),0,1)*clamp((1.04-extension)/.14,0,1);
 }
 return Math.min(1,2*load/legs.length);
}

// Once the foot pads clear the lip the crab can load its first stance.
export const feetExposed=a=>!a.hermit||(a.hermit.extension??1)>=.74;

/**
 * Step crab gait using Blickhan & Full (1987) walk->bounce transition,
 * Barnes (1975) alternating tetrapod phase grouping, Cruse (1990) PEP/AEP rules,
 * and analytical 2-link IK + terrain pitch/roll alignment.
 */
export function stepCrabIK(agent, dt, land, vx, vz, speed, fleeing = false, alertStage = 0, time = 0, support = null) {
 if(agent.hermit)stepAperture(agent,dt);
 const rig = agent.crabRig || createCrabRig(agent, land);
 const scale = agent.crabStage==null&&!agent.hermit?1:agent.sizeScale;
 const width = (agent.width || 0.04)*scale;
 const len = agent.len?agent.len*scale:width*.82;
 const height = agent.height?agent.height*scale:width*.45;
 const hw = width * 0.5;
 const hl = len * 0.5;
 const ht = height * 0.5;
 const legs = rig.legs;
 const form=crabAnatomy(agent);
 const earlyWidth=form?.early?hl*form.span*form.width:0;
 const footClear = earlyWidth ? toeRadius(earlyWidth) : form?.toeScale ? hw*form.toeScale : agent.hermit ? hw*.112 : Math.max(0.002, hw * 0.16);

 const runBlend = clamp((speed - 0.12) / Math.max(0.18, width * 8.5), 0, 1);
 const dutyFactor = lerp(0.72, 0.45, runBlend); // Blickhan & Full (1987)
 const cycleT = clamp((width * 0.42) / Math.max(0.03, speed), 0.08, 0.46);
 const swingDur = clamp(cycleT * (1 - dutyFactor), 0.038, 0.14);
 const velLead = Math.min(swingDur * 0.65, (width * 0.24) / Math.max(0.05, speed));
 const pepScale = lerp(0.32, 0.48, runBlend);
 const strideFreq = 2.6 + (speed / Math.max(0.03, width * 1.4));
 rig.gaitClock += dt * strideFreq;

 const b = buildBodyBasis(agent, _basis);
 const bodyX = agent.x;
 const bodyY = agent.y;
 const bodyZ = agent.z;

 const swimBlend = clamp(agent.pelagicSwim || 0, 0, 1);
 rig.pelagicSwim = swimBlend;
 const sandVer = land ? (bedRevision(land)) : -1;
 const isFiddler = !!form?.largeClaw&&!form.majorSide;
 const isMaleFiddler = isFiddler && agent.sex === 'M';
 const state = agent.state || 'active';

 // Fast path for completely stationary, already-seated terrestrial crabs
 // When planted feet determine traction, the body still settles over
 // them at rest. A local pose cache cannot decide the next claw contact.
 const staticPose =
  !form?.loadedStance &&
  speed < 0.002 &&
  swimBlend <= 0.25 &&
  alertStage !== 3 &&
  rig.supportCount === legs.length &&
  Math.abs(bodyX - (rig._lastBX ?? 1e9)) +
   Math.abs(bodyY - (rig._lastBY ?? 1e9)) +
   Math.abs(bodyZ - (rig._lastBZ ?? 1e9)) +
   Math.abs((agent.yaw || 0) - (rig._lastYaw ?? 1e9)) < 1e-4 &&
  rig._lastSandVer === sandVer &&
  rig._lastLand === land;
 if (staticPose) {
  rig.comHeave = 0;
  // Still animate chelipeds when stationary (e.g. fiddler-crab waving)
  const groundedClampStatic = !!(land && swimBlend <= 0.25 && alertStage !== 3 && (agent.burrowDepth || 0) <= 0.001);
  for (let c = 0; c < rig.claws.length; c++) {
   const claw = rig.claws[c];
   const s = claw.side;
   const isMajorFiddler = isMaleFiddler && ((agent.clawRight ? 1 : -1) === s);
   const meralSpread = state === 'threat-display' ? 1 : 0;
   const strike = state === 'hunting' || state === 'lunging' ? 0.5 + 0.5 * Math.sin(time * 8 + agent.phase) : 0;
   let lift = meralSpread * 0.85 + strike * 0.35;
   let spread = 1 + meralSpread * 0.52;
   let sweepFwd = 0;
   let clawOpen = 0.14;
   if (isMajorFiddler) {
    const wArg = time * 4.8 + (agent.displayPhase??agent.id);
    const wavePhase = 0.5 + 0.5 * Math.sin(wArg);
    lift = state === 'waving' ? 0.45 + 0.88 * wavePhase : 0.18;
    spread = state === 'waving' ? 1.24 + 0.18 * Math.cos(wArg) : 1.05;
    sweepFwd = state === 'waving' ? 0.24 * Math.cos(wArg) : 0;
    clawOpen = state === 'waving' ? 0.25 + 0.65 * wavePhase : 0.16;
   } else if (state === 'threat-display') {
    clawOpen = 0.72;
   } else if (state === 'hunting' || state === 'lunging') {
    clawOpen = 0.55;
   } else if (state === 'feeding' || state === 'deposit-feeding') {
    const scoop = 0.5 + 0.5 * Math.sin(time * 6.2 + c * 2.1 + agent.phase);
    lift = -0.35 + scoop * 0.42;
    clawOpen = 0.12 + scoop * 0.28;
   }
   claw.waveAngle = lift;
   claw.open = clawOpen;
   const {shS,shF,shU,elS,elF,elU,tpS,tpF,tpU}=clawPose(_claw,hw,hl,ht,s,isMajorFiddler||form?.majorSide===s,spread,sweepFwd,lift,strike,form);

   claw.shX = bodyX + b.lx * shS + b.fx * shF + b.ux * shU;
   claw.shY = bodyY + b.ly * shS + b.fy * shF + b.uy * shU;
   claw.shZ = bodyZ + b.lz * shS + b.fz * shF + b.uz * shU;
   claw.elX = bodyX + b.lx * elS + b.fx * elF + b.ux * elU;
   claw.elY = bodyY + b.ly * elS + b.fy * elF + b.uy * elU;
   claw.elZ = bodyZ + b.lz * elS + b.fz * elF + b.uz * elU;
   claw.tipX = bodyX + b.lx * tpS + b.fx * tpF + b.ux * tpU;
   claw.tipY = bodyY + b.ly * tpS + b.fy * tpF + b.uy * tpU;
   claw.tipZ = bodyZ + b.lz * tpS + b.fz * tpF + b.uz * tpU;
   if (groundedClampStatic) {
    const cClr = earlyWidth?chelaRadius(earlyWidth,s):Math.max(0.002, hw * 0.22);
    const elG = cachedHeightAt(claw._elCache ??= {}, land, claw.elX, claw.elZ);
    const tpG = cachedHeightAt(claw._tpCache ??= {}, land, claw.tipX, claw.tipZ);
    claw.elY = Math.max(claw.elY, elG + cClr);
    claw.tipY = Math.max(claw.tipY, tpG + cClr);
   }
  }
  return rig;
 }

 // First pass: check if body moved far from feet (e.g., teleport/spawn) and re-seat cleanly
 let maxFootErr = 0;
 for (let i = 0; i < legs.length; i++) {
  const leg = legs[i];
  const d = Math.hypot(leg.footX - bodyX, leg.footZ - bodyZ);
  if (d > maxFootErr) maxFootErr = d;
 }
 if (maxFootErr > width * 2.8) {
  for (let i = 0; i < legs.length; i++) {
   const leg = legs[i];
   const rx = bodyX + b.lx * leg.restSide + b.fx * leg.restFwd;
   const rz = bodyZ + b.lz * leg.restSide + b.fz * leg.restFwd;
   const ry = land ? cachedHeightAt(leg._tCache ??= {}, land, rx, rz) : (agent.bedY ?? bodyY - ht);
   leg.footX = leg.startX = leg.targetX = rx;
   leg.footY = leg.startY = leg.targetY = ry;
   leg.footZ = leg.startZ = leg.targetZ = rz;
   leg.inSwing = false;
   leg.swingT = 0;
  }
 }

 // Advance active swings and evaluate PEP drift for stance legs
 const drifts = _crabDrifts;
 const targetsX = _crabTargetX;
 const targetsY = _crabTargetY;
 const targetsZ = _crabTargetZ;

 for (let i = 0; i < legs.length; i++) {
  const leg = legs[i];
  leg.hipX = bodyX + b.lx * leg.hipSide + b.fx * leg.hipFwd + b.ux * leg.hipUp;
  leg.hipY = bodyY + b.ly * leg.hipSide + b.fy * leg.hipFwd + b.uy * leg.hipUp;
  leg.hipZ = bodyZ + b.lz * leg.hipSide + b.fz * leg.hipFwd + b.uz * leg.hipUp;

  let ax = bodyX + b.lx * leg.restSide + b.fx * leg.restFwd + vx * velLead;
  let az = bodyZ + b.lz * leg.restSide + b.fz * leg.restFwd + vz * velLead;
  let ay = swimBlend > 0.25
   ? bodyY - ht * 0.35
   : (land ? cachedHeightAt(leg._tCache ??= {}, land, ax, az) + footClear : (agent.bedY ?? bodyY - ht));

  // On a stem the two banks of feet plant on opposite arcs.
  // The gait still chooses which feet can lift, and the same link
  // lengths constrain both the reach and the load-bearing stroke.
  if(support){
   const {stem,bed}=support;
   ay=clamp(bodyY+leg.restFwd+agent.vy*velLead,bed+footClear,bed+stem.height);
   const f=(ay-bed)/stem.height,r=stem.radius+footClear;
   const side=leg.side*Math.min(r*.8,hw*(1.14+.08*leg.index)),front=Math.sqrt(r*r-side*side);
   ax=stem.x+f*stem.dx+b.lx*side-b.lz*front;
   az=stem.z+f*stem.dz+b.lz*side+b.lx*front;
  }
  targetsX[i] = ax;
  targetsY[i] = ay;
  targetsZ[i] = az;

  if (leg.inSwing) {
   leg.targetX = ax;
   leg.targetY = ay;
   leg.targetZ = az;
   leg.swingT += dt / Math.max(0.03, leg.swingDur);
   if (leg.swingT >= 1) {
    leg.inSwing = false;
    leg.swingT = 0;
    // A foot landing exactly on the requested support has zero drift.
    // Reusing a previous body's scratch value here can immediately lift
    // the foot again, leaving a load-driven gait without a stance.
    if(form?.loadedStance)drifts[i]=0;
    if (swimBlend <= 0.25) leg.touchdownTime = time;
    leg.footX = ax;
    leg.footY = ay;
    leg.footZ = az;
   } else {
    const u = smoothstep(leg.swingT);
    leg.footX = lerp(leg.startX, ax, u);
    leg.footZ = lerp(leg.startZ, az, u);
    const clearance=Math.sin(Math.PI*leg.swingT)*leg.swingLift;
    leg.footY=lerp(leg.startY,ay,u)+(support?b.uy*clearance:clearance);
    if(support){
     leg.footX+=b.ux*clearance;
     leg.footZ+=b.uz*clearance;
    }
   }
  } else if (swimBlend > 0.25 && leg.isPaddle) {
   // Pelagic swimming crab rear paddle sculling (figure-8 thrust stroke)
   const scull = time * 16.5 + agent.phase + leg.side * 0.7;
   leg.footX = ax + b.fx * (-hl * 0.65 + Math.cos(scull) * hl * 0.68) + b.lx * (Math.sin(scull * 2) * hw * 0.22);
   leg.footZ = az + b.fz * (-hl * 0.65 + Math.cos(scull) * hl * 0.68) + b.lz * (Math.sin(scull * 2) * hw * 0.22);
   leg.footY = bodyY + ht * 0.35 + Math.sin(scull) * ht * 0.95;
  } else if (swimBlend > 0.25) {
   // Tucked hydrodynamic walking legs during swimming escape
   const tuck = time * 8.5 + leg.index * 0.9;
   leg.footX = ax - b.fx * hl * 0.25;
   leg.footZ = az - b.fz * hl * 0.25;
   leg.footY = bodyY + Math.sin(tuck) * ht * 0.28;
  } else {
   drifts[i] = support?Math.hypot(leg.footX-ax,leg.footZ-az,leg.footY-ay):Math.hypot(leg.footX - ax, leg.footZ - az);
  }
 }

 // Cruse (1990) decentralized PEP triggering with Rule 1 neighbor inhibition
 // & Blickhan-Full duty factor ceiling
 if (swimBlend <= 0.25 && alertStage !== 3) {
  let maxAirborne = Math.max(1, Math.min(4, Math.round(legs.length * (1 - dutyFactor))));
  if(support)maxAirborne=legs.length/2;
  else if (speed < 0.04) maxAirborne = 1;
  let swingingCount = 0;
  for (let i = 0; i < legs.length; i++) if (legs[i].inSwing) swingingCount++;

  const prefGroup = Math.floor(rig.gaitClock) % 2;

  // First catch emergency overstretch up to the alternating tetrapod swing budget;
  // beyond that, slide lagging stance feet softly forward without lifting all legs off sand
  const pairs = legs.length / 2;
  const hardSwingCap = legs.length - (runBlend < 0.65 ? pairs : pairs / 2);
  for (let i = 0; i < legs.length; i++) {
   const leg = legs[i];
   if (!leg.inSwing && drifts[i] > (leg.L1 + leg.L2) * 0.90) {
    if (swingingCount < hardSwingCap) {
     leg.inSwing = true;
     leg.swingT = 0;
     leg.swingDur = swingDur;
     leg.swingLift = ht * (0.7 + 0.8 * runBlend);
     leg.startX = leg.footX;
     leg.startY = leg.footY;
     leg.startZ = leg.footZ;
     leg.targetX = targetsX[i];
     leg.targetY = targetsY[i];
     leg.targetZ = targetsZ[i];
     swingingCount++;
    } else if(!support){
     leg.footX = lerp(leg.footX, targetsX[i], 0.45);
     leg.footZ = lerp(leg.footZ, targetsZ[i], 0.45);
     leg.footY = land ? cachedHeightAt(leg._fCache ??= {}, land, leg.footX, leg.footZ) : targetsY[i];
    }
   }
  }

  // Initiate orderly Cruse steps from highest excess PEP ratio while protecting neighbor support
  while (swingingCount < maxAirborne) {
   let bestIdx = -1;
   let bestScore = 0;
   for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (leg.inSwing) continue;
    const pepDist = leg.reach * (support ? .22 : pepScale);
    const excess = drifts[i] - pepDist;
    if (excess <= 0) continue;
    // Cruse Rule 1: prevent adjacent ipsilateral legs from swinging simultaneously;
    // at slow walk also inhibit direct contralateral partner
    const sideOffset = leg.side < 0 ? 0 : pairs;
    const prevSwing = leg.index > 0 && legs[sideOffset + leg.index - 1].inSwing;
    const nextSwing = leg.index + 1 < pairs && legs[sideOffset + leg.index + 1].inSwing;
    if (prevSwing || nextSwing) continue;
    const contraIdx = (leg.side < 0 ? pairs : 0) + leg.index;
    if (runBlend < 0.45 && legs[contraIdx].inSwing) continue;
    const groupBonus = leg.phaseGroup === prefGroup ? 1.25 : 0.92;
    const score = (excess / Math.max(1e-4, pepDist)) * groupBonus;
    if (score > bestScore) {
     bestScore = score;
     bestIdx = i;
    }
   }
   if (bestIdx < 0) break;
   const leg = legs[bestIdx];
   leg.inSwing = true;
   leg.swingT = 0;
   leg.swingDur = swingDur;
   leg.swingLift = ht * (0.68 + 0.85 * runBlend);
   leg.startX = leg.footX;
   leg.startY = leg.footY;
   leg.startZ = leg.footZ;
   leg.targetX = targetsX[bestIdx];
   leg.targetY = targetsY[bestIdx];
   leg.targetZ = targetsZ[bestIdx];
   swingingCount++;
  }
 }

 // Evaluate 2-link analytical IK for all 8 limbs and accumulate stance ground heights for pitch/roll
 let supportCount = 0;
 let leftY = 0, leftN = 0, rightY = 0, rightN = 0;
 let fwdY = 0, fwdN = 0, backY = 0, backN = 0;
 const groundedClamp = !!(land && swimBlend <= 0.25 && alertStage !== 3 && (agent.burrowDepth || 0) <= 0.001);

 for (let i = 0; i < legs.length; i++) {
  const leg = legs[i];
  if (!leg.inSwing) supportCount++;
  if (groundedClamp) {
   const sole=cachedHeightAt(leg._fCache ??= {}, land, leg.footX, leg.footZ) + footClear;
   leg.footY = (agent.hermit||form?.loadedStance)&&!leg.inSwing ? sole : Math.max(leg.footY,sole);
  }
  const poleX = b.ux * 1.45 + b.lx * (leg.side * (support?1.7:.45));
  const poleY = b.uy * 1.45 + b.ly * (leg.side * 0.45);
  const poleZ = b.uz * 1.45 + b.lz * (leg.side * (support?1.7:.45));
  solveTwoLinkIK(leg.hipX, leg.hipY, leg.hipZ, leg.footX, leg.footY, leg.footZ, leg.L1, leg.L2, poleX, poleY, poleZ, _ik);
  // Reach limiting can move the foot uphill. Shorten the stride and solve
  // both links together so a corrected contact never stretches a limb.
  if (groundedClamp) {
   for (let retry=0; retry<3; retry++) {
    const floor=cachedHeightAt(leg._fCache,land,_ik.fx,_ik.fz);
    if (_ik.fy>=floor && _ik.ky>=land.height(_ik.kx,_ik.kz)) break;
    const x=lerp(_ik.fx,leg.hipX,.35), z=lerp(_ik.fz,leg.hipZ,.35);
    const y=Math.max(_ik.fy,land.height(x,z)+footClear);
    solveTwoLinkIK(leg.hipX,leg.hipY,leg.hipZ,x,y,z,leg.L1,leg.L2,0,1,0,_ik);
   }
  }
  leg.kneeX = _ik.kx;
  leg.kneeY = _ik.ky;
  leg.kneeZ = _ik.kz;
  leg.footX = _ik.fx;
  leg.footY = _ik.fy;
  leg.footZ = _ik.fz;
  if (!leg.inSwing && swimBlend <= 0.25) {
   if (leg.side < 0) { leftY += leg.footY; leftN++; }
   else { rightY += leg.footY; rightN++; }
   if (leg.index < legs.length/4) { fwdY += leg.footY; fwdN++; }
   else { backY += leg.footY; backN++; }
  }
 }
 rig.supportCount = supportCount;

 // Terrain pitch & roll smoothing from planted feet (or hydrodynamic pitch during swim)
 if (swimBlend <= 0.25 && leftN > 0 && rightN > 0 && fwdN > 0 && backN > 0) {
  const targetRoll = clamp(Math.atan2((rightY / rightN) - (leftY / leftN), Math.max(0.015, width)), -0.40, 0.40);
  const targetPitch = clamp(Math.atan2((fwdY / fwdN) - (backY / backN), Math.max(0.015, len)), -0.40, 0.40);
  const blend = Math.min(1, dt * 8.5);
  agent.roll = lerp(agent.roll || 0, targetRoll, blend);
  agent.pitch = lerp(agent.pitch || 0, targetPitch, blend);
 } else {
  const blend = Math.min(1, dt * 6.0);
  agent.roll = lerp(agent.roll || 0, 0, blend);
  agent.pitch = lerp(agent.pitch || 0, swimBlend > 0.25 ? 0.14 : 0, blend);
 }

 // COM bounce / pendulum heave: small pendulum dip while walking, spring bounce when sprinting sideways
 const activeSpeed = clamp(speed / 0.15, 0, 1);
 const walkHeave = Math.sin(rig.gaitClock * Math.PI * 2) * ht * 0.08 * activeSpeed * (1 - runBlend);
 const bounceHeave = Math.abs(Math.sin(rig.gaitClock * Math.PI)) * ht * 0.22 * runBlend;
 rig.comHeave = swimBlend > 0.25 ? 0 : (walkHeave + bounceHeave);

 // Articulated 2-segment chelipeds (claws)
 for (let c = 0; c < rig.claws.length; c++) {
  const claw = rig.claws[c];
  const s = claw.side;
  const isMajorFiddler = isMaleFiddler && ((agent.clawRight ? 1 : -1) === s);
  const meralSpread = state === 'threat-display' ? 1 : 0;
  const strike = state === 'hunting' || state === 'lunging' ? 0.5 + 0.5 * Math.sin(time * 8 + agent.phase) : 0;
  let lift = meralSpread * 0.85 + strike * 0.35;
  let spread = 1 + meralSpread * 0.52;
  let sweepFwd = 0;
  let clawOpen = 0.14;
  if (isMajorFiddler) {
   const wArg = time * 4.8 + (agent.displayPhase??agent.id);
   const wavePhase = 0.5 + 0.5 * Math.sin(wArg);
   lift = state === 'waving' ? 0.45 + 0.88 * wavePhase : 0.18;
   spread = state === 'waving' ? 1.24 + 0.18 * Math.cos(wArg) : 1.05;
   sweepFwd = state === 'waving' ? 0.24 * Math.cos(wArg) : 0;
   clawOpen = state === 'waving' ? 0.25 + 0.65 * wavePhase : 0.16;
  } else if (state === 'threat-display') {
   clawOpen = 0.72;
  } else if (state === 'hunting' || state === 'lunging') {
   clawOpen = 0.55;
  } else if (state === 'feeding' || state === 'deposit-feeding') {
   const scoop = 0.5 + 0.5 * Math.sin(time * 6.2 + c * 2.1 + agent.phase);
   lift = -0.35 + scoop * 0.42;
   clawOpen = 0.12 + scoop * 0.28;
  }
  claw.waveAngle = lift;
  claw.open = clawOpen;
  const {shS,shF,shU,elS,elF,elU,tpS,tpF,tpU}=clawPose(_claw,hw,hl,ht,s,isMajorFiddler||form?.majorSide===s,spread,sweepFwd,lift,strike,form);

  claw.shX = bodyX + b.lx * shS + b.fx * shF + b.ux * shU;
  claw.shY = bodyY + b.ly * shS + b.fy * shF + b.uy * shU;
  claw.shZ = bodyZ + b.lz * shS + b.fz * shF + b.uz * shU;
  claw.elX = bodyX + b.lx * elS + b.fx * elF + b.ux * elU;
  claw.elY = bodyY + b.ly * elS + b.fy * elF + b.uy * elU;
  claw.elZ = bodyZ + b.lz * elS + b.fz * elF + b.uz * elU;
  claw.tipX = bodyX + b.lx * tpS + b.fx * tpF + b.ux * tpU;
  claw.tipY = bodyY + b.ly * tpS + b.fy * tpF + b.uy * tpU;
  claw.tipZ = bodyZ + b.lz * tpS + b.fz * tpF + b.uz * tpU;
  if (groundedClamp) {
   const cClr = earlyWidth?chelaRadius(earlyWidth,s):Math.max(0.002, hw * 0.22);
   claw.elY = Math.max(claw.elY, cachedHeightAt(claw._elCache ??= {}, land, claw.elX, claw.elZ) + cClr);
   claw.tipY = Math.max(claw.tipY, cachedHeightAt(claw._tpCache ??= {}, land, claw.tipX, claw.tipZ) + cClr);
  }
 }
 rig._lastBX = bodyX;
 rig._lastBY = bodyY;
 rig._lastBZ = bodyZ;
 rig._lastYaw = agent.yaw || 0;
 rig._lastSandVer = sandVer;
 rig._lastLand = land;
 return rig;
}

/**
 * Create a 2-link bipedal avian rig (intertarsal "backward" knee) + wing/neck state
 * for shorebirds & gulls.
 */
export function createBipedRig(agent, land = null) {
 const width = agent.width || 0.045;
 const height = agent.height || 0.055;
 const wader=wadingBirds[agent.speciesId],tall=wader?.submerged;
 const legH = wader ? wader.legs*agent.len : (agent.speciesId==='blue-winged-teal'||agent.speciesId==='lesser-scaup'||agent.speciesId==='redhead') ? .146*agent.len : agent.speciesId==='yellow-rumped-warbler' ? .17*agent.len : agent.speciesId==='northern-mockingbird' ? .19*agent.len : agent.speciesId==='american-oystercatcher'||agent.speciesId==='wilsons-plover'||agent.speciesId==='snowy-plover' ? .18*agent.len : agent.speciesId === 'laughing-gull' ? 0.088 : (agent.speciesId === 'royal-tern' ? 0.068 : 0.046);
 // A tall wader stands closer to full extension. Retain enough slack
 // for a planted stride, using the same limb lengths during flight.
 const L1 = legH * (wader?.upperLeg ?? (tall ? .51 : .68));
 const L2 = legH * (wader?.lowerLeg ?? (tall ? .61 : .76));
 const yaw = agent.yaw || 0;
 const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
 const fX = cosY, fZ = sinY, lX = -sinY, lZ = cosY;

 const legs = [];
 for (const side of [-1, 1]) {
  const hipSide = side * width * 0.28;
  const hipFwd = -height * 0.05;
  const footX = agent.x + lX * hipSide;
  const footZ = agent.z + lZ * hipSide;
  const footY = (land ? land.height(footX, footZ) : (agent.bedY ?? agent.y - legH)) + 0.004;
  legs.push({
   side,
   hipSide,
   hipFwd,
   legH,
   L1,
   L2,
   hipX: agent.x + lX * hipSide + fX * hipFwd,
   hipY: agent.y - height * 0.35,
   hipZ: agent.z + lZ * hipSide + fZ * hipFwd,
   kneeX: footX, kneeY: footY + L2 * 0.85, kneeZ: footZ,
   footX, footY, footZ,
   startX: footX, startY: footY, startZ: footZ,
   inSwing: false,
   swingT: 0,
   swingDur: 0.14,
   swingLift: legH * 0.36,
  });
 }
 const rig = {legs, legH, wingFlap: 0, wingOuterFlap: 0, neckPitch: 0, supportCount: 2, gaitClock: agent.phase || 0};
 agent.bipedRig = rig;
 return rig;
}

/**
 * Step avian 2-link leg IK with backward-bending intertarsal pole and strict non-clipping terrain clamp.
 */
export function stepBipedIK(agent, dt, land, vx, vz, speed, airborne, probing, time = 0) {
 const rig = agent.bipedRig || createBipedRig(agent, land);
 // In the live solver these are muscle requests, including escape and
 // nesting behaviour. Foot placement happens once, with actual loads.
 if(rig.motion){
  if(rig.intent)Object.assign(rig.intent,{probing,flight:airborne});
  return;
 }
 const b = buildBodyBasis(agent, _basis);
 const legs = rig.legs;
 const width = agent.width || 0.045;
 const height = agent.height || 0.055;
 const legH = rig.legH;
 const footClr = 0.004;

 rig.gaitClock += dt * (4.5 + speed * 9.5);

 if (airborne) {
  // Tuck feet cleanly behind tail during flight and compute continuous phase-lagged wingbeat
  rig.supportCount = 0;
  const flapHz = agent.speciesId === 'sanderling' ? 11.5 : 4.2;
  const soaring = agent.state === 'soaring';
  const flapPhase = time * flapHz * Math.PI + (agent.phase || 0);
  rig.wingFlap = soaring ? Math.sin(time * 1.4 + (agent.phase || 0)) * 0.10 : Math.sin(flapPhase) * 0.56;
  rig.wingOuterFlap = soaring ? Math.sin(time * 1.4 + (agent.phase || 0) - 0.5) * 0.14 : Math.sin(flapPhase - 0.70) * 0.64;
  rig.neckPitch = 0;
  for (let i = 0; i < legs.length; i++) {
   const leg = legs[i];
   leg.inSwing = false;
   leg.hipX = agent.x + b.lx * leg.hipSide;
   leg.hipY = agent.y - height * 0.35;
   leg.hipZ = agent.z + b.lz * leg.hipSide;
   leg.footX = leg.hipX - b.fx * legH * 0.95;
   leg.footY = leg.hipY - height * 0.18;
   leg.footZ = leg.hipZ - b.fz * legH * 0.95;
   solveTwoLinkIK(leg.hipX, leg.hipY, leg.hipZ, leg.footX, leg.footY, leg.footZ, leg.L1, leg.L2, -b.fx, b.uy * 0.4, -b.fz, _ik);
   leg.kneeX = _ik.kx; leg.kneeY = _ik.ky; leg.kneeZ = _ik.kz;
   leg.footX = _ik.fx; leg.footY = _ik.fy; leg.footZ = _ik.fz;
  }
  return rig;
 }

 rig.wingFlap = 0;
 rig.wingOuterFlap = 0;
 if (agent.tucked) {
  // Sitting/incubating bird on sand-shell scrape: fold legs cleanly underneath torso above terrain
  rig.supportCount = agent.state==='afloat'?0:2;
  rig.neckPitch = agent.preening
   ? 0.42 + 0.16 * Math.sin(time * 9.0 + (agent.phase || 0))
   : 0.06 * Math.sin(time * 2.2 + (agent.phase || 0));
  for (let i = 0; i < legs.length; i++) {
   const leg = legs[i];
   leg.inSwing = false;
   leg.swingT = 0;
   leg.hipX = agent.x + b.lx * leg.hipSide + b.fx * leg.hipFwd;
   leg.hipY = agent.y - height * 0.28;
   leg.hipZ = agent.z + b.lz * leg.hipSide + b.fz * leg.hipFwd;
   const fx = leg.hipX + b.fx * legH * 0.18;
   const fz = leg.hipZ + b.fz * legH * 0.18;
   const groundY = land ? land.height(fx, fz) : (agent.bedY ?? agent.y - height * 0.5);
   const fy = Math.max(groundY + footClr, agent.y - height * 0.36);
   solveTwoLinkIK(leg.hipX, leg.hipY, leg.hipZ, fx, fy, fz, leg.L1, leg.L2, -b.fx * 1.1 + b.ux * 0.4, -b.fy * 1.1 + b.uy * 0.4, -b.fz * 1.1 + b.uz * 0.4, _ik);
   leg.kneeX = _ik.kx; leg.kneeY = _ik.ky; leg.kneeZ = _ik.kz;
   leg.footX = _ik.fx; leg.footY = _ik.fy; leg.footZ = _ik.fz;
  }
  return rig;
 }

 rig.neckPitch = probing
  ? Math.max(0, Math.sin(time * 22 + (agent.phase || 0))) * 0.72
  : (agent.preening ? 0.42 + 0.16 * Math.sin(time * 9.0 + (agent.phase || 0)) : 0.08 * Math.sin(time * 2.5 + (agent.phase || 0)));

 const justLanded=rig.supportCount===0;
 // A stationary bird still has to change support when it changes heading.
 // Keep the old planted contact until its mate has touched down.
 if(rig.walkTurns){
  if(justLanded||rig.footYaw==null)rig.footYaw=agent.yaw;
  if(Math.abs(Math.sin((agent.yaw-rig.footYaw)*.5))>.082){
   rig.pivotTime=.42;rig.footYaw=agent.yaw;
  }
  rig.pivotTime=Math.max(0,(rig.pivotTime||0)-dt);
 }
 const pivot=rig.pivotTime>0;
 // Ensure feet aren't stranded if bird just landed from flight
 for (let i = 0; i < legs.length; i++) {
  const leg = legs[i];
  if ((agent.onPerch && (!rig.walkTurns||!pivot&&!leg.inSwing)) || justLanded || Math.hypot(leg.footX - agent.x, leg.footZ - agent.z) > legH * 2.6) {
   leg.footX = agent.x + b.lx * leg.hipSide;
   leg.footZ = agent.z + b.lz * leg.hipSide;
   leg.footY = (land ? land.height(leg.footX, leg.footZ) : (agent.bedY ?? agent.y - legH)) + footClr;
   leg.inSwing = false;
   leg.swingT = 0;
  }
 }

 const restingQuiet = speed < 0.015 && !probing;
 const swingDur = clamp((legH * 1.1) / Math.max(0.08, speed), 0.075, 0.18);
 const velLead = restingQuiet ? 0 : Math.min(swingDur * 0.65, (legH * 0.55) / Math.max(0.08, speed));
 const pepDist = pivot ? legH * .085 : restingQuiet ? legH * 1.15 : legH * 0.36;

 const ax = _bipedAX, ay = _bipedAY, az = _bipedAZ, drifts = _bipedDrifts;
 ax.fill(0); ay.fill(0); az.fill(0); drifts.fill(0);
 let swingCount = 0;
 for (let i = 0; i < 2; i++) {
  const leg = legs[i];
  leg.hipX = agent.x + b.lx * leg.hipSide + b.fx * leg.hipFwd;
  leg.hipY = agent.y - height * 0.35;
  leg.hipZ = agent.z + b.lz * leg.hipSide + b.fz * leg.hipFwd;
  ax[i] = agent.x + b.lx * leg.hipSide + vx * velLead;
  az[i] = agent.z + b.lz * leg.hipSide + vz * velLead;
  ay[i] = (land ? cachedHeightAt(leg._tCache ??= {}, land, ax[i], az[i]) : (agent.bedY ?? agent.y - legH)) + footClr;
  if (leg.inSwing) {
   swingCount++;
   leg.swingT += dt / Math.max(0.04, leg.swingDur);
   if (leg.swingT >= 1) {
    leg.inSwing = false; leg.swingT = 0;
    leg.touchdownTime = time;
    leg.footX = ax[i]; leg.footY = ay[i]; leg.footZ = az[i];
    swingCount--;
   } else {
    const u = smoothstep(leg.swingT);
    leg.footX = lerp(leg.startX, ax[i], u);
    leg.footZ = lerp(leg.startZ, az[i], u);
    const swingGround = land ? cachedHeightAt(leg._sCache ??= {}, land, leg.footX, leg.footZ) + footClr : leg.startY;
    leg.footY = Math.max(swingGround, lerp(leg.startY, ay[i], u) + Math.sin(Math.PI * leg.swingT) * leg.swingLift);
   }
  } else {
   drifts[i] = Math.hypot(leg.footX - ax[i], leg.footZ - az[i]);
  }
 }

 // Strictly alternate 1 foot at a time so at least 1 foot stays planted on sand (supportCount >= 1)
 if (swingCount === 0) {
  let pick = -1, bestDrift = pepDist;
  for (let i = 0; i < 2; i++) {
   if (drifts[i] > bestDrift) { bestDrift = drifts[i]; pick = i; }
  }
  if (pick >= 0) {
   const leg = legs[pick];
   leg.inSwing = true; leg.swingT = 0; leg.swingDur = swingDur;
   leg.swingLift = legH * 0.36;
   leg.startX = leg.footX; leg.startY = leg.footY; leg.startZ = leg.footZ;
  }
 }

 let sup = 0;
 for (let i = 0; i < 2; i++) {
  const leg = legs[i];
  if (!leg.inSwing) sup++;
  if (land) {
   const sole=(agent.onPerch?land.height(leg.footX,leg.footZ):cachedHeightAt(leg._fCache ??= {},land,leg.footX,leg.footZ))+footClr;
   leg.footY=leg.inSwing?Math.max(leg.footY,sole):sole;
  }
  // Avian intertarsal "backward knee": pole points strongly backward (-forward) + slightly upward
  const poleX = -b.fx * 1.15 + b.ux * 0.45;
  const poleY = -b.fy * 1.15 + b.uy * 0.45;
  const poleZ = -b.fz * 1.15 + b.uz * 0.45;
  solveTwoLinkIK(leg.hipX, leg.hipY, leg.hipZ, leg.footX, leg.footY, leg.footZ, leg.L1, leg.L2, poleX, poleY, poleZ, _ik);
  leg.kneeX = _ik.kx; leg.kneeY = _ik.ky; leg.kneeZ = _ik.kz;
  leg.footX = _ik.fx; leg.footY = _ik.fy; leg.footZ = _ik.fz;
 }
 rig.supportCount = sup;
 return rig;
}

/**
 * Create & update Rosenberger (2001) rajiform pectoral undulation rig for Atlantic stingrays.
 */
export function createRayRig() {
 return {
  phase: 0,
  left: [{x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}],
  right: [{x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}],
  tail: [{x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}],
 };
}

export function stepRayUndulation(agent, dt, speed, land = null) {
 const rig = agent.rayRig || (agent.rayRig = createRayRig());
 if (rig.left.length < 5) rig.left.push({x: 0, y: 0, z: 0});
 if (rig.right.length < 5) rig.right.push({x: 0, y: 0, z: 0});
 const isSettling = agent.state === 'settling';
 const isBuried = agent.state === 'buried-resting' || agent.state === 'resting';
 const active = !isBuried;
 const freq = isSettling ? 13.5 : isBuried ? 0.65 : (3.6 + speed * 7.5);
 rig.phase += dt * freq;

 const hw = (agent.width || 0.36) * 0.5 * (agent.sizeScale ?? 1);
 const hl = (agent.len || 0.36) * 0.5 * (agent.sizeScale ?? 1);
 const cosY = Math.cos(agent.yaw || 0), sinY = Math.sin(agent.yaw || 0);
 const fx = cosY, fz = sinY, lx = -sinY, lz = cosY;
 const amp = isSettling
  ? hw * 0.16
  : isBuried
   ? hw * 0.015
   : hw * clamp(0.14 + speed * 0.16, 0.14, 0.28);
 const bed = agent.bedY ?? agent.y;
 const follow = clamp(1-(agent.y-bed)/hw*3,0,1);
 function lift(node,dy){
  const floor=land ? land.height(node.x,node.z) : bed;
  node.y=Math.max(floor+hw*.012,agent.y+dy+follow*(floor-bed));
  node.floor=floor;
 }
 rig.ready=true;

 const stations = [0.16, 0.36, 0.56, 0.76, 0.94];
 const profiles = [0.54, 0.86, 0.98, 0.76, 0.38];
 for (let i = 0; i < 5; i++) {
  const s = stations[i];
  const fwd = (0.55 - s) * hl * 1.45;
  const lat = hw * profiles[i];
  const wave = Math.sin(5.4 * s - rig.phase) * amp * (0.45 + 0.55 * s);
  for (const side of [-1, 1]) {
   const node = side < 0 ? rig.left[i] : rig.right[i];
   node.x = agent.x + fx * fwd + lx * side * lat;
   node.z = agent.z + fz * fwd + lz * side * lat;
   lift(node, wave);
  }
 }
 for (let tIdx = 0; tIdx < 3; tIdx++) {
  const u = (tIdx + 1) / 3;
  const back = hl * (0.78 + u * 2.6);
  const whip = Math.sin(rig.phase * 0.7 - u * 2.2) * hw * 0.10 * u * (active ? 1 : 0.2);
  const tn = rig.tail[tIdx];
  tn.x = agent.x - fx * back + lx * whip;
  tn.z = agent.z - fz * back + lz * whip;
  lift(tn, Math.sin(rig.phase - u * 1.5) * amp * 0.15 - hw*.044*u);
 }
 return rig;
}

/**
 * Cheng & DeMont (1996) Argopecten irradians valve clapping kinematics.
 */
export function stepScallopValves(agent, dt, swimming, time = 0) {
 if (swimming) {
  agent.valveGape = 0.04 + 0.46 * Math.abs(Math.sin(time * 22 + (agent.phase || 0)));
 } else {
  const target = 0.18 + 0.04 * Math.sin(time * 1.6 + (agent.phase || 0));
  agent.valveGape = lerp(agent.valveGape ?? 0.16, target, Math.min(1, dt * 6));
 }
 return agent.valveGape;
}

/**
 * Create a 4-node centerline spine for fish swimming & C-start escapes.
 */
export function createFishSpine() {
 return {
  swimPhase: 0,
  cStartAngle: 0,
  nodes: [
   {s: 0.0, x: 0, y: 0, z: 0, fx: 1, fz: 0, lx: 0, lz: 1, offset: 0},
   {s: 0.33, x: 0, y: 0, z: 0, fx: 1, fz: 0, lx: 0, lz: 1, offset: 0},
   {s: 0.67, x: 0, y: 0, z: 0, fx: 1, fz: 0, lx: 0, lz: 1, offset: 0},
   {s: 1.0, x: 0, y: 0, z: 0, fx: 1, fz: 0, lx: 0, lz: 1, offset: 0},
  ],
 };
}

/**
 * Lighthill / Sfakiotakis (1999) posteriorly traveling flexural wave +
 * Domenici & Blake (1997) Mauthner C-start rapid escape bend.
 */
export function solveFishSpine(agent, dt, speed, turnRate, cStartTimer, cStartDir, time, worker = null) {
 const spine = agent.fishSpine || (agent.fishSpine = createFishSpine());
 const len = (agent.len || 0.07) * (agent.sizeScale ?? 1);
 const isShark = agent.speciesId === 'bonnethead-shark';
 const isCarangiform = agent.speciesId === 'red-drum' || agent.speciesId === 'spotted-seatrout' || agent.speciesId === 'pompano' || agent.speciesId === 'pinfish' || isShark;
 const safeDt = Math.max(0, dt || 0);
 spine.smoothSpeed = spine.smoothSpeed === undefined ? speed : lerp(spine.smoothSpeed, speed, Math.min(1, safeDt * 5.0));
 spine.smoothTurn = spine.smoothTurn === undefined ? clamp(turnRate || 0, -2.5, 2.5) : lerp(spine.smoothTurn, clamp(turnRate || 0, -2.5, 2.5), Math.min(1, safeDt * 6.0));
 const freq = isShark
  ? 2.2 + (spine.smoothSpeed / Math.max(0.35, len)) * 0.95
  : isCarangiform
   ? 4.2 + (spine.smoothSpeed / Math.max(0.05, len)) * 1.45
   : 5.5 + (spine.smoothSpeed / Math.max(0.05, len)) * 1.75;
 spine.swimPhase += safeDt * freq;

 // Strouhal / C-start bend contribution
 let cBend = 0;
 if (cStartTimer > 0) {
  const elapsed = clamp(0.24 - cStartTimer, 0, 0.24);
  if (elapsed < 0.09) {
   // Stage 1: strong rapid unilateral C-bend
   cBend = Math.sin((elapsed / 0.09) * Math.PI * 0.5) * 0.92 * cStartDir;
  } else {
   // Stage 2: explosive counter-stroke whip
   const u = (elapsed - 0.09) / 0.15;
   cBend = Math.cos(u * Math.PI) * 0.85 * cStartDir;
  }
 }
 spine.cStartAngle = cBend;

 const waveK = isShark ? 4.4 : (isCarangiform ? 5.2 : 6.4);
 const ampScale = isShark
  ? clamp(0.42 + spine.smoothSpeed * 0.60, 0.42, 1.02) * len * 0.18
  : clamp(0.45 + spine.smoothSpeed * 1.15, 0.45, 1.35) * len * (isCarangiform ? 0.26 : 0.28);
 const turnCurve = spine.smoothTurn * 0.10 * len;

 const p=spine.shape??=new Float64Array(8);
 p[0]=len;p[1]=waveK;p[2]=spine.swimPhase;p[3]=ampScale;
 p[4]=agent.speciesId==='southern-flounder'?Math.min(1,spine.smoothSpeed*2):1;
 p[5]=turnCurve;p[6]=cBend;p[7]=isShark?2:isCarangiform?1:0;
 spine.poseX=agent.x;spine.poseY=agent.y;spine.poseZ=agent.z;spine.poseYaw=agent.yaw||0;
 spine.revision=(spine.revision??0)+1;
 spine.pending=true;
 if(!worker?.ready)resolveFishSpine(spine);
 return spine;
}

// A draw or a placed rig can request the exact current pose before the
// worker replies. Never replay an old world position after a grab or reset.
export function resolveFishSpine(spine){
 if(!spine?.pending)return;
 const offsets=spine.offsets??=new Float64Array(4);
 if(spine.solvedRevision!==spine.revision)spineOffsets(spine.shape,0,offsets,0);
 const fx=Math.cos(spine.poseYaw),fz=Math.sin(spine.poseYaw),lx=-fz,lz=fx;
 const len=spine.shape[0],nodes=spine.nodes;
 for(let i=0;i<nodes.length;i++){
  const node=nodes[i],lat=offsets[i],alongOffset=(.36-node.s)*len*.96;
  node.offset=lat;
  node.x=spine.poseX+fx*alongOffset+lx*lat;
  node.y=spine.poseY;
  node.z=spine.poseZ+fz*alongOffset+lz*lat;
 }
 spine.pending=false;
 // Derive local segment tangents along snout -> tail
 for (let i = 0; i < nodes.length; i++) {
  const prev = nodes[Math.max(0, i - 1)];
  const next = nodes[Math.min(nodes.length - 1, i + 1)];
  let sx = prev.x - next.x; // points tail -> head (forward!)
  let sz = prev.z - next.z;
  const sl = Math.hypot(sx, sz) || 1;
  sx /= sl;
  sz /= sl;
  nodes[i].fx = sx;
  nodes[i].fz = sz;
  nodes[i].lx = -sz;
  nodes[i].lz = sx;
 }
 return spine;
}

/**
 * Lateral traveling undulation spine + alternating trotting footfall phase for Aspidoscelis six-lined racerunner.
 */
export function solveLizardSpine(agent, dt, speed, turnRate, land = null) {
 const spine = agent.lizardSpine || (agent.lizardSpine = createFishSpine());
 const sz = agent.sizeScale ?? 1;
 const len = (agent.len || 0.17) * sz;
 const safeDt = Math.max(0, dt || 0);
 spine.smoothSpeed = spine.smoothSpeed === undefined ? speed : lerp(spine.smoothSpeed, speed, Math.min(1, safeDt * 8));
 spine.smoothTurn = spine.smoothTurn === undefined ? clamp(turnRate || 0, -4, 4) : lerp(spine.smoothTurn, clamp(turnRate || 0, -4, 4), Math.min(1, safeDt * 8));
 spine.swimPhase += safeDt * (3.2 + spine.smoothSpeed * 24.0);
 const cosY = Math.cos(agent.yaw || 0), sinY = Math.sin(agent.yaw || 0);
 const fx = cosY, fz = sinY, lx = -sinY, lz = cosY;
 const amp = clamp(0.18 + spine.smoothSpeed * 0.55, 0.12, 0.85) * len * 0.085;
 const nodes = spine.nodes;
 for (let i = 0; i < nodes.length; i++) {
  const node = nodes[i], s = node.s;
  const env = 0.08 + 0.25 * Math.sin(s * Math.PI) + 0.72 * s * s;
  const lat = Math.sin(5.6 * s - spine.swimPhase) * amp * env - s * s * spine.smoothTurn * 0.04 * len;
  const alongOffset = (0.34 - s) * len * 0.92;
  node.offset = lat;
  node.x = agent.x + fx * alongOffset + lx * lat;
  node.z = agent.z + fz * alongOffset + lz * lat;
  const sandVer = land ? (bedRevision(land)) : 0;
  let gh;
  if (land) {
   const ndx = node.x - (node._gx ?? 1e9), ndz = node.z - (node._gz ?? 1e9);
   if (node._gLand === land && node._gSandVer === sandVer && ndx * ndx + ndz * ndz < 0.02 * 0.02) {
    gh = node._gh;
   } else {
    gh = groundSupportHeight(land, node.x, node.z, 0.015);
    node._gLand = land; node._gSandVer = sandVer; node._gx = node.x; node._gz = node.z; node._gh = gh;
   }
  } else {
   gh = agent.bedY ?? agent.y;
  }
  node.y = Math.max(gh + (agent.height || 0.014) * sz * (0.48 - 0.18 * s), agent.y - (s > 0.45 ? 0.004 * s : 0));
 }
 for (let i = 0; i < nodes.length; i++) {
  const prev = nodes[Math.max(0, i - 1)], next = nodes[Math.min(nodes.length - 1, i + 1)];
  let sx = prev.x - next.x, szv = prev.z - next.z;
  const sl = Math.hypot(sx, szv) || 1;
  nodes[i].fx = sx / sl; nodes[i].fz = szv / sl; nodes[i].lx = -nodes[i].fz; nodes[i].lz = nodes[i].fx;
 }
 return spine;
}

/**
 * Convert live IK rig / spine state into joint swing angles (radians)
 * for PaintedView user-dropped animal marks.
 */
export function computePlacedMarkSwings(link, speed = 0, time = 0) {
 const swings = {};
 const ph = (link.phase || 0) + time * (3.2 + speed * 4.5);

 if (link.crabRig) {
  const legs = link.crabRig.legs;
  for (let i = 0; i < legs.length; i++) {
   const leg = legs[i];
   const kAngle = Math.atan2(leg.kneeY - leg.hipY, Math.hypot(leg.kneeX - leg.hipX, leg.kneeZ - leg.hipZ));
   const swingBoost = leg.inSwing ? Math.sin(Math.PI * clamp(leg.swingT, 0, 1)) * 0.42 : -0.06;
   const delta = clamp((kAngle - leg.restKneeAngle) * 1.85 + swingBoost, -0.78, 0.78);
   const sideName = leg.side > 0 ? 'r' : 'l';
   if (leg.isPaddle) {
    swings[`paddle-${sideName}`] = clamp(
     link.crabRig.pelagicSwim > 0.2 ? Math.sin(time * 16 + leg.side) * 0.65 : delta * 0.9,
     -0.85,
     0.85
    );
   } else {
    swings[`leg-${sideName}-${leg.index}`] = delta;
   }
  }
  for (let c = 0; c < link.crabRig.claws.length; c++) {
   const cl = link.crabRig.claws[c];
   const sideName = cl.side > 0 ? 'r' : 'l';
   swings[`dactyl-${sideName}`] = clamp((cl.open || 0.14) * 0.72 + (cl.waveAngle || 0) * 0.38, -0.75, 0.85);
  }
  const eyeAlert = link.alertStage === 1 ? 0.16 : 0;
  swings['eye-l'] = eyeAlert;
  swings['eye-r'] = eyeAlert;
  return swings;
 }

 if (link.fishSpine) {
  const nodes = link.fishSpine.nodes;
  const tailLat = (nodes[3].offset - nodes[1].offset) / Math.max(0.02, link.len || 0.08);
  const tailSwing = clamp(tailLat * 1.45, -0.82, 0.82);
  swings['tail-up'] = tailSwing;
  swings['tail-dn'] = tailSwing;
  swings['tail-mid'] = tailSwing;
  swings['dorsal-fin'] = clamp(tailSwing * 0.35, -0.35, 0.35);
  swings['dorsal-2'] = clamp(tailSwing * 0.55, -0.45, 0.45);
  swings['anal-fin'] = clamp(-tailSwing * 0.42, -0.40, 0.40);
  const pecOsc = Math.sin(link.fishSpine.swimPhase) * clamp(0.18 + speed * 0.35, 0.15, 0.52);
  swings['pec-l'] = pecOsc;
  swings['pec-r'] = -pecOsc;
  return swings;
 }

 if (link.speciesId === 'beach-hopper') {
  const leaping = (link.airY || 0) > 0.01;
  swings['uro-l'] = leaping ? -0.65 : Math.sin(ph * 1.4) * 0.12;
  swings['uro-r'] = leaping ? -0.65 : Math.cos(ph * 1.4) * 0.12;
  swings['ant-l'] = Math.sin(ph * 1.8) * 0.28;
  swings['ant-r'] = -Math.sin(ph * 1.8) * 0.28;
  return swings;
 }

 if (link.speciesId === 'mole-crab') {
  const feeding = link.state === 'filter-feeding' ? 0.35 : 0.10;
  swings['antenna-l'] = Math.sin(ph * 2.2) * feeding;
  swings['antenna-r'] = -Math.sin(ph * 2.2) * feeding;
  return swings;
 }

 if (link.speciesId === 'dragonlet') {
  const perched = link.state === 'perched';
  const fore = perched ? -0.14 : (link.wingFore ?? Math.sin(time * 34 + link.phase) * 0.44);
  const hind = perched ? -0.22 : (link.wingHind ?? -fore * 0.88);
  swings['wing-f-l'] = fore;
  swings['wing-f-r'] = fore;
  swings['wing-h-l'] = hind;
  swings['wing-h-r'] = hind;
  return swings;
 }

 if (link.speciesId === 'sand-gnat' || link.speciesId === 'kelp-fly') {
  const beat = Math.sin(time * 38 + link.phase) * 0.52;
  swings['wing-l'] = beat;
  swings['wing-r'] = beat;
  return swings;
 }

 if (link.bipedRig) {
  const f = link.bipedRig.wingFlap || 0;
  const of = link.bipedRig.wingOuterFlap ?? f;
  swings['wing-l'] = f;
  swings['wing-r'] = f;
  swings['wing-tip-l'] = of;
  swings['wing-tip-r'] = of;
  swings['leg-l'] = link.bipedRig.legs[0].inSwing ? 0.35 : -0.10;
  swings['leg-r'] = link.bipedRig.legs[1].inSwing ? 0.35 : -0.10;
  swings['bill'] = (link.bipedRig.neckPitch || 0) * 0.45;
  swings['tail'] = clamp((link.yawRate || 0) * 0.15, -0.35, 0.35);
  return swings;
 }

 if (link.speciesId === 'royal-tern') {
  const beat = link.state === 'plunge-diving' ? -0.55 : Math.sin(time * 12 + (link.phase || 0)) * 0.45;
  const outer = link.state === 'plunge-diving' ? -0.68 : Math.sin(time * 12 + (link.phase || 0) - 0.65) * 0.54;
  swings['wing-l'] = beat;
  swings['wing-r'] = beat;
  swings['wing-tip-l'] = outer;
  swings['wing-tip-r'] = outer;
  const tailYaw = clamp((link.yawRate || 0) * 0.2, -0.35, 0.35);
  swings['tail'] = tailYaw;
  swings['tail-l'] = tailYaw;
  swings['tail-r'] = tailYaw;
  return swings;
 }

 if (link.rayRig) {
  const osc = Math.sin(link.rayRig.phase) * 0.42;
  swings['wing-l'] = osc;
  swings['wing-r'] = osc;
  swings['tail'] = Math.sin(link.rayRig.phase * 0.7) * 0.24;
  swings['spine'] = Math.sin(link.rayRig.phase * 0.7) * 0.12;
  return swings;
 }

 if (link.lizardSpine) {
  const nodes = link.lizardSpine.nodes;
  const tLat = (nodes[3].offset - nodes[1].offset) / Math.max(0.02, link.len || 0.16);
  const tailSwing = clamp(tLat * 1.4, -0.78, 0.78);
  swings['tail-mid'] = tailSwing * 0.65;
  swings['tail-tip'] = tailSwing;
  const stride = Math.sin(link.lizardSpine.swimPhase) * clamp(0.10 + speed * 1.1, 0.08, 0.58);
  swings['leg-fl'] = stride;
  swings['leg-br'] = stride;
  swings['leg-fr'] = -stride;
  swings['leg-bl'] = -stride;
  return swings;
 }

 if (link.speciesId === 'coquina-clam') {
  const digging = link.state === 'burrowing';
  swings['foot'] = digging ? Math.abs(Math.sin(ph * 2.4)) * 0.65 : -0.35;
  swings['siphon'] = link.state === 'filter-feeding' ? Math.sin(ph * 0.8) * 0.25 : -0.45;
  return swings;
 }

 if (link.speciesId === 'hermit-crab') {
  const hide = link.state === 'shell-retracted';
  swings['claw-l'] = hide ? -0.68 : Math.sin(ph * 1.1) * 0.22;
  swings['claw-r'] = hide ? -0.68 : -Math.sin(ph * 1.1) * 0.22;
  swings['leg-l'] = hide ? -0.65 : Math.sin(ph * 1.5) * 0.34;
  swings['leg-r'] = hide ? -0.65 : -Math.sin(ph * 1.5) * 0.34;
  return swings;
 }

 if (link.speciesId === 'tiger-beetle') {
  const sprint = speed > 0.05 ? Math.sin(ph * 2.2) * 0.45 : 0;
  swings['leg-l-0'] = sprint;
  swings['leg-r-0'] = -sprint;
  swings['leg-l-1'] = -sprint;
  swings['leg-r-1'] = sprint;
  swings['wing-l'] = link.airborne ? Math.sin(time * 38 + (link.phase || 0)) * 0.48 : -0.32;
  swings['wing-r'] = link.airborne ? Math.sin(time * 38 + (link.phase || 0)) * 0.48 : -0.32;
  return swings;
 }

 if (link.speciesId === 'grass-shrimp') {
  const tailFlip = (link.tailFlipTimer || 0) > 0 ? Math.sin((link.tailFlipTimer || 0) * 28) * 0.72 : Math.sin(ph * 1.2) * 0.14;
  swings['abdomen'] = tailFlip;
  swings['tail-fan'] = tailFlip * 1.15;
  swings['ant-l'] = Math.sin(ph * 1.5) * 0.22;
  swings['ant-r'] = -Math.sin(ph * 1.5) * 0.22;
  return swings;
 }

 if (link.speciesId === 'marsh-periwinkle') {
  swings['tentacle-l'] = Math.sin(ph * 0.7) * 0.18;
  swings['tentacle-r'] = -Math.sin(ph * 0.7) * 0.18;
  return swings;
 }

 if (link.speciesId === 'bay-scallop') {
  const g = link.valveGape ?? 0.18;
  swings['valve-top'] = g;
  for (let i = 0; i < 5; i++) swings[`rib-${i}`] = g * 0.65;
  return swings;
 }

 return swings;
}
