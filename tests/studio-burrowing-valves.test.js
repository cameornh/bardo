import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {sandShellParts} from '../src/asset-studio/sand-shell-form.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {valveEdge,huntValves,shellPoint,canalTip} from '../src/asset-studio/whelk-forage.js';
import {seedSand,sandResident,feedSand,prepareSand,sandSurvey} from '../src/asset-studio/sand-mollusks.js';
import {infauna,fitValves,ventGap,ventHeight,sedimentRim} from '../src/asset-studio/burrowing-valves.js';
import {shelfTides,surveyDay} from '../src/asset-studio/shelf-tides.js';
import {waterFood} from '../src/asset-studio/eastern-oyster.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

const close=(a,b=0,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const save=a=>JSON.parse(JSON.stringify(a));
const [surf,knife]=infauna;
const water={oxygen:1,algae:.6},land={height:()=>0};
const create=p=>fitValves(sandResident({count:1,id:'a'},15,true,0,0,0),p);
function move(a,h=.08/30,ground=land,supply=water){
 const q=prepareSand({sandBed:sandSurvey(),encrusters:[a]},ground,supply,()=>1,h,h/.08);
 const waste=feedSand(q,ground,supply,h,h/.08,null,1);
 return [q.demand,waste,q.filters[0]?.work];
}
function run(a,ground=land,seconds=16,source=water){
 let activity=0,meal=0,effort=0;
 const before=a.massStock;
 for(let i=0;i<seconds*30;i++){
  const [d,w,j]=move(a,.08/30,ground,source);
  meal+=d;activity+=w;effort+=j;
 }
 close(before+meal,a.massStock+activity);
 return {meal,effort};
}

for(const p of infauna){
 test(p.commonName+' needs footing, immersion and oxygen for a loaded stroke',()=>{
  const a=create(p),opening=a.y;
  const supported=run(a);
  assert.ok(supported.meal>0&&supported.effort>0&&a.burial>.45*a.height);
  assert.ok(ventHeight(a)>a.bedY+sedimentRim(a)&&a.state==='filtering');
  close(a.y+a.burial,opening);
  for(const [ground,source,feeding] of [
   [field(1,1,0),water,true],[field(1,0,0),{...water,oxygen:0},false],
   [field(.25,0,0),water,false]
  ]){
   const b=create(p),result=run(b,ground,3,source);
   close(result.effort);close(b.burial);close(b.y,opening);
   assert.equal(result.meal>0,feeding);
  }
  const starved=create(p);
  const {meal,effort}=run(starved,land,4,{...water,algae:0});
  close(meal);assert.ok(effort>0&&starved.burial>0);
  const dry=create(p);
  const q=prepareSand({encrusters:[dry],sandBed:sandSurvey()},land,water,()=>-.1,.08,1);
  close(q.demand);close(dry.burial);
 });

 test(p.commonName+' can surface through a deposit and dig back in after erosion',()=>{
  let surface=0;
  const ground={height:()=>surface},a=create(p),H=a.height;
  run(a,ground);
  const y=a.y;
  surface+=.57*H;
  close(move(a,.08/30,ground)[0]);
  assert.ok(a.y-y<.02*H&&ventHeight(a)<surface);
  const other=save(a);
  const seal={height:ground.height,sedimentAt:()=>({cut:1})};
  close(run(other,seal).meal);
  close(a.y,other.y);
  const recovery=run(a,ground);
  assert.ok(recovery.meal>0&&recovery.effort>0&&a.y>y+.1*H);
  const supported=a.y;
  surface-=.82*H;
  move(a,.08/30,ground);
  assert.ok(Math.abs(a.y-supported)<.02*H);
  run(a,ground);
  assert.ok(a.y<supported-.3*H);
  close(a.y+a.burial,surface+.5*H);
 });

 test(p.commonName+' has continuous valve and foot motion through a checkpoint',()=>{
  const a=create(p);
  let anchored=false,loaded=false;
  for(let i=0;i<120;i++){
   const before=a.y;
   const [,w,j]=move(a);
   assert.ok(w>=0&&before-a.y<.06*a.len);
   anchored||=a.infauna.anchor>.6&&a.infauna.foot>0;
   loaded||=j>0&&before>a.y&&a.infauna.fluid>0;
   if(i===65){
    const b=save(a);
    for(let j=0;j<14;j++){move(a);move(b);}
    assert.deepEqual(save(a),save(b));
   }
  }
  assert.ok(anchored&&loaded);
  run(a);
  const {x,z,y}=valveEdge(a);
  close(x-a.x,a.infauna.offset*Math.cos(a.yaw));
  close(z-a.z,a.infauna.offset*Math.sin(a.yaw));
  assert.ok(ventHeight(a)>y);
  const links=sandShellParts(a),necks=links.filter(s=>s.relief);
  assert.equal(links.filter(s=>s.valve).length,2);
  assert.equal(necks.length,2);
  for(const s of necks)close(s.center.y+s.x.y*s.l,ventHeight(a));
  a.life=0;
  move(a);
  assert.ok(a.emptyShell&&!a.alive);
  assert.ok(sandShellParts(a).every(e=>e.materialId==='shell-calc'));
  close(a.massStock);
 });
}

test('valve geometry changes the cross section, tissue mass and depth reached in the same sand',()=>{
 const size=[.09,.09];
 const wide=create({...surf,size}),narrow=create({...knife,size});
 close(wide.len,narrow.len);
 assert.ok(wide.massStock>6*narrow.massStock);
 run(wide);run(narrow);
 assert.ok(narrow.burial/narrow.height>wide.burial/wide.height+.12);
});

const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
e.reset(2187,DEFAULT_COASTAL_CLIMATE);
function field(salt,cut,bed=-.85){
 return {height:()=>bed,seed:2417,climate:DEFAULT_COASTAL_CLIMATE,
  sedimentAt:()=>({cut}),environment:()=>({salinity:salt,slope:0})};
}
function census(i,land,hours=720,h=.25){
 const rec={sectorIdx:i,seagrass:[{x:0,z:0,bed:land.height()}],bases:[],encrusters:[]},key='gulf:'+i;
 seedSand(rec,land,e,key);
 const b=sandSurvey();
 b.sites=rec.sandBed.sites.map(({id,x,z,seed})=>({id,x,z,seed,count:0}));
 const run={encrusters:[],sandBed:b},water=waterFood(e,key),dt=h/.08;
 const habitat=new WeakMap();
 for(const [j,level] of shelfTides(land,hours,h).entries()){
  const day=surveyDay(land,hours-(j+.5)*h);
  const batch=prepareSand(run,land,water,()=>level,h,dt,null,day,habitat);
  feedSand(batch,land,water,h,dt,null,1);
 }
 return [rec,run].map(r=>r.encrusters.filter(a=>a.infauna&&a.alive));
}
function moments(rows,id){
 const plots=rows.map(r=>r.filter(a=>a.speciesId===id)),all=plots.flat();
 const avg=(list,f)=>list.reduce((s,p)=>s+f(p),0)/list.length;
 const count=avg(plots,r=>r.length),sd=Math.sqrt(avg(plots,r=>(r.length-count)**2));
 const age=avg(all,a=>a.age),cover=avg(all,a=>a.burial/a.height),size=avg(all,a=>a.len);
 const covariance=avg(all,a=>(a.len-size)*(a.burial/a.height-cover));
 return {count,sd,age,cover,covariance};
}

test('burial and size distributions on a first visit match older plots under the same tide',()=>{
 for(const [salt,cut,n] of [[1,0,64],[.69,0,128],[1,1,10],[0,0,8]]){
  const ground=field(salt,cut);
  const rows=Array.from({length:n},(_,i)=>census(i,ground));
  if(!salt||cut){assert.ok(rows.flat(2).length===0);continue;}
  for(const p of infauna){
   const [first,old]=[0,1].map(k=>moments(rows.map(pair=>pair[k]),p.speciesId));
   for(const k of [first,old]){
    assert.ok(k.sd>.1&&k.age>10);
    assert.ok(salt===1?k.count>.9:k.count<.85);
   }
   close(first.count,old.count,.22);close(first.sd,old.sd,.21);
   close(first.age,old.age,7);close(first.cover,old.cover,.05);
   close(first.covariance,old.covariance,.00012);
  }
 }
});

function community(land){
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 return eco;
}

test('a mixed sand bed draws from one local ration and accounts for work, waste and turnover',()=>{
 const land=field(1,0),eco=community(land),key='gulf:0';
 const rec={sectorIdx:0,seagrass:[{x:0,z:0,bed:land.height()}],bases:[],encrusters:[]};
 seedSand(rec,land,eco,key);
 const bed=rec.sandBed,stock=eco.resources;
 const total=()=>stock.phytoplankton+stock.sedimentFood+(rec.biodeposits??0)+
  rec.encrusters.reduce((s,a)=>s+a.massStock,0)+bed.exported-bed.imported;
 const opening=total(),local=waterFood(eco,key).algae,other=waterFood(eco,'gulf:1').algae;
 const fed=new Set();
 for(let i=0;i<2200;i++){
  stepEncrusters(rec,key,1.25,{land,ecology:eco,seaLevel:0,elapsedHours:.10});
  for(const a of rec.encrusters)if(a.infauna&&a.state==='filtering')fed.add(a.speciesId);
  if(i%20===0)close(total(),opening);
 }
 assert.equal(fed.size,2);
 assert.ok(bed.imported>0&&bed.exported>0&&waterFood(eco,key).algae<local);
 close(waterFood(eco,'gulf:1').algae,other);
 close(total(),opening);close(eco.marineBalance());
});

test('a siphon can be picked at its drawn position and each animal resettles after a crossing',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),eco=community(land);
 const sim=Object.assign(new CoastalFaunaSim(2187),{articulatedBirds:true,habitatTravel:true,
  sketchWildlife:true,smallBedWildlife:true,spectralWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const load=along=>{sim.ensureSectorsAround(...worldAtShore(land,152,along),land);sim.syncCalendar(land);};
 load(152);
 const source=()=>sim.sectorRecords.get('gulf:3'),target=()=>sim.sectorRecords.get('gulf:2');
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 const settle=n=>{for(let i=0;i<n;i++)stepEncrusters(target(),'gulf:2',.025,ctx);};
 const ids=[];
 for(const p of infauna){
  const a=source().encrusters.find(a=>a.alive&&a.speciesId===p.speciesId);
  assert.ok(a&&smallWildlifeView(sim,land,p.speciesId,a),p.commonName);
  const pose=save(a),eye=new Vector3(a.x+.12,a.y+.2,a.z);
  const sectorRecords=new Map([['gulf:3',{encrusters:[a]}]]);
  for(const pixels of [15,1800,15]){
   const out=collectFaunaEllipsoids({land,agents:[],sectorRecords},eye,8,[],null,null,1,pixels);
   assert.ok(out.length>=2&&out.every(p=>p.materialId&&Number.isFinite(p.cx+p.cy+p.cz)));
  }
  const neck=sandShellParts(a).find(s=>s.relief);
  const origin=neck.center.clone().addScaledVector(neck.x,neck.l);
  origin.y+=.12;
  const hit=view.pickGrab(new Ray(origin,new Vector3(0,-1,0)),null,1);
  assert.equal(hit?.animal?.id,a.id);
  assert.ok(hit.point.y>a.bedY);
  assert.deepEqual(save(a),pose);
  assert.equal(view.beginGrab(hit.point,.001,a),1);
  const [x,z]=worldAtShore(land,-10,108+2*ids.length);
  view.moveGrab(new Vector3(x,.41,z));
  assert.ok(a.carried&&a.falling&&a.alarm);
  view.endGrab();
  const moved=()=>target().encrusters.find(p=>p.id===a.id);
  assert.ok(!a.carried&&moved()===a&&!source().encrusters.includes(a));
  const y=a.y,gape=a.openness;
  settle(1);
  assert.ok(a.falling&&a.y<y&&a.y>y-.01&&a.openness<gape);
  const clocks=save(target().sandBed);
  sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
  assert.deepEqual(save(target().sandBed),clocks);
  assert.deepEqual(save(moved()),save(a));
  const b=moved();
  settle(820);
  assert.ok(b.alive&&!b.falling&&b.burial>0&&b.extend>.4);
  ids.push(b.id);
 }
 const returned=()=>save(target().encrusters.filter(a=>ids.includes(a.id)));
 const residents=returned();
 assert.equal(residents.length,2);
 load(1500);load(152);
 assert.deepEqual(returned(),residents);
});

test('exposure and the opening between the displayed valves constrain whelk feeding',()=>{
 for(const p of infauna)for(const [opening,cover] of [[1,0],[.04,0],[1,.02]]){
  const w=sandResident({id:'hunt',count:1},31,false,0,0,0);
  w.yaw=0;w.extend=1;
  const b=create({...p,size:[.09,.09]});
  const lip=shellPoint(w,canalTip),edge=valveEdge(b);
  b.x+=lip.x-edge.x;b.y+=lip.y-edge.y;b.z+=lip.z-edge.z;
  b.burial=.5*b.height-b.y+cover;b.bedY=cover;
  b.openness=b.extend=opening;
  const side=new Vector3(-Math.sin(b.yaw),0,Math.cos(b.yaw));
  const planes=sandShellParts(b).filter(s=>s.valve).map(s=>{
   const toValve=s.center.clone().sub(new Vector3().copy(lip));
   return (toValve.dot(s.z)-s.valve[2]*.92*s.w)/side.dot(s.z);
  });
  close(planes[1]-planes[0],ventGap(b),.001*b.width);
  const start=w.massStock+b.massStock,prey=b.massStock;
  const waste=huntValves(w,[b],water,land,.4,.01,.125);
  assert.equal(b.massStock<prey,!cover&&opening===1);
  close(start,w.massStock+b.massStock+waste);
 }
});
