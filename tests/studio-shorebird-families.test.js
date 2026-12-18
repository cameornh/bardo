import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {attendClutch} from '../src/asset-studio/coastal-nest-care.js';
import {rotateCare,ternMeeting,bindPair} from '../src/asset-studio/shorebird-families.js';
import {walkChick} from '../src/asset-studio/shorebird-brood.js';
import {stepBarrierResident} from '../src/asset-studio/barrier-residents.js';

const here='gulf:0',guilds=['laughingGulls','royalTerns','wilsonsPlovers','oystercatchers'];
const nests=s=>s.sectorRecords.get(here).nurseries.filter(t=>t.plan.type==='nest');
const nest=(s,guild)=>nests(s).find(t=>t.parent.guild===guild);
function beach(day=153,old){
 const s=new CoastalFaunaSim(2187),land=new Wetland(2187,{dayOfYear:day,solarHour:12},null,1,initialRunup);
 s.nestCare=s.speciesCare=s.habitatTravel=true;
 s.ecology=new CoastalEcologySim({barrierWildlife:true});
 s.ecology.reset(2187,{dayOfYear:day,airTemperature:27});
 if(old)s.restorePopulation(JSON.parse(JSON.stringify(old.populationSnapshot())),land,s.ecology);
 else s.spawnSector(0,land);
 s.syncCalendar(land);
 return s;
}
const ground=(p,t,dx=0)=>Object.assign(p,{x:t.x+dx,z:t.z,y:t.y+p.height,energy:.85,satiation:.63,emerged:true,visibility:1,
 fear:0,carried:false,state:'standing',airborne:false});

test('one clutch, two distinct residents and the same watch after reload',()=>{
 const s=beach(142);
 assert.equal(nests(s).length,4);
 for(const t of nests(s)){
  const {parent:p,mate:m}=t;
  assert.ok(m&&m!==p&&s.agents.includes(m)&&m.brood===t&&p.brood===t);
  assert.notEqual(m.id,p.id);assert.notEqual(m.slot,p.slot);
  assert.deepEqual([m.sex,p.sex].sort(),['F','M']);
  assert.equal(t.remaining,t.plan.count);
  rotateCare(t,s.land.climate);
  m.billMeal=.031;
 }
 const restored=beach(142,s);
 for(const guild of guilds){
  const t=nest(s,guild),r=nest(restored,guild);
  assert.deepEqual(r.care,t.care);
  assert.equal(r.remaining,t.remaining);
  assert.equal(r.mate.billMeal,.031);
  assert.ok(r.mate.brood===r&&r.parent.brood===r&&r.children.every(c=>c.natalSite===r));
 }
});

test('plover female covers by day and male at night after he reaches the scrape',()=>{
 const s=beach(112),t=nest(s,'wilsonsPlovers');
 const male=ground(t.parent,t,4),female=ground(t.mate,t);
 assert.equal(male.sex,'M');
 rotateCare(t,{solarHour:12});
 assert.equal(t.care.watch,female.slot);
 rotateCare(t,{solarHour:21});
 assert.equal(t.care.watch,female.slot);assert.equal(t.care.relief,male.slot);
 const ctx={land:s.land,time:0,seaLevel:0};
 for(let i=0;i<260;i++){
  ctx.time+=.05;
  rotateCare(t,{solarHour:21});
  for(const a of [male,female])stepBarrierResident(a,.05,ctx,false);
 }
 assert.equal(t.care.watch,male.slot);assert.equal(t.care.relief,null);
 assert.equal(male.state,'incubating');assert.equal(male.tucked,true);
 assert.equal(female.tucked,false);
});

test('one bird in the hand can be relieved, a second one in the hand exposes the clutch',()=>{
 for(const day of [112,153]){
  const s=beach(day);
  for(const t of nests(s).filter(t=>t.phase==='eggs')){
   ground(t.parent,t);ground(t.mate,t,3);
   t.parent.carried=true;
   rotateCare(t,s.land.climate);
   assert.equal(t.care.watch,t.mate.slot);
   attendClutch(t,.75,s.ecology);assert.equal(t.exposureHours,.75);
   ground(t.mate,t);
   attendClutch(t,4,s.ecology);assert.equal(t.exposureHours,0);
   assert.equal(t.remaining,t.plan.count);
   t.mate.carried=true;rotateCare(t,s.land.climate);
   assert.equal(t.care.watch,null);
   attendClutch(t,3,s.ecology);assert.equal(t.remaining,0);
  }
 }
});

test('a lost adult leaves one survivor caring for the original eggs, including on reload',()=>{
 const s=beach(),t=nest(s,'royalTerns'),old=t.parent,other=t.mate;
 old.alive=false;s.agents=s.agents.filter(a=>a!==old);
 ground(other,t);rotateCare(t,s.land.climate);
 assert.ok(t.parent===other&&!t.mate);
 const r=nest(beach(153,s),'royalTerns');
 assert.equal(r.parent.slot,other.slot);
 assert.ok(!r.mate);assert.equal(r.remaining,1);
});

