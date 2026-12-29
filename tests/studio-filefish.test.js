import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore,CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {planehead,ageFilefish,developFilefish,eggMass,year} from '../src/asset-studio/filefish-life.js';
import {openRaftHabitat,swimPatch,rememberSwimmers,driftCensus,findSwimmer} from '../src/asset-studio/raft-fauna.js';
import {biomass,capacity,requestMeal,settleMeals,departure} from '../src/asset-studio/raft-feeding.js';
import {stepSwimmer,startMotor,localFrame} from '../src/asset-studio/raft-motion.js';
import {drawSwimmer} from '../src/asset-studio/raft-forms.js';
import {originError} from '../src/asset-studio/coastal-origins.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';

const close=(x,y=0,e=1e-11)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
const key='gulf:0';
function tank(seed=2187){
 const land={seed,barrierRunup:true,climate:{seaLevelOffset:0},height:()=>-2,
  shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 const r=ecology.origins.rafts;
 r.transport={along:0,inland:0,windSpeed:0,waveEnergy:0,onshoreWindMs:0,alongWind:0};
 ecology.waterTempC=26;
 const ctx={land,seaLevel:0,ecology,worldAtShoreFn:worldAtShore,time:0,elapsedHours:.5};
 const rec={sectorIdx:0,raftAnimals:[],filefishEggs:[]};
 // Hold the open boundaries fixed during a closed-pair experiment.
 const empty={sectorIdx:0};
 openRaftHabitat(empty,ctx);
 rec.crossing=empty.crossing;
 const [x,z]=worldAtShore(land,-12,12);
 function fish(phase,len){
  const a={speciesId:planehead.id,commonName:planehead.name,scientific:planehead.scientific,
   id:'test/'+phase,x,y:-2+.24*len,z,bedY:-2,level:0,foodSector:key,alive:true,emerged:true,
   len,width:len*planehead.width,height:len*planehead.height,pace:len*planehead.pace,
   nutrition:{fill:.86,counted:false},stamina:1,yaw:0,phase,tint:.5,vx:0,vy:0,vz:0};
  startMotor(a);
  developFilefish(a);
  return a;
 }
 const samples=Array.from({length:20},(_,i)=>fish(.17+i*.18,.19));
 const parent=sex=>samples.find(a=>a.sex===sex&&a.file.lifespan-a.age>year*.5);
 const female=parent('F'),male=parent('M');
 male.z+=.25;
 rec.raftAnimals.push(female,male);
 const supply={...ecology.resources};
 function renew(){
  for(const source of ['marineOxygen','protozoa','plankton','raftFilm','sandAmphipods','grassCeriths','variegatedUrchins','bedWorms']){
   const missing=supply[source]-ecology.foodAt(source,key);
   if(missing<=0)continue;
   const gain=changeFood(ecology,source,key,missing/PATCH_COUNT);
   if(source==='marineOxygen')ecology.marineBudget.oxygenGain+=gain;
   else ecology.marineBudget.imports+=gain;
  }
 }
 function tick(h=.5){
  ctx.elapsedHours=h;ecology.ecoHours+=h;ctx.time+=.0625;
  swimPatch(rec,ctx,.0625);
 }
 return {ctx,eco:ecology,rec,female,male,tick,fish,renew};
}
function balance(eco,rec){
 const b=eco.origins.rafts.visitors[planehead.id];
 const fish=rec.raftAnimals.filter(a=>a.file&&a.alive);
 close(b.stored,fish.reduce((s,a)=>s+capacity(a)*a.nutrition.fill,0));
 close(b.tissue,fish.reduce((s,a)=>s+biomass(a)+a.file.roe,0));
 close(b.eggs,rec.filefishEggs.reduce((s,p)=>s+eggMass*p.count,0));
 close(eco.marineBalance(),0,1e-9);
 close(originError(eco.origins));
}

test('warm neighbours pay for eggs, incubate and produce independent swimming young',t=>{
 const {ctx,rec,eco,tick,female,male,renew,fish}=tank();
 for(let i=0;i<1600&&!rec.filefishEggs.length;i++){tick();renew();}
 assert.ok(rec.filefishEggs.length>0);
 const eggs=rec.filefishEggs[0];
 assert.ok(eggs.count>10000&&eggs.count<100000);
 assert.equal(female.file.broods,1);
 assert.ok(female.file.roe<eggMass);
 balance(eco,rec);
 t.diagnostic(eggs.count+' eggs after '+eco.ecoHours+' h');
 const saved=structuredClone(rememberSwimmers(rec,ctx.land,eco,false)),snapshot=eco.snapshot();
 const next=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 next.restore(snapshot);
 const clone={sectorIdx:0},fork={...ctx,ecology:next};
 openRaftHabitat(clone,fork,saved);
 for(let i=0;i<100;i++){
  tick();next.ecoHours+=.5;fork.time=ctx.time;swimPatch(clone,fork,.0625);
 }
 assert.deepEqual(rec.raftAnimals,clone.raftAnimals);
 assert.deepEqual(eco.origins.rafts.visitors,next.origins.rafts.visitors);
 balance(eco,rec);
 assert.ok(!rec.filefishEggs.length);
 const fry=rec.raftAnimals.filter(a=>a.stage==='larva');
 assert.ok(fry.length);
 assert.equal(new Set(fry.map(a=>a.id)).size,fry.length);
 for(const a of fry){
  assert.ok(a.len>.001&&a.len<.002&&a.age>0&&a.motor.tail.length===3);
  assert.notEqual(a.id,male.id);
 }
 // Trace a survivor in a constant food bath from plankton to a submerged
 // feeding twig and finally the bed. Reposition the feeding station to
 // isolate the growth law from horizontal advection in this experiment.
 const child=fry.sort((a,b)=>b.file.lifespan-a.file.lifespan)[0];
 const id=child.id,phases=new Set(),stocks=new Set();
 const hatchRatio=child.height/child.len;
 t.diagnostic(fry.length+' retained larvae, '+(child.len*1000).toFixed(2)+' mm after '+child.age+' h');
 for(const a of rec.raftAnimals)if(a!==child)departure(a,eco);
 rec.raftAnimals=[child];
 for(let i=0;i<50000&&child.alive&&child.stage!=='adult';i++){
  const a=child;
  phases.add(a.stage);
  ctx.elapsedHours=.5;
  a.y=a.file.settled?-2+.24*a.len:-.2;
  a.dive=a.file.settled ? .19 : 0;
  const [x,y,z]=localFrame(a)([a.len*.522,-.1305*a.len,0]);
  const site={x,y,z,r:.15,stems:[{a:[x,y-.02,z],b:[x,y+.02,z],r:.001}]};
  ageFilefish(a,rec,ctx,[a]);
  const meals=new Map();
  requestMeal(meals,a,site,ctx);
  for(const m of meals.values())if(m.request)stocks.add(m.source);
  settleMeals(meals,eco);
  if(i%8===0)renew();
 }
 t.diagnostic(JSON.stringify({id,length:child.len,years:child.age/year,stocks:[...stocks]}));
 assert.ok(child.alive&&child.stage==='adult'&&child.file.settled);
 assert.equal(child.id,id);
 assert.deepEqual([...phases],['larva','juvenile']);
 assert.ok(stocks.has('protozoa')&&stocks.has('plankton')&&stocks.has('raftFilm')&&stocks.size===4);
 balance(eco,rec);
 assert.ok(child.height/child.len>hatchRatio*1.5);
 // With a new unrelated mate, the tracked daughter must itself be able
 // to spawn. No changes to her age, size, sex, reserves or maturity.
 assert.equal(child.sex,'F');
 const other=Array.from({length:16},(_,i)=>fish(4.1+i*.1,.165))
  .find(a=>a.sex==='M'&&a.stage==='adult'&&a.file.lifespan-a.age>600);
 other.x=child.x;other.z=child.z+.18;
 rec.raftAnimals.push(other);
 for(let i=0;i<1200&&!rec.filefishEggs.length;i++){tick();renew();}
 assert.ok(rec.filefishEggs[0]?.id.includes(child.id));
 balance(eco,rec);
 departure(other,eco);
 rec.raftAnimals=[child];
 child.age=child.file.lifespan-.1;
 tick();
 assert.equal(child.deathCause,'senescence');
 assert.equal(rec.raftAnimals.length,0);
 balance(eco,rec);
});

test('absence of a partner, a barrier, cold water or starvation precludes spawning',()=>{
 for(const condition of ['alone','blocked','cold','hungry']){
  const {ctx,rec,eco,female,male}=tank();
  if(condition==='alone')rec.raftAnimals.pop();
  if(condition==='blocked')setBarriers(ctx.land,null,{version:1,islands:[{packets:[
   {position:{x:male.x,y:male.y,z:male.z-.125},radius:.055}]}]});
  if(condition==='cold')eco.waterTempC=14;
  if(condition==='hungry')female.nutrition.fill=.11;
  const before=female.len;
  ctx.elapsedHours=1;
  for(let j=0;j<410;j++)ageFilefish(female,rec,ctx,rec.raftAnimals);
  assert.equal(female.file.broods,0,condition);
  if(condition==='hungry')close(before,female.len);
  if(condition==='cold'||condition==='hungry')close(female.file.roe);
  else assert.ok(female.file.roe>0);
  close(originError(eco.origins));
 }
});

test('an isolated pair runs down the available bottom prey without a subsidy',()=>{
 const {rec,eco,tick,female,male}=tank();
 for(let i=0;i<1000;i++)tick();
 assert.equal(female.deathCause,'starvation');
 assert.equal(male.deathCause,'starvation');
 assert.ok(eco.foodAt('bedWorms',key)<.025);
 balance(eco,rec);
});

test('a failed oxygen supply kills developing eggs and returns their mass to the bed',()=>{
 const {rec,eco,tick,renew}=tank();
 for(let i=0;i<1600&&!rec.filefishEggs.length;i++){tick();renew();}
 assert.ok(rec.filefishEggs.length);
 eco.resources.marineOxygen=.02;
 eco.marineBudget=marineBudget(eco);
 const before=eco.resources.sedimentFood;
 for(let i=0;i<120;i++)tick();
 assert.ok(eco.resources.sedimentFood>before);
 assert.equal(rec.filefishEggs.length,0);
 assert.equal(rec.raftAnimals.length,0);
 balance(eco,rec);
});

test('both eyes are single surfaces, and the same articulated pose survives inspection and release at each size',()=>{
 const {ctx,fish}=tank(),world=new CoastalFaunaSim(2187);
 world.land=ctx.land;
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
 const draw=(a,detail)=>{
  const rows=[],record=(out,...coords)=>{
   assert.ok(coords.every(Number.isFinite));
   const row={coords};out.push(row);return row;
  };
  drawSwimmer(a,rows,record,record,detail);
  return rows;
 };
 for(const len of [.0014,.058,.197]){
  const a=fish(.17,len);
  a.dive=.185;
  const before=structuredClone(a);
  for(const detail of [false,true]){
   const rows=draw(a,detail);
   const eyes=rows.filter(e=>e.fish?.name==='eye');
   assert.equal(eyes.length,2);
   assert.ok(eyes.every(e=>e.fish.tag[3]===-7));
   assert.equal(rows.filter(e=>e.fish?.name==='body').length,1);
   assert.ok(rows.every(e=>!e.eye));
   // No additional flecks, eye highlights or painted spots on the flank.
   assert.equal(rows.filter(e=>!e.fish).length,a.sex==='M'&&a.stage==='adult'?9:4);
  }
  assert.deepEqual(a,before);
  world.sectorRecords=new Map([[key,{raftAnimals:[a]}]]);
  const target=new Vector3(a.x,a.y,a.z);
  assert.equal(view.beginGrab(target,.08),1);
  view.moveGrab(target.add(new Vector3(0,.38,0)));
  assert.ok(a.carried&&a.y>before.y+.25);
  view.endGrab();
  assert.ok(!a.carried&&a.releaseAlarm?.swim);
  const {x,y,z}=a;
  for(let i=0;i<8;i++)stepSwimmer(a,1/30,{...ctx,time:i/30});
  assert.ok(a.y<y&&Math.hypot(a.x-x,a.z-z)>.03*a.len);
  assert.equal(a.id,before.id);
 }
 const rec={sectorIdx:0};
 openRaftHabitat(rec,ctx);
 const crab=rec.raftAnimals.find(a=>a.paddles);
 const rows=draw(crab,true);
 assert.equal(rows.filter(r=>r.coords[10]<.01&&r.coords[11]<.01).length,2);
 assert.ok(rows.every(r=>!r.eye));
 for(const side of [-1,1]){
  const legs=crab.motor.legs.filter(l=>l.side===side);
  assert.equal(legs.length,3);
  for(const [i,l] of legs.entries()){
   assert.ok(l.toe[2]*side>l.hip[2]*side);
   if(i)assert.ok(l.hip[0]<legs[i-1].hip[0]);
  }
 }
});

test('a clutch remains funded across an away census, a budget restart and a return',()=>{
 const {ctx,rec,eco,tick,renew}=tank();
 for(let i=0;i<1600&&!rec.filefishEggs.length;i++){tick();renew();}
 assert.ok(rec.filefishEggs.length);
 const away=rememberSwimmers(rec,ctx.land,eco,true),copy=structuredClone(away);
 const archive=new Map([[key,away]]);
 eco.startShoreBudget();
 balance(eco,rec);
 const age=rec.raftAnimals[0].age;
 eco.ecoHours+=12;
 driftCensus(archive,eco,ctx);
 const next={sectorIdx:0};
 openRaftHabitat(next,ctx,archive.get(key));
 assert.deepEqual(away,copy);
 assert.ok(next.filefishEggs[0].development>0);
 close(next.raftAnimals[0].age,age+12);
 balance(eco,next);
 eco.ecoHours+=38;
 driftCensus(archive,eco,ctx);
 openRaftHabitat(next,ctx,archive.get(key));
 assert.equal(next.filefishEggs.length,0);
 assert.ok(next.raftAnimals.some(a=>a.stage==='larva'));
 balance(eco,next);
 const saved=rememberSwimmers(next,ctx.land,eco,false);
 const restored={sectorIdx:0};
 openRaftHabitat(restored,ctx,saved);
 assert.deepEqual(next.raftAnimals,restored.raftAnimals);
 balance(eco,restored);
});

test('wild juveniles and adults are discoverable on the same coast and adult deaths fund moving remains',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(2187,land.climate);
 Object.assign(sim,{land,ecology,smallBedWildlife:true,habitatTravel:true,marineCarrion:true});
 sim.spawnSector(0,land,'gulf');
 const rec=sim.sectorRecords.get(key),origin={x:0,z:0};
 const ctx={land,ecology,seaLevel:0,worldAtShoreFn:worldAtShore};
 const find=stage=>findSwimmer([rec],planehead.id,origin,ctx,stage)?.subject;
 const adult=find('adult'),young=find('juvenile');
 assert.ok(adult?.file.settled&&adult.len>=adult.file.mature);
 assert.ok(young&&!young.file.settled&&young.len<adult.len);
 assert.equal(adult.commonName,'Planehead filefish');
 const old=structuredClone(rememberSwimmers(rec,land,ecology,false));
 const legacy=old.raftAnimals.find(a=>a.id===young.id);
 delete legacy.file;delete legacy.age;delete legacy.sex;
 legacy.commonName='Juvenile planehead filefish';
 const prior={sectorIdx:0,seagrass:rec.seagrass};
 openRaftHabitat(prior,ctx,old);
 const migrated=prior.raftAnimals.find(a=>a.id===young.id);
 assert.equal(migrated.commonName,adult.commonName);
 assert.equal(migrated.len,young.len);
 assert.deepEqual(migrated.nutrition,young.nutrition);
 const mass=biomass(adult)+adult.file.roe+capacity(adult)*adult.nutrition.fill;
 adult.age=adult.file.lifespan;
 const wind={speed:2,x:1,z:1};
 ecology.advanceRealSeconds(.05,land.climate,wind);
 sim.step(.05,land,wind,null,ecology);
 const remains=sim.carcasses.find(c=>c.len===adult.len);
 assert.ok(remains?.subtidal&&Number.isFinite(remains.vx+remains.vy+remains.vz));
 close(remains.unitMass*remains.nutrition,mass);
 close(ecology.origins.rafts.visitors[planehead.id].carrion,mass);
 assert.ok(!rec.raftAnimals.includes(adult));
 close(originError(ecology.origins));
});

