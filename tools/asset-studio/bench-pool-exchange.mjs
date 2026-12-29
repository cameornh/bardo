// Pass a checkout with dependencies to compare the entire evolving grid.
// The default comparison keeps the wall footprint still so the old
// reset on barrier changes stays outside that timing.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../../src/asset-studio/coastal-climate.js';
import {bedReplay} from './bench-shore-bed.mjs';
import {mixedSwash} from './bench-mixed-swash.mjs';
import {CELL as spacing} from '../../src/asset-studio/island-shore/hydraulic-grid.js';

// Add --bed-replay for 14 scoops, supported piles, compression and wakes.
// --rolling adds identical loose stones to that replay. Time their
// motion separately, including the new ground survey after each edit.
// --mixed uses that same bed with a shelf, wood, gel mats, moving
// wildlife targets and a release every ten ticks in place of the grid.
const mixed=process.argv.includes('--mixed');
const rolling=mixed||process.argv.includes('--rolling');
const edited=rolling||process.argv.includes('--bed-replay');
// --tank=3 or --tank=8 compares a closed patch with loads at depth.
// Add --still to suppress the loads without removing the active columns.
const tank=process.argv.find(arg=>arg.startsWith('--tank='));
const still=process.argv.includes('--still');
assert.ok(!tank||!edited);
assert.ok(!still||tank);
const dt=1/24;
async function closedPatch(root,base,Pools,FaceMomentum,CELL,key){
 const depth=Number(tank.slice(7));
 assert.ok(depth>=.5&&depth<=32);
 const {WaterExchange,fluidImpulse}=await import(new URL('animal-water.js',base));
 const sea={openHeight:()=>0,height:()=>0,flow:(x,z,y,b)=>b??{x:0,y:0,z:0}};
 const land={height:(x,z)=>Math.abs(x)<=45*CELL&&Math.abs(z)<=27*CELL?-depth:1};
 const p=sea.pools=new Pools(sea,land.height),patch=new Map(),times=[];
 p.momentum=new FaceMomentum();
 for(let i=-45;i<=45;i++)for(let j=-27;j<=27;j++){
  const k=key(i,j);
  patch.set(k,{k,x:i*CELL,z:j*CELL,weight:1});
 }
 p.screens(patch);
 return {root,p,times,step(tick){
  const start=performance.now();
  if(!still&&tick%7===0){
   const e=new WaterExchange({sea,land},dt);
   for(const y of [-.03,-depth/2,-depth+.03]){
    const c=e.point(.01,y,.01,0,-depth);
    fluidImpulse({vx:0,vy:0,vz:0},.08,c,tick<80?.02:-.02,-.01,.01);
   }
   e.finish();
  }
  p.advance(dt,true);
  if(tick>=40)times.push(performance.now()-start);
 }};
}
async function scenario(root){
 const base=pathToFileURL(resolve(root,'src/asset-studio')+'/');
 const {WindSea}=await import(new URL('ocean.js',base));
 const {Pools,CELL,key}=await import(new URL('island-shore/pools.js',base));
 const {FaceMomentum}=await import(new URL('island-shore/face-momentum.js',base));
 if(tank)return closedPatch(root,base,Pools,FaceMomentum,CELL,key);
 const sea=new WindSea(6.8,220,.23);
 let fill=0;
 const land={seed:2187,coastVersion:1,barrierRevision:0,
  shoreDistance:(x,z)=>nx*x+nz*z,height:(x,z)=>.056*(nx*x+nz*z)-.08};
 sea.coastal={land,waveDecayLen:18};
 const ground=(x,z)=>land.height(x,z)+fill*Math.max(0,1-(x*x+z*z)*.8);
 const bed=edited?await bedReplay(base,sea,land,dt):null;
 const p=sea.pools=bed?.pools??new Pools(sea,ground);
 p.momentum=new FaceMomentum();
 if(!edited)p.barriers([{packets:[{position:{x:0,z:0}}]}]);
 const patch=new Map();
 for(let i=-45;i<=45;i++)for(let j=-27;j<=27;j++){
  const x=i*CELL,z=j*CELL,k=key(i,j);
  const reach=1-Math.max(Math.abs(i)/46,Math.abs(j)/28);
  const spans=i===-9&&Math.abs(j)<8?[[-.08,.015]]:undefined;
  patch.set(k,{k,x,z,weight:Math.min(1,reach*5),spans});
 }
 p.screens(patch);
 let stones,mix;
 if(rolling){
  const {RollingStones}=await import(new URL('island-shore/stones.js',base));
  stones=new RollingStones(sea,p.ground,0,0);
  if(mixed)mix=await mixedSwash(base,stones,land,dt,!controls.length);
  else for(let i=-20;i<=20;i++)for(let j=-9;j<=9;j++){
   const x=i*CELL,z=j*CELL,baseH=p.ground(x,z);
   const thickness=.025+.01*((i+20+3*(j+9))%5);
   stones.track({x,z,baseH,grain:{stone:true,ux:nx,uz:nz,thickness,length:thickness*1.5,relativeDensity:2.6}});
  }
 }
 const times=[],motion=[];
 return {root,p,times,motion,stones,mix,step(tick){
  if(tick===54)sea.setWind(9,155,.31);
  if(tick===93)land.barrierRevision++;
  if(tick%20===0)sea.breakCrest(-1,1,.8,.7,-.3,true);
  sea.seaLevel=.12*Math.sin(tick*.07);
  sea.sampleTime(tick*dt);
  fill=.18*Math.sin(tick*.06);
  if(tick%7===0)p.fluidLoad({x:-2,z:-1,jx:.04,jy:-.03,jz:.02,dt});
  const start=performance.now();
  bed?.step(tick);
  p.advance(dt,true);
  if(edited)p.snapshot();
  if(tick>=40)times.push(performance.now()-start);
  if(stones){
   mix?.prepare(tick);
   const begin=performance.now();
   stones.advance(dt,true);
   if(tick>=40)motion.push(performance.now()-begin);
   mix?.record();
  }
 }};
}

