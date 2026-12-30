import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {barrierIndex} from '../src/asset-studio/wildlife-barriers.js';
import {advanceReserves,packReserves,reserveRates} from '../src/asset-studio/wildlife-metabolism.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {CoastalEcologySim,intervalClimate} from '../src/asset-studio/coastal-ecology.js';
import {seedEncrusters,stepEncrusters,cementHolds} from '../src/asset-studio/ivory-barnacle.js';
import {valves} from '../src/asset-studio/oyster-form.js';
import {seedValves,waterFood,spatMass} from '../src/asset-studio/eastern-oyster.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {dorsalRig,seahorseSpine} from '../src/asset-studio/lined-seahorse.js';
import {pipeRation,swimPipefish,pipeHull} from '../src/asset-studio/gulf-pipefish.js';
import {stepBedAnimal,canSettle} from '../src/asset-studio/coastal-bed-animals.js';
import {seahorse} from '../src/asset-studio/coastal-bed-stocks.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';

const key='gulf:1',bay='bay:0',wind={speed:2,x:1,z:1};
const near=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const point=p=>new Vector3().copy(p);
const saved=p=>JSON.parse(JSON.stringify(p));
const view=sim=>Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
const horse=sim=>sim.agents.find(a=>a.speciesId===seahorse.id&&a.sectorKey===bay&&a.alive!==false);
function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{land,habitatTravel:true,smallBedWildlife:true,ecology:eco,articulatedWorms:true});
 const tick=()=>{
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
 };
 return {land,eco,sim,tick};
}
function meadow(){
 const b=beach();
 b.sim.spawnSector(0,b.land,'bay');
 const a=horse(b.sim);
 assert.ok(a?.seahorse);
 return {...b,a};
}
const mussels=rec=>rec.encrusters.filter(a=>a.hostShell);
const reef=({land,eco})=>seedEncrusters(land,1,worldAtShore,null,eco,true);

test('the same tides give overlapping cohorts on small and large valves, and none without wet rock',t=>{
 const {land,eco}=beach();
 const water=waterFood(eco,key);
 const population=(years,scale=1,altitude=-.15,food=water)=>{
  const sites=Array.from({length:24},(_,i)=>({id:'test:'+i,x:i*.19-12,y:altitude,z:0,nx:0,ny:1,nz:0,oyster:true,seed:3661*i+282241,diameter:(.062+.007*(i%5))*scale}));
  const rec={bases:[],encrusters:[]};
  seedValves(rec,land,sites,food,years,true);
  const m=mussels(rec).filter(a=>a.cement);
  const mean=f=>m.length?m.reduce((s,a)=>s+f(a),0)/m.length:0;
  const d=mean(a=>a.len),age=mean(a=>a.age);
  return {n:m.length,loose:mussels(rec).length-m.length,mm:d*1000,spread:1000*Math.sqrt(mean(a=>(a.len-d)**2)),yr:age/8760,cov:mean(a=>(a.len-d)*(a.age-age))};
 };
 const start=population(5),long=population(12),small=population(5,.56);
 t.diagnostic(JSON.stringify({start,long,small}));
 assert.ok(start.loose>0&&long.loose>0);
 assert.ok(start.n>6&&Math.abs(start.n-long.n)<=5);
 assert.ok(start.cov>0&&long.cov>0&&start.spread>3);
 assert.ok(Math.abs(start.yr-long.yr)<.4&&Math.abs(start.mm-long.mm)<7&&Math.abs(start.spread-long.spread)<7);
 assert.ok(small.n<start.n&&small.mm<start.mm);
 assert.equal(population(5,1,2).n,0);
 assert.equal(population(5,1,-.15,{...water,larvae:0}).n,0);
});

