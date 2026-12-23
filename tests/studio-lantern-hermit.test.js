import assert from 'node:assert/strict';
import test from 'node:test';
import {PerspectiveCamera,Quaternion,Ray,Vector3} from 'three';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope,rayDistance} from '../src/asset-studio/wildlife-envelope.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {lantern,vacant,stepLantern,vacate} from '../src/asset-studio/lantern-hermit.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore,CoastalFaunaSim,collectFaunaEllipsoids,CoastalFaunaView,findVault,vaultSite} from '../src/asset-studio/coastal-fauna.js';
import {sweepChambers,vaultRows} from '../src/asset-studio/sketch-fauna/vault.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
const land=new Wetland(2187,{dayOfYear:150,solarHour:12,airTemperature:26},null,1,initialRunup);
const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
eco.reset(2187,land.climate);
Object.assign(sim,{ecology:eco,land,habitatTravel:true,smallBedWildlife:true,sketchWildlife:true,speciesCare:true});

const origin={x:0,z:0};
const adult=findVault(sim,land,lantern.id,origin);
const shell=findVault(sim,land,vacant.id,origin);
function example(spec=adult){
 const a=structuredClone(spec);
 Object.assign(a,{id:31,alive:true,phase:0,vx:0,vy:0,vz:0,x:0,y:.5*a.height,z:0,
  bedY:0,homeAlong:0,yaw:0,emerged:true,energy:.44,satiation:.43,sizeScale:1});
 const ctx={land:{height:()=>0},time:0,seaLevel:-.4,habitatTravel:true,stimuli:{},
  worldAtShoreFn:(_,d,line)=>[d,line],deaths:[],onDeath(b,cause){this.deaths.push([b.id,cause]);}};
 if(!a.sessile)driveWalker(a,0,ctx);
 const run=(ticks,animals=[])=>{
  while(ticks--){
   ctx.time+=.05;
   stepLantern(a,.05,ctx,{agents:animals,sectorRecords:[]});
  }
 };
 return {a,ctx,run};
}

test('offshore adults, rare dry berm shells, no growing giants or change to ordinary hermits',()=>{
 let shore=0,empty=0,offshore=0,between=0;
 for(let i=-2000;i<2000;i++){
  const a=vaultSite(land,i);
  if(!a)continue;
  assert.equal(a.lifeStage,'adult');
  assert.ok(a.height>=2.9&&a.height<3.25);
  assert.ok(a.vault.empty===a.sessile&&!a.hermit);
  assert.ok(a.vault.berm>=9&&a.vault.berm<=18);
  if(a.bedY>0){
   shore++;
   if(a.vault.empty){
    empty++;
    const start=new Vector3(a.x+5*Math.cos(a.yaw),a.bedY+1.62,a.z+5*Math.sin(a.yaw));
    assert.ok(sweepChambers([a],start,new Vector3(a.x,a.bedY+1.62,a.z),1.62,1.69,.118));
   }
  }else if(a.bedY< -5)offshore++;
  else between++;
 }
 assert.ok(shore>55&&shore<225);
 assert.ok(empty>1&&empty/shore<.16);
 assert.ok(offshore>40&&between>15);
 assert.deepEqual(findVault(sim,land,lantern.id,origin),adult);
 assert.equal(sim.agents.length,0);
});

test('a concealed migration uses planted feet and reverses at both ends of the route',()=>{
 const {a,ctx,run}=example();
 Object.assign(a.vault,{inbound:true,rest:0,berm:3,offshore:-4});
 ctx.seaLevel=2.5;
 run(80);
 assert.ok(a.x>.065&&a.x<.16&&a.stride.contacts);
 assert.equal(a.extension,0);
 assert.ok(a.stride.feet.some(f=>f.load>0));
 run(1600);
 assert.ok(a.vault.rest>0&&!a.vault.inbound&&a.x>1.9);
 const start=a.x;
 a.vault.rest=0;
 run(2300);
 assert.ok(a.x<start-1&&a.extension===0);
 run(3000);
 assert.ok(a.vault.rest>0&&a.vault.inbound);
});

