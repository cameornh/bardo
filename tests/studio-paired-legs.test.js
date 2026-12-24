import test from 'node:test';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import assert from 'node:assert/strict';
import {initPair,driveWalker,sampleStride} from '../src/asset-studio/ground-stride.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {stepSketch} from '../src/asset-studio/sketch-fauna/behavior.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {drawSketch} from '../src/asset-studio/sketch-fauna/forms.js';
import {skipperPose,worldPoint} from '../src/asset-studio/sketch-fauna/posture.js';
import {notice} from '../src/asset-studio/animal-attention.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {moveGatheredStones} from '../src/asset-studio/sketch-fauna/shingle.js';
import {collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {startEscape,stepEscape} from '../src/asset-studio/island-shore/release-response.js';

const shell='hobbleshell',skipper='violet-lookout';
const flat=()=>({time:0,land:{height:()=>0},seaLevel:-1});
function resident(speciesId,c,extra={}){
 const spec=sketchById.get(speciesId),len=spec.length,height=spec.height*len;
 const a={speciesId,id:1,len,height,width:spec.width*len,sizeScale:1,emerged:true,alive:true,
  x:0,y:.5*height,z:0,yaw:0,homeX:1,homeZ:0,phase:0,gait:0,bedY:0,speed:0,satiation:1,
  shellForm:0,shellSeed:2189,burstTime:0,fear:0,...extra};
 initPair(a,c.land);
 return a;
}
const tick=(a,c,order,dt=1/60)=>{
 c.time+=dt;
 driveWalker(a,dt,c,order);
};
const walk={heading:0,speed:.20};
const stop={heading:0,speed:0};
const box=(x=0)=>({id:4,handle:8,x,y:.005,z:0,hx:.28,hy:.005,hz:.2,friction:.83,
 axes:[1,0,0,0,1,0,0,0,1],g:{box:[.28,.005,.2]}});
const delta=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);

test('alternating push-offs require support, a free leg and enough force for the load',()=>{
 for(const hz of [40,80]){
  const ctx=flat(),a=resident(shell,ctx),heavy=resident(shell,ctx,{densityKgM3:6000});
  const pushes=[];
  let peak=0,heavyPeak=0,roll=0;
  for(let i=0;i<hz*1.2;i++){
   const action={heading:0,speed:.14,bound:true};
   tick(a,ctx,action,1/hz);
   tick(heavy,ctx,action,1/hz);
   const load=a.stride.feet.map(f=>f.load);
   if(Math.max(...load)>a.stride.mass*12)pushes.push(load[0]>load[1]?-1:1);
   roll=Math.max(roll,Math.abs(a.shellRoll));
   peak=Math.max(peak,a.hopHeight);heavyPeak=Math.max(heavyPeak,heavy.hopHeight);
  }
  const sequence=pushes.filter((side,i)=>!i||side!==pushes[i-1]);
  assert.deepEqual(sequence.slice(0,4),[-1,1,-1,1]);
  // The overloaded animal can brace on both feet and partially rise.
  // One foot alone cannot impart the impulse for the same bound.
  assert.ok(roll>.12&&peak>.025&&heavyPeak<.25*peak);
  assert.ok(a.x>.08);
  for(let i=0;i<hz;i++)tick(a,ctx,stop,1/hz);
  assert.ok(a.retracted&&!a.footExtension&&a.hopHeight<1e-6&&!a.speed);
  const before=a.y;
  ctx.land.height=()=>-.35;
  tick(a,ctx,walk,1/hz);
  assert.equal(a.stride.contacts,0);
  assert.ok(a.y<before&&a.y>before-.01);
 }
});

