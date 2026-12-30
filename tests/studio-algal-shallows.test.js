import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray,Scene,InstancedBufferAttribute} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {trackMinerals,observeSettlement,algalForm,advancePatch} from '../src/asset-studio/island-shore/succession.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';
import {joinSheet} from '../src/asset-studio/seagrass-blades.js';
import {seaHare,browse,hareArrival,assimilateHare,algalStock,seedHares} from '../src/asset-studio/sea-hare.js';
import {hareMouth,hareParts} from '../src/asset-studio/sea-hare-form.js';
import {shelfTides,surveyDay} from '../src/asset-studio/shelf-tides.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const land=new Wetland(2187,undefined,null,1,initialRunup);
const now=coastalDatum(gulfTideState(land.climate));
const near=(a,b,limit=1e-10)=>assert.ok(Math.abs(a-b)<limit,a+' vs '+b);
const copy=a=>JSON.parse(JSON.stringify(a));
function ecology(){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.sketchWildlife=true;e.reset(2187,land.climate);
 return e;
}

test('hard attachment, water clearance, light and shear sort the sheets from other algae',()=>{
 const counts=(depth,speed,span=.16)=>{
  let n=0;
  for(let i=0;i<512;i++){
   const p={span,seed:Math.imul(47833,i),ny:1,film:0};
   const form=algalForm(p,depth,speed);
   if(form==='sheet')n++;
   advancePatch(p,1000,depth,0,0);
   assert.equal(p.kind,depth>=.14?'alga':undefined);
   const sand={...p,kind:null,soft:true};
   advancePatch(sand,1000,depth,0,0);
   assert.notEqual(sand.kind,'alga');
  }
  return n;
 };
 const sheltered=counts(.7,0);
 assert.ok(sheltered>100&&sheltered<300);
 assert.ok(counts(.7,1)<.4*sheltered);
 assert.ok(counts(6,0)<.2*sheltered);
 assert.equal(counts(.1,0),0);
 assert.equal(counts(1,0,.02),0);
});

