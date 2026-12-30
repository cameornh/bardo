import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {swaleById,maidencaneRates} from '../src/asset-studio/salt-marsh.js';
import {recruitStolons} from '../src/asset-studio/drift-seed.js';
import {backswimmerSites,stepBackswimmers} from '../src/asset-studio/backswimmer.js';
import {surfaceSupply,skimEmergence,advanceSurfaceHunt} from '../src/asset-studio/swale-emergence.js';
import {backswimmerPose,row} from '../src/asset-studio/backswimmer-body.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';

const plant=swaleById.get('maidencane');
const json=a=>JSON.parse(JSON.stringify(a));
const close=(x,y=0,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const spread=v=>Math.sqrt(mean(v.map(x=>x*x))-mean(v)**2);
const seed=2187,key='gulf:0';
const soil={salinity:.09,waterTable:.21,elevation:.085,moisture:.98,slope:.07,sandMobility:.02,duneCover:1};
const pond={height:()=>-.29,environment:()=>soil,shoreDistance:()=>87,climate:{seaLevelOffset:0}};
function ecology(){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed);
 return e;
}
const sample=(n=20)=>Array.from({length:n},(_,i)=>({x:2*i+1,z:3}));
function opening(n=8,changes={}){
 const env={land:pond,seaLevel:0,bioHours:0,time:0,ecology:ecology(),...changes};
 const sites=backswimmerSites(sample(n),randomSequence(33),key);
 stepBackswimmers(sites,0,env);
 return {env,sites,a:sites.find(v=>v.present)};
}

test('vacant pond visits retain their water height across a restored survey',()=>{
 const {env,sites}=opening(9,{land:{...pond,environment:()=>({...soil,salinity:.47})},seaLevel:.16});
 assert.ok(sites.every(a=>!a.present&&Number.isFinite(a.y)&&a.y===a.surface));
 const restored=json(sites);
 for(const a of restored)delete a.y;
 stepBackswimmers(restored,0,env);
 assert.deepEqual(restored,sites);
});

test('fresh, saturated sand supports maidencane with a history of root growth and loss',t=>{
 for(const change of [{waterTable:.65},{waterTable:-.1},{salinity:.18},{burial:.23},{moisture:.64},{sandMobility:1}]){
  const r=maidencaneRates({...soil,...change});
  close(r.fit);close(r.arrival);
 }
 const rng=randomSequence(498);
 for(const salinity of [.04,.15]){
  const e={...soil,salinity},land={...pond,environment:()=>e},n=6000;
  const {arrival,loss,fit}=maidencaneRates(e);
  const parents=[],running=[];
  let daughters=0;
  for(let i=0;i<n/20;i++){
   const crowns=[];
   recruitStolons(land,i,0,1000,crowns,0,rng,plant);
   for(const c of crowns){
    if(!c.parent){parents.push(c);continue;}
    const mother=crowns.find(p=>p.id===c.parent);
    assert.equal(c.origin,'rhizome');
    close((mother.years-c.years)*(.42+.86*fit),Math.hypot(c.x-mother.x,c.z-mother.z),1e-8);
    daughters++;
   }
  }
  // Independent alternating empty/occupied intervals on a sparse bank.
  for(let i=0;i<n;i++){
   let now=0;
   while((now-=Math.log1p(-rng())/arrival)<60){
    const birth=now;
    if((now-=Math.log1p(-rng())/loss)>60)running.push(60-birth);
   }
  }
  const age=parents.map(p=>p.years);
  close(age.length/n,running.length/n,.03);
  close(mean(age),mean(running),.17);
  close(spread(age),spread(running),.22);
  assert.ok(daughters>0);
  const mature=parents.filter(p=>p.years>1),young=parents.filter(p=>p.years<.2);
  assert.ok(mean(mature.map(p=>p.size))>1.6*mean(young.map(p=>p.size)));
  t.diagnostic(JSON.stringify({salinity,daughters,occupied:[age.length,running.length],mean:[mean(age),mean(running)],spread:[spread(age),spread(running)]}));
 }
});

