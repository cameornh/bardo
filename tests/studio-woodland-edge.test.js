import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {yaupon,hollyRates,recruitHolly,windfallSource,exposeFruit,berrySeason} from '../src/asset-studio/woodland-edge.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {stepMockingbirds,standSongbird} from '../src/asset-studio/mockingbird.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {tailSocket} from '../src/asset-studio/shorebird-motion.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {localStock,remainingLoss} from '../src/asset-studio/coastal-food.js';
import {insectMass,insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {searchScrub} from '../src/asset-studio/scrub-foraging.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {Wetland,REED_TILE,plantedCrowns} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';

const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
const library=exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true});
const assets=reedFamily(library,true);
const plots=new Map();
function crowns(x,z,bed=land){
 const key=x+'/'+z;
 if(!plots.has(key))plots.set(key,plantedCrowns(bed,x,z,assets,[]));
 return plots.get(key);
}
function eco(){
 const ecology=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 ecology.reset(seed,land.climate);
 return ecology;
}
const key='gulf:0',kind='sand-field-cricket',species='northern-mockingbird';
const ecology=eco();
const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,marshAssets:assets,marshCrowns:crowns});
sim.spawnSector(0,land,'gulf');
const rec=sim.sectorRecords.get(key),firstBird=()=>rec.mockingbirds.find(a=>a.present);
const json=x=>JSON.parse(JSON.stringify(x));
const close=(v,w=0,t=1e-10)=>assert.ok(Math.abs(v-w)<t,v+' vs '+w);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const sd=v=>{const m=mean(v);return Math.sqrt(mean(v.map(x=>(x-m)**2)));};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('evergreen shoots, spring bloom and winter fruit agree with the worker and existing stands',()=>{
 const id=yaupon.id,versions=assets.filter(a=>a?.speciesId===id);
 assert.equal(versions.length,3);
 const palette=new Map(library.materials.map(m=>[m.id,m]));
 for(const asset of versions){
  assert.ok(instancedReed(asset));
  const marks=asset.parts.flatMap(p=>{
   const m=seasonalMarks(id,p);
   assert.ok(m.every(q=>supportedMark(p,q,palette)));
   return m;
  });
  const has=organ=>marks.some(m=>m.id.startsWith(organ+'-'));
  assert.ok(has('leaf'));
  assert.equal(has('bloom'),!asset.id.endsWith('-young'));
  assert.equal(has('fruit'),asset.id==='example-'+id);
 }
 const raw=rec.windfalls[0];
 const tx=Math.floor(raw.x/REED_TILE),tz=Math.floor(raw.z/REED_TILE);
 const all=crowns(tx,tz),plant=all.find(p=>p.id===raw.tree);
 assert.equal(plant.sex,'F');
 assert.ok(plant.adult&&plant.pollen>0);
 assert.deepEqual(all.filter(p=>p.speciesId!==id),plantedCrowns(land,tx,tz,assets.map(a=>a?.speciesId===id?null:a),[]));
 const ctx={land,plantAssets:assets,seaLevel:0};
 const view=assets.map((a,i)=>i===plant.variant?{screen:structuredClone(plantScreen(a))}:null);
 const point=flowerPoint(ctx,plant,100);
 assert.ok(point?.y>plant.y);
 assert.deepEqual(point,flowerPoint({...ctx,plantAssets:view},plant,100));
 assert.equal(flowerPoint(ctx,plant,315),null);
 assert.equal(growthOnDay(plantWindow(id,'fruit-green-0'),190),1);
 assert.deepEqual([15,100,190,318].map(day=>berrySeason(day)),[1,0,0,1]);
});

const soil={depthToWater:.8,elevation:1.5,salinity:.07,saltSpray:.16,moisture:.18,slope:.03,
 organicMatter:.47,shoreDistance:90,duneCover:.83,sandMobility:.12,rosemaryInhibition:0,slopeX:0,slopeZ:0,windExposure:.5,windDirX:1,windDirZ:0};