test('a surveyed sheet has continuous folded edges, independent blades and a persistent torn tip',t=>{
 const eco=ecology(),sand={height:(x,z)=>land.height(x,z),version:0,offset:()=>0};
 const sea={height:()=>now,seaLevel:now,time:0,flow:()=>new Vector3()};
 const sim={sandTerrain:sand,pondSea:sea,world:{gravity:new Vector3(0,-9.81,0)},matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,sketchWildlife:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const shore=sim.shore={land,props,sea,sim,trackShore(){}};
 Object.assign(props,{land,ecology:eco});
 const key='-3,-7';
 let tile=props._loadTile(key,land,sand);
 trackMinerals(shore,key,tile);
 observeSettlement(shore,1);
 const sheets=tile.items.filter(it=>it.materialId==='sea-lettuce');
 const g=sheets.find(it=>it.anchor.recruit.scale>.65&&it.anchor.recruit.root.ny>.9)?.anchor;
 assert.ok(g?.fixed&&g.substrate);
 const snapshot=copy(g.recruit);
 observeSettlement(shore,1);
 assert.deepEqual(copy(g.recruit),snapshot);
 const ray=new Ray(new Vector3(g.x,g.baseH+.5,g.z),new Vector3(0,-1,0));
 const picked=pickLeaves(props,tile,g,ray);
 const rows=g.indices.map(i=>tile.ellipsoids[i]);
 const starts=new InstancedBufferAttribute(new Float32Array(rows.length*3),3);
 const ends=new InstancedBufferAttribute(new Float32Array(rows.length*3),3);
 const blades=new Set();
 for(const [i,e] of rows.entries()){
  const a=picked.get(g.indices[i]),p=picked.get(g.indices[i-1]);
  assert.ok(a&&!a.fork);
  starts.setXYZ(i,a.bx,a.by,a.bz);
  joinSheet(starts,ends,i,e,rows[i-1]);
  if(blades.has(e.benthic[3])){
   for(const k of ['x','y','z'])near(p['c'+k]+p['a'+k],a['c'+k]-a['a'+k]);
   assert.deepEqual(starts.array.slice(3*i,3*i+3),ends.array.slice(3*i-3,3*i));
  }
  blades.add(e.benthic[3]);
 }
 assert.ok(blades.size>=4);
 const [slot,tip]=[...picked].sort(([,a],[,b])=>b.cy-a.cy)[0];
 const point=new Vector3(tip.cx,tip.cy,tip.cz);
 assert.equal(props.beginGrab(point,.06,g,slot),1);
 const {st}=props.hand[0];
 assert.equal(st.g.materialId,'sea-lettuce');
 assert.equal(st.g.rows.length,rows.length/blades.size);
 for(let i=1;i<=25;i++)props.moveGrab(point.clone().add(new Vector3(0,.022*i,0)));
 assert.ok(st.torn);
 props.endGrab();
 assert.ok(missingLeaf(tile,tile.ellipsoids[slot]));
 assert.equal(g.indices.filter(i=>missingLeaf(tile,tile.ellipsoids[i])).length,st.g.rows.length);
 props.tiles.delete(key);tile=props._loadTile(key,land,sand);
 assert.ok(missingLeaf(tile,tile.ellipsoids[slot]));
 assert.equal(tile.items.filter(it=>it.materialId==='sea-lettuce'&&it.anchor.fixed).length,sheets.length);
});

const hares=r=>r.encrusters.filter(a=>a.speciesId===seaHare);
function survey(shore,i,eco){
 const rec=seedEncrusters(shore,i,worldAtShore);
 seedHares(rec,shore,eco,'gulf:'+i);
 return rec;
}

test('same heading and mouth supply appearance, sensing, foot contact and finite food transfer',()=>{
 const eco=ecology(),key='gulf:3',r=survey(land,3,eco);
 const a=hares(r).find(a=>a.ny>.98&&a.state==='grazing');
 assert.ok(a);
 const initial=copy(a);
 const frame=()=>hareMouth(a);
 const before=frame();
 const coarse=hareParts(a),fine=hareParts(a,true);
 assert.ok(fine.length>coarse.length);
 assert.deepEqual(envelope(a,{l:a.len,w:a.width,h:a.height},land),coarse);
 assert.deepEqual(initial,copy(a));
 const start=a.yaw,angle=a.neck,M=a.massStock;
 const total=()=>a.massStock+eco.resources.benthicAlgae+eco.resources.sedimentFood+(record.biodeposits??0);
 const record={bases:[],encrusters:[a]};
 const balance=eco.marineBalance(),old=total(),food=eco.resources.benthicAlgae;
 const ctx={land,seaLevel:now,ecology:eco,elapsedHours:.002};
 for(let i=0;i<200;i++){
  const yaw=a.yaw;
  stepEncrusters(record,key,.025,ctx);
  assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.004);
 }
 assert.ok(a.contact>0&&frame().distanceTo(before)>.01*a.len);
 assert.ok(a.neck!==angle&&a.yaw!==start&&a.massStock!==M);
 assert.ok(eco.resources.benthicAlgae<food);
 near(total(),old);near(eco.marineBalance(),balance);
 for(const kind of ['dry','bare','held','fresh','falling','starved']){
  const b=copy(initial);
  if(kind==='held')b.carried=true;
  if(kind==='bare')b.tile=null;
  if(kind==='falling')b.falling=true;
  const ground=kind==='fresh'?Object.assign(Object.create(land),{environment:()=>({salinity:0})}):land;
  const intake=browse(b,ground,kind==='dry'?b.bedY:now,kind==='starved'?0:1,.1,1.25);
  assert.equal(intake,0,kind);
  if(kind!=='starved'){
   near(b.x,initial.x);near(b.z,initial.z);
  }
 }
 // At the neutral point in the search stroke the food gradient alone
 // steers the head. The same gradient changes sides on the return pass.
 const turn=(yaw,stock)=>{
  const b={...initial,neck:0,phase:0,yaw};
  browse(b,land,.62,stock,.02,.25);
  return b.neck;
 };
 assert.ok(turn(0,1)*turn(Math.PI,1)<0);
 near(turn(0,0),0);
 const b=copy(initial);
 near(assimilateHare(b,b.life,0),M);
 assert.ok(!b.alive);
});

test('the hand can transfer a sea hare, with a free descent, reattachment of the sole and a single saved animal',()=>{
 const eco=ecology();
 const sim=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,smallBedWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const i of [1,3])sim.spawnSector(i,land,'gulf');
 const key='gulf:1',from=sim.sectorRecords.get('gulf:3'),dest=()=>sim.sectorRecords.get(key);
 const a=hares(from)[0],target=hares(dest()).find(t=>t.y<.2);
 assert.ok(a&&target&&smallWildlifeView(sim,land,seaHare,a));
 const ctx={land,ecology:eco,seaLevel:.55,elapsedHours:.002};
 assert.equal(view.beginGrab(new Vector3().copy(a),.0004,a),1);
 view.moveGrab(new Vector3(target.x+.05,.43,target.z));
 stepEncrusters(from,'gulf:3',.15,ctx);
 assert.ok(a.carried&&a.alarm===1&&a.reach<.8&&a.contact===0);
 view.endGrab();
 assert.ok(!a.carried&&a.falling&&!hares(from).includes(a)&&hares(dest()).includes(a));
 const step=()=>stepEncrusters(dest(),key,.025,ctx);
 step();
 assert.ok(a.y<.43&&a.y>.40&&a.alarm>.5);
 const current=()=>{
  const found=hares(dest()).filter(q=>q.id===a.id);
  assert.equal(found.length,1);
  return found[0];
 };
 const airborne=copy(a);
 const save=()=>sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 save();
 assert.deepEqual(copy(current()),airborne);
 for(let i=0;i<250;i++)step();
 const settled=copy(current());
 assert.ok(!settled.falling&&settled.contact>0&&settled.alarm<.01&&settled.reach>.98);
 assert.ok(settled.pace>0);
 sim.ensureSectorsAround(...worldAtShore(land,152,1500),land);
 assert.ok(!dest());
 sim.spawnSector(1,land,'gulf');
 assert.deepEqual(copy(current()),settled);
});