test('live stands preserve saved indices, seasonal seeds, stem attachments and the full wind sample',()=>{
 const beach=exampleWorlds.find(t=>t.id==='wetland'),lib=beach.create(null,seed,{live:true});
 const assets=reedFamily(lib,true),asset=assets.find(a=>a.speciesId===plant.id);
 assert.ok(instancedReed(asset));
 const tail=assets.slice(assets.indexOf(asset)-3,assets.indexOf(asset)+1);
 assert.deepEqual(tail.map(a=>a.speciesId),['southern-cattail','seaside-spurge','beach-evening-primrose','maidencane']);
 assert.ok(assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 assert.ok(!reedFamily(beach.create(null,seed),true).some(a=>a.speciesId===plant.id));
 const palette=new Map(lib.materials.map(m=>[m.id,m]));
 let heads=0;
 for(const stem of asset.parts){
  for(const m of stem.marks)assert.ok(supportedMark(stem,m,palette),m.id);
  const marks=seasonalMarks(plant.id,stem);
  const blades=marks.filter(m=>m.id.startsWith('blade-'));
  assert.ok(blades.length>=6);
  for(let i=1;i<blades.length;i++){
   const [x,y,z]=blades[i].root,[u,v,w]=blades[i-1].root;
   assert.ok(x*u+z*w<0&&y>v);
  }
  const tip=marks.find(m=>m.id==='panicle-0');
  if(!tip)continue;
  const ripe=marks.find(m=>m.id==='fruit-season-'+tip.id);
  assert.deepEqual(ripe.root,tip.root);
  assert.ok(growthOnDay(plantWindow(plant.id,tip.id),168)>0);
  assert.ok(growthOnDay(plantWindow(plant.id,ripe.id),294)>0);
  heads++;
 }
 assert.ok(heads&&heads<asset.parts.length);
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(assets,land.transectViewpoints().swale.target,plant.id).target;
 const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE),crowns=land.crowns(tx,tz,assets);
 const grass=crowns.filter(p=>p.speciesId===plant.id);
 assert.ok(grass.length>0&&grass.every(p=>p.years>0&&maidencaneRates(land.environment(p.x,p.z)).fit>0));
 assert.deepEqual(crowns.filter(p=>p.speciesId!==plant.id),land.crowns(tx,tz,assets.map(a=>a===asset?null:a)));
 assert.deepEqual(land.crowns(tx,tz,assets),crowns);
});

test('paired strokes conserve momentum, respond to unequal sweeps and coast when stopped',()=>{
 const {a,env}=opening();
 const run=(turn,drive=1,depth=.08)=>{
  const bug=json(a);
  Object.assign(bug,{yaw:0,vx:0,vy:0,vz:0,y:-depth});
  Object.assign(bug.oars,{phase:0,drive,turn,incline:-.68,spin:0});
  const exchange=new WaterExchange(env,1);
  const start=bug.x,mass=animalMass(bug);
  for(let i=0;i<60;i++)row(bug,1/60,{...env,exchange},drive,turn,-.68);
  const momentum=axis=>Array.from(exchange.cells.values()).reduce((p,c)=>p+c[axis],0);
  close(mass*bug.vx+momentum('jx'),0,1e-14);
  close(mass*bug.vz+momentum('jz'),0,1e-14);
  close(mass*(bug.vy+9.81)+momentum('jy'),0,1e-14);
  return {x:bug.x-start,y:bug.y,z:bug.z-a.z,yaw:bug.yaw,bug};
 };
 const straight=run(0),port=run(-.52),starboard=run(.52),rest=run(0,0);
 assert.ok(straight.x>.025&&straight.y<-.10&&rest.y>-.07);
 close(straight.z);close(straight.yaw);
 assert.ok(port.yaw<-.6&&starboard.yaw>.6);
 close(port.z,-starboard.z,1e-6);
 close(port.x,starboard.x,1e-6);
 const b=straight.bug,initial=b.vx;
 for(let i=0;i<90;i++)row(b,1/60,env,0,0,0);
 assert.ok(Math.abs(b.vx)<.002&&initial>.003);
 for(let i=0;i<120;i++)row(b,1/60,{...env,flow:{x:-.065}},0,0,0);
 close(b.vx,-.065,.002);
 const dry=run(1,1,-6);
 close(dry.x);close(dry.z);close(dry.yaw);
});

