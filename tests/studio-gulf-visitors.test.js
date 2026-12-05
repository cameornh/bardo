import {PerspectiveCamera,Scene} from "three";
import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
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

test('onshore waves deposit all three drifters and the same animals ride the following ebb offshore',()=>{
 const land=new Wetland(2187);
 const [x,z]=worldAtShore(land,-.8,0);
 const tide=h=>gulfTideState(land.climate,h,{speed:0,heading:65}).effectiveDatumM;
 const waves=new WindSea(5,65),calm=new WindSea(0,65);
 waves.coastal={land};calm.coastal={land};
 waves.seaLevel=tide(6);
 const group=['moon-jelly','sea-nettle','portuguese-man-o-war'].map(speciesId=>({
  speciesId,x,z,homeX:x,homeZ:z,vx:0,vz:0,state:'drifting',phase:0,hand:1,yaw:0,size:.1,
  visibility:1,dry:0,bed:land.height(x,z),surface:waves.height(x,z)
 }));
 // Resolve the swash, then let the wind die down to isolate tidal transport.
 for(let i=0;i<240;i++){
  waves.sampleTime(i*.075);
  stepVisitors(group,.075,{land,sea:waves,wind:{speed:5,heading:65},elapsedHours:.005});
 }
 const deposited=group.map(v=>land.shoreDistance(v.x,v.z));
 for(const d of deposited)assert.ok(d>0,'water carried it across the mean shoreline');
 for(let i=0;i<=5200;i++){
  calm.seaLevel=tide(6+i*.005);
  const previous=group.map(v=>[v.x,v.z]);
  stepVisitors(group,.075,{land,sea:calm,elapsedHours:.005});
  for(const [j,v] of group.entries()){
   assert.ok(v.visibility>0 && Math.hypot(v.x-previous[j][0],v.z-previous[j][1])<.1,'no replacement or teleport');
   if(i>=1200 && i<=2400){
    assert.equal(v.state,'stranded');
    assert.deepEqual([v.x,v.z],previous[j]);
   }
   if(i===3600)assert.equal(v.state,'drifting','refloated by high water');
  }
 }
 for(const [j,v] of group.entries()){
  assert.equal(v.state,'drifting');
  assert.ok(land.shoreDistance(v.x,v.z)<deposited[j]-2,'ebb exported the animal');
 }
});

test('solid ray occludes transparent visitors and overlapping bells upload far to near from either side',t=>{
 const {land,all}=cohort();
 const fauna=new CoastalFaunaView({scene:new Scene(),uniforms:{}},'');
 t.after(()=>fauna.dispose());
 const visitors=['moon-jelly','cownose-ray','sea-nettle','portuguese-man-o-war'].map((id,i)=>({
  ...all.find(v=>v.speciesId===id),x:0,y:-.5,z:i-1.5,visibility:1,presence:1
 }));
 fauna.sim={agents:[],land,sectorRecords:new Map([[0,{visitors}]])};
 const camera=new PerspectiveCamera();
 assert.ok(fauna.mesh.renderOrder<fauna.softMesh.renderOrder);
 assert.ok(fauna.material.depthTest && fauna.material.depthWrite && !fauna.material.transparent);
 assert.ok(fauna.softMaterial.depthTest && !fauna.softMaterial.depthWrite && fauna.softMaterial.transparent);
 for(const side of [1,-1]){
  camera.position.set(0,-.5,side*4);
  camera.lookAt(0,-.5,0);
  fauna.update(land,camera,null,null,0,null,null,null,true);
  const rows=fauna.ellipsoids;
  const soft=rows.filter((e,i)=>fauna.hover.owners[i]!==visitors[1]);
  assert.deepEqual(new Set(fauna.hover.owners),new Set(visitors));
  assert.ok(soft.length && rows.length>soft.length);
  assert.equal(fauna.geometry.instanceCount,rows.length-soft.length);
  assert.equal(fauna.softGeometry.instanceCount,soft.length);
  for(let i=0;i<fauna.geometry.instanceCount;i++)assert.ok(fauna.skinBuffers.props[4*i+2]<.42);
  soft.sort((a,b)=>side*(a.cz-b.cz));
  for(const [i,e] of soft.entries()){
   assert.equal(fauna.softSkinBuffers.center[3*i+2],Math.fround(e.cz),'transparent depth at '+i);
   assert.ok(fauna.softSkinBuffers.props[4*i+2]>=.42-1e-7);
  }
 }
});
