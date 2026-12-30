import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {seedOysters,waterFood} from '../src/asset-studio/eastern-oyster.js';
import {flatback,goby,colonists,recruitRim,reefBalance,reefDemand} from '../src/asset-studio/reef-settlement.js';
import {moveResident,holdGoby,gobyPoint} from '../src/asset-studio/reef-motion.js';
import {shellCover} from '../src/asset-studio/shelter-geometry.js';
import {connectPose} from '../src/asset-studio/fauna-joins.js';
import {drawResident,reefParts} from '../src/asset-studio/reef-form.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';

const save=value=>JSON.parse(JSON.stringify(value));
const near=(a,b,tol=1e-11)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const land=new Wetland(2187,undefined,null,1,initialRunup);
const level=coastalDatum(gulfTideState(land.climate));
const source='gulf:3';
function ecology(){
 const eco=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 eco.reset(2187,land.climate);
 return eco;
}
const reference=ecology(),sample=seedEncrusters(land,3,worldAtShore,null,reference,true);
const residents=rec=>rec.encrusters.filter(a=>a.reefMobile);
const animals=(rec,spec)=>residents(rec).filter(a=>a.speciesId===spec.id);
const valves=rec=>rec.encrusters.filter(a=>a.speciesId==='eastern-oyster');

test('encounters follow submerged shell perimeter, salinity, living support and larval supply',()=>{
 const b=sample.bases.find(b=>b.openReef&&!b.empty),shell=valves(sample).find(a=>a.baseId===b.id);
 const water=waterFood(reference,source);
 for(const spec of colonists){
  const rate=(salt,length,depth=1,wet=water,cement=true)=>{
   const base={...b,rim:{[spec.id]:{count:0,left:1}},salt};
   recruitRim(base,{...shell,len:length,cement},spec,1,b.y+depth,land,null,wet);
   return 1-base.rim[spec.id].left;
  };
  const r=rate(.58,.076);
  assert.ok(r>0&&r>rate(.58,.052)&&r>rate(1,.076));
  for(const missing of [rate(0,.076),rate(.52,.076,0),rate(.52,.001),
   rate(.52,.076,1,{...water,larvae:0}),rate(.52,.076,1,water,false)])assert.equal(missing,0);
 }
 assert.equal(residents(seedEncrusters(land,3,worldAtShore,null,reference,false)).length,0);
});

test('feeding spends local bottom food only with contact and returns unused mass and losses to sediment',()=>{
 const eco=ecology(),rec=save(sample),food=waterFood(eco,source);
 const total=()=>eco.resources.meiofauna+eco.resources.plankton+eco.resources.phytoplankton+
  eco.resources.sedimentFood+(rec.biodeposits??0)+rec.encrusters.reduce((s,a)=>s+a.massStock,0);
 const before=total(),diff=eco.marineBalance(),meals=eco.marineBudget.meals;
 const small=eco.foodAt('meiofauna',source);
 for(const spec of colonists){
  const a=save(animals(rec,spec)[0]);
  const meal=reefDemand(a,1,level,12,food);
  assert.ok(meal>0);
  const mass=a.massStock,waste=reefBalance(a,1,meal);
  near(mass+meal,a.massStock+waste,1e-16);
  assert.equal(reefDemand(a,1,level,12,food,false),0);
  assert.equal(reefDemand(a,1,level,12,{...food,oxygen:0}),0);
  assert.equal(reefDemand(a,1,level,12,{...food,[spec.food]:0}),0);
  assert.equal(reefDemand(a,1,a.y-a.height,12,food),0);
  assert.equal(reefDemand(a,1,level,0,food)>0,spec===flatback);
  a.carried=true;
  assert.equal(reefDemand(a,1,level,12,food),0);
  const final=a.massStock;
  near(reefBalance(a,a.life,0),final,1e-16);
  assert.ok(!a.alive);
 }
 for(let i=0;i<8;i++)stepEncrusters(rec,source,1/30,{land,seaLevel:level,ecology:eco,time:i/30,elapsedHours:.05});
 assert.ok(eco.marineBudget.meals>meals&&eco.foodAt('meiofauna',source)<small);
 near(total(),before);near(eco.marineBalance(),diff);
});

