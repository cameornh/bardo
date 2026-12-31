import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {woodyGoldenrod,chrysomaRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {flowering,scrubFlowering,waspVisit,nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {blueberryBeeSites} from '../src/asset-studio/blueberry-bee.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {localStock,changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {wrackPrey,advanceWrackHunt} from '../src/asset-studio/wrack-hunt.js';
import {surveySite} from '../src/asset-studio/wildlife-presence.js';
import {stepEarwigs} from '../src/asset-studio/beach-earwig.js';
import {roveFit,stepRoves,drawRoves} from '../src/asset-studio/rove-beetle.js';
import {rovePose} from '../src/asset-studio/rove-form.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';

const seed=2187,key='gulf:4',id=woodyGoldenrod.id,young='kelpFlies.young';
const soil={elevation:1,waterTable:.05,slope:.05,organicMatter:.16,rosemaryInhibition:0,burial:0,
 sandMobility:.19,saltSpray:.08,salinity:.08,duneCover:.85,moisture:.11};
const copy=x=>JSON.parse(JSON.stringify(x));
const near=(x,y=0,e=1e-10)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const spread=a=>Math.sqrt(mean(a.map(x=>x*x))-mean(a)**2);
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:200,solarHour:0};
const live=a=>a.present&&a.alive!==false;

function ecology(c){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,c);
 return e;
}

test('dry openings recover the age distribution, occupation and growth of an old stand',t=>{
 for(const change of [{salinity:.6},{burial:.15},{saltSpray:.8},{organicMatter:.73},
  {waterTable:.95},{rosemaryInhibition:1},{duneCover:0},{sandMobility:.8}])
  near(chrysomaRates({...soil,...change},0).arrival);
 const rng=randomSequence(717),n=10000;
 for(const saltSpray of [.13,.51]){
  const sand={...soil,saltSpray},land={environment:()=>sand,shoreDistance:()=>86,climate:{}};
  const {arrival,loss}=chrysomaRates(sand,0),roots=[],ages=[];
  for(let i=0;i<n/20;i++)recruitStolons(land,i,0,1000,roots,0,rng,woodyGoldenrod);
  // Start each independent microsite empty and run 100 years of
  // alternating waiting times. Widely spaced sites isolate crowding.
  for(let i=0;i<n;i++){
   let time=0;
   while((time-=Math.log1p(-rng())/arrival)<100){
    const born=time;
    if((time-=Math.log1p(-rng())/loss)>100)ages.push(100-born);
   }
  }
  const moments=a=>[a.length/n,mean(a),spread(a)];
  const now=moments(roots.map(p=>p.years)),run=moments(ages);
  t.diagnostic(JSON.stringify({saltSpray,now,run}));
  now.forEach((x,i)=>near(x,run[i],[.024,.31,.43][i]));
  const size=roots.sort((p,q)=>p.years-q.years).map(p=>p.size);
  assert.ok(size[0]<size.at(-1)*.4&&size.every((s,i)=>!i||s>=size[i-1]));
 }
});

