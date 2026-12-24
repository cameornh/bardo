import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {startWorm,wormPlans} from '../src/asset-studio/vermiform.js';
import {stepAxial} from '../src/asset-studio/axial-motion.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {notice} from '../src/asset-studio/animal-attention.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {sampleSpine,spinePose} from '../src/asset-studio/serpentine.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';

const ids=Object.keys(wormPlans);
const centre=nodes=>nodes.reduce((v,q)=>v.addScaledVector(q,q.m),new Vector3())
 .divideScalar(nodes.reduce((sum,q)=>sum+q.m,0));
const strain=b=>Math.max(...b.nodes.slice(1).map((q,i)=>
 Math.abs(1-new Vector3().copy(q).distanceTo(b.nodes[i])/(q.span??b.length))));

function bench(id,{mu=.74,wet=id!=='pink-thread',lift=0,current=0,rate=30}={}){
 const spec=bedById.get(id)??{span:.026,height:.26,speed:.016};
 const len=spec.span;
 const a={speciesId:id,x:0,y:lift+.5*spec.height*len,z:0,yaw:0,
  width:(spec.width??spec.height)*len,height:spec.height*len,len,sizeScale:1};
 const ctx={time:0,land:{height:()=>0,frictionAt:()=>mu},physics:{animalLoads:[]},
  seaLevel:wet?2:-2,sea:{flow:()=>({x:current,z:0})}};
 startWorm(a,ctx.land);
 const b=a.spine.body,n=b.nodes,start=centre(n);
 let maxError=0;
 function move(seconds,heading=0,effort=1){
  for(let i=0;i<Math.round(seconds*rate);i++){
   ctx.time+=1/rate;
   stepAxial(a,1/rate,ctx,{heading,speed:effort*spec.speed});
   maxError=Math.max(maxError,strain(b));
  }
  return centre(n).sub(start).divideScalar(len);
 }
 return {a,b,n,ctx,move,error:()=>maxError};
}

test('work needs grip or water, travel and turns converge at different wildlife tick rates',()=>{
 for(const id of ids){
  const slow=bench(id,{rate:15}),fast=bench(id,{rate:60});
  const u=slow.move(4),v=fast.move(4);
  assert.ok(u.x>.36&&u.distanceTo(v)<.035,id);
  assert.ok(slow.error()<.025&&fast.error()<.025,id);
  const dry=bench(id,{mu:0,wet:false});
  const slip=dry.move(4);
  assert.ok(Math.hypot(slip.x,slip.z)<1e-6,id);
  assert.ok(bench(id).move(2,0,-1).x<-.13,id);
  for(const sign of [-1,1]){
   const w=bench(id);
   w.move(1.4);
   const body=w.a.spine.course,turn=sign*Math.PI/2;
   w.move(1/30,turn);
   assert.ok(Math.abs(w.a.spine.course-body)<.3,id);
   const end=w.move(4.57,turn);
   assert.ok(sign*end.z>.15&&sign*w.a.spine.course>.6,id);
   w.move(.8,turn,0);
   const stop=centre(w.n);
   w.move(.5,turn,0);
   assert.ok(stop.distanceTo(centre(w.n))<.035*w.a.len,id);
  }
 }
});

test('a contraction changes the cross section at conserved segment volume and mass',()=>{
 const {move,n,b}=bench('pink-thread');
 const mass=n.map(p=>p.m);
 let min=1,max=1;
 for(let i=0;i<24;i++){
  move(1/30);
  for(const q of n.slice(1)){
   min=Math.min(min,q.span/b.length);max=Math.max(max,q.span/b.length);
   assert.ok(Math.abs(q.r*q.r*q.span/(q.rest*q.rest*b.length)-1)<1e-10);
  }
 }
 assert.deepEqual(n.map(p=>p.m),mass);
 assert.ok(min<.78&&max>1.22);
});

test('suspended bodies follow reversing flow and active lateral strokes move through still water',()=>{
 for(const id of ids){
  for(const sign of [1,-1]){
   const w=bench(id,{wet:true,lift:1,current:sign*.08});
   assert.ok(w.move(.7,0,0).x*sign*w.a.len>.038,id);
   assert.ok(!w.a.contacts);
  }
  if(wormPlans[id].stroke||wormPlans[id].prolegs){
   const w=bench(id,{wet:true,lift:1}),rest=bench(id,{wet:true,lift:1});
   assert.ok(w.move(1).x>.09&&Math.abs(rest.move(1,0,0).x)<.01,id);
  }
 }
});

