import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {updateAgentAI,initAgentDrives} from '../src/asset-studio/coastal-ai.js';
import {incubate,takeEggs} from '../src/asset-studio/horseshoe-life.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {drawSpawn,probeSpawn} from '../src/asset-studio/shore-probes.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';

function flat(){
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 const land=new Wetland(2187);
 eco.reset(2187,land.climate);
 eco.waterTempC=25;
 land.climate.solarHour=10;
 const mass=1.65e-6,key='bay:0';
 const life=eco.benthicBrood;
 eco.resources.horseshoeCrabs-=mass;
 life.embryos+=mass;
 const nest={x:.5,y:-.105,z:0,mass,key,exposure:0,heat:0};
 life.clutches.push(nest);
 const sim=new CoastalFaunaSim(2187);
 const bank=Object.create(land);bank.height=()=>0;
 const ctx={land:bank,ecology:eco,seaLevel:.01,windSpd:0,windX:0,windZ:0,alongWorldFn:()=>0,
  sea:{height:()=>ctx.seaLevel},time:0,waterHeightAtFn:s=>s.height(),worldAtShoreFn:()=>[1,0]};
 eco.tide={astroTideM:.01,waveRunupM:.03};
 incubate(sim,ctx,.5);
 return {ctx,sim,eco,life,nest,land:bank};
}
const balance=eco=>assert.ok(Math.abs(eco.marineBalance())<1e-10);
const wet=24*23;
function bird(speciesId='sanderling'){
 const a={speciesId,guild:speciesId==='sanderling'?'shorebirds':'wilsonsPlovers',x:0,y:.08,z:0,yaw:1.4,
  homeX:0,homeZ:0,bedY:0,id:3,sectorKey:'bay:0',len:.19,width:.05,height:.055,phase:.13,castBias:1,
  vx:0,vz:0,alive:true,airborne:false,visibility:1,sizeScale:1,age:24000,maxAge:80000};
 initAgentDrives(a,()=>.5);
 Object.assign(a,{fear:0,satiation:.21,energy:.5,fatigue:0});
 return a;
}

test('survival varies with sediment, oxygen, immersion and drying at equal investment',()=>{
 const high=flat(),dry=flat(),chilled=flat(),anoxic=flat(),buried=flat();
 const count=high.nest.patches.length;
 dry.ctx.seaLevel=-.25;
 dry.land.height=()=>-.2;
 chilled.eco.waterTempC=9;
 anoxic.eco.foodAt=()=>.01;
 buried.land.height=()=>.5;
 for(const f of [high,dry,chilled,anoxic,buried]){
  incubate(f.sim,f.ctx,wet);
  balance(f.eco);
  assert.equal(f.life.hatched+f.life.failed+f.nest.patches.length,count);
 }
 assert.ok(high.life.hatched>1);
 assert.equal(dry.life.failed,count);
 assert.equal(chilled.life.hatched,0);
 assert.ok(chilled.nest.patches.length>0);
 assert.equal(anoxic.life.hatched,0);assert.equal(buried.life.hatched,0);
 assert.ok(anoxic.life.failed>chilled.life.failed);
 chilled.eco.waterTempC=25;incubate(chilled.sim,chilled.ctx,wet);
 assert.ok(chilled.life.hatched>0);
});

test('changing swash uncovers shallow patches, and a restored cohort keeps its tolerances',()=>{
 const calm=flat(),surf=flat();
 surf.eco.tide.waveRunupM=.33;
 for(const f of [calm,surf])for(let i=0;i<120;i++)incubate(f.sim,f.ctx,.5);
 const visible=f=>f.nest.patches.filter(p=>p.y>=0).length;
 assert.ok(visible(surf)>visible(calm));
 const copy=flat();
 copy.eco.restore(JSON.parse(JSON.stringify(surf.eco.snapshot())));
 for(const f of [copy,surf]){
  incubate(f.sim,f.ctx,wet);
  balance(f.eco);
 }
 assert.deepEqual(copy.eco.benthicBrood,surf.life);
});