test('a wild woody goldenrod flowers above evergreen shoots, with the same contacts in the worker',()=>{
 const scene=exampleWorlds.find(w=>w.id==='wetland');
 const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
 validateLibrary(copy(lib));
 assert.ok(!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===id));
 const plant=assets.find(p=>p.speciesId===id),palette=new Map(lib.materials.map(m=>[m.id,m]));
 assert.ok(instancedReed(plant)&&assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 for(const shoot of plant.parts.slice(1)){
  const marks=seasonalMarks(id,shoot);
  assert.ok(marks.every(m=>supportedMark(shoot,m,palette)));
  assert.equal(marks.filter(m=>m.id.startsWith('bloom-disc-')).length,9);
  const fruit=marks.find(m=>m.id.startsWith('fruit-'));
  assert.deepEqual(fruit.root,shoot.marks[fruit.seasonHinge].root);
  for(const [mark,expected] of [['leaf-0',[1,1,1]],['bloom-disc-0',[0,1,0]],[fruit.id,[0,0,1]]])
   assert.deepEqual([78,310,358].map(d=>growthOnDay(plantWindow(id,mark),d)),expected);
 }
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(assets,land.transectViewpoints().scrub.target,id).target;
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),roots=land.crowns(i,j,assets);
 assert.deepEqual(roots.filter(p=>p.speciesId!==id),land.crowns(i,j,assets.map(a=>a===plant?null:a)));
 const shrub=roots.find(p=>p.speciesId===id);
 assert.ok(chrysomaRates(land.environment(shrub.x,shrub.z),0).fit>0);
 const ctx={land,plantAssets:assets,seaLevel:0},q=flowerPoint(ctx,shrub,310);
 assert.ok(q.y>shrub.y&&q.r>0&&!flowerPoint(ctx,shrub,78));
 const screen=copy(plantScreen(plant));
 assert.deepEqual(flowerPoint({...ctx,plantAssets:[{screen}]},{...shrub,variant:0},310),q);
 const dormant=Array.from({length:24},(_,k)=>({...shrub,id:'late/'+k,x:.4+k*.05,z:1}));
 const patch=[...dormant,{...shrub,id:'spring',speciesId:'dune-blueberry',x:2,z:1}];
 const sites=blueberryBeeSites({land:{environment:()=>soil,height:()=>1},seaLevel:0,
  plantSites:(i,j)=>!i&&!j?patch:[]},()=>[.1,1],12,key,randomSequence(67));
 assert.ok(sites.every(s=>s.forage.flowers.some(p=>p.id==='spring')));
});

test('autumn shrub nectar requires open ground and draws on the same local sugar supply',()=>{
 const open=flowering(310,true),edge={pioneer:0,foredune:0,scrub:.22};
 assert.ok(scrubFlowering(open,edge)>0);
 near(scrubFlowering(open,{...edge,foredune:.8}));
 near(scrubFlowering(open,{...edge,scrub:0}));
 near(scrubFlowering(flowering(310,false),edge));
 near(scrubFlowering(flowering(203,true),edge));
 const e=ecology({...climate,dayOfYear:310,solarHour:12});
 e.succession.patches[key]={...e.succession.background,...edge};
 const stock=()=>localStock(e,'dune.nectar',key),before=stock();
 const predicted=waspVisit(e,key,310,1,true);
 near(stock(),before);
 assert.ok(predicted>0);
 near(waspVisit(e,key,310,1),predicted);
 near((before-stock())*nectarMass/PATCH_COUNT,predicted);
 e.succession.patches[key].scrub=0;
 near(waspVisit(e,key,310,1));
});

