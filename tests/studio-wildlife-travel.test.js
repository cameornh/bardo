import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,worldAtShore,resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {groups} from '../src/asset-studio/island-shore/animal-contact.js';
import {archiveSites,returnSites,checkReturnStep,placeReturn,travelPocket,travelMode} from '../src/asset-studio/wildlife-travel.js';
import {travelBedGroups} from '../src/asset-studio/wildlife-paths.js';
import {microLife,waterSites} from '../src/asset-studio/coastal-microhabitat.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';

const id=a=>a.kind??a.speciesId;
const waterSamples=['zooplankton','swale-larvae'];
const fixed=['ivory-barnacle','sea-sponge','pore-sponge','sea-whip','pen-shell','spionid'];
const crawlers=['live-sand-dollar','live-sea-star'];
const animals=inventory.filter(r=>r.kind==='Animals'&&r.status==='Beach').map(r=>r.id);
const mobile=animals.filter(k=>!bedById.get(k)?.sessile&&![...fixed,...waterSamples,...crawlers].includes(k));
const snapshot=s=>JSON.parse(JSON.stringify(s.populationSnapshot()));
function beach(day,sketchWildlife=false){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 if(day)land.climate.dayOfYear=day;
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife});
 eco.reset(2187,land.climate);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{spectralWildlife:true,sketchWildlife:true,smallBedWildlife:true,habitatTravel:true,ecology:eco});
 function load(along,ground=land){
  sim.ensureSectorsAround(...worldAtShore(land,152,along),ground);
  sim.syncCalendar(ground);
  return sim.agents.concat([...sim.sectorRecords.values()].flatMap(s=>groups.flatMap(k=>s[k]??[]).concat(s.raftAnimals??[])));
 }
 return {land,eco,sim,load};
}
const coords=list=>list.map(a=>[id(a),a.x,a.y,a.z]).sort();
const census=list=>list.map(id).sort();

test('active checkpoints are exact, away censuses discard poses and regenerate every mobile animal',()=>{
 const seen=new Set();
 for(const [along,day] of [[12],[492],[-468],[685,12]]){
  // The live reef, like the fauna survey, includes imagined residents.
  const {sim,land,eco,load:visit}=beach(day,true);
  // Include the live bird and worm rigs along with the reef census.
  sim.articulatedBirds=sim.articulatedWorms=true;
  const load=at=>visit(at).concat([...sim.sectorRecords.values()].flatMap(s=>[...s.encrusters??[],...s.shellBed??[]]));
  const before=load(along);
  sim.restorePopulation(snapshot(sim),land,eco);
  const active=load(along);
  assert.deepEqual(coords(active),coords(before));
  load(1600);
  sim.time+=35;
  const away=snapshot(sim);
  for(const [,entry] of away.archive){
   for(const k of groups)for(const site of entry[k]??[]){
    for(const p of ['x','y','z','vx','vz','yaw','bed'])assert.ok(!(p in site),id(site)+' '+p);
   }
   for(const row of entry.rows)if(row[24]){
    if(bedById.get(row[0])?.duct&&row[24].x!=null){
     const {x,y,z,stride,spine}=row[24];
     assert.ok(!spine);
     if(stride)assert.equal(stride.walker,'mud');
     assert.ok(entry.galleries.some(p=>Math.hypot(x-p.x,y-p.bed,z-p.z)<.38*p.length));
    }else if(row[0]==='tube-amphipod'){
     // The builder stays with its physical sediment pocket across travel.
     assert.equal(row[24].stride.walker,'amphipod');
     assert.ok(Number.isFinite(row[24].x+row[24].y+row[24].z)&&entry.pockets?.length);
    }else assert.deepEqual(Object.keys(row[24]),['pocket']);
   }
  }
  for(const key of ['dragonletColonies','gnatColonies','flyColonies','pinfishColonies','racerunnerColonies'])
   for(const [,colony] of away[key])for(const a of colony.residents){
    assert.ok(!a.flight&&!a.landing&&a.x==null&&a.z==null);
   }
  sim.restorePopulation(away,land,eco);
  const back=load(along);
  assert.deepEqual(census(back),census(active));
  for(const a of back){
   assert.ok(Number.isFinite(a.x+a.y+a.z),id(a));
   seen.add(id(a));
  }
  for(const k of ['racerunner','pinfish','moon-jelly','mice','hobbleshell','dragonlet']){
   const filter=list=>list.filter(a=>id(a)===k);
   if(filter(active).length)assert.notDeepEqual(coords(filter(back)),coords(filter(active)),k);
  }
  sim.restorePopulation(away,land,eco);
  assert.deepEqual(coords(load(along)),coords(back));
  sim.step(.05,land,{speed:2,x:1,z:1},null,eco);
  assert.ok(load(along).every(a=>Number.isFinite(a.x+a.y+a.z)));
 }
 assert.deepEqual(mobile.filter(k=>!seen.has(k)),[]);
});