test('root ages and occupancy match repeated renewal in sheltered and exposed plots',t=>{
 const rng=randomSequence(701);
 for(const saltSpray of [.16,.49]){
  const e={...soil,saltSpray};
  const {arrival,loss}=hollyRates(e),out=[],control=[];
  const bed={seed,shoreDistance:()=>90,environment:()=>e};
  recruitHolly(bed,0,0,540,out,[0,1,2]);
  // Alternate exponentially distributed empty and occupied spans
  // through 200 years, independently of the initializer.
  for(let i=0;i<10000;i++){
   let t=0;
   while((t-=Math.log1p(-rng())/arrival)<200){
    const end=t-Math.log1p(-rng())/loss;
    if(end>=200){control.push(200-t);break;}
    t=end;
   }
  }
  const ages=out.map(p=>p.age);
  t.diagnostic(JSON.stringify({saltSpray,initial:[ages.length,mean(ages),sd(ages)],advanced:[control.length,mean(control),sd(control)]}));
  close(ages.length/10000,control.length/10000,.023);
  close(mean(ages)*loss,mean(control)*loss,.1);
  close(sd(ages)*loss,sd(control)*loss,.12);
 }
 for(const change of [{depthToWater:-.1},{salinity:.72},{sandMobility:.8},{duneCover:0}])
  close(hollyRates({...soil,...change}).arrival);
});

test('pollen and fruit set follow mature males across tile boundaries',()=>{
 const bed={seed,shoreDistance:()=>90,environment:()=>soil};
 function stand(width,n){
  const out=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)recruitHolly(bed,i,j,width,out,[0,1,2]);
  return out.sort((a,b)=>a.id.localeCompare(b.id));
 }
 const trees=stand(18,8);
 assert.deepEqual(trees,stand(144,1));
 let across=0;
 for(const p of trees){
  assert.equal(p.variant,!p.adult?2:p.pollen>0?0:1);
  if(p.sex==='M'||!p.adult){assert.equal(windfallSource(p,1),undefined);continue;}
  if(Math.min(p.x,p.z,144-p.x,144-p.z)<15)continue;
  const donors=trees.filter(q=>q.adult&&q.sex==='M'&&Math.hypot(q.x-p.x,q.z-p.z)<15);
  close(p.pollen,donors.reduce((sum,q)=>sum+q.size**2*(1-Math.hypot(q.x-p.x,q.z-p.z)/15)**2,0));
  const tile=v=>Math.floor(v/18);
  if(donors.length&&!donors.some(q=>tile(q.x)===tile(p.x)&&tile(q.z)===tile(p.z)))across++;
 }
 assert.ok(across>0);
 const field={land:{height:()=>1,climate:{dayOfYear:318}},bioHours:0,seaLevel:0};
 const plot=()=>windfallSource({x:0,z:0,id:'tree',pollen:1,size:1},31);
 const site=plot();
 site.offset=.2;
 const fruit=exposeFruit(site,field);
 assert.ok(fruit&&fruit.fell<0);
 const copy=()=>({...plot(),offset:.2});
 assert.deepEqual(exposeFruit(copy(),field),fruit);
 assert.equal(exposeFruit(copy(),{...field,seaLevel:2}),undefined);
 const cuts=new Map([['tree',{records:[0,1,2].map(i=>({part:{id:'stem-'+i},sawn:true}))}]]);
 assert.equal(exposeFruit(copy(),{...field,marshStand:{active:cuts}}),undefined);
 field.land.climate.dayOfYear=155;
 assert.equal(exposeFruit(copy(),field),undefined);
});

function trial(){
 const a=structuredClone(firstBird());
 const bed={height:()=>0,climate:{...land.climate}};
 const prey={kind,adult:true,foodSector:key,present:true,id:'caller',x:.26,y:.005,z:.145,voice:1};
 Object.assign(a,{x:0,z:0,homeX:0,homeZ:0,yaw:0,bed:0,bedY:0,vx:0,vy:0,vz:0,
  branch:null,headYaw:0,airborne:false,gazeWeight:0,attention:null});
 const field={land:bed,ecology:eco(),time:0,seaLevel:-1,bioHours:0,windSpeed:1,sector:{callSites:[prey]}};
 standSongbird(a,bed);
 function run(frames,visitors=[a]){
  for(let i=0;i<frames;i++){
   field.time+=1/60;
   field.bioHours=field.time*ecologyHoursPerSecond;
   const prev={...a};
   stepMockingbirds(visitors,1/60,field);
   assert.ok(dist(a,prev)<.07&&Math.cos(a.yaw-prev.yaw)>.96);
  }
 }
 return {a,field,prey,run};
}

