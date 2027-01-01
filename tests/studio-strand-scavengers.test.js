import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {localStock,carrionBins,PATCH_COUNT,changeFood} from '../src/asset-studio/coastal-food.js';
import {springtails,carrionBeetles,springtailFit,beetleFit,nearbyRemains} from '../src/asset-studio/strand-scavengers.js';
import {springtailPose,beetlePose} from '../src/asset-studio/strand-forms.js';
import {edibleScraps,takeScraps,advanceCarrion,strandAxes} from '../src/asset-studio/coastal-carrion.js';
import {takeWrackPrey} from '../src/asset-studio/wrack-hunt.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {surveySite} from '../src/asset-studio/wildlife-presence.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';

const seed=2187,key='gulf:4',groups={springtails,carrionBeetles};
const species=Object.entries(groups);
const copy=x=>JSON.parse(JSON.stringify(x));
const live=a=>a.present&&a.alive;
const near=(x,y=0,tol=1e-10)=>assert.ok(Math.abs(x-y)<=tol,x+' vs '+y);
const area=new Wetland(seed,undefined,null,1,initialRunup);
const climate=area.climate;
function ecology(){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,climate);
 return e;
}
function coast(){
 const eco=ecology(),land=area;
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(4,land,'gulf');
 return {sim,land,ecology:eco,sector:sim.sectorRecords.get(key),time:0,bioHours:0,seaLevel:0};
}
const first=coast();
function flat(moisture=.28,hour=12){
 return {height:()=>1,environment:()=>({moisture}),climate:{...climate,solarHour:hour}};
}
function tick(visitor,list,field,t,dt=1/30){
 visitor.step(list,dt,{...field,time:t,bioHours:t*ecologyHoursPerSecond});
}

test('exposed wrack sorts independent visitors by moisture, food and shelter',()=>{
 const {sector,sim,ecology:e}=first;
 assert.ok(springtailFit(.5,.72)>0&&beetleFit(.5,.72)===0);
 assert.ok(beetleFit(.5,.052)>0&&springtailFit(.5,.052)===0);
 for(const fit of [springtailFit,beetleFit]){
  assert.equal(fit(0,.25)+fit(1,.25)+fit(.45,0)+fit(.45,1),0);
  assert.ok(fit(.38,.25)>fit(.03,.25));
 }
 const stock=edibleScraps(e,key);
 assert.ok(stock>0);
 for(const [group,visitor] of species){
  const animals=sector[group].filter(live);
  assert.ok(animals.length>1&&animals.some(a=>a.feeding==='shoreCarrion'));
  assert.equal(new Set(animals.map(a=>a.id)).size,animals.length);
  const before=copy(animals);
  for(const distance of [.03,3]){
   const out=[];
   visitor.draw(animals,{...animals[0],y:animals[0].y+distance},9,out,pushSegment);
   assert.ok(out.length>8&&out.every(p=>Number.isFinite(p.cx+p.cy+p.cz)));
  }
  assert.deepEqual(copy(animals),before);
  const fresh=field=>{
   const rows=sector[group].map(surveySite);
   tick(visitor,rows,{...first,sectors:sim.sectorRecords,...field},0,0);
   return rows.filter(live);
  };
  assert.deepEqual(fresh({}).map(a=>a.id),before.map(a=>a.id));
  assert.equal(fresh({seaLevel:5}).length,0);
  assert.equal(fresh({land:flat(0)}).length,0);
  const empty=ecology();
  for(const bin of carrionBins)empty.carrionBudget[bin]=0;
  assert.equal(fresh({ecology:empty,land:flat()}).length,0);
  changeFood(empty,'wrack',key,-1);
  assert.equal(fresh({ecology:empty,land:flat(.32,0)}).length,0);
 }
 near(edibleScraps(e,key),stock);
});

test('observed meals advance a finite local share of background losses, including after restore',()=>{
 const e=ecology(),b=e.carrionBudget;
 const total=()=>carrionBins.reduce((v,k)=>v+b[k],0);
 const before=total(),local=edibleScraps(e,key),stage=e.energyFlow.stageExported;
 const meal=takeScraps(e,key,1);
 assert.ok(meal>0&&edibleScraps(e,key)<local);
 near(meal,local*.1*.0024/PATCH_COUNT);
 near(takeScraps(e,key,1));
 near(total(),before-meal);
 near(e.energyFlow.stageExported,stage+meal);
 const restored=ecology();
 restored.restore(copy(e.snapshot()));
 near(takeScraps(restored,key,.1));
 const previous=e.energyFlow.replacedFeeding;
 for(const r of [e,restored]){
  advanceCarrion(r,.1,0,{effectiveDatumM:-1});
  near(r.energyFlow.replacedFeeding-previous,meal,meal*.002);
  near(r.shoreBalance().carrionError);
  for(const [i,k] of carrionBins.entries())near(r.carrionBudget[k],r.carrionBudget.elevations[i].reduce((a,b)=>a+b,0));
 }
 near(edibleScraps(e,key),edibleScraps(restored,key));
 const clear=ecology();
 clear.resources.wrack=0;
 near(takeScraps(clear,key,.1));
 advanceCarrion(clear,.1,0,{effectiveDatumM:-1});
 near(clear.carrionBudget.visitorExport??0);
});

