import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {gulfOysterMix,crestedShare,waterFood,seedValves,clearance,assimilate,shellSite} from '../src/asset-studio/eastern-oyster.js';
import {valves,drawOyster} from '../src/asset-studio/oyster-form.js';
import {stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {seedSpot,spotLane,spotPace,surveySpot} from '../src/asset-studio/spot.js';
import {shoalIntent} from '../src/asset-studio/striped-mullet.js';
import {swimCroaker} from '../src/asset-studio/atlantic-croaker.js';
import {stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {fishHead,drawCoastalFish} from '../src/asset-studio/fish-form.js';
import {probeTarget} from '../src/asset-studio/bottom-probe.js';
import {gulfPassages,advanceMigration,passageError} from '../src/asset-studio/coastal-migration.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {visitorPresent} from '../src/asset-studio/wildlife-presence.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';

const key='gulf:1',summer={season:{day:184},waterTempC:26},winter={season:{day:2},waterTempC:12};
const near=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const save=a=>JSON.parse(JSON.stringify(a));
const point=a=>new Vector3().copy(a);
const mean=(group,f)=>group.reduce((s,a)=>s+f(a),0)/group.length;
const sd=(group,f)=>Math.sqrt(mean(group,a=>f(a)**2)-mean(group,f)**2);
function live(climate={dayOfYear:184,airTemperature:27}){
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,climate);
 return eco;
}

test('marine and brackish surfaces share finite attachment area under repeated tides',t=>{
 const coast=new Wetland(2187,undefined,null,1,initialRunup);
 const water=waterFood(live(coast.climate),key);
 function patch(years,salt,food=water){
  const land=Object.create(coast);
  land.environment=()=>({salinity:salt});
  const sites=Array.from({length:64},(_,i)=>({id:'ledge:'+i,x:i*.23-20,y:-.15,z:0,
   nx:0,ny:1,nz:0,oyster:true,oysterMix:gulfOysterMix,diameter:.066+.006*(i%5),seed:3191*i+67225}));
  const rec={bases:[],encrusters:[]};
  seedValves(rec,land,sites,food,years,true);
  const valves=rec.encrusters.filter(a=>a.cement&&!a.byssus);
  assert.equal(new Set(valves.map(a=>a.baseId)).size,valves.length);
  return valves;
 }
 const start=patch(5,1),later=patch(12,1),fresh=patch(5,.36);
 assert.ok(fresh.length&&fresh.every(a=>a.speciesId==='eastern-oyster'));
 assert.ok(crestedShare(.36,gulfOysterMix)===0&&crestedShare(.71,gulfOysterMix)>0&&crestedShare(.71,gulfOysterMix)<crestedShare(1,gulfOysterMix));
 assert.equal(patch(5,1,{...water,larvae:0}).length,0);
 function cohort(group){
  const small=group.filter(a=>a.crested);
  assert.ok(small.length>=3&&small.length<group.length*.65);
  assert.ok(small.every(a=>a.width>.74*a.len&&a.len<=.05&&a.capacity<=.05));
  const length=mean(group,a=>a.len),age=mean(group,a=>a.age/8760),limit=mean(group,a=>a.capacity);
  return {n:group.length,share:small.length/group.length,length,age,spread:sd(group,a=>a.len),
   covariance:mean(group,a=>(a.len-length)*(a.capacity-limit))};
 }
 const a=cohort(start),b=cohort(later);
 t.diagnostic(JSON.stringify({a,b}));
 assert.ok(Math.abs(a.n-b.n)<.22*start.length&&Math.abs(a.share-b.share)<.25);
 assert.ok(Math.abs(a.age-b.age)<.7&&Math.abs(a.length-b.length)<.015);
 assert.ok(a.spread>.006&&b.spread>.006&&a.covariance>0&&b.covariance>0);
 const shell=start.find(a=>a.crested&&a.len>.03);
 const lid=()=>valves(shell)[1];
 shell.openness=1;
 const position=lid().center;
 const before=shell.massStock;
 const meal=clearance(shell,.25,1,water,1);
 assert.ok(meal>0);
 near(assimilate(shell,1,meal,false)+shell.massStock,before+meal);
 assert.ok(shellSite(shell,{id:shell.baseId,oyster:true}));
 shell.carried=true;
 assert.equal(clearance(shell,.3,1,water,0),0);
 assert.ok(shell.openness<.01&&lid().center.distanceTo(position)>.001);
 assert.ok(valves(shell)[0].h>3*lid().h);
 const layers=[];
 drawOyster(shell,22,[],()=>{const e={};layers.push(e);return e;});
 assert.ok(layers.slice(0,2).every(e=>e.valve[0]>1));
});

const flat={height:()=>-1};
function schoolFor(seed,age=17){
 const school=seedSpot(flat,(_,d,a)=>[a,d],0,randomSequence(seed),{mass:1,age});
 school.forEach((a,i)=>Object.assign(a,{presence:1,id:'gulf:0/spot/'+i}));
 return school;
}

test('survey speed, spacing and lag overlap the same phase after a full search circuit',t=>{
 const opening=[],later=[];
 function sample(school,rows){
  for(const a of school){
   const target=spotLane(a),pace=Math.hypot(target.vx,target.vz);
   const lag=Math.hypot(target.x-a.x,target.z-a.z);
   const neighbours=school.filter(b=>a!==b);
   const spacing=Math.min(...neighbours.map(b=>Math.hypot(b.x-a.x,b.z-a.z)));
   rows.push({pace,lag,spacing,speed:a.speed});
  }
 }
 const steps=Math.ceil(24*2*Math.PI/spotPace),dt=2*Math.PI/(steps*spotPace);
 for(let i=0;i<12;i++){
  const school=schoolFor(317+2347*i);
  const ctx={land:flat,time:0,seaLevel:0};
  surveySpot(school,ctx);
  sample(school,opening);
  for(let k=1;k<=steps;k++){
   ctx.time=k*dt;
   const aims=school.map(a=>shoalIntent(a,school,spotLane));
   for(const [j,a] of school.entries()){
    a.route+=dt*spotPace;
    swimCroaker(a,dt,ctx,false,false,null,aims[j]);
   }
  }
  sample(school,later);
 }
 function stats(group){
  const pace=mean(group,a=>a.pace),speed=mean(group,a=>a.speed);
  return {speed,spread:sd(group,a=>a.speed),lag:mean(group,a=>a.lag),
   spacing:mean(group,a=>a.spacing),covariance:mean(group,a=>(a.speed-speed)*(a.pace-pace))};
 }
 const a=stats(opening),b=stats(later);
 t.diagnostic(JSON.stringify({count:opening.length,a,b}));
 assert.ok(Math.abs(a.speed-b.speed)<.006&&Math.abs(a.spread-b.spread)<.005);
 assert.ok(Math.abs(a.lag-b.lag)<.03&&Math.abs(a.spacing-b.spacing)<.06);
 assert.ok(a.covariance>0&&b.covariance>0&&a.spread>.004);
});

const scene=ecology=>({ecology,time:0,bioHours:0,foodSector:'gulf:0',seaLevel:1,land:{height:()=>0},
 habitatTravel:true,stimuli:{player:null,senseThreat:()=>null}});
function feedingFish(){
 const a=schoolFor(712)[0];
 return Object.assign(a,{x:.22,z:0,y:.15,homeX:.22,homeZ:0,size:.09,rank:0,surface:1,bed:0,vx:0,vz:0,yaw:0});
}
function swim(a,ctx){
 ctx.time+=1/60;
 stepGulfHunters([a],1/60,ctx);
}

test('spot dive to the exposed end of a worm and stop feeding when the school leaves',()=>{
 const e=live(),ctx=scene(e),v=feedingFish(),route=gulfPassages.spot;
 const p={x:.39,y:-.004,z:0,bedY:0,id:'prey',speciesId:'clam-worm',guild:'clamWorms',emerged:true,alive:true,
  visibility:1,bedAnimal:true,foodSector:'gulf:0',len:.055,width:.006,height:.004};
 advanceMigration(e,.25,summer);
 const cohort=e.migration.spot;
 const before=cohort.bed.rows.clamWorms.observed;
 assert.ok(cohort.mass>0&&cohort.bed.rows.sandAmphipods.background>0);
 ctx.bedPrey=[p];
 swim(v,ctx);
 assert.ok(p.alive&&v.attention.id===p.id&&v.fishSpine.driven);
 for(let i=0;i<480&&p.alive;i++)swim(v,ctx);
 assert.ok(!p.alive&&v.pitch>.1&&cohort.bed.rows.clamWorms.observed>before);
 near(passageError(e));
 const lip=fishHead(v).lip;
 const target={x:lip.x,z:lip.z,y:-.004,height:.004};
 const reaches=(fish,prey)=>probeTarget(fish,prey,route.probing,ctx)?.contact;
 assert.ok(reaches(v,target));
 assert.ok(!reaches({...v,yaw:Math.PI},target)&&!reaches(v,{...target,y:-.045}));
 assert.ok(!reaches({...v,y:v.y+.05},target)&&!reaches(v,{...target,carried:true}));
 ctx.bedPrey=[];
 for(let i=0;i<64;i++)swim(v,ctx);
 assert.equal(v.attention.kind,'school');
 assert.ok(visitorPresent(v,e));
 const copy=live();copy.restore(save(e.snapshot()));
 for(const world of [e,copy]){
  advanceMigration(world,1,winter);
  near(passageError(world));
  assert.ok(!visitorPresent(v,world)&&world.migration.spot.exports>0);
 }
 assert.deepEqual(copy.migration.spot,cohort);
 for(const guild of ['clamWorms','sandAmphipods'])e.resources[guild]=.02;
 for(let i=0;i<=route.gap;i++)for(const world of [e,copy])advanceMigration(world,1,winter);
 for(const world of [e,copy])advanceMigration(world,1,summer);
 assert.equal(cohort.mass,0);
 assert.ok(copy.migration.spot.mass>0);
});

test('spot transfer their strokes to water and drop through air without snapping to the bed',()=>{
 const a=feedingFish(),ctx=scene(live()),mass=animalMass(a);
 const cell={u:0,v:0,w:.13,mass:30,jx:0,jy:0,jz:0};
 ctx.exchange={at:()=>cell};
 const before={...a};
 const aim={x:a.x,z:a.z+.6};
 const step=()=>swimCroaker(a,1/60,ctx,false,false,null,aim);
 for(let j=0;j<36;j++){
  const yaw=a.yaw;
  step();
  assert.ok(Math.abs(yaw-a.yaw)<.1);
 }
 near((a.vx-before.vx)*mass+cell.jx);
 near((a.vz-before.vz)*mass+cell.jz);
 near(a.vy*mass+cell.jy);
 assert.ok(cell.jz<0&&a.yaw>.35&&a.z>.01);
 const held=structuredClone(a);
 for(const d of [.1,6,27])drawCoastalFish([],a,2*a.size,1,d,()=>null);
 assert.deepEqual(a,held);
 Object.assign(a,{y:1.41,vy:0,vx:0,vz:0});
 const reaction={...cell};
 step();
 assert.ok(a.y<1.41&&a.y>1.39);
 assert.deepEqual(cell,reaction);
});

test('the live shore keeps individual fish and cement failures through handling, reload and travel',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=live(land.climate),sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{land,ecology:eco,sketchWildlife:true,smallBedWildlife:true,articulatedWorms:true,habitatTravel:true});
 sim.spawnSector(1,land,'gulf');
 const rec=()=>sim.sectorRecords.get(key);
 const school=rec().spots,fish=school.find(a=>visitorPresent(a,eco));
 assert.ok(fish&&school.length>=4&&school.every(a=>a.fishSpine.driven));
 assert.equal(new Set(school.map(a=>a.id)).size,school.length);
 const shell=rec().encrusters.find(a=>a.crested&&a.cement);
 assert.ok(shell&&rec().encrusters.some(a=>a.speciesId==='eastern-oyster'));
 for(const a of [shell,fish]){
  const aim=smallWildlifeView(sim,land,a.speciesId,a);
  assert.ok(aim.subject===a&&aim.position.every(Number.isFinite));
 }
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const from=point(fish);
 assert.equal(hand.beginGrab(from,.001),1);
 hand.moveGrab(from.clone().add(new Vector3(.13,.17,.05)));
 assert.ok(fish.carried&&school.filter(a=>a.carried).length===1&&point(fish).distanceTo(from)>.1);
 hand.endGrab();
 assert.ok(!fish.carried&&fish.releaseAlarm);
 const ctx={...scene(eco),land,seaLevel:0,foodSector:key},start=point(fish);
 swim(fish,ctx);
 assert.equal(fish.state,'evading');
 assert.ok(point(fish).distanceTo(start)<.05);
 for(let i=0;i<28;i++)swim(fish,ctx);
 assert.ok(point(fish).distanceTo(start)>.01);
 // Reach the growing edge. A mussel can shield the centre of the lid.
 const lid=valves(shell)[1],seat=lid.center.clone().addScaledVector(lid.x,.61*lid.l);
 assert.equal(hand.beginGrab(seat,.0005),1);
 hand.moveGrab(seat.clone().addScalar(.00002));
 assert.ok(shell.cement&&shell.carried);
 hand.moveGrab(seat.clone().add(new Vector3(.11,.16,0)));
 hand.endGrab();
 assert.ok(!shell.cement&&!shell.carried&&shell.falling&&shell.alarm>0);
 const y=shell.y;
 stepEncrusters(rec(),key,.025,{land,ecology:eco,seaLevel:.45});
 assert.ok(shell.y<y&&shell.y>y-.01);
 const snapshot=save(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,eco);
 assert.deepEqual(save(rec().spots),save(school));
 const find=()=>rec().encrusters.find(a=>a.id===shell.id);
 assert.ok(!find().cement&&find().falling);
 near(find().y,shell.y);
 const saved={hour:sim.bioHours,spots:save(rec().spots)};
 archiveSites(saved,land,0,sim.time);
 assert.ok(saved.spots.every(a=>!a.fishSpine&&!('x' in a)));
 sim.time+=37;
 const returned=()=>returnSites(sim,land,key,saved,'spots',0);
 const back=returned();
 assert.deepEqual(back,returned());
 assert.deepEqual(back.map(a=>a.id),school.map(a=>a.id));
 near(back[0].route,(fish.route+spotPace*37)%(2*Math.PI));
 const old=save(snapshot);
 const record=old.active.find(([k])=>k===key)[1];
 delete record.spots;
 for(const b of record.bases)delete b.oysterMix;
 sim.restorePopulation(old,land,eco);
 assert.equal(rec().spots,undefined);
 assert.ok(rec().bases.filter(b=>b.oyster).every(b=>b.oysterMix));
 assert.equal(find().id,shell.id);
});
