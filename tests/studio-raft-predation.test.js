import test from 'node:test';
import assert from 'node:assert/strict';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {worldAtShore,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {PATCH_COUNT,mealChannel} from '../src/asset-studio/coastal-food.js';
import {originError} from '../src/asset-studio/coastal-origins.js';
import {fitsGape,predators} from '../src/asset-studio/coastal-predators.js';
import {admit,capacity,departure} from '../src/asset-studio/raft-feeding.js';
import {rememberSwimmers,openRaftHabitat} from '../src/asset-studio/raft-fauna.js';
import {fishHead} from '../src/asset-studio/fish-form.js';
import {firstContact,settleHunts,sightVisitors,visibleFraction} from '../src/asset-studio/raft-predation.js';

const wind={speed:2,x:1,z:1};
const near=(a,b=0,eps=1e-11)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const key='gulf:0';
const meal=p=>animalMass(p)/PATCH_COUNT+capacity(p)*p.nutrition.fill+(p.file?.roe??0);

function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{land,ecology:eco,smallBedWildlife:true,habitatTravel:true,marineCarrion:true,sketchWildlife:true});
 sim.spawnSector(0,land,'gulf');
 const rec=sim.sectorRecords.get(key);
 const ctx={land,ecology:eco,worldAtShoreFn:worldAtShore,seaLevel:0,time:0,hunts:new Map()};
 const hunters=sim.agents.filter(a=>predators[a.speciesId]);
 ctx.nearList=()=>hunters;
 function tick(){
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
 }
 return {land,sim,eco,rec,hunters,tick,ctx};
}

function approach(world,id,crab,spacing){
 const {land,hunters,rec}=world;
 const a=hunters.find(a=>a.speciesId===id);
 const p=rec.raftAnimals.find(p=>p.paddles===crab&&(!crab||p.shellCycle.built>0));
 Object.assign(a,{yaw:0,pitch:0,speed:.85,vx:.85,vz:0,vy:0,energy:.5,satiation:.35,hunger:.5,fear:0,bedY:land.height(a.x,a.z)});
 const {lip}=fishHead(a);
 Object.assign(p,lip,{x:lip.x+spacing,vx:0,vy:0,vz:0,level:0,foodSector:key,bedY:land.height(lip.x,lip.z)});
 return {a,p};
}
function check(eco,consumer){
 near(originError(eco.origins));
 near(eco.marineBalance());
 for(const v of Object.values(eco.hunterBalance(consumer)))near(v);
}

test('stems, blades and bladders screen a body only along the actual sightlines',()=>{
 const {ctx,rec,eco,land}=beach();
 const p=rec.raftAnimals.find(a=>a.paddles);
 const view=i=>({x:p.x+.4*Math.cos(i*Math.PI/12),z:p.z+.4*Math.sin(i*Math.PI/12),y:p.y-.05});
 const angles=Array.from({length:24},(_,i)=>visibleFraction(view(i),p,ctx));
 assert.ok(angles.includes(0)&&angles.some(v=>v>0&&v<1));
 p.y-=.4;
 near(visibleFraction(view(0),p,ctx),1);
 p.y+=.4;
 const r=eco.origins.rafts;
 r.offshore=r.approach=0;
 const eye=view(0);
 near(visibleFraction(eye,p,ctx),1);
 const position={x:(p.x+eye.x)/2,y:(p.y+eye.y)/2,z:p.z};
 setBarriers(land,null,{version:1,islands:[{packets:[{position,radius:.02}]}]});
 near(visibleFraction(eye,p,ctx));
 setBarriers(land);
 near(visibleFraction({...eye,y:.05},p,ctx));
});

test('moving mouths intersect only when the two paths meet at the same time',()=>{
 const point=(x,z)=>({x,y:-1,z});
 const a=point(-1,0),b=point(1,0);
 near(firstContact(a,b,point(0,-1),point(0,1),.02),.5-.02/Math.sqrt(8));
 assert.equal(firstContact(a,b,point(0,-.5),point(0,1.5),.02),undefined);
 assert.equal(firstContact(a,b,point(-1.05,0),point(-1.05,0),.02),undefined);
 near(firstContact(a,b,a,b,.02));
});

test('red drum, seatrout and flounder pursue moving bodies and a flounder stays within its ambush height',()=>{
 for(const [id,crab,depth] of [['red-drum',true,.04],['spotted-seatrout',false,.115],['southern-flounder',false,.45]]){
  const world=beach(),{tick,eco,rec}=world;
  const {a,p}=approach(world,id,crab,.5);
  p.y=-depth;
  tick();
  assert.ok(p.alive);
  assert.equal(a.attention?.id,p.id);
  assert.equal(a.state,'hunting');
  assert.equal(p.state,'escaping');
  assert.equal(p.attention?.id,a.id);
  const yaw=a.yaw;
  let steps=1;
  while(p.alive&&steps++<60)tick();
  assert.equal(a.captures,1,id);
  assert.ok(Math.abs(yaw-a.yaw)>.01);
  assert.equal(p.deathCause,'predation');
  assert.ok(!rec.raftAnimals.includes(p));
  near(eco.hunterBudgets[a.guild].observed[p.speciesId],meal(p));
  near(eco.origins.rafts.visitors[p.speciesId].predators[a.guild],meal(p));
  check(eco,a.guild);
 }
 const world=beach(),{a,p}=approach(world,'southern-flounder',false,.5);
 p.y=-.04;
 world.tick();
 assert.notEqual(a.attention?.id,p.id);
 assert.ok(p.alive);
});

