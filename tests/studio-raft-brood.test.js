import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {exportLarvae,firstWidth,incubation} from '../src/asset-studio/raft-brood.js';
import {drawSwimmer} from '../src/asset-studio/raft-forms.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {openRaftHabitat,swimPatch,rememberSwimmers,driftCensus,rehomeSwimmers} from '../src/asset-studio/raft-fauna.js';
import {ageSwimmerCrab,swimmer} from '../src/asset-studio/raft-molt.js';
import {departure,capacity,requestMeal,settleMeals} from '../src/asset-studio/raft-feeding.js';
import {originError,ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
const key='gulf:0';
function coast(seed=2187,speed=0,plankton){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-3,shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const sea={seaLevel:0,height:()=>0};
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.waterTempC=25;
 if(plankton!=null){
  eco.resources.plankton=plankton;
  eco.marineBudget=marineBudget(eco);
 }
 const r=eco.origins.rafts,rec={sectorIdx:0};
 r.transport={along:0,inland:speed,windSpeed:6.8,alongWind:0,onshoreWindMs:6.8,waveEnergy:.77};
 r.field=driftField(seed);advanceDrift(r.field,96/ecologyHoursPerSecond,r.transport);
 const ctx={land,ecology:eco,sea,time:0,worldAtShoreFn:worldAtShore,seaLevel:0};
 openRaftHabitat(rec,ctx);
 function tick(dt=.05){
  r.inland+=r.transport.inland*dt;
  advanceDrift(r.field,dt,r.transport);
  ctx.raftCurrent=null;ctx.time+=dt;
  ctx.elapsedHours=dt*ecologyHoursPerSecond;
  eco.ecoHours+=ctx.elapsedHours;
  swimPatch(rec,ctx,dt);
 }
 return {land,sea,rec,eco,r,ctx,tick};
}
function pair(){
 const w=coast(0),{rec,r,land,ctx,eco}=w;
 const [f,m]=['F','M'].map(sex=>rec.raftAnimals.find(a=>a.paddles&&a.stage==='adult'&&a.sex===sex));
 rec.raftAnimals=[f,m];rec.crabLarvae=[];
 r.offshore=r.approach=0;r.opening=0;r.transport={along:0,inland:0,windSpeed:0,alongWind:0,onshoreWindMs:0,waveEnergy:0};
 const [x,z]=worldAtShore(land,-35,23);
 for(const [i,a] of [f,m].entries()){
  Object.assign(a,{x:x+.235*i,y:-.13,z,yaw:i?-.5:2.8,vx:0,vy:0,vz:0,foodSector:key});
  for(const leg of a.motor.legs)leg.grip=null;
  a.motor.load=0;
 }
 // Give the female one day of submerged feeding at rest.
 ctx.elapsedHours=.5;
 for(let i=0;i<48;i++){
  const meals=new Map();
  eco.ecoHours+=.5;
  for(const a of [f,m]){
   ageSwimmerCrab(a,ctx,rec);
   requestMeal(meals,a,null,ctx);
  }
  settleMeals(meals,eco);
 }
 return {...w,f,m};
}

const near=(v,w=0,tol=1e-11)=>assert.ok(Math.abs(v-w)<tol,v+' versus '+w);
function check(eco,rec){
 const b=eco.origins.rafts.visitors[swimmer.id];
 const live=rec.raftAnimals.filter(a=>a.paddles&&a.alive);
 near(b.tissue,live.reduce((sum,a)=>sum+animalMass(a)/PATCH_COUNT,0));
 near(b.stored,live.reduce((sum,a)=>sum+capacity(a)*a.nutrition.fill,0));
 near(b.larvae,rec.crabLarvae.reduce((s,q)=>s+q.mass,0));
 near(originError(eco.origins));
 near(eco.marineBalance(),0,1e-9);
}

function brood(){
 const w=pair();
 for(let n=0;n<130&&w.f.shellCycle.incubation==null;n++)w.tick();
 assert.equal(w.f.shellCycle.incubation,0);
 return w;
}

// The archive advances all animals in a parcel on half-hour biological
// steps, retaining the active solver's trophic accounts.
function passage(w,hours){
 const {land,eco,ctx,rec}=w;
 const copy=structuredClone(rememberSwimmers(rec,land,eco,true));
 const archive=new Map([[key,copy]]);
 eco.ecoHours+=hours;
 driftCensus(archive,eco,ctx);
 openRaftHabitat(rec,ctx,archive.get(key));
 check(eco,rec);
}

test('both swimmers have to face each other through open water for three continuous seconds',()=>{
 const {tick,land,f,m,eco,rec,ctx}=pair();
 const gap=()=>Math.hypot(f.x-m.x,f.z-m.z);
 const start=gap(),yaw=f.yaw,before=f.shellCycle.broods;
 tick();
 assert.ok(Math.abs(f.yaw-yaw)<.2);
 assert.equal(f.attention.id,m.id);
 assert.equal(m.attention.id,f.id);
 for(let i=0;i<45;i++)tick();
 assert.ok(gap()<start&&f.pairing.seconds>0&&f.pairing.seconds<2);
 assert.equal(f.stateLabel,'facing a mate');
 const position={x:(f.x+m.x)/2,y:f.y,z:f.z};
 setBarriers(land,null,{version:1,islands:[{packets:[{position,radius:.006}]}]});
 tick();
 assert.equal(f.pairing,null);
 setBarriers(land);
 for(let i=0;i<32;i++)tick();
 assert.ok(f.pairing?.seconds>0);
 const copy={sectorIdx:0};
 openRaftHabitat(copy,ctx,structuredClone(rememberSwimmers(rec,land,eco,false)));
 assert.deepEqual(copy.raftAnimals[0].pairing,f.pairing);
 m.carried=true;
 tick();assert.equal(f.pairing,null);
 m.carried=false;
 for(let i=0;i<59;i++)tick();
 assert.equal(f.shellCycle.broods,before);
 for(let i=0;i<70&&f.shellCycle.broods===before;i++)tick();
 assert.equal(f.shellCycle.broods,before+1);
 assert.equal(f.shellCycle.incubation,0);
 check(eco,rec);
});

test('a brood carries real mass, feeds in suspension and yields separate swimming crabs',t=>{
 const w=brood(),{eco,rec,ctx,land}=w;
 const mother=w.f,eggs=mother.shellCycle.eggKg;
 const dry=structuredClone(mother);
 delete dry.shellCycle.incubation;
 dry.shellCycle.eggKg=0;
 near(animalMass(mother)-animalMass(dry),eggs);
 const draw=(a,detail)=>{
  const rows=[],put=(out,...v)=>{assert.ok(v.every(Number.isFinite));out.push(v);};
  drawSwimmer(a,rows,put,put,detail);
  return rows;
 };
 const snapshot=structuredClone(mother);
 for(const detail of [false,true])assert.ok(draw(mother,detail).length>draw(dry,detail).length);
 assert.deepEqual(mother,snapshot);
 const old=mother.width;
 passage(w,8*24);
 assert.equal(rec.raftAnimals[0].width,old);
 assert.equal(rec.crabLarvae.length,0);
 assert.ok(rec.raftAnimals[0].shellCycle.incubation>0);
 passage(w,24);
 const q=rec.crabLarvae[0];
 assert.ok(q.count>0&&q.mass>0);
 assert.equal(rec.raftAnimals[0].shellCycle.eggKg,0);
 eco.startShoreBudget();
 check(eco,rec);
 const saved=structuredClone(rememberSwimmers(rec,land,eco,false));
 openRaftHabitat(rec,ctx,saved);
 assert.deepEqual(rec.crabLarvae,[q]);
 const stock=eco.resources.plankton;
 passage(w,14*24);
 assert.ok(eco.resources.plankton<stock);
 const older=rec.crabLarvae[0];
 assert.ok(older.count<q.count&&older.mass/older.count>q.mass/q.count);
 passage(w,6*24);
 assert.equal(rec.crabLarvae.length,0);
 const recruits=rec.raftAnimals.filter(a=>a.id.startsWith(q.id+'/'));
 assert.ok(recruits.length>=2);
 assert.equal(new Set(recruits.map(a=>a.id)).size,recruits.length);
 assert.ok(recruits.every(a=>a.stage==='juvenile'&&a.width>=firstWidth&&a.motor.legs.length===6));
 const a=recruits[0],other=recruits[1];
 assert.notEqual(a.motor,other.motor);
 const sim=new CoastalFaunaSim(0);
 sim.land=land;sim.sectorRecords=new Map([[key,rec]]);
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const target=new Vector3(a.x,a.y,a.z);
 assert.equal(view.beginGrab(target,.006),1);
 assert.ok(a.carried&&!other.carried);
 view.moveGrab(target.add(new Vector3(0,.33,0)));
 view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm);
 w.tick();assert.equal(a.state,'escaping');
 const [x,z]=worldAtShore(land,-22,55);
 const dest={sectorIdx:1,raftAnimals:[]};
 sim.sectorRecords.set('gulf:1',dest);
 Object.assign(a,{x,z});
 rehomeSwimmers(sim);
 assert.ok(dest.raftAnimals.includes(a)&&!rec.raftAnimals.includes(a));
 t.diagnostic(JSON.stringify({eggsMg:eggs*1e6,hatch:q.count,day23:older.count,day29:recruits.length,
  error:originError(eco.origins)}));
});

