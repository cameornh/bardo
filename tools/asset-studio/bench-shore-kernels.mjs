// Run with a second checkout as the argument to compare against its CPU
// kernels. The controls, contact order and all forcing come from this file.
// Pass --wake-cycle to include receiving loads and exporting the next state.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Quaternion,Vector3} from 'three';
import {WaterExchange,fluidImpulse} from '../../src/asset-studio/animal-water.js';
import {Pools} from '../../src/asset-studio/island-shore/pools.js';

async function kernels(root){
 const base=pathToFileURL(resolve(root,'src/asset-studio/island-shore')+'/');
 const {WakeField}=await import(new URL('wake.js',base));
 const {cutSolid}=await import(new URL('solid-cut.js',base));
 return {root,WakeField,cutSolid,wake:[],cut:[]};
}

const cycle=process.argv.includes('--wake-cycle');
function water({WakeField}){
 const dt=1/24,level=.245,land={height:(x,z)=>.024*Math.cos(8*x+2*z)};
 let current=.3;
 const sea={openHeight:()=>level,height:()=>level,flow(x,z,y,b){
  if(!b)return {x:current,y:0,z:.025};
  b.x+=b.mean.x;b.z+=b.mean.z;return b;
 }};
 const p=sea.pools=new Pools(sea,land.height);
 const wake=p.wake=new WakeField();
 return tick=>{
  current=tick%40<20?.3:-.3;
  const begin=cycle?performance.now():0;
  const e=new WaterExchange({sea,land},dt);
  for(let n=0;n<32;n++)for(let k=0;k<6;k++){
   const t=tick/6+3*k+5*n;
   const x=.004*tick+.032*Math.cos(t),z=.52*(n-16)+.035*Math.sin(t),y=.17+.022*Math.sin(t+.3);
   const c=e.point(x,y,z,level,land.height(x,z));
   fluidImpulse({vx:0,vy:0,vz:0},.091,c,.02,-.014,.01);
  }
  e.finish();
  const start=cycle?begin:performance.now();
  wake.advance(p,dt);
  if(cycle){
   const state=wake.snapshot();
   return {ms:performance.now()-start,state};
  }
  const ms=performance.now()-start;
  return {ms,state:wake.snapshot()};
 };
}

function cutting({cutSolid}){
 const shapes=[];
 for(let i=0;i<16;i++)for(let j=0;j<12;j++){
  const z=(j-5.5)*.02,y=(i-7.5)*.02;
  if(Math.hypot(z,y)<.06)continue;
  shapes.push({type:'box',materialId:'wood',center:[0,y,z],half:[.06,.01,.01]});
 }
 const sim={materialWorld:{palette:new Map([['wood',{cutEnergy:1500}]])}};
 const scale=new Vector3(1,.8,1.2),q=new Quaternion(),origin=new Vector3(2,1,-5);
 const body={rotation:()=>q,translation:()=>origin};
 return tick=>{
  q.setFromAxisAngle(new Vector3(0,1,0),tick*.1);
  const point=(x,y,z)=>new Vector3(x,y,z).multiply(scale).applyQuaternion(q).add(origin);
  const y=((tick%15)-7)*.02+.004;
  // Several facets miss the back and ends of the beam. The last one
  // crosses either intact material or the bore. Keep the cuts subcritical.
  const sweeps=Array.from({length:33},(_,j)=>{
   const edge=x=>({a:point(x,y,-.004),b:point(x,y,.004)});
   const x=j===32?.08:.084+j*.003,old=edge(x),e=edge(x-(j===32?.16:.018));
   return {old,e,stroke:e.a.clone().sub(old.a),work:.0001};
  });
  const r={field:{shapes},body,scale};
  const start=performance.now();
  const split=cutSolid(sim,r,sweeps);
  const ms=performance.now()-start;
  assert.ok(!split);
  // Different checkouts supply different Vector3 prototypes.
  return {ms,state:[structuredClone(r.notches),r.kerf,sweeps.map(s=>s.work)]};
 };
}

const roots=process.argv.slice(2).filter(x=>x!=='--wake-cycle');
const builds=await Promise.all([process.cwd(),...roots].map(kernels));
for(const [name,create] of [['wake',water],['cut',cutting]]){
 const runs=builds.map(create),order=runs.map((_,i)=>i);
 let count=0,hits=0;
 for(let i=0;i<160;i++){
  let reference;
  for(const k of order.reverse()){
   const {ms,state}=runs[k](i);
   if(i>=40)builds[k][name].push(ms);
   if(reference)assert.deepEqual(state,reference);
   else reference=state;
  }
  if(name==='wake')count+=reference.length/6;
  else if(reference[1]>0)hits++;
 }
 if(name==='wake'){assert.ok(count>0);console.log(count,'transported face records');}
 else{assert.ok(hits>0&&hits<160);console.log(hits,'bites and',160-hits,'misses');}
 for(const build of builds){
  const times=build[name].sort((a,b)=>a-b);
  console.log(build.root,cycle&&name==='wake'?'wake-cycle':name,'median / p95 ms',...[.5,.95].map(f=>times[Math.floor(times.length*f)].toFixed(3)));
 }
}
