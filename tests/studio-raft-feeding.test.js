import {Wetland} from '../src/asset-studio/wetland.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {parcelVelocity} from '../src/asset-studio/raft-habitat.js';
import {requestMeal,settleMeals,sweptFraction,feedingSite} from '../src/asset-studio/raft-feeding.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {openRaftHabitat,swimPatch,rememberSwimmers,driftCensus} from '../src/asset-studio/raft-fauna.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {originError,ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';

function coast(seed=2187){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-5,shoreDistance:(x,z)=>x*nx+z*nz};
 const sea={seaLevel:0,height:()=>0};
 const transport={along:0,inland:.22,windSpeed:3,alongWind:0,onshoreWindMs:3,waveEnergy:.4};
 const ecology=new CoastalEcologySim({naturalOrigins:true});
 const r=ecology.origins.rafts;
 Object.assign(r,{field:driftField(seed),transport});
 const ctx={time:0,land,sea,seaLevel:0,worldAtShoreFn:worldAtShore,ecology};
 const rec={sectorIdx:0};
 openRaftHabitat(rec,ctx);
 const tick=dt=>{
  r.inland+=dt*r.transport.inland;
  advanceDrift(r.field,dt,r.transport);
  ctx.raftCurrent=null;
  ctx.time+=dt;
  ctx.elapsedHours=dt*ecologyHoursPerSecond;
  swimPatch(rec,ctx,dt);
 };
 return {ctx,rec,r,tick,e:ecology};
}
const key='gulf:0';
const close=(x,y=0,eps=1e-12)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
function check(e){
 close(e.marineBalance(),0,1e-9);
 close(originError(e.origins),0,1e-10);
}
function census(e,list){
 for(const [name,b] of Object.entries(e.origins.rafts.visitors)){
  const stored=list.filter(a=>a.speciesId===name&&a.nutrition.counted)
   .reduce((v,a)=>v+.08*animalMass(a)*a.nutrition.fill/PATCH_COUNT,0);
  close(stored,b.stored);
 }
 check(e);
}
function specimen(rec,paddles=false,yaw=0){
 const a=structuredClone(rec.raftAnimals.find(a=>a.paddles===paddles));
 return Object.assign(a,{foodSector:key,x:0,z:0,y:-.2,yaw,nutrition:{fill:.45,counted:false}});
}
function branch(a,d=.522){
 const L=a.len,x=d*L*Math.cos(a.yaw),z=d*L*Math.sin(a.yaw),y=a.y-.1305*L;
 return {x,y,z,r:.15,stems:[{a:[x,y-.02,z],b:[x,y+.02,z],r:.001}]};
}
function meal(ctx,animals,site,h=.1){
 const batch=new Map();
 ctx.elapsedHours=h;
 for(const a of animals)requestMeal(batch,a,site,ctx);
 settleMeals(batch,ctx.ecology);
}

test('only supported filter feeders settle, intercept suspended food and shed into sediment',()=>{
 function run(weed,oxygen=1,plankton=1){
  const {e,r}=coast();
  r.offshore=weed;r.approach=0;
  Object.assign(e.resources,{marineOxygen:oxygen,plankton});
  e.marineBudget=marineBudget(e);
  for(const k of [key,'bay:0'])changeFood(e,'marineOxygen',k,-1e-8);
  const film=e.resources.raftFilm-.02;
  advancePlankton(e,.25,e.forcing(),0);
  close(e.marineBalance());
  close(e.foodAt('raftFilm','bay:0'),.02);
  return {e,b:e.marineBudget,film};
 }
 const bare=run(0),sparse=run(1.5),full=run(4);
 close(bare.b.raftSlough,bare.film);
 close(bare.e.resources.raftFilm,.02);
 assert.ok(full.b.raftSettlement>sparse.b.raftSettlement&&full.b.raftFiltering>0);
 assert.ok(full.e.foodAt('raftFilm',key)>.02);
 assert.ok(full.e.resources.plankton<bare.e.resources.plankton);
 assert.ok(bare.e.resources.sedimentFood>full.e.resources.sedimentFood);
 for(const {b} of [bare,run(4,.02),run(4,1,.02)]){
  close(b.raftFiltering);close(b.raftSettlement);
 }
});

