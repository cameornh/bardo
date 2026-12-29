import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {aiInshoreHunter} from '../src/asset-studio/coastal-ai.js';
import {predators} from '../src/asset-studio/coastal-predators.js';
import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {originError,ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {driftField,advanceDrift} from '../src/asset-studio/pelagic-drift.js';
import {openRaftHabitat,swimPatch,rehomeSwimmers} from '../src/asset-studio/raft-fauna.js';
import {settleHunts} from '../src/asset-studio/raft-predation.js';
import {advanceRecoil,separateRecoil} from '../src/asset-studio/wildlife-recoil.js';

// Same inlet, forcing and decision interval as the moderate-wind passage
// test. Hold one adult patrol per guild over a shallow bed. Isolate this
// interaction by omitting other prey and holding appetite and clarity fixed.
function passage(seed,hunting){
 const land={seed,climate:{seaLevelOffset:0},height:()=>-1.2,shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const sea={seaLevel:0,height:()=>0};
 const ecology=new CoastalEcologySim({naturalOrigins:true});
 const r=ecology.origins.rafts;
 r.transport={along:0,inland:.22,windSpeed:6.8,alongWind:0,onshoreWindMs:6.8,waveEnergy:.77};
 r.field=driftField(seed);
 advanceDrift(r.field,96/ecologyHoursPerSecond,r.transport);
 const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
 const patrols=hunting?Object.values(predators).map((profile,i)=>{
  const len=.005*(profile.scaleRangeCm[0]+profile.scaleRangeCm[1]);
  const [x,z]=worldAtShore(land,-profile.patrol,8+i*16);
  return {x,y:i===1?-.55:-1,z,id:i+1,len,width:profile.width*len,height:profile.height*len,
   speciesId:profile.id,alive:true,emerged:true,guild:profile.guild,foodSector:'gulf:0',sizeScale:1,rank:.4,bedY:-1.2,
   homeAlong:24,patrolSign:i===1?-1:1,energy:.45,hunger:.5,fear:0,phase:1,yaw:0,speed:profile.cruise};
 }):[];
 const ctx={land,sea,ecology,worldAtShoreFn:worldAtShore,time:0,seaLevel:0,alongWorldFn,waterHeightAtFn:sea.height,
  nearList:kind=>kind==='predatorsSea'||kind==='silhouettes'?patrols:[]};
 const rec={sectorIdx:0};
 const sim={agents:patrols,sectorRecords:new Map([['gulf:0',rec]])};
 openRaftHabitat(rec,ctx);
 const initial=new Set(rec.raftAnimals.map(a=>a.id));
 const dt=.125,stock={...ecology.resources};
 const census=()=>[true,false].map(crab=>{
  const group=rec.raftAnimals.filter(p=>p.paddles===crab);
  return [group.length,group.filter(p=>-land.shoreDistance(p.x,p.z)<=28).length];
 });
 const before=census(),seen=new Set(),caught=new Set();
 const losses=[0,0];
 for(let i=1;i<=3600;i++){
  r.inland+=r.transport.inland*dt;
  advanceDrift(r.field,dt,r.transport);
  ctx.raftCurrent=null;ctx.time+=dt;ctx.elapsedHours=dt*ecologyHoursPerSecond;
  ecology.ecoHours+=ctx.elapsedHours;
  ctx.hunts=new Map();
  const recoil=sim.hasRecoil&&separateRecoil(sim);
  swimPatch(rec,ctx,dt);
  for(const a of patrols){
   aiInshoreHunter(a,dt,ctx,false,{waterClarity:.85});
   const target=ctx.hunts.get(a)?.target;
   if(target)seen.add(target.p.id);
  }
  if(recoil)advanceRecoil(recoil,ctx,dt);
  if(settleHunts(ctx))sim.hasRecoil=true;
  for(const p of rec.raftAnimals)if(p.deathCause==='predation'){
   assert.ok(!caught.has(p.id)&&seen.has(p.id));
   caught.add(p.id);
   losses[p.paddles?0:1]++;
  }
  rehomeSwimmers(sim);
  if(i%6===0)for(const key of ['gulf:0','gulf:-1','gulf:1'])for(const source of ['raftFilm','plankton','marineOxygen']){
   const delta=(stock[source]-ecology.foodAt(source,key))/PATCH_COUNT;
   const gain=changeFood(ecology,source,key,delta);
   if(source==='marineOxygen')ecology.marineBudget.oxygenGain+=gain;
   else ecology.marineBudget.imports+=gain;
  }
 }
 const error=Math.max(Math.abs(ecology.marineBalance()),originError(ecology.origins),
  ...patrols.flatMap(a=>Object.values(ecology.hunterBalance(a.guild)).map(Math.abs)));
 return {seed,hunting,before,after:census(),survived:rec.raftAnimals.filter(a=>initial.has(a.id)).length,
  targeted:seen.size,losses,catches:patrols.map(a=>a.captures??0),error};
}

test('matched shallow passages track visible catches, escape, spatial spread and turnover',
 {skip:!process.env.BARDO_COASTAL_ENDURANCE},t=>{
 const groups=[[],[],[]];
 let targeted=0,caught=0;
 for(const seed of [1,6,2187,734]){
  const live=passage(seed,true),quiet=passage(seed,false);
  for(const row of [live,quiet]){
   t.diagnostic(JSON.stringify(row));
   assert.ok(row.error<1e-10);
   assert.equal(row.survived,0);
   assert.equal(row.catches.reduce((s,n)=>s+n,0),row.losses[0]+row.losses[1]);
  }
  assert.deepEqual(live.before,quiet.before);
  assert.equal(quiet.targeted,0);
  targeted+=live.targeted;
  caught+=live.losses[0]+live.losses[1];
  groups[0].push(live.before);groups[1].push(live.after);groups[2].push(quiet.after);
 }
 assert.ok(caught>0&&caught<targeted);
 for(const k of [0,1]){
  const moments=groups.map(group=>{
   const mean=group.reduce((s,row)=>s+row[k][0],0)/group.length;
   const spread=Math.sqrt(group.reduce((s,row)=>s+(row[k][0]-mean)**2,0)/group.length);
   const inshore=group.reduce((s,row)=>s+row[k][1],0)/(group.length*mean);
   return {mean,spread,inshore};
  });
  t.diagnostic(JSON.stringify({species:k?'filefish':'crabs',moments}));
  for(const m of moments)assert.ok(m.spread>0&&m.inshore>0&&m.inshore<1);
  // Only screen for gross shifts with four sectors. Report the inshore
  // share and spread separately from this loose count bound.
  const [opening,later]=moments;
  assert.ok(Math.abs(later.mean-opening.mean)<3*Math.sqrt((opening.mean+later.mean)/4));
 }
});
