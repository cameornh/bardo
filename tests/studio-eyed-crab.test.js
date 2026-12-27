import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera,Ray} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {StimulusField} from '../src/asset-studio/coastal-ai.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {driveWalker,sampleStride} from '../src/asset-studio/ground-stride.js';
import {clubFrame} from '../src/asset-studio/sketch-fauna/eyed-crab.js';
import {shoreSketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {stepSketch} from '../src/asset-studio/sketch-fauna/behavior.js';
import {crabMolts,setCrabStage,growCrab} from '../src/asset-studio/crab-development.js';
import {hasChelae} from '../src/asset-studio/crab-form.js';
import {crabCast} from '../src/asset-studio/crab-cast.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {stepEscape} from '../src/asset-studio/island-shore/release-response.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';
import {focusShadowRadius,SHADOW_NEAR_RADIUS,SHADOW_MAP_SIZE} from '../src/asset-studio/coastal-shadows.js';

const id='eyed-crab',s=shoreSketchById.get(id);
const xyz=p=>new Vector3(p.x,p.y,p.z);
function shore(growth=1,friction=.74,seaLevel=-1){
 const land={height:()=>0,frictionAt:()=>friction};
 const a={id:1,speciesId:id,guild:s.guild,clubbed:s.clubbed,densityKgM3:s.densityKgM3,
  len:s.length,width:s.width*s.length,height:s.height*s.length,color:s.color,
  x:0,z:0,bedY:0,homeX:0,homeZ:0,phase:0,gait:0,yaw:0,visibility:1,emerged:true,fear:0,energy:1};
 setCrabStage(a,growth);
 a.y=.5*a.height*a.sizeScale;
 const ctx={land,seaLevel,time:0};
 driveWalker(a,0,ctx);
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,agents:[a]});
 return {a,ctx,sim};
}
const near=(v,w,e=1e-6)=>assert.ok(Math.abs(v-w)<e,v+' vs '+w);
function checkReach(a){
 const frame=clubFrame(a);
 assert.equal(a.stride.feet.length,6);
 const mean=frame.feet.reduce((u,f)=>u+f.l1+f.l2,0)/6;
 for(const arm of [a.stride.tail,a.stride.other]){
  assert.ok(arm.length*arm.nodes.length>=1.5*mean);
  assert.ok(arm.nodes[1].m>arm.nodes[0].m);
  const {root}=frame.paired(a,arm===a.stride.tail?-1:1);
  assert.ok(xyz(root).distanceTo(arm.nodes[1])>1.5*mean);
  assert.ok(arm.nodes.every(n=>n.y>=n.r-.0002));
 }
 assert.ok(!hasChelae(a));
}

test('each molt enlarges the same club arms and leaves the smaller empty sheaths',()=>{
 const {a,ctx}=shore(0),eco={airTempC:25,crabCuticle:{casts:[]}};
 const p=crabMolts[id];
 for(let i=0;i<=p.steps;i++){
  for(let j=0;j<20;j++)driveWalker(a,1/60,ctx);
  assert.equal(a.crabStage,i);
  checkReach(a);
  if(i===p.steps)break;
  const old=a.len*a.sizeScale;
  assert.equal(growCrab(a,1e3,{...eco,airTempC:8},ctx.land,-1),false);
  assert.equal(growCrab(a,24*p.days*p.ratio**i+8,eco,ctx.land,-1),true);
  assert.ok(a.energy<1&&a.len*a.sizeScale>old);
  assert.equal(eco.crabCuticle.casts.length,i+1);
  const cast=eco.crabCuticle.casts[i],rows=[];
  near(cast.len,old);
  crabCast(cast,0,rows);
  assert.ok(rows.every(q=>Number.isFinite(q.cx+q.cy+q.cz)));
  assert.equal(rows.filter(q=>q.cx>1.5*old).length,2);
  a.energy=1;
 }
 assert.equal(a.lifeStage,'adult');
});