test('trapped air provides lift, a dry landing stops propulsion and the tail must vent to renew air',()=>{
 const {a,env}=opening();
 function immersed(capacity){
  const b=json(a);
  Object.assign(b,{y:-.087,vx:0,vy:0,vz:0});
  Object.assign(b.oars,{drive:0,air:.31,spin:0,capacity});
  for(let i=0;i<60;i++)row(b,1/60,env,0,0,0);
  return b;
 }
 const floating=immersed(.061),sinking=immersed(0);
 assert.ok(floating.y>-.08&&sinking.y<-.09);
 assert.ok(floating.oars.air<.31);
 for(let i=0;i<420;i++)row(floating,1/60,env,0,0,0);
 assert.ok(floating.y>-.004&&floating.y<0&&floating.oars.air>.9);
 const dry={...env,land:{...pond,height:()=>.01}};
 for(let i=0;i<30;i++)row(floating,1/60,dry,1,1,-1);
 assert.ok(floating.y>.01);
 close(floating.speed,0,1e-5);
});

test('emergence is shared with water striders only in reach of submerged grasping legs',()=>{
 const {a}=opening();
 for(const [salinity,depth,hours,hungry] of [[.08,.026,.004,true],[.38,.026,.004,false],[.08,.16,.004,false],
  [.08,-.04,.004,false],[.08,.026,0,false]]){
  const b=json(a),e=ecology(),land={...pond,environment:()=>({...soil,salinity})};
  const before=e.resources.swaleLarvae;
  Object.assign(b,{y:-depth,hazard:0,x:1,z:1});
  b.oars.hold=0;
  stepBackswimmers([b],1/60,{land,seaLevel:0,time:1/60,bioHours:0,ecology:e,elapsedHours:hours});
  if(!hungry){
   assert.equal(e.resources.swaleLarvae,before);
   assert.ok(!e.origins.surfaceHunt);
   continue;
  }
  const meal=e.origins.surfaceHunt;
  assert.ok(meal.observed>0&&b.oars.hold>0&&b.attention.kind==='food');
  close(before-e.resources.swaleLarvae,meal.recycled+meal.exported);
  close(skimEmergence(e,b.foodSector));
  const unseen=ecology();
  advanceSurfaceHunt(e,.1);advanceSurfaceHunt(unseen,.1);
  close(e.resources.swaleLarvae,unseen.resources.swaleLarvae,1e-8);
 }
 const e=ecology();
 e.resources.swaleLarvae=0;
 assert.equal(surfaceSupply(e,key),0);
 assert.ok(!opening(12,{ecology:e}).a);
 assert.ok(!opening(12,{land:{...pond,height:()=>-.012}}).a);
 assert.ok(!opening(12,{land:{...pond,environment:()=>({...soil,salinity:.47})}}).a);
});

test('staggered visits agree with a running census at the same phase, including air and dive depth',t=>{
 function summary(sites){
  const live=sites.filter(b=>b.present);
  const depths=live.map(b=>b.surface-b.y),air=live.map(b=>b.oars.air);
  return [mean(depths),spread(depths),mean(air),spread(air),
   mean(air.map((x,i)=>(x-mean(air))*(depths[i]-mean(depths))))/spread(air)/spread(depths),
   mean(live.map(b=>b.speed)),spread(live.map(b=>b.speed))];
 }
 const n=64,{env,sites}=opening(n),start=json(sites);
 assert.ok(!env.ecology.origins.surfaceHunt);
 const dt=1/30;
 // Keep the same reservoir boundaries, but integrate each visit live
 // across a complete turnover of even the longest survey interval.
 for(let i=1;i<=810;i++){
  env.time=i*dt;env.bioHours=env.time*ecologyHoursPerSecond;
  stepBackswimmers(sites,dt,env);
 }
 const {sites:fresh,env:now}=opening(n,{time:env.time,bioHours:env.bioHours});
 assert.ok(!now.ecology.origins.surfaceHunt&&env.ecology.origins.surfaceHunt.observed>0);
 assert.ok(sites.every((b,i)=>b.id!==start[i].id&&b.id===fresh[i].id&&b.present===fresh[i].present));
 const running=summary(sites),generated=summary(fresh);
 t.diagnostic(JSON.stringify({running,generated}));
 assert.ok(generated[1]>.009&&generated[3]>.1&&generated[6]>.01);
 for(const [i,value] of running.entries())close(value,generated[i],1e-6);
 for(const [i,a] of fresh.entries())if(a.present){
  const b=sites[i];
  close(a.x,b.x,1e-6);close(a.z,b.z,1e-6);close(a.y,b.y,1e-6);
  close(a.oars.air,b.oars.air,1e-6);
 }
 const poses=json(fresh);
 stepBackswimmers(fresh,0,now);
 assert.deepEqual(json(fresh),poses);
});