test('the solved beak must touch a submerged, unobstructed stem at either heading',()=>{
 for(const yaw of [0,1.32]){
  const {ctx,rec,e}=coast();
  const a=specimen(rec,false,yaw),p=branch(a);
  const initial=e.resources.raftFilm;
  assert.ok(feedingSite(a,p,ctx).contact);
  meal(ctx,[a],branch(a,.62));
  meal(ctx,[a],null);
  setBarriers(ctx.land,null,{version:1,islands:[{packets:[
   {position:{x:p.x*.5,y:(p.y+a.y)*.5,z:p.z*.5},radius:.004}]}]});
  meal(ctx,[a],p);
  setBarriers(ctx.land);
  a.releaseAlarm={risk:1};meal(ctx,[a],p);delete a.releaseAlarm;
  a.carried=true;meal(ctx,[a],p);a.carried=false;
  const floor=ctx.land.height;
  ctx.land.height=()=>p.y+.001;
  meal(ctx,[a],p);
  ctx.land.height=floor;
  close(e.resources.raftFilm,initial);
  const fill=a.nutrition.fill;
  assert.ok(fill<.45);
  meal(ctx,[a],p);
  assert.ok(e.resources.raftFilm<initial&&a.nutrition.fill>fill);
  close(e.foodAt('raftFilm','gulf:1'),initial);
  const before=e.resources.marineNutrients;
  a.y=.3;meal(ctx,[a],branch(a));
  close(e.resources.marineNutrients,before);
  assert.ok(e.origins.rafts.visitors[a.speciesId].air>0);
  census(e,[a]);
 }
});

test('open claws intercept relative drift, with independent obstruction and exposure',()=>{
 const {ctx,rec,e}=coast();
 const a=specimen(rec,true);
 const flow=parcelVelocity(a,ctx,0);
 a.vx=flow.x;a.vz=flow.z;
 const rest=sweptFraction(a,ctx);
 a.vx+=.072;
 const fast=sweptFraction(a,ctx);
 assert.ok(fast>rest&&rest>0);
 setBarriers(ctx.land,null,{version:1,islands:[{packets:[
  {position:{x:.717*a.width,y:a.y+.035*a.width,z:.278*a.width},radius:.002}]}]});
 close(sweptFraction(a,ctx),fast*.5);
 a.y=-.01*a.width;
 close(sweptFraction(a,ctx));
 const before=e.resources.plankton;
 meal(ctx,[a]);close(e.resources.plankton,before);
 a.y=-.2;meal(ctx,[a]);assert.ok(e.resources.plankton<before);
 census(e,[a]);
});

test('contenders share the last local food by demand, with cubic size scaling and bounded returns',()=>{
 function contested(reverse){
  const {ctx,rec,e}=coast();
  const fish=specimen(rec);
  const larger=specimen(rec);
  for(const k of ['len','height','width'])larger[k]*=2;
  const p=branch(fish);
  larger.x=p.x-.522*larger.len;
  larger.y=p.y+.1305*larger.len;
  const list=[fish,larger];
  if(reverse)list.reverse();
  Object.assign(e.resources,{marineNutrients:5,sedimentFood:5});
  changeFood(e,'raftFilm',key,-(e.resources.raftFilm-.0200001)/PATCH_COUNT);
  e.marineBudget=marineBudget(e);
  const distant=e.foodAt('raftFilm','gulf:3');
  meal(ctx,list,p,12);
  const b=e.origins.rafts.visitors[fish.speciesId];
  close(e.foodAt('raftFilm',key),.02);
  close(e.foodAt('raftFilm','gulf:3'),distant);
  close(b.meals,.0000001/PATCH_COUNT);
  close(b.waste);close(b.respiration);
  assert.ok(b.overflow>0);
  const paid=b.meals,store=b.stored;
  meal(ctx,list,p,1);
  close(b.meals,paid);
  assert.ok(b.stored<store);
  census(e,list);
  return [fish.nutrition.fill,larger.nutrition.fill];
 }
 assert.deepEqual(contested(true),contested(false));
});

