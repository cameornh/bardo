// Run once per checkout on the same machine and Node version. Pass the first
// run's digest as argument two to verify every tick in the second checkout.
// node tools/profile-wildlife.mjs [checkout] [expectedDigest]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=pathToFileURL(resolve(process.argv[2] || '.', 'src/asset-studio')+'/');
const {Perception}=await import(new URL('perception.js',root));
const {CoastalFaunaSim}=await import(new URL('coastal-fauna.js',root));
const {Wetland}=await import(new URL('wetland.js',root));
const {CoastalEcologySim}=await import(new URL('coastal-ecology.js',root));
const module=new WebAssembly.Module(readFileSync(new URL('perception.wasm',root)));
const perception=new Perception(module);
const seed=2187, sim=new CoastalFaunaSim(seed), land=new Wetland(seed), eco=new CoastalEcologySim();
eco.reset(seed,land.climate);
sim.spawn(land);
const wind={speed:6.8,heading:65,x:2.87,z:6.16};
const sea={seaLevel:0,height:()=>0}, physics={islandClock:{perception}};
const hash=createHash('sha256');
const windowsMs=[0,0,0];
for(let i=0;i<180;i++){
 if(i%10===0){
  const a=sim.agents[i];
  sim.stimuli.emit(a.x,a.y,a.z,'splash',1,2);
 }
 eco.step(.004,land.climate,wind);
 const start=performance.now();
 sim.step(.05,land,wind,sea,eco,physics);
 windowsMs[Math.floor(i/60)]+=performance.now()-start;
 // Keep serialization outside the timed region and omit private caches and rigs.
 hash.update(JSON.stringify(sim.agents.map(a=>[
  a.id,a.x,a.y,a.z,a.yaw,a.fear,a.state,a.energy,a.lifeStage,a.cyber.activeDrive,a.speed,a.alive
 ])));
}
const digest=hash.digest('hex');
console.log({seed,backend:'CPU with WASM perception',animals:sim.agents.length,
 windowsMs:windowsMs.map(Math.round),totalMs:Math.round(windowsMs.reduce((a,b)=>a+b)),digest});
assert.ok(perception.batches>0);
if(process.argv[3])assert.equal(digest,process.argv[3]);