function shelf(tank,cover){
 const {ctx,rec,eco}=tank;
 eco.season.summerPeak=0;
 eco.waterTempC=25;
 rec.seagrass=Array.from({length:98},(_,i)=>{
  const [x,z]=worldAtShore(ctx.land,-10-i%7,2+Math.floor(i/7)*3.2);
  return {x,z,bed:-2,patch:cover};
 });
 openRaftHabitat(rec,ctx,{crossing:rec.crossing});
 return rec;
}

test('a six-year shelf census matches a fresh survey at the same phase under sustained food and oxygen',t=>{
 // Isolate the shelf inlet, growth and survival. Suppress local spawning
 // and surface arrivals for both runs. Vary seed and habitat area.
 const survivors=[];
 for(const seed of [2187,33,781,1,147]){
  const coast=tank(seed),{ctx,rec,eco,renew}=coast;
  const cover=seed===1 ? .12 : .28;
  shelf(coast,cover);
  const archive=new Map([[key,rememberSwimmers(rec,ctx.land,eco,true)]]);
  for(let day=0;day<6*365;day++){
   eco.ecoHours+=24;
   driftCensus(archive,eco,ctx);
   renew();
  }
  const cold=tank(seed);
  cold.eco.ecoHours=eco.ecoHours;
  const fresh=shelf(cold,cover).raftAnimals;
  const aged=archive.get(key).raftCensus;
  assert.deepEqual(aged.map(a=>a.id),fresh.map(a=>a.id));
  for(const [i,a] of aged.entries()){
   close(a.age,fresh[i].age,1e-7);
   close(a.len,fresh[i].len,1e-8);
   assert.equal(a.stage,fresh[i].stage);
   assert.equal(a.sex,fresh[i].sex);
   close(a.pocket[0],fresh[i].x);close(a.pocket[2],fresh[i].z);
   survivors.push(a);
  }
  close(eco.marineBalance(),0,1e-9);
  close(originError(eco.origins),0,1e-9);
 }
 t.diagnostic(survivors.length+' surviving shelf residents across five six-year comparisons');
 assert.ok(survivors.some(a=>a.stage==='juvenile')&&survivors.some(a=>a.stage==='adult'));
 assert.equal(shelf(tank(),0).raftAnimals.length,0);
 const starved=tank();
 starved.eco.resources.marineOxygen=.02;
 assert.equal(shelf(starved,1).raftAnimals.length,0);
});