test('a real sand rim holds a resident, a colony member and a visitor through travel and the first active step',()=>{
 const {sim,land,eco,load}=beach(),active=load(12);
 const cases=['hobbleshell','pinfish','moon-jelly','sand-field-cricket'].map(k=>active.find(a=>id(a)===k));
 const distance=(a,x,z)=>Math.hypot(a.x-x,a.z-z);
 const sandTerrain={version:1,offset(x,z){
  return cases.some(a=>{const r=distance(a,x,z);return r>.16&&r<.3;})?4:0;
 }};
 const edited=resolveEffectiveLand(land,{sandTerrain});
 const out=load(1600,edited);
 assert.ok(!cases.some(a=>out.includes(a)));
 const state=snapshot(sim);
 sim.restorePopulation(state,edited,eco);
 sim.time+=60;
 const returned=load(12,edited);
 const matches=cases.map(a=>returned.find(b=>id(a)===id(b)&&b.confined&&distance(a,b.x,b.z)<=.161));
 for(const [i,a] of cases.entries()){
  assert.ok(matches[i],id(a));
  assert.ok(distance(a,matches[i].x,matches[i].z)>0,id(a));
 }
 for(let i=0;i<5;i++)sim.step(.05,edited,{speed:2,x:1,z:1},null,eco);
 for(const [i,a] of cases.entries())assert.ok(distance(a,matches[i].x,matches[i].z)<=.161,id(a));
});

test('flight, tidal and ground travel apply different limits and only a blocked route needs an anchor',()=>{
 const sim={seed:32,time:30,bioHours:0};
 for(const speciesId of mobile){
  const a={speciesId,len:.1,height:.024,x:0,z:0,y:.035};
  const mode=travelMode(a),level=['bottom','swim','drift'].includes(mode)?.22:-.05;
  a.size=.06;
  let closed=false;
  const land={height:(x,z)=>closed&&Math.hypot(x,z)>.19?1:0};
  assert.equal(travelPocket(a,land,level),undefined,speciesId);
  closed=true;
  const anchor=travelPocket(a,land,level);
  if(mode==='air'){assert.equal(anchor,undefined);continue;}
  assert.deepEqual(anchor,[0,0],speciesId);
  placeReturn(sim,'gulf:1',a,1,0,anchor,level,land);
  assert.equal(Math.hypot(a.x,a.z),0);
  placeReturn(sim,'gulf:1',a,1,.05,anchor,level,land);
  assert.ok(Math.hypot(a.x,a.z)<=1.1*.05);
  placeReturn(sim,'gulf:1',a,1,500,anchor,level,land);
  assert.ok(Math.hypot(a.x,a.z)<=.19);
  const {x,y,z}=a;
  a.x=1;
  checkReturnStep(a,x,y,z,land,level,30);
  assert.equal(a.x,x);
  closed=false;
  checkReturnStep(a,x,y,z,land,level,35);
  assert.ok(!a.confined);
 }
});

test('probabilistic travel cannot renew consumed visits or advance a school twice on preview',()=>{
 const sim={seed:33,time:5,bioHours:.4},land={height:()=>-2};
 const entry={hour:0,squid:[{speciesId:'brief-squid',visit:5,consumedVisit:5,state:'consumed',
  x:25,z:3,y:-.5,homeX:25,homeZ:3,route:1,size:.07,phase:.3}]};
 archiveSites(entry,land,0,0);
 const read=()=>returnSites(sim,land,'gulf:0',entry,'squid',0);
 const [a]=read();
 assert.equal(a.consumedVisit,5);assert.equal(a.state,'consumed');
 assert.equal(a.route,1+.041*5);assert.deepEqual(read(),[a]);
 assert.equal(entry.squid[0].route,1);
});

test('bed cover moves a complete pose, respecting sills and previously handled objects',()=>{
 const land={height:x=>.01*x-1};
 for(const origin of crawlers){
  const tile=()=>({groups:[{id:4,x:0,z:0,baseH:-1,origin,indices:[0],itemIndices:[0]}],
   ellipsoids:[{cx:0,cy:-.99,cz:0}],items:[{x:0,y:-.99,z:0}]});
  const moved=tile();
  travelBedGroups(moved,'k',land,20,new Map());
  const g=moved.groups[0];
  assert.ok(g.x>.02);
  assert.equal(g.x,moved.items[0].x);assert.equal(g.x,moved.ellipsoids[0].cx);
  assert.equal(g.baseH,land.height(g.x,g.z));
  const replay=tile();
  travelBedGroups(replay,'k',land,340,new Map([['k:4',{dx:2,dz:0,x:g.x+2,z:0}]]));
  assert.ok(Math.abs(replay.groups[0].x-g.x)<1e-12);
  const blocked=tile();
  travelBedGroups(blocked,'k',land,20,new Map(),{version:1,offset:x=>x>.01?2:0});
  assert.equal(blocked.groups[0].x,0);
 }
});