test('gulls and terns can hatch off camera and return with one shared brood per pair',()=>{
 const s=beach();
 archiveSector(s,here);
 s.sectorRecords.delete(here);s.loadedSectors.delete(here);
 s.agents=s.agents.filter(a=>a.sectorKey!==here);
 s.land.setClimate({...s.land.climate,dayOfYear:175});
 s.syncCalendar();
 for(const ledger of [s.ternFlocks,s.gullFlocks]){
  const r=ledger.get(here).residents;
  assert.equal(r.filter(a=>a.pouch?.care).length,2);
  assert.ok(r.some(a=>a.dependent));assert.doesNotThrow(()=>JSON.stringify(r));
 }
 s.spawnSector(0,s.land);s.syncCalendar();
 for(const guild of guilds.slice(0,2)){
  const t=nest(s,guild);
  assert.ok(t.mate?.brood===t&&t.parent.brood===t);
  assert.ok(t.children.length>0&&t.children.length<=t.plan.count);
  assert.ok(t.children.every(c=>c.natalSite===t));
 }
});

function ready(t,c){
 ground(t.parent,t);ground(t.mate,t,.05);
 Object.assign(c,{x:t.x,z:t.z,emerged:true,visibility:1,carried:false,hatchProgress:1,
  satiation:.2,bout:'resting',boutTime:3,fear:0,state:'resting'});
}
test('gull can regurgitate, tern needs a carried fish, plover chick picks up its own prey',()=>{
 const s=beach(175);
 for(const guild of guilds.slice(0,2)){
  const t=nest(s,guild),c=t.children[0];
  ready(t,c);
  const feed=()=>walkChick(c,.1,s.land,1,null,0,s.ecology);
  feed();
  if(guild==='laughingGulls'){
   assert.ok(c.satiation>.2&&t.parent.satiation<.63);
  }else{
   assert.equal(c.satiation,.2);
   t.mate.billMeal=.05;
   feed();assert.ok(c.satiation>.2&&t.mate.billMeal<.05);
   assert.ok(Math.abs((c.satiation-.2)*.38-(.05-t.mate.billMeal))<1e-9);
  }
 }
 const plovers=beach(142),t=nest(plovers,'wilsonsPlovers'),c=t.children[0];
 ready(t,c);c.bout='pecking';
 let caught;
 walkChick(c,.1,plovers.land,1,null,0,{transfer:source=>{caught=source;return 1;}});
 assert.equal(caught,'beachHoppers');assert.equal(t.parent.satiation,.63);assert.ok(c.satiation>.2);
});

test('royal tern chicks converge after leaving the scrape, without feeding from unrelated adults or crossing water',()=>{
 const s=beach(175),t=nest(s,'royalTerns'),c=t.children[0];
 ready(t,c);
 const other={...t,x:t.x+6,children:[],care:null};
 bindPair(other,{...t.parent,x:other.x},{...t.mate,x:other.x});
 const b={...c,natalSite:other,x:other.x};other.children=[b];
 const sites=[t,other],dry={height:()=>1};
 c.plumageAge=1;assert.equal(ternMeeting(c,sites,dry),undefined);
 c.plumageAge=5;
 assert.equal(ternMeeting(c,sites,{height:x=>x<t.x+1?1:-1}),undefined);
 const p=ternMeeting(c,sites,dry),q=ternMeeting(b,sites,dry);
 assert.ok(Math.abs(p.x-q.x)<.4&&p.x>t.x+2);
 other.mate.billMeal=.05;other.mate.x=c.x;
 c.boutTime=0;
 walkChick(c,.1,s.land,1,null,0,s.ecology,sites);
 assert.equal(c.state,'creche');assert.equal(c.satiation,.2);
 assert.equal(other.mate.billMeal,.05);
});

test('oystercatcher carries paid shellfish to a chick, withholds food on alarm',()=>{
 const s=beach(112),t=nest(s,'oystercatchers');
 // Isolate provisioning from the separate hatch-survival lottery.
 s.land.setClimate({...s.land.climate,dayOfYear:140});
 s.ecology=null;s.syncCalendar();
 const c=t.children[0];ready(t,c);
 const m=t.mate;
 const ctx={land:s.land,time:1,seaLevel:0,ecology:{foodAt:()=>1,transfer:()=>1}};
 Object.assign(m,{feedTimer:0,satiation:.3});
 let flew=false;
 for(let i=0;i<360&&!m.billMeal;i++){
  ctx.time+=.05;stepBarrierResident(m,.05,ctx,false);
  flew||=m.airborne;
 }
 assert.ok(flew);
 assert.ok(m.billMeal>0&&Math.abs(m.satiation+m.billMeal-.44)<1e-8);
 const cost=m.billMeal;
 for(let i=0;i<360&&(m.airborne||Math.hypot(m.x-c.x,m.z-c.z)>.1);i++){
  ctx.time+=.05;stepBarrierResident(m,.05,ctx,false);
 }
 assert.ok(!m.airborne&&Math.hypot(m.x-c.x,m.z-c.z)<.12);
 stepBarrierResident(m,.05,{...ctx,stimuli:{senseThreat:()=>({threat:.9,threatX:t.x+1,threatZ:t.z})}},false);
 walkChick(c,.1,s.land,ctx.time,null,0);
 assert.equal(c.state,'crouching');assert.equal(c.satiation,.2);
 ground(m,t);walkChick(c,.1,s.land,ctx.time+4,null,0);
 assert.ok(c.satiation>.2&&m.billMeal<cost);
});

