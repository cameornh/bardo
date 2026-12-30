import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {waspFlower} from '../src/asset-studio/sand-wasp.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {growthOnDay,plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint} from '../src/asset-studio/plant-sight.js';
import {recruitStolons,seasideSpurge,spurgeRates} from '../src/asset-studio/drift-seed.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {localStock,reserve} from '../src/asset-studio/coastal-food.js';
import {wrackError} from '../src/asset-studio/wrack-stock.js';
import {wrackSize} from '../src/asset-studio/coastal-props.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {drawIsopods,isopodFit,stepIsopods} from '../src/asset-studio/wrack-isopod.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';

const seed=2187,key='gulf:0',id=seasideSpurge.id,clock=ecologyHoursPerSecond;
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:200,solarHour:0};
const snapshot=o=>JSON.parse(JSON.stringify(o));
const near=(a,b=0,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const coast=()=>new Wetland(seed,climate,null,1,initialRunup);

test('paired leaves, axillary flowers and capsules share the live strand survey and the canopy worker',t=>{
 const beach=exampleWorlds.find(w=>w.id==='wetland'),lib=beach.create(null,seed,{live:true});
 assert.ok(!reedFamily(beach.create(null,seed),true).some(a=>a.speciesId===id));
 const assets=reedFamily(lib,true),asset=assets.find(a=>a.speciesId===id);
 validateLibrary(snapshot(lib));
 assert.ok(assets.reduce((sum,p)=>sum+p.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 assert.ok(instancedReed(asset));
 const materials=new Map(lib.materials.map(m=>[m.id,m]));
 let pairs=0;
 for(const part of asset.parts.slice(1)){
  assert.ok(part.marks.every(m=>supportedMark(part,m,materials)));
  for(const mark of part.marks){
   if(mark.id.startsWith('leaf-')&&mark.id.endsWith('--1')){
    const mate=part.marks.find(m=>m.id===mark.id.replace('--','-'));
    assert.equal(mark.root[1],mate.root[1]);
    pairs++;
   }
   if(mark.id.startsWith('fruit-')){
    const bloom=part.marks.find(m=>m.id===mark.id.replace('fruit','bloom'));
    assert.deepEqual(mark.root,bloom.root);
    const code=plantWindow(id,mark.id);
    assert.ok(!growthOnDay(code,155)&&growthOnDay(code,302)>.95);
   }
  }
 }
 assert.ok(pairs>72);
 const land=coast();
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const stripped=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const control=assets.map(a=>a===asset?null:a),ctx={land,plantAssets:assets,seaLevel:0};
 let n=0,flowers=0;
 for(let along=-360;along<=360;along+=18){
  const [i,j]=worldAtShore(land,22,along).map(q=>Math.floor(q/REED_TILE));
  const all=land.crowns(i,j,assets);
  assert.deepEqual(worker.crowns(i,j,stripped),all);
  assert.deepEqual(all.filter(p=>p.speciesId!==id),land.crowns(i,j,control));
  for(const p of all.filter(p=>p.speciesId===id)){
   const e=land.environment(p.x,p.z);
   assert.ok(p.years>0&&p.origin==='seed rain'&&spurgeRates(e,0).arrival>0);
   n++;
   if(flowerPoint(ctx,p,155))flowers++;
   assert.equal(flowerPoint(ctx,p,302),null);
  }
 }
 t.diagnostic(n+' crowns and '+flowers+' accessible flowering shoots');
 assert.ok(n>=5&&flowers>=5);
});

test('a wider flower can attract a wasp from farther away while a close small flower takes priority',()=>{
 const scene=exampleWorlds.find(w=>w.id==='wetland');
 const plantAssets=reedFamily(scene.create(null,seed,{live:true}),true);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 const ctx={plantAssets,land:{height:()=>.8},ecology,seaLevel:0};
 const stem=(speciesId,x,size)=>({id:speciesId,speciesId,x,y:.8,z:0,yaw:0,size,
  variant:plantAssets.findIndex(p=>p.speciesId===speciesId)});
 const small=stem(id,2,.135),large=stem('blanketflower',5,.32);
 const a={x:0,y:1.1,z:0,energy:.2,forage:{flowers:[small,large]}};
 const q=flowerPoint(ctx,small,155);
 assert.equal(waspFlower(a,ctx,155).id,large.id);
 a.forage.flowers.reverse();
 assert.equal(waspFlower(a,ctx,155).id,large.id);
 Object.assign(a,{x:q.x,y:q.y+.05,z:q.z});
 assert.equal(waspFlower(a,ctx,155).id,small.id);
 assert.equal(waspFlower(a,ctx,302),undefined);
});

test('establishment and age match competing gains and losses on open sand under two wrack histories',t=>{
 const e={elevation:1,moisture:.17,salinity:.17,saltSpray:.52,sandMobility:.5,slope:.12,organicMatter:.05,
  burial:0,pioneerCover:.29,duneCover:.06,rosemaryInhibition:0,strand:0};
 for(const override of [{burial:.09},{saltSpray:1.32},{duneCover:.95},{pioneerCover:0},{moisture:.82}])
  near(spurgeRates({...e,...override},0).arrival);
 near(spurgeRates(e,1).arrival);
 const rng=randomSequence(412);
 const counts=[];
 for(const strand of [0,.9]){
  const cell={...e,strand},land={climate:{},shoreDistance:()=>22,environment:()=>cell};
  const {arrival,loss}=spurgeRates(cell,0);
  const survey=[],control=[];
  for(let i=0;i<600;i++){
   const out=[];
   recruitStolons(land,i,0,10000,out,0,rng,seasideSpurge);
   for(const p of out)survey.push(p.years);
   for(let j=0;j<20;j++){
    let rooted=false,year=0;
    for(;;){
     const next=year-Math.log1p(-rng())/(rooted?loss:arrival);
     if(next>50)break;
     year=next;rooted=!rooted;
    }
    if(rooted)control.push(50-year);
   }
  }
  const moments=a=>[a.length/12000,mean(a),Math.sqrt(mean(a.map(x=>x*x)))];
  const a=moments(survey),b=moments(control);
  t.diagnostic([a,b].map(x=>x.map(z=>z.toFixed(3)).join(' ')).join(' vs '));
  for(const [i,eps] of [.023,.16,.23].entries())near(a[i],b[i],eps);
  counts.push(a[0]);
 }
 assert.ok(counts[1]>1.3*counts[0]);
});

function world(){
 const land=coast(),ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 sim.spawnSector(0,land,'gulf');
 const sites=sim.sectorRecords.get(key).isopods;
 return {land,ecology,sim,sites,time:0,bioHours:0,seaLevel:0};
}
const live=a=>a.present&&a.alive!==false;
const tick=(sites,ctx,t,dt=1/30)=>stepIsopods(sites,dt,{...ctx,time:t,bioHours:t*clock});

test('surface activity tracks darkness, wetting, exposed wrack and the local crustacean supply',t=>{
 const ctx=world(),{sim,ecology,sites}=ctx;
 assert.ok(sites.length&&sites.some(live));
 assert.equal(new Set(sites.map(a=>a.id)).size,sites.length);
 const resident=sites.find(live);
 const v=smallWildlifeView(sim,ctx.land,'wrack-isopod',resident);
 assert.equal(v.subject,resident);
 assert.ok(wrackSize(resident.forage,ecology)>0);
 assert.equal(isopodFit(0,.2)+isopodFit(1,.2)+isopodFit(.3,.02)+isopodFit(.3,.91),0);
 const generated=opts=>{
  const rows=snapshot(sites);
  for(const a of rows)delete a.cycle;
  tick(rows,{...ctx,...opts},0,0);
  return rows.filter(live);
 };
 const day=new Wetland(seed,{...climate,solarHour:12},null,1,initialRunup);
 const noon=generated({land:day}),night=generated({});
 assert.ok(noon.length<night.length);
 t.diagnostic(night.length+' visible at midnight and '+noon.length+' at noon');
 near(generated({seaLevel:2}).length);
 near(generated({land:{height:()=>1,environment:()=>({moisture:.01}),climate}}).length);
 assert.ok(!ecology.hopperBudget.observedFood);
 const before=snapshot(ecology.snapshot());
 ecology.transfer('beachHoppers',null,5,0,undefined,key);
 near(generated({}).length);
 ecology.restore(before);
 ecology.burnWrack(key,undefined,1);
 near(localStock(ecology,'wrack',key),reserve('wrack'));
 near(generated({}).length);
 tick(sites,ctx,.02,.02);
 assert.ok(sites.filter(live).every(a=>!a.feeding));
 near(ecology.hopperBudget.observedFood);
});

test('isopods turn and feed on contact, lose support, and can be taken from the same local food budget',()=>{
 const ctx=world(),{ecology,sites}=ctx;
 const a=sites.find(p=>live(p)&&p.state==='feeding');
 assert.ok(a&&a.stride.feet.length===14);
 assert.equal(a.attention.id,a.forage.edge.id);
 const {x,y,z}=a,scale=a.size;
 const opening=ecology.resources.wrack;
 tick([a],ctx,.01,.01);
 const amount=ecology.hopperBudget.observedFood;
 assert.ok(amount>0&&a.feeding==='wrack');
 near(opening-ecology.resources.wrack,amount);
 near(ecology.hopperBalance());near(wrackError(ecology.origins.rafts));near(ecology.shoreBalance().wrackError);
 const pose=snapshot(a),nearby=[],far=[];
 drawIsopods([a],a,9,nearby,pushSegment);
 drawIsopods([a],{x:x+4,y,z},9,far,pushSegment);
 assert.ok(nearby.length>far.length&&far.length>0);
 assert.equal(envelope(a,dimensions(a)).length,nearby.length);
 assert.deepEqual(snapshot(a),pose);
 const walker=snapshot(a);
 const flat={height:()=>a.bed,environment:()=>({moisture:.21}),climate};
 const field={...ctx,land:flat,seaLevel:-1};
 const before=a.yaw;
 walker.x=x-.04*Math.cos(before);walker.z=z-.04*Math.sin(before);walker.yaw=before+1.52;
 walker.stride=null;
 const stalk=[walker],delta=()=>Math.hypot(walker.x-x,walker.z-z);
 const start=walker.yaw;
 tick(stalk,field,.02,.01);
 assert.ok(Math.abs(Math.sin(walker.yaw-start))<.1&&!walker.feeding);
 near(ecology.hopperBudget.observedFood,amount);
 for(let i=2;i<165;i++)stepIsopods(stalk,1/60,{...field,time:i/60});
 assert.ok(delta()<.012&&walker.feeding==='wrack');
 const held=walker.y;
 tick(stalk,{...field,land:{...flat,height:()=>a.bed-.041}},0,.01);
 assert.ok(!walker.feeding&&!walker.stride.contacts&&walker.y<held&&walker.y>held-.04);
 const hunter={guild:'ghostCrabs',speciesId:'ghost-crab',x:x+.32,y,z,energy:.1,foodSector:key};
 assert.equal(consumePrey(hunter,a,.002,ctx),false);
 hunter.x=x+scale;
 assert.equal(consumePrey(hunter,a,.002,ctx),true);
 assert.equal(a.alive,false);
 assert.ok(ecology.hopperBudget.observed.ghostCrabs>0);
 assert.equal(consumePrey({...hunter,digestUntil:0},a,.002,ctx),false);
 near(ecology.hopperBalance());near(wrackError(ecology.origins.rafts));near(ecology.shoreBalance().wrackError);
});


test('staggered visits match a running shore through renewal at the same tide and exposure',t=>{
 const {ecology,sites}=world();
 const land={height:()=>.62,environment:()=>({moisture:.22}),climate};
 const ctx={land,ecology,seaLevel:0};
 // Condition on fixed supplies for both surveys. Each sampled trajectory
 // is an alternative history of the same stretch, with its own ration.
 const base=snapshot(ecology.snapshot());
 const row=sites.find(live);
 const rng=randomSequence(1308);
 const current=Array.from({length:80},(_,i)=>({
  ...row,site:'survey/'+i,offset:rng(),seed:rng()*4294967296>>>0,interval:.23+.09*rng(),cycle:null
 }));
 const running=[];
 let consumed=0;
 for(const a of current){
  ecology.restore(structuredClone(base));
  const sample=[structuredClone(a)];
  tick(sample,ctx,-8,0);
  for(let i=1;i<=240;i++)tick(sample,ctx,(i-240)/30);
  consumed+=ecology.hopperBudget.observedFood;
  running.push(sample[0]);
 }
 assert.ok(consumed>0);
 ecology.restore(structuredClone(base));
 const paid=ecology.hopperBudget.observedFood;
 tick(current,ctx,0,0);
 near(ecology.hopperBudget.observedFood,paid);
 function compare(a,b){
  const measures=rows=>{
   const active=rows.filter(live);
   const dx=active.map(p=>Math.hypot(p.x-p.homeX,p.z-p.homeZ));
   return [active.length,mean(dx),Math.sqrt(mean(dx.map(x=>x*x))),
    mean(active.map(p=>p.stride.contacts)),mean(active.map(p=>p.feeding?1:0)),
    mean(active.map((p,i)=>dx[i]*p.offset))];
  };
  const x=measures(a),y=measures(b);
  t.diagnostic([x,y].map(s=>s.map(v=>v.toFixed(4)).join(' ')).join(' vs '));
  assert.ok(x[0]>8&&x[4]>0&&x[4]<1);
  for(const [i,epsilon] of [1.1,.001,.001,1.2,.09,.001].entries())near(x[i],y[i],epsilon);
 }
 compare(current,running);
 tick(current,ctx,1/30);tick(running,ctx,1/30);
 compare(current,running);
});

test('a carried isopod belongs to its receiving stretch through a save and time away',()=>{
 const {sim,land,ecology,sites}=world();
 sim.spawnSector(1,land,'gulf');
 const other='gulf:1',a=sites.find(live),slot=sites.indexOf(a);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(grab.beginGrab(new Vector3(a.x,a.y,a.z),.0006),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,21,64),y=land.height(x,z)+.08;
 grab.moveGrab(new Vector3(x,y,z),new Vector3(.04,.05,.01));
 grab.endGrab();
 const others=()=>sim.sectorRecords.get(other).isopods;
 assert.equal(others().at(-1),a);
 assert.ok(a.releaseAlarm&&!sites[slot].present&&a.stride.feet.every(f=>!f.plant));
 const before=snapshot(others());
 sim.restorePopulation(snapshot(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(snapshot(others()),before);
 const now=others().at(-1);
 const ctx={land,ecology,seaLevel:0};
 for(let i=1;i<=12;i++){
  tick([now],ctx,i/60,1/60);
  tick([before.at(-1)],ctx,i/60,1/60);
 }
 assert.ok(now.y<y&&now.stride.contacts>0&&now.foodSector===other);
 assert.deepEqual(snapshot(others()),before);
 const saved={hour:0,isopods:[snapshot(now)]};
 archiveSites(saved,land,0,0);
 const frozen=snapshot(saved);
 function visit(seconds){
  const back=returnSites({...sim,time:seconds},land,other,saved,'isopods',0);
  tick(back,ctx,seconds,0);
  return snapshot(back);
 }
 assert.deepEqual(visit(0),[snapshot(now)]);
 const back=visit(.23);
 assert.equal(back[0].id,a.id);
 assert.deepEqual(back,visit(.23));
 assert.ok(Math.hypot(back[0].x-now.x,back[0].z-now.z)>0);
 assert.deepEqual(snapshot(saved),frozen);
 assert.equal([...sim.sectorRecords.values()].flatMap(r=>r.isopods??[]).filter(p=>p.id===now.id).length,1);
});

test('crossing to the bay restores only the carried visitor without creating a new wrack survey',()=>{
 const {sim,land,ecology,sites}=world();
 sim.spawnSector(1,land,'bay');
 const a=sites.find(live),target=()=>sim.sectorRecords.get('bay:1').isopods;
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(grab.beginGrab(new Vector3(a.x,a.y,a.z),.0006),1);
 const [x,z]=worldAtShore(land,212,64);
 grab.moveGrab(new Vector3(x,Math.max(.55,land.height(x,z)+.08),z));
 grab.endGrab();
 assert.deepEqual(target(),[a]);
 const saved=snapshot(target());
 sim.restorePopulation(snapshot(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(snapshot(target()),saved);
 const [b]=target(),ctx={land,ecology,seaLevel:0,sectors:sim.sectorRecords};
 tick(target(),ctx,1/60,1/60);
 assert.ok(b.y<saved[0].y&&!b.feeding);
 for(let i=2;i<=160;i++)tick(target(),ctx,i/60,1/60);
 tick(target(),ctx,600,0);
 assert.equal(target().length,0);
});

test('the worker and local wildlife steps agree on isopod position, load and attention',()=>{
 const {sim,land,ecology:eco}=world();
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const worker=new DecisionWorld({seed,climate:land.climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const animals=s=>s.sectorRecords.get(key).isopods.filter(live);
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  const local=animals(sim),remote=animals(worker.root.sim);
  assert.ok(local.length>0);
  assert.deepEqual(local.map(a=>a.id),remote.map(a=>a.id));
  for(const [j,a] of local.entries()){
   const b=remote[j];
   assert.equal(a.state,b.state);
   near(a.x,b.x);near(a.z,b.z);near(a.y,b.y);near(a.yaw,b.yaw);
   near(a.stride.contacts,b.stride.contacts);
   assert.equal(a.attention?.id,b.attention?.id);
  }
 }
});