test('a ground strike needs a visible target, a turn, planted stance and bill contact',()=>{
 const {a,field,prey,run}=trial();
 const e=field.ecology;
 const stock=stage=>localStock(e,kind+'.'+stage,key);
 const adults=stock('adults'),young=stock('nymphs');
 run(6);
 assert.equal(a.attention.id,prey.id);
 assert.ok(a.gazeYaw>0&&a.yaw>0&&a.bipedRig.supportCount>0);
 close(adults,stock('adults'));
 for(let i=0;i<90&&prey.present;i++)run(1);
 const {tip,radius}=billLandmarks(a);
 assert.ok(!prey.present&&a.intake>0);
 assert.ok(a.bipedRig.neckPitch>.55&&dist(tip,prey)<=radius+.5*dimensions(prey).w);
 const meal=a.intake;
 run(28);
 assert.ok(a.speed<.03&&a.bipedRig.supportCount===2);
 close(a.intake,meal);
 close(adults-stock('adults'),.012);
 close(young,stock('nymphs'));
 const loss=(stage,hunter)=>remainingLoss(structuredClone(e),kind+'.'+stage,key,.25,.1,insectMass[stage],hunter);
 close(loss('adults','songbird'),.088);
 close(loss('nymphs','songbird'),.1);
 close(loss('adults','anole'),.1);
 close(insectTransferError(e,kind));
 e.step(2,land.climate);
 for(const id of [kind,'seaside-grasshopper']){
  const {observed,background}=e.insectBudgets[id].audit.songbirdDepartures;
  assert.ok(background.nymphs>0);
  close(observed.adults,id===kind?meal:0);
  close(insectTransferError(e,id));
 }
 for(const block of ['dark','hidden','carried']){
  const b=trial();
  if(block==='dark')b.field.land.climate.solarHour=0;
  else b.prey[block]=1;
  b.run(70);
  assert.ok(b.prey.present&&!b.a.intake);
 }
});

test('two birds share one windfall and cannot consume it again after a save',()=>{
 const {a,field,prey,run}=trial(),b=structuredClone(a);
 b.id='visitor';
 field.land.climate.dayOfYear=305;
 const fruit={id:'fruit',x:.26,z:.145,radius:.0035,fell:-1,until:2};
 field.sector.windfalls=[{x:0,z:0,seed:1,size:1,cycle:0,interval:6,offset:.22,fruit}];
 run(2,[a,b]);
 assert.equal(a.attention.id,'fruit');
 assert.equal(b.attention.id,'fruit');
 prey.present=false;
 run(70,[a,b]);
 assert.ok(fruit.eaten&&!fruit.exposed);
 close((a.fruitKg??0)+(b.fruitKg??0),4*Math.PI/3*790*fruit.radius**3);
 const saved=json(field.sector.windfalls[0]);
 assert.equal(exposeFruit(saved,field),undefined);
 assert.deepEqual(saved,field.sector.windfalls[0]);
});

test('flight produces displacement, a trailing tail and a supported landing',()=>{
 const {a,prey,run}=trial();
 prey.present=false;
 a.homeX=5;
 run(68);
 const rig=a.bipedRig,s=rig.motion;
 assert.ok(a.airborne&&a.x>1&&a.y>.32&&s.lift>0&&rig.spread>.9);
 const nodes=s.tail.nodes;
 assert.equal(nodes.length,4);
 let previous=tailSocket(a,a.len).root;
 for(const q of nodes){
  close(dist(q,previous),a.len*.45/4,.002);
  previous=q;
 }
 assert.ok(nodes[3].x<a.x-.5*a.len);
 run(155);
 assert.ok(!a.airborne&&a.x>4&&a.y<.09&&rig.spread<.08);
 assert.ok(rig.supportCount>0);
 const h=a.y;
 // Remove the substrate under the feet.
 const dropped=trial();
 dropped.prey.present=false;
 dropped.field.land.height=()=>-1;
 dropped.run(12);
 assert.ok(dropped.a.y<h-.04&&dropped.a.airborne);
});