test('turning and takeoff use real traction, including the reaction on a movable perch',()=>{
 for(const id of [skipper,shell]){
  const dry=flat(),ice=flat(),walker=resident(id,dry),slipping=resident(id,ice);
  ice.land.frictionAt=()=>0;
  const order={heading:1,speed:.1};
  let planted=false,stepped=false;
  for(let i=0;i<35;i++){
   const f=walker.stride.feet[0],prev={...f};
   tick(walker,dry,order);tick(slipping,ice,order);
   if(f.load>0&&delta(f,prev)<1e-7)planted=true;
   if(f.swing>0)stepped=true;
  }
  assert.ok(planted&&stepped&&walker.yaw>.7&&walker.z>.01);
  assert.ok(slipping.stride.feet.some(f=>f.slip>0));
  assert.equal(slipping.yaw,0);
  assert.equal(slipping.x,0);
 }
 const c=flat(),a=resident(skipper,c),loads=[];
 c.physics={animalLoads:loads};
 a.y+=.01;initPair(a,c.land);
 setBarriers(c.land,{version:1,parts:[box()]});
 tick(a,c,stop);
 setBarriers(c.land,{version:2,parts:[box(.002)]});
 tick(a,c,stop);
 assert.ok(a.vx>0&&a.stride.feet.every(f=>f.anchor?.handle===8));
 const m=a.stride.mass,vx=a.vx,vy=a.vy;
 loads.length=0;
 tick(a,c,{...walk,jump:{x:.2,y:0,z:0}});
 const impulse=axis=>loads.reduce((t,p)=>t+p.impulse[axis],0);
 assert.ok(a.jumping&&a.vy>.3&&a.vx>vx);
 assert.ok(Math.abs(impulse('x')+m*(a.vx-vx))<1e-8);
 assert.ok(Math.abs(impulse('y')+m*(a.vy-vy+9.81/60))<1e-8);
 setBarriers(c.land,null);
 const before=a.vx;
 tick(a,c,{speed:.4,heading:Math.PI});
 assert.equal(a.vx,before);
 assert.equal(a.stride.contacts,0);
});

test('a jump over deep water keeps its momentum and a glancing strike pushes the wall',()=>{
 const c=flat(),a=resident(skipper,c),loads=[];
 c.physics={animalLoads:loads};
 tick(a,c,{...walk,jump:{x:.17,y:0,z:.08}});
 const p={x:a.vx,z:a.vz};
 assert.ok(p.x>0&&p.z>0);
 c.land.height=()=>-2;
 tick(a,c,walk);
 assert.deepEqual({x:a.vx,z:a.vz},p);
 const barrier={...box(a.x+.16*a.len+.012),hx:.01,hy:.4,g:{box:[.01,.4,.2]}};
 setBarriers(c.land,{version:1,parts:[barrier]});
 loads.length=0;
 tick(a,c,walk);
 assert.ok(Math.abs(a.vx)<1e-8&&a.vz===p.z);
 assert.ok(Math.abs(loads.reduce((sum,l)=>sum+l.impulse.x,0)-p.x*a.stride.mass)<1e-8);
});

test('the eyes change aim while perched and a missing branch cannot kick the skipper into the air',()=>{
 const ctx=flat(),perch={material:'driftwood',read:()=>({x:0,y:.19,z:0,height:()=>.19})};
 const a=resident(skipper,ctx,{onPerch:true,perch,restYaw:0});
 a.y+=.19;initPair(a,ctx.land);
 ctx.stimuli={player:{x:0,y:1.6,z:4}};
 notice(a,'player','player',0,1.6,4,.98,0);
 const eye=()=>worldPoint(a,skipperPose(a).eye(1));
 const old=eye();
 for(let i=1;i<=2;i++){ctx.time=i/60;stepSketch(a,1/60,ctx,false);}
 assert.equal(a.yaw,0);
 assert.ok(a.gazeYaw>0&&eye().z>old.z);
 notice(a,'food','prey',1,0,-3,1.4,ctx.time);
 for(let i=0;i<11;i++)tick(a,ctx,stop);
 assert.ok(a.gazeYaw<0&&eye().z<old.z);
 perch.read=()=>null;
 ctx.stimuli.player.x=0;ctx.stimuli.player.z=1;ctx.time+=.025;
 stepSketch(a,.025,ctx,false);
 assert.ok(!a.onPerch&&a.vy<0&&a.stride.contacts===0);
 assert.ok(Math.abs(a.x)+Math.abs(a.z)<1e-6);
});

