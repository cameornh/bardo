import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {houseHermit,seekHouse,releaseShell} from '../src/asset-studio/coastal-hermits.js';
import {createCrabRig} from '../src/asset-studio/coastal-kinematics.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {growCrab,hours,openGrowth} from '../src/asset-studio/crab-development.js';
import {body} from '../src/asset-studio/shelter-traits.js';
import {originPresent} from '../src/asset-studio/coastal-origins.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {shelterChanges} from '../src/asset-studio/shelter-geometry.js';
import {bulbHouse,spiralHouse,spiralLength} from '../src/asset-studio/hermit-house.js';

function beach(){
 const land=new Wetland(2187,{dayOfYear:195}),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology:eco});
 return {sim,land,eco};
}

function leave(sim){
 archiveSector(sim,'gulf:0');
 sim.sectorRecords.delete('gulf:0');
 sim.loadedSectors.delete('gulf:0');
 sim.agents=sim.agents.filter(a=>a.sectorKey!=='gulf:0');
}

test('settlement charges a breeding pair and a fitting nursery shell, on shore or away',()=>{
 for(const away of [false,true])for(const vacancy of [false,true]){
  const {sim,land,eco}=beach();
  sim.spawnSector(0,land,'gulf');
  const rec=sim.sectorRecords.get('gulf:0');
  rec.vacantShells=vacancy?[.024]:[];
  rec.nurseries=[];
  sim.agents=sim.agents.filter(a=>a.hermit&&a.slot<2);
  for(const a of sim.agents)Object.assign(a,{age:100,energy:.85,sex:a.slot?'M':'F'});
  if(away)leave(sim);
  for(let i=0;i<160&&!eco.energyFlow.births;i++){
   sim.bioHours+=3;
   sim.exchangeHermits(3);
  }
  assert.equal(eco.energyFlow.births,Number(vacancy));
  assert.ok(Math.abs(eco.energyFlow.breedingCost-.32*Number(vacancy))<1e-8);
  if(away)sim.spawnSector(0,land,'gulf');
  assert.equal(sim.sectorRecords.get('gulf:0').vacantShells.length,0);
  const young=sim.agents.filter(a=>a.hermit&&a.lifeStage==='juvenile');
  assert.equal(young.length,Number(vacancy));
  if(vacancy){
   const child=young[0];
   assert.equal(child.hermit.stage,0);
   assert.ok(child.hermit.home.spiral&&child.crabRig);
   assert.ok(Math.abs(child.hermit.home.fit-.024)<1e-8);
   assert.ok(child.shellFit>=child.len*child.sizeScale);
  }
 }
});

test('new beaches include giants, and a lifted case carries and alarms its owner',()=>{
 const {sim,land}=beach();
 for(let i=0;i<=4;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const all=sim.agents.filter(a=>a.hermit);
 assert.ok(all.some(a=>a.lifeStage==='juvenile'&&a.hermit.home.spiral));
 assert.ok(all.every(a=>a.shellFit>=a.len*a.sizeScale-1e-8));
 const a=all.find(a=>a.len*a.sizeScale>spiralHouse(.062).fit);
 assert.ok(a&&!a.hermit.home.spiral&&a.hermit.home.len>.2);
 assert.ok(body(a).h>a.height*a.sizeScale);
 const home=structuredClone(a.hermit.home);
 sim.agents=[a];
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3(a.x,a.y+.12,a.z),y=a.y;
 assert.equal(fauna.beginGrab(p,.075),1);
 fauna.moveGrab(p.add(new Vector3(0,.31,0)));
 assert.ok(a.carried&&a.y>y+.3);
 fauna.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm);
 assert.deepEqual(a.hermit.home,home);
});