test('shelter needs clearance, an intact roof and a supporting floor, independent of detail',()=>{
 for(const spec of colonists){
  const a=save(animals(sample,spec).find(q=>q.refuge));
  const shell=save(valves(sample).find(b=>b.id===a.refuge.key));
  const ctx={land,time:0};
  assert.ok(smallWildlifeView({sectorRecords:new Map([[source,sample]])},land,spec.id,a));
  moveResident(a,1/60,ctx,level,[shell]);
  assert.ok(a.refuge);
  const before=save(a);
  for(const detail of [false,true]){
   const parts=reefParts(a,detail);
   assert.ok(parts.length>22&&parts.every(p=>p.materialId&&p.center.distanceTo(a)<2*a.len&&p.h*p.l*p.w>0));
   assert.equal(parts.filter(p=>p.materialId==='fauna-eye-gloss').length,a.swim?4:2);
  }
  assert.deepEqual(save(a),before);
  const tall=save(a);
  tall.height=2*tall.refuge.gap;
  tall.y=tall.bed+tall.height*.52;
  moveResident(tall,1/60,ctx,level,[shell]);
  assert.equal(tall.refuge,null);
  shell.carried=true;
  moveResident(a,1/60,ctx,level,[shell]);
  assert.equal(a.refuge,null);
  const y=a.y,floor=y-.13;
  moveResident(a,.05,{land:{height:()=>floor}},level,[]);
  assert.ok(a.y<y&&a.y>floor&&a.falling);
  if(a.stride)assert.equal(a.stride.contacts,0);
 }
});

const plain={height:()=>0};
function resting(spec){
 const a=save(animals(sample,spec)[0]);
 Object.assign(a,{x:0,y:.52*a.height,z:0,bed:0,bedY:0,yaw:0,vx:0,vy:0,vz:0,attention:null,
  alarm:0,coverGoal:null,refuge:null,gazeWeight:0,gazeYaw:0});
 delete a.stride;
 for(let i=0;i<15;i++)moveResident(a,1/60,{land:plain,time:i/60},.2,[]);
 return a;
}

test('a close approach draws the eyes before the spine or feet turn, then both animals stop',()=>{
 const player={x:0,y:.08,z:.03,vx:0,vz:0};
 for(const spec of colonists){
  const a=resting(spec),start=a.yaw;
  for(let i=0;i<200;i++){
   const time=1+i/60,old=a.yaw;
   moveResident(a,1/60,{time,land:plain,stimuli:{land:plain,time,player:i<25?player:null}},.2,[]);
   assert.ok(Math.abs(old-a.yaw)<.22);
   if(i===0){
    assert.equal(a.attention.kind,'player');
    assert.ok(a.alarm>.1&&a.gazeYaw>Math.abs(a.yaw-start));
   }
   if(i===24){
    assert.ok(a.z<-.25*a.len&&Math.abs(a.yaw-start)>.8);
    // The fish turns away. The crab can retreat watching the intruder.
    if(a.swim)assert.ok(a.yaw<0&&a.swim.stroke>.8&&a.swim.joints.some(j=>Math.abs(j.bend)>.05));
    else assert.ok(a.yaw>0&&a.stride.contacts>0);
   }
  }
  assert.ok(Math.hypot(a.vx,a.vz)<.0001&&a.alarm<.01&&!a.attention);
  if(a.swim)assert.ok(a.swim.stroke<.01);
  else assert.equal(a.stride.contacts,8);
 }
});