test('a skipper must lower its snout to collect a mite on the ground',()=>{
 const c=flat(),a=resident(skipper,c,{satiation:.12,feedTimer:0});
 const p={x:.42*a.len,y:.007,z:0,len:.029,width:.026,sizeScale:1,guild:'petalMites',emerged:true,visibility:1,alive:true};
 c.ecology={resources:{}};
 c.nearList=key=>key==='sketchPrey'?[p]:[];
 const attempt=()=>{
  c.time+=1/60;
  stepSketch(a,1/60,c,false,()=>{p.alive=false;return true;});
 };
 attempt();
 assert.ok(p.alive);
 for(let i=0;i<40&&p.alive;i++)attempt();
 assert.ok(!p.alive&&a.stride.stoop>.8&&a.lastMeal===p.guild);
});

function lift(mass,shift){
 const ctx=flat(),a=resident(skipper,ctx);
 const f={x:.57*a.len,z:0,baseH:0,id:2,grain:{stone:'pebble-lime',length:.026,thickness:.016,
  relativeDensity:2.4,ux:1,uz:0},mass:.08};
 f.stoneId=f.x+','+f.z;
 a.perch={read:()=>({x:-.25,y:.14,z:0})};
 a.pebbleSite={x:.33,z:0,key:'test',finds:[f]};
 a.fetchIndex=0;a.dropX=.24;a.dropZ=.01;a.gatherUntil=20;
 const sea={seaLevel:-1,height:()=>-1,flow:()=>({x:0,z:0})};
 const stones=new RollingStones(sea,ctx.land.height,0,0);
 const rock=stones.track(f,'test');
 rock.invMass=1/mass;
 const sim={agents:[a],sketchWildlife:true};
 let peak=0,reach=0,bent=0,closed=0,loaded=0;
 for(let i=0;i<78;i++){
  ctx.sea={stones:RollingStones.fromSnapshot(stones.snapshot())};
  ctx.time+=1/60;
  stepSketch(a,1/60,ctx,false);
  if(a.haulId&&!rock.skipper)shift?.(rock);
  moveGatheredStones(sim,stones);
  if(a.probe){
   bent=Math.max(bent,a.probe.bow);closed=Math.max(closed,a.probe.curl);
   if(a.stride.tip)reach=Math.max(reach,a.stride.tip.x);
  }
  if(a.haulId)loaded=Math.max(loaded,a.stride.feet.reduce((sum,f)=>sum+f.load,0));
  peak=Math.max(peak,rock.lift);
 }
 return {a,rock,peak,bent,closed,loaded,reach,stones,sim};
}
test('an identical bow can lift a pebble or fail, and a dropped pebble retains its position and velocity',()=>{
 const light=lift(.04),heavy=lift(.55);
 for(const r of [light,heavy])assert.ok(r.bent>.99&&r.closed>.95&&r.reach>.053);
 assert.ok(light.a.haulId&&light.peak>.035&&light.loaded>light.a.stride.mass*9.81);
 assert.equal(heavy.peak,0);
 assert.ok(!heavy.a.haulId&&!heavy.rock.skipper);
 const {a,rock,stones,sim}=light;
 const {px,pz,vx,vy}=rock;
 assert.ok(px!==a.dropX&&rock.lift>0);
 a.carried=true;moveGatheredStones(sim,stones);
 assert.ok(!rock.skipper&&rock.dropped);
 assert.deepEqual([rock.px,rock.pz,rock.vx,rock.vy],[px,pz,vx,vy]);
});

