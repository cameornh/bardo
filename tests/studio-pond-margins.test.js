import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {swaleById,arrowheadRates} from '../src/asset-studio/salt-marsh.js';
import {recruitStolons} from '../src/asset-studio/drift-seed.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {localStock} from '../src/asset-studio/coastal-food.js';
import {pondhawkSites,pondhawkSupply,stepPondhawks} from '../src/asset-studio/pondhawk.js';
import {pondhawkPose,basketContact} from '../src/asset-studio/pondhawk-body.js';
import {drawPondhawks} from '../src/asset-studio/pondhawk-form.js';

const seed=2187,plant=swaleById.get('duck-potato');
const json=a=>JSON.parse(JSON.stringify(a));
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const sd=a=>Math.sqrt(mean(a.map(x=>x*x))-mean(a)**2);
const soil={waterTable:.21,elevation:.085,moisture:.98,slope:.07,sandMobility:.02,duneCover:1,salinity:.09};

test('duck potato establishment, age spread and corm reach change with local water and salt',t=>{
 const fit=change=>arrowheadRates({...soil,...change}).fit;
 near(fit({}),fit({waterTable:.71,elevation:.585}));
 for(const change of [{salinity:.24},{moisture:.7},{waterTable:.45},{waterTable:0},{sandMobility:1},{burial:.14}])
  near(fit(change),0);
 const rng=randomSequence(128);
 for(const salinity of [.09,.18]){
  const e={...soil,salinity},land={shoreDistance:()=>66,climate:{},environment:()=>e};
  const {arrival,loss,fit}=arrowheadRates(e);
  const ages=[],control=[],n=8000;
  let daughters=0;
  for(let i=0;i<n/20;i++){
   const roots=[];
   recruitStolons(land,i,0,1000,roots,0,rng,plant);
   for(const p of roots){
    if(!p.parent){ages.push(p.years);continue;}
    const q=roots.find(r=>r.id===p.parent);
    assert.ok(!q.parent&&p.origin==='corm'&&p.years>0);
    near(Math.hypot(q.x-p.x,q.z-p.z),(q.years-p.years)*(.42+.86*fit));
    daughters++;
   }
  }
  // Independently evolve isolated gaps from empty sand over 60 years.
  for(let i=0;i<n;i++){
   let year=0;
   while((year-=Math.log1p(-rng())/arrival)<60){
    const start=year;
    if((year-=Math.log1p(-rng())/loss)>60)control.push(60-start);
   }
  }
  const stats=a=>[a.length/n,mean(a),sd(a)];
  t.diagnostic(JSON.stringify({salinity,daughters,survey:stats(ages),control:stats(control)}));
  assert.ok(daughters>0);
  near(ages.length/n,control.length/n,.03);
  near(mean(ages),mean(control),.15);
  near(sd(ages),sd(control),.18);
 }
});

