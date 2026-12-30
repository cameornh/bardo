import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {Vector3,Ray,Scene} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,worldAtShore,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {meadowSite,brackishShare,fineRunners} from '../src/asset-studio/submerged-cover.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';
import {grabBodies} from '../src/asset-studio/sphere-grip.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {barrierIndex} from '../src/asset-studio/wildlife-barriers.js';
import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {pipePoint,dorsalForce,pipeRation,swimPipefish,surveyPipefish} from '../src/asset-studio/gulf-pipefish.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import archive from '../src/asset-studio/island-shore/coastal-history.json' with {type:'json'};

const island=()=>new Wetland(2187,undefined,null,1,initialRunup);
const point=a=>new Vector3(a.x,a.y,a.z);
const wind={speed:2,x:1,z:1};
const fish=sim=>sim.agents.filter(a=>a.pipe&&a.alive!==false);
const saved=value=>JSON.parse(JSON.stringify(value));
const pose=sim=>saved(fish(sim).map(a=>[a.sectorKey,a.x,a.y,a.z,a.yaw,a.pitch,a.vx,a.vy,a.vz,a.pipe,a.attention,a.feedTimer,a.satiation,a.energy]));
function beach(){
 const land=island(),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const tick=()=>{
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
 };
 return {sim,land,eco,a:fish(sim)[0],tick};
}

test('fine runners divide existing cover according to salinity and depth on both shores',t=>{
 const land=island();
 const share=d=>{
  let area=0,fine=0;
  for(let i=-200;i<200;i+=2){
   const b=meadowSite(land,...worldAtShore(land,d,i));
   if(!b.cover)continue;
   area+=b.cover;
   fine+=b.cover*(b.widgeon??0)/(b.turtle+b.shoal+b.manatee+(b.widgeon??0));
  }
  assert.ok(area>0);
  return fine/area;
 };
 const lagoon=share(246),bay=share(275),gulf=share(-31);
 t.diagnostic(JSON.stringify({lagoon,bay,gulf}));
 assert.ok(lagoon>bay*2&&bay>0);
 assert.equal(gulf,0);
 assert.equal(brackishShare(.43,2),0);
 const patch=fineRunners({shoal:1},brackishShare(.61,.55));
 assert.ok(patch.widgeon>0&&patch.shoal>0);
 assert.equal(patch.shoal+patch.widgeon,1);
 const p=worldAtShore(land,246,24);
 assert.equal(meadowSite(land,...p,-4).cover,0);
 assert.equal(meadowSite(land,...p,-.6,.45).cover,0);
 const earlier=island();earlier.barrierRunup=0;
 assert.equal(meadowSite(earlier,...p,-.6,.01).widgeon,undefined);
});