test('tracking, planted turns, withdrawal at close range and no repeat charges at a resting player',()=>{
 const {a,ctx,run}=example();
 const p=ctx.stimuli.player={x:2,y:1.62,z:5};
 run(2);
 assert.ok(a.extension>0&&a.extension<.3&&a.yaw<.26);
 assert.ok(a.gazeYaw>0&&a.attention.kind==='player');
 const x=a.stride.tail.nodes.at(-1).x;
 run(20);
 assert.ok(a.yaw>.3&&a.extension>.7);
 assert.notEqual(a.stride.tail.nodes.at(-1).x,x);
 p.x=5;p.z=-1;
 run(6);
 assert.ok(a.gazeYaw<0);
 let closest=Infinity;
 for(let i=0;i<380;i++){
  const yaw=a.yaw;
  run(1);
  assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.15);
  closest=Math.min(closest,Math.hypot(a.x-p.x,a.z-p.z));
 }
 // The claw can close at this distance. Leave clearance for the
 // shell to swing down without enveloping the observer.
 assert.ok(closest<.84*a.len&&closest>.62*a.len);
 assert.ok(Math.hypot(a.x-p.x,a.z-p.z)>closest+.6);
 assert.ok(a.extension<.002&&a.vault.shy&&a.state==='withdrawn');
 assert.deepEqual(ctx.deaths,[]);
 p.x+=15;run(2);p.x-=15;run(5);
 assert.ok(a.extension>.2);
});

test('an approach from the rear sends the shell away from the observer',()=>{
 const {a,ctx,run}=example();
 const p=ctx.stimuli.player={x:-2,y:1.62,z:0};
 run(45);
 assert.ok(a.x>0&&a.vault.shy&&a.extension===0);
 assert.ok(Math.hypot(p.x-a.x,p.z-a.z)>2.3);
});

test('only an active offshore visit can be caught, and the school loses that animal once',()=>{
 const {a,ctx}=example();
 const ray={x:5,z:0,y:.23,homeX:5,homeZ:0,yaw:0,route:0,phase:0,rank:.1,visit:5,
  size:.54,schoolSize:3,visibility:1,presence:1,speciesId:'cownose-ray',foodSector:'gulf:0'};
 const group={visitors:[ray]},world={agents:[a],sectorRecords:[['gulf:0',group]]};
 const school={visits:6,mass:.08};
 ctx.ecology={migration:{'cownose-ray':school},drifters:{},energyFlow:{withdrawn:0,exported:0,captures:0}};
 ctx.seaLevel=4;
 const advance=()=>{ctx.time+=.05;stepLantern(a,.05,ctx,world);};
 for(let i=0;i<6;i++)advance();
 assert.equal(a.extension,0);
 ray.visit=6;
 for(let i=0;i<150;i++)advance();
 assert.equal(ray.consumedVisit,6);
 assert.ok(school.predation>0&&Math.abs(.08-school.mass-school.predation)<1e-12);
 assert.equal(ctx.ecology.energyFlow.exported,school.predation);
 stepVisitors([ray],.1,ctx);
 assert.equal(ray.presence,0);
 assert.equal(a.captures,1);
});

test('prey must be large enough, exposed and still in reach as the pincer closes',()=>{
 const {a,ctx,run}=example();
 const prey={id:92,x:5,z:.1,y:.19,yaw:0,len:.6,width:.16,height:.23,alive:true,emerged:true,sizeScale:.45};
 run(12,[prey]);assert.equal(a.extension,0);
 prey.sizeScale=1;
 setBarriers(ctx.land,{version:1,parts:[{x:2.5,y:.78,z:0,hx:.95,hy:.95,hz:.95,g:{radius:.95}}]});
 run(12,[prey]);assert.equal(a.extension,0);
 setBarriers(ctx.land,null);
 run(6,[prey]);
 assert.ok(a.extension>.3&&prey.alive&&a.x>0);
 for(let i=0;i<110&&!a.grip;i++)run(1,[prey]);
 assert.ok(a.grip>0&&prey.alive);
 prey.x=25;run(30,[prey]);
 assert.ok(prey.alive&&a.grip<.01);
 prey.x=6;
 run(180,[prey]);
 assert.deepEqual(ctx.deaths,[[92,'predation']]);
 assert.ok(a.energy>.44&&!prey.alive&&a.captures===1);
});