test('both seabirds make actual landfall in a crosswind and a free mate returns after pickup',()=>{
 const s=beach();
 // Retain all four parents but no unrelated animals to flush or feed them.
 const sites=nests(s).filter(t=>t.phase==='eggs');
 s.agents=sites.flatMap(t=>[t.parent,t.mate]);
 for(const a of s.agents){a.energy=.84;a.satiation=.68;}
 const fly=()=>{for(let i=0;i<260;i++)s.step(.05,s.land,null,null,s.ecology);};
 const seated=t=>[t.parent,t.mate].find(a=>!a.carried&&!a.airborne&&a.state==='incubating'&&Math.hypot(a.x-t.x,a.z-t.z)<.12);
 fly();
 for(const t of sites){
  const a=seated(t);assert.ok(a,t.parent.guild+' failed to land');
  a.carried=true;
 }
 fly();
 for(const t of sites)assert.ok(seated(t),t.parent.guild+' failed to relieve');
});

test('plover sizes, spacing and distraction display follow a small ground-nesting bird',()=>{
 const s=beach(112),t=nest(s,'wilsonsPlovers'),a=ground(t.parent,t);
 const egg=t.clutch[0];
 assert.ok(Math.abs(Math.hypot(egg[3],egg[5])*2-.035)<1e-8);
 assert.ok(Math.abs(Math.hypot(egg[6],egg[8])*2-.025)<1e-8);
 assert.ok(Math.hypot(egg[0]-t.x,egg[2]-t.z)<.025);
 const ctx={land:s.land,time:1,seaLevel:0,stimuli:{senseThreat:()=>({threat:.8,threatX:t.x+2,threatZ:t.z})}};
 stepBarrierResident(a,.05,ctx,false);
 assert.ok(a.distraction>0&&!a.airborne&&Math.hypot(a.x-t.x,a.z-t.z)>0);
 const rows=collectFaunaEllipsoids({land:s.land,agents:[a],joinAnimals:true,shapedBeachBirds:true});
 assert.equal(rows.filter(r=>r.bird?.name==='arm').length,1);
 assert.ok(rows.every(r=>Number.isFinite(r.cx+r.cy+r.cz)));
 stepBarrierResident(a,.05,{...ctx,stimuli:null},false);
 assert.equal(a.distraction,0);
});

test('first flight precedes independence in terns and oystercatchers',async()=>{
 const {startEscape}=await import('../src/asset-studio/island-shore/release-response.js');
 for(const guild of ['royalTerns','oystercatchers']){
  const s=beach(112),t=nest(s,guild);
  s.ecology=null;
  s.land.setClimate({...s.land.climate,dayOfYear:t.start+t.plan.eggs+40});s.syncCalendar();
  const c=t.children[0];assert.ok(c&&!c.downy&&c.natalSite===t);
  startEscape(c,0);assert.ok(c.releaseAlarm.fly);
  delete c.releaseAlarm;ready(t,c);t.mate.billMeal=.05;
  walkChick(c,.1,s.land,1,null,0);
  assert.ok(c.satiation>.2&&t.mate.billMeal<.05);
 }
});

test('a single-adult checkpoint retains the actual birds and previously paid eggs',()=>{
 const legacy=new CoastalFaunaSim(2187),land=new Wetland(2187,{dayOfYear:153,solarHour:12},null,1,initialRunup);
 legacy.nestCare=legacy.habitatTravel=true;
 legacy.ecology=new CoastalEcologySim({barrierWildlife:true});legacy.ecology.reset(2187,{dayOfYear:153,airTemperature:27});
 legacy.spawnSector(0,land);legacy.syncCalendar();
 assert.ok(nests(legacy).every(n=>!n.care));
 const restored=beach(153,legacy);
 for(const t of nests(legacy)){
  const guild=t.parent.guild,r=nest(restored,guild);
  const adults=s=>s.agents.filter(a=>a.guild===guild&&!a.natalSite&&a.lifeStage==='adult').length;
  assert.ok(r.care);
  assert.equal(adults(restored),adults(legacy));
  assert.equal(r.remaining,t.remaining);
  if(adults(legacy)===1)assert.ok(!r.mate);
 }
});