test('a clutch carried out of sight hatches once in live water on either side of a save',()=>{
 const w=brood(),{land,eco,ctx,rec}=w;
 passage(w,incubation-.025*ecologyHoursPerSecond);
 assert.equal(rec.crabLarvae.length,0);
 const saved=structuredClone(rememberSwimmers(rec,land,eco,false));
 const snapshot=eco.snapshot();
 const next=()=>{
  const mother=rec.raftAnimals[0];
  assert.ok(mother.shellCycle.eggKg>0);
  for(let i=0;i<8;i++){
   w.tick();
   assert.equal(rec.crabLarvae.length,1);
   if(!i)assert.equal(mother.shellCycle.eggKg,0);
   assert.equal(mother.shellCycle.incubation,undefined);
   check(eco,rec);
  }
  return structuredClone(rec.crabLarvae[0]);
 };
 const direct=next();
 eco.restore(snapshot);
 ctx.time-=8*.05;
 openRaftHabitat(rec,ctx,saved);
 assert.deepEqual(next(),direct);
});

test('a missing mate, interrupted oxygen, lost plankton and export each limit recruitment',()=>{
 const solo=pair();
 solo.m.carried=true;
 for(let i=0;i<120;i++)solo.tick();
 assert.equal(solo.f.shellCycle.incubation,undefined);
 for(const reason of ['marineOxygen','plankton','outflow','eviction']){
  const w=brood(),{eco,rec,r}=w;
  if(reason==='marineOxygen'){
   eco.resources.marineOxygen=.02;
   eco.marineBudget=marineBudget(eco);
   passage(w,24*12);
   assert.equal(rec.raftAnimals.length+rec.crabLarvae.length,0);
   continue;
  }
  passage(w,24*9);
  const q=rec.crabLarvae[0],b=r.visitors[swimmer.id];
  for(const a of rec.raftAnimals)departure(a,eco);
  rec.raftAnimals=[];
  const before=b.departures;
  if(reason==='eviction'){
   exportLarvae(rec,eco);
   assert.equal(rec.crabLarvae.length,0);
   exportLarvae(rec,eco);
   near(b.departures-before,q.mass);
   near(b.larvae);near(originError(eco.origins));
   continue;
  }
  if(reason==='plankton'){
   eco.resources.plankton=.02;
   eco.marineBudget=marineBudget(eco);
  }else r.inland-=95;
  passage(w,24*24);
  near(b.departures-before,reason==='outflow'?q.mass:0);
  assert.equal(rec.raftAnimals.length+rec.crabLarvae.length,0);
 }
});