test('tail bends when held, water accepts the opposite impulse and dry fins cannot swim',()=>{
 const a=resting(goby),dry=save(a);
 const tip=gobyPoint(a,-.5),x=a.x,z=a.z;
 holdGoby(a,.16,1,{},.2);
 assert.ok(Math.hypot(tip.x-gobyPoint(a,-.5).x,tip.z-gobyPoint(a,-.5).z)>.004*a.len);
 assert.equal(a.x,x);assert.equal(a.z,z);
 assert.ok(a.swim.joints.every(j=>Math.abs(j.bend)<=.48));
 a.y=.08;a.vx=a.vz=0;
 const exchange=new WaterExchange({},.05);
 moveResident(a,.05,{land:plain,exchange,flow:{x:0,z:.24}},.2,[]);
 assert.ok(a.vz>.02);
 const [cell]=exchange.cells.values();
 near(cell.jz+a.vz*animalMass(a),0);near(cell.jx+a.vx*animalMass(a),0);
 dry.alarm=1;
 const old=dry.x;
 for(let i=0;i<25;i++)moveResident(dry,.025,{land:plain,flow:{x:.34,z:0}},-.1,[]);
 near(dry.x,old,1e-6);
});

test('two individuals can change sectors in hand, fall on release and resume after save and travel',()=>{
 const eco=ecology();
 const sim=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,smallBedWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const i of [2,3])sim.spawnSector(i,land,'gulf');
 const from=sim.sectorRecords.get(source);
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 const dest=()=>sim.sectorRecords.get('gulf:2');
 const moved=[];
 for(const spec of colonists){
  const a=animals(from,spec).find(q=>!q.refuge&&!q.falling);
  assert.ok(a);
  assert.equal(view.beginGrab(new Vector3().copy(a),.0004,a),1);
  const [x,z]=worldAtShore(land,-4,108+moved.length);
  view.moveGrab(new Vector3(x,.6,z));
  stepEncrusters(from,source,.06,ctx);
  assert.ok(a.carried&&a.alarm===1&&!a.refuge&&a.y===.6);
  if(a.stride)assert.ok(a.stride.held&&!a.stride.contacts);
  view.endGrab();
  assert.ok(!a.carried&&!from.encrusters.includes(a)&&dest().encrusters.includes(a));
  moved.push(a);
 }
 const step=()=>stepEncrusters(dest(),'gulf:2',.025,ctx);
 step();
 for(const a of moved)assert.ok(a.falling&&a.y>.5&&a.y<.6&&a.alarm>.5);
 const pose=a=>save([a.x,a.y,a.z,a.vx,a.vy,a.vz,a.yaw,a.age,a.stride??a.swim]);
 const find=()=>moved.map(a=>{
  const matches=residents(dest()).filter(b=>b.id===a.id);
  assert.equal(matches.length,1);
  return matches[0];
 });
 const opening=moved.map(pose);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 assert.deepEqual(find().map(pose),opening);
 // Let the bodies settle under drag. This drop crosses about 78 cm of water.
 const falling=find();
 for(let i=0;i<1200&&falling.some(a=>a.falling);i++)step();
 for(let i=0;i<30;i++)step();
 for(const a of find()){
  assert.ok(a.alive&&a.alarm<.01&&!a.falling,a.speciesId+' '+(a.y-a.bed));
  if(a.stride)assert.ok(a.stride.contacts>=3);
 }
 const settled=find().map(pose);
 sim.ensureSectorsAround(...worldAtShore(land,152,1500),land);
 assert.ok(!dest());
 sim.spawnSector(2,land,'gulf');
 assert.deepEqual(find().map(pose),settled);
});