test('independent arrivals agree with repeated turnover in speed and distance from cover',t=>{
 const rng=randomSequence(904);
 const sites=Array.from({length:48},(_,i)=>({site:'plot/'+i,kind:species,seed:rng()*4294967296>>>0,
  homeX:0,homeZ:0,offset:rng(),interval:.8+.92*rng()}));
 const direct=structuredClone(sites);
 const field={land:{height:()=>0,climate:land.climate},ecology:eco(),seaLevel:-1,windSpeed:3};
 for(let i=0;i<=24*26;i++){
  field.time=i/24;field.bioHours=field.time*ecologyHoursPerSecond;
  stepMockingbirds(sites,i?1/24:0,field);
 }
 stepMockingbirds(direct,0,field);
 assert.deepEqual(direct.map(a=>a.id),sites.map(a=>a.id));
 const live=sites.filter(a=>a.present),fresh=direct.filter(a=>a.present);
 assert.ok(live.length>21);
 assert.deepEqual(fresh.map(a=>a.len),live.map(a=>a.len));
 for(const measure of [a=>a.speed,a=>Math.hypot(a.x,a.z)]){
  const initial=fresh.map(measure),later=live.map(measure);
  t.diagnostic(JSON.stringify({count:later.length,initial:[mean(initial),sd(initial)],advanced:[mean(later),sd(later)]}));
  assert.ok(sd(later)>.03);
  close(mean(initial),mean(later),.035);
  close(sd(initial),sd(later),.035);
 }
 const searches=list=>list.filter(a=>a.state==='searching').length;
 assert.ok(searches(live)>0&&searches(live)<live.length);
 assert.equal(searches(live),searches(fresh));
 field.ecology.succession.background={scrub:0,foredune:0};
 field.bioHours+=4;
 stepMockingbirds(sites,0,field);
 assert.equal(sites.filter(a=>a.present).length,0);
});

test('winter fruit reduces the background insect demand at fixed temperature and light',()=>{
 function hunt(day,daylight=1){
  const stock=structuredClone(ecology);
  const forcing={season:{day},daylight,airTemperature:24,windSpeed:3};
  searchScrub(stock,kind,key,2,1,forcing,1,1,1);
  return stock.insectBudgets[kind].audit.songbirdDepartures?.background.adults??0;
 }
 const summer=hunt(180),winter=hunt(320);
 assert.ok(winter>0&&winter<summer);
 close(hunt(180,0));
});

test('a branch can support the bird until the wood is broken',()=>{
 const a=structuredClone(firstBird()),control=structuredClone(a);
 const h=a.y,p=a.branch;
 assert.ok(p&&h-land.height(a.x,a.z)>.25);
 const cuts=new Map([[p.id,{saved:new Map([[p.part,{sawn:true}]])}]]);
 const field={land,ecology,time:0,bioHours:0,seaLevel:0,plantAssets:assets};
 for(let i=1;i<=15;i++){
  field.time=i/60;
  stepMockingbirds([control],1/60,field);
  stepMockingbirds([a],1/60,{...field,marshStand:{parked:cuts}});
 }
 assert.ok(Math.abs(control.y-h)<.03&&control.bipedRig.supportCount>0);
 assert.ok(a.airborne&&a.y<control.y-.05&&a.bipedRig.supportCount===0);
});

test('camera detail and sector travel preserve one body, gaze, wings and tail',()=>{
 const a=firstBird();
 const camera=smallWildlifeView(sim,land,species,new Vector3(a.x,a.y,a.z));
 assert.equal(camera.subject.id,a.id);
 const before=json(rec.mockingbirds);
 const count=position=>{
  const subset={sectorRecords:new Map([[key,{mockingbirds:[a]}]]),land,agents:[]};
  const rows=collectFaunaEllipsoids(subset,position,68,[],null,null,1,820);
  assert.ok(rows.every(r=>Number.isFinite(r.cx+r.cy+r.cz)&&r.materialId));
  return rows.length;
 };
 const near=count(new Vector3(...camera.position)),far=count(new Vector3(a.x,a.y+8,a.z));
 assert.ok(near>far&&far>=16);
 assert.deepEqual(json(rec.mockingbirds),before);
 const saved={hour:sim.bioHours,mockingbirds:json(rec.mockingbirds)};
 archiveSites(saved,land,0,sim.time);
 const old=json(saved);
 function revisit(seconds){
  const time=sim.time+seconds;
  const sites=returnSites({...sim,time},land,key,saved,'mockingbirds',0);
  stepMockingbirds(sites,0,{land,ecology,time,bioHours:sim.bioHours,seaLevel:0,plantAssets:assets});
  return json(sites);
 }
 assert.deepEqual(revisit(0),before);
 const advanced=revisit(1);
 assert.deepEqual(advanced,revisit(1));
 assert.deepEqual(advanced.map(a=>a.id),before.map(a=>a.id));
 assert.deepEqual(json(saved),old);
});