test('visitors feed on moving weed, travel with their stores and export the remainder once',()=>{
 const {ctx,rec,r,tick,e}=coast(1);
 const initial=structuredClone(rec);
 tick(0);
 assert.deepEqual(rec.raftAnimals.map(a=>a.nutrition),initial.raftAnimals.map(a=>a.nutrition));
 assert.equal(r.visitors,undefined);
 for(let i=0;i<180;i++)tick(.075);
 assert.equal(Object.keys(r.visitors).length,2);
 for(const b of Object.values(r.visitors)){
  assert.ok(b.meals>0&&b.imports>0&&b.stored>0&&b.waste>0&&b.respiration>0);
 }
 census(e,rec.raftAnimals);
 const active=structuredClone(rememberSwimmers(rec,ctx.land,e,false));
 const saved=e.snapshot();
 const restored=new CoastalEcologySim({naturalOrigins:true});
 restored.restore(saved);
 const dest={sectorIdx:0};
 const next={...ctx,ecology:restored,raftCurrent:null};
 openRaftHabitat(dest,next,active);
 swimPatch(rec,ctx,.075);
 swimPatch(dest,next,.075);
 assert.deepEqual(rec.raftAnimals,dest.raftAnimals);
 assert.deepEqual(r.visitors,restored.origins.rafts.visitors);
 const away=rememberSwimmers(rec,ctx.land,e,true);
 census(e,away.raftCensus);
 const returned={sectorIdx:0};
 openRaftHabitat(returned,ctx,away);
 assert.deepEqual(returned.raftAnimals.map(a=>a.nutrition),rec.raftAnimals.map(a=>a.nutrition));
 e.startShoreBudget();
 census(e,returned.raftAnimals);
 const archive=new Map([[key,away]]);
 e.origins.rafts.inland+=130;
 driftCensus(archive,e);
 assert.equal(archive.get(key).raftCensus.length,0);
 assert.equal(away.raftCensus.length,returned.raftAnimals.length);
 driftCensus(archive,e);
 const empty={sectorIdx:0};
 openRaftHabitat(empty,ctx,archive.get(key));
 census(e,empty.raftAnimals);
 for(const b of Object.values(e.origins.rafts.visitors)){
  close(b.stored);close(b.departures,b.opening);
 }
});

test('a previous beach splits attached food out of the old pool exactly once',()=>{
 const original=new CoastalEcologySim({naturalOrigins:true});
 const saved=original.snapshot(),old=saved.resources;
 old.plankton+=old.raftFilm-.02;
 saved.marineBudget.opening-=.02;
 delete old.raftFilm;
 const e=new CoastalEcologySim({naturalOrigins:true});
 e.restore(saved);
 check(e);
 close(e.resources.plankton+e.resources.raftFilm-.02,old.plankton);
 const first=e.resources.raftFilm;
 e.restore(e.snapshot());
 close(e.resources.raftFilm,first);
 check(e);
});

test('at fixed supply the opening distribution resembles a complete replacement cohort',t=>{
 const opening=[],later=[];
 for(const seed of [1,6,2187,734]){
  const {ctx,rec,tick,e}=coast(seed);
  function sample(out){
   for(const a of rec.raftAnimals)out.push({crab:a.paddles,fill:a.nutrition.fill,
    inshore:ctx.land.shoreDistance(a.x,a.z)>-44});
  }
  sample(opening);
  const start=new Set(rec.raftAnimals.map(a=>a.id)),supply={...e.resources};
  // Hold prey density and oxygen fixed to isolate the arrival history.
  // Replace the actual withdrawals from an external bath every 0.75 s.
  for(let i=1;i<=6000;i++){
   tick(.075);
   if(i%10)continue;
   for(const k of [key,'gulf:-1','gulf:1'])for(const source of ['raftFilm','plankton','marineOxygen']){
    const delta=(supply[source]-e.foodAt(source,k))/PATCH_COUNT;
    const gain=changeFood(e,source,k,delta);
    if(source==='marineOxygen')e.marineBudget.oxygenGain+=gain;
    else e.marineBudget.imports+=gain;
   }
  }
  assert.ok(rec.raftAnimals.every(a=>!start.has(a.id)));
  census(e,rec.raftAnimals);
  sample(later);
 }
 for(const crab of [false,true]){
  function stats(rows){
   const group=rows.filter(a=>a.crab===crab);
   const mean=list=>list.reduce((s,a)=>s+a.fill,0)/list.length;
   const avg=mean(group),sd=Math.sqrt(group.reduce((s,a)=>s+(a.fill-avg)**2,0)/group.length);
   const gradient=mean(group.filter(a=>a.inshore))-mean(group.filter(a=>!a.inshore));
   return {n:group.length,avg,sd,gradient};
  }
  const cold=stats(opening),warm=stats(later);
  t.diagnostic(JSON.stringify({crab,cold,warm}));
  assert.ok(cold.n>20&&warm.n>20&&cold.sd>.01&&warm.sd>.01);
  close(cold.avg,warm.avg,.08);
  close(cold.sd,warm.sd,.06);
  close(cold.gradient,warm.gradient,.14);
 }
});