test('small filefish and swimming crabs share one plankton withdrawal and account separately',()=>{
 const {ctx,eco,fish}=tank();
 const raft={sectorIdx:0};
 openRaftHabitat(raft,ctx);
 const crab=raft.raftAnimals.find(a=>a.paddles);
 const juvenile=fish(.31,.027);
 const meals=new Map();
 for(const a of [crab,juvenile]){
  Object.assign(a,{x:juvenile.x,y:-.2,z:juvenile.z,foodSector:key});
  a.nutrition.fill=.35;
  requestMeal(meals,a,null,ctx);
 }
 assert.equal(meals.size,1);
 const [group]=meals.values();
 assert.equal(group.source,'plankton');
 assert.equal(group.shares.length,2);
 assert.equal(group.accounts.size,2);
 const demand=group.request;
 // A competing consumer leaves just one quarter of the requested food.
 const out=-changeFood(eco,'plankton',key,-(group.stock/PATCH_COUNT-demand*.25));
 eco.marineBudget.meals+=out;
 settleMeals(meals,eco);
 for(const [b,share] of group.accounts){
  assert.ok(share.request>0);
  close(b.meals,share.request*.25,1e-13);
 }
 close(eco.marineBalance(),0,1e-9);
 close(originError(eco.origins));
});
