import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {rayDistance,envelope} from '../src/asset-studio/wildlife-envelope.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {gulfOysterMix,waterFood} from '../src/asset-studio/eastern-oyster.js';
import {flatback,doubleCrab} from '../src/asset-studio/reef-traits.js';
import {recruitRim,reefDemand,reefBalance} from '../src/asset-studio/reef-settlement.js';
import {moveResident,mouthPoint} from '../src/asset-studio/reef-motion.js';
import {drawResident,reefParts} from '../src/asset-studio/reef-form.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {smallWildlifeView,imaginedById} from '../src/asset-studio/wildlife-camera.js';
const land=new Wetland(2187,undefined,null,1,initialRunup);
function ecology(sketchWildlife=true){
 const e=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true,sketchWildlife});
 e.reset(2187,land.climate);
 return e;
}
const doubles=rec=>rec.encrusters.filter(a=>a.speciesId===doubleCrab.id);

const save=a=>JSON.parse(JSON.stringify(a));
const close=(x,y,eps=1e-11)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const key='gulf:3',plain={height:()=>0};
const reef=seedEncrusters(land,3,worldAtShore,null,ecology(),true,gulfOysterMix);
const specimen=doubles(reef).find(a=>!a.falling&&!a.refuge);
const eyes=parts=>parts.filter(p=>p.materialId==='fauna-eye-gloss');
function rest(scale=1,yaw=0){
 const a=save(specimen);
 for(const k of ['len','height','width'])a[k]*=scale;
 a.displacedVolume*=scale**3;
 Object.assign(a,{x:0,y:.52*a.height,z:0,yaw,vx:0,vy:0,vz:0,bed:0,bedY:0,
  attention:null,gazeWeight:0,gazeYaw:0,alarm:0,refuge:null,coverGoal:null});
 delete a.stride;
 for(let i=0;i<18;i++)moveResident(a,1/60,{land:plain},.2,[]);
 return a;
}

test('one overlapping pair of shields, four clear eyes and one physical footprint at both levels of detail',()=>{
 const single=reef.encrusters.find(a=>a.speciesId===flatback.id);
 assert.equal(single.stride.feet.length,8);
 assert.equal(eyes(reefParts(single)).length,2);
 for(const [scale,yaw] of [[1,0],[.8,2.3]]){
  const a=rest(scale,yaw),before=save(a),body=envelope(a,dimensions(a),plain);
  const shells=body.filter(p=>p.pattern!=null);
  assert.equal(shells.length,2);
  const gap=shells[0].center.distanceTo(shells[1].center);
  close(gap/a.len,.38);
  const base=Math.PI/6*a.len**2*flatback.width*a.height*a.densityKgM3;
  assert.ok(animalMass(a)>base&&animalMass(a)<2*base);
  close(a.stride.mass,animalMass(a));
  assert.equal(a.stride.contacts,16);
  assert.equal(eyes(body).length,4);
  for(const eye of eyes(body)){
   const ray={origin:eye.center.clone().add(new Vector3(0,a.len,0)),direction:new Vector3(0,-1,0)};
   close(Math.min(...body.map(p=>rayDistance(p,ray))),rayDistance(eye,ray));
  }
  for(const pixels of [5,150]){
   const rows=[];
   drawResident(a,pixels,rows,(out,cx,cy,cz)=>{
    const row={center:new Vector3(cx,cy,cz)};
    out.push(row);
    return row;
   });
   assert.equal(rows.filter(p=>p.reefPigment).length,2);
   assert.deepEqual(eyes(rows).map(p=>p.center),eyes(body).map(p=>p.center));
  }
  assert.deepEqual(save(a),before);
 }
});

test('each scoop can reach the bed and draws only its share of one meal',()=>{
 const a=rest(),food=waterFood(ecology(),key);
 const tips=doubleCrab.shields.map(z=>mouthPoint(a,z));
 assert.ok(tips[0].z>0&&tips[1].z<0);
 const full=reefDemand(a,1,.2,12,food);
 assert.ok(full>0);
 // A cross-slope lifts one tip clear. A sudden steeper drop also loses support.
 for(const [slope,share] of [[0,1],[.22,.5],[-.22,.5],[.5,0],[-.5,0]]){
  const crab=save(a);
  crab.probe=crab.feeding=0;
  const contact=moveResident(crab,1/60,{land:{height:(x,z)=>slope*z}},.2,[]);
  assert.equal(Number(contact),share);
  const intake=reefDemand(crab,1,.2,12,food,contact);
  close(intake,share*full);
  const old=crab.massStock;
  const waste=reefBalance(crab,1,intake);
  close(crab.massStock+waste,old+intake);
 }
 moveResident(a,.04,{land:{height:()=>-.15}},.2,[]);
 assert.ok(a.falling&&!a.stride.contacts);
 assert.equal(reefDemand(a,1,.2,12,food,false),0);
});