test('water-column and swale animals resolve from local stock at the world clock',()=>{
 for(const species of waterSamples){
  const land={seed:9,x:0,z:0,climate:{seaLevelOffset:0},height:()=>-.2,shoreDistance:()=>species==='swale-larvae'?52:-5};
  const eco={foodAt:()=>10,origins:{}};
  function at(t){
   const sites=[];
   waterSites(land,eco,{x:0,y:-.14,z:0},t,p=>sites.push([p.id,p.x,p.z]),microLife.find(s=>s.id===species));
   return sites;
  }
  assert.ok(at(0).length>0,species);
  assert.deepEqual(at(0),at(0));assert.notDeepEqual(at(0),at(2));
 }
});

test('old inactive saves lose flight tracks and preserve the active roster without mutating the source',()=>{
 const {sim,land,eco,load}=beach();
 sim.habitatTravel=false;
 load(12);
 const active=load(1600);
 const legacy=snapshot(sim);
 const flights=state=>state.dragonletColonies.flatMap(([,c])=>c.residents.filter(a=>a.flight));
 assert.ok(flights(legacy).length);
 sim.habitatTravel=true;
 sim.restorePopulation(legacy,land,eco);
 const upgraded=snapshot(sim);
 assert.equal(flights(upgraded).length,0);
 assert.ok(flights(legacy).length);
 assert.deepEqual(census(load(1600)),census(active));
 assert.ok(upgraded.archive.every(([,s])=>s.awaySince===sim.time));
 assert.ok(load(12).every(a=>Number.isFinite(a.x+a.y+a.z)));
});

test('a day boundary refreshes free encounters but keeps a confined visitor inside the same pool',()=>{
 const sim={seed:33,time:1,bioHours:25},land={height:(x,z)=>Math.hypot(x,z)<.12?-1:2};
 const seed=()=>[0,1].map(i=>({speciesId:'moon-jelly',x:3+i,y:0,z:0,homeX:3+i,homeZ:0,size:.08,phase:i}));
 const visitors=seed();
 Object.assign(visitors[0],{x:0,z:0,dry:.1});
 visitors[1].state='dried';
 const entry={hour:0,visitors};
 archiveSites(entry,land,0,0);
 const [trapped,fresh]=returnSites(sim,land,'gulf:1',entry,'visitors',0,seed);
 assert.ok(trapped.confined&&Math.hypot(trapped.x,trapped.z)<.12);
 assert.ok(Math.hypot(trapped.x,trapped.z)>.01);
 assert.equal(trapped.dry,.1);
 assert.notEqual(fresh.state,'dried');
});

test('open bay water across a survey boundary does not need a reachability search',()=>{
 const a={speciesId:'grass-shrimp',x:0,z:0,len:.04};
 const land={height:()=>-.8,shoreDistance:(x,z)=>224.4+z};
 assert.equal(travelPocket(a,land,0),undefined);
 land.height=(x,z)=>z>.35&&z<.46?.2:-.8;
 assert.deepEqual(travelPocket(a,land,0),[0,0]);
});

test('a lifted ivory barnacle travels between sectors while its cement scar stays on the original reef',async()=>{
 const {land,sim,eco,load}=beach();
 load(51);
 const find=k=>sim.sectorRecords.get('gulf:'+k).encrusters;
 const [a,b]=find(1),{CoastalFaunaView}=await import('../src/asset-studio/coastal-fauna.js');
 const {Vector3}=await import('three');
 const f=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(f.beginGrab(new Vector3().copy(a),.001),1);
 const [x,z]=worldAtShore(land,2,108);
 f.moveGrab(new Vector3(x,1,z));f.endGrab();
 assert.ok(find(2).includes(a)&&!find(1).includes(a));
 sim.step(.04,land,null,null,eco);
 const active=snapshot(sim);
 sim.restorePopulation(active,land,eco);
 const moved=()=>find(2).find(v=>v.id===a.id);
 assert.equal(moved().cement,false);
 assert.equal(moved().y,a.y);
 assert.equal(moved().alarm,a.alarm);
 load(1950);sim.time+=35;load(51);
 assert.equal(moved().x,x);
 assert.equal(find(1).some(v=>v.id===a.id),false);
 assert.equal(find(1).find(v=>v.id===b.id).x,b.x);
});
