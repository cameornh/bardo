import {openRaftHabitat,swimPatch,rememberSwimmers,findSwimmer} from '../src/asset-studio/raft-fauna.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import test from 'node:test';
import {Ray,Vector3} from 'three';
import {pickAnimal,collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {followWildlife} from '../src/asset-studio/wildlife-follow.js';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {stepSwimmer,localFrame} from '../src/asset-studio/raft-motion.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {worldAtShore,CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {drawRafts} from '../src/asset-studio/shore-sources.js';
import {floatingCover,gripPoint} from '../src/asset-studio/raft-habitat.js';

function gulf(seed=2187){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-5,shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const sea={seaLevel:0,height:()=>0};
 const transport={along:0,inland:.22,windSpeed:3,alongWind:0,onshoreWindMs:3,waveEnergy:.4};
 const rafts={field:driftField(seed),approach:1.2,offshore:3,transport,inland:0,along:0};
 return {time:0,land,sea,seaLevel:0,worldAtShoreFn:worldAtShore,ecology:{origins:{rafts}}};
}
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
function coast(ctx){
 const rec={sectorIdx:0};
 openRaftHabitat(rec,ctx);
 return rec;
}
const both=list=>[list.find(a=>!a.paddles),list.find(a=>a.paddles&&a.motor.load)];
function tick(ctx,rec,dt){
 const r=ctx.ecology.origins.rafts;
 r.inland+=dt*r.transport.inland;
 advanceDrift(r.field,dt,r.transport);
 ctx.raftCurrent=null;
 ctx.time+=dt;
 swimPatch(rec,ctx,dt);
}

test('the offshore flux can bring neighbours together and replace a cohort, with no arrivals on bare water',()=>{
 const ctx=gulf(1),rec=coast(ctx),cold=gulf(1);
 assert.deepEqual(rec,coast(cold));
 const old=new Set(rec.raftAnimals.map(a=>a.id));
 assert.equal(old.size,rec.raftAnimals.length);
 assert.ok(old.size>4);
 const empty=gulf(1);
 empty.ecology.origins.rafts.offshore=empty.ecology.origins.rafts.approach=0;
 const bare=coast(empty);
 assert.equal(bare.raftAnimals.length,0);
 const sites=new Set();
 for(const a of rec.raftAnimals){
  const {site}=floatingCover(a,ctx,.55,a.height);
  sites.add(site.seed);
 }
 assert.ok(sites.size<rec.raftAnimals.length);
 // Resolve a complete traverse of the 88 m swath, including a fresh intake.
 for(let i=0;i<6400;i++)tick(ctx,rec,.075);
 tick(empty,bare,.075);
 empty.ecology.origins.rafts.inland=ctx.ecology.origins.rafts.inland;
 tick(empty,bare,.075);
 assert.equal(bare.raftAnimals.length,0);
 assert.ok(both(rec.raftAnimals).every(Boolean));
 assert.ok(rec.raftAnimals.every(a=>!old.has(a.id)));
 assert.ok(rec.raftAnimals.filter(a=>floatingCover(a,ctx,.55,a.height)).length>.7*rec.raftAnimals.length);
});

test('a moving twig carries load only while in reach, the swimmer can leave it, and a threat redirects both gazes',()=>{
 const ctx=gulf(),rec=coast(ctx),pair=both(rec.raftAnimals);
 const crab=pair[1],leg=crab.motor.legs.find(l=>l.grip),hold=leg.grip;
 const p=floatingCover(crab,ctx,1.5,crab.height).sites.find(p=>p.seed===hold.seed);
 const q=gripPoint(p,hold.index,hold.t,ctx.sea);
 const [x,y,z]=localFrame(crab)(leg.toe);
 assert.ok(distance({x,y,z},q)<1e-8);
 for(const a of pair){
  const {yaw}=a;
  const h=.025,m=animalMass(a),u=a.vx,w=a.vz;
  const step={...ctx,time:h,exchange:new WaterExchange(ctx,h)};
  stepSwimmer(a,h,step);
  assert.equal(a.attention.kind,'cover');
  const [c]=step.exchange.cells.values();
  assert.ok(Math.abs(c.jx+m*(a.vx-u))<1e-10&&Math.abs(c.jz+m*(a.vz-w))<1e-10);
  assert.ok(Math.abs(a.yaw-yaw)<=6*h);
 }
 ctx.ecology.origins.rafts.field.parts=[];
 for(const a of pair){
  const phase=a.motor.beat;
  const player={x:a.x+.1,y:a.y+.06,z:a.z+.05};
  for(let i=1;i<=5;i++)stepSwimmer(a,.025,{...ctx,time:.025*(i+1),stimuli:{player}});
  assert.equal(a.attention.kind,'player');
  assert.equal(a.state,'escaping');
  assert.ok(a.motor.beat>phase&&a.gazeWeight>0&&a.vy<0);
  if(a.paddles){
   assert.equal(a.motor.load,0);
   assert.ok(a.motor.legs.every(l=>!l.grip)&&Math.abs(a.motor.paddle)>0);
  }else assert.ok(a.motor.tail.some(l=>Math.abs(l.bend)>.002));
  for(let i=0;i<25;i++)stepSwimmer(a,.04,{...ctx,time:1+i*.04});
  assert.equal(a.state,'searching');
  assert.equal(floatingCover(a,ctx,1.5,a.height),undefined);
 }
});

test('displaced swimmers can return to one submerged patch from opposite sides using their own propulsion',()=>{
 const ctx=gulf(),pair=both(coast(ctx).raftAnimals);
 const r=ctx.ecology.origins.rafts;
 const [p]=r.field.parts;
 Object.assign(p,{u:12,v:-35,depth:.32,r:.43,h:.049});
 r.field.parts=[p];
 r.transport=null;
 const [x,z]=worldAtShore(ctx.land,p.v,p.u);
 for(const [i,a] of pair.entries()){
  Object.assign(a,{x:x+(i?-.83:.87),z,y:-.42,vx:0,vy:0,vz:0});
  const start={...a};
  for(let j=1;j<=400;j++)stepSwimmer(a,.04,{...ctx,time:.04*j});
  assert.ok(Math.hypot(a.x-x,a.z-z)<p.r&&distance(a,start)>.36);
  assert.equal(a.state,'sheltering');
  assert.ok(a.y<-.24);
 }
});

test('beach checkpoints keep individual joints and senses across detail changes, and only young pinfish use overhead refuge',()=>{
 const land=new Wetland(2187,undefined,null,1);
 const eco=new CoastalEcologySim({naturalOrigins:true});
 eco.reset(land.seed,land.climate);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{smallBedWildlife:true,sketchWildlife:true,habitatTravel:true});
 sim.spawn(land,eco);
 const all=()=>[...sim.sectorRecords.values()].flatMap(r=>r.raftAnimals??[]).sort((a,b)=>a.id.localeCompare(b.id));
 const ctx={land,ecology:eco,seaLevel:0,sea:{seaLevel:0,height:()=>0},worldAtShoreFn:worldAtShore};
 const [file,crab]=both(all());
 assert.ok(file&&crab);
 const draw=structuredClone(all());
 for(const a of [file,crab]){
  const view=findSwimmer(sim.sectorRecords.values(),a.speciesId,a,ctx);
  assert.ok(view.position.every(Number.isFinite)&&all().includes(view.subject));
  let count=0;
  collectFaunaEllipsoids(sim,a,12,[],null,(v,i,j)=>{if(v===a)count=j-i;});
  assert.ok(count>24);
  collectFaunaEllipsoids(sim,{...a,y:a.y+12},20,[]);
 }
 assert.deepEqual(all(),draw);
 const tick=()=>sim.step(.04,land,{speed:1,x:0,z:0},ctx.sea,eco);
 tick();
 const state=sim.populationSnapshot(),prior=structuredClone(all());
 tick();
 const next=structuredClone(all());
 sim.restorePopulation(state,land,eco);
 assert.deepEqual(all(),prior);
 tick();
 assert.deepEqual(all(),next);
 const a=all().filter(a=>!a.paddles).sort((a,b)=>floatingCover(b,ctx,1.5,.08).score-floatingCover(a,ctx,1.5,.08).score)[0];
 const site=floatingCover(a,ctx,1.5,.08).site;
 const pin=sim.agents.find(a=>a.speciesId==='pinfish'&&a.lifeStage==='juvenile');
 const adult=sim.agents.find(a=>a.speciesId==='pinfish'&&a.lifeStage==='adult');
 for(const f of [pin,adult])Object.assign(f,{x:site.x,y:site.y-site.h-1.2*f.len*f.sizeScale,z:site.z,
  bedCanopy:0,bedY:land.height(site.x,site.z),fear:0});
 sim.agents=[pin,adult];
 tick();
 assert.equal(pin.state,'sheltering');
 assert.ok(pin.raftShade>.35);
 assert.notEqual(adult.state,'sheltering');
 eco.origins.rafts.approach=eco.origins.rafts.offshore=0;
 tick();
 assert.equal(pin.raftShade,0);
 assert.notEqual(pin.state,'sheltering');
});