function night(){
 const land=new Wetland(seed,climate,null,1,initialRunup),e=ecology(land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:e,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(4,land,'gulf');
 const sector=sim.sectorRecords.get(key);
 return {land,ecology:e,sim,sites:sector.roveBeetles,earwigs:sector.earwigs,time:0,bioHours:0,seaLevel:0};
}
function tick(sites,ctx,t,dt=1/30){
 stepRoves(sites,dt,{...ctx,time:t,bioHours:t*ecologyHoursPerSecond});
}

test('a damp, exposed edge with young flies supports two hunters and only one debit',t=>{
 const ctx=night(),{sim,land,ecology:e,sites,earwigs}=ctx;
 const active=sites.filter(live),a=active.find(p=>p.feeding);
 assert.ok(a&&a.size>=.0055&&a.size<=.0077&&a.attention.id===a.forage.edge.id);
 const camera=smallWildlifeView(sim,land,'rove-beetle',a);
 assert.equal(camera.subject,a);
 assert.ok(Math.hypot(...camera.position.map((v,i)=>v-camera.target[i]))-a.size>.03);
 assert.equal(new Set(sites.map(r=>r.id)).size,sites.length);
 const survey=changes=>{
  const rows=sites.map(surveySite);
  tick(rows,{...ctx,...changes},0,0);
  return rows.filter(live);
 };
 assert.deepEqual(survey({}).map(p=>p.id),active.map(p=>p.id));
 assert.ok(roveFit(.38,.36)>roveFit(.38,.14));
 near(roveFit(0,.28)+roveFit(1,.28)+roveFit(.4,.87));
 near(survey({seaLevel:2}).length);
 near(survey({land:{height:()=>1,environment:()=>({moisture:.04}),climate}}).length);
 near(survey({land:new Wetland(seed,{...climate,solarHour:12},null,1,initialRunup)}).length);
 const before=copy(e.snapshot()),stock=()=>localStock(e,young,key);
 const initial=stock(),other=localStock(e,young,'gulf:5'),adult=localStock(e,'kelpFlies',key);
 const b=e.flierBudgets.kelpFlies,start=b.young;
 assert.ok(wrackPrey(e,key)>0&&earwigs.some(p=>live(p)&&p.feeding));
 near(b.wrackHunt?.observed??0);
 tick(sites,ctx,1/30);
 const paid=b.wrackHunt.observed;
 assert.ok(paid>0);
 near(initial-stock(),paid*PATCH_COUNT);
 near(start-b.young,paid);
 e.restore(copy(e.snapshot()));
 stepEarwigs(earwigs,1/30,ctx);
 near(e.flierBudgets.kelpFlies.wrackHunt.observed,paid);
 near(initial-stock(),paid*PATCH_COUNT);
 near(localStock(e,young,'gulf:5'),other);
 near(localStock(e,'kelpFlies',key),adult);
 near(e.flierBalance('kelpFlies'));
 advanceWrackHunt(e,.1,0);
 const observed=e.flierBudgets.kelpFlies.young;
 e.restore(copy(before));
 advanceWrackHunt(e,.1,0);
 near(e.flierBudgets.kelpFlies.young,observed,paid*.01);
 changeFood(e,young,key,-1);
 near(survey({}).length);
 e.restore(before);
 e.burnWrack(key,undefined,1);
 near(survey({}).length);
 tick(sites,ctx,.05);
 assert.ok(sites.every(p=>!p.feeding));
 t.diagnostic(JSON.stringify({active:active.length,paid}));
});

test('roves turn and brace to feed, with a flexible abdomen and a single pose across views',()=>{
 const ctx=night(),a=ctx.sites.find(p=>live(p)&&p.feeding);
 const saved=copy(a),nearby=[],far=[];
 drawRoves([a],a,9,nearby,pushSegment);
 drawRoves([a],{x:a.x+4,y:a.y,z:a.z},9,far,pushSegment);
 assert.ok(nearby.length>far.length&&far.length>0);
 assert.equal(envelope(a,dimensions(a)).length,nearby.length);
 assert.ok(nearby.every(r=>r.micro&&Number.isFinite(r.cx+r.cy+r.cz)));
 assert.deepEqual(copy(a),saved);
 const {yaw,x,z}=a,field={...ctx,elapsedHours:0};
 a.x-=.017*Math.cos(yaw);a.z-=.017*Math.sin(yaw);
 a.yaw+=1.23;a.stride=null;
 let bend=0,braced=0;
 for(let i=1;i<=180;i++){
  const last=a.yaw;
  stepRoves([a],1/60,{...field,time:i/60});
  assert.ok(Math.abs(Math.sin(a.yaw-last))<.26);
  const {jaw,turn}=rovePose(a,a.size);
  assert.ok(jaw.every(Number.isFinite));
  bend=Math.max(bend,Math.abs(turn));
  if(a.stride.contacts>0)braced++;
  if(i===1)assert.ok(!a.feeding);
 }
 assert.ok(braced>130&&bend>.035);
 assert.ok(Math.hypot(a.x-x,a.z-z)<.006&&a.feeding===young);
 assert.equal(a.stride.feet.length,6);
 assert.equal(a.stride.tail.nodes.length,7);
 const y=a.y;
 stepRoves([a],1/60,{...field,land:{climate,height:()=>-1},time:3.02});
 assert.ok(a.y<y&&!a.stride.contacts&&!a.feeding);
});

test('mid-visit arrivals match running motor histories across the first live step',t=>{
 const {sites,ecology}=night(),rng=randomSequence(1308);
 const land={height:()=>1,environment:()=>({moisture:.32}),climate};
 const field={land,ecology,seaLevel:0,elapsedHours:0},row=surveySite(sites.find(live));
 const fresh=Array.from({length:144},(_,i)=>({...row,site:'visit/'+i,offset:rng(),seed:rng()*4294967296>>>0,
  interval:.25+.19*rng()}));
 const running=structuredClone(fresh);
 tick(running,field,-10,0);
 for(let i=1;i<=300;i++)tick(running,field,(i-300)/30);
 tick(fresh,field,0,0);
 const measures=rows=>{
  const active=rows.filter(live);
  const d=active.map(p=>Math.hypot(p.x-p.homeX,p.z-p.homeZ)/p.size);
  const avg=mean(d);
  return [active.length,avg,spread(d),mean(active.map(a=>a.stride.contacts)),mean(active.map(a=>+!!a.feeding)),
   mean(active.map((p,i)=>(d[i]-avg)*p.offset))];
 };
 for(const dt of [0,1/30]){
  if(dt){tick(fresh,field,dt);tick(running,field,dt);}
  assert.deepEqual(fresh.filter(live).map(a=>a.id),running.filter(live).map(a=>a.id));
  const now=measures(fresh),control=measures(running);
  t.diagnostic(JSON.stringify({dt,now,control}));
  assert.ok(now[0]>10&&now[4]>0&&now[4]<1);
  now.forEach((v,i)=>near(v,control[i],[1,.09,.12,.72,.075,.046][i]));
 }
 near(ecology.flierBudgets.kelpFlies.wrackHunt?.observed??0);
});

test('a beetle carried across sectors keeps its individual motion and alarm after restore and travel',()=>{
 const {sim,land,ecology,sites}=night(),other='gulf:5';
 sim.spawnSector(5,land,'gulf');
 const a=sites.find(live),slot=sites.indexOf(a);
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const tip=a.stride.tail.nodes.at(-2);
 assert.equal(hand.beginGrab(new Vector3(tip.x,tip.y,tip.z),.0002),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,21,256),y=land.height(x,z)+.06;
 hand.moveGrab(new Vector3(x,y,z),new Vector3(.02,.01,.01));
 assert.ok(Math.abs(a.y-y)<a.size);
 hand.endGrab();
 const destination=()=>sim.sectorRecords.get(other).roveBeetles;
 assert.equal(destination().at(-1),a);
 assert.ok(!sites[slot].present&&a.releaseAlarm&&a.handMemory&&a.stride.feet.every(f=>!f.plant));
 const original=copy(a);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
 const b=destination().at(-1);
 assert.deepEqual(copy(b),original);
 const ctx={land,ecology,seaLevel:0};
 for(let i=1;i<=26;i++){
  tick([b],ctx,i/60,1/60);tick([original],ctx,i/60,1/60);
  if(i===1)assert.ok(!b.stride.contacts&&b.state==='evading');
 }
 assert.deepEqual(copy(b),original);
 assert.ok(b.y<y&&b.stride.contacts>0&&b.foodSector===other);
 const saved={hour:0,roveBeetles:[copy(b)]};
 archiveSites(saved,land,0,0);
 const revisit=t=>{
  const rows=returnSites({...sim,time:t},land,other,saved,'roveBeetles',0);
  tick(rows,ctx,t,0);
  return copy(rows);
 };
 assert.deepEqual(revisit(0),[copy(b)]);
 const back=revisit(.15);
 assert.equal(back[0].id,a.id);
 assert.deepEqual(back,revisit(.15));
 assert.ok(Math.hypot(back[0].x-b.x,back[0].z-b.z)>0);
 assert.equal([...sim.sectorRecords.values()].flatMap(r=>r.roveBeetles??[]).filter(p=>p.id===a.id).length,1);
});

test('worker and local steps agree on rove beetle contacts, attention and shared prey',()=>{
 const {sim,ecology:eco,land}=night();
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const worker=new DecisionWorld({seed,climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:climate.prevailingWindSpeed,
  heading:climate.prevailingWindHeading},climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const pose=s=>s.sectorRecords.get(key).roveBeetles.filter(live).map(a=>[
  a.id,a.x,a.y,a.z,a.yaw,a.feeding,a.attention?.id,a.stride.contacts,
  ...a.stride.tail.nodes.map(p=>[p.x,p.y,p.z])
 ]);
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  const local=pose(sim);
  assert.ok(local.length);
  assert.deepEqual(pose(worker.root.sim),local);
  near(eco.flierBudgets.kelpFlies.young,worker.root.eco.flierBudgets.kelpFlies.young);
 }
});
