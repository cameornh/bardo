import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {moveSediment,patchAt,depthAt,relief} from '../src/asset-studio/sediment-work.js';
import {volumes,parcel,width,excess,solid,indexAt,advanceGround} from '../src/asset-studio/sediment-volume.js';
import {entryTool,enterGround,retreatDepth,bodyStroke,openNest,rakeBed,shellStroke,buildSlot} from '../src/asset-studio/animal-earthwork.js';
import {depositVolume,groundHit} from '../src/asset-studio/sediment-hand.js';
import {sphereScoop} from '../src/asset-studio/sphere-scoop.js';
import {gallery} from '../src/asset-studio/bed-gallery.js';
import {establishedBed,circuit} from '../src/asset-studio/gallery-earthwork.js';
import {extendRun} from '../src/asset-studio/gallery-residents.js';
import {galleryUniforms,surveyGalleries} from '../src/asset-studio/gallery-view.js';

const terrain={height:()=>1,sandMaterial:{cohesion:7000},shoreDistance:()=>0};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,a+' vs '+b);
const budget=rec=>[...volumes(rec)].reduce((v,p)=>v+excess(p),0);
function setup(land=terrain,rec={earth:[]}){
 const sim={land,articulatedWorms:true,sectorRecords:new Map([['gulf:0',rec]])};
 const ctx={land,sectors:sim.sectorRecords,foodSector:'gulf:0'};
 const physics={shore:{props:{view:{garden:{fauna:{sim}}}}},sandTerrain:{change(){assert.fail('regional cut');}},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 return {ctx,sim,physics,rec};
}
const crab=(x,z,span,yaw)=>({x,z,burrowX:x,burrowZ:z,width:span,height:.5*span,
 yaw,burrowRadius:span*.85,sectorKey:'gulf:0',alertStage:3});

test('a filled entrance denies cover, a loaded stroke clears it and the hand can take the same grains',()=>{
 for(const [span,yaw] of [[.018,.32],[.046,-1.8]]){
  const {ctx,physics,rec}=setup();
  const a=crab(.15,0,span,yaw);
  a.carried=true;
  assert.equal(retreatDepth(a,ctx,.2),0);
  a.carried=false;
  a.stamina=0;
  assert.equal(retreatDepth(a,ctx,.2),0);
  a.stamina=1;
  assert.equal(rec.earth.length,0);
  assert.equal(retreatDepth(a,ctx,0),0);
  assert.equal(a.alertStage,2);
  for(let i=0;i<100&&a.alertStage!==3;i++){
   a.alertStage=3;
   retreatDepth(a,ctx,.04);
  }
  assert.equal(a.alertStage,3);
  assert.ok(a.stamina<1);
  const p=patchAt(rec,a.x,a.z);
  const depth=depthAt(rec,a.x,a.z);
  const pos=new Vector3(a.x,1-depth,a.z);
  const first=sphereScoop(physics,pos,1.65*width(p));
  assert.ok(first.volume>0);
  close(budget(rec),-first.volume);
  const v=parcel(p);
  let delivered=0;
  for(let i=0;i<50&&enterGround(a,rec,terrain,0,0)>=a.height;i++){
   const amount=32*v;
   delivered+=amount-depositVolume(physics,a.x,a.z,amount);
  }
  assert.equal(retreatDepth(a,ctx,0),0);
  close(budget(rec),delivered-first.volume);
  a.falling=true;
  const snapshot=JSON.stringify(rec);
  assert.equal(retreatDepth(a,ctx,6),0);
  assert.equal(JSON.stringify(rec),snapshot);
  const gap=enterGround(a,rec,terrain,0,0);
  assert.ok(gap<a.height);
  close(enterGround(a,JSON.parse(snapshot),terrain,0,0),gap);
 }
});

test('arbitrary turns, junctions and undercuts carry spoil back through successive pages',()=>{
 const {rec,physics,sim}=setup();
 const cut=t=>moveSediment(rec,terrain,t,Infinity);
 const t=entryTool(0,0,0,.024,.012);
 assert.ok(cut(t)>0);
 const h=width(patchAt(rec,0,0));
 const tool={x:0,z:0,across:1.65*h,along:2*h,start:9*h,depth:9*h,run:12*h,thickness:4*h};
 // An isolated tool below intact ground cannot remove a buried pocket.
 assert.equal(cut({...tool,x:2,yaw:0}),0);
 const turns=[];
 for(let j=0;j<6;j++){
  const yaw=j*Math.PI/3;
  turns.push(cut({...tool,yaw}));
  assert.ok(relief(rec,10*h*Math.cos(yaw),10*h*Math.sin(yaw),-h*7)<-h*8);
 }
 assert.ok(turns.filter(Boolean).length>=5);
 for(let j=0;j<7;j++){
  assert.ok(cut({...tool,z:j*h*10,yaw:Math.PI/2})>0);
  close(relief(rec,0,(j*10+9)*h,-h*7),-9*h);
 }
 assert.ok(rec.earth.length>=3);
 close(budget(rec),0);
 // A second tool cuts another outlet at the far end. The roof next
 // to the opening stays solid and the network survives serialization.
 const z=68*h,p=patchAt(rec,0,z),i=indexAt(p,0,z);
 assert.equal(solid(p,i,-2*h),true);
 assert.equal(solid(p,i,-7*h),false);
 const roof=sphereScoop(physics,new Vector3(0,1-2*h,z),4*h);
 assert.ok(roof.volume>0);
 close(budget(rec),-roof.volume);
 const hit=new Vector3(0,1,z);
 const ray=new Ray(hit.clone().add(new Vector3(0,6*h,0)),new Vector3(0,-1,0));
 close(Math.round((1-groundHit(sim,ray,hit,terrain.height).y)/h),9);
 const restored=JSON.parse(JSON.stringify(rec));
 assert.ok(depthAt(restored,0,z)>=9*h);
 close(budget(restored),-roof.volume);
 for(const q of volumes(restored))advanceGround(q,terrain);
 close(budget(restored),-roof.volume);
});

test('a hand crossing the edge of an animal cut samples the next layer and pays for each parcel once',()=>{
 for(const hard of [false,true]){
  const land={...terrain,sedimentAt:(x,z)=>({cut:hard&&z>.06?1:0})};
  const {rec,physics}=setup(land);
  const t=entryTool(0,0,0,.024,.012);
  assert.ok(moveSediment(rec,land,t,Infinity)>0);
  const p=patchAt(rec,0,0),h=width(p),z=18*h;
  const scoop=sphereScoop(physics,new Vector3(0,1-h,z-.4*h),2*h);
  const q=patchAt(rec,0,z+h);
  assert.ok(q&&p!==q&&scoop.volume>0);
  assert.equal(excess(q)<0,!hard);
  close(budget(rec),-scoop.volume);
 }
});

test('a shrimp station accepts a crossing stroke without another overlapping stock',()=>{
 const land={...terrain,height:()=>-1};
 const a={speciesId:'burrowing-mud-shrimp',len:.064,x:0,y:-1,z:0,sizeScale:1,yaw:0};
 const p=gallery(a,land);
 p.bound=.85;
 establishedBed(p,land,1);
 const rec={galleries:[p],earth:[]};
 const before=circuit(p).volume;
 const q=gallery({...a,yaw:-Math.PI/2},land);
 q.work=.9;
 assert.ok(extendRun(rec,land,q,a,4)>0);
 assert.ok(circuit(p).volume>before);
 assert.equal([...volumes(rec)].length,1);
 close(budget(rec),0);
});

test('shallow strokes, ground nests, slots and valve feet use the same yielding boundary',()=>{
 for(const hard of [true,false]){
  const land={...terrain,sedimentAt:()=>({cut:hard?1:0})};
  const {ctx,rec}=setup(land);
  const a={x:0,z:0,yaw:1,len:.026,width:.012,height:.01,sizeScale:1};
  const strike=bodyStroke(a,ctx,.006,1);
  assert.equal(strike>0,!hard);
  const b={...a,x:1,size:.009,homeX:1,homeZ:0};
  assert.equal(openNest(b,ctx,3),!hard);
  const shell={...a,x:2,y:1,siphons:true,burial:.007};
  shellStroke(shell,rec,land,2);
  assert.equal(shell.burial>0,!hard);
  rakeBed({...a,x:3,y:1},rec,land,1,2);
  buildSlot(rec,{...a,x:4,bound:.9,length:.026},land,1);
  for(let x=0;x<=4;x++)assert.equal(depthAt(rec,x,0)>0,!hard,'site '+x);
  close(budget(rec),0);
  if(hard)assert.equal(rec.earth.length,0);
 }
});

test('real crabs have ground-owned entrances before their first tick and through a checkpoint',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{spectralWildlife:true,sketchWildlife:true,
  smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology:eco});
 for(const band of ['gulf','bay'])sim.spawnSector(0,land,band);
 const names=new Set(),uniforms=galleryUniforms();
 let count=0;
 for(const a of sim.agents){
  if(!a.burrowRadius)continue;
  const rec=sim.sectorRecords.get(a.sectorKey);
  assert.ok(enterGround(a,rec,land,0,0)>=a.height*a.sizeScale,a.speciesId);
  names.add(a.speciesId);
  count++;
 }
 for(const species of ['ghost-crab','fiddler-crab','gulf-marsh-fiddler','purple-marsh-crab'])assert.ok(names.has(species));
 const saved=()=>[...sim.sectorRecords].map(([id,r])=>[id,r.earth.map(b=>b.columns)]);
 const before=saved();
 for(const rec of sim.sectorRecords.values())close(budget(rec),0);
 for(const p of sim.sectorRecords.get('gulf:0').earth){
  surveyGalleries(uniforms,sim,{x:p.x,y:p.bed+.05,z:p.z});
  assert.ok(uniforms.burrowCount.value>0);
 }
 uniforms.sedimentGrid.value.dispose();
 assert.deepEqual(saved(),before);
 const snapshot=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(snapshot,land,eco);
 assert.deepEqual(new Map(saved()),new Map(before));
 // Block the actual entrance after loading. Trigger the regular
 // escape decision at the lip before and after clearing it.
 const restored=sim.agents.filter(a=>a.burrowRadius>0);
 assert.equal(restored.length,count);
 assert.ok(sim.agents.filter(a=>a.speciesId==='marsh-tree-crab').every(a=>!a.burrowRadius));
 for(const a of restored){
  const {speciesId}=a;
  const x=a.burrowX,z=a.burrowZ;
  const rec=sim.sectorRecords.get(a.sectorKey),p=patchAt(rec,x,z);
  const ctx={land,sectors:sim.sectorRecords,ecology:eco,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0,
   elapsedHours:.001,waterHeightAtFn:()=>0,alongWorldFn:()=>0,wrackDAt:()=>land.shoreDistance(x,z)};
  const {physics}=setup(land,rec);
  const bed=land.height(x,z);
  Object.assign(a,{x,z,bedY:bed,y:bed+a.height,foodSector:a.sectorKey,fear:1,alertStage:2,
   alertTimer:2,stamina:1,fatigue:0,vx:0,vz:0});
  const tick=()=>{ctx.time+=.01;updateAgentAI(a,.01,ctx);};
  tick();
  assert.equal(a.state,'burrowed',speciesId);
  const before=budget(rec),supply=32*parcel(p);
  let fill=0;
  for(let j=0;j<80&&enterGround(a,rec,land,0,0)>0;j++)
   fill+=supply-depositVolume(physics,x,z,supply);
  assert.ok(fill>0);
  assert.ok(enterGround(a,rec,land,0,0)<a.height*a.sizeScale,speciesId);
  a.stamina=0;a.fatigue=1;
  tick();
  assert.equal(a.state,'digging',speciesId);
  assert.ok(a.y>=bed);
  a.stamina=1;a.fatigue=0;
  for(let j=0;j<80&&a.state!=='burrowed';j++)tick();
  assert.equal(a.state,'burrowed',speciesId);
  assert.ok(a.y<bed);
  close(budget(rec)-before,fill);
 }
 t.diagnostic(count+' crab entrances inspected');
});