test('the upper valve carries its own cohort and loss of the underlying shell releases the mussel',()=>{
 const setup=beach(),{land,eco,sim}=setup,rec=reef(setup);
 const m=mussels(rec).find(a=>a.cement),host=rec.encrusters.find(a=>a.id===m.hostShell);
 const base=rec.bases.find(b=>b.id===host.baseId);
 rec.bases=[base];rec.encrusters=[m,host];
 sim.sectorRecords.set(key,rec);
 assert.equal(smallWildlifeView(sim,land,'hooked-mussel',m).subject,m);
 const ctx={land,ecology:eco,seaLevel:-1,elapsedHours:.002};
 const step=()=>stepEncrusters(rec,key,.05,ctx);
 const onShell=()=>{
  const lid=valves(host)[1];
  near(point(m).distanceTo(lid.center.clone().addScaledVector(lid.y,lid.h+.5*m.height)));
  near(point(lid.y).dot(new Vector3(m.nx,m.ny,m.nz)),1);
 };
 const mass=()=>eco.resources.phytoplankton+eco.resources.sedimentFood+eco.resources.plankton+
  (rec.biodeposits??0)+rec.encrusters.reduce((s,a)=>s+a.massStock,0);
 const total=mass();
 for(let i=0;i<20;i++)step();
 const dry=point(m),food=eco.resources.phytoplankton;
 onShell();assert.ok(m.openness<.01);
 ctx.seaLevel=.5;
 for(let i=0;i<60;i++)step();
 onShell();
 assert.ok(point(m).distanceTo(dry)>.001&&m.openness>.8&&eco.resources.phytoplankton<food);
 near(mass(),total);
 host.life=host.age;
 step();
 assert.ok(!host.alive&&!m.cement&&m.falling&&m.alive);
 near(mass(),total);
 const y=m.y;step();
 assert.ok(m.y<y);
});

test('thread failure, live handling and larval costs survive an independent oyster census',()=>{
 const setup=beach(),{sim,land,eco}=setup;
 sim.sketchWildlife=true;
 sim.spawnSector(1,land,'gulf');
 const rec=sim.sectorRecords.get(key),m=mussels(rec).filter(a=>a.cement).sort((a,b)=>b.len-a.len)[0];
 const o=rec.encrusters.find(a=>a.id===m.hostShell),pos=point(m);
 assert.ok(cementHolds(m,-9*m.nx,-9*m.ny,-9*m.nz));
 const hand=view(sim);
 assert.equal(hand.beginGrab(pos,.0005),1);
 hand.moveGrab(pos.clone().addScalar(.00003));
 assert.ok(m.carried&&m.cement&&!o.carried);
 hand.moveGrab(pos.clone().add(new Vector3(.08,.16,0)));hand.endGrab();
 assert.ok(!m.cement&&!m.carried&&m.falling&&m.alarm>0&&o.cement);
 const y=m.y;
 stepEncrusters(rec,key,.025,{land,ecology:eco,seaLevel:.45});
 assert.ok(m.y<y&&m.y>y-.01);
 const snapshot=saved(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,eco);
 const check=()=>mussels(sim.sectorRecords.get(key)).find(a=>a.id===m.id);
 near(check().y,m.y);assert.ok(!check().cement&&check().falling);
 const go=along=>sim.ensureSectorsAround(...worldAtShore(land,-5,along),land);
 go(820);assert.ok(!sim.sectorRecords.has(key));
 go(60);assert.equal(check().id,m.id);assert.ok(!check().cement);
 const patch=sim.sectorRecords.get(key);
 const host=patch.encrusters.find(a=>a.id===o.id);
 const seat=patch.bases.find(b=>b.id===host.baseId);
 patch.bases=[seat];patch.encrusters=[host];
 // Shield the host from drill immigration by freshening the site.
 // With marine salinity this host may be eaten before the new settlement.
 const sheltered=Object.create(land);
 sheltered.environment=()=>({salinity:.38});
 const ctx={land:sheltered,ecology:eco,seaLevel:.45,elapsedHours:4};
 const larvae=changeFood(eco,'plankton',key,-5);
 for(let i=0;i<100;i++)stepEncrusters(patch,key,.05,ctx);
 assert.ok(host.alive&&host.cement);
 assert.equal(mussels(patch).length,0);
 changeFood(eco,'plankton',key,-larvae);
 const start=eco.resources.plankton;
 for(let i=0;i<3000&&!mussels(patch).length;i++)stepEncrusters(patch,key,.05,ctx);
 const young=mussels(patch)[0];
 assert.ok(young?.cement&&young.id!==m.id&&young.hostShell===host.id);
 assert.ok(start-eco.resources.plankton>=.999*spatMass);
});

