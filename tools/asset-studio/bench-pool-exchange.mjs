// Pass a checkout with dependencies to compare the entire evolving grid.
// The default comparison keeps the wall footprint still so the old
// reset on barrier changes stays outside that timing.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../../src/asset-studio/coastal-climate.js';
import {bedReplay} from './bench-shore-bed.mjs';

// Add --bed-replay for 14 scoops, supported piles, compression and wakes.
const edited=process.argv.includes('--bed-replay');
const dt=1/24;
async function scenario(root){
 const base=pathToFileURL(resolve(root,'src/asset-studio')+'/');
 const {WindSea}=await import(new URL('ocean.js',base));
 const {Pools,CELL,key}=await import(new URL('island-shore/pools.js',base));
 const {FaceMomentum}=await import(new URL('island-shore/face-momentum.js',base));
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
 const times=[];
 return {root,p,times,step(tick){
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
 }};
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

const runs=await Promise.all([process.cwd(),...process.argv.slice(2).filter(x=>x!=='--bed-replay')].map(scenario));
let count=0,faces=0,residual=0;
for(let i=0;i<160;i++){
 for(const run of runs)run.step(i);
 const p=runs[0].p;
 count+=p.cells.size;faces+=p.wake?.rows.size??0;
 residual=Math.max(residual,Math.abs(p.volume()+p.transit+p.infiltration-p.exchange-p.initial));
 if(runs.length>1){
  const reference=state(p);
  for(const other of runs.slice(1))assert.deepEqual(state(other.p),reference,'water mismatch on tick '+i);
 }
 runs.reverse();
}
if(edited){
 assert.ok(faces>0);
 console.log(faces,'transported wake records');
}
assert.ok(residual<1e-9);
console.log(count,'column steps, peak volume error',residual,'m³');
for(const {root,times} of runs){
 times.sort((a,b)=>a-b);
 console.log(root,'ms median / p95',...[.5,.95].map(f=>times[Math.floor(f*times.length)].toFixed(3)));
}