test('naturally seeded rosettes keep existing crown positions, flowering mounts and live-only slots',()=>{
 const scene=exampleWorlds.find(w=>w.id==='wetland'),lib=scene.create(null,seed,{live:true});
 const all=reedFamily(lib,true),assets=all.slice(0,1+all.findIndex(p=>p.speciesId===plant.id));
 const asset=assets.at(-1),palette=new Map(lib.materials.map(m=>[m.id,m]));
 assert.equal(asset.speciesId,plant.id);
 assert.ok(instancedReed(asset)&&!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===plant.id));
 const stems=asset.parts.filter(p=>p.marks.some(m=>m.id.startsWith('bloom-')));
 assert.equal(stems.length,2);
 for(const p of asset.parts)for(const m of p.marks)assert.ok(supportedMark(p,m,palette),m.id);
 for(const p of stems){
  const marks=seasonalMarks(plant.id,p);
  const centers=marks.filter(m=>m.id.startsWith('bloom-'));
  assert.equal(centers.length,9);
  for(const c of centers){
   const petals=marks.filter(m=>m.id.startsWith('petal-'+c.id.slice(6)+'-'));
   assert.equal(petals.length,3);
   for(const m of petals)assert.deepEqual(m.root,c.root);
  }
  const flower=plantWindow(plant.id,'petal-0-0-0');
  const fruit=plantWindow(plant.id,marks.find(m=>m.id.startsWith('fruit-')).id);
  assert.deepEqual([growthOnDay(flower,155),growthOnDay(fruit,155),growthOnDay(flower,285),growthOnDay(fruit,285)],[1,0,0,1]);
 }
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(assets,land.transectViewpoints().swale.target,plant.id).target;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const variants=assets.map(({id,speciesId,name,ecology})=>({id,speciesId,name,ecology:{palmRole:ecology.palmRole}}));
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE);
 const plants=land.crowns(i,j,assets),old=land.crowns(i,j,assets.slice(0,-1));
 assert.deepEqual(worker.crowns(i,j,variants),plants);
 assert.deepEqual(plants.filter(a=>a.speciesId!==plant.id),old);
 assert.ok(plants.some(a=>a.speciesId===plant.id&&a.years>0));
 for(const a of plants.filter(p=>p.speciesId===plant.id)){
  assert.ok(arrowheadRates(land.environment(a.x,a.z)).fit>0);
  assert.ok(old.every(q=>Math.hypot(q.x-a.x,q.z-a.z)>=plant.gap));
 }
});

function field(){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed);
 const land={height:x=>x>10.2?.08:-.16,climate:{solarHour:12,airTemperature:26},environment:()=>soil};
 return {ecology,land,time:0,windSpeed:0,seaLevel:0,bioHours:0};
}
function survey(ctx,n=12){
 const sites=pondhawkSites(Array(n).fill({x:10,z:3}),randomSequence(1),'gulf:0');
 stepPondhawks(sites,0,ctx);
 return sites;
}
const present=a=>a.present;
const gnat=()=>({guild:'sandGnats',speciesId:'sand-gnat',alive:true,visibility:1,emerged:true,
 airborne:true,foodSector:'gulf:0',id:'flying-midge',x:10,y:.35,z:3,len:.006,width:.002});

test('adult visits require a wet margin and local flying prey, with staggered renewal',t=>{
 const ctx=field(),{land,ecology}=ctx;
 const stats=sites=>{
  const visits=sites.filter(present);
  return [visits.length/sites.length,mean(visits.map(a=>+a.male)),mean(visits.map(a=>a.size)),sd(visits.map(a=>a.size))];
 };
 for(const change of [{height:()=>-.1},{height:()=>.1},{environment:()=>({...soil,salinity:.37})}])
  assert.equal(survey({...ctx,land:{...land,...change}}).filter(present).length,0);
 const first=survey(ctx,512),initial=stats(first),partial=survey({...ctx,land:{...land,environment:()=>({...soil,salinity:.24})}},512);
 assert.ok(partial.some(present)&&partial.filter(present).every((p)=>first.some(q=>q.id===p.id&&q.present)));
 assert.ok(stats(partial)[0]<initial[0]*.7);
 near(initial[0],pondhawkSupply(ecology,'gulf:0'),.07);
 stepPondhawks(first,0,{...ctx,bioHours:240});
 const late=stats(first);
 t.diagnostic(JSON.stringify({initial,late,brackish:stats(partial)}));
 initial.forEach((v,i)=>near(v,late[i],[.09,.12,.0005,.00035][i]));
 const direct=survey({...ctx,bioHours:48}),continuous=survey(ctx);
 // A disturbance affects the next cohort. Existing visitors survive
 // the tide change, and can be watched until they depart.
 const change={...ctx,land:{...land,height:()=>.08}},recent=survey(ctx);
 stepPondhawks(recent,1/60,change);
 assert.ok(recent.some(present));
 stepPondhawks(recent,0,{...change,bioHours:7});
 assert.ok(!recent.some(present));
 stepPondhawks(recent,0,{...ctx,bioHours:14});
 assert.ok(recent.some(present));
 for(let bioHours=1;bioHours<=48;bioHours++)stepPondhawks(continuous,0,{...ctx,bioHours});
 // The same visits arrive when intervening surveys are skipped. The
 // biological clock alone does not integrate the current gaze or feet.
 const census=sites=>sites.map(({id,present,size,male,lookout,yaw})=>({id,present,size,male,lookout,yaw}));
 assert.deepEqual(census(continuous),census(direct));
 const depleted=field();
 depleted.ecology.guilds.sandGnats=depleted.ecology.guilds.kelpFlies=0;
 assert.ok(!survey(depleted).some(present));
});