test('a blocked, carried, too large or unsuitable visitor cannot become a meal',()=>{
 const world=beach(),{ctx,land,eco}=world;
 const {a,p}=approach(world,'red-drum',true,0);
 const trout=world.hunters.find(a=>a.speciesId==='spotted-seatrout');
 ctx.nearList=()=>[a,trout];
 Object.assign(trout,{x:a.x,y:a.y,z:a.z});
 p.carried=true;
 sightVisitors(p,ctx);
 assert.equal(ctx.hunts.size,0);
 p.carried=false;
 assert.ok(fitsGape(a,p)&&!fitsGape({...a,sizeScale:.05},p));
 sightVisitors(p,ctx);
 assert.equal(ctx.hunts.has(trout),false);
 const hunt=ctx.hunts.get(a);
 hunt.target=hunt.choices[0];
 assert.equal(hunt.target.p,p);
 // A partition can move between perception and the completed strike.
 setBarriers(land,null,{version:1,islands:[{packets:[{position:{x:a.x+.08,y:a.y,z:a.z},radius:.03}]}]});
 admit(p,eco);
 settleHunts(ctx);
 assert.ok(p.alive);
 setBarriers(land);
 p.carried=true;
 settleHunts(ctx);
 assert.ok(p.alive);
 p.carried=false;
 a.yaw=Math.PI;
 ctx.hunts.clear();
 sightVisitors(p,ctx);
 const miss=ctx.hunts.get(a);
 miss.target=miss.choices[0];
 settleHunts(ctx);
 assert.ok(p.alive);
 check(eco,a.guild);
});

test('earliest contact pays one hunter including roe, leaves the school intact and offsets the local ration',()=>{
 const world=beach(),{ctx,eco}=world;
 const {a,p}=approach(world,'red-drum',false,.12);
 const trout=world.hunters.find(a=>a.speciesId==='spotted-seatrout');
 Object.assign(trout,{x:p.x-.06-.423*trout.len,y:p.y,z:p.z,yaw:0,vx:.75,vy:0,vz:0,energy:.5,speed:.75});
 ctx.nearList=()=>[a,trout];
 p.file.roe=.01*animalMass(p)/PATCH_COUNT;
 const account=admit(p,eco),amount=meal(p);
 delete account.predators; // prior ledger format
 const stock=eco.guilds.baitfish,base=eco.guilds.spottedSeatrout;
 const mass=animalMass(trout),preyMass=animalMass(p);
 const momentum=mass*trout.vx+preyMass*p.vx;
 sightVisitors(p,ctx);
 for(const hunter of [a,trout]){
  const hunt=ctx.hunts.get(hunter);
  hunt.target=hunt.choices[0];
  hunter.x+=.15;
 }
 settleHunts(ctx);
 settleHunts(ctx);
 departure(p,eco);
 assert.equal(trout.captures,1);
 near((mass+preyMass)*trout.vx,momentum);
 near(trout.recoil.vx,trout.vx-.75);
 assert.equal(eco.energyFlow.captures,1);
 assert.equal(eco.guilds.baitfish,stock);
 near(eco.guilds.spottedSeatrout-base,.35*amount);
 near(account.predators.spottedSeatrout,amount);
 near(account.departures+account.stored+account.tissue+account.carrion);
 const b=eco.hunterBudgets.spottedSeatrout;
 near(b.observed[p.speciesId],amount);
 near(b.sediment+b.overflow,amount*.65);
 const cell=eco.foodPatches.baitfish.cells[key];
 near(cell[mealChannel(trout.guild)].paid/PATCH_COUNT,amount);
 assert.equal(cell[mealChannel(a.guild)],undefined);
 check(eco,trout.guild);
 eco.step(.25);
 assert.ok(eco.energyFlow.replacedFeeding>0);
 check(eco,trout.guild);
 account.predators.spottedSeatrout=0;
 near(eco.hunterBalance(trout.guild).visitors,amount);
 account.predators.spottedSeatrout=amount;
 eco.startShoreBudget();
 check(eco,trout.guild);
 eco.rebaseAfterHistory();
 check(eco,trout.guild);
});

test('the same attached reserve and unfinished shell leave once on CPU, worker, restore and travel',()=>{
 const world=beach(),{land,sim,eco,tick}=world;
 const {a,p}=approach(world,'red-drum',true,.039);
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 tick();
 worker.step({...input,dt:.05,tick:1});
 const debit=()=>eco.origins.rafts.visitors[p.speciesId].predators[a.guild];
 assert.equal(p.deathCause,'predation');
 near(debit(),meal(p));
 assert.deepEqual(eco.origins.rafts.visitors,worker.root.eco.origins.rafts.visitors);
 assert.deepEqual(eco.hunterBudgets[a.guild],worker.root.eco.hunterBudgets[a.guild]);
 assert.ok(sim.hasRecoil&&a.recoil);
 assert.deepEqual(a.recoil,worker.root.sim.agents.find(h=>h.id===a.id).recoil);
 const saved=sim.populationSnapshot(),snapshot=eco.snapshot();
 sim.resetPopulation(land);
 eco.restore(snapshot);
 sim.restorePopulation(saved,land,eco);
 tick();
 const sector=sim.sectorRecords.get(key);
 const archive=structuredClone(rememberSwimmers(sector,land,eco,true));
 const back={sectorIdx:0};
 openRaftHabitat(back,{land,ecology:eco,worldAtShoreFn:worldAtShore,seaLevel:0,time:sim.time},archive);
 assert.ok(!back.raftAnimals.some(v=>v.id===p.id));
 assert.ok(!sim.carcasses.some(v=>v.len===p.len));
 near(debit(),meal(p));
 check(eco,a.guild);
});
