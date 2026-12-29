import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {originError,ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {visitRafts} from '../src/asset-studio/shore-sources.js';
import {openRaftHabitat,swimPatch,rememberSwimmers} from '../src/asset-studio/raft-fauna.js';
import {castMass} from '../src/asset-studio/crab-development.js';
import {floatingCover} from '../src/asset-studio/raft-habitat.js';

const seeds=[1,6,2187,734],mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
function spread(v){
 const centre=mean(v);
 return Math.sqrt(mean(v.map(x=>(x-centre)**2)));
}
function sector(seed,speed,bare=false,inland=.22,oxygen){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-5,
  shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const sea={seaLevel:0,height:()=>0};
 const ecology=new CoastalEcologySim({naturalOrigins:true});
 if(oxygen!=null)ecology.resources.marineOxygen=oxygen;
 const r=ecology.origins.rafts;
 r.transport={along:0,inland,windSpeed:speed,alongWind:0,onshoreWindMs:speed,waveEnergy:.77*(speed/6.8)**1.75};
 r.field=driftField(seed);
 advanceDrift(r.field,96/ecologyHoursPerSecond,r.transport);
 if(bare)r.offshore=r.approach=0;
 const ctx={land,sea,ecology,worldAtShoreFn:worldAtShore,time:0,seaLevel:0};
 const rec={sectorIdx:0};
 openRaftHabitat(rec,ctx);
 return {ctx,rec,r};
}

// The same 48 m sector and 88 m offshore extent as the inlet. Count
// connected crowns in 3D, so tides cannot turn a deep raft into surface cover.
function survey({ctx,rec}){
 const crowns=[],{land,sea,ecology}=ctx;
 const [x,z]=worldAtShore(land,-44,24);
 visitRafts(land,sea,ecology,{x,y:0,z},72,worldAtShore,p=>{
  if(p.along>=0&&p.along<48&&p.across>=-88)crowns.push(p);
 });
 const parent=crowns.map((_,i)=>i);
 const root=i=>parent[i]===i?i:root(parent[i]);
 for(const [i,p] of crowns.entries())for(let j=0;j<i;j++){
  const q=crowns[j];
  if(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<p.r+q.r)parent[root(i)]=root(j);
 }
 const groups=new Map();
 for(const i of parent.keys())groups.set(root(i),(groups.get(root(i))??0)+1);
 const crabs=rec.raftAnimals.filter(a=>a.paddles).map(a=>({
  width:a.width*1000,phase:a.shellCycle.built/a.shellCycle.required,fill:a.nutrition.fill,
  inland:land.shoreDistance(a.x,a.z)>-44,cover:!!floatingCover(a,ctx,1.5,a.height)
 }));
 return {area:crowns.reduce((s,p)=>s+Math.PI*p.r**2*Math.min(1.5,p.supply),0),
  depth:crowns.map(p=>p.depth-p.h),largest:Math.max(0,...groups.values()),
  grouped:crowns.map((_,i)=>Number(groups.get(root(i))>1)),
  fish:rec.raftAnimals.length-crabs.length,crabs,
  shells:ecology.crabCuticle.casts.filter(c=>c.speciesId==='sargassum-crab').length};
}
function summary(rows){
 const crabs=rows.flatMap(r=>r.crabs),area=rows.reduce((s,r)=>s+r.area,0);
 const depth=rows.flatMap(r=>r.depth);
 const moments=key=>[mean(crabs.map(a=>a[key])),spread(crabs.map(a=>a[key]))];
 const phase=inland=>mean(crabs.filter(a=>a.inland===inland).map(a=>a.phase));
 return {largest:mean(rows.map(r=>r.largest)),grouped:mean(rows.flatMap(r=>r.grouped)),
  submerged:mean(depth.map(d=>Number(d>.01))),depth:mean(depth),area,
  crabs:crabs.length,shells:rows.reduce((s,r)=>s+r.shells,0),
  perArea:crabs.length/area,fishPerArea:rows.reduce((s,r)=>s+r.fish,0)/area,
  cover:mean(crabs.map(a=>Number(a.cover))),width:moments('width'),fill:moments('fill'),
  phase:moments('phase'),inshorePhaseDifference:phase(true)-phase(false)};
}

test('empty water supplies no visitors and wind changes depth and connected canopy',()=>{
 const bare=survey(sector(2187,6.8,true));
 assert.equal(bare.area+bare.fish+bare.crabs.length,0);
 const calm=summary(seeds.map(seed=>survey(sector(seed,0))));
 const wind=summary(seeds.map(seed=>survey(sector(seed,6.8))));
 assert.equal(calm.submerged,0);
 assert.ok(wind.grouped>calm.grouped+.3&&wind.largest>calm.largest&&wind.submerged>.04);
 for(const r of [calm,wind]){
  assert.ok(r.crabs>16&&r.phase[1]>.17&&r.fill[1]>.01&&r.width[1]>1);
 }
});

test('a recent local molt on opening has a smaller shell below its owner and cannot replay on return',()=>{
 const {rec,ctx,r}=sector(1,6.8),eco=ctx.ecology;
 const casts=structuredClone(eco.crabCuticle.casts);
 assert.ok(casts.length);
 let total=0;
 for(const c of casts){
  const owner=rec.raftAnimals.find(a=>a.paddles&&a.tint!=null&&Math.abs(a.width-1.13*c.width)<1e-10);
  assert.ok(owner&&c.release.y<owner.y&&c.release.y>=ctx.land.height(c.x,c.z));
  total+=castMass(c)/PATCH_COUNT;
 }
 assert.equal(r.visitors,undefined);
 for(const compact of [false,true]){
  const saved=structuredClone(rememberSwimmers(rec,ctx.land,eco,compact));
  openRaftHabitat({sectorIdx:0},ctx,saved);
  assert.deepEqual(eco.crabCuticle.casts,casts);
 }
 ctx.elapsedHours=.05*ecologyHoursPerSecond;
 for(let i=0;i<2;i++){
  swimPatch(rec,ctx,.05);
  const b=r.visitors['sargassum-crab'];
  assert.ok(Math.abs(total-b.casts)<1e-12&&b.opening===b.casts);
 }
 assert.ok(originError(eco.origins)<1e-10);
 const still=sector(1,6.8,false,0);
 assert.ok(still.rec.raftAnimals.some(a=>a.paddles));
 assert.equal(still.ctx.ecology.crabCuticle.casts.length,0);
});

test('a depleted inlet loses both kinds of visitor with distance and carries the survivors’ stress forward',()=>{
 for(const seed of [1,6]){
  const normal=sector(seed,6.8).rec.raftAnimals;
  const {ctx,rec}=sector(seed,6.8,false,.22,.02);
  const list=rec.raftAnimals;
  assert.ok(list.length>0&&list.length<normal.length);
  for(const paddle of [true,false]){
   const count=group=>group.filter(a=>a.paddles===paddle).length;
   assert.ok(count(list)<count(normal));
  }
  for(const a of list){
   const life=a.file??a.shellCycle;
   assert.ok(life.stress>0&&life.stress<1);
   assert.ok(ctx.land.shoreDistance(a.x,a.z)<-78);
   assert.ok(normal.some(other=>other.id===a.id));
  }
  const saved=structuredClone(rememberSwimmers(rec,ctx.land,ctx.ecology,true));
  const restored={sectorIdx:0};
  openRaftHabitat(restored,ctx,saved);
  const stress=a=>(a.file??a.shellCycle).stress;
  assert.deepEqual(restored.raftAnimals.map(stress),list.map(stress));
  const before=stress(list[0]);
  ctx.elapsedHours=.004;
  swimPatch(restored,ctx,.05);
  assert.ok(stress(restored.raftAnimals[0])>before);
 }
});

// The four matched sectors alone can contain very few arrivals. Check
// their sampling scale against independent openings with the same inlet.
test('the opening visitor counts scale with effective crown area across winds',
 {skip:!process.env.BARDO_COASTAL_ENDURANCE},t=>{
 for(const speed of [0,6.8,12]){
  const rows=Array.from({length:64},(_,i)=>survey(sector(100+i,speed)));
  const summary64=summary(rows);
  const counts=rows.map(r=>r.crabs.length);
  t.diagnostic(JSON.stringify({wind:speed,mean:mean(counts),sd:spread(counts),summary64}));
  for(const field of ['perArea','fishPerArea']){
   const expected=.17*summary64.area;
   assert.ok(Math.abs(summary64[field]*summary64.area-expected)<4*Math.sqrt(expected));
  }
  assert.ok(spread(counts)>1&&summary64.cover>.95);
 }
});

// Hold concentration fixed so supply depletion cannot confound the
// opening comparison. The current, movement and catches still run.
function replace({ctx,rec,r}){
 const dt=.125,e=ctx.ecology,initial=new Set(rec.raftAnimals.map(a=>a.id));
 const stock={...e.resources};
 for(let i=1;i<=3600;i++){
  r.inland+=r.transport.inland*dt;
  advanceDrift(r.field,dt,r.transport);
  ctx.raftCurrent=null;ctx.time+=dt;ctx.elapsedHours=dt*ecologyHoursPerSecond;
  e.ecoHours+=ctx.elapsedHours;
  swimPatch(rec,ctx,dt);
  if(i%6===0)for(const k of ['gulf:0','gulf:-1','gulf:1'])for(const source of ['raftFilm','plankton','marineOxygen']){
   const delta=(stock[source]-e.foodAt(source,k))/PATCH_COUNT;
   const gain=changeFood(e,source,k,delta);
   if(source==='marineOxygen')e.marineBudget.oxygenGain+=gain;
   else e.marineBudget.imports+=gain;
  }
 }
 assert.ok(Math.abs(e.marineBalance())<1e-9&&originError(e.origins)<1e-9);
 return rec.raftAnimals.filter(a=>initial.has(a.id)).length;
}

test('a new survey and a later passage have comparable sizes, stores and molt phases across sea states',
 {skip:!process.env.BARDO_COASTAL_ENDURANCE},t=>{
 for(const speed of [0,6.8,12]){
  const first=[],last=[];
  let remaining=0;
  for(const seed of seeds){
   const s=sector(seed,speed);
   first.push(survey(s));
   remaining+=replace(s);
   last.push(survey(s));
  }
  const a=summary(first),b=summary(last);
  t.diagnostic(JSON.stringify({speed,remaining,opening:a,passage:b}));
  assert.ok(remaining<=2&&a.crabs>16&&b.crabs>16);
  for(const [field,limit] of [['width',2.5],['fill',.12],['phase',.23]]){
   for(let j=0;j<2;j++)assert.ok(Math.abs(a[field][j]-b[field][j])<limit,field);
  }
  assert.ok(Math.abs(a.inshorePhaseDifference-b.inshorePhaseDifference)<.44);
 }
});