test('wall, legs and shell interior share a pose through detail changes and a grip',()=>{
 const {a,ctx,run}=example();
 const world=Object.assign(new CoastalFaunaSim(2187),{agents:[a],land:ctx.land,habitatTravel:true});
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
 run(6);
 const pose=structuredClone(a.stride);
 const counts=new Set();
 for(const d of [1,9,22,59]){
  const rows=collectFaunaEllipsoids(world,{x:d,y:1,z:0},68,[],null,null,1,600);
  assert.ok(rows.some(e=>e.etch)&&rows.every(p=>Number.isFinite(p.cx+p.cy+p.cz+p.thirdRatio)));
  counts.add(rows.length);
 }
 assert.equal(counts.size,4);
 assert.deepEqual(a.stride,pose);
 const p=new Vector3().fromArray(vaultRows(a.vault,1).find(row=>row.p[1]>.68).p).multiplyScalar(a.len);
 assert.equal(fauna.beginGrab(p,.03),1);
 const grip={mass:1},drop=struggle(grip,fauna.hand);
 grip.struggle(new Vector3(),{velocity:new Vector3()},1/60);
 fauna.moveGrab(p.add(new Vector3(.35,1.4,.18)));
 assert.ok(a.carried&&a.stride.held&&a.stride.feet.every(f=>!f.plant));
 const x=a.x,z=a.z;
 run(5);
 assert.ok(a.y>2.4&&x===a.x);
 drop();fauna.endGrab();
 assert.ok(a.releaseAlarm&&!a.carried);
 run(1);
 assert.equal(a.state,'falling');
 run(48);
 assert.ok(a.stride.contacts&&a.extension===0&&!a.stride.held);
 assert.ok(Math.hypot(a.x-x,a.z-z)>.03);
});

test('a resting or creeping crab is behind the wall from all sides, then shows through the raised lip',()=>{
 const {a,ctx,run}=example();
 const ray=new Ray(),L=a.len;
 function visible(){
  const parts=envelope(a,dimensions(a)),wall=parts.splice(0,vaultRows(a.vault,1).length);
  let count=0;
  assert.ok(parts.length>40);
  for(let i=0;i<12;i++)for(const h of [.06,1.62,7]){
   ray.origin.set(a.x+5*Math.cos(i*Math.PI/6),a.bedY+h,a.z+5*Math.sin(i*Math.PI/6));
   for(const limb of parts){
    ray.direction.subVectors(limb.center,ray.origin).normalize();
    const d=rayDistance(limb,ray);
    if(!wall.some(e=>rayDistance(e,ray)<d))count++;
   }
  }
  return count;
 }
 assert.equal(visible(),0);
 a.vault.rest=0;a.vault.inbound=true;
 ctx.land.height=(x,z)=>.024*x-.053*z;
 run(80);
 assert.ok(a.x>0&&a.extension===0);
 assert.equal(visible(),0);
 ctx.stimuli.player={x:a.x+1.38*L,y:1.62,z:a.z};
 run(26);
 assert.ok(visible()>200);
 run(260);
 assert.equal(visible(),0);
});