test('the lagoon transect has separate grippable widgeon leaves with transported fragments',t=>{
 const land=island(),sand={height:(x,z)=>land.height(x,z),version:0,offset:()=>0};
 const pools={get:()=>({d:1}),fluidLoad(){}},sea={height:()=>0,flow:()=>({x:.21,z:.03}),time:2,pools};
 const sim={sandTerrain:sand,pondSea:sea,shore:{land,pools,trackShore(){}},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 sim.shore.props=props;props.land=land;
 const id='widgeon-grass';
 const {target:[x,,z]}=props.habitatView(land,land.regionalView('lagoon').target,id);
 const key=[x,z].map(v=>Math.floor(v/REED_TILE)).join(',');
 const tile=props._loadTile(key,land,sand);
 const g=tile.items.find(it=>it.materialId===id&&it.x===x&&it.z===z).anchor;
 const ray=new Ray(new Vector3(g.x,g.baseH+.5,g.z),new Vector3(0,-1,0));
 const tips=pickLeaves(props,tile,tile.groups[g.id],ray);
 assert.ok(tips.size>1);
 const [slot,tip]=[...tips].sort(([,a],[,b])=>b.cy-a.cy)[0];
 const p=new Vector3(tip.cx,tip.cy,tip.cz),target=tile.groups[g.id];
 grabBodies(sim,p,.04,{point:p,propGroup:target},true);
 assert.equal(props.beginGrab(p,.04,target,slot),1);
 for(let i=0;i<=20;i++)props.moveGrab(p.clone().add(new Vector3(0,.018*i,0)));
 assert.ok(props.hand[0].st.torn);
 props.endGrab();
 assert.ok(missingLeaf(tile,tile.ellipsoids[slot]));
 assert.equal(tile.plucked.size,1);
 assert.ok([...tips.keys()].some(k=>!missingLeaf(tile,tile.ellipsoids[k])));
 const fragment=tile.groups.at(-1),start=fragment.x;
 assert.ok(fragment.manual.falling);
 for(let i=0;i<20;i++){sea.time+=1/24;props.stepDynamic(1/24,land,sand);}
 assert.ok(fragment.x>start+.035);
});

test('a travelling fin wave drives thrust and the moving water receives the opposite impulse',()=>{
 const wave={wave:.9,amplitude:.8,frequency:56};
 const forward=dorsalForce(wave,.1,0,0).push;
 assert.ok(forward>0);
 assert.equal(dorsalForce({...wave,frequency:-56},.1,0,0).push,-forward);
 assert.equal(dorsalForce({...wave,amplitude:0},.1,0,0).push,0);
 const {land,a,eco}=beach();
 const ctx={land,ecology:eco,seaLevel:0,time:0,sea:{flow:()=>({x:.24,z:.11})}};
 const exchange=new WaterExchange(ctx,.05);
 const start=[a.vx,a.vy,a.vz],m=animalMass(a),yaw=a.yaw,neck=a.pipe.neck,angles=a.pipe.tail.map(q=>q.angle);
 a.bearing=a.yaw+1.2;a.stateTimer=1;
 swimPipefish(a,.05,{...ctx,exchange});
 assert.ok(Math.abs(a.yaw-yaw)<.2&&a.pipe.neck>neck);
 // A head already turned left takes time to cross the centreline.
 const firstTurn=a.pipe.turn;
 assert.notDeepEqual(a.pipe.tail.map(q=>q.angle),angles);
 const [cell]=exchange.cells.values();
 assert.ok(Math.abs(cell.jx)>1e-10);
 for(const [i,k] of ['x','y','z'].entries())assert.ok(Math.abs(cell['j'+k]+m*(a['v'+k]-start[i]))<1e-11);
 assert.ok(a.attention);
 const tip=pipePoint(a,.5);
 assert.ok(tip.y>a.bedY&&tip.y<0);
 swimPipefish(a,.05,{...ctx,exchange});
 assert.ok(a.pipe.neck>0&&a.pipe.turn>firstTurn);
});

test('only light, oxygen and prey within reach of the snout support a meal',()=>{
 const {land,eco,a}=beach();
 const ctx={land,ecology:eco,time:0,seaLevel:0,marineLight:1};
 const meal=(overrides={})=>pipeRation(a,{...ctx,...overrides},0);
 assert.ok(meal()>0);
 assert.equal(meal({marineLight:0}),0);
 assert.equal(meal({ecology:{foodAt:()=>.02,canopyAt:()=>.15}}),0);
 for(const id of ['marineOxygen','meiofauna']){
  const ecology=Object.create(eco);
  ecology.foodAt=(key,sector)=>key===id?.02:eco.foodAt(key,sector);
  assert.equal(meal({ecology}),0);
 }
 const y=a.y;
 a.y+=.4;assert.equal(meal(),0);a.y=y;
 const key=a.foodSector??a.sectorKey;
 const prey=eco.foodAt('meiofauna',key),stock=eco.foodAt(a.guild,key);
 const net=eco.marineBalance();
 a.feedTimer=0;
 stepBedAnimal(a,.025,ctx);
 assert.ok(eco.foodAt('meiofauna',key)<prey&&eco.foodAt(a.guild,key)>stock);
 assert.equal(a.state,'feeding');
 assert.ok(a.feedTimer>0);
 assert.ok(Math.abs(eco.marineBalance()-net)<1e-10);
});

test('first census samples the local feeding day without charging past meals twice',t=>{
 const {a,eco,land}=beach();
 eco.restore(regionalSample(2187,181).state);
 land.climate={...land.climate,dayOfYear:181};
 const before=saved(eco.marineBudget),key=a.foodSector??a.sectorKey;
 const prey=eco.foodAt('meiofauna',key);
 const history=(solarHour,meadow=eco)=>{
  land.climate={...land.climate,solarHour};
  const b={...a,energy:.65,satiation:.4,age:50};
  surveyPipefish(b,land,0,meadow);
  return b;
 };
 const barren=Object.create(eco);
 barren.foodAt=(k,s)=>k==='meiofauna'?.02:eco.foodAt(k,s);
 const dawn=history(4),day=history(14),starved=history(14,barren);
 t.diagnostic(JSON.stringify([dawn,day,starved].map(p=>[p.energy,p.satiation,p.feedTimer])));
 assert.ok(day.energy>dawn.energy&&dawn.energy>starved.energy);
 assert.equal(dawn.satiation,0);
 assert.equal(dawn.feedTimer,0);
 assert.equal(starved.feedTimer,0);
 assert.ok(day.feedTimer>0&&day.satiation<.1);
 assert.equal(eco.foodAt('meiofauna',key),prey);
 assert.deepEqual(saved(eco.marineBudget),before);
});

test('pipefish attention, fin and tail advance identically on the worker and survive a change of detail',()=>{
 const {sim,land,eco,a,tick}=beach();
 const root=new WildlifeState().encode({sim,eco});
 const worker=new DecisionWorld({state:structuredClone(root),seed:land.seed,climate:land.climate,
  material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const before=pose(sim);
 const vp=smallWildlifeView(sim,land,a.speciesId,a);
 assert.equal(vp.grounded,false);
 assert.deepEqual(vp.target,[a.x,a.y,a.z]);
 const draw=pixels=>{
  let span;
  const rows=collectFaunaEllipsoids(sim,new Vector3(...vp.position),3,[],null,(owner,i,j)=>{
   if(owner===a)span=[i,j];
  },1,pixels);
  assert.ok(span&&span[1]>span[0]);
  assert.ok(rows.slice(...span).every(e=>e.bedAligned&&Number.isFinite(e.cy)&&Math.abs(e.cy-a.y)<a.len*.5));
  return span[1]-span[0];
 };
 assert.ok(draw(1800)>draw(9));
 assert.deepEqual(pose(sim),before);
 for(let i=1;i<=8;i++){tick();worker.step({...input,dt:.05,tick:i});}
 assert.deepEqual(pose(sim),pose(worker.root.sim));
 assert.notDeepEqual(pose(sim),before);
 assert.ok(point(a).distanceTo(new Vector3(...before[0].slice(1,4)))>.0001);
});

test('a held pipefish struggles, escapes in the water and keeps its identity on restore and travel',()=>{
 const {sim,land,eco,a,tick}=beach();
 sim.agents=[a];
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=point(a),goal=p.clone().add(new Vector3(.12,.22,0));
 assert.equal(fauna.beginGrab(p,.006),1);
 assert.equal(fauna.hand[0].animal,a);
 const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
 const force=new Vector3(30,0,0);
 grip.struggle(force,{velocity:new Vector3()},1/60);
 fauna.moveGrab(goal);
 assert.ok(a.carried&&a.fear===1&&force.x<30);
 assert.ok(point(a).distanceTo(p)>.05);
 release();fauna.endGrab();
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried);
 const dropped=point(a);
 tick();
 assert.ok(point(a).distanceTo(dropped)>0&&a.y>a.bedY+.1);
 assert.equal(a.state,'escaping');
 const before=pose(sim),census=saved(sim.populationSnapshot());
 sim.restorePopulation(census,land,eco);
 assert.deepEqual(pose(sim),before);
 const key=a.sectorKey;
 const travel=along=>sim.ensureSectorsAround(...worldAtShore(land,-12,along),land);
 travel(864);
 assert.ok(!fish(sim).some(b=>b.sectorKey===key));
 const away=saved(sim.populationSnapshot());
 const home=()=>{
  travel(12);
  const local=fish(sim).filter(b=>b.sectorKey===key);
  assert.equal(local.length,1);
  const b=local[0];
  assert.equal(b.satiation,a.satiation);
  assert.ok(b.y<0&&b.y>land.height(b.x,b.z));
  return [b.x,b.y,b.z,b.pipe];
 };
 const after=home();
 sim.restorePopulation(away,land,eco);
 assert.deepEqual(home(),after);
});

test('an empty census stays empty while a pre-pipefish save gets its first survey once',()=>{
 const {sim,land,eco,a}=beach();
 a.alive=false;
 const empty=saved(sim.populationSnapshot());
 sim.restorePopulation(empty,land,eco);
 assert.equal(fish(sim).length,0);
 const prior=saved(empty);
 for(const [,rec] of prior.active)delete rec.pipeSurvey;
 sim.restorePopulation(prior,land,eco);
 assert.equal(fish(sim).length,1);
 sim.restorePopulation(saved(sim.populationSnapshot()),land,eco);
 assert.equal(fish(sim).length,1);
});

test('seasonal histories retain both pipefish and prey through every sampled year',t=>{
 for(const [i,row] of archive.samples.entries()){
  const series=row.map(v=>JSON.parse(gunzipSync(Buffer.from(v,'base64'))).resources);
  const range=id=>{
   const stocks=series.map(r=>r[id]-.02);
   const low=Math.min(...stocks),high=Math.max(...stocks);
   assert.ok(low>0&&high>low);
   return [low,high];
  };
  t.diagnostic(JSON.stringify({seed:archive.seeds[i],fish:range('gulfPipefish'),prey:range('meiofauna')}));
 }
});

test('a tail-first collision arrests a drift without snapping the head around',()=>{
 const {a,eco}=beach();
 const land={height:()=>-1};
 Object.assign(a,{x:0,y:-.94,z:0,vx:-.32,vy:0,vz:0,pitch:0,yaw:0,bearing:0,stateTimer:1});
 for(const q of a.pipe.tail)q.angle=q.rate=0;
 a.pipe.turn=0;
 const tail=pipePoint(a,-.5),r=.002;
 const obstacle={...tail,x:tail.x-.01,hx:r,hy:r,hz:r,g:{radius:r}};
 const run=shellField=>{
  const p=structuredClone(a);
  swimPipefish(p,.05,{land,ecology:eco,seaLevel:0,time:0,shellField});
  return p;
 };
 const hit=run(barrierIndex([obstacle]));
 assert.equal(hit.x,0);assert.equal(hit.yaw,0);assert.equal(hit.vx,0);
 assert.ok(run(barrierIndex([{...obstacle,z:.04}])).x<-.01);
 assert.equal(run().yaw,run(barrierIndex([])).yaw);
});

test('a regional step can exhaust prey only once and stops feeding in the dark or without blades',()=>{
 const run=(sun=1,grass=.7,prey=.08)=>{
  const e=new CoastalEcologySim({naturalOrigins:true});
  Object.assign(e.resources,{gulfPipefish:.1,marineOxygen:.83,meiofauna:prey});
  e.cycles.seagrassHealth=grass;
  e.marineBudget=marineBudget(e);
  advancePlankton(e,.25,{...e.forcing(),marineLight:sun,waterTempFactor:1},0);
  assert.ok(Math.abs(e.marineBalance())<1e-10&&e.resources.meiofauna>=.02-1e-10);
  return e.marineBudget.pipefishFeeding;
 };
 assert.ok(run()>0);
 assert.equal(run(0),0);
 assert.equal(run(1,.15),0);
 assert.equal(run(1,.7,.02),0);
});