test('a change of focus bends the sensing end before the trunk, including on slippery ground',()=>{
 for(const id of ids){
  const {a,n,ctx,move}=bench(id,{mu:0,wet:false});
  move(.5,0,0);
  const tangent=()=>Math.atan2(n[0].z-n[1].z,n[0].x-n[1].x);
  for(const sign of [1,-1]){
   const before=a.spine.course;
   notice(a,'food','prey',.04,a.y,.12*sign,1,ctx.time,.65);
   move(.3,0,0);
   assert.ok(sign*tangent()>.13&&sign*a.gazeYaw>0,id);
   assert.ok(Math.abs(a.spine.course-before)<.12,id);
   move(1.2,0,0);
   assert.equal(a.attention,null);
  }
 }
});

function beam(x,z,hx,hz){
 return {x,y:0,z,hx,hy:.1,hz,id:43,handle:711,axes:[1,0,0,0,1,0,0,0,1],g:{box:[hx,.1,hz]}};
}
test('a blocked midsection loads a narrow gap and a clear passage allows travel',()=>{
 const w=bench('pink-thread'),{a,n,ctx,move}=w;
 const r=Math.max(...n.map(q=>q.r)),gap=r*1.15;
 const parts=[-1,1].map(sign=>beam(0,sign*(gap+.01),.004,.01));
 setBarriers(ctx.land,{version:1,parts});
 move(2);
 assert.ok(ctx.physics.animalLoads.length);
 assert.ok(n.every(q=>Math.abs(q.x)>.004||Math.abs(q.z)<gap));
 assert.ok(ctx.physics.animalLoads.some(q=>q.id===43&&Math.abs(q.impulse.z)>1e-10));
 const wall=a.len*2;
 setBarriers(ctx.land,{version:2,parts:[beam(wall+.003,0,.003,.22)]});
 move(4);
 assert.ok(n.every(q=>q.x<=wall+.0001));
 setBarriers(ctx.land,{version:3,parts:[]});
 move(3);
 assert.ok(a.x>wall);
});

function beach(){
 const land=new Wetland(2187,{},null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,sketchWildlife:true,ecology:eco,joinAnimals:true});
 const wind={speed:2,x:1,z:1};
 sim.spawnSector(0,land,'gulf');
 const worms=()=>sim.agents.filter(a=>a.worm);
 const tick=(dt=.05)=>sim.step(dt,land,wind,null,eco);
 return {land,sim,eco,wind,tick,worms};
}
const poses=sim=>sim.agents.filter(a=>a.worm).map(a=>[a.speciesId,a.x,a.y,a.z,a.yaw,
 a.spine.body.phase,...a.spine.joints,...a.spine.elevations,...a.spine.radii]).sort();
function checkPose(a){
 const s=a.spine,q=s.body.nodes[s.root];
 assert.deepEqual([a.x,a.y,a.z],[q.x,q.y,q.z],a.speciesId);
 assert.ok(s.joints.every(Number.isFinite)&&s.elevations.every(Number.isFinite));
}

test('the real hand loads the selected segment, even for a rapid lift, and the released body keeps its bend',()=>{
 const {sim,tick,worms}=beach();
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.deepEqual(worms().map(a=>a.speciesId).sort(),[...ids].sort());
 sim.agents=worms();
 for(const a of worms()){
  const b=a.spine.body,mid=a.spine.root,id=a.speciesId;
  const p=new Vector3().copy(b.nodes[mid]);
  assert.equal(fauna.beginGrab(p,.00035),1,id);
  assert.equal(b.pin.i,mid,id);
  const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
  const before=a.y;
  p.y+=.27;
  let reaction=0,peak=0;
  for(let i=0;i<38;i++){
   grip.struggle(new Vector3(0,9.81,0),{position:p,velocity:new Vector3()},1/60);
   fauna.moveGrab(p);tick(1/60);
   reaction+=Math.abs(b.pin.fy);peak=Math.max(peak,strain(b));
  }
  assert.ok(peak<.055,id+' peak stretch '+peak);
  assert.ok(a.carried&&reaction>0&&Math.abs(a.y-p.y)<.01*a.len,id);
  const bend=structuredClone(a.spine.joints);
  release();fauna.endGrab();
  assert.deepEqual(a.spine.joints,bend);
  assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried&&!b.pin,id);
  for(let i=0;i<20;i++)tick(1/30);
  assert.ok(a.y<p.y&&a.y>=before-a.len&&a.fear>.1,id);
  checkPose(a);
 }
});

