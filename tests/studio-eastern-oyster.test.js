import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {seedOysters,immersion,spatMass} from '../src/asset-studio/eastern-oyster.js';
import {valves} from '../src/asset-studio/oyster-form.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {Passage} from '../src/asset-studio/shelter-geometry.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';

const key='gulf:1',id='eastern-oyster';
const oysters=rec=>rec.encrusters.filter(a=>a.speciesId===id);
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const rec=seedEncrusters(land,1,worldAtShore,null,eco);
 const ctx={land,ecology:eco,elapsedHours:.002,seaLevel:.4};
 const step=(n=1,cuts)=>{for(let i=0;i<n;i++)stepEncrusters(rec,key,.025,ctx,cuts);};
 return {land,eco,rec,ctx,step};
}
const mean=x=>x.reduce((a,b)=>a+b)/x.length;

test('settlers share finite rock and tidal history through turnover, restoration and detail changes',t=>{
 const {land,eco,rec}=beach();
 const bare=seedEncrusters(land,1,worldAtShore);
 assert.deepEqual(rec.bases.filter(b=>!b.oyster),bare.bases);
 const level=coastalDatum(gulfTideState(land.climate));
 for(const a of oysters(rec)){
  const b=rec.bases.find(b=>b.id===a.baseId);
  close(a.wet,immersion(a,level));
  close(a.y-.5*a.ny*a.height,b.y);
  const [cup]=valves(a),normal=new Vector3(a.nx,a.ny,a.nz);
  const radius=Math.hypot(normal.dot(cup.x)*cup.l,normal.dot(cup.y)*cup.h,normal.dot(cup.z)*cup.w);
  close(normal.dot(cup.center.clone().sub(b)),radius);
  assert.ok(a.len<=b.diameter&&a.age>0&&a.alive);
  for(const other of rec.bases)if(other!==b)assert.ok(Math.hypot(b.x-other.x,b.z-other.z)>=.53*(b.diameter+other.diameter));
 }
 const sim={land,sectorRecords:new Map([[key,rec]])};
 const {subject}=smallWildlifeView(sim,land,id,{x:0,z:0});
 assert.equal(subject.speciesId,id);
 const copy=structuredClone(rec);
 const near=collectFaunaEllipsoids(sim,subject,5,[],null,null,1,600);
 const far=collectFaunaEllipsoids(sim,{...subject,y:3},5,[],null,null,1,100);
 assert.equal(near.filter(e=>e.valve&&e.bedAligned).length,2*oysters(rec).length);
 assert.ok(!far.some(e=>e.valve)&&far.length);
 assert.deepEqual(copy,rec);
 const saved=JSON.parse(JSON.stringify(rec));
 changeFood(eco,'plankton',key,-1);
 seedOysters(bare,land,1,worldAtShore,eco);
 assert.equal(oysters(bare).length,0);
 assert.deepEqual(oysters(seedEncrusters(land,1,worldAtShore,saved,eco)),oysters(rec));
 const state=beach();
 function sample(years){
  const counts=[],length=[],age=[];
  for(let i=-12;i<12;i++){
   const region=seedEncrusters(land,i,worldAtShore);
   seedOysters(region,land,i,worldAtShore,state.eco,years);
   const animals=oysters(region);
   counts.push(animals.length);
   for(const a of animals){length.push(a.len*1000);age.push(a.age/8760);}
  }
  const size=mean(length),yearsOld=mean(age);
  const sd=Math.sqrt(mean(length.map(x=>(x-size)**2)));
  const cov=mean(length.map((x,i)=>(x-size)*(age[i]-yearsOld)));
  return {counts,size,sd,yearsOld,cov};
 }
 const start=sample(5),later=sample(20);
 t.diagnostic(JSON.stringify({start,later}));
 assert.ok(start.counts.some(n=>n===0)&&start.counts.some(n=>n>5));
 assert.ok(start.counts.every((n,i)=>Math.abs(n-later.counts[i])<=5));
 assert.ok(Math.abs(start.size-later.size)<5&&Math.abs(start.sd-later.sd)<4);
 assert.ok(start.cov>0&&later.cov>0&&Math.abs(start.yearsOld-later.yearsOld)<.5);
});

