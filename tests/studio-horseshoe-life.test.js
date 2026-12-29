import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {setInstar,growCuticle,incubate,spawningIntent,instarDays} from '../src/asset-studio/horseshoe-life.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {walkerPoint,horseshoe,tailPose} from '../src/asset-studio/benthic-walker.js';
import {bedAnimals} from '../src/asset-studio/coastal-bed-stocks.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const wind={x:0,z:1,speed:0};
function inlet(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,ecology:eco,sketchWildlife:true});
 sim.spawnSector(0,land,'bay');
 land.climate.dayOfYear=96;
 eco.waterTempC=25;
 eco.tide={astroTideM:.16,tideRateMPerHr:0,springNeap:1,waveRunupM:.084};
 const sea={seaLevel:.16,height:()=>sea.seaLevel,flow:()=>({x:0,z:0})};
 const ctx={ecology:eco,land,sea,seaLevel:.16,alongWorldFn:()=>24,bioHours:0,time:0};
 return {eco,land,sim,sea,ctx,crabs:sim.agents.filter(a=>a.walk)};
}

test('high tide recruits from a real pair on a surveyed beach, through a buried clutch and a tailless instar',()=>{
 const {land,sim,eco,sea,ctx,crabs}=inlet();
 const [male,female]=crabs,start=female.x;
 sim.agents=crabs;
 const life=eco.benthicBrood;
 for(let i=0;i<1900&&!life.clutches.length;i++){
  eco.ecoHours+=.004;
  sim._recruitClock=0; // keep the rest of the community out of this contact test
  sim.step(.05,land,wind,sea,eco);
 }
 assert.equal(life.clutches.length,1);
 const [eggs]=life.clutches;
 assert.ok(Math.abs(start-female.x)>1&&life.embryos>0);
 near(land.height(eggs.x,eggs.z)-eggs.y,.105);
 assert.ok(Math.hypot(female.x-male.x,female.z-male.z)<.36*(female.len+male.len));
 assert.ok(female.spawnAfter>sim.bioHours);
 near(eco.marineBalance(),0);
 const saved=JSON.parse(JSON.stringify(eco.snapshot()));
 const positions=eggs.patches.map(({x,z})=>[x,z]);
 assert.ok(positions.length>1);
 // A clutch lost to excavation returns to the sediment.
 incubate(sim,{...ctx,sea:null,seaLevel:-1,land:{height:()=>eggs.y-.085}},72);
 assert.equal(life.failed,positions.length);near(life.embryos,0);near(eco.marineBalance(),0);
 eco.restore(saved);
 assert.deepEqual(eco.benthicBrood,saved.benthicBrood);
 const brood=eco.benthicBrood;
 incubate(sim,ctx,24*7);
 assert.equal(brood.hatched,0);
 sea.seaLevel=-.19;
 incubate(sim,ctx,24*18);
 assert.equal(brood.hatched,0);
 sea.seaLevel=.16;
 incubate(sim,ctx,1);
 assert.ok(brood.hatched>1);
 assert.equal(brood.hatched+brood.failed,positions.length);
 const live=sim.agents.filter(a=>a.lifeStage==='larva');
 assert.equal(new Set(live.map(a=>a.id)).size,brood.hatched);
 assert.equal(brood.clutches.length,0);near(brood.embryos,0);
 const larva=sim.agents.find(a=>a.lifeStage==='larva');
 assert.ok(larva&&larva.walk&&larva.id!==female.id&&larva.id!==male.id);
 for(const a of live)assert.ok(positions.some(([x,z])=>x===a.x&&z===a.z));
 const pose=tailPose(larva.walk);
 pose.tip.forEach((v,i)=>near(v,pose.root[i]));
 const len=larva.len*larva.sizeScale;
 assert.ok(len<.009);
 const floor=land.height(larva.x,larva.z);
 growCuticle(larva,eco,24*21,floor,.16,land);
 assert.equal(larva.lifeStage,'juvenile');
 assert.ok(larva.walk.tailScale>0&&larva.walk.tailScale<1);
 near(brood.casts.at(-1).len,len);
 assert.equal(brood.casts.at(-1).tailScale,0);
 near(eco.marineBalance(),0);
});