test('inspection sees the same shell and the same pigmentation after its occupant dies',()=>{
 const {a}=example();
 const hover=new WildlifeHover(),ray=new Ray(new Vector3(5,1.62,0),new Vector3(-1,0,0));
 const world=Object.assign(new CoastalFaunaSim(2187),{agents:[a],joinAnimals:true});
 function survey(){
  hover.reset();
  const rows=collectFaunaEllipsoids(world,ray.origin,68,[],null,hover.record,1,600);
  assert.equal(hover.pick(ray,rows)?.propLabel,'Giant hobbleshell');
  const wall=rows.filter(e=>e.surfaceName);
  assert.ok(wall.length>1000);
  return wall.map(e=>[e.cx,e.cy,e.cz,e.r,e.g,e.b]);
 }
 const before=survey();
 vacate(a);
 assert.deepEqual(survey(),before);
});

test('the mouth is underneath and the curled wall surrounds a standing observer at every heading',()=>{
 const {a}=example(shell);
 const blocked=(p,q)=>sweepChambers([a],p,q,1.62,1.69,.118);
 for(const yaw of [0,.91,-1.72]){
  a.yaw=yaw;
  const center=new Vector3(0,1.62,0);
  for(let i=0;i<16;i++){
   const q=i*Math.PI/8,at=r=>new Vector3(r*Math.cos(q),1.62,r*Math.sin(q));
   const wall=at(0);
   assert.ok(blocked(at(5),wall)&&wall.length()>2.3);
   assert.ok(!blocked(center,at(.48)));
   assert.ok(blocked(center,at(5)));
  }
  assert.ok(!blocked(new Vector3(0,-2.5,0),center));
  assert.ok(!blocked(center,new Vector3(0,-2.5,0)));
  const roof=new Vector3(0,5,0);
  assert.ok(blocked(center,roof)&&roof.y>2.43);
 }
 const occupied=example().a;
 assert.ok(sweepChambers([occupied],new Vector3(0,-2.5,0),new Vector3(0,1.62,0),1.62,1.69,.118));
});

test('a grip keeps the wall solid and rotates the opening in either hand',()=>{
 const {a}=example(shell);
 a.carried=true;
 const turn=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
 const hand=[{animal:a,turn}];
 // Probe the center of the lip with a short, round capsule.
 const hit=(active,parked)=>sweepChambers([a],new Vector3(5,a.y,0),new Vector3(0,a.y,0),.11,.23,.11,active,parked);
 assert.ok(hit());
 assert.ok(!hit(hand));
 assert.ok(!hit([],hand));
 turn.invert();
 assert.ok(hit([],hand));
});

test('an empty shell can be raised, walked under and set down over the player, or supported across a dig',()=>{
 const {a,ctx,run}=example(shell);
 const world=Object.assign(new CoastalFaunaSim(2187),{agents:[a],land:ctx.land,habitatTravel:true});
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
 const camera=new PerspectiveCamera(),p=camera.position;
 p.set(4.16,1.62,0);camera.lookAt(0,1.62,0);
 const walk=new StudioWalk({camera,controls:{target:new Vector3()},sand:ctx.land,garden:{fauna}});
 walk.enter();
 const advance=(frames,key)=>{while(frames--)walk.step(.05,new Set([key]));};
 advance(32,'KeyW');
 assert.ok(p.x>2);
 const point=new Vector3().fromArray(vaultRows(a.vault,1).find(row=>row.p[1]>.68).p).multiplyScalar(a.len);
 const lift=()=>{
  assert.equal(fauna.beginGrab(point,.04),1);
  assert.ok(fauna.hand[0].mass*9.81<1650);
  assert.equal(struggle({mass:fauna.hand[0].mass},fauna.hand),undefined);
  fauna.moveGrab(point.clone().add(new Vector3(0,2.65,0)));
 };
 lift();
 advance(Math.round(p.x/.13),'KeyW');
 assert.ok(Math.abs(p.x)<.08);
 fauna.endGrab();
 run(34);
 assert.ok(!a.releaseAlarm&&a.y===.5*a.height);
 advance(15,'KeyS');
 assert.ok(p.x>.4&&p.x<1.2);
 advance(Math.round(p.x/.13),'KeyW');
 lift();
 advance(32,'KeyS');
 assert.ok(p.x>3.9);
 fauna.endGrab();
 run(34);
 ctx.land.height=(x,z)=>Math.abs(z)<.39&&x>-.44?-2.3:0;
 run(22);
 assert.equal(a.bedY,0);
 const under=new Vector3(0,-.68,0);
 assert.ok(!sweepChambers([a],new Vector3(4,-.68,0),under,1.62,1.69,.118));
 assert.ok(!sweepChambers([a],under,new Vector3(0,1.62,0),1.62,1.69,.118));
 ctx.land.height=()=>-2.3;
 run(22);
 assert.equal(a.bedY,-2.3);
 assert.ok(a.y<0);
});

