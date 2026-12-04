import test from 'node:test';
import assert from 'node:assert/strict';
import {stepVisitors,stepMackerel} from '../src/asset-studio/gulf-visitors.js';
import {Raycaster,Vector3,PerspectiveCamera} from 'three';
import {StudioView} from '../src/asset-studio/view.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';

test('resident fish and each passing species identify the same live individual that emitted the body',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);
 for(let i=3;i<10;i++)sim.spawnSector(i,land);
 eco.migration['cownose-ray'].mass=0;
 sim.step(0,land,null,null,eco);
 for(const sector of sim.sectorRecords.values())for(const v of sector.visitors){
  assert.ok(Number.isFinite(v.presence));
  if(v.speciesId==='cownose-ray')assert.equal(v.presence,0);
 }
 sim.step(.04,land,null,null,eco);
 const visitors=new Map();
 for(const sector of sim.sectorRecords.values())for(const v of [...sector.visitors,...sector.mackerel])visitors.set(v.speciesId,v);
 assert.equal(visitors.size,5);
 const hover=new WildlifeHover(),fish=sim.agents.find(a=>a.speciesId==='baitfish');
 for(const v of [...visitors.values(),fish]){
  v.visibility=v.presence=1;
  const study={land,agents:v===fish?[fish]:[],sectorRecords:new Map([['test',{visitors:v===fish?[]:[v]}]])};
  hover.reset();
  const rows=collectFaunaEllipsoids(study,v,68,[],null,hover.record);
  assert.ok(rows.length,v.speciesId);
  const e=rows[Math.floor(rows.length/2)];
  const ray=new Raycaster(new Vector3(e.cx,e.cy+1,e.cz),new Vector3(0,-1,0)).ray;
  const hit=hover.pick(ray,rows,null);
  assert.equal(hit?.animal,v,v.speciesId);
  assert.ok(hit.propLabel.includes(v.commonName??v.speciesId.split('-')[0].replace(/^./,s=>s.toUpperCase())),hit.propLabel);
  const blocker={distance:.01};
  assert.equal(hover.pick(ray,rows,blocker),blocker);
  hover.reset();
  assert.equal(hover.pick(ray,rows,null),null);
 }
 const hunters=[['spanish-mackerel','predatorsSea'],['cownose-ray','raysAndSharks']];
 for(const [id] of hunters)eco.migration[id].mass=1;
 sim.step(.04,land,null,null,eco);
 for(const [id,list] of hunters){
  const v=visitors.get(id);
  assert.ok(sim._flat[list].includes(v),id);
  assert.ok(Number.isFinite(v.vx+v.vz));
  assert.equal(sim.stimuli.senseThreat({id:'prey',speciesId:'baitfish',x:v.x+.2,y:v.y,z:v.z},[v],0).sourceId,v.id);
  eco.migration[id].mass=0;
 }
 sim.step(.04,land,null,null,eco);
 for(const [id,list] of hunters)assert.ok(!sim._flat[list].includes(visitors.get(id)));
});

test('water allows observation from above and below while tools still hit water and terrain blocks the view',()=>{
 const view=Object.create(StudioView.prototype),hover=new WildlifeHover();
 const caster=new Raycaster(new Vector3(0,2,0),new Vector3(0,-1,0));
 const sand={height:()=>-3,environment:()=>({salinity:.5,moisture:1,saltSpray:0,windExposure:1})};
 const noHit={pick:(ray,nearest)=>nearest};
 const rows=[{cx:0,cy:-1,cz:0,ax:.2,ay:0,az:0,sx:0,sy:0,sz:.03,thirdRatio:1,density:1,soft:.1}];
 hover.record({speciesId:'spanish-mackerel',state:'cruising'},0,1);
 Object.assign(view,{ray:()=>caster.ray,raycaster:caster,groups:new Map(),sand,sea:{height:()=>0},camera:new PerspectiveCamera(),canvas:{clientHeight:800},garden:{land:sand,reeds:noHit,props:noHit,fauna:{...noHit,hover,ellipsoids:rows}}});
 assert.match(view.hoverLabelAtPointer(null),/Spanish Mackerel · cruising/);
 assert.ok(view.pick(null).pond);
 caster.ray.origin.z=.15;
 assert.match(view.hoverLabelAtPointer(null),/^Water/);
 caster.ray.origin.set(0,-.3,0);
 assert.match(view.hoverLabelAtPointer(null),/Spanish Mackerel/);
 sand.height=()=>-.6;
 assert.match(view.hoverLabelAtPointer(null),/^Sand/);
});

test('passing hunters interrupt their routes for immersed players and splashes, then recover',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 for(let i=3;i<10;i++)sim.spawnSector(i,land);
 const visitors=[...sim.sectorRecords.values()].flatMap(r=>[...r.visitors,...r.mackerel]);
 for(const id of ['cownose-ray','spanish-mackerel']){
  const v=visitors.find(a=>a.speciesId===id);
  v.presence=v.visibility=1;
  const ctx={stimuli:sim.stimuli,land:{height:()=>-5},seaLevel:0,time:0};
  const step=()=>id==='cownose-ray'?stepVisitors([v],.04,ctx):stepMackerel([v],.04,ctx);
  sim.stimuli.setPlayer({x:v.x+.1,y:v.y+.4,z:v.z},.04);
  step();
  assert.equal(v.state,'evading');
  assert.ok(v.escapeX<0);
  sim.stimuli.setPlayer(null,.04);
  sim.stimuli.emit(v.x-.1,v.y,v.z,'splash',1,2);
  step();
  assert.ok(v.escapeX>0);
  sim.stimuli.step(2,2);
  for(let i=0;i<20;i++)step();
  assert.equal(v.state,'cruising');
 }
});