function positions(stones){
 const out=new Float64Array(stones.local.size*15);
 let i=0;
 for(const s of stones.local.values()){
  out[i++]=s.px;out[i++]=s.floor;out[i++]=s.pz;out[i++]=s.lift;
  out[i++]=s.vx;out[i++]=s.vy;out[i++]=s.vz;out[i++]=s.travel;
  out[i++]=s.wx;out[i++]=s.wy;out[i++]=s.wz;
  s.rotation.toArray(out,i);i+=4;
 }
 return out;
}

function state(p){
 const water=new Float64Array(p.cells.size*17);
 let i=0;
 for(const c of p.cells.values()){
  water[i++]=c.k;water[i++]=c.d;water[i++]=c.bed;water[i++]=c.datum;
  water[i++]=c.qx;water[i++]=c.qz;water[i++]=c.vx;water[i++]=c.vz;
  water[i++]=c.tx;water[i++]=c.tz;water[i++]=c.foam;water[i++]=c.wet;
  water[i++]=c.carried;water[i++]=c.blend;water[i++]=c.bias;
  water[i++]=c.pressure;water[i++]=c.incoming;
 }
 const falls=p.falls.map(f=>[f.from.k,f.into.k,f.top,f.depth,f.tracer,f.t]);
 return [water,falls,p.initial,p.exchange,p.transit,p.infiltration,p.bedImpulse,p.reservoirImpulse,p.wake?.snapshot()];
}

const flags=['--bed-replay','--rolling','--mixed','--still',tank];
const controls=process.argv.slice(2).filter(x=>!flags.includes(x));
const runs=await Promise.all([process.cwd(),...controls].map(scenario));
let count=0,faces=0,residual=0;
for(let i=0;i<160;i++){
 for(const run of runs)run.step(i);
 const p=runs[0].p;
 count+=p.cells.size;faces+=p.wake?.rows.size??0;
 residual=Math.max(residual,Math.abs(p.volume()+p.transit+p.infiltration-p.exchange-p.initial));
 if(runs.length>1){
  const reference=state(p);
  for(const other of runs.slice(1))assert.deepEqual(state(other.p),reference,'water mismatch on tick '+i);
  if(rolling){
   const reference=positions(runs[0].stones);
   assert.ok(reference.every(Number.isFinite));
   for(const other of runs.slice(1))assert.deepEqual(positions(other.stones),reference,'stone mismatch on tick '+i);
   if(mixed){
    const contacts=runs[0].mix.state();
    for(const other of runs.slice(1))assert.deepEqual(other.mix.state(),contacts,'mixed contact mismatch on tick '+i);
   }
  }
 }
 runs.reverse();
}
if(tank)assert.equal(faces===0,still);
if(edited||tank&&!still){
 assert.ok(faces>0);
 console.log(faces,'transported wake records');
}
assert.ok(residual<1e-9);
console.log(count,'column steps, peak volume error',residual,'m³');
for(const {root,times,motion,stones,mix} of runs){
 times.sort((a,b)=>a-b);
 console.log(root,'ms median / p95',...[.5,.95].map(f=>times[Math.floor(f*times.length)].toFixed(3)));
 if(rolling){
  const moved=[...stones.local.values()].filter(s=>Math.hypot(s.dx,s.dz)>spacing).length;
  assert.ok(moved>0);
  motion.sort((a,b)=>a-b);
  console.log(root,moved,'stones travelled over one cell, motion median / p95 ms',motion[60].toFixed(3),motion[114].toFixed(3));
  mix?.verify();
 }
}