test('a turn, a supported bite and a loss of support use the actual mouth on either body',()=>{
 for(const [group,visitor] of species){
  const a=copy(first.sector[group].find(live));
  const e=ecology(),L=a.size,land=flat(),pose=visitor===springtails?springtailPose:beetlePose;
  const car={x:a.x,z:a.z,yaw:0,deathOrder:5,nutrition:.7,ttl:40,unitMass:.008,len:.134,width:.047,height:.034};
  const field={land,ecology:e,time:0,bioHours:0,seaLevel:0,hiddenRemains:[car]};
  const mass=e.energyFlow.carrion=car.unitMass*car.nutrition,prior=e.energyFlow.exported;
  Object.assign(a,{stride:null,yaw:.91,vx:0,vy:0,vz:0,x:car.x-strandAxes(car).hl-1.25*L,bed:1,
   y:1+(visitor===springtails?.131:.234)*L});
  const target=nearbyRemains(a,field,L);
  assert.ok(target.gap(a.x,a.y,a.z)>0);
  assert.ok(target.gap(car.x-.024,1.002,car.z)<0);
  car.yaw=Math.PI/2;
  assert.ok((nearbyRemains({...a,x:car.x-.017},field,L)?.gap(car.x-.024,1.002,car.z)??1)>0);
  car.yaw=0;
  assert.equal(nearbyRemains(a,{...field,seaLevel:1.1},L),undefined);
  car.subtidal=true;
  assert.equal(nearbyRemains(a,field,L),undefined);
  car.subtidal=false;
  let bend=0;
  for(let i=1;i<=120;i++){
   const last=a.yaw;
   visitor.step([a],1/60,{...field,time:i/60});
   assert.ok(Math.abs(Math.sin(a.yaw-last))<.3);
   const {jaw,turn}=pose(a,L);
   assert.ok(jaw.every(Number.isFinite));
   bend=Math.max(bend,Math.abs(turn));
   if(i===1)near(e.energyFlow.carrion,mass);
  }
  assert.ok(bend>.03&&a.stride.contacts>0&&a.stride.feet.length===6);
  assert.equal(a.attention.id,'remains/5');
  assert.ok(car.nutrition<.7,group+' did not bite');
  near(e.energyFlow.carrion,car.nutrition*car.unitMass);
  near(e.energyFlow.exported-prior,mass-e.energyFlow.carrion);
  const before=car.nutrition,y=a.y;
  visitor.step([a],1/60,{...field,time:2.02,land:{...land,height:()=>.6}});
  assert.ok(a.y<y&&!a.stride.contacts&&!a.feeding);
  near(car.nutrition,before);
 }
});

test('at night a beetle catching fly larvae shares the other wrack hunters’ allowance',()=>{
 const a=copy(first.sector.carrionBeetles.find(a=>live(a)&&a.feeding));
 const e=ecology(),b=e.flierBudgets.kelpFlies;
 const field={...first,ecology:e,land:{height:()=>a.bed,environment:()=>({moisture:.22}),climate:{...climate,solarHour:0}}};
 const initial=localStock(e,'kelpFlies.young',key);
 for(let i=1;i<=30;i++)carrionBeetles.step([a],1/30,{...field,time:i/30});
 assert.equal(a.feeding,'kelpFlies.young');
 assert.ok(b.wrackHunt.observed>0&&initial>localStock(e,'kelpFlies.young',key));
 near(takeWrackPrey(e,key,0));
 near(e.flierBalance('kelpFlies'));
});

test('an ongoing visit and a fresh survey agree at matched phases through the first step',t=>{
 const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
 function measures(rows){
  const animals=rows.filter(live);
  const distances=animals.map(a=>Math.hypot(a.x-a.homeX,a.z-a.homeZ)/a.size);
  const avg=mean(distances);
  return [animals.length,avg,Math.sqrt(mean(distances.map(v=>(v-avg)**2))),
   mean(animals.map(a=>a.stride.contacts)),mean(animals.map(a=>Number(!!a.feeding))),
   mean(animals.map((a,i)=>(distances[i]-avg)*a.offset))];
 }
 const field={land:flat(),ecology:first.ecology,seaLevel:0,elapsedHours:0};
 for(const [group,visitor] of species){
  const row=surveySite(first.sector[group].find(live)),rng=randomSequence(412);
  const generated=Array.from({length:96},(_,i)=>({...row,site:'survey/'+i,
   seed:rng()*4294967296>>>0,interval:.25+.19*rng(),offset:rng()}));
  const running=structuredClone(generated);
  tick(visitor,running,field,-10,0);
  for(let i=1;i<=300;i++)tick(visitor,running,field,(i-300)/30);
  tick(visitor,generated,field,0,0);
  for(const dt of [0,1/30]){
   if(dt)for(const rows of [running,generated])tick(visitor,rows,field,dt);
   assert.deepEqual(generated.filter(live).map(a=>a.id),running.filter(live).map(a=>a.id));
   const now=measures(generated),control=measures(running);
   t.diagnostic(JSON.stringify({group,dt,now,control}));
   assert.ok(now[0]>10&&now[4]>0&&now[4]<1);
   now.forEach((v,i)=>near(v,control[i],[1,.09,.12,.72,.075,.046][i]));
  }
 }
 near(first.ecology.carrionBudget.visitorExport??0);
});