test('planted feet drive sidesteps, articulated clubs lag a turn and settle at rest',()=>{
 for(const rate of [15,60]){
  for(const [grip,water] of [[.74,-1],[0,-1],[.74,.18]]){
   const {a,ctx}=shore(1,grip,water);
   const turn=Math.PI/2;
   let fixed=0;
   for(let j=0;j<rate;j++){
    const old=a.stride.feet.filter(f=>f.plant).map(f=>[f,xyz(f)]);
    driveWalker(a,1/rate,ctx,{heading:turn,speed:s.pace,facing:0});
    if(old.some(([f,p])=>f.plant&&p.distanceTo(f)<1e-5))fixed++;
   }
   assert.equal(a.stride.immersion,+(water>0));
   if(!grip){assert.ok(Math.abs(a.z)<.01);continue;}
   assert.ok(a.z>.07&&Math.abs(a.x)<.024&&fixed>rate/5);
   near(a.yaw,0,.21);
   let lag=0;
   for(let j=0;j<3*rate;j++){
    const before=a.yaw;
    driveWalker(a,1/rate,ctx,{heading:turn,speed:0});
    const pad=a.stride.tail.nodes[1];
    const angle=Math.atan2(pad.z-a.z,pad.x-a.x);
    if(j<.5*rate)lag=Math.max(lag,a.yaw-angle);
    assert.ok(Math.abs(a.yaw-before)<5/rate);
    near(sampleStride(a,.5).yaw,(a.yaw+before)*.5);
   }
   const pad=a.stride.tail.nodes[1];
   assert.ok(lag>a.yaw-Math.atan2(pad.z-a.z,pad.x-a.x)+.003);
   near(a.yaw,turn,.03);
   assert.equal(a.stride.contacts,6);
   near(a.stride.rate,0,.03);
   checkReach(a);
  }
 }
});

test('both round pupils track the player, switch to a visible small neighbor, and lose sight behind a wall',()=>{
 const {a,ctx,sim}=shore();
 const field=ctx.stimuli=Object.assign(new StimulusField(),{sharedDefence:true,land:ctx.land});
 const bodies=[];
 ctx.nearList=k=>k==='smallSilhouettes'?bodies:null;
 function step(n){
  for(let i=0;i<n;i++){
   field.time=ctx.time+=1/60;
   stepSketch(a,1/60,ctx);
  }
 }
 function look(sign){
  const lenses=collectFaunaEllipsoids(sim,a,80,[]).filter(e=>e.iris).map(e=>e.iris);
  assert.equal(lenses.length,2);
  for(const iris of lenses){
   assert.ok(iris.round&&iris.sclera);
   assert.ok(-sign*iris.side*(iris.f+.19)>.055,JSON.stringify(iris));
  }
  return lenses;
 }
 const wall={x:.18,y:.7,z:0,hx:.01,hy:.7,hz:2,id:43,friction:.7,handle:751,
  axes:[1,0,0,0,1,0,0,0,1],g:{box:[.01,.7,2]}};
 setBarriers(ctx.land,{version:1,parts:[wall]});
 field.setPlayer({x:1,y:1.62,z:.39},1/60);
 step(1);
 assert.ok(!a.attention);
 setBarriers(ctx.land,{version:2,parts:[]});
 step(24);
 assert.equal(a.attention.kind,'player');
 assert.ok(look(1).every(iris=>iris.h>.8));
 field.setPlayer({x:1,y:1.62,z:-.39},.5);
 step(32);
 look(-1);
 field.setPlayer(null,1/60);
 bodies.push({id:9,x:a.x+.31,y:a.y,z:a.z+.14,len:.14});
 step(50);
 assert.equal(a.attention.kind,'animal');
 assert.ok(look(1).every(iris=>iris.h<.25));
 bodies.length=0;
 step(140);
 assert.ok(!a.attention);
});

test('nearby skin joins run from every foot and pad to the shell and exclude the eyes at every detail',()=>{
 const {a,sim}=shore();
 const pose=JSON.stringify(a.stride);
 for(const scale of [1800,100,1800]){
  const rows=collectFaunaEllipsoids(sim,a,80,[]);
  const draw=reduceActors(rows,rows.map(()=>a),{x:1,y:1,z:0},scale,[],null,true,true);
  if(scale===1800){
   assert.equal(draw.length,30);
   assert.equal(draw.filter(e=>e.eye||e.iris).length,4);
   for(const e of draw){
    if(e===draw[0]||e.eye||e.iris)continue;
    assert.ok(e.mate&&e.mate===e.skinParent&&draw.indexOf(e.mate)<draw.indexOf(e));
    let p=e;
    while(p.mate)p=p.mate;
    assert.equal(p,draw[0]);
   }
  }
  assert.ok(draw.every(e=>!e.mate||!(e.eye||e.iris||e.mate.eye||e.mate.iris)));
  assert.equal(JSON.stringify(a.stride),pose);
 }
});

