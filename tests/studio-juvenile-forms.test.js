import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world} from '../tools/coastal-recovery.mjs';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {createCrabRig,solveLizardSpine,stepCrabIK} from '../src/asset-studio/coastal-kinematics.js';
import {racerunnerHatchling} from '../src/asset-studio/coastal-dune-broods.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';
import {houseHermit} from '../src/asset-studio/coastal-hermits.js';
import {caseClearance,spiralHouse,spiralLength} from '../src/asset-studio/hermit-house.js';
import {dimensions,animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {driveReptile} from '../src/asset-studio/ground-stride.js';
import {reptileHead,reptileFrame,mouthContact} from '../src/asset-studio/reptile-anatomy.js';

const land={height:()=>0,frictionAt:()=>1.4};
const ctx={land,seaLevel:-1,time:0};
const base={x:0,z:0,bedY:0,yaw:0,phase:0,visibility:1,emerged:true,alive:true};
const render=a=>collectFaunaEllipsoids({land,agents:[a]});
const close=(p,q)=>assert.ok(Math.abs(p-q)<1e-10,p+' vs '+q);
const width=e=>Math.hypot(e.sx,e.sy,e.sz);
const length=e=>Math.hypot(e.ax,e.ay,e.az);
const tint=e=>[e.r,e.g,e.b];

test('the four original racerunner stations fit the hatchling, with the same skin on moving contacts',()=>{
 const len=.17;
 const a={...base,...racerunnerHatchling,speciesId:'racerunner',guild:'racerunners',
  len,width:.13*len,height:.1*len,y:.068*len*racerunnerHatchling.sizeScale,
  maxAge:10000,color:[.22,.17,.12],accent:[.84,.78,.56]};
 const old={...a};
 solveLizardSpine(old,0,0,0,land);
 const original=render(old);
 driveReptile(a,0,ctx);
 const skin=render(a),s=a.stride,tip=s.tail.nodes.at(-1);
 const [snout,,pelvis,end]=old.lizardSpine.nodes;
 close(pelvis.x,reptileFrame(a).root);
 close(tip.x,end.x);
 close(s.tail.nodes[4].r,width(original[5]));
 for(const [i,q] of s.tail.nodes.entries())close(width(skin[3+i]),q.r*1.02);
 close(reptileFrame(a).neck*dimensions(a).l+.064*s.length,snout.x);
 for(const i of [0,1,2]){
  close(width(skin[i]),width(original[i]));
  assert.deepEqual(tint(skin[i]),tint(original[i]));
  close(skin[i].thirdRatio,original[i].thirdRatio);
 }
 assert.ok(mouthContact(a,reptileHead(a).nose));
 const last={...tip};
 const move=(speed)=>driveReptile(a,1/60,ctx,{heading:Math.PI/2,speed});
 move(.24);
 assert.ok(a.yaw>0&&Math.hypot(last.x-tip.x,last.z-tip.z)<.01);
 for(let i=0;i<70;i++)move(.24);
 assert.ok(a.z>.13&&s.feet.some(f=>f.plant));
 for(let i=0;i<45;i++)move(0);
 const posed=structuredClone(s);
 collectFaunaEllipsoids({land,agents:[a]},{x:0,y:1,z:6},30,[],null,null,1,440);
 assert.deepEqual(s,posed);
 let span=s.tail.length;
 for(let i=0;i<40;i++){
  growJuvenile(a,30);
  move(0);
  assert.equal(a.stride,s);
  assert.equal(s.tail.nodes.at(-1),tip);
  assert.ok(s.tail.length>=span&&s.tail.length-span<.001);
  span=s.tail.length;
  close(span*s.tail.nodes.length,reptileFrame(a).tailSpan);
  close(s.mass+s.tail.nodes.reduce((m,q)=>m+q.m,0),animalMass(a));
 }
 assert.equal(a.lifeStage,'adult');
 close(span*s.tail.nodes.length,.556*len);
 assert.ok(render(a).length>skin.length);
});

test('the dune nursery builds the live hatchling rig at its own size before the first step',()=>{
 const sim=new CoastalFaunaSim(2187);
 sim.habitatTravel=true;
 const make=sim.residentFactory(0,'gulf',()=>land,0,new Map(),()=>.5,()=>.5);
 const a=make({...base,...racerunnerHatchling,age:0,speciesId:'racerunner',guild:'racerunners',
  len:.15,width:.0195,height:.015,y:.0102,color:[.22,.17,.12],accent:[.84,.78,.56]},true);
 assert.equal(a.lifeStage,'juvenile');
 close(a.stride.length,.15*.68);
 close(a.y,reptileFrame(a).base);
 close(a.stride.tail.length*a.stride.tail.nodes.length,reptileFrame(a).tailSpan);
});

function hermit(id,stage,home){
 const a={...base,speciesId:id,guild:'hermitCrabs',len:.01,width:.0091,height:.0055,
  hermit:{home,stage,extension:1,progress:0}};
 houseHermit(a,land);
 createCrabRig(a,land);
 stepCrabIK(a,1/60,land,0,0,0);
 return a;
}

test('the original hermit case and six tapered reaches follow the bead through both immature instars',()=>{
 const home=spiralHouse(spiralLength(.009));
 const a=hermit('bead-hermit',0,home),b=hermit('bead-hermit',1,home);
 // Compare to the archived renderer at the same basal whorl radius.
 const len=2*.49*home.len/.72;
 const old=render({...base,speciesId:'hermit-crab',guild:'hermitCrabs',len,y:.42*len,
  width:.78*len,height:.72*len,color:[.36,.30,.22],accent:[.58,.50,.36]});
 assert.equal(old.length,9);
 for(const crab of [a,b]){
  const rows=render(crab);
  assert.equal(rows.length,9);
  close(caseClearance(crab,dimensions(crab)).w,2*width(rows[0]));
  for(let i=0;i<9;i++){
   tint(rows[i]).forEach((v,k)=>close(v,tint(old[i])[k]));
   close(rows[i].thirdRatio,old[i].thirdRatio);
   close(width(rows[i]),width(old[i])*(i<2?1:2*dimensions(crab).l/len));
   if(i<2)close(length(rows[i]),length(old[i]));
  }
  const foot=crab.crabRig.legs[0];
  close(rows[4].cx,(foot.hipX+foot.footX)/2);
  close(rows[4].cz,(foot.hipZ+foot.footZ)/2);
  for(const extension of [1,.48,0]){
   crab.hermit.extension=extension;
   crab.pitch=.12;crab.roll=-.17;
   const shape=envelope(crab,dimensions(crab),land),skin=render(crab);
   assert.equal(shape.length,extension?9:2);
   assert.equal(skin.length,shape.length);
   skin.forEach((e,i)=>{
    const {center,l,w}=shape[i];
    close(center.x,e.cx);close(center.y,e.cy);close(center.z,e.cz);
    close(l,length(e));close(w,width(e));
   });
  }
 }
 const next=hermit('bead-hermit',1,spiralHouse(.018,[.5,.6,.7]));
 assert.notDeepEqual(tint(render(next)[0]),tint(old[0]));
 close(render(next)[0].ax,.49*.018);
 // Mature beads and young thin-striped hermits keep the modern model.
 for(const other of [hermit('bead-hermit',2,spiralHouse(.018)),hermit('hermit-crab',0,home)])
  assert.ok(render(other).length>9);
});

test('both living juveniles restore the same surface, including the world-space foot contacts',()=>{
 const beach=new Wetland(2187,{dayOfYear:195,solarHour:10}),eco=world(2187,195);
 const sim=Object.assign(new CoastalFaunaSim(2187),{
  smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land:beach,ecology:eco});
 sim.spawnSector(0,beach,'gulf');
 sim.spawnSector(2,beach,'gulf');
 const l=sim.agents.find(a=>a.speciesId==='racerunner');
 Object.assign(l,racerunnerHatchling,{age:0});
 sim._initAgentRig(l,beach);
 const b=sim.agents.find(a=>a.speciesId==='bead-hermit'&&a.lifeStage==='juvenile');
 Object.assign(b.hermit,{resting:false,extension:1});
 b.retracted=false;
 for(let i=0;i<10;i++){
  driveReptile(l,1/60,{land:beach,time:i/60,seaLevel:0},{speed:.12,heading:l.yaw+.3});
  stepCrabIK(b,1/60,beach,0,0,0);
 }
 const snapshot=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const surface=a=>collectFaunaEllipsoids({land:beach,agents:[a]}).map(e=>
  [e.cx,e.cy,e.cz,e.ax,e.ay,e.az,e.sx,e.sy,e.sz]);
 const before=[surface(l),surface(b)];
 sim.restorePopulation(snapshot,beach,eco);
 for(const [i,a] of [l,b].entries()){
  const same=sim.agents.find(f=>f.sectorKey===a.sectorKey&&f.speciesId===a.speciesId&&f.slot===a.slot);
  assert.equal(same.lifeStage,'juvenile');
  assert.deepEqual(surface(same),before[i]);
 }
});