test('each visitor survives a physical carry between patches, save, return and release',()=>{
 const {sim,land,ecology:e}=coast(),other='gulf:5';
 sim.spawnSector(5,land,'gulf');
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const [group,visitor] of species){
  const sites=sim.sectorRecords.get(key)[group],a=sites.find(live),slot=sites.indexOf(a);
  const q=a.stride.tail?.nodes.at(-2)??a;
  assert.equal(hand.beginGrab(new Vector3(q.x,q.y,q.z),.0001),1);
  assert.ok(a.carried);
  const [x,z]=worldAtShore(land,21,group==='springtails'?256:260),y=land.height(x,z)+.06;
  hand.moveGrab(new Vector3(x,y,z),new Vector3(.02,.01,.01));
  hand.endGrab();
  const destination=()=>sim.sectorRecords.get(other)[group];
  assert.equal(destination().at(-1),a);
  assert.ok(!sites[slot].present&&a.releaseAlarm&&a.handMemory&&a.stride.feet.every(f=>!f.plant));
  const original=copy(a);
  sim.restorePopulation(copy(sim.populationSnapshot()),land,e);
  const b=destination().at(-1);
  assert.deepEqual(copy(b),original);
  const field={land,ecology:e,seaLevel:0};
  for(let i=1;i<=26;i++){
   for(const animal of [b,original])tick(visitor,[animal],field,i/60,1/60);
   if(i===1)assert.ok(!b.stride.contacts&&b.state==='evading');
  }
  assert.deepEqual(copy(b),original);
  assert.ok(b.y<y&&b.stride.contacts>0&&b.foodSector===other);
  const saved={hour:0,[group]:[copy(b)]};
  archiveSites(saved,land,0,0);
  const revisit=t=>{
   const rows=returnSites({...sim,time:t},land,other,saved,group,0);
   tick(visitor,rows,field,t,0);
   return copy(rows);
  };
  assert.deepEqual(revisit(0),[copy(b)]);
  const back=revisit(.15);
  assert.equal(back[0].id,a.id);
  assert.deepEqual(back,revisit(.15));
  assert.ok(Math.hypot(back[0].x-b.x,back[0].z-b.z)>0);
  assert.equal([...sim.sectorRecords.values()].flatMap(r=>r[group]??[]).filter(p=>p.id===a.id).length,1);
 }
});

test('local and worker decisions agree on poses, feeding and the strand inventory',()=>{
 const {sim,ecology:eco,land}=coast();
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const worker=new DecisionWorld({seed,climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:climate.prevailingWindSpeed,
  heading:climate.prevailingWindHeading},climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const motions=s=>species.map(([group])=>s.sectorRecords.get(key)[group].filter(live).map(a=>[
  a.id,a.x,a.y,a.z,a.yaw,a.feeding,a.attention?.id,a.stride.contacts,
  ...a.stride.tail?.nodes.map(p=>[p.x,p.y,p.z])??[]
 ]));
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  const local=motions(sim);
  assert.ok(local.every(g=>g.length>0));
  assert.deepEqual(motions(worker.root.sim),local);
  near(edibleScraps(eco,key),edibleScraps(worker.root.eco,key));
  near(eco.shoreBalance().carrionError);
 }
});

test('new landings restore foraging after local wrack loss on an unvisited beach',t=>{
 const e=ecology(),field={ecology:e,land:flat(),seaLevel:0};
 function census(){
  return species.map(([group,visitor])=>{
   const rows=first.sector[group].map(surveySite);
   tick(visitor,rows,field,0,0);
   return rows.filter(live).length;
  });
 }
 const remote=edibleScraps(e,'gulf:12'),before=census();
 assert.ok(before.every(n=>n>0));
 assert.ok(e.burnWrack(key,undefined,1)>0);
 near(edibleScraps(e,key));
 near(edibleScraps(e,'gulf:12'),remote);
 assert.deepEqual(census(),[0,0]);
 for(let h=0;h<48;h++){
  e.step(1,{...climate,solarHour:(climate.solarHour+h)%24,dayOfYear:climate.dayOfYear+Math.floor((climate.solarHour+h)/24)},
   {speed:5,heading:65},null,{dated:true});
  for(const residual of Object.values(e.shoreBalance()))near(residual,0,1e-8);
 }
 const after=census();
 t.diagnostic(JSON.stringify({before,after,scraps:edibleScraps(e,key)}));
 assert.ok(edibleScraps(e,key)>0&&after.every(n=>n>0));
});
