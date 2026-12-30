import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {shelfTides} from '../src/asset-studio/shelf-tides.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {waterFood} from '../src/asset-studio/eastern-oyster.js';
import {stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {seedSand,prepareSand,feedSand,sandResident,sandSurvey} from '../src/asset-studio/sand-mollusks.js';
import {sandShellParts} from '../src/asset-studio/sand-shell-form.js';
import {valveEdge,whelkHead,huntValves,shellPoint,canalTip} from '../src/asset-studio/whelk-forage.js';

const water={oxygen:1,algae:1},floor={height:()=>0};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const save=x=>JSON.parse(JSON.stringify(x));
const clock={id:'sand',count:1};
function pair(){
 const p=sandResident(clock,15,true,.16,0,0);
 p.yaw=Math.PI;p.openness=p.extend=1;
 const a=sandResident({...clock,count:2},31,false,0,0,0);
 a.yaw=0;a.extend=1;
 const rec={encrusters:[a,p],sandBed:sandSurvey()};
 return {a,p,rec};
}
function advance(rec,h=.01,land=floor,source=water,surface=()=>.4){
 const batch=prepareSand(rec,land,source,surface,h,h/.08);
 const waste=feedSand(batch,land,source,h,h/.08,null,1);
 return {demand:batch.demand,waste};
}

test('a working foot digs into yielding sediment and the siphons must reach oxygenated water',()=>{
 const lag={...floor,sedimentAt:()=>({cut:1,sheet:0,shoal:0})};
 for(const [land,source,level,digs,feeds] of [
  [floor,water,.4,true,true],[lag,water,.4,false,true],[floor,water,-.1,false,false],
  [floor,{...water,oxygen:0},.4,false,false],[floor,{...water,algae:0},.4,true,false],
  [{...floor,environment:()=>({salinity:.12})},water,.4,false,false]
 ]){
  const {p,rec}=pair();rec.encrusters=[p];
  const initial=p.y;
  for(let i=0;i<32;i++)advance(rec,.125,land,source,()=>level);
  assert.equal(p.y<initial,digs);
  assert.equal(advance(rec,.1,land,source,()=>level).demand>0,feeds);
  close(p.y+p.burial,initial);
  if(digs){
   const covered={...land,height:()=>p.y+p.len};
   assert.equal(advance(rec,.1,covered,source).demand,0);
   for(const part of sandShellParts(p))assert.ok(part.center.y<covered.height());
  }
 }
});

test('sensing precedes contact and only a supported lip can gain a meal from the seam',()=>{
 const {p,a,rec}=pair();
 p.z=.047;
 const alone=save(p);
 advance({encrusters:[alone],sandBed:sandSurvey()});
 advance(rec);
 assert.equal(a.attention.id,p.id);
 assert.ok(a.neck>a.yaw&&a.yaw>0&&a.yaw<.02);
 assert.equal(a.state,'tracking');
 assert.equal(p.massStock,alone.massStock);
 const pose=save(a);
 a.carried=true;
 advance(rec,.2);
 assert.equal(a.attention,null);close(a.x,pose.x);close(a.yaw,pose.yaw);
 assert.ok(a.extend<.01&&!a.contact);
 a.carried=false;
 const lead=pair();
 for(let i=0;i<450&&lead.a.state!=='feeding';i++)advance(lead.rec);
 assert.equal(lead.a.state,'feeding');
 const q=valveEdge(lead.p),head=whelkHead(lead.a);
 assert.ok(Math.hypot(q.x-head.x,q.y-head.y,q.z-head.z)<.19*lead.a.len);
 const start=lead.a.massStock;
 for(let i=0;i<1200&&lead.p.alive;i++)advance(lead.rec);
 assert.ok(lead.a.massStock>start);
 assert.ok(lead.p.emptyShell&&!lead.p.alive&&!lead.p.massStock);
 assert.ok(sandShellParts(lead.p).every(e=>e.materialId==='shell-calc'));
 advance(lead.rec);
 assert.equal(lead.a.attention,null);
 lead.a.life=0;
 advance(lead.rec);
 assert.ok(lead.a.emptyShell&&!lead.a.alive);
 assert.ok(sandShellParts(lead.a).every(e=>e.materialId==='shell-calc'));
});

test('grip, size and an initial gap limit prying even with the lip in reach',()=>{
 for(const [length,gape,unsupported,eats] of [
  [.057,1,false,true],[.20,1,false,false],[.057,0,false,false],[.057,1,true,false]
 ]){
  const {a,p}=pair(),lip=shellPoint(a,canalTip);
  p.massStock*=(length/p.len)**3;
  p.x=lip.x+.32*length;p.y=lip.y-.30*length;p.len=p.capacity=length;
  p.width=.59*length;p.height=.81*length;p.burial=p.height*.5-p.y;
  p.openness=gape;
  a.falling=unsupported;
  const stock=p.massStock;
  huntValves(a,[p],water,floor,.4,.01,.125);
  assert.equal(p.massStock<stock,eats);
  assert.equal(!!p.wedge,eats);
  if(!eats)continue;
  const remaining=p.massStock;
  a.carried=true;
  const released=advance({encrusters:[a,p],sandBed:sandSurvey()},.01);
  assert.equal(released.demand,0);
  assert.equal(p.wedge,0);
  assert.equal(a.contact,0);
  assert.ok(remaining-p.massStock<.01*(stock-remaining));
 }
});

function ecology(land){
 const e=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 e.reset(2187,land.climate);
 return e;
}
function flatSurvey(land,eco,index=0){
 const rec={sectorIdx:index,seagrass:[{x:0,z:0,bed:land.height(0,0)}],bases:[],encrusters:[]};
 seedSand(rec,land,eco,'gulf:'+index);
 return rec;
}

test('sandy patches account for food, imported and departing animals, empty shells and biodeposits',()=>{
 const land={...floor,seed:158,climate:DEFAULT_COASTAL_CLIMATE,height:()=>-.85},e=ecology(land);
 const key='gulf:0',rec=flatSurvey(land,e);
 const {sandBed:b}=rec;
 const total=()=>e.resources.phytoplankton+e.resources.sedimentFood+(rec.biodeposits??0)+
  rec.encrusters.reduce((s,a)=>s+a.massStock,0)+b.exported-b.imported;
 const opening=total(),algae=e.resources.phytoplankton;
 assert.ok(!b.imported&&!b.exported);
 const start=new Set(rec.encrusters.map(a=>a.id));
 let feeding=false,remains=false;
 for(let i=0;i<2200;i++){
  stepEncrusters(rec,key,1.25,{land,ecology:e,seaLevel:0,elapsedHours:.10});
  feeding||=rec.encrusters.some(a=>a.state==='feeding');
  remains||=rec.encrusters.some(a=>a.emptyShell);
  if(i%20===0)close(total(),opening);
 }
 assert.ok(b.imported>0&&b.exported>0&&algae>e.resources.phytoplankton);
 assert.ok(feeding&&remains);
 assert.ok(start.size&&rec.encrusters.length&&!rec.encrusters.some(a=>start.has(a.id)));
 close(total(),opening);close(e.marineBalance());
});

test('a carried shell sinks, resumes activity and survives travel and restore alongside empty shells',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),eco=ecology(land);
 const sim=Object.assign(new CoastalFaunaSim(2187),{articulatedBirds:true,habitatTravel:true,
  sketchWildlife:true,smallBedWildlife:true,spectralWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const load=along=>{sim.ensureSectorsAround(...worldAtShore(land,152,along),land);sim.syncCalendar(land);};
 load(152);
 const source=()=>sim.sectorRecords.get('gulf:3'),target=()=>sim.sectorRecords.get('gulf:2');
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 const settle=n=>{for(let i=0;i<n;i++)stepEncrusters(target(),'gulf:2',.025,ctx);};
 const ids=[];
 for(const species of ['southern-quahog','lightning-whelk']){
  const a=source().encrusters.find(p=>p.speciesId===species&&p.alive);
  assert.ok(a&&smallWildlifeView(sim,land,species,a));
  const pose=save(a),eye=new Vector3(a.x+.12,a.y+.2,a.z);
  for(const pixels of [15,1800,15]){
   const out=collectFaunaEllipsoids({land,agents:[],sectorRecords:new Map([['gulf:3',{encrusters:[a]}]])},eye,8,[],null,null,1,pixels);
   assert.ok(out.length>=2&&out.every(p=>p.materialId&&Number.isFinite(p.cx+p.cy+p.cz)));
  }
  assert.deepEqual(save(a),pose);
  const part=sandShellParts(a)[0];
  const point=part.center.clone().addScaledVector(part.y,.76*part.h);
  assert.equal(view.beginGrab(point,.003,a),1);
  const [x,z]=worldAtShore(land,-10,108+2*ids.length);
  view.moveGrab(new Vector3(x,.41,z));
  assert.ok(a.alarm&&a.carried&&a.falling);
  view.endGrab();
  assert.ok(!a.carried&&a.falling&&!source().encrusters.includes(a));
  const moved=()=>target().encrusters.find(p=>p.id===a.id);
  assert.equal(moved(),a);
  const y=a.y;
  settle(1);assert.ok(a.y<y&&a.y>y-.01&&a.falling);
  const clocks=save(target().sandBed);
  sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
  assert.deepEqual(save(target().sandBed),clocks);
  assert.deepEqual(save(moved()),save(a));
  const b=moved();
  settle(820);
  assert.ok(b.alive&&!b.falling&&b.extend>.4);
  if(b.siphons)assert.ok(b.burial>0);
  else assert.ok(b.contact>0&&Math.hypot(b.x-a.x,b.z-a.z)>0);
  ids.push(b.id);
 }
 const empty=target().encrusters.find(p=>p.emptyShell);
 assert.ok(empty);
 const valve=sandShellParts(empty)[0],hold=valve.center.clone().addScaledVector(valve.y,.88*valve.h);
 assert.equal(view.beginGrab(hold,.003,empty),1);
 view.moveGrab(hold.clone().add(new Vector3(0,.2,0)));
 view.endGrab();
 assert.ok(empty.falling&&!empty.alive);
 ids.push(empty.id);
 const residents=save(target().encrusters.filter(p=>ids.includes(p.id)));
 load(1500);load(152);
 assert.deepEqual(save(target().encrusters.filter(p=>ids.includes(p.id))),residents);
});

test('the projected bed moves the framing and hit together without moving the animal',()=>{
 const sim=new CoastalFaunaSim(2187),{p}=pair();
 const bed={height:()=>-.073,land:floor},view=Object.assign(Object.create(CoastalFaunaView.prototype),
  {sim,groundContact:bed,view:{islandShore:{}}});
 sim.land=floor;sim.habitatTravel=true;
 sim.sectorRecords=new Map([['gulf:0',{encrusters:[p],sandBed:sandSurvey()}]]);
 const saved=save(p),origin=new Vector3(p.x,.2,p.z);
 const shot=smallWildlifeView(sim,floor,p.speciesId,origin,bed);
 close(shot.target[1],p.y+.19*p.len-.073);
 const ray=new Ray(origin,new Vector3(0,-1,0)),hit=view.pickGrab(ray,null,2);
 assert.equal(hit.animal,p);
 assert.ok(hit.point.y<.001&&hit.point.y>bed.height());
 assert.deepEqual(save(p),saved);
 assert.equal(view.beginGrab(hit.point,.001,p),1);
 view.endGrab();
});

function census(index,land,e){
 const r=flatSurvey(land,e,index),b=sandSurvey();
 b.sites=r.sandBed.sites.map(({id,x,z,seed})=>({id,x,z,seed,count:0}));
 const running={sandBed:b,encrusters:[]};
 const source=waterFood(e,'gulf:'+index);
 // An independent month of arrivals, at twice the time resolution,
 // ending with the same tide, water and vegetation boundary.
 for(const level of shelfTides(land,720,.25))advance(running,.25,land,source,()=>level);
 return [r,running];
}
function stats(rows){
 const residents=rows.flatMap(r=>r.encrusters);
 const clams=residents.filter(p=>p.alive&&p.siphons);
 const live=rows.map(r=>r.encrusters.filter(p=>p.alive).length);
 const mean=v=>v.reduce((n,x)=>n+x,0)/v.length;
 const count=mean(live),spread=Math.sqrt(mean(live.map(n=>(n-count)**2)));
 const age=mean(clams.map(a=>a.age)),cover=mean(clams.map(a=>a.burial/a.height));
 const covariance=mean(clams.map(a=>(a.burial/a.height-cover)*(a.len-.08)));
 return {count,spread,age,cover,covariance,
  whelks:residents.filter(p=>p.alive&&!p.siphons).length/rows.length,
  empty:residents.filter(p=>p.emptyShell).length/rows.length};
}
test('initial abundance, spread and size versus burial agree with older tidal plots',()=>{
 const land={height:()=>-.85,climate:DEFAULT_COASTAL_CLIMATE,seed:2417};
 const e=ecology(land);
 const open=Array.from({length:168},(_,i)=>census(i,land,e));
 const fresh=stats(open.map(p=>p[0])),older=stats(open.map(p=>p[1]));
 const tolerance={count:.85,spread:.68,age:9,cover:.05,covariance:.00055,whelks:.42,empty:.48};
 for(const [k,limit] of Object.entries(tolerance)){
  assert.ok(Math.abs(fresh[k]-older[k])<limit,k+' '+fresh[k]+' vs '+older[k]);
 }
 assert.ok(fresh.covariance>.001&&older.covariance>.001&&fresh.empty>0&&fresh.whelks>0);
 const diluted={...land,environment:()=>({salinity:.55})};
 const brackish=Array.from({length:72},(_,i)=>census(i,diluted,e));
 const low=stats(brackish.map(p=>p[0])),control=stats(brackish.map(p=>p[1]));
 assert.ok(low.count>0&&control.count>0&&low.count<.6*fresh.count&&control.count<.6*older.count);
 assert.ok(Math.abs(low.count-control.count)<.85);
 assert.ok(Math.abs(low.cover-control.cover)<.05&&Math.abs(low.spread-control.spread)<.68);
 const river={...land,environment:()=>({salinity:0})};
 assert.ok(census(0,river,e).every(r=>!r.encrusters.length));
});