test('a cramped adult walks to a real hobbleshell and leaves both the old case and the old skin',t=>{
 const {sim,land,eco}=beach();
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(a=>a.hermit),s=sim._shelters;
 const o=s.nearby(a.x,a.z,10,null,true).find(o=>o.house&&!o.house.spiral);
 const c={land,ecology:eco,shelters:s,time:0,seaLevel:0,windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore};
 s.occupants=[];
 Object.assign(a,{x:o.x-.43,z:o.z,yaw:0,energy:.99,fear:0,age:0,len:.0326});
 a.bedY=land.height(a.x,a.z);
 Object.assign(a.hermit,{stage:6,progress:1,home:spiralHouse(.062,[.71,.63,.54])});
 houseHermit(a);createCrabRig(a,land);
 eco.airTempC=25;
 const before=a.len*a.sizeScale,prior=a.hermit.home;
 const life=eco.crabCuticle,count=life.casts.length;
 assert.equal(growCrab(a,1,eco,land,0),false);
 assert.equal(a.hermit.progress,1);
 let walking=false;
 for(let i=0;i<150&&!life.empties?.length;i++){
  c.time+=.05;
  updateAgentAI(a,.05,c);
  if(a.state==='inspecting-shell')walking=true;
 }
 assert.ok(walking&&a.retracted&&Math.abs(a.x-o.x)<.08);
 assert.ok(a.gazeWeight>0);
 assert.equal(life.claimed[o.address],true);
 assert.equal(a.hermit.home.seed,o.house.seed);
 assert.equal(life.empties.length,1);
 const old=life.empties[0];
 assert.equal(old.mass,prior.mass);
 assert.equal(old.fit,prior.fit);
 assert.equal(a.sizeScale*a.len,before);
 assert.equal(life.casts.length,count);
 for(let i=0;i<22;i++){c.time+=.05;updateAgentAI(a,.05,c);}
 sim.agents=[a];a.energy=1;
 eco.ecoHours=sim.bioHours+.01;
 sim.step(.05,land,null,null,eco);
 assert.equal(a.hermit.stage,7);
 assert.ok(a.softHours>0&&a.energy<1);
 assert.equal(life.casts.length,count+1);
 const cast=life.casts.at(-1);
 assert.equal(cast.len,before);
 assert.equal(cast.speciesId,'hermit-crab');
 assert.equal(a.crabRig.legs.length,4);
 assert.equal(a.crabRig.claws.length,2);
 eco.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 const restored=beach().sim;
 restored.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 const next=restored.agents.find(r=>r.hermit);
 assert.deepEqual(next.hermit,a.hermit);
 assert.equal(next.sizeScale,a.sizeScale);
 assert.equal(next.softHours,a.softHours);
 const sea={seaLevel:0,height:()=>0,flow:()=>({x:0,z:0})};
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true,sea},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=eco;
 const key=Math.floor(old.x/REED_TILE)+','+Math.floor(old.z/REED_TILE);
 const tile=props._loadTile(key,land);
 for(let i=0;i<2;i++)props.syncEmptyShells(land,null,stones);
 const vacancy=g=>g.whorl?.serial===old.serial,skin=g=>g.exuvia?.serial===cast.serial&&g.exuvia.speciesId===cast.speciesId;
 const claimed=tile.groups.find(g=>g.stoneId===o.address);
 assert.ok(claimed&&!originPresent(claimed,eco));
 for(const predicate of [vacancy,skin]){
  assert.equal(tile.groups.filter(predicate).length,1);
  assert.ok(stones.body(tile.groups.find(predicate)));
 }
 props.tiles.clear();
 const again=props._loadTile(key,land);
 for(const predicate of [vacancy,skin])assert.equal(again.groups.filter(predicate).length,1);
 const whorl=again.groups.find(vacancy),stone=stones.body(whorl);
 assert.ok(Math.abs(1/stone.invMass-prior.mass)<1e-9);
 const loose=()=>{
  s.begin(restored,land,0,shelterChanges(props,land));
  return s.nearby(old.x,old.z,1,undefined,true).find(o=>o.address===whorl.stoneId);
 };
 assert.equal(loose().house.fit,old.fit);
 stone.held=true;
 assert.equal(loose(),undefined);
 stone.held=false;
 assert.equal(loose().house.fit,old.fit);
 const pool=[];
 releaseShell(a,pool,eco);releaseShell(a,pool,eco);
 assert.equal(eco.crabCuticle.empties.length,2);
 assert.equal(eco.crabCuticle.empties.at(-1).seed,o.house.seed);
});