test('moving a shell across a sector boundary transfers ownership and leaves no copy at home',()=>{
 const world=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,sketchWildlife:true,smallBedWildlife:true,land});
 world.ensureSectorsAround(adult.x,adult.z,land);
 const residents=()=>world.agents.filter(a=>a.vault?.seed===adult.vault.seed);
 const a=residents()[0],source=a.sectorKey;
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
 const [f,h,s]=vaultRows(a.vault,1).find(row=>row.p[1]>.68).p;
 const c=Math.cos(a.yaw),t=Math.sin(a.yaw);
 const p=new Vector3(a.x+(f*c-s*t)*a.len,a.y+h*a.len-.5*a.height,a.z+(f*t+s*c)*a.len);
 assert.equal(fauna.beginGrab(p,.04),1);
 const [x,z]=worldAtShore(land,a.vault.berm,a.homeAlong+48);
 fauna.moveGrab(p.add(new Vector3(x-a.x,.3,z-a.z)));fauna.endGrab();
 assert.notEqual(a.sectorKey,source);
 world.ensureSectorsAround(shell.x,shell.z,land);
 assert.equal(residents().length,0);
 const row=world.archive.get(a.sectorKey).rows.find(r=>r[17]?.vault?.seed===a.vault.seed);
 assert.ok(row&&!row[24]);
 world.ensureSectorsAround(x,z,land);
 assert.equal(residents().length,1);
 assert.ok(Math.hypot(residents()[0].x-x,residents()[0].z-z)<1e-6);
});

test('natural transects, active checkpoint, sector eviction and loss of an occupant preserve the same house',()=>{
 sim.ensureSectorsAround(adult.x,adult.z,land);
 const subject=()=>sim.agents.find(b=>b.vault?.seed===adult.vault.seed);
 const a=subject(),id=a.vault.seed;
 assert.equal(smallWildlifeView(sim,land,lantern.id,a).subject,a);
 const sea={seaLevel:0,height:()=>0};
 const p={x:a.x+4,y:a.bedY+1.62,z:a.z};
 sim.stimuli.setPlayer(p,.06);
 for(let i=0;i<6;i++)sim.step(.06,land,null,sea,eco);
 assert.ok(a.extension>.2);
 const json=x=>JSON.parse(JSON.stringify(x));
 const pose=json(a.stride);
 sim.restorePopulation(json(sim.populationSnapshot()),land,eco);
 assert.deepEqual(json(subject().stride),pose);
 assert.equal(subject().extension,a.extension);
 sim.ensureSectorsAround(shell.x,shell.z,land);
 assert.ok(!subject());
 assert.ok(smallWildlifeView(sim,land,vacant.id,shell).subject.sessile);
 sim.ensureSectorsAround(adult.x,adult.z,land);
 assert.equal(subject().vault.seed,id);
 assert.equal(subject().x,a.x);
 subject().alive=false;
 sim.step(.06,land,null,sea,eco);
 assert.equal(subject().speciesId,vacant.id);
 sim.restorePopulation(json(sim.populationSnapshot()),land,eco);
 assert.ok(subject().vault.empty&&subject().sessile&&!subject().stride);
 assert.equal(sim.agents.filter(v=>v.vault?.seed===id).length,1);
});