test('inactive visitors travel with the water, keep their identity and release old branch contacts',()=>{
 const ctx=gulf(),rec=coast(ctx);
 const r=ctx.ecology.origins.rafts;
 const pair=both(rec.raftAnimals);
 const saved=rememberSwimmers(rec,ctx.land,ctx.ecology,true);
 assert.ok(saved.raftCensus.every(a=>!a.motor&&a.x==null));
 const still={sectorIdx:0};
 openRaftHabitat(still,ctx,saved);
 for(const a of pair)assert.ok(distance(a,still.raftAnimals.find(b=>b.id===a.id))<1e-9);
 ctx.time+=4;
 r.inland+=.7;
 r.along-=.4;
 const next={sectorIdx:0};
 openRaftHabitat(next,ctx,JSON.parse(JSON.stringify(saved)));
 for(const a of pair){
  const matches=next.raftAnimals.filter(p=>p.id===a.id);
  assert.equal(matches.length,1);
  const [p]=matches;
  const [dx,dz]=worldAtShore(ctx.land,.7,-.4);
  assert.ok(distance({x:a.x+dx,y:a.y,z:a.z+dz},p)<1e-9);
  assert.equal(p.tint,a.tint);
  assert.equal(p.motor.load,0);
  assert.equal(p.len,a.len);
 }
});