test('valve motion gates local filtration and conserves food through burial, mortality and settlement',()=>{
 const {land,eco,rec,ctx,step}=beach();
 rec.encrusters=oysters(rec);
 rec.bases=rec.bases.filter(b=>b.oyster);
 const a=rec.encrusters[0],base=rec.bases.find(b=>b.id===a.baseId);
 const mass=()=>eco.resources.plankton+eco.resources.phytoplankton+eco.resources.sedimentFood+
  (rec.biodeposits??0)+rec.encrusters.reduce((s,b)=>s+b.massStock,0);
 const food=()=>eco.foodAt('phytoplankton',key);
 const original=mass(),initial=food(),adjacent=eco.foodAt('phytoplankton','gulf:2');
 ctx.seaLevel=-1;step(50);
 close(food(),initial);
 const [cup,lid]=valves(a);
 close(cup.x.angleTo(lid.x),0);
 ctx.seaLevel=.4;step(110);
 assert.ok(food()<initial&&a.openness>.85&&valves(a)[1].x.angleTo(cup.x)>.1);
 close(eco.foodAt('phytoplankton','gulf:2'),adjacent);
 close(eco.marineBalance());close(mass(),original);
 ctx.land={height:()=>1};
 const wet=food();step(30);
 close(food(),wet);assert.ok(a.openness<.01);
 ctx.land=land;
 const oxygen=changeFood(eco,'marineOxygen',key,-1);
 step(50);close(food(),wet);
 changeFood(eco,'marineOxygen',key,-oxygen);
 a.life=a.age;
 step();
 assert.ok(!a.alive&&base.empty&&!rec.encrusters.includes(a));
 const n=base.cohort,plankton=eco.resources.plankton;
 ctx.elapsedHours=4;
 for(let i=0;i<3000&&base.empty;i++)step();
 const recruit=rec.encrusters.find(b=>b.baseId===base.id);
 assert.ok(recruit&&recruit.id!==a.id&&base.cohort===n+1&&recruit.len>=.004);
 assert.ok(plankton-eco.resources.plankton>=spatMass*.999);
 close(mass(),original);close(eco.marineBalance());
 step(1,{[base.tile]:{[base.joint]:null}});
 assert.ok(base.broken&&!recruit.cement);
});

test('a live amphipod reaches a gap on a projecting ledge and flees when the shell lifts',t=>{
 const {land,rec}=beach();
 const sim={agents:[],sectorRecords:new Map([[key,rec]])},geo=new Shelters();
 geo.begin(sim,land,.5);
 const s=bedById.get('sand-amphipod');
 const pod=len=>({id:3,bedAnimal:true,yaw:0,speciesId:s.id,guild:s.pool,len,width:s.width*len,height:s.height*len});
 for(const a of oysters(rec)){
  const parts=geo.nearby(a.x,a.z,.36),c=parts.find(e=>e.key===a.id);
  const v=pod(s.span),pass=new Passage(geo,v,parts);
  const x=c.x+1.32*c.ax,z=c.z+1.32*c.az,bedY=pass.floor(x,z);
  if(!pass.fit(x,z)||pass.fit(x,z,true))continue;
  Object.assign(v,{x,z,bedY,y:bedY+v.height/2});
  for(let i=0;i<48&&!v.refuge;i++)if(!geo.step(v,.025,1+i*.025,true,false))break;
  if(v.refuge?.key!==a.id)continue;
  t.diagnostic(JSON.stringify({gap:v.refuge.gap,height:v.height}));
  assert.ok(v.refuge.gap>=v.height&&v.refuge.kind==='shell'&&v.bedY>land.height(v.x,v.z));
  assert.ok(!new Passage(geo,pod(6*s.span),parts).fit(v.x,v.z,true));
  a.carried=true;
  geo.begin(sim,land,.5);
  geo.step(v,.025,3,true,false);
  assert.ok(!v.refuge&&v.coverRun);
  return;
 }
 assert.fail('No shell edge could be reached');
});

test('a hand can pull a single oyster free, release it, move away and return to the same animal',()=>{
 const {land,eco}=beach(),sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{spectralWildlife:true,sketchWildlife:true,smallBedWildlife:true,habitatTravel:true,ecology:eco});
 function load(along){
  sim.ensureSectorsAround(...worldAtShore(land,152,along),land);
  sim.syncCalendar(land);
 }
 load(51);
 const [a,b]=oysters(sim.sectorRecords.get(key));
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const anchor=new Vector3().copy(a);
 assert.equal(view.beginGrab(anchor,.001),1);
 view.moveGrab(anchor.clone().addScalar(.00005));
 assert.ok(a.carried&&a.cement&&!b.carried);
 const [x,z]=worldAtShore(land,-3,108);
 view.moveGrab(new Vector3(x,.6,z));
 assert.ok(!a.cement&&a.carried);
 view.endGrab();
 const moved=()=>oysters(sim.sectorRecords.get('gulf:2')).find(v=>v.id===a.id);
 assert.equal(moved(),a);
 assert.ok(!a.carried&&a.falling&&a.alarm>0);
 sim.step(.04,land,null,null,eco);
 assert.ok(a.y<.6&&a.y>.5);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 const loose=moved();
 assert.ok(loose.falling&&!loose.cement&&loose.id===a.id);
 close(loose.y,a.y);close(loose.alarm,a.alarm);
 const ctx={land,ecology:eco,elapsedHours:.002,seaLevel:.5};
 for(let i=0;i<500;i++)stepEncrusters(sim.sectorRecords.get('gulf:2'),'gulf:2',.025,ctx);
 assert.ok(!loose.falling&&loose.openness>.9&&loose.state==='filtering');
 close(loose.y,loose.bedY+.5*loose.height);
 load(1950);sim.time+=35;load(51);
 close(moved().x,x);close(moved().age,loose.age);
 assert.ok(!oysters(sim.sectorRecords.get(key)).some(o=>o.id===a.id));
});