test('a render triangle can displace the visible bed without exposing buried eggs',()=>{
 const {land,life,ctx,sim}=flat();
 const rows=[],display={height:()=>-.18};
 const draw=()=>drawSpawn(life,land,null,10,rows,(out,x,y,z)=>{out.push({x,y,z});},display);
 draw();
 assert.equal(rows.length,0);
 land.height=()=>-.17;ctx.seaLevel=-.164;
 incubate(sim,ctx,.5);
 draw();
 assert.ok(rows.length>0&&rows.every(p=>Math.abs(p.y-display.height())<.002));
});

for(const id of ['sanderling','wilsons-plover'])test(id+' approaches a scatter, touches it with the bill and changes recruitment',()=>{
 const {eco,sim,ctx,life,nest,land}=flat(),intact=flat();
 const a=bird(id);
 const draw=()=>{
  const rows=[];
  drawSpawn(life,land,null,10,rows,(out,x,y,z)=>{out.push({x,y,z});});
  return rows;
 };
 assert.equal(draw().length,0);
 assert.ok(!probeSpawn(a,.05,ctx));
 // Erode the same pit and keep it in the shallows for both comparisons.
 for(const f of [intact,{land,ctx,sim}]){
  f.land.height=()=>-.17;f.ctx.seaLevel=-.164;
  incubate(f.sim,f.ctx,.5);
 }
 a.y-=.17;
 const before=draw(),total=life.embryos,positions=nest.patches.slice();
 assert.ok(before.length>0);
 assert.ok(!probeSpawn({...a,carried:true},.03,ctx));
 assert.ok(!probeSpawn({...a,satiation:1},.03,ctx));
 assert.ok(!probeSpawn({...a,airborne:true},.03,ctx));
 setBarriers(land,{version:1,parts:[{x:.23,y:-.12,z:0,hx:.014,hy:.25,hz:.3,
  axes:[1,0,0,0,1,0,0,0,1],g:{box:[.014,.25,.3]}}]});
 assert.ok(!probeSpawn(a,.03,ctx));
 setBarriers(land,null);
 for(let i=0;i<130&&!life.eaten;i++){
  ctx.time+=1/30;
  updateAgentAI(a,1/30,ctx);
  if(!i)assert.equal(a.attention?.id,'spawn');
 }
 assert.equal(life.eaten,1,JSON.stringify([a.x,a.z,a.stateLabel,a.yaw,a.bipedRig?.neckPitch]));
 const patch=positions.find(p=>!nest.patches.includes(p)),tip=billLandmarks(a).tip;
 assert.ok(Math.hypot(tip.x-patch.x,tip.y-patch.y,tip.z-patch.z)<.012);
 assert.ok(a.satiation>.21&&a.x>.25&&a.captures===1);
 assert.ok(life.embryos<total&&draw().length<before.length);
 assert.equal(takeEggs(eco,nest,patch),0);
 balance(eco);
 for(const f of [intact,{sim,ctx,eco}]){
  incubate(f.sim,f.ctx,wet);
  balance(f.eco);
 }
 assert.equal(life.hatched+1,intact.life.hatched);
});

test('a retreating tide leaves food above or below a foraging bird’s feet',()=>{
 for(const id of ['sanderling','wilsons-plover'])for(const slope of [-.12,.12])for(const dt of [1/15,1/30]){
  const {land,ctx,life,sim}=flat(),a=bird(id);
  a.height=a.len*(id==='sanderling'?.36:.31);
  land.height=x=>-.18+(x-.5)*slope;
  ctx.seaLevel=-.26;
  incubate(sim,ctx,.5);
  a.y+=land.height(a.x);
  const before=life.clutches[0].patches.slice();
  for(let i=0;i<140&&!life.eaten;i++){
   ctx.time+=dt;
   updateAgentAI(a,dt,ctx);
  }
  assert.equal(life.eaten,1,id+' on '+slope);
  const p=before.find(p=>!life.clutches[0].patches.includes(p));
  const {tip,radius}=billLandmarks(a);
  assert.ok(Math.abs(tip.y-p.y)<.5*radius+.0015);
  // Check actual vertical reach relative to the chosen patch. A thick
  // bill can contact the eggs before its centre reaches their height.
  const drop=(p.y-a.bedY)*Math.sign(slope);
  assert.ok(drop>.005);
  assert.ok((tip.y-a.bedY)*Math.sign(slope)>drop*.5);
 }
});