test('a late worker grasp cannot pull a displaced stone back to the tip',()=>{
 for(const key of ['px','lift']){
  let displaced;
  const r=lift(.04,s=>{s[key]+=.035;displaced=s[key];});
  assert.ok(displaced>0&&!r.a.haulId&&!r.rock.skipper);
  assert.equal(r.rock[key],displaced);
 }
});

test('a mid-turn grab, carry, release and restore share the interpolated joints at both detail settings',()=>{
 for(const id of [shell,skipper]){
  const c=flat(),a=resident(id,c);
  for(let j=0;j<16;j++)tick(a,c,{heading:1.2,speed:.12});
  const p=sampleStride(a,.5),f=p.stride.feet[0];
  const prior=structuredClone(a.stride);
  for(const high of [true,false]){
   const points=[];
   drawSketch(p,p.len,1,high,high,[],()=>{},(_,x,y,z,u,v,w)=>points.push({x:u,y:v,z:w}));
   assert.ok(points.some(q=>delta(q,f)<1e-7));
  }
  assert.deepEqual(a.stride,prior);
  const hand=[],sim={agents:[a],land:c.land,sectorRecords:new Map(),poseLag:.5};
  Object.assign(a,{prevSimX:prior.previous.x,prevSimY:prior.previous.y,prevSimZ:prior.previous.z});
  collectHand(sim,f,.002,hand);
  assert.ok(hand[0]?.animal===a&&a.carried);
  a.x+=.4;a.y+=.18;
  tick(a,c,walk);
  assert.equal(a.stride.contacts,0);
  assert.ok(a.stride.feet.every(q=>!q.plant&&!q.anchor&&delta(q,a)<a.len));
  a.carried=false;
  startEscape(a,0,{x:a.x-.5,y:a.y,z:a.z},1,'hand',c.time);
  const checkpoint=checkpointPose(a);
  const b=resident(id,c);
  restoreCheckpointPose(sim,b,checkpoint);
  const from=a.x;
  for(let i=0;i<40;i++){
   c.time+=1/60;
   for(const animal of [a,b])stepEscape(animal,1/60,c);
  }
  assert.ok(a.x>from+.01&&a.fear>0);
  assert.deepEqual(a.stride,b.stride);
  assert.ok(checkpoint.stride.held&&checkpoint.stride!==b.stride);
 }
});

test('a worker and local beach retain the same planted feet and trunk after publication and reload',()=>{
 const land=new Wetland(2187),wind={speed:2,x:1,z:1};
 const eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
 eco.reset(land.seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{sketchWildlife:true,habitatTravel:true,ecology:eco});
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{tiles:new Map(),view:{spectralOptics:true,islandShore:true}});
 sim.assignSupport=(...args)=>props.assignSupport(...args);
 sim.spawnSector(0,land,'gulf');
 const poses=s=>s.agents.filter(a=>a.stride?.biped).map(a=>[a.speciesId,a.stride.rhythm,a.x,a.y,a.z,a.yaw,a.stride.rate,a.stride.lean,
  ...a.stride.feet.flatMap(f=>[f.plant,f.x,f.y,f.z,f.kx,f.ky,f.kz,f.load])]).sort();
 const before=poses(sim);
 for(const id of [skipper,shell])assert.ok(before.some(p=>p[0]===id));
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,z:0}}},{},wind);
 for(let tick=1;tick<=6;tick++){
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
  worker.step({...input,dt:.05,tick});
 }
 const active=poses(sim);
 assert.notDeepEqual(active,before);
 assert.deepEqual(poses(worker.root.sim),active);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 assert.deepEqual(poses(sim),active);
 // A population reload allocates fresh runtime handles. Motion should
 // continue from the original cadence as well as the same contacts.
 eco.advanceRealSeconds(.05,land.climate,wind);
 sim.step(.05,land,wind,null,eco);
 worker.step({...input,dt:.05,tick:7});
 assert.deepEqual(poses(sim),poses(worker.root.sim));
});
