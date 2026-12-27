import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {carrionAxes,driftCarrion,volume} from '../src/asset-studio/immersed-body.js';
import {advanceRemains} from '../src/asset-studio/coastal-carrion.js';
import {stepNight,lightResponse} from '../src/asset-studio/night-life/forage.js';
import {startBell,primeBell,swimBell} from '../src/asset-studio/night-life/bell.js';
import {pelagicNight,maskProfile,subtidal} from '../src/asset-studio/night-life/subtidal.js';
import {gold,wetGold} from '../src/asset-studio/night-life/sea-surface.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {travelMode} from '../src/asset-studio/wildlife-locomotion.js';
import {placeReturn} from '../src/asset-studio/wildlife-travel.js';
import {occupied} from '../src/asset-studio/wildlife-presence.js';

const seed=2187,key='gulf:0',step=1/60;
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
const sea={seaLevel:0,height:()=>0};
const habitat=()=>({land:{height:()=>-3},sea,time:0,seaLevel:0,carcasses:[],hiddenRemains:[]});
const corpse=(rho=1060)=>({x:0,y:-1,z:0,len:.18,width:.071,height:.064,nutrition:.7,ttl:120,foodSector:key,
 subtidal:true,densityKgM3:rho,yaw:0,unitMass:.008,vx:0,vy:0,vz:0});
function animal(s=pelagicNight){
 return {id:12,speciesId:s.id,guild:'decomposers',jet:s.jet,lifeStage:'adult',color:s.color,alive:true,
  x:0,y:-1,z:0,bedY:-3,vx:0,vy:0,vz:0,homeX:0,homeZ:0,phase:0,rank:.34,yaw:0,emerged:true,
  visibility:1,nightGrowth:1,energy:.35,activity:1,pace:s.pace,decomposer:true,subtidal:true,stamina:1,
  height:s.height,width:s.width,len:s.length,densityKgM3:s.density,sizeScale:1,foodSector:key,sectorKey:key};
}
function tick(a,ctx,n){
 for(let i=0;i<n;i++){
  ctx.time+=step;
  stepNight(a,step,ctx);
 }
}
const world=(ctx,a)=>Object.assign(new CoastalFaunaSim(seed),{time:ctx.time,agents:[a],land:ctx.land,swaleLevel:0,habitatTravel:true});
const render=(sim,a,d=.39)=>collectFaunaEllipsoids(sim,{x:a.x+d,y:a.y,z:a.z},36,[],null,null,1,550);

test('rising, neutral and sinking remains exchange impulse, shrink, drift and rest on the bed',()=>{
 const ctx=habitat(),heavy=corpse(),light=corpse(700),neutral=corpse(1000);
 driftCarrion(neutral,1,ctx);
 near(neutral.y,-1);
 driftCarrion(light,3,ctx);
 assert.ok(light.y>-.03&&light.y<0);
 const m=heavy.densityKgM3*volume(carrionAxes(heavy));
 ctx.flow={x:.52,y:0,z:.16};
 ctx.exchange=new WaterExchange(ctx,step);
 driftCarrion(heavy,step,ctx);
 const cell=[...ctx.exchange.cells.values()][0];
 near(m*heavy.vx+cell.jx,0);
 near(m*heavy.vz+cell.jz,0);
 near(m*(heavy.vy+step*9.81)+cell.jy,0);
 assert.ok(heavy.y< -1&&heavy.y> -1.02&&heavy.x>0);
 delete ctx.exchange;
 const reserve=corpse();
 const sim={...ctx,carcasses:[heavy],hiddenRemains:[reserve]};
 advanceRemains(sim,1,0,0,1,ctx);
 assert.ok(heavy.y<-.1&&heavy.y> -2&&reserve.y< -1&&reserve.x>.05);
 driftCarrion(heavy,12,ctx);
 near(heavy.y,-3+carrionAxes(heavy).r);
 const v=volume(carrionAxes(heavy));
 heavy.nutrition*=.125;
 near(volume(carrionAxes(heavy)),v/8);
});