test('brood losses, senescence and old checkpoints each account for one body',()=>{
 const {eco,rec,ctx,land,f,m}=brood();
 const b=eco.origins.rafts.visitors[swimmer.id];
 const amount=animalMass(f)/PATCH_COUNT+capacity(f)*f.nutrition.fill;
 f.age=f.shellCycle.lifespan-.01;
 const snapshot=structuredClone(rememberSwimmers(rec,land,eco,false));
 for(const k of ['sex','age'])delete snapshot.raftAnimals[1][k];
 for(const k of ['lifespan','eggKg','broods'])delete snapshot.raftAnimals[1].shellCycle[k];
 openRaftHabitat(rec,ctx,snapshot);
 const [restored,male]=rec.raftAnimals;
 assert.equal(male.sex,m.sex);
 assert.ok(male.shellCycle.lifespan>male.age);
 const returned=b.waste+b.overflow;
 ctx.elapsedHours=.05;
 ageSwimmerCrab(restored,ctx,rec);
 assert.equal(restored.deathCause,'senescence');
 near(b.waste+b.overflow-returned,amount);
 departure(restored,eco);
 assert.equal(rec.crabLarvae.length,0);
 check(eco,rec);
});

test('a first survey can already have young siblings at different molts from earlier hatches',()=>{
 const young=rec=>rec.raftAnimals.filter(a=>a.paddles&&a.width<swimmer.min);
 const widths=[];
 for(const seed of [48,1]){
  const {rec,land,ctx,eco,tick}=coast(seed,.22);
  const siblings=young(rec);
  assert.ok(siblings.length>=2);
  const a=siblings[0];
  assert.ok(rec.raftAnimals.some(m=>m.sex==='F'&&a.id.startsWith('hatch/'+m.id+'/')));
  assert.ok(a.age>0&&a.shellCycle.built>0);
  widths.push(a.width);
  tick();
  check(eco,rec);
  const copy=structuredClone(rememberSwimmers(rec,land,eco,true));
  openRaftHabitat(rec,ctx,copy);
  const rows=list=>list.map(b=>[b.id,b.age,b.width,b.shellCycle.built]);
  assert.deepEqual(rows(young(rec)),rows(siblings));
  tick();
  check(eco,rec);
  assert.equal(young(coast(seed,.22,.02).rec).length,0);
 }
 assert.equal(widths[0],firstWidth);
 assert.ok(widths[1]>firstWidth);
});