test('a close view resolves narrow foot shadows and returns to the full near cascade at beach scale',()=>{
 const camera=new PerspectiveCamera(48,1.3,.03,1e4),target=new Vector3();
 camera.position.z=.32;
 const radius=focusShadowRadius(camera,target);
 assert.ok(2*radius/SHADOW_MAP_SIZE<.002);
 camera.position.z=15;
 assert.equal(focusShadowRadius(camera,target),SHADOW_NEAR_RADIUS);
});

test('a hand can reach the distal club, carry the crab off the sand and release it into an escape',()=>{
 const {a,ctx,sim}=shore(.4);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=xyz(a.stride.tail.nodes[1]);
 const hit=fauna.pickGrab(new Ray(p.clone().add(new Vector3(0,1,0)),new Vector3(0,-1,0)),null,2);
 assert.equal(hit?.animal?.id,a.id);
 assert.ok(fauna.beginGrab(p,.003)&&a.carried);
 const grip={mass:animalMass(a)},release=struggle(grip,fauna.hand);
 for(let i=1;i<=14;i++){
  const force=new Vector3(60,9.81,0);
  grip.struggle(force,{velocity:new Vector3()},1/60);
  fauna.moveGrab(p.clone().add(new Vector3(.027*i,.024*i,0)));
  assert.ok(Number.isFinite(force.length()));
 }
 assert.ok(a.y>.25&&a.stride.tail.nodes[1].y>.2&&a.x>.27);
 release();
 fauna.endGrab();
 assert.ok(!a.carried&&a.fear>.5&&a.handMemory?.until>0&&a.releaseAlarm);
 const start=xyz(a);
 for(let i=1;i<=60;i++)stepEscape(a,1/30,{...ctx,time:i/30});
 assert.ok(Math.hypot(a.x-start.x,a.z-start.z)>.14);
 assert.ok(a.y<.05&&a.stride.contacts);
});

test('a grounded grazer can reach algae when flooded and pays from the local stock',()=>{
 for(const water of [-1,.08]){
  const {a,ctx}=shore(1,.74,water);
  Object.assign(a,{sectorKey:'gulf:2',satiation:0,feedTimer:0});
  const resources={benthicAlgae:.5,wrack:0};
  ctx.ecology={resources,foodAt:key=>resources[key],transfer(source,guild,amount,eff,food,sector){
   assert.equal(source,'benthicAlgae');
   assert.equal(guild,a.guild);
   assert.equal(sector,a.sectorKey);
   resources[source]-=amount;
   return 1;
  }};
  stepSketch(a,1/60,ctx);
  assert.equal(a.satiation>0,water>0);
  assert.equal(resources.benthicAlgae<.5,water>0);
 }
});

test('natural beach residents keep their size, attention and pose on restore and re-enter after travel',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true,naturalOrigins:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology:eco});
 const resident=(key='gulf:0')=>sim.agents.find(a=>a.speciesId===id&&a.sectorKey===key&&a.slot===0);
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(0,land,'bay');
 const a=resident(),other=resident('bay:0');
 assert.equal(a.lifeStage,'juvenile');
 assert.equal(other.lifeStage,'adult');
 assert.ok(other.width>.095&&other.width<.14);
 assert.notEqual(a.id,other.id);
 a.satiation=0;a.feedTimer=0;
 sim.stimuli.setPlayer({x:a.x+.7,z:a.z+.3,y:a.y+1.62},.05);
 for(let i=0;i<7;i++)sim.step(.05,land,null,null,eco);
 assert.equal(a.lastMeal,'wrack');
 assert.equal(a.attention.kind,'player');
 assert.ok(a.gazePitch>.65);
 const save=sim.populationSnapshot(),pose=JSON.stringify(a.stride);
 a.stride.tail.nodes[0].x+=1;
 sim.restorePopulation(JSON.parse(JSON.stringify(save)),land,eco);
 const b=resident();
 assert.equal(JSON.stringify(b.stride),pose);
 assert.equal(b.gazePitch,a.gazePitch);
 assert.equal(b.lastMeal,'wrack');
 assert.equal(b.attention.kind,'player');
 sim.ensureSectorsAround(...worldAtShore(land,1,1500),land);
 assert.ok(!resident());
 sim.time+=30;
 sim.ensureSectorsAround(...worldAtShore(land,1,0),land);
 const c=resident();
 assert.equal(c.sizeScale,b.sizeScale);
 assert.equal(c.stride.feet.length,6);
 assert.ok(c.stride.tail&&c.stride.other);
 assert.ok(Math.hypot(c.x-b.x,c.z-b.z)<s.pace*30);
});