test('a hunt follows live prey, with articulated turns, real contact and a single food debit',()=>{
 const ctx=field(),prey=gnat(),a=survey(ctx).find(present);
 const stock=()=>localStock(ctx.ecology,'sandGnats',a.foodSector),initial=stock();
 const {x,y,z,yaw}=a;
 assert.equal(a.attention.id,'bank');
 assert.ok(a.buzz.feet.filter(Boolean).length>=3);
 ctx.prey=[prey];
 const tick=()=>{ctx.time+=1/60;stepPondhawks([a],1/60,ctx);};
 ctx.land.climate.solarHour=0;
 for(let i=0;i<12;i++)tick();
 near(stock(),initial);
 near(a.x,x);near(a.z,z);
 ctx.land.climate.solarHour=12;
 tick();
 assert.ok(Math.abs(a.yaw-yaw)<.25&&a.attention.id===prey.id);
 for(let i=0;i<9;i++)tick();
 assert.ok(a.airborne&&a.state==='hawking'&&a.y>y&&Math.abs(a.buzz.swing)+Math.abs(a.buzz.elevation)>.01);
 assert.ok(!basketContact(a,{...prey,x:a.x,z:a.z,y:a.y+.015}));
 assert.equal(stock(),initial);
 const saved=json(a);
 function draw(distance){
  const graphics=[];
  function add(out,...v){assert.ok(v.every(Number.isFinite));const g={};out.push(g);return g;}
  drawPondhawks([a],{x:a.x+distance,y:a.y,z:a.z},20,graphics,add,add,null,null,800);
  return graphics.length;
 }
 assert.ok(draw(.15)>draw(2)&&draw(2)>draw(8));
 assert.deepEqual(json(a),saved);
 for(let i=0;i<115&&prey.alive;i++)tick();
 assert.ok(!prey.alive&&basketContact(a,prey));
 const paid=stock();
 assert.ok(paid<initial);
 for(let i=0;i<100;i++)tick();
 near(stock(),paid);
 assert.ok(!a.airborne&&a.buzz.feet.some(Boolean));
});

test('sampled hunting history cannot consume the current census or recreate a meal on restore',()=>{
 const ctx=field(),prey=gnat(),start=localStock(ctx.ecology,prey.guild,prey.foodSector);
 ctx.prey=[prey];
 const sites=survey(ctx);
 assert.ok(sites.some(a=>a.present&&a.digestUntil!=null));
 assert.ok(prey.alive);
 near(start,localStock(ctx.ecology,prey.guild,prey.foodSector));
 const copy=json(sites);
 stepPondhawks(copy,0,ctx);
 assert.deepEqual(copy,json(sites));
});