test('one gaze target and planted gait survive turns, retreat and a stop',()=>{
 const a=rest(),player={x:0,y:.08,z:.03,vx:0,vz:0};
 const first=eyes(reefParts(a)).map(p=>p.center);
 for(let i=0;i<200;i++){
  const time=1+i/60,yaw=a.yaw;
  moveResident(a,1/60,{time,land:plain,stimuli:{land:plain,time,player:i<25?player:null}},.2,[]);
  assert.ok(Math.abs(a.yaw-yaw)<.22);
  if(!i){
   assert.equal(a.attention.kind,'player');
   assert.ok(a.alarm>.1&&a.gazeYaw>Math.abs(a.yaw));
   assert.ok(eyes(reefParts(a)).every((p,j)=>p.center.distanceTo(first[j])>1e-6));
  }
  if(i===24)assert.ok(a.z<-.25*a.len&&a.yaw>.8&&a.stride.contacts>0);
 }
 assert.ok(Math.hypot(a.vx,a.vz)<.0001&&a.alarm<.01&&!a.attention);
 assert.equal(a.stride.contacts,16);
});

test('settlement needs live flooded oysters and imagined wildlife in both the survey and live tide',()=>{
 // Hold the nutrient boundary fixed while changing the eligible larvae.
 const boundary=ecology();
 boundary.sketchWildlife=false;
 const real=seedEncrusters(land,3,worldAtShore,null,boundary,true,gulfOysterMix);
 assert.equal(doubles(real).length,0);
 const singles=r=>r.encrusters.filter(a=>a.speciesId===flatback.id).map(a=>a.id);
 assert.deepEqual(singles(reef),singles(real));
 assert.ok(doubles(reef).some(a=>a.age>0&&a.refuge));
 assert.ok(specimen&&imaginedById.get(specimen.speciesId)===doubleCrab);
 const water=waterFood(ecology(),key);
 const site=reef.bases.find(b=>b.id+':'+doubleCrab.id===specimen.baseId);
 const shell=reef.encrusters.find(a=>a.cement&&a.baseId===site.id);
 for(const [alive,depth] of [[false,1],[true,-1]]){
  const base={...site,rim:{}};
  recruitRim(base,{...shell,alive},doubleCrab,1,site.y+depth,land,null,water);
  assert.deepEqual(base.rim,{});
 }
 // Restore a reef from before this species arrived. Advance nearly due
 // larval encounters to exercise actual arrival and the local inventory.
 for(const sketches of [false,true]){
  const eco=ecology(sketches);
  const r=seedEncrusters(land,3,worldAtShore,save(real),eco,true,gulfOysterMix);
  assert.equal(doubles(r).length,0);
  for(const b of r.bases)if(b.openReef){
   b.rim??={};
   b.rim[doubleCrab.id]={count:0,left:1e-12};
  }
  const total=()=>eco.resources.meiofauna+eco.resources.plankton+eco.resources.phytoplankton+
   eco.resources.sedimentFood+(r.biodeposits??0)+r.encrusters.reduce((n,a)=>n+a.massStock,0);
  const before=total();
  stepEncrusters(r,key,1/60,{land,ecology:eco,seaLevel:.6,elapsedHours:.01});
  assert.equal(doubles(r).length>0,sketches);
  close(total(),before);
 }
});

test('a grip on either shield moves one crab, which falls, recovers and persists across travel',()=>{
 const eco=ecology();
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const i of [2,3])sim.spawnSector(i,land,'gulf');
 const from=sim.sectorRecords.get(key),dest=()=>sim.sectorRecords.get('gulf:2');
 const a=doubles(from).find(b=>!b.falling&&!b.refuge);
 const shot=smallWildlifeView(sim,land,doubleCrab.id,a);
 assert.equal(shot.subject.speciesId,doubleCrab.id);
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 for(const [i,shield] of reefParts(a).filter(p=>p.pattern!=null).entries()){
  const grip=shield.center.clone().addScaledVector(shield.z,(i?1:-1)*shield.w*.75);
  assert.equal(view.beginGrab(grip,.0004,a),1);
  assert.equal(view.hand[0].animal,a);
  if(!i){view.endGrab();continue;}
  const [x,z]=worldAtShore(land,-4,108);
  view.moveGrab(new Vector3(x,.6,z).add(grip).sub(a));
  stepEncrusters(from,key,.06,ctx);
  assert.ok(a.carried&&a.alarm===1&&!a.refuge&&a.stride.held&&!a.stride.contacts);
  close(a.y,.6);
  view.endGrab();
 }
 assert.ok(!a.carried&&!from.encrusters.includes(a)&&dest().encrusters.includes(a));
 const step=()=>stepEncrusters(dest(),'gulf:2',.025,ctx);
 step();
 assert.ok(a.falling&&a.y>.5&&a.y<.6&&a.alarm>.5);
 const find=()=>{
  const matches=doubles(dest()).filter(b=>b.id===a.id);
  assert.equal(matches.length,1);
  return matches[0];
 };
 const pose=b=>save([b.x,b.y,b.z,b.vx,b.vy,b.vz,b.yaw,b.age,b.massStock,b.stride]);
 const falling=pose(a);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 const loaded=find();
 assert.deepEqual(pose(loaded),falling);
 for(let i=0;i<1200&&loaded.falling;i++)step();
 for(let i=0;i<30;i++)step();
 assert.ok(loaded.alive&&!loaded.falling&&loaded.alarm<.01&&loaded.stride.contacts>0);
 const settled=pose(loaded);
 sim.ensureSectorsAround(...worldAtShore(land,152,1500),land);
 assert.ok(!dest());
 sim.spawnSector(2,land,'gulf');
 assert.deepEqual(pose(find()),settled);
});