test('a rigid obstacle stops a backing fish at the tail before its head reaches the obstruction',()=>{
 const ctx=gulf(),a=both(coast(ctx).raftAnimals)[0];
 ctx.ecology.origins.rafts.field.parts=[];
 ctx.ecology.origins.rafts.transport=null;
 Object.assign(a,{x:0,z:0,y:-.2,vx:-.18,vy:0,vz:0,yaw:0,phase:Math.PI});
 const free=structuredClone(a);
 stepSwimmer(free,.01,ctx);
 const grain={position:{x:-.55*a.len,y:a.y,z:0},radius:.032*a.len};
 setBarriers(ctx.land,null,{version:1,islands:[{packets:[grain]}]});
 stepSwimmer(a,.01,ctx);
 assert.ok(free.x<-.001);
 assert.equal(a.x,0);
 assert.equal(a.vx,0);
});

test('between decisions a wave carries the visible pose, camera and pickup together without changing the solved pose',()=>{
 const ctx=gulf(1),rec=coast(ctx);
 for(const a of both(rec.raftAnimals)){
  const sim=new CoastalFaunaSim(1);
  sim.land=ctx.land;
  sim.sectorRecords.set('gulf:0',{raftAnimals:[a]});
  const before=structuredClone(a),camera={position:new Vector3(a.x,a.y,a.z+.12)};
  const controls={target:new Vector3().copy(a),update(){}};
  const sea={seaLevel:0,height:()=>0};
  const follow=followWildlife({garden:{fauna:{sim}},sea,camera,controls},{subject:a});
  const rows=()=>collectFaunaEllipsoids(sim,camera.position,10,[],null,null,1,0,null,null,null,null,sea);
  const visible=rows(),first=visible[0];
  assert.ok(visible.every(row=>row.bedAligned));
  const fronds=[];
  drawRafts(ctx.land,sea,ctx.ecology,a,worldAtShore,fronds,out=>out.push({}),()=>{});
  assert.ok(fronds.length&&fronds.every(row=>row.bedAligned));
  sea.height=()=>.36;
  assert.ok(follow());
  assert.ok(Math.abs(controls.target.y-a.y-.36)<1e-9);
  assert.ok(Math.abs(rows()[0].cy-first.cy-.36)<1e-9);
  const ray=new Ray(camera.position,new Vector3(0,0,-1));
  assert.equal(pickAnimal(sim,ray,null,1,null,sea)?.animal,a);
  assert.deepEqual(a,before);
  const hand=[];
  collectHand(sim,controls.target,.003,hand,null,null,sea);
  assert.equal(hand[0]?.animal,a);
  assert.ok(a.carried&&hand[0].offset.length()<1e-9);
  sea.height=()=>-.16;
  assert.ok(Math.abs(rows()[0].cy-first.cy-.36)<1e-9);
 }
});
