import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {advanceBankLitter,takeBankLitter} from '../src/asset-studio/bank-litter.js';
import {bankFit,stepBank} from '../src/asset-studio/bank-visitors.js';
import {bean,burrower,bankFrame,bankPose} from '../src/asset-studio/bank-form.js';
import {pocketBed,pocketCover} from '../src/asset-studio/sediment-pocket.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {bankGroups,surveySite,reopenVisits} from '../src/asset-studio/wildlife-presence.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {followWildlife} from '../src/asset-studio/wildlife-follow.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {stepStride} from '../src/asset-studio/ground-stride.js';
import {notice} from '../src/asset-studio/animal-attention.js';

const seed=2187,key='bay:0',climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:21,solarHour:1};
const copy=v=>JSON.parse(JSON.stringify(v));
const near=(x,y=0,e=1e-9)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
function field(){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 return {ecology,land:new Wetland(seed,climate,null,1,initialRunup),seaLevel:0,time:0,bioHours:0};
}
const mud={elevation:0,moisture:.96,salinity:.6,organicMatter:.62,slope:0,burial:0};
function bench(level=-.014){
 const ctx=field();
 ctx.ecology.tide=null;
 ctx.land={height:()=>0,climate,shoreDistance:()=>270,environment:()=>mud};
 ctx.seaLevel=level;
 return ctx;
}
const stem={id:'culm',height:.7,radius:.013,x:0,z:0,dx:0,dz:0};
function bank(seed=1,interval=12){
 const slot=kind=>surveySite({kind,site:kind,homeX:0,homeZ:0,offset:0,seed,interval,forage:{key,...(kind===bean?{stem}:{yaw:0})}});
 const p={site:burrower,...pocketBed({x:0,z:0,yaw:0,bedY:0,len:.016,sizeScale:1})};
 return {coffeeSnails:[slot(bean)],marshIsopods:[slot(burrower)],bankPockets:[p]};
}
function run(rec,ctx,n,inspect){
 for(let i=0;i<n;i++){
  ctx.time+=1/24;ctx.bioHours=ctx.time*.08;
  stepBank(rec,1/24,ctx);
  inspect?.(rec.coffeeSnails[0],rec.marshIsopods[0],rec.bankPockets[0]);
 }
}

test('the two diets share a finite litter supply, with separate replacement credits and a closed shore balance',()=>{
 const {ecology:e}=field(),control=field().ecology;
 const graze=(mode,k=key,hour=1,level=.04)=>takeBankLitter(e,k,mode,hour,level,.1);
 const untouched=localStock(e,'detritusPool','gulf:1');
 near(graze('bankRasp','gulf:1'));near(graze('bankRasp',key,1,.39));
 const total=graze('bankRasp')+graze('bankShred');
 assert.ok(total>0);
 near(control.cycles.detritusPool-e.cycles.detritusPool,.7*total);
 near(e.shoreBudget.bankExport,.7*total);near(e.shoreBalance().litterError);
 near(localStock(e,'detritusPool','gulf:1'),untouched);
 e.restore(copy(e.snapshot()));
 near(graze('bankRasp'));near(graze('bankShred'));
 for(const c of [e,control])advanceBankLitter(c,.1,1,.04);
 near(e.cycles.detritusPool,control.cycles.detritusPool);
 near(e.shoreBalance().litterError);
 near(e.energyFlow.replacedFeeding-control.energyFlow.replacedFeeding,total*.7,1e-9);
 changeFood(e,'detritusPool',key,-1);
 near(graze('bankShred'));near(graze('bankRasp'));
 assert.ok(graze('bankRasp','bay:1')>graze('bankRasp','bay:2',12));
 changeFood(e,'detritusPool',key,.002);
 assert.ok(graze('bankShred')>0);
});

test('dry ground, salt extremes, burial, cover loss and depleted food exclude visitors',()=>{
 for(const change of [{moisture:.2},{salinity:1},{salinity:.03},{slope:.7},{burial:.1},{organicMatter:0}]){
  near(bankFit({...mud,...change}));
 }
 for(const pool of ['swaleFloraVigor','detritusPool']){
  const rec=bank(),ctx=bench();
  changeFood(ctx.ecology,pool,key,-1);
  stepBank(rec,0,ctx);
  for(const group of bankGroups)assert.ok(!rec[group][0].present);
  near(rec.bankPockets[0].bound);
 }
});

