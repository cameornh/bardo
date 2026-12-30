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
import {nightActivity,wrackPrey,takeWrackPrey,advanceWrackHunt} from '../src/asset-studio/wrack-hunt.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {growthOnDay,plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {preyTransferError} from '../src/asset-studio/coastal-meal-audit.js';
import {recruitStolons,seabeachAmaranth,amaranthRates} from '../src/asset-studio/drift-seed.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {localStock,reserve,changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {surveySite} from '../src/asset-studio/wildlife-presence.js';
import {wrackSize} from '../src/asset-studio/coastal-props.js';
import {earwigPose} from '../src/asset-studio/earwig-form.js';
import {drawEarwigs,earwigFit,stepEarwigs} from '../src/asset-studio/beach-earwig.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';

const seed=2187,key='gulf:4',id=seabeachAmaranth.id,clock=ecologyHoursPerSecond;
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:200,solarHour:0};
const snapshot=o=>JSON.parse(JSON.stringify(o));
const near=(a,b=0,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const coast=()=>new Wetland(seed,climate,null,1,initialRunup);

function world(){
 const land=coast(),ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 sim.spawnSector(4,land,'gulf');
 const sites=sim.sectorRecords.get(key).earwigs;
 return {land,ecology,sim,sites,time:0,bioHours:0,seaLevel:0};
}
const live=a=>a.present&&a.alive!==false;
const tick=(sites,ctx,t,dt=1/30)=>stepEarwigs(sites,dt,{...ctx,time:t,bioHours:t*clock});

const spread=a=>Math.sqrt(mean(a.map(x=>x*x))-mean(a)**2);

test('a live seed patch holds a fan of succulent leaves and flowers that ripen at the same nodes',t=>{
 const beach=exampleWorlds.find(w=>w.id==='wetland');
 const lib=beach.create(null,seed,{live:true}),allAssets=reedFamily(lib,true);
 const assets=allAssets.slice(0,1+allAssets.findIndex(p=>p.speciesId===id));
 validateLibrary(snapshot(lib));
 assert.equal(assets.at(-1).speciesId,id);
 assert.ok(!reedFamily(beach.create(null,seed),true).some(a=>a.speciesId===id));
 assert.ok(assets.reduce((s,a)=>s+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const plant=assets.at(-1),materials=new Map(lib.materials.map(m=>[m.id,m]));
 assert.ok(instancedReed(plant));
 let seeds=0;
 for(const part of plant.parts.slice(1)){
  for(const m of part.marks){
   assert.ok(supportedMark(part,m,materials));
   const window=plantWindow(id,m.id);
   assert.equal(growthOnDay(window,25),0);
   if(m.id.startsWith('leaf-'))assert.ok(growthOnDay(window,132)>.95);
   if(!m.id.startsWith('fruit-'))continue;
   const flower=part.marks.find(b=>b.id===m.id.replace('fruit-','bloom-'));
   assert.deepEqual(m.root,flower.root);
   assert.ok(!growthOnDay(window,200)&&growthOnDay(window,281)>.95);
   assert.ok(growthOnDay(plantWindow(id,flower.id),200)>.95);
   seeds++;
  }
 }
 assert.ok(seeds>20);
 const land=coast();
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const stripped=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 let total=0;
 for(let j=-25;j<=25;j++){
  const [x,z]=worldAtShore(land,21,j*18).map(x=>Math.floor(x/REED_TILE));
  const all=land.crowns(x,z,assets);
  assert.deepEqual(all,worker.crowns(x,z,stripped));
  assert.deepEqual(all.filter(p=>p.speciesId!==id),land.crowns(x,z,assets.slice(0,-1)));
  for(const p of all.filter(p=>p.speciesId===id)){
   total++;
   assert.ok(p.years>0&&amaranthRates(land.environment(p.x,p.z),0).arrival>0);
   assert.ok(!p.parent&&p.origin==='seed rain');
  }
 }
 t.diagnostic(total+' patches in 51 surveys');
 assert.ok(total>5);
});

test('seed bank occupancy, age and size match repeated colonization and loss under two wrack supplies',t=>{
 const env={elevation:1,moisture:.17,salinity:.17,saltSpray:.42,sandMobility:.5,slope:.12,
  organicMatter:.08,burial:0,pioneerCover:.29,duneCover:.08,rosemaryInhibition:0,strand:.36};
 for(const limit of [{burial:.10},{moisture:.82},{duneCover:.59},{saltSpray:1.36},{salinity:.61},{strand:0,pioneerCover:0}]){
  near(amaranthRates({...env,...limit},0).arrival);
 }
 near(amaranthRates(env,1).arrival);
 const rng=randomSequence(335);
 const counts=[];
 for(const strand of [.06,.74]){
  const e={...env,strand},land={climate:{},shoreDistance:()=>20,environment:()=>e};
  const {arrival,loss}=amaranthRates(e,0);
  const patches=[],control=[];
  const tiles=2000;
  for(let i=0;i<tiles;i++){
   const tile=[];
   recruitStolons(land,i,0,1e5,tile,0,rng,seabeachAmaranth);
   patches.push(...tile);
   for(let j=0;j<20;j++){
    let time=0,occupied=false;
    while(true){
     const next=time-Math.log1p(-rng())/(occupied?loss:arrival);
     if(next>35)break;
     time=next;occupied=!occupied;
    }
    if(occupied)control.push(35-time);
   }
  }
  const age=patches.map(p=>p.years);
  near(age.length/(tiles*20),control.length/(tiles*20),.023);
  near(mean(age),mean(control),.074);
  near(spread(age),spread(control),.084);
  assert.ok(mean(patches.filter(p=>p.years>.8).map(p=>p.size))>1.7*mean(patches.filter(p=>p.years<.1).map(p=>p.size)));
  counts.push(age.length);
  t.diagnostic(JSON.stringify({strand,n:[age.length,control.length],mean:[mean(age),mean(control)],sd:[spread(age),spread(control)]}));
 }
 assert.ok(counts[1]>2*counts[0]);
});

const young='kelpFlies.young';
test('tide, moisture, cover, fly stage and hour jointly limit night visits',t=>{
 const ctx=world(),{sim,land,ecology:e,sites}=ctx;
 const active=sites.filter(live),a=active[0];
 assert.ok(a&&new Set(active.map(p=>p.curved)).size===2);
 assert.equal(new Set(sites.map(p=>p.id)).size,sites.length);
 assert.equal(smallWildlifeView(sim,land,'beach-earwig',a).subject,a);
 assert.ok(wrackSize(a.forage,e)>0&&wrackPrey(e,key)>0);
 assert.equal(earwigFit(0,.2)+earwigFit(1,.2)+earwigFit(.3,.02)+earwigFit(.3,.91),0);
 near(nightActivity(0),1);near(nightActivity(12));
 const census=opts=>{
  const rows=sites.map(surveySite);
  tick(rows,{...ctx,...opts},0,0);
  return rows.filter(live);
 };
 assert.deepEqual(census({}).map(p=>p.id),active.map(p=>p.id));
 const noon=census({land:new Wetland(seed,{...climate,solarHour:12},null,1,initialRunup)});
 t.diagnostic(active.length+' present at midnight, '+noon.length+' at noon');
 near(noon.length);
 near(census({seaLevel:2}).length);
 near(census({land:{height:()=>1,environment:()=>({moisture:.01}),climate}}).length);
 near(e.flierBudgets.kelpFlies.wrackHunt?.observed??0);
 const base=snapshot(e.snapshot());
 changeFood(e,young,key,-1);
 near(census({}).length);
 e.restore(base);
 assert.equal(census({}).length,active.length);
 e.burnWrack(key,undefined,1);
 near(localStock(e,'wrack',key),reserve('wrack'));
 near(census({}).length);
 tick(sites,ctx,.02,.02);
 assert.ok(sites.filter(live).every(p=>!p.feeding));
});

test('mouth contact advances local nursery loss only once, including through a restore',t=>{
 const ctx=world(),{ecology:e,sites}=ctx;
 const before=snapshot(e.snapshot()),b=e.flierBudgets.kelpFlies;
 const opening=b.young,adult=localStock(e,'kelpFlies',key),nearby=localStock(e,young,key);
 const other=localStock(e,young,'gulf:5'),exports=b.exports;
 const a=sites.find(p=>live(p)&&p.feeding);
 assert.ok(a&&a.attention.id===a.forage.edge.id&&a.stride.contacts>0);
 const [x,,z]=earwigPose(a,a.size).jaw;
 assert.ok(Math.hypot(x-a.x,z-a.z)>.3*a.size);
 tick(sites,ctx,1/30);
 const paid=b.wrackHunt.observed;
 assert.ok(paid>0);
 near(takeWrackPrey(e,key,0));
 near(opening-b.young,paid);near(b.exports-exports,paid);
 near(nearby-localStock(e,young,key),paid*PATCH_COUNT);
 near(localStock(e,young,'gulf:5'),other);
 near(localStock(e,'kelpFlies',key),adult);
 const check=()=>{
  near(e.flierBalance('kelpFlies'));near(e.shoreBalance().wrackError);
  near(preyTransferError(e,'kelpFlies',e.flierBudgets.kelpFlies));
 };
 check();
 e.restore(snapshot(e.snapshot()));
 near(takeWrackPrey(e,key,0));
 advanceWrackHunt(e,.1,0);
 const after=e.flierBudgets.kelpFlies.young;
 check();
 e.restore(before);
 advanceWrackHunt(e,.1,12);
 near(e.flierBudgets.kelpFlies.young,opening);
 advanceWrackHunt(e,.1,0);
 const baseline=e.flierBudgets.kelpFlies.young;
 assert.ok(opening>baseline);
 near(after,baseline,paid*.01);
 t.diagnostic(JSON.stringify({paid,opening,after,baseline}));
 check();
});
test('every established region has summer nursery recovery and a winter lull in hunting opportunity',()=>{
 const regions=new Set();
 for(const regionSeed of [1,6,9031,2187]){
  const summer=[],winter=[];
  for(let day=1;day<=365;day+=15){
   const {state}=regionalSample(regionSeed,day);
   regions.add(state.seed);
   const d=state.season.day;
   const supply=wrackPrey({...state,barrierWildlife:true},key);
   assert.ok(Number.isFinite(supply)&&supply>=0&&supply<=1);
   if(d>175&&d<265)summer.push(supply);
   if(d<80||d>330)winter.push(supply);
  }
  // Same tidal exposure and darkness. A summer peak should support at least
  // one expected visit across 16 equally suitable wrack edges.
  assert.ok(Math.max(...summer)*16>1);
  assert.ok(mean(winter)<.1*mean(summer));
 }
 assert.equal(regions.size,4);
});

test('nurseries lose biomass on unvisited nights and balance through three day cycles',()=>{
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,climate);
 let last=0;
 for(let i=0;i<18;i++){
  const solarHour=(i*4+2)%24;
  e.step(4,{...climate,dayOfYear:200+Math.floor(i/6),solarHour},{speed:4,heading:30});
  const b=e.flierBudgets.kelpFlies;
  assert.ok(b.young>0);
  near(e.flierBalance('kelpFlies'));near(e.shoreBalance().wrackError);
  near(preyTransferError(e,'kelpFlies',b));
  near(b.wrackHunt.observed);
  if(solarHour===2||solarHour===22)assert.ok(b.wrackHunt.background>last);
  if(solarHour===10||solarHour===14)near(b.wrackHunt.background,last);
  last=b.wrackHunt.background;
  if(i===8)e.restore(snapshot(e.snapshot()));
 }
});

test('a six-footed hunter turns toward the edge, braces and loses its purchase over a drop',()=>{
 const ctx=world(),a=ctx.sites.find(p=>live(p)&&p.feeding);
 const {x,y,z,yaw}=a;
 const pose=snapshot(a),nearby=[],far=[];
 drawEarwigs([a],a,9,nearby,pushSegment);
 drawEarwigs([a],{x:x+4,y,z},9,far,pushSegment);
 assert.ok(nearby.length>far.length&&far.length>0);
 assert.equal(envelope(a,dimensions(a)).length,nearby.length);
 assert.deepEqual(snapshot(a),pose);
 const walker=snapshot(a);
 const flat={height:()=>a.bed,environment:()=>({moisture:.21}),climate};
 const field={...ctx,land:flat,seaLevel:-1};
 walker.x=x-.04*Math.cos(yaw);walker.z=z-.04*Math.sin(yaw);
 walker.yaw+=1.37;walker.stride=null;
 const stalk=[walker],start=walker.yaw;
 tick(stalk,field,.02,.01);
 assert.ok(Math.abs(Math.sin(walker.yaw-start))<.1&&!walker.feeding);
 near(ctx.ecology.flierBudgets.kelpFlies.wrackHunt?.observed??0);
 let turn=0,planted=0,flex=0;
 for(let i=2;i<=180;i++){
  const before=walker.yaw;
  stepEarwigs(stalk,1/60,{...field,time:i/60});
  turn=Math.max(turn,Math.abs(Math.sin(walker.yaw-before)));
  planted+=walker.stride.contacts>0?1:0;
  flex=Math.max(flex,Math.abs(earwigPose(walker,walker.size).turn));
 }
 assert.ok(planted>135&&turn<.25&&flex>.05);
 assert.ok(Math.hypot(walker.x-x,walker.z-z)<.012&&walker.feeding===young);
 assert.ok(walker.stride.feet.length===6&&walker.stride.tail.nodes.length===6);
 const held=walker.y;
 stepEarwigs(stalk,.01,{...field,land:{...flat,height:()=>a.bed-.041},time:3.01});
 assert.ok(!walker.feeding&&!walker.stride.contacts&&walker.y<held&&walker.y>held-.01);
});

test('day-zero hunters match a running shore after successive staggered visits',t=>{
 const {ecology,sites}=world();
 const land={height:()=>.62,environment:()=>({moisture:.22}),climate};
 // Prescribe the same night and nursery boundary throughout both samples.
 const ctx={land,ecology,seaLevel:0,elapsedHours:0};
 const row=surveySite(sites.find(live));
 const rng=randomSequence(1308);
 const current=Array.from({length:160},(_,i)=>({
  ...row,site:'survey/'+i,offset:rng(),seed:rng()*4294967296>>>0,interval:.25+.12*rng()
 }));
 const running=structuredClone(current);
 tick(running,ctx,-10,0);
 for(let i=1;i<=300;i++)tick(running,ctx,(i-300)/30);
 tick(current,ctx,0,0);
 function compare(a,b){
  const measures=rows=>{
   const active=rows.filter(live);
   const dx=active.map(p=>Math.hypot(p.x-p.homeX,p.z-p.homeZ));
   const avg=mean(dx);
   return [active.length,avg,spread(dx),mean(active.map(p=>p.stride.contacts)),
    mean(active.map(p=>p.feeding?1:0)),mean(active.map((p,i)=>(dx[i]-avg)*p.offset))];
  };
  assert.deepEqual(a.filter(live).map(p=>p.id),b.filter(live).map(p=>p.id));
  const x=measures(a),y=measures(b);
  t.diagnostic([x,y].map(s=>s.map(v=>v.toFixed(5)).join(' ')).join(' vs '));
  assert.ok(x[0]>10&&x[4]>0&&x[4]<1);
  for(const [i,epsilon] of [1,.001,.001,.7,.06,.001].entries())near(x[i],y[i],epsilon);
 }
 compare(current,running);
 tick(current,ctx,1/30);tick(running,ctx,1/30);
 compare(current,running);
});

test('a carried earwig belongs to its receiving stretch through a save and time away',()=>{
 const {sim,land,ecology,sites}=world();
 sim.spawnSector(5,land,'gulf');
 const other='gulf:5',a=sites.find(live),slot=sites.indexOf(a);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const tail=a.stride.tail.nodes.at(-2);
 assert.equal(grab.beginGrab(new Vector3(tail.x,tail.y,tail.z),.0004),1);
 assert.ok(a.carried);
 const hand={mass:animalMass(a)},release=struggle(hand,grab.hand);
 const force=new Vector3(60,9.81,0);
 hand.struggle(force,{velocity:new Vector3()},1/60);
 assert.ok(force.x<60);
 const [x,z]=worldAtShore(land,21,256),y=land.height(x,z)+.08;
 grab.moveGrab(new Vector3(x,y,z),new Vector3(.04,.05,.01));
 release();grab.endGrab();
 const others=()=>sim.sectorRecords.get(other).earwigs;
 assert.equal(others().at(-1),a);
 assert.ok(a.handMemory&&a.releaseAlarm&&!sites[slot].present&&a.stride.feet.every(f=>!f.plant));
 const before=snapshot(others());
 sim.restorePopulation(snapshot(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(snapshot(others()),before);
 const now=others().at(-1);
 const ctx={land,ecology,seaLevel:0};
 for(let i=1;i<=21;i++){
  tick([now],ctx,i/60,1/60);
  tick([before.at(-1)],ctx,i/60,1/60);
 }
 assert.ok(now.y<y&&now.stride.contacts>0&&now.foodSector===other);
 assert.deepEqual(snapshot(others()),before);
 const saved={hour:0,earwigs:[snapshot(now)]};
 archiveSites(saved,land,0,0);
 const frozen=snapshot(saved);
 function visit(seconds){
  const back=returnSites({...sim,time:seconds},land,other,saved,'earwigs',0);
  tick(back,ctx,seconds,0);
  return snapshot(back);
 }
 assert.deepEqual(visit(0),[snapshot(now)]);
 const back=visit(.23);
 assert.equal(back[0].id,a.id);
 assert.deepEqual(back,visit(.23));
 assert.ok(Math.hypot(back[0].x-now.x,back[0].z-now.z)>0);
 assert.deepEqual(snapshot(saved),frozen);
 assert.equal([...sim.sectorRecords.values()].flatMap(r=>r.earwigs??[]).filter(p=>p.id===now.id).length,1);
});

test('crossing to the bay restores only the carried visitor without creating a new wrack survey',()=>{
 const {sim,land,ecology,sites}=world();
 sim.spawnSector(1,land,'bay');
 const a=sites.find(live),target=()=>sim.sectorRecords.get('bay:1').earwigs;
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

test('the worker and local wildlife steps agree on earwig position, load, abdomen, meals and attention',()=>{
 const {sim,land,ecology:eco}=world();
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const worker=new DecisionWorld({seed,climate:land.climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const animals=s=>s.sectorRecords.get(key).earwigs.filter(live);
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  const local=animals(sim),remote=animals(worker.root.sim);
  assert.ok(local.length>0);
  assert.ok(eco.flierBudgets.kelpFlies.wrackHunt?.observed>0);
  near(eco.flierBudgets.kelpFlies.young,worker.root.eco.flierBudgets.kelpFlies.young);
  assert.deepEqual(local.map(a=>a.id),remote.map(a=>a.id));
  for(const [j,a] of local.entries()){
   const b=remote[j];
   assert.equal(a.state,b.state);
   near(a.x,b.x);near(a.z,b.z);near(a.y,b.y);near(a.yaw,b.yaw);
   near(a.stride.contacts,b.stride.contacts);
   for(const [k,node] of a.stride.tail.nodes.entries()){
    const q=b.stride.tail.nodes[k];
    near(node.x,q.x);near(node.y,q.y);near(node.z,q.z);
   }
   assert.equal(a.attention?.id,b.attention?.id);
  }
 }
});