test('a change of focus can swivel one eye before the body, and current loads the tail and water together',()=>{
 const {land,eco,a}=meadow();
 const ctx={land,ecology:eco,seaLevel:0,time:0,sea:{flow:()=>({x:.14,z:.08})}};
 const exchange=new WaterExchange(ctx,.05);
 const v=[a.vx,a.vy,a.vz],m=animalMass(a),yaw=a.yaw,old=structuredClone(a.seahorse);
 const other=structuredClone(a);
 a.bearing=other.bearing=yaw+1.5;a.stateTimer=other.stateTimer=1;
 a.attention={id:'moving',kind:'player',x:a.x-.4*Math.sin(yaw),y:a.y+.17,z:a.z+.4*Math.cos(yaw),until:1,duration:1,score:1};
 other.attention={...a.attention,y:a.y-.19};
 swimPipefish(a,.05,{...ctx,exchange});
 swimPipefish(other,.05,ctx);
 assert.ok(Math.abs(a.yaw-yaw)<.2&&Math.abs(a.seahorse.neck-old.neck)<.57);
 assert.ok(a.seahorse.eyes[1].tilt>other.seahorse.eyes[1].tilt);
 assert.equal(a.seahorse.eyes[0].tilt,other.seahorse.eyes[0].tilt);
 assert.notDeepEqual(a.seahorse.tail,old.tail);
 const [cell]=exchange.cells.values();
 for(const [i,k] of ['x','y','z'].entries())near(cell['j'+k]+m*(a['v'+k]-v[i]));
 assert.ok(Math.abs(cell.jx)>1e-10);
 const links=[];
 pipeHull(a,(p,q)=>links.push([p,q]));
 assert.equal(links.length,seahorseSpine(a).length-1);
 for(let j=1;j<links.length;j++)near(point(links[j-1][1]).distanceTo(links[j][0]));
 assert.ok(links[0][0].y<a.y&&links.at(-1)[1].y>a.y);
 const calm=structuredClone(other);
 for(let i=0;i<45;i++){
  swimPipefish(a,.05,ctx);
  swimPipefish(calm,.05,{...ctx,sea:null});
 }
 assert.ok(a.x>calm.x+.11);
 assert.ok(seahorseSpine(a).every(p=>p.y>=land.height(p.x,p.z)));
});

test('the meadow and local prey gate feeding through the articulated snout',()=>{
 const {land,eco,a}=meadow();
 const ctx={land,ecology:eco,seaLevel:0,time:0,marineLight:1};
 assert.ok(pipeRation(a,ctx,0)>0);
 assert.equal(pipeRation(a,{...ctx,marineLight:0},0),0);
 const bare=Object.create(eco);bare.canopyAt=()=>.15;
 assert.equal(canSettle(seahorse,bare,bay,a),false);
 assert.equal(pipeRation(a,{...ctx,ecology:bare},0),0);
 const high=structuredClone(a);
 high.y=-.02;assert.equal(pipeRation(high,ctx,0),0);
 const prey=eco.foodAt('meiofauna',bay),stock=eco.foodAt(a.guild,bay),net=eco.marineBalance();
 a.feedTimer=0;a.satiation=.2;
 stepBedAnimal(a,.025,ctx);
 assert.equal(a.state,'feeding');
 assert.ok(eco.foodAt('meiofauna',bay)<prey&&eco.foodAt(a.guild,bay)>stock);
 near(eco.marineBalance(),net);
});