test('a flood admits a climb only from contact. The sole slips under excess load and detaches from a cut stem',()=>{
 const rec=bank(),ctx=bench();
 stepBank(rec,0,ctx);
 run(rec,ctx,96);
 const a=rec.coffeeSnails[0],height=a.y;
 assert.ok(a.stride.contacts>0&&!a.stride.onAxis);
 assert.ok(ctx.ecology.shoreBudget.bankExport>0);
 ctx.seaLevel=.018;
 const distant=copy(rec),heavy=copy(rec);
 distant.coffeeSnails[0].forage.stem.x=1;
 heavy.coffeeSnails[0].stride.mass*=10;
 for(const control of [distant,heavy]){
  run(control,{...ctx},288);
  near(control.coffeeSnails[0].y,height,.0001);
 }
 run(rec,ctx,288);
 assert.ok(a.y>ctx.seaLevel&&a.stride.pitch>1.45&&a.stride.onAxis&&!a.feeding);
 assert.ok(a.stride.feet.every(f=>f.plant&&f.load>0));
 const cut=copy(rec),broken={...ctx,marshStand:{parked:new Map([[stem.id,{saved:new Map([['base-0',{sawn:true}]])}]])}};
 run(cut,broken,1);
 const b=cut.coffeeSnails[0];
 assert.ok(!b.stride.onAxis&&b.y<a.y&&b.y>height&&b.vy<0);
 ctx.seaLevel=-.015;
 run(rec,ctx,1);
 assert.ok(a.y>b.y&&a.vy<0);
 run(rec,ctx,190);
 near(a.y,height,.0001);
 assert.ok(!a.stride.onAxis&&a.stride.contacts>0);
});

test('water gives a foraging excursion, falling tide brings the isopod back and flow erodes the abandoned opening',()=>{
 const ctx=bench(),rec=bank();
 stepBank(rec,0,ctx);
 const a=rec.marshIsopods[0],p=rec.bankPockets[0];
 run(rec,ctx,90);
 assert.ok(pocketCover(p,a)>.65&&a.stride.contacts);
 let distance=0,minCover=1;
 ctx.seaLevel=.014;
 run(rec,ctx,192,()=>{
  distance=Math.max(distance,Math.hypot(a.x,a.z));
  minCover=Math.min(minCover,pocketCover(p,a));
 });
 assert.ok(distance>a.size&&minCover<.01);
 ctx.seaLevel=-.024;
 run(rec,ctx,96);
 assert.ok(pocketCover(p,a)>.65&&a.stride.contacts);
 a.carried=true;
 const moved=copy(rec);
 near(pocketCover(p,a));
 run(moved,{...ctx,seaLevel:.1,flow:{x:.36,z:0}},96);
 run(rec,ctx,96);
 assert.ok(p.bound>2*moved.bankPockets[0].bound);
 near(p.x);near(p.z);
});

test('a vacated opening erodes through travel and a new bed cannot inherit repairs',()=>{
 const ctx=bench(),rec=bank(1,.8);
 stepBank(rec,0,ctx);
 const p=rec.bankPockets[0],start=p.bound;
 assert.ok(start>.5&&rec.marshIsopods[0].present);
 const slot={...surveySite(rec.marshIsopods.pop()),cycle:0};
 rec.pendingVisits=[{group:'marshIsopods',slot}];
 // After ten seconds a new visit is due, but the previous ten seconds
 // were vacant. Only the new visitor can start binding the opening.
 const arrival={...ctx,bioHours:.8,time:10};
 reopenVisits(rec,arrival);
 stepBank(rec,0,arrival,10);
 near(p.bound,start*Math.exp(-.013*10));
 const after={...arrival,time:20,bioHours:1.6,land:{...ctx.land,height:()=>.03}};
 stepBank(rec,0,after,10);
 near(p.bound);near(p.bed,.03);
});

test('a sideways cue turns the head before the torso and a stopped foot cannot drive across a gap',()=>{
 const ctx=bench(),rec=bank();
 stepBank(rec,0,ctx);
 for(const group of bankGroups){
  const a=rec[group][0],frame=bankFrame(a),yaw=a.yaw;
  const before=bankPose(a).jaw;
  notice(a,'food','food',a.x-.03*Math.sin(yaw),a.y,a.z+.03*Math.cos(yaw),1,0,1);
  for(let i=1;i<=6;i++)stepStride(a,1/60,{...ctx,time:i/60},{heading:yaw,speed:0},frame);
  near(Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw)));
  assert.ok(a.gazeYaw>0&&Math.abs(bankPose(a).jaw[2]-before[2])>1e-6);
  a.y+=.024;
  const x=a.x,z=a.z;
  stepStride(a,1/60,ctx,{heading:yaw+1,speed:.01},frame);
  near(a.x,x);near(a.z,z);near(Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw)));assert.ok(a.vy<0&&!a.stride.contacts);
 }
});