test('a longer tidal history retains age spread, patchiness and the association with shell cover',t=>{
 const avg=v=>v.reduce((s,x)=>s+x,0)/v.length;
 const spread=v=>Math.sqrt(avg(v.map(x=>(x-avg(v))**2)));
 // Include flooded and exposed stretches. Hold the external nutrient
 // boundary fixed as both the shore relief and local tides vary.
 const worlds=[[2187,[1,3,4,5,6,-2]],[704,[2,5,6]],[123,[-8,-6,1]],[491,[-7,2]]]
  .map(([s,sites])=>[new Wetland(s,undefined,null,1,initialRunup),sites]);
 function census(years){
  const counts=[[],[]],groups=[[],[]];
  for(const [land,sites] of worlds)for(const i of sites){
   const level=coastalDatum(gulfTideState(land.climate));
   const rec=seedEncrusters(land,i,worldAtShore);
   seedOysters(rec,land,i,worldAtShore,reference,years,true);
   const shells=valves(rec);
   colonists.forEach((spec,j)=>{
    const group=animals(rec,spec);
    counts[j].push(group.length);
    for(const a of group){
     const hidden=!!a.refuge;
     if(years===5)for(let n=1;n<=16;n++)moveResident(a,.125,{land,time:n*.125},level,shells);
     groups[j].push({age:a.age,length:a.len,hidden,later:!!a.refuge});
    }
   });
  }
  return groups.map((v,j)=>{
   const ages=v.map(a=>a.age),lengths=v.map(a=>a.length);
   const shelteredAge=v.map(a=>a.age*Number(a.hidden));
   return {n:v.length,counts:counts[j],mean:avg(ages),sigma:spread(ages),length:avg(lengths),
    under:v.filter(a=>a.hidden).length,later:v.filter(a=>a.later).length,
    joint:avg(shelteredAge),error:spread(shelteredAge)/Math.sqrt(v.length-1)};
  });
 }
 const opening=census(5),control=census(8);
 t.diagnostic(JSON.stringify({opening,control}));
 for(const [j,a] of opening.entries()){
  const b=control[j];
  assert.ok(a.n>=10&&Math.abs(a.n-b.n)<.25*a.n&&spread(a.counts)>1);
  assert.ok(a.mean>150&&a.sigma>120&&Math.abs(a.mean-b.mean)<100&&Math.abs(a.sigma-b.sigma)<90);
  assert.ok(a.under>.25*a.n&&a.under<a.n&&Math.abs(a.under-a.later)<.15*a.n);
  // Compare the joint moment at the precision of the two cohorts.
  // Empty stretches and the rarer swimmers make this a coarse check.
  assert.ok(Math.abs(a.joint-b.joint)<2.5*Math.hypot(a.error,b.error));
  assert.ok(Math.abs(a.length-b.length)<.12*a.length);
 }
});

test('a valve approached from above supports the body and its removal releases the load',()=>{
 const shell={...valves(sample)[0],x:0,y:.016,z:0,nx:0,ny:1,nz:0,len:.11,height:.032,width:.072,openness:.86};
 const top=Math.max(...shellCover(shell).map(p=>p.shape.height(0,0)));
 for(const spec of colonists){
  const a=resting(spec);
  a.y=top+.025;
  for(let i=0;i<170;i++)moveResident(a,1/60,{land:plain,time:i/60},.2,[shell]);
  assert.ok(a.y>top&&a.y<top+a.height&&!a.refuge&&!a.falling);
  const prior=a.y;
  moveResident(a,.05,{land:plain,time:3},.2,[]);
  assert.ok(a.y<prior&&a.falling);
 }
});

test('connecting adjacent limbs preserves the body-space pigment frame',()=>{
 for(const spec of colonists){
  const a=resting(spec),rows=[];
  drawResident(a,80,rows,(out,cx,cy,cz,ax,ay,az,sx,sy,sz,thirdRatio,r,g,b,density,soft,wet,rough,metal,trans)=>{
   const part={cx,cy,cz,ax,ay,az,sx,sy,sz,thirdRatio,r,g,b,density,soft,wet,rough,metal,trans};
   out.push(part);
   return part;
  });
  connectPose(rows,0,a.len);
  const frames=rows.filter(p=>p.reefPigment);
  assert.ok(frames.length&&frames.every(p=>!p.mate&&p.reefPigment.every(Number.isFinite)));
 }
});