test('pairing needs an available male, contact with the bed and a favorable tide',()=>{
 const {ctx,eco,crabs:[male,a]}=inlet();
 const floor=ctx.seaLevel-.12*a.len;
 Object.assign(male,{x:a.x-.27,z:a.z,y:a.y,yaw:0});
 a.yaw=Math.PI;
 male.walk.contacts=a.walk.contacts=8;
 const tryNest=()=>{
  spawningIntent(male,.2,ctx,floor,.16);
  spawningIntent(a,.2,ctx,floor,.16);
  return a.pairing?.seconds??0;
 };
 ctx.nearList=()=>[];
 assert.equal(tryNest(),0);
 ctx.nearList=()=>[a,male];
 male.carried=true;assert.equal(tryNest(),0);
 male.carried=false;male.walk.contacts=0;assert.equal(tryNest(),0);
 male.walk.contacts=7;eco.tide.astroTideM=-.12;assert.equal(tryNest(),0);
 eco.tide.astroTideM=.16;near(tryNest(),.2);
 male.releaseAlarm={};assert.equal(tryNest(),0);
});

test('young animals can be lifted and released, and retain their growth through a save and a trip',()=>{
 const {land,sim,eco,sea,crabs}=inlet();
 const a=crabs.find(a=>a.lifeStage==='juvenile');
 const form=p=>[p.sex,p.len,p.instar,p.sizeScale,p.moltProgress,p.walk.tailScale];
 const original=form(a),previous=structuredClone(eco.benthicBrood.casts);
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const point=new Vector3(a.x,a.y,a.z);
 assert.equal(hand.beginGrab(point,.003),1);
 hand.moveGrab(point.add(new Vector3(.05,.1,0)));
 assert.ok(a.carried);
 growCuticle(a,eco,24*500,land.height(a.x,a.z),.16,land);
 assert.deepEqual(form(a),original);
 hand.endGrab();
 assert.ok(a.falling&&a.releaseAlarm);
 for(let i=0;i<8;i++){eco.ecoHours+=.004;sim.step(.05,land,wind,sea,eco);}
 const expected=form(a);
 const find=()=>sim.agents.find(b=>b.walk&&b.sectorKey==='bay:0'&&b.lifeStage==='juvenile');
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 assert.deepEqual(form(find()),expected);
 assert.deepEqual(eco.benthicBrood.casts,previous);
 sim.ensureSectorsAround(...worldAtShore(land,-12,864),land);
 assert.equal(find(),undefined);
 sim.time+=60;
 sim.ensureSectorsAround(...worldAtShore(land,270,24),land);
 assert.deepEqual(form(find()),expected);
});

test('molt requires growth, oxygen, immersion and clearance, and stops at maturity',()=>{
 const {crabs,eco,land}=inlet();
 const a=crabs.find(a=>a.lifeStage==='juvenile'),old=a.sizeScale;
 const bed=land.height(a.x,a.z),progress=a.moltProgress;
 const molt=()=>growCuticle(a,eco,24*600,bed,.16,land);
 a.energy=.1;molt();near(a.moltProgress,progress);
 a.energy=.95;growCuticle(a,eco,24*600,bed,bed-.01,land);near(a.moltProgress,progress);
 const oxygen=eco.foodAt;
 eco.foodAt=()=>.02;molt();near(a.moltProgress,progress);
 eco.foodAt=oxygen;
 growCuticle(a,eco,24*600,bed,a.y+.00001,land);near(a.sizeScale,old);
 const first=a.instar,start=eco.benthicBrood.casts.length;
 while(a.lifeStage!=='adult'&&a.instar<=instarDays.length){
  a.energy=.95;
  const stage=a.instar;
  molt();
  assert.equal(a.instar,stage+1);
 }
 assert.equal(a.lifeStage,'adult');near(a.sizeScale,1);
 molt();
 const life=eco.benthicBrood;
 assert.equal(life.casts.length-start,a.instar-first);
 assert.ok(life.cuticle>0);
 near(eco.marineBalance(),0);
});

test('shed shields become one persistent, mobile shell at the old scale',t=>{
 const {land,sim,eco,sea,crabs}=inlet(),a=crabs.at(-1);
 const {x,z}=a,len=a.sizeScale*a.len;
 const prior=structuredClone(eco.benthicBrood.casts);
 assert.equal(prior.length,1);
 assert.equal(prior[0].stage,a.instar-1);
 assert.ok(prior[0].len<len);
 a.energy=.98;a.moltProgress=1;
 const graph=new WildlifeState();
 const worker=new DecisionWorld({state:structuredClone(graph.encode({sim,eco})),seed:land.seed,
  climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,
  props:{assets:[],placed:[]},barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x,z}}},{},wind);
 for(let tick=1;tick<=3;tick++)worker.step({...input,liveShore:true,dt:.05,tick});
 graph.apply(structuredClone(worker.graph.encode(worker.root)));
 assert.equal(eco.benthicBrood.casts.length,prior.length+1);
 assert.ok(a.softHours>0&&a.sizeScale*a.len>len);
 eco.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true,sea},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=eco;
 const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
 const tile=props._loadTile(key,land);
 props.syncEmptyShells(land,null,stones);
 const count=tile.groups.length;
 props.syncEmptyShells(land,null,stones);
 const fresh=g=>g.exuvia?.serial===eco.benthicBrood.casts.at(-1).serial;
 assert.equal(tile.groups.filter(fresh).length,1);
 const body=stones.body(tile.groups.find(fresh));
 assert.ok(body);
 props.tiles.clear();
 const reloaded=props._loadTile(key,land),g=reloaded.groups.find(fresh);
 assert.equal(reloaded.groups.length,count);
 assert.equal(stones.body(g),body);
 near(g.exuvia.len,len);
 const e=reloaded.ellipsoids[g.indices[0]];
 const point=new Vector3(e.cx,e.cy,e.cz);
 assert.equal(props.beginGrab(point,.008,g),1);
 props.moveGrab(point.add(new Vector3(0,.25,0)));
 assert.ok(g.manual.dy>.20);
 props.endGrab();
 assert.ok(!g.manual.held);
});