test('staggered arrivals match uninterrupted visits at the same tidal phase, including the spread of heights and excursions',t=>{
 const live=bench(.012),fresh=bench(.012);
 const reference=[],survey=[];
 const sample=(a,b,p)=>[a.y,b.x,p.bound];
 const record=(list,r)=>list.push(sample(r.coffeeSnails[0],r.marshIsopods[0],r.bankPockets[0]));
 const before=copy(fresh.ecology.shoreBudget);
 for(let i=1;i<=24;i++){
  const r=bank(i,.8),s=bank(i,.8);
  live.time=live.bioHours=0;
  stepBank(r,0,live);
  const frames=4*240+(37*i)%235+1;
  run(r,live,frames);
  fresh.time=frames/24;fresh.bioHours=fresh.time*.08;
  stepBank(s,0,fresh);
  assert.equal(s.coffeeSnails[0].present,r.coffeeSnails[0].present);
  assert.equal(s.marshIsopods[0].present,r.marshIsopods[0].present);
  if(!r.coffeeSnails[0].present||!r.marshIsopods[0].present)continue;
  record(reference,r);record(survey,s);
  assert.deepEqual(copy(fresh.ecology.shoreBudget),before);
  run(s,{...fresh,ecology:live.ecology},1);run(r,live,1);
  near(s.coffeeSnails[0].y,r.coffeeSnails[0].y,.0002);
 }
 const stats=(list,j)=>{
  const avg=f=>list.reduce((s,v)=>s+f(v[j]),0)/list.length;
  const mean=avg(v=>v);
  return [mean,Math.sqrt(avg(v=>(v-mean)**2))];
 };
 assert.ok(survey.length>=12);
 for(let j=0;j<3;j++){
  const [a,b]=stats(reference,j),[x,y]=stats(survey,j);
  t.diagnostic(JSON.stringify({j,n:survey.length,live:[a,b],fresh:[x,y]}));
  near(a,x,[.0002,.003,.09][j]);
  near(b,y,[.0002,.003,.07][j]);
  assert.ok(y>.001);
 }
 const covariance=list=>{
  const [x]=stats(list,1),[y]=stats(list,2);
  return list.reduce((s,v)=>s+(v[1]-x)*(v[2]-y),0)/list.length;
 };
 t.diagnostic('Excursion and rim covariance '+covariance(reference)+' / '+covariance(survey));
 near(covariance(reference),covariance(survey),.00035);
});

test('the live bay keeps physical poses across detail changes, transfers one body and restores its shelter separately',()=>{
 const {land,ecology}=field();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const bay='bay:1',gulf='gulf:0',rec=k=>sim.sectorRecords.get(k);
 sim.spawnSector(1,land,'bay');
 sim.spawnSector(0,land,'gulf');
 sim.step(1/60,land,{speed:1,x:1,z:0},null,ecology);
 const state=()=>copy({pockets:rec(bay).bankPockets,pending:rec(bay).pendingVisits,
  bodies:bankGroups.map(group=>[rec(bay)[group],rec(gulf)[group]])});
 const restore=()=>{
  const before=state();
  sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
  assert.deepEqual(state(),before);
 };
 restore();
 for(const [i,group] of bankGroups.entries()){
  const a=rec(bay)[group].find(b=>b.present);
  assert.ok(a,group);
  const point=new Vector3(a.x,a.y,a.z),initial=copy(a);
  const shot=smallWildlifeView(sim,land,a.kind,point);
  assert.equal(shot.subject,a);
  const follow=followWildlife({garden:{land,fauna:{sim}},camera:{position:new Vector3(...shot.position)},
   controls:{target:new Vector3(...shot.target),update(){}}},shot);
  assert.ok(follow());
  const ray=new Ray(point.clone().add(new Vector3(0,.015,0)),new Vector3(0,-1,0));
  assert.ok(view.pick(ray).propLabel.includes(a.commonName));
  for(const distance of [.055,3]){
   const range=[];
   const rows=collectFaunaEllipsoids(sim,{x:a.x+distance,y:a.y,z:a.z},60,[],null,
    (b,start,end)=>{if(a===b)range.push(start,end);},1,500);
   assert.equal(range.length,2);
   const parts=rows.slice(...range);
   assert.ok(parts.length&&parts.every(q=>Number.isFinite(q.cx+q.cy+q.cz)));
  }
  assert.deepEqual(copy(a),initial);
  assert.equal(view.beginGrab(point,.001),1);
  const [x,z]=worldAtShore(land,12,8+i*4),y=land.height(x,z)+.35;
  view.moveGrab(new Vector3(x,y,z),new Vector3(0,0,0));
  view.endGrab();
  assert.ok(follow()&&a.releaseAlarm&&!a.carried);
  near(a.y,y);
  assert.ok(rec(gulf)[group].includes(a)&&!rec(bay)[group].includes(a));
  assert.equal(rec(bay).pendingVisits.filter(p=>p.group===group).length,1);
  assert.ok(!rec(gulf).bankPockets);
 }
 restore();
 const visitors=k=>copy(Object.fromEntries(bankGroups.map(g=>[g,rec(k)[g]])));
 const home={...visitors(bay),pendingVisits:copy(rec(bay).pendingVisits)},archive={hour:sim.bioHours};
 for(const group of bankGroups)archive[group]=copy(rec(gulf)[group]);
 archiveSites(archive,land,0,sim.time);
 const sealed=copy(archive),trip={};
 for(const group of bankGroups)trip[group]=returnSites({...sim,time:sim.time+.25},land,gulf,archive,group,0);
 const ctx={land,ecology,time:sim.time+.25,bioHours:sim.bioHours,seaLevel:0};
 stepBank(trip,0,ctx);
 assert.deepEqual(copy(archive),sealed);
 const live=visitors(gulf);
 for(let i=1;i<=6;i++)stepBank(live,1/24,{...ctx,time:sim.time+i/24});
 for(const group of bankGroups){
  const a=trip[group][0],b=live[group][0];
  assert.ok(a.releaseAlarm&&a.y<rec(gulf)[group][0].y);
  assert.equal(a.id,b.id);
  for(const k of ['x','y','z','yaw','vx','vy','vz'])near(a[k],b[k],1e-6);
 }
 reopenVisits(home,{bioHours:sim.bioHours});
 assert.equal(home.pendingVisits.length,2);
 reopenVisits(home,{bioHours:sim.bioHours+2});
 assert.ok(!home.pendingVisits);
 for(const group of bankGroups)assert.equal(home[group].length,rec(bay)[group].length+1);
});