test('a ribbon worm must reach its prey with its head and have an unobstructed strike',()=>{
 const {sim,eco}=beach();
 const {a,ctx,n}=bench('ribbon-worm');
 const prey=sim.agents.find(p=>p.speciesId==='sand-amphipod');
 Object.assign(a,{sectorKey:'gulf:0',fear:0,satiation:.1,feedTimer:0,phase:0,gait:0,stateTimer:.4});
 Object.assign(ctx,{ecology:eco,nearList:()=>[prey]});
 const loc=q=>Object.assign(prey,{x:q.x,y:q.y,z:q.z,refuge:null,carried:false});
 const sample=()=>stepBedAnimal(a,1/120,ctx);
 const stock=eco.resources.sandAmphipods;
 loc(n.at(-1));sample();
 assert.ok(a.attention?.id===prey.id&&prey.alive);
 loc(n[0]);prey.x+=.003;
 setBarriers(ctx.land,{version:1,parts:[beam(n[0].x+.0015,n[0].z,.0002,.03)]});
 sample();
 assert.ok(prey.alive);
 assert.equal(eco.resources.sandAmphipods,stock);
 setBarriers(ctx.land,{version:2,parts:[]});
 loc(n[0]);sample();
 assert.equal(prey.alive,false);
 const after=eco.resources.sandAmphipods;
 assert.ok(after<stock);
 a.feedTimer=0;sample();
 assert.equal(eco.resources.sandAmphipods,after);
});

test('the same solved links feed drawing, collision, worker ticks and active saves',()=>{
 const {land,sim,eco,wind,tick,worms}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const before=poses(sim);
 for(let i=0;i<6;i++){
  eco.advanceRealSeconds(.05,land.climate,wind);
  tick();worker.step({...input,dt:.05,tick:i+1});
 }
 const solved=poses(sim);
 assert.notDeepEqual(solved,before);
 assert.deepEqual(solved,poses(worker.root.sim));
 for(const a of worms()){
  checkPose(a);
  const id=a.speciesId,view=smallWildlifeView(sim,land,id,a);
  if(a.bedAnimal)assert.equal(view?.subject,a,id);
  const sample=sampleSpine(a,.5);
  for(const [i,q] of a.spine.body.nodes.entries()){
   const [x,y,z,r]=spinePose(sample,i,land);
   const p=a.spine.previous;
   assert.ok(Math.hypot(x-(q.x+p.joints[2*i])*.5,y-(q.y+p.elevations[i])*.5,
    z-(q.z+p.joints[2*i+1])*.5)<1e-8&&r>0,id);
  }
  const draw=pixels=>{
   let count=0;
   collectFaunaEllipsoids(sim,new Vector3(a.x,a.y+a.len*2,a.z),3,[],null,(owner,i,j)=>{
    if(owner===a)count=j-i;
   },1,pixels);
   return count;
  };
  assert.ok(draw(1600)>draw(8),id);
 }
 assert.deepEqual(poses(sim),solved);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(poses(sim),solved);
 tick();
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(poses(sim),solved);
});

test('eviction releases link state, return rebuilds locally, legacy and current censuses stay distinct',()=>{
 const {land,sim,eco,tick,worms}=beach();
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const sector=save.active[0][1];
 sector.bedResidents=3;
 sector.rows=sector.rows.filter(row=>row[0]!=='swale-larvae');
 for(const row of sector.rows)if(ids.includes(row[0])&&row[24])delete row[24].spine;
 sim.restorePopulation(save,land,eco);
 assert.deepEqual(worms().map(a=>a.speciesId).sort(),[...ids].sort());
 worms().forEach(checkPose);
 const {x,z}=worms().find(a=>a.speciesId==='swale-larvae');
 const [u,v]=worldAtShore(land,-12,864);
 sim.ensureSectorsAround(u,v,land);
 const archive=sim.archive.get('gulf:0');
 for(const row of archive.rows)if(ids.includes(row[0]))assert.ok(!row[24]?.spine);
 sim.time+=.6;
 sim.ensureSectorsAround(x,z,land);
 const local=()=>worms().filter(a=>a.sectorKey==='gulf:0');
 assert.deepEqual(local().map(a=>a.speciesId).sort(),[...ids].sort());
 local().forEach(checkPose);
 const larva=local().find(a=>a.speciesId==='swale-larvae');
 assert.ok(Math.hypot(larva.x-x,larva.z-z)<.02&&larva.y<0);
 tick();
 larva.alive=false;
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 assert.ok(!local().some(a=>a.speciesId==='swale-larvae'));
});

test('a stranded worm used to advance at the same speed with no purchase',()=>{
 function advance(id,rig,mu){
  const {a,ctx}=bench(id,{mu,wet:false});
  if(!rig){
   // The retained snapshot uses the old point controller.
   delete a.worm;delete a.axial;delete a.spine;
  }
  Object.assign(a,{bearing:0,phase:0,gait:0,satiation:1,fear:0,feedTimer:0,stateTimer:6,energy:1});
  const x=()=>rig?centre(a.spine.body.nodes).x:a.x;
  const start=x();
  for(let i=0;i<120;i++){
   ctx.time=(i+1)/30;
   stepBedAnimal(a,1/30,ctx);
  }
  return x()-start;
 }
 for(const id of ['ribbon-worm','clam-worm']){
  const prior=advance(id,false,.74);
  assert.ok(prior>.006);
  assert.equal(advance(id,false,0),prior);
  assert.ok(advance(id,true,.74)>.002);
  assert.ok(Math.abs(advance(id,true,0))<1e-8);
 }
});
