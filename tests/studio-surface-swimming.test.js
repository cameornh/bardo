import test from 'node:test';
import assert from 'node:assert/strict';
import {immersion,swimColumn,verticalRadius} from '../src/asset-studio/island-shore/surface-swimming.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {schoolPass,response} from '../tools/asset-studio/school-pass.mjs';
import {StimulusField,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {baitTransferError,startBaitfish} from '../src/asset-studio/coastal-baitfish.js';

const fish=(y=-.1)=>({speciesId:'baitfish',guild:'baitfish',id:2,x:0,y,z:0,yaw:0,len:.064,height:.015,width:.011,vx:.3,vy:0,vz:0,speed:.3,bedY:-1,band:'bay',rank:.6,phase:1,alive:true});
const context=(hunter=null)=>{
 const land={height:()=>-1,shoreDistance:()=>-9};
 const stimuli=new StimulusField();stimuli.land=land;
 return {habitatTravel:true,land,stimuli,seaLevel:0,waterHeightAtFn:()=>0,
 time:0,predatorsSea:hunter?[hunter]:[],resolveThreat:id=>id===hunter?.id?hunter:null};
};
const tick=(a,ctx,dt=1/60)=>{ctx.time+=dt;ctx.stimuli.step(dt);updateAgentAI(a,dt,ctx)};

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
test('displaced volume depends on pose and size, with no swimming force above the waterline',()=>{
 const a=fish();
 const r=verticalRadius(a);
 close(immersion(r,0,r),0);
 close(immersion(0,0,r),.5);
 close(immersion(-r,0,r),1);
 close(immersion(r*.5,0,r),5/32);
 a.pitch=Math.PI/2;
 close(verticalRadius(a),a.len/2);
 a.sizeScale=.6;
 close(verticalRadius(a),.3*a.len);
 a.y=.3;a.vy=.8;
 const {wetTime}=swimColumn(a,.2,-2,0,-1,2,12,-1);
 close(wetTime,0);
 close(a.y,.3+.8*.2-.5*9.81*.2**2);
 close(a.vy,.8-9.81*.2);
 const submerged=fish(-.7);
 swimColumn(submerged,.2,-2,0,-.7,0,4);
 close(submerged.y,-.7);
 close(submerged.vy,0);
});

function intercept(hz,y,hunterY){
 const a=fish(y),hunter={id:3,x:-.12,y:hunterY,z:0,len:.42,width:.09,vx:0,vz:0};
 const ctx=context(hunter);
 let peak=y,clear=0,returns=0,moving=false,highAlarm=false;
 for(let i=0;i<5*hz;i++){
  if(i===hz/3){ctx.predatorsSea=[];ctx.resolveThreat=()=>null;}
  const up=a.y>0;
  tick(a,ctx,1/hz);
  if(a.releaseAlarm)highAlarm=true;
  peak=Math.max(peak,a.y);
  if(a.y>verticalRadius(a))clear++;
  if(up&&a.y<=0){returns++;moving=a.vy<0;}
  assert.ok(a.y>a.bedY);
 }
 assert.equal(a.state,'schooling');
 assert.ok(a.y+verticalRadius(a)<0);
 return {peak,clear,returns,moving,highAlarm};
}

test('upward escapes can clear the water and carry speed back in, even during a strong alarm',t=>{
 const runs=[30,60,120].map(hz=>intercept(hz,-.30,-.58));
 for(const r of runs){
  assert.ok(r.highAlarm&&r.clear&&r.moving);
  assert.equal(r.returns,1);
 }
 assert.ok(Math.abs(runs[0].peak-runs[2].peak)<.02);
 t.diagnostic('Peak heights in metres at 30, 60 and 120 Hz '+runs.map(r=>r.peak.toFixed(4)).join(', '));
 assert.equal(intercept(60,-.3,-.05).clear,0);
 assert.equal(intercept(60,-.85,-.98).clear,0);
});

test('midair restores retain horizontal momentum, pitch, the active stroke and subsequent re-entry',()=>{
 const a=fish(-.3),hunter={id:3,x:-.12,y:-.58,z:0,len:.42,width:.09,vx:0,vz:0};
 const ctx=context(hunter);
 for(let i=0;i<40&&a.y<verticalRadius(a);i++)tick(a,ctx);
 assert.ok(a.y>verticalRadius(a)&&a.releaseAlarm);
 const saved=JSON.parse(JSON.stringify(checkpointPose(a)));
 const b=restoreCheckpointPose({},Object.assign(fish(),{energy:a.energy,satiation:a.satiation,
  lifeStage:a.lifeStage,growth:a.growth,sizeScale:a.sizeScale}),saved);
 assert.ok(b.fishSpine.shape instanceof Float64Array);
 const phase=saved.fishSpine.swimPhase;
 const second=context(hunter);
 second.time=second.stimuli.time=ctx.time;
 const {vx,vz,yaw}=a;
 for(let i=0;i<35;i++){
  tick(a,ctx);tick(b,second);
  if(!i){close(a.vx,vx);close(a.vz,vz);close(a.yaw,yaw);}
  for(const k of ['x','y','z','vx','vy','vz','pitch','yaw'])close(a[k],b[k]);
  close(a.fishSpine.swimPhase,b.fishSpine.swimPhase);
 }
 close(saved.fishSpine.swimPhase,phase);
 assert.ok(a.y<0);
});

test('matched passes from below and above give different surface crossings and schools reunite',()=>{
 for(const seed of [733,3191,842,4253]){
  const options={surface:true};
  const quiet=schoolPass(seed,null,options);
  const below=schoolPass(seed,0,options),above=schoolPass(seed,0,{...options,hunterY:-.1});
  const result=response(quiet,below);
  assert.equal(quiet.breaches,0);
  assert.ok(below.breaches>above.breaches&&below.breaches<below.size);
  assert.equal(below.stillOut,0);
  assert.equal(result.finalAlarm,0);
  assert.equal(result.finalGroups,1);
 }
});

test('a fish above the local waterline takes no drifting eggs until it returns',()=>{
 const ecology=new CoastalEcologySim({naturalOrigins:true});
 ecology.baitfishBudget=startBaitfish(ecology,1,.01,{early:.01,late:.01});
 const ctx=Object.assign(context(),{ecology,elapsedHours:.01,waterHeightAtFn:()=>-.1});
 const a=Object.assign(fish(-.05),{foodSector:'gulf:0',satiation:.3,lifeStage:'adult'});
 const eaten=()=>ecology.baitfishBudget.young.eggPredation;
 tick(a,ctx);
 close(eaten(),0);
 for(let i=0;i<40;i++)tick(a,ctx);
 assert.ok(a.y<-.1&&eaten()>0);
 close(baitTransferError(ecology),0);
 close(ecology.baitfishBalance().fish,0);
});

test('an active population save keeps a breaching swimmer and its articulated pose',()=>{
 const seed=733,land=new Wetland(seed),eco=new CoastalEcologySim({naturalOrigins:true});
 const sim=Object.assign(new CoastalFaunaSim(seed),{habitatTravel:true,land,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(v=>v.speciesId==='baitfish');
 Object.assign(a,{y:.05,vy:.12,pitch:-.36,escapeY:.65,cStartTimer:.06});
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(saved,land,eco);
 const b=sim.agents.find(v=>v.speciesId===a.speciesId&&v.slot===a.slot);
 for(const k of ['y','vy','pitch','escapeY','cStartTimer'])close(a[k],b[k]);
 assert.deepEqual(b.fishSpine,a.fishSpine);
});