const pose=a=>saved([a.x,a.y,a.z,a.yaw,a.pitch,a.vx,a.vy,a.vz,a.seahorse,a.attention,a.feedTimer,a.satiation,a.energy]);
test('travel, active restore and hand release keep a single resident with an articulated tail',()=>{
 const {sim,land,eco,a,tick}=meadow();
 sim.agents=[a];
 const hand=view(sim),p=point(seahorseSpine(a)[2]);
 assert.equal(hand.beginGrab(p,.002),1);
 assert.equal(hand.hand[0].animal,a);
 const grip={mass:hand.hand[0].mass},release=struggle(grip,hand.hand);
 const old=structuredClone(a.seahorse);
 grip.struggle(new Vector3(40,0,0),{velocity:new Vector3()},1/60);
 hand.moveGrab(p.clone().add(new Vector3(.11,.09,.02)));
 assert.ok(a.carried&&a.fear===1);
 assert.notEqual(old.wave,a.seahorse.wave);
 assert.notDeepEqual(old.tail,a.seahorse.tail);
 release();hand.endGrab();
 const dropped=point(a);
 tick();
 assert.ok(!a.carried&&a.handMemory&&a.releaseAlarm&&a.state==='escaping');
 assert.ok(point(a).distanceTo(dropped)>0&&point(a).distanceTo(dropped)<.04);
 const state=pose(a),snapshot=saved(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,eco);
 assert.deepEqual(pose(horse(sim)),state);
 const travel=along=>sim.ensureSectorsAround(...worldAtShore(land,255,along),land);
 travel(864);assert.equal(horse(sim),undefined);
 const away=saved(sim.populationSnapshot());
 const home=()=>{
  travel(12);
  const local=sim.agents.filter(b=>b.speciesId===seahorse.id&&b.sectorKey===bay);
  assert.equal(local.length,1);
  const b=local[0];
  assert.ok(b.y>land.height(b.x,b.z)&&b.y<0);
  assert.equal(b.satiation,a.satiation);
  return pose(b);
 };
 const returned=home();
 sim.restorePopulation(away,land,eco);
 assert.deepEqual(home(),returned);
});

test('the worker and the live coast agree, detail changes only the number of projected plates',()=>{
 const {sim,land,eco,a,tick}=meadow();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const before=pose(a),vp=smallWildlifeView(sim,land,a.speciesId,a);
 assert.equal(vp.subject,a);assert.equal(vp.grounded,false);
 const draw=pixels=>{
  let range;
  const rows=collectFaunaEllipsoids(sim,new Vector3(...vp.position),3,[],null,(owner,i,j)=>{
   if(owner===a)range=[i,j];
  },1,pixels);
  assert.ok(range&&range[1]>range[0]);
  for(const e of rows.slice(...range))assert.ok(e.bedAligned&&Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.sx+e.sy+e.sz));
  return range[1]-range[0];
 };
 assert.ok(draw(1700)>draw(9));
 assert.deepEqual(pose(a),before);
 for(let i=1;i<=6;i++){tick();worker.step({...input,dt:.05,tick:i});}
 assert.deepEqual(pose(a),pose(horse(worker.root.sim)));
 assert.notDeepEqual(pose(a),before);
});

test('earlier coast saves add the bay survey once and a later empty meadow stays empty',()=>{
 const {sim,a,land,eco}=meadow();
 a.alive=false;
 const empty=saved(sim.populationSnapshot());
 sim.restorePopulation(saved(empty),land,eco);assert.equal(horse(sim),undefined);
 const old=JSON.parse(JSON.stringify(empty,(k,v)=>k==='horseSurvey'?undefined:v));
 sim.restorePopulation(old,land,eco);assert.ok(horse(sim));
 sim.restorePopulation(saved(sim.populationSnapshot()),land,eco);
 assert.equal(sim.agents.filter(b=>b.speciesId===seahorse.id).length,1);
});

test('pipefish and seahorses in a Gulf meadow share prey but keep separate censuses',()=>{
 const {sim,land,eco}=beach();
 sim.spawnSector(0,land,'gulf');
 const pipe=sim.agents.find(a=>a.pipe),horse=sim.agents.find(a=>a.seahorse);
 assert.ok(pipe&&horse&&pipe!==horse&&pipe.guild===horse.guild);
 assert.ok(pipe.sectorKey===horse.sectorKey&&point(pipe).distanceTo(horse)>0);
 const state=saved(sim.populationSnapshot());
 for(const [removed,kept] of [[pipe,horse],[horse,pipe]]){
  sim.restorePopulation(saved(state),land,eco);
  const pick=a=>sim.agents.find(b=>b.speciesId===a.speciesId&&b.alive!==false);
  pick(removed).alive=false;
  const pose=saved(dorsalRig(pick(kept)));
  sim.restorePopulation(saved(sim.populationSnapshot()),land,eco);
  assert.equal(pick(removed),undefined);
  assert.deepEqual(saved(dorsalRig(pick(kept))),pose);
 }
});