test('moving a bird across a sector boundary leaves its source vacant and preserves flight on restore',()=>{
 sim.spawnSector(1,land,'gulf');
 const a=firstBird();
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.001),1);
 const [x,z]=worldAtShore(land,87,72),height=land.height(x,z);
 fauna.moveGrab(new Vector3(x,height+.24,z));
 assert.ok(a.carried);
 fauna.endGrab();
 const destination=()=>sim.sectorRecords.get('gulf:1').mockingbirds.find(p=>p.id===a.id);
 assert.equal(destination(),a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried&&a.y>height+.14);
 assert.ok(!rec.mockingbirds.some(p=>p.id===a.id));
 const saved=json(a),fruit=json(rec.windfalls);
 sim.restorePopulation(json(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(json(destination()),saved);
 assert.deepEqual(json(sim.sectorRecords.get(key).windfalls),fruit);
 const q=destination();
 for(let i=1;i<=55;i++)stepMockingbirds([q],1/60,{land,ecology,time:i/60,bioHours:0,seaLevel:0,plantAssets:assets});
 assert.ok(q.airborne&&q.bipedRig.spread>.9&&Math.hypot(q.x-x,q.z-z)>.08);
});

test('worker and local decisions agree on the complete bird pose and available fruit',()=>{
 const ecology=eco();
 const local=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,marshAssets:assets,marshCrowns:crowns});
 local.spawnSector(0,land,'gulf');
 assert.ok(local.sectorRecords.get(key).windfalls.length);
 const state=structuredClone(new WildlifeState().encode({sim:local,eco:ecology}));
 const props=structuredClone(habitatPlanting({land,props:{},fauna:{sim:local}}));
 const world=new DecisionWorld({seed,props,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,
  wind:{speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading},
  climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<3;i++){
  ecology.advanceRealSeconds(input.dt,input.climate,input.wind);
  local.stimuli.setPlayer(null,input.dt);
  local.step(input.dt,land,input.wind,null,ecology,{stand:{},islandClock:{}});
  world.step(input);
  const actual=world.root.sim.sectorRecords.get(key),expected=local.sectorRecords.get(key);
  assert.deepEqual(json(actual.mockingbirds),json(expected.mockingbirds));
  assert.deepEqual(json(actual.windfalls),json(expected.windfalls));
 }
});

test('a new winter survey remembers windfalls taken by an earlier visitor',t=>{
 const rng=randomSequence(1381);
 const home=Array.from({length:30},(_,i)=>({site:'plot/'+i,kind:species,seed:rng()*4294967296>>>0,
  homeX:i*8,homeZ:0,offset:rng(),interval:.8+.92*rng()}));
 // All berries fell 0.6 h ago. Some plots have changed occupant since.
 const sources=home.map(({site,homeX})=>({tree:site,x:homeX,z:0,seed:1,size:1,cycle:0,interval:3,offset:.2,
  fruit:{id:site+'/drop',x:homeX+.45,z:.05,radius:.0036,fell:-.6,until:.45}}));
 const fresh=structuredClone(home),copy=structuredClone(sources);
 const field={land:{height:()=>0,climate:{...land.climate,dayOfYear:334}},ecology:eco(),seaLevel:-1,
  windSpeed:2,sector:{windfalls:sources}};
 for(let i=-180;i<=0;i++){
  field.time=i/24;field.bioHours=field.time*ecologyHoursPerSecond;
  stepMockingbirds(home,i===-180?0:1/24,field);
 }
 field.sector.windfalls=copy;
 stepMockingbirds(fresh,0,field);
 const count=(sites,plots)=>plots.filter((p,i)=>p.fruit.eaten&&!sites[i].fruitKg).length;
 const consumed=plots=>plots.filter(p=>p.fruit.eaten).length;
 t.diagnostic(JSON.stringify({past:[count(home,sources),count(fresh,copy)],eaten:[consumed(sources),consumed(copy)]}));

 assert.ok(count(home,sources)>0&&consumed(sources)<sources.length);
 assert.deepEqual(copy.map(p=>p.fruit.eaten),sources.map(p=>p.fruit.eaten));
 assert.equal(count(fresh,copy),count(home,sources));
});