function gulf(){
 const land=new Wetland(seed,undefined,null,1,initialRunup),{ecology:e}=field();
 e.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:e,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(2,land,'gulf');
 return {land,sim,e};
}
const source=sim=>sim.sectorRecords.get('gulf:2').pondhawks;
test('a wing picks up one visitor, which can escape across shores without duplicating its site',()=>{
 const {land,sim,e}=gulf();
 const src=()=>source(sim),dest=()=>sim.sectorRecords.get('bay:1').pondhawks;
 sim.spawnSector(1,land,'bay');
 const a=src().find(present),i=src().indexOf(a);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const point=new Vector3(...pondhawkPose(a).wing(1,false,.036,.45));
 assert.equal(fauna.beginGrab(point,.0006),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,246,72);
 fauna.moveGrab(new Vector3(x,Math.max(.42,land.height(x,z)+.25),z));
 assert.ok(Math.hypot(x-a.x,z-a.z)<.06);
 fauna.endGrab();
 assert.equal(dest()[0],a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried);
 assert.ok(!src()[i].present&&src()[i].site===a.site&&!src().some(b=>b.id===a.id));
 const before=json(a);
 sim.restorePopulation(json(sim.populationSnapshot()),land,e);
 assert.deepEqual(json(dest()),[before]);
 assert.ok(!src()[i].present);
 const ctx={land,ecology:e,seaLevel:.22,time:0,bioHours:sim.bioHours};
 for(let j=1;j<=20;j++)stepPondhawks(dest(),1/60,{...ctx,time:j/60});
 const b=dest()[0];
 assert.ok(b.buzz.amplitude>.1&&Math.hypot(b.x-before.x,b.z-before.z,b.y-before.y)>.04);
 for(let j=21;j<=120;j++)stepPondhawks(dest(),1/60,{...ctx,time:j/60});
 assert.ok(!b.releaseAlarm);
 const later={...ctx,bioHours:ctx.bioHours+72,time:200};
 stepPondhawks(dest(),0,later);
 stepPondhawks(src(),0,later);
 assert.equal(dest().length,0);
 assert.ok(src()[i].cycle>a.cycle&&src()[i].site===a.site&&src()[i].id!==a.id);
});

test('pondhawk poses survive travel and the wildlife worker follows the same flight',()=>{
 const {land,sim,e:eco}=gulf(),sites=source(sim);
 const record={hour:sim.bioHours,pondhawks:json(sites)};
 archiveSites(record,land,0,sim.time);
 const saved=json(record);
 function revisit(seconds){
  const time=sim.time+seconds;
  const list=returnSites({...sim,time},land,'gulf:2',record,'pondhawks',0);
  stepPondhawks(list,0,{land,ecology:eco,time,prey:sim.agents,bioHours:sim.bioHours,seaLevel:0});
  return json(list);
 }
 assert.deepEqual(revisit(0),json(sites));
 assert.deepEqual(revisit(5),revisit(5));
 assert.deepEqual(revisit(5).map(a=>a.id),sites.map(a=>a.id));
 assert.deepEqual(json(record),saved);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(json(source(world.root.sim)),json(sites));
 }
});

test('submerged wings stop driving and a current receives the opposite water impulse',()=>{
 const ctx=field(),body=survey(ctx).find(present),dt=1/120;
 for(const sizeScale of [.8,1.25])for(const current of [-.4,0,.4]){
  const a={...json(body),x:10,y:-.055,z:3,bed:-.16,sizeScale,vx:0,vy:0,vz:0};
  a.buzz.feet=[];
  const exchange=new WaterExchange({flow:{x:current,y:0,z:0}},dt);
  stepPondhawks([a],dt,{...ctx,exchange,time:dt});
  assert.equal(a.buzz.amplitude,0);
  assert.equal(Math.sign(a.vx),Math.sign(current));
  assert.ok(a.y>-.055&&a.y<0&&!a.airborne);
  const cell=exchange.cells.values().next().value,m=animalMass(a);
  // Weight is the only external impulse below the waterline.
  near(m*a.vx+cell.jx,0,1e-11);
  near(m*(a.vy+dt*9.81)+cell.jy,0,1e-11);
 }
});

test('a grounded fly or a paused food budget cannot fund a capture',()=>{
 const ctx=field(),prey=gnat(),a=survey(ctx).find(present);
 const initial=localStock(ctx.ecology,prey.guild,prey.foodSector);
 for(const airborne of [false,true]){
  prey.airborne=airborne;
  for(let i=0;i<60;i++){
   ctx.time+=1/60;
   stepPondhawks([a],1/60,{...ctx,prey:[prey],elapsedHours:0});
  }
  assert.ok(prey.alive&&!a.captures);
  assert.equal(a.airborne,airborne);
  near(localStock(ctx.ecology,prey.guild,prey.foodSector),initial);
 }
});