test('fast cross-flow damps relative velocity in both hunters at two sizes',()=>{
 const {sim,eco}=meadow(),land={height:()=>-1};
 for(const a of [horse(sim),sim.agents.find(b=>b.pipe)])for(const sizeScale of [.53,1])for(const z of [-1,.32,1]){
  const p=structuredClone(a);
  Object.assign(p,{x:0,y:-.9,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,bearing:0,stateTimer:1,sizeScale});
  const ctx={land,ecology:eco,seaLevel:0,time:0,sea:{flow:()=>({x:0,z})}};
  ctx.exchange=new WaterExchange(ctx,.05);
  swimPipefish(p,.05,ctx);
  const [cell]=ctx.exchange.cells.values();
  assert.ok(p.vz/z>.5&&p.vz/z<1&&p.z/z>0&&p.z/z<.05);
  near(cell.jz+animalMass(p)*p.vz);
 }
});

test('a tail obstruction arrests a drifting seahorse without rotating the body through it',()=>{
 const {a,eco}=meadow(),land={height:()=>-1};
 Object.assign(a,{x:0,y:-.9,z:0,vx:0,vy:0,vz:.32,yaw:0,pitch:0,bearing:0,stateTimer:1});
 const tip=seahorseSpine(a)[0],r=.001;
 const drift=x=>{
  const p=structuredClone(a);
  const wall={x,y:tip.y,z:tip.z+.008,hx:r,hy:r,hz:r,g:{radius:r}};
  swimPipefish(p,.05,{land,ecology:eco,seaLevel:0,time:0,sea:{flow:()=>({x:0,z:.32})},shellField:barrierIndex([wall])});
  return p;
 };
 const free=drift(tip.x+.15),blocked=drift(tip.x);
 assert.ok(free.z>.008);near(blocked.z);near(blocked.yaw);near(blocked.vz);
 assert.deepEqual(blocked.seahorse.tail.map(q=>q.angle),a.seahorse.tail.map(q=>q.angle));
});

test('seahorse posture and feeding condition overlap a later daylight cycle under the same boundary',t=>{
 const {land,eco,sim}=beach();
 eco.restore(regionalSample(2187,181).state);
 land.climate={...land.climate,dayOfYear:181};
 for(let i=-8;i<8;i++)sim.spawnSector(i,land,'bay');
 const fish=sim.agents.filter(a=>a.seahorse&&a.alive!==false);
 assert.ok(fish.length>=10);
 const mean=f=>fish.reduce((u,a)=>u+f(a),0)/fish.length;
 const summary=f=>{
  const m=mean(f);
  return [m,Math.sqrt(mean(a=>(f(a)-m)**2))];
 };
 const stats=()=>{
  const height=summary(a=>100*(a.y-a.bedY)),speed=summary(a=>1000*a.speed);
  const stroke=summary(a=>a.seahorse.amplitude),energy=summary(a=>a.energy);
  const covariance=mean(a=>(1000*a.speed-speed[0])*(a.seahorse.amplitude-stroke[0]));
  return {height,speed,stroke,energy,covariance};
 };
 const start=stats();
 // Local light cycle with the regional food boundary fixed. Each fish
 // still pays for maintenance and clears the patch when taking prey.
 const ctx={land,ecology:eco,time:0,seaLevel:0};
 const row=[],rates=[],result=[],dt=.05;
 for(let i=0;i<6000;i++){
  ctx.time=i*dt;
  if(i%5===0)ctx.marineLight=eco.forcing(intervalClimate(land.climate,dt*i*.08),null,0).marineLight;
  for(const a of fish){
   packReserves(a,dt,ctx,0,row);
   reserveRates(row,0,rates,0);
   advanceReserves(row,rates,result);
   [a.energy,a.satiation,a.stamina]=result;a.fatigue=1-a.stamina;
   a.hunger=a._calcHunger=1-(.65*a.energy+.35*a.satiation);
   a.phase+=dt*(2.5+4*(a.activity??1));
   a.feedTimer=Math.max(0,a.feedTimer-dt);
   stepBedAnimal(a,dt,ctx);
   advanceGaze(a,dt,ctx.time);
  }
 }
 const later=stats();
 t.diagnostic(JSON.stringify({n:fish.length,start,later}));
 assert.ok(start.covariance>0&&later.covariance>0);
 for(const [trait,tolerance] of Object.entries({height:.25,speed:.8,stroke:.05,energy:.1})){
  const [a,b]=start[trait],[c,d]=later[trait];
  assert.ok(Math.abs(a-c)<tolerance&&b>0&&d>b*.45&&d<b*2,trait);
 }
});