function beach(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 sim.smallBedWildlife=true;sim.habitatTravel=true;sim.ecology=eco;
 sim.spawnSector(0,land,'gulf');
 return {land,sim,eco};
}
test('independent and worker decisions agree on the moving census, local intake and exits',()=>{
 const {sim,eco,land}=beach(),wind={speed:2,x:1,z:1};
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const counts=sim=>[...sim.sectorRecords.values(),...sim.archive.values()].flatMap(r=>r.raftAnimals??r.raftCensus??[]);
 for(let i=0;i<12;i++){
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
  worker.step({...input,dt:.05,tick:i+1});
 }
 assert.ok(counts(sim).length);
 assert.ok(eco.origins.rafts.visitors['sargassum-crab'].meals>0);
 assert.deepEqual(counts(sim).map(a=>a.nutrition),counts(worker.root.sim).map(a=>a.nutrition));
 assert.deepEqual(eco.origins.rafts.visitors,worker.root.eco.origins.rafts.visitors);
 census(eco,counts(sim));
 const saved=sim.populationSnapshot();
 sim.resetPopulation(land);
 census(eco,[]);
 sim.restorePopulation(saved,land,eco);
 census(eco,counts(sim));
 assert.deepEqual(eco.origins.rafts.visitors,worker.root.eco.origins.rafts.visitors);
});

test('the shoreward journey permits reachable food without detours or feeding during pairing',()=>{
 const {sim,eco,land}=beach();
 const get=id=>sim.agents.find(a=>a.speciesId===id&&a.alive!==false);
 const adult=get('horseshoe-crab'),prey=get('clam-worm');
 const floor=land.height(adult.x,adult.z);
 function attempt(offset,paired=false,blocked=false){
  const a={...structuredClone(adult),satiation:.1,feedTimer:0,sex:'M',foodSector:key};
  const mate={...a,sex:'F',x:a.x+.3};
  const worm={...prey,x:a.x+offset*a.len*Math.cos(a.yaw),z:a.z+offset*a.len*Math.sin(a.yaw)};
  worm.y=land.height(worm.x,worm.z)+.5*worm.height;
  const ctx={time:.05,land,seaLevel:0,ecology:eco,
   nearList:k=>k==='spawners'?(paired?[mate]:[]):[worm]};
  if(blocked)setBarriers(land,null,{version:3,islands:[{packets:[{position:worm,radius:.003}]}]});
  stepBedAnimal(a,.05,ctx);
  setBarriers(land);
  assert.ok(floor<0);
  return [a.state,worm.deathCause==='predation',a.yaw];
 }
 const missed=attempt(.32),closeBy=attempt(.074);
 assert.deepEqual(missed.slice(0,2),['approaching shore',false]);
 assert.deepEqual(closeBy.slice(0,2),['feeding',true]);
 close(missed[2],closeBy[2]);
 assert.deepEqual(attempt(.074,true).slice(0,2),['following mate',false]);
 assert.equal(attempt(.074,false,true)[1],false);
 check(eco);
});
