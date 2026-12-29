import test from 'node:test';
import assert from 'node:assert/strict';
import {randomSequence} from '../src/asset-studio/family.js';
import {developFilefish,ageFilefish,planehead,pelagicLength,standardLength,filefishPassage,eggMass} from '../src/asset-studio/filefish-life.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {openRaftHabitat,swimPatch,rememberSwimmers,driftCensus} from '../src/asset-studio/raft-fauna.js';
import {startMotor,tailShape} from '../src/asset-studio/raft-motion.js';
import {parcelVelocity} from '../src/asset-studio/raft-habitat.js';
import {admit,biomass,incomingNutrition,capacity,requestMeal,settleMeals,upperLip} from '../src/asset-studio/raft-feeding.js';
import {originError,ecologyHoursPerSecond,visitorBudget} from '../src/asset-studio/coastal-origins.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
const key='gulf:0';
function coast(seed=2187,speed=0){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-3,shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const sea={seaLevel:0,height:()=>0};
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.waterTempC=25;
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
const near=(x,y=0,e=1e-12)=>assert.ok(Math.abs(x-y)<e,`${x} vs ${y}`);
function stats(rows){
 const mean=f=>rows.reduce((sum,a)=>sum+f(a),0)/rows.length;
 function moments(f){
  const m=mean(f);
  return [m,Math.sqrt(mean(a=>(f(a)-m)**2))];
 }
 const mm=a=>standardLength(a.len)*1000,days=a=>a.age/24;
 const size=moments(mm),age=moments(days);
 const reserve=rows[0]?.nutrition?moments(a=>a.nutrition.fill):undefined;
 const corr=mean(a=>(days(a)-age[0])*(mm(a)-size[0]))/(size[1]*age[1]);
 return {n:rows.length,size,age,reserve,corr,small:mean(a=>Number(mm(a)<25))};
}

function survey(n,from,span){
 const random=randomSequence(7171),rows=[];
 for(let i=0;i<n;i++){
  const day=from+i/n*span;
  const phase=random()*6.28;
  const len=pelagicLength(random(),phase,{barrierWildlife:true,season:{day}});
  const fish={len,phase};
  developFilefish(fish);
  assert.ok(fish.age>0&&fish.age<fish.file.lifespan&&!fish.file.settled);
  rows.push(fish);
 }
 return stats(rows);
}

test('May to August Gulf lengths and seasonality use the size of the growing swimmer',t=>{
 const a={};
 startMotor(a);
 near(standardLength(1),upperLip[0]-tailShape(a.motor).x);
 const sample=survey(24600,121,123);
 t.diagnostic(JSON.stringify(sample));
 // Bortone et al. mean, then the independent Wells and Rooker small-fish share.
 near(sample.size[0],20.8,1);
 near(sample.small,.75,.04);
 assert.ok(sample.size[1]>6&&sample.size[1]<12&&sample.corr>.98);
 assert.ok(survey(800,121,31).size[0]>survey(800,182,31).size[0]);
 const rank=day=>pelagicLength(.3,1.7,{barrierWildlife:true,season:{day}});
 near(rank(4),rank(369));
 near(rank(4),pelagicLength(.3,1.7,{barrierWildlife:true,season:{day:5}},24));
 assert.ok(rank(4)>rank(200));
 near(pelagicLength(.5,1.7,{}),.060);
});

function specimen(ctx,len){
 const [x,z]=worldAtShore(ctx.land,-32,21);
 const a={speciesId:planehead.id,id:'swimmer',len,phase:.31,width:planehead.width*len,pace:planehead.pace*len,
  foodSector:key,stamina:1,alive:true,x,y:-.2,z,level:0,bedY:-3,yaw:0,vx:0,vy:0,vz:0};
 startMotor(a);
 developFilefish(a);
 incomingNutrition(a,ctx.ecology);
 return a;
}

test('opening hours use the same growth and oxygen limits as travel and are paid for only once',()=>{
 const {ctx,eco}=coast();
 const a=specimen(ctx,.022),initial=structuredClone(a),live=structuredClone(a);
 const hours=30.25,prior=structuredClone(eco.resources);
 assert.ok(filefishPassage(a,eco,hours));
 near(a.age,initial.age+hours);
 assert.ok(a.len>initial.len);
 assert.deepEqual(eco.resources,prior);
 assert.ok(!a.nutrition.counted&&!a.file.counted);
 const b=admit(a,eco);
 near(b.imports,biomass(a)+capacity(a)*a.nutrition.fill);
 for(let h=hours;h>0;h-=.5){
  ctx.elapsedHours=Math.min(h,.5);
  ageFilefish(live,{},ctx,[live]);
  const meals=new Map();
  requestMeal(meals,live,null,ctx);
  settleMeals(meals,eco);
 }
 near(a.age,live.age);
 near(a.len,live.len);
 near(originError(eco.origins));
 near(eco.marineBalance(),0,1e-9);
 const {eco:poor,ctx:water}=coast();
 poor.resources.plankton=.02;
 const hungry=specimen(water,.022);
 assert.ok(filefishPassage(hungry,poor,hours));
 near(hungry.len,initial.len);
 assert.ok(hungry.nutrition.fill<a.nutrition.fill);
 assert.ok(!filefishPassage(hungry,poor,30));
 poor.resources.marineOxygen=.02;
 assert.ok(!filefishPassage(specimen(water,.022),poor,4));
});

test('a widening beak shares one ration across prey sizes and still needs real twig contact',()=>{
 const meal=(len,contact=true,remove)=>{
  const {ctx,eco}=coast();
  const a=specimen(ctx,len);
  a.nutrition.fill=.45;
  ctx.elapsedHours=.5;
  const x=a.x+.522*len,y=a.y-.1305*len,z=a.z;
  const twig={x,y,z,r:.15,stems:[{a:[x,y-.02,z],b:[x,y+.02,z],r:.001}]};
  const meals=new Map();
  requestMeal(meals,a,contact?twig:null,ctx);
  const spent=.45-a.nutrition.fill;
  if(remove){
   const group=meals.get(key+'/'+remove);
   eco.marineBudget.meals-=changeFood(eco,remove,key,-group.stock/PATCH_COUNT);
  }
  const before=a.nutrition.fill;
  settleMeals(meals,eco);
  const b=eco.origins.rafts.visitors[planehead.id];
  const ratio=source=>(meals.get(key+'/'+source)?.request??0)/capacity(a);
  near(b.stored,a.nutrition.fill*capacity(a));
  near(b.respiration,spent*capacity(a));
  near(originError(eco.origins));
  near(eco.marineBalance(),0,1e-9);
  return {ratio,spent,gain:a.nutrition.fill-before};
 };
 const fry=meal(.006),small=meal(.012),larger=meal(.014),young=meal(.027);
 assert.ok(fry.ratio('protozoa')>0&&fry.ratio('plankton')===0);
 assert.ok(small.ratio('protozoa')>larger.ratio('protozoa')&&larger.ratio('protozoa')>0);
 assert.ok(larger.ratio('plankton')>small.ratio('plankton')&&small.ratio('plankton')>0);
 assert.equal(young.ratio('protozoa')+young.ratio('raftFilm'),0);
 const both=meal(.046),miss=meal(.046,false),short=meal(.046,true,'raftFilm');
 assert.ok(both.ratio('raftFilm')>0&&both.ratio('plankton')>0);
 assert.equal(miss.ratio('raftFilm'),0);
 assert.ok(miss.gain>0&&miss.gain<both.gain);
 near(short.gain,both.ratio('plankton')*.58);
 near(short.spent,miss.spent);
 near(short.spent,both.spent);
 near(meal(.065,false).gain);
});

test('a hatch can leave in either direction while away, without removing a confined sibling or counting twice',()=>{
 for(const delta of [-68,0,33]){
  const {eco,r,land,ctx,rec}=coast();
  const [x,z]=worldAtShore(land,-32,21);
  const count=100000;
  r.visitors={[planehead.id]:visitorBudget(0,{eggs:count*eggMass})};
  rec.raftAnimals=[];
  rec.crabLarvae=[];
  rec.filefishEggs=[{id:'test-clutch',x,z,seed:1,count,radius:.03,sector:key,development:.9999,loss:0}];
  ctx.elapsedHours=.01;
  swimPatch(rec,ctx,.125);
  const fry=rec.raftAnimals;
  assert.ok(fry.length>1&&fry.every(a=>a.stage==='larva'));
  fry[0].confined=true;
  const saved=rememberSwimmers(rec,land,eco,true);
  const archive=new Map([[key,saved]]);
  const b=r.visitors[planehead.id],before=b.departures;
  const mass=a=>biomass(a)+capacity(a)*a.nutrition.fill;
  const drifting=fry.slice(1).reduce((s,a)=>s+mass(a),0);
  r.inland+=delta;
  driftCensus(archive,eco,ctx);
  driftCensus(archive,eco,ctx);
  const next=archive.get(key);
  assert.equal(saved.raftCensus.length,fry.length);
  assert.deepEqual(next.raftCensus.map(a=>a.id),(delta?[fry[0]]:fry).map(a=>a.id));
  near(b.departures-before,delta?drifting:0,1e-17);
  near(b.tissue+b.stored,mass(fry[0])+(delta?0:drifting),1e-17);
  near(originError(eco.origins),0,1e-15);
  near(eco.marineBalance(),0,1e-9);
 }
});

test('a swimming crab and filefish crossing the offshore limit leave the same inventory live or on restore',()=>{
 for(const away of [false,true]){
  const {eco,rec,land,ctx}=coast(2187,.22);
  const visitors=[true,false].map(p=>rec.raftAnimals.find(a=>a.paddles===p));
  const [x,z]=worldAtShore(land,-95,22);
  rec.raftAnimals=visitors.slice();
  rec.crabLarvae=[];
  for(const a of visitors){
   Object.assign(a,{x,z,y:-.3,bedY:-3,level:0});
   admit(a,eco);
  }
  const saved=rememberSwimmers(rec,land,eco,true);
  const ids=new Set(visitors.map(a=>a.id));
  if(away){
   eco.origins.rafts.inland-=2;
   openRaftHabitat(rec,ctx,saved);
  }else{
   for(const a of visitors)[a.x,a.z]=worldAtShore(land,-97,22);
   ctx.elapsedHours=0;
   swimPatch(rec,ctx,0);
  }
  assert.ok(!rec.raftAnimals.some(a=>ids.has(a.id)));
  for(const a of visitors){
   const b=eco.origins.rafts.visitors[a.speciesId];
   near(b.stored);
   near(b.tissue);
   near(b.departures,b.imports);
  }
  near(originError(eco.origins));
 }
});

test('local circulation alone can export a surface swimmer while nearby and deep swimmers stay',()=>{
 const {eco,r,land,rec,ctx}=coast();
 const fish=(id,along,y)=>{
  const [x,z]=worldAtShore(land,-95.96,along);
  const a=Object.assign(specimen(ctx,.015),{id,x,y,z});
  admit(a,eco);
  return a;
 };
 const outward=fish('out',3,-.16),inward=fish('in',9,-.16),bed=fish('bed',3,-2.99);
 rec.raftAnimals=[outward,inward,bed];
 rec.crabLarvae=[];
 const saved=rememberSwimmers(rec,land,eco,true);
 const pristine=structuredClone(saved);
 const seconds=1;
 advanceDrift(r.field,seconds/2,r.transport);
 ctx.raftCurrent=null;
 const motion=a=>parcelVelocity(a,ctx,0);
 const across=a=>{
  const v=motion(a);
  return v.x*INLAND_DIR_X+v.z*INLAND_DIR_Z;
 };
 assert.ok(across(outward)<-.04&&across(inward)>0&&Math.abs(across(bed))<.001);
 const reference=[inward,bed].map(motion);
 advanceDrift(r.field,seconds/2,r.transport);
 eco.ecoHours+=seconds*ecologyHoursPerSecond;
 ctx.raftCurrent=null;
 const atEnd=structuredClone(r.field);
 openRaftHabitat(rec,ctx,saved);
 assert.deepEqual(saved,pristine);
 assert.deepEqual(r.field,atEnd);
 const seen=rec.raftAnimals.filter(a=>['out','in','bed'].includes(a.id));
 assert.deepEqual(seen.map(a=>a.id),['in','bed']);
 for(const [i,a] of seen.entries()){
  const start=[inward,bed][i];
  near(a.x,start.x+reference[i].x*seconds,2e-6);
  near(a.z,start.z+reference[i].z*seconds,2e-6);
 }
 const b=r.visitors[planehead.id];
 near(b.departures,biomass(outward)+capacity(outward)*outward.nutrition.fill);
 near(originError(eco.origins));
 const again=rememberSwimmers(rec,land,eco,true);
 openRaftHabitat(rec,ctx,again);
 const second=rec.raftAnimals.filter(a=>['in','bed'].includes(a.id));
 for(const [i,a] of second.entries()){
  near(a.x,seen[i].x,1e-8);
  near(a.age,seen[i].age);
 }
});

test('a bulk crossing at the inner edge leaves sheltered fry in the slower water by the bed',()=>{
 const {eco,r,land,rec,ctx}=coast(2187,.22);
 const [x,z]=worldAtShore(land,-2.1,15);
 const a=Object.assign(specimen(ctx,.012),{x,z,y:-2.99});
 const b=admit(a,eco);
 rec.raftAnimals=[a];
 rec.crabLarvae=[];
 const saved=rememberSwimmers(rec,land,eco,true);
 const archive=new Map([[key,saved]]);
 r.inland+=r.transport.inland;
 advanceDrift(r.field,1,r.transport);
 eco.ecoHours+=ecologyHoursPerSecond;
 ctx.raftCurrent=null;
 assert.ok(saved.raftCensus[0].v+r.inland>=-2);
 driftCensus(archive,eco,ctx);
 const rows=archive.get(key).raftCensus;
 assert.equal(rows.length,1);
 near(rows[0].v+r.inland,-2.1,.002);
 near(rows[0].age,a.age+ecologyHoursPerSecond);
 near(b.departures);
 near(originError(eco.origins));
});

test('a first inlet survey resembles a fully replaced passage at the same seasonal phase',
 {skip:!process.env.BARDO_COASTAL_ENDURANCE},t=>{
 const groups=[[],[]];
 for(let seed=0;seed<12;seed++){
  const {tick,eco,rec}=coast(seed,.22);
  const initial=new Set(rec.raftAnimals.map(a=>a.id)),stock={...eco.resources};
  const survey=i=>{
   for(const a of rec.raftAnimals)if(a.file){
    assert.ok(a.age<a.file.lifespan&&a.nutrition.fill>=0&&a.nutrition.fill<=1);
    groups[i].push({len:a.len,age:a.age,nutrition:{fill:a.nutrition.fill}});
   }
  };
  survey(0);
  for(let i=1;i<=3600;i++){
   tick(.125);
   if(i%6)continue;
   for(const sector of [key,'gulf:-1','gulf:1'])for(const source of ['raftFilm','protozoa','plankton','marineOxygen']){
    const gain=changeFood(eco,source,sector,(stock[source]-eco.foodAt(source,sector))/PATCH_COUNT);
    if(source==='marineOxygen')eco.marineBudget.oxygenGain+=gain;
    else eco.marineBudget.imports+=gain;
   }
  }
  survey(1);
  assert.ok(!rec.raftAnimals.some(a=>initial.has(a.id)));
  near(eco.marineBalance(),0,1e-9);
  near(originError(eco.origins));
 }
 const [a,b]=groups.map(stats);
 t.diagnostic(JSON.stringify([a,b]));
 for(const s of [a,b])assert.ok(s.n>30&&s.corr>.95&&s.small>.5&&s.small<1);
 near(a.small,b.small,.14);
 near(a.corr,b.corr,.02);
 for(const k of ['age','size','reserve']){
  const error=Math.hypot(a[k][1]/Math.sqrt(a.n),b[k][1]/Math.sqrt(b.n));
  assert.ok(Math.abs(a[k][0]-b[k][0])<4*error,k);
  assert.ok(a[k][1]/b[k][1]>.6&&a[k][1]/b[k][1]<1.6,k);
 }
});