test('a mouth in use, buried, too small, too large or already claimed cannot change owners',()=>{
 const make=()=>{
  const a={x:0,y:.01,z:0,len:.03,width:.019,height:.015,age:0,yaw:0};
  houseHermit(a);
  a.hermit.progress=1;
  return a;
 };
 const life={casts:[]},o={key:'A',address:'A',x:.01,y:.01,z:0,radius:.006};
 const c={shelters:{nearby:()=>[o]},time:0,seaLevel:0,land:{height:()=>0},ecology:{crabCuticle:life}};
 for(const len of [.021,.061]){
  o.house=spiralHouse(len);
  seekHouse(make(),c);
  assert.equal(life.empties,undefined);
 }
 o.house=spiralHouse(.032);
 o.y=-.1;
 seekHouse(make(),c);
 o.y=.01;
 o.held=true;
 seekHouse(make(),c);o.held=false;
 c.shelters.occupants=[{refuge:{key:o.key}}];
 seekHouse(make(),c);
 assert.equal(life.empties,undefined);
 c.shelters.occupants=[];
 const first=make(),second=make();
 seekHouse(first,c);seekHouse(second,c);
 assert.equal(first.hermit.home,o.house);
 assert.notEqual(second.hermit.home,o.house);
 assert.equal(life.empties.length,1);
});

test('a growing crab needs a succession of real openings even beyond maturity',()=>{
 const a={x:0,y:.01,z:0,len:.03,width:.023,height:.019,age:0,yaw:0,energy:1};
 const land={height:()=>0},life={casts:[]},ecology={airTempC:25,crabCuticle:life};
 const stock=[],ctx={shelters:{nearby:()=>stock},land,time:0,seaLevel:0,ecology};
 houseHermit(a);
 for(let i=0;i<9;i++){
  const before=a.len*a.sizeScale,required=before*openGrowth.ratio;
  const duration=hours(openGrowth,i);
  a.retracted=false;a.shellWait=0;
  a.energy=.3;
  assert.equal(growCrab(a,duration*2,ecology,land,0),false);
  assert.equal(a.hermit.progress,0);
  a.energy=1;
  assert.equal(growCrab(a,duration*2,ecology,land,0),false);
  assert.equal(a.hermit.progress,1);
  assert.equal(a.hermit.stage,i);
  const home=required<spiralHouse(.062).fit?spiralHouse(spiralLength(required*1.02)):
   bulbHouse(required*1.02/bulbHouse(1,0,2187).fit,0,2187);
  stock.push({key:i,address:String(i),house:home,x:.01,y:.01,z:0,radius:.01});
  ctx.time+=5;
  seekHouse(a,ctx);
  assert.equal(life.empties.length,i+1);
  assert.equal(a.hermit.home,home);
  assert.equal(a.len*a.sizeScale,before);
  assert.equal(growCrab(a,1,ecology,land,0),false);
  a.retracted=false;
  assert.equal(growCrab(a,1,ecology,land,0),true);
  assert.ok(Math.abs(a.len*a.sizeScale-required)<1e-9);
  assert.equal(life.casts[i].stage,i);
  assert.equal(life.casts[i].len,before);
  assert.equal(a.lifeStage,i>=1?'adult':'juvenile');
  assert.ok(a.softHours>0);
 }
 assert.ok(a.len*a.sizeScale>.13&&!a.hermit.home.spiral);
});

test('travel preserves the occupied shell and returns the case of a lost resident once',()=>{
 const {sim,land,eco}=beach();
 sim.spawnSector(0,land,'gulf');
 const [lost,live]=sim.agents.filter(a=>a.hermit);
 const home=structuredClone(live.hermit.home);
 lost.maxAge=lost.age+.05;
 leave(sim);
 sim.bioHours+=2;
 sim.spawnSector(0,land,'gulf');
 assert.equal(eco.crabCuticle.empties.length,1);
 assert.equal(eco.crabCuticle.empties[0].fit,lost.shellFit);
 const survivor=sim.agents.find(a=>a.hermit&&a.slot===live.slot);
 assert.deepEqual(survivor.hermit.home,home);
 assert.equal(survivor.sizeScale,live.sizeScale);
 leave(sim);
 sim.spawnSector(0,land,'gulf');
 assert.equal(eco.crabCuticle.empties.length,1);
});