test('live prey are size limited, the first instar lives on yolk and juveniles also sift',()=>{
 const {crabs,eco,ctx}=inlet();
 const a=crabs[0];
 eco.tide=null;
 Object.assign(a,{y:.5*a.height,x:0,z:0,yaw:0,feedTimer:0,satiation:.1});
 const hunt={...ctx,land:{height:()=>0},nearList:()=>[]};
 for(const guild in bedAnimals.find(s=>s.walker).prey){
  const s=bedAnimals.find(b=>b.pool===guild);
  const prey={...walkerPoint(a,...horseshoe.mouth),id:62,guild,len:s.span,width:s.span*s.width,height:s.span*s.height,alive:true};
  hunt.nearList=kind=>kind==='bedPrey'?[prey]:[];
  a.feedTimer=0;a.satiation=.1;
  const stock=eco.resources[guild];
  stepBedAnimal(a,.02,hunt);
  assert.equal(prey.deathCause,'predation',guild);
  assert.ok(eco.resources[guild]<stock,guild);
 }
 setInstar(a,0);a.y=.5*a.height*a.sizeScale;a.satiation=.1;a.feedTimer=0;
 const stock=eco.resources.meiofauna;
 stepBedAnimal(a,.02,hunt);
 near(eco.resources.meiofauna,stock);
 setInstar(a,1);a.y=.5*a.height*a.sizeScale;
 const large={...walkerPoint(a,...horseshoe.mouth),guild:'clamWorms',alive:true,width:.012,height:.01};
 hunt.nearList=()=>[large];
 stepBedAnimal(a,.02,hunt);
 assert.ok(large.alive&&eco.resources.meiofauna<stock);
 near(eco.marineBalance(),0);
});

test('an immersed clutch can hatch while its sector is away and settle once on return',()=>{
 const {sim,eco,land,ctx,crabs}=inlet(),a=crabs.at(-1);
 const {x,z}=a;
 const mass=1e-6;
 eco.resources.horseshoeCrabs-=mass;
 eco.benthicBrood.embryos+=mass;
 eco.benthicBrood.clutches.push({x,z,y:land.height(x,z)-.105,mass,exposure:0,heat:24*20,key:'bay:0'});
 sim.ensureSectorsAround(...worldAtShore(land,-12,864),land);
 assert.ok(sim.archive.has('bay:0'));
 incubate(sim,ctx,24*3);
 const count=eco.benthicBrood.hatched;
 assert.ok(count>1);
 assert.equal(sim.archive.get('bay:0').bedHatches.length,count);
 near(eco.marineBalance(),0);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 sim.time+=64;
 sim.bioHours+=4;
 sim.ensureSectorsAround(...worldAtShore(land,270,24),land);
 const returned=sim.agents.filter(a=>a.walk&&a.lifeStage==='larva'&&a.sectorKey==='bay:0');
 assert.equal(returned.length,count);
 assert.equal(new Set(returned.map(a=>a.id)).size,count);
 assert.equal(returned[0].age,4);
 assert.ok(returned[0].moltProgress>0);
 near(eco.marineBalance(),0);
});

test('a hungry adult can sift when macrofauna are absent but cannot feed from exhausted sediment',()=>{
 const {crabs,eco,ctx}=inlet();
 const a=crabs[0];
 const feed=()=>{a.feedTimer=0;a.satiation=.1;a.energy=.3;stepBedAnimal(a,.03,ctx);};
 const stock=eco.resources.meiofauna;
 feed();
 assert.ok(eco.resources.meiofauna<stock&&a.satiation>.1);
 near(eco.marineBalance(),0);
 eco.resources.meiofauna=.02;
 feed();
 near(a.satiation,.1);
});