test('an established face has the same film, settlers and size as a sequence of undisturbed growth steps',()=>{
 for(const flow of [0,.67])for(let i=1;i<=256;i++){
  const p={span:.17,seed:Math.imul(9001,i),ny:.86,film:0},q={...p};
  const age=-24*Math.log(i/257);
  advancePatch(p,age,.84,flow,.6);
  for(let h=age;h>0;h-=.25)advancePatch(q,Math.min(h,.25),.84,flow,.6);
  assert.equal(p.kind,q.kind);
  for(const name of ['film','growth','dose'])near(p[name]??0,q[name]??0);
 }
});

test('a longer tidal census retains the age, tissue and location of the opening grazer cohort',()=>{
 const eco=ecology(),history=288;
 const tides=shelfTides(land,history);
 const opened=[],older=[];
 const describe=arr=>arr.map(a=>[a.age,a.len,a.massStock,a.x,a.z,a.bedY,a.yaw]);
 const before=eco.marineBalance();
 for(let i=-8;i<8;i++){
  const key='gulf:'+i;
  const stock=algalStock(eco,key);
  const rec=survey(land,i,eco),initial=describe(hares(rec));
  opened.push(initial);
  seedHares(rec,land,eco,key);
  assert.deepEqual(describe(hares(rec)),initial);
  const sites=rec.bases.filter(b=>b.grazers).map(b=>({...b,grazers:{count:0,imported:0}}));
  let live=[];
  for(const [j,level] of tides.entries()){
   const day=surveyDay(land,history-.5*(j+.5));
   for(const b of sites){
    assert.equal(hareArrival(b,.5,level,land,0,null,day),undefined);
    const a=hareArrival(b,.5,level,land,stock,null,day);
    if(a)live.push(a);
   }
   for(const a of live)assimilateHare(a,.5,browse(a,land,level,stock,.5,6.25));
   live=live.filter(a=>a.alive);
  }
  older.push(describe(live));
 }
 near(eco.marineBalance(),before);
 const counts=opened.map(s=>s.length),ages=opened.flat().map(a=>a[0]);
 const mean=ages.reduce((s,a)=>s+a,0)/ages.length;
 const sd=Math.sqrt(ages.reduce((s,a)=>s+(a-mean)**2,0)/ages.length);
 console.log({counts,reference:older.map(s=>s.length),mean,sd});
 assert.ok(counts.includes(0)&&Math.max(...counts)>1&&ages.length>=5&&sd>9);
 assert.deepEqual(opened,older);
});

test('turnover on the flooded shelf balances live arrivals, losses, grazing and sediment',()=>{
 const eco=ecology(),key='gulf:3',r=survey(land,3,eco);
 const bases=r.bases.filter(b=>b.grazers);
 const rec={bases,encrusters:hares(r)};
 // Empty cement sites still recruit barnacles. Count their tissue and
 // the corresponding loss of plankton alongside the grazer ledger.
 const opening=new Set(rec.encrusters.map(a=>a.id));
 const imports=()=>bases.reduce((m,b)=>m+b.grazers.imported,0);
 const total=()=>rec.encrusters.reduce((m,a)=>m+a.massStock,0)+eco.resources.benthicAlgae+
  eco.resources.plankton+eco.resources.sedimentFood+(rec.biodeposits??0)-imports();
 const before=total(),balance=eco.marineBalance();
 const ids=new Set();
 for(let i=0;i<960;i++){
  stepEncrusters(rec,key,3.125,{land,ecology:eco,seaLevel:.46,elapsedHours:.25});
  for(const a of hares(rec)){
   assert.ok(a.alive);
   if(!opening.has(a.id))ids.add(a.id);
  }
 }
 console.log({opened:opening.size,arrivals:ids.size,final:hares(rec).length,delta:total()-before});
 assert.ok(imports()>0&&ids.size>0&&opening.size>0);
 assert.ok(!rec.encrusters.some(a=>opening.has(a.id)));
 near(eco.marineBalance(),balance);near(total(),before);
});
