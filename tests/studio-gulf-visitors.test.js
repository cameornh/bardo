import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';

function cohort(){
 const land=new Wetland(2187), sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 for(let i=3;i<10;i++)sim.spawnSector(i,land);
 return {land,sim,all:[...sim.sectorRecords.values()].flatMap(r=>r.visitors)};
}

test('Gulf visitors persist across population snapshots and rendering does not advance them',()=>{
 const {land,sim,all}=cohort();
 assert.equal(new Set(all.map(v=>v.speciesId)).size,4);
 sim.step(.04,land);
 const saved=sim.populationSnapshot();
 const other=new CoastalFaunaSim(2187);
 other.restorePopulation(saved,land);
 assert.deepEqual([...other.sectorRecords.values()].flatMap(r=>r.visitors),all);
 const copy=structuredClone(all);
 for(const v of new Map(all.map(v=>[v.speciesId,v])).values()){
  const study={agents:[],land,sectorRecords:new Map([['test',{visitors:[v]}]])};
  const rows=collectFaunaEllipsoids(study,v);
  assert.ok(rows.length>20);
  if(v.speciesId!=='cownose-ray')assert.ok(rows.every(e=>e.soft>=.42 && e.density<1),v.speciesId);
  assert.ok(rows.every(row=>Object.values(row).every(Number.isFinite)));
  assert.equal(collectFaunaEllipsoids(study,{...v,x:v.x+100}).length,0);
 }
 assert.deepEqual(all,copy);
});

test('waves deposit each drifting species, thin films leave it grounded and deeper water refloats it',()=>{
 const {all}=cohort();
 const ctx={land:{height:x=>x*.1},windX:6,windZ:0,sea:{height:()=>0,flow:()=>({x:.6,z:0})}};
 for(const v of new Map(all.map(v=>[v.speciesId,v])).values()){
  if(v.speciesId==='cownose-ray')continue;
  Object.assign(v,{x:-1,z:0,homeX:-1,homeZ:0,surface:0,bed:-.1,state:'drifting'});
  ctx.sea.height=()=>0;
  for(let i=0;i<80;i++)stepVisitors([v],.05,ctx);
  assert.equal(v.state,'stranded');
  assert.ok(v.x>-.4);
  const x=v.x;
  ctx.sea.height=()=>v.bed+v.size*.3;
  stepVisitors([v],.05,ctx);
  assert.equal(v.x,x);
  assert.equal(v.state,'stranded');
  ctx.sea.height=()=>.3;
  stepVisitors([v],.05,ctx);
  assert.equal(v.state,'drifting');
  assert.ok(v.y>v.bed);
 }
});

test('a surface sail catches more wind than a submerged bell',()=>{
 const {all}=cohort();
 const pair=['moon-jelly','portuguese-man-o-war'].map(id=>all.find(v=>v.speciesId===id));
 const ctx={land:{height:()=>-3},seaLevel:0,windX:10,windZ:0};
 for(let i=0;i<40;i++)stepVisitors(pair,.05,ctx);
 assert.ok(pair[1].vx>3*pair[0].vx);
 assert.ok(pair[1].y>0&&pair[0].y<0);
});

test('the live wind heading reverses transport and pause holds positions',()=>{
 const v=cohort().all.find(a=>a.speciesId==='portuguese-man-o-war');
 const ctx={land:{height:()=>-4},seaLevel:0,wind:{speed:9,heading:90}};
 const before=structuredClone(v);
 stepVisitors([v],0,ctx);
 assert.deepEqual(v,before);
 for(let i=0;i<30;i++)stepVisitors([v],.05,ctx);
 assert.ok(v.vz>.3);
 ctx.wind.heading=270;
 for(let i=0;i<30;i++)stepVisitors([v],.05,ctx);
 assert.ok(v.vz<-.3);
});

test('onshore wind strands a moon jelly on the generated beach and does not strand the school',()=>{
 const {land,all}=cohort();
 const jelly=all.find(v=>v.speciesId==='moon-jelly'&&v.state==='drifting');
 const school=all.filter(v=>v.speciesId==='cownose-ray');
 const ctx={land,seaLevel:0,wind:{heading:65,speed:12}};
 for(let i=0;i<3200&&jelly.state==='drifting';i++)stepVisitors([jelly,...school],.05,ctx);
 assert.equal(jelly.state,'stranded');
 assert.ok(Math.abs(jelly.y-land.height(jelly.x,jelly.z))<.015);
 for(const v of school)assert.ok(v.y>v.bed&&v.y<0);
 const rows=collectFaunaEllipsoids({agents:[],land,sectorRecords:new Map([['strand',{visitors:[jelly]}]])},jelly);
 assert.ok(rows.length>0&&rows.every(e=>e.underwater===0));
 ctx.seaLevel=.35;
 stepVisitors([jelly],.05,ctx);
 assert.equal(jelly.state,'drifting');
});