test('a live hind oar can be held and released without snapping, and gaze leads the turn',()=>{
 const {a,env}=opening();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land:pond,ecology:env.ecology,sectorRecords:new Map([[key,{backswimmers:[a]}]])});
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const seat=smallWildlifeView(sim,pond,a.kind,a),before=json(a);
 assert.equal(seat.subject,a);
 const near=collectFaunaEllipsoids(sim,new Vector3(...seat.position),68,[],null,null,1,820);
 const far=collectFaunaEllipsoids(sim,new Vector3(a.x,4,a.z),68,[],null,null,1,820);
 assert.ok(near.length>far.length&&far.length>0);
 assert.ok(near.every(m=>['insect-chitin','fauna-eye-gloss'].includes(m.materialId)));
 const parts=envelope(a,dimensions(a),pond);
 assert.equal(parts.length,far.length);
 assert.deepEqual(json(a),before);
 const tip=new Vector3(...backswimmerPose(a).legs[2].tip);
 assert.ok(tip.distanceTo(new Vector3(a.x,a.y,a.z))>.8*a.size);
 assert.equal(fauna.beginGrab(tip,.00045),1);
 assert.equal(smallWildlifeView(sim,pond,a.kind,a),null);
 const grip={mass:animalMass(a)},release=struggle(grip,fauna.hand);
 const goal=tip.clone().add(new Vector3(.12,.091,0)),dt=1/60;
 for(let i=0;i<20;i++){
  grip.struggle(new Vector3(60,9.81,0),{velocity:new Vector3()},dt);
  fauna.moveGrab(goal,new Vector3(.028,0,0));
  stepBackswimmers([a],dt,env);
 }
 assert.ok(a.carried&&a.oars.phase!==before.oars.phase&&a.y>.025);
 const {x,y,yaw}=a;
 release();fauna.endGrab();
 assert.ok(!a.carried&&a.handMemory&&a.releaseAlarm);
 close(a.yaw,yaw);
 const tick=i=>stepBackswimmers([a],dt,{...env,time:i*dt});
 tick(1);
 close(a.vx,.028);
 assert.ok(a.y<y);
 for(let i=2;i<=150;i++)tick(i);
 assert.ok(a.y<0&&a.y>a.bed+.01&&Math.hypot(a.x-x,a.z-before.z)>.01);
 const {yaw:prior,gazeYaw:gaze}=a;
 const player={x:a.x+.06*Math.sin(a.yaw),y:a.y+.05,z:a.z-.06*Math.cos(a.yaw)};
 for(let i=151;i<=155;i++)stepBackswimmers([a],dt,{...env,time:i*dt,stimuli:{player,time:i*dt,land:pond}});
 assert.ok(a.releaseAlarm&&a.attention.kind==='player');
 assert.ok(Math.abs(a.yaw-prior)<1&&Math.abs(a.gazeYaw-gaze)>.01);
});