// At the live inlet the stock has a mixed age distribution. Replace
// the full passage in 36 hours, replenishing only its food and oxygen.
test('opening age, growth and reproductive state survive replacement at the same inlet',
 {skip:!process.env.BARDO_COASTAL_ENDURANCE},t=>{
 const groups=[[],[]],hatches=[0,0];
 for(let seed=0;seed<12;seed++){
  const {tick,eco,rec,land}=coast(seed,.22);
  const initial=new Set(rec.raftAnimals.map(a=>a.id)),stock={...eco.resources};
  function survey(i){
   for(const a of rec.raftAnimals.filter(a=>a.paddles)){
    assert.ok(a.age<a.shellCycle.lifespan);
    if(a.shellCycle.incubation!=null)assert.ok(a.sex==='F'&&a.stage==='adult'&&!a.softHours);
    groups[i].push({width:1000*a.width,age:a.age/24,adult:Number(a.stage==='adult'),
     incubating:Number(a.shellCycle.incubation!=null),inshore:Number(land.shoreDistance(a.x,a.z)>-44)});
   }
   hatches[i]+=rec.crabLarvae.length;
  }
  survey(0);
  for(let i=1;i<=3600;i++){
   tick(.125);
   if(i%6)continue;
   for(const sector of [key,'gulf:-1','gulf:1'])for(const source of ['raftFilm','plankton','marineOxygen']){
    const gain=changeFood(eco,source,sector,(stock[source]-eco.foodAt(source,sector))/PATCH_COUNT);
    if(source==='marineOxygen')eco.marineBudget.oxygenGain+=gain;
    else eco.marineBudget.imports+=gain;
   }
  }
  survey(1);
  assert.ok(!rec.raftAnimals.some(a=>initial.has(a.id)));
  check(eco,rec);
 }
 const stats=groups.map((rows,i)=>{
  const mean=f=>rows.reduce((s,r)=>s+f(r),0)/rows.length;
  const moments=k=>{
   const m=mean(r=>r[k]);
   return [m,Math.sqrt(mean(r=>(r[k]-m)**2))];
  };
  const age=moments('age'),width=moments('width');
  const correlation=mean(r=>(r.age-age[0])*(r.width-width[0]))/(age[1]*width[1]);
  return {n:rows.length,age,width,correlation,adult:mean(r=>r.adult),incubating:mean(r=>r.incubating),
   inshore:mean(r=>r.inshore),hatches:hatches[i]};
 });
 t.diagnostic(JSON.stringify(stats));
 for(const s of stats)assert.ok(s.correlation>.55&&s.age[1]>0&&s.width[1]>0&&s.adult>0&&s.inshore>0&&s.inshore<1);
 for(const k of ['age','width']){
  const [a,b]=stats;
  const error=Math.hypot(a[k][1]/Math.sqrt(a.n),b[k][1]/Math.sqrt(b.n));
  assert.ok(Math.abs(a[k][0]-b[k][0])<4*error);
 }
});