test('a cruising bell turns toward an actual falling meal, moves its eyes, coasts and reacts to crossflow',()=>{
 const a=animal(),ctx=habitat(),car=Object.assign(corpse(1003),{x:.55,y:-1.02,z:.31});
 ctx.carcasses=[car];
 let intake=0,first;
 ctx.ecology={decompose(k,q,source,marine){
  assert.equal(k,key);assert.equal(source,car);assert.ok(marine);
  intake+=q;car.nutrition-=q/car.unitMass;first??=ctx.time;return q;
 }};
 startBell(a,ctx.land);
 const tail=a.bell.feelers[0].nodes.at(-1),initial={...tail};
 tick(a,ctx,1);
 assert.ok(a.gazeYaw>0&&a.yaw>0&&a.yaw<.01&&delta(tail,initial)<.002);
 assert.equal(intake,0);
 let peak=0;
 for(let i=0;i<330;i++){
  driftCarrion(car,step,ctx);
  tick(a,ctx,1);
  peak=Math.max(peak,a.vx);
 }
 assert.ok(first>1&&intake>0&&a.y< -1.08&&a.z>.14);
 near(intake,a.mealMass);near(intake,(.7-car.nutrition)*car.unitMass);
 assert.ok(peak>.1&&a.vx<.5*peak);
 assert.ok(a.attention?.kind==='food'&&delta(tail,initial)>.15);
 const old=structuredClone(a);
 for(const d of [.4,3,10])assert.ok(render(world(ctx,a),a,d).length);
 assert.deepEqual(a,old);
 const idle=animal();
 lightResponse(idle,0,.1);
 const moving=structuredClone(idle),still=habitat();
 tick(idle,still,60);
 tick(moving,{...still,flow:{x:0,z:.52}},60);
 near(idle.phase,0);near(moving.phase,0);near(idle.z,0,.002);
 assert.ok(moving.z>.23);
});

test('a bell can be picked up by its feeler, restrained, released, and returned to open water',()=>{
 const a=animal(),ctx=habitat();
 tick(a,ctx,30);
 const sim=world(ctx,a);
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const tip=a.bell.feelers[1].nodes.at(-1);
 const p=new Vector3().copy(tip);
 assert.equal(view.beginGrab(p,.003),1);
 view.moveGrab(p.add(new Vector3(.31,.26,.09)));
 near(delta(p,tip),0);
 const held={...a};
 tick(a,ctx,10);
 near(delta(a,held),0);near(held.phase,a.phase);
 view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm);
 tick(a,ctx,5);
 assert.equal(a.state,'fleeing');
 assert.ok(delta(a,held)<.08&&a.y> -1.3);
 tick(a,ctx,115);
 assert.ok(delta(a,held)>.05);
 assert.equal(travelMode(a),'swim');
 const prev={...a};
 placeReturn(sim,key,a,1,52,null,0);
 assert.ok(delta(a,prev)>.01&&a.y> -2.85&&a.y<0);
 assert.ok(delta(a,a.bell.feelers[1].nodes.at(-1))<a.len*2);
});

test('all three carved jaws have distinct bites and use one measured metal for pupils and teeth',()=>{
 const ctx=habitat(),counts=[];
 for(const rank of [.15,.49,.88]){
  const a=animal(subtidal.find(s=>s.form==='mask'));
  a.rank=rank;
  driveWalker(a,0,ctx);
  const sim=world(ctx,a),m=maskProfile(rank);
  const parts=render(sim,a,2);
  const skull=parts.find(p=>p.seaForm?.tag[3]===-14);
  assert.equal(skull.seaForm.tag[1],m.form);
  const enamel=parts.filter(p=>p.seaForm?.tag[3]===-17);
  counts.push(enamel.length);
  const metal=parts.filter(p=>p.metal===1);
  assert.equal(metal.length,enamel.length+2);
  assert.ok(metal.every(p=>p.rough===enamel[0].rough&&!p.retroreflection));
  for(const p of metal)assert.deepEqual([p.r,p.g,p.b],p.cy<0?wetGold:gold);
  assert.ok(parts.every(p=>!p.retroreflection));
 }
 assert.deepEqual(counts,[5,8,6]);
 assert.ok(wetGold[0]>.93&&wetGold[1]>.7&&wetGold[2]<.4);
});