test('a submerged strike transfers the pebble impulse to the swimming body',()=>{
 const {a}=opening();
 a.y=-.075;
 const sim={agents:[],sectorRecords:new Map([[key,{backswimmers:[a]}]])};
 const props={view:{garden:{fauna:{sim}}},land:pond};
 const sea={height:()=>0,flow:()=>({x:0,z:0}),seaLevel:0};
 const dt=.03,stone={px:a.x-.12,pz:a.z,lift:.1,floor:a.y-.106,radius:.006,thickness:.012,
  vx:9,vy:0,vz:0,invMass:500};
 const m=animalMass(a),momentum=v=>m*a[v]+stone[v]/stone.invMass;
 const axes=['vx','vy','vz'],initial=axes.map(momentum);
 const t=animalContacts(props,sea,dt).sweep(stone,dt);
 assert.ok(t>0&&stone.vx<9&&a.vx>0&&!a.recoil);
 axes.forEach((v,i)=>close(momentum(v),initial[i]));
});

function island(){
 const land=new Wetland(seed,undefined,null,1,initialRunup),eco=ecology();
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 return {land,sim,eco};
}
const survey=(sim,k=key)=>sim.sectorRecords.get(k).backswimmers;
test('seed 2187 keeps strokes on travel and restore, a carry across the island never duplicates a visitor',()=>{
 const {land,sim,eco}=island();
 const before=json(survey(sim));
 assert.ok(before.some(b=>b.present&&b.y<b.surface&&b.y>b.bed));
 sim.restorePopulation(json(sim.populationSnapshot()),land,eco);
 assert.deepEqual(json(survey(sim)),before);
 const rec={hour:sim.bioHours,backswimmers:json(survey(sim))};
 archiveSites(rec,land,0,sim.time);
 const saved=json(rec),stock=eco.resources.swaleLarvae;
 function revisit(seconds){
  const time=sim.time+seconds,sites=returnSites({...sim,time},land,key,rec,'backswimmers',0);
  stepBackswimmers(sites,0,{land,ecology:eco,time,bioHours:sim.bioHours,seaLevel:0});
  return json(sites);
 }
 assert.deepEqual(revisit(0),before);
 const next=revisit(2),i=before.findIndex(a=>a.present);
 assert.equal(next[i].id,before[i].id);
 assert.notEqual(next[i].oars.phase,before[i].oars.phase);
 assert.deepEqual(revisit(2),next);
 assert.deepEqual(json(rec),saved);
 close(eco.resources.swaleLarvae,stock);
 sim.spawnSector(1,land,'bay');
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const a=survey(sim)[i];
 assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.0006),1);
 const [x,z]=worldAtShore(land,246,72);
 fauna.moveGrab(new Vector3(x,Math.max(.2,land.height(x,z)+.1),z));
 fauna.endGrab();
 assert.equal(survey(sim,'bay:1')[0],a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried);
 assert.ok(!survey(sim)[i].present&&survey(sim)[i].site===a.site&&!survey(sim).some(b=>b.id===a.id));
 const released=json(a);
 sim.restorePopulation(json(sim.populationSnapshot()),land,eco);
 assert.deepEqual(json(survey(sim,'bay:1')),[released]);
 assert.ok(!survey(sim)[i].present);
 const dest=survey(sim,'bay:1');
 const ctx={land,ecology:eco,seaLevel:.22,time:0,bioHours:sim.bioHours};
 for(let j=1;j<=150;j++)stepBackswimmers(dest,1/60,{...ctx,time:j/60});
 assert.ok(!dest[0].releaseAlarm);
 const later={...ctx,bioHours:sim.bioHours+72,time:210};
 stepBackswimmers(dest,0,later);
 stepBackswimmers(survey(sim),0,later);
 assert.equal(dest.length,0);
 assert.ok(survey(sim)[i].cycle>a.cycle&&survey(sim)[i].site===a.site&&survey(sim)[i].id!==a.id);
});

test('main and decision worker run the same legs and account for emerging insects once',()=>{
 const {land,sim,eco}=island();
 const a=survey(sim).find(b=>b.present&&b.y<b.surface-.01);
 const phase=a.oars.phase;
 a.hazard=0;a.oars.hold=0;
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(json(survey(world.root.sim)),json(survey(sim)));
  assert.deepEqual(world.root.eco.origins.surfaceHunt,eco.origins.surfaceHunt);
  close(world.root.eco.resources.swaleLarvae,eco.resources.swaleLarvae);
 }
 assert.notEqual(a.oars.phase,phase);
 assert.ok(eco.origins.surfaceHunt.observed>0);
});