test('the contact surface transfers a crossing stone’s momentum to both bank animals',()=>{
 const ctx=bench(),rec=bank();
 stepBank(rec,0,ctx);
 run(rec,ctx,4);
 const sea={height:()=>-.4,flow:()=>({x:0,z:0}),seaLevel:-.4};
 for(const group of bankGroups){
  const a=rec[group][0];
  const shapes=envelope(a,dimensions(a),ctx.land);
  assert.ok(shapes.length&&shapes.every(e=>e.l*e.h*e.w>0));
  const {x,y,z}=shapes.reduce((p,q)=>p.l*p.h*p.w>q.l*q.h*q.w?p:q).center;
  const sim={land:ctx.land,agents:[],sectorRecords:new Map([[key,{[group]:[a]}]])};
  const dt=.05,stone={px:x-.1,pz:z,lift:1,floor:y-1.005,radius:.005,thickness:.01,vx:4,vy:0,vz:0,invMass:50};
  const before=a.vx;
  const hit=animalContacts({view:{garden:{fauna:{sim}}},land:ctx.land},sea,dt);
  assert.ok(hit.sweep(stone,dt)>0);
  assert.ok(stone.vx<4&&a.vx>before);
  near((4-stone.vx)/stone.invMass,animalMass(a)*(a.vx-before));
 }
});

test('the same live survey generates feeding and refuge use at different water levels without replacing visitors',t=>{
 const {land,ecology}=field();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 for(let i=-1;i<3;i++)sim.spawnSector(i,land,'bay');
 const initial=copy(ecology.snapshot());
 function observe(seaLevel){
  ecology.restore(copy(initial));
  const ids=[],tally={seaLevel,snails:0,gripping:0,eating:0,isopods:0,sheltered:0};
  for(const r of sim.sectorRecords.values()){
   const q={coffeeSnails:r.coffeeSnails.map(surveySite),marshIsopods:r.marshIsopods.map(surveySite),
    bankPockets:r.bankPockets.map(p=>({...p,established:false}))};
   const ctx={land,ecology,time:sim.time,bioHours:sim.bioHours,seaLevel};
   stepBank(q,0,ctx);
   const residents=()=>bankGroups.flatMap(group=>q[group].filter(a=>a.present).map(a=>a.id));
   const before=residents();
   stepBank(q,1/60,{...ctx,time:ctx.time+1/60,bioHours:ctx.bioHours+.08/60});
   assert.deepEqual(residents(),before);
   ids.push(...before);
   for(const a of q.coffeeSnails)if(a.present){
    tally.snails++;
    if(a.stride.onAxis)tally.gripping++;
    if(a.feeding)tally.eating++;
   }
   for(const a of q.marshIsopods)if(a.present){
    tally.isopods++;
    if(a.state==='sheltering')tally.sheltered++;
   }
  }
  t.diagnostic(JSON.stringify(tally));
  return {...tally,ids};
 }
 const low=observe(-.12),high=observe(.28);
 assert.deepEqual(low.ids,high.ids);
 assert.ok(low.eating>high.eating&&low.gripping<high.gripping);
 assert.ok(low.sheltered>high.sheltered);
});