test('a live night survey restores the same mid-stroke joints and the same midwater death',()=>{
 const land=new Wetland(seed,{dayOfYear:155,solarHour:22},null,1,initialRunup);
 const eco=new CoastalEcologySim({sketchWildlife:true,naturalOrigins:true});
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,speciesCare:true,sketchWildlife:true,
  smallBedWildlife:true,subtidalLife:true,pelagicNight:true,habitatTravel:true});
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(1,land,'bay');
 const active=sim.agents.filter(a=>a.jet);
 assert.ok(active.length>=2&&new Set(active.map(a=>a.id)).size===active.length);
 const fish=sim.agents.find(a=>a.guild==='pinfish'&&a.bedY< -1);
 fish.y=-.25;fish.maxAge=fish.age;
 sim.step(.06,land,null,sea,eco);
 const car=sim.carcasses.find(c=>c.subtidal);
 assert.ok(car&&car.y>land.height(car.x,car.z)+.25);
 near(car.y,fish.y);near(car.vx,fish.vx);near(car.vy,fish.vy);near(car.vz,fish.vz);
 const start=car.y;
 sim.step(.06,land,null,sea,eco);
 assert.ok(car.y<start&&car.y>start-.2);
 const display=render(sim,car,.42);
 assert.ok(display.some(e=>e.cx===car.x&&e.cy===car.y&&e.cz===car.z));
 const a=active.find(a=>occupied(a,eco));
 assert.ok(a?.bell&&!a.stride);
 assert.ok(smallWildlifeView(sim,land,a.speciesId,{x:0,z:0}).position[1]<0);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(sim.carcasses.find(c=>c.subtidal),car);
 const b=sim.agents.find(p=>p.jet&&p.x===a.x);
 assert.ok(b&&b.emerged);
 near(b.y,a.y);near(b.phase,a.phase);
 assert.deepEqual(b.bell,a.bell);
 assert.notEqual(b.bell.feelers[0].nodes,a.bell.feelers[0].nodes);
 tick(a,{...habitat(),land},5);
 tick(b,{...habitat(),land},5);
 near(delta(a,b),0);
 near(delta(a.bell.feelers[0].nodes.at(-1),b.bell.feelers[0].nodes.at(-1)),0);
});

test('arrival samples cruising speed, spread and its relationship to the bell stroke',()=>{
 const ctx=habitat();
 const sample=Array.from({length:24},(_,i)=>{
  const a=animal();
  a.rank=i/24;a.station=((i*11)%24)/24;a.phase=2*Math.PI*((i*17)%24)/24;
  a.y=-3+a.height+(3-2*a.height)*a.station;
  startBell(a,ctx.land);primeBell(a,0);
  return a;
 });
 const speed=a=>Math.hypot(a.vx,a.vz);
 const mean=fn=>sample.reduce((sum,a)=>sum+fn(a),0)/sample.length;
 function summary(){
  const average=mean(speed);
  return [average,Math.sqrt(mean(a=>(speed(a)-average)**2)),mean(a=>Math.cos(a.phase)*speed(a)),mean(a=>a.y)];
 }
 const [v,sd,relation,y]=summary();
 assert.ok(v>.06&&sd>.02&&relation<-.01);
 for(const a of sample)swimBell(a,24,ctx);
 const later=summary();
 near(v,later[0],.02);near(sd,later[1],.015);near(relation,later[2],.01);near(y,later[3],.15);
 const quiet=animal();
 lightResponse(quiet,0,3);
 startBell(quiet,ctx.land);primeBell(quiet,0);
 near(quiet.y,quiet.bedY+.5*quiet.height);
 near(speed(quiet),0);
});

test('the dusk cup is one continuous surface and star lace retains its branching bed and carrion forms',()=>{
 const ctx=habitat();
 for(const s of subtidal.filter(s=>!s.pace)){
  const a=Object.assign(animal(s),{y:-3+s.height*.5,sessile:true});
  const parts=render(world(ctx,a),a);
  if(s.form==='cup'){
   assert.equal(parts.length,1);
   assert.equal(parts[0].seaForm.tag[3],-15);
  }else{
   assert.ok(parts.length>40);
   assert.ok(parts.some(p=>p.r===.81&&p.g===.849&&p.b===.78));
  }
 }
 const car={...corpse(),film:.81};
 const sim=Object.assign(new CoastalFaunaSim(seed),{land:ctx.land,carcasses:[car]});
 const parts=render(sim,car);
 assert.ok(parts.length>40&&parts.every(p=>p.cy>=car.y&&p.cy<car.y+car.height));
});
