import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray,Scene} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,worldAtShore,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {meadowSite,brackishShare,fineRunners,understoryShare} from '../src/asset-studio/submerged-cover.js';
import {findShoot,missingLeaf,pickLeaves} from '../src/asset-studio/island-shore/rhizomes.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {surveyMeals} from '../src/asset-studio/coastal-bed-meals.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {pocketCover,consolidate,pocketRates,pocketWork,rimHeight} from '../src/asset-studio/sediment-pocket.js';
import {meadow} from '../src/asset-studio/coastal-benthos.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {amphipodPose} from '../src/asset-studio/amphipod-form.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';

const island=()=>new Wetland(2187,undefined,null,1,initialRunup);
const point=a=>new Vector3(a.x,a.y,a.z);
const wind={speed:2,x:1,z:1};
const pods=sim=>sim.agents.filter(a=>a.speciesId==='tube-amphipod'&&a.alive!==false);
const saved=value=>JSON.parse(JSON.stringify(value));
function beach(){
 const land=island(),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const tick=()=>{eco.advanceRealSeconds(.05,land.climate,wind);sim.step(.05,land,wind,null,eco);};
 return {land,eco,sim,a:pods(sim)[0],tick}
}

test('star grass partitions marine runners and keeps one phase and cut identity per blade',t=>{
 const meadowAt=(salt,depth,scour=0)=>fineRunners({shoal:1},brackishShare(salt,depth),understoryShare(salt,depth,scour));
 for(const salt of [.32,.62,.76,.92])for(const d of [.65,1.5,2.8]){
  const b=meadowAt(salt,d);
  assert.ok(Math.abs(b.shoal+(b.star??0)+b.widgeon-1)<1e-12);
 }
 assert.ok(meadowAt(.92,2.8).star>meadowAt(.92,.65).star);
 assert.ok(!meadowAt(.51,.72).star&&!meadowAt(.94,.8,1).star);
 const land=island(),origin=land.transectViewpoints().nearshore.target;
 const q=findShoot(land,origin,'star-grass');
 assert.ok(q);
 assert.deepEqual(q,findShoot(land,origin,'star-grass'));
 const old=island();old.barrierRunup=0;
 assert.ok(!meadowSite(old,q.x,q.z).star);
 assert.equal(meadowSite(land,q.x,q.z,-4).cover,0);
 const counts=new Set();
 let blades=0;
 for(let seed=1;seed<=24;seed++){
  const nodes=new Map(),ids=new Set();
  const it=meadow({height:()=>-.83},0,0,0,{star:1,shoal:0,manatee:0,turtle:0,cover:.5},randomSequence(seed),
   (x,y,z,A,color,rough,range,node,trait,tag)=>{
    if(!tag)return;
    const whorl=nodes.get(node)??new Map();nodes.set(node,whorl);
    const tail=whorl.get(trait)??node;
    assert.ok(Math.hypot(x-A[0]-tail[0],y-A[1]-tail[1],z-A[2]-tail[2])<1e-10);
    whorl.set(trait,[x+A[0],y+A[1],z+A[2]]);
    if(tag===4.75){
     assert.ok(!ids.has(trait));ids.add(trait);blades++;
    }
   },true);
  assert.equal(it.materialId,'star-grass');
  for(const [node,leaves] of nodes){
   assert.ok(node[1]>node.bedY);
   counts.add(leaves.size);
  }
 }
 assert.deepEqual([...counts].sort(),[4,5,6,7,8]);
 t.diagnostic(JSON.stringify({blades,counts:[...counts].sort()}));
});

test('one plucked leaf leaves its siblings in the meadow',t=>{
 const land=island(),sand={height:(x,z)=>land.height(x,z),version:0,offset:()=>0};
 const pools={get:()=>({d:1}),fluidLoad(){}},sea={height:()=>0,flow:()=>({x:.21,z:.03}),time:2,pools};
 const sim={sandTerrain:sand,pondSea:sea,shore:{land,pools,trackShore(){}},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 sim.shore.props=props;props.land=land;
 const target=land.transectViewpoints().nearshore.target;
 const {key,x,y,z,cell}=findShoot(land,target,'star-grass');
 assert.deepEqual(props.habitatView(land,target,'star-grass').target,[x,y,z]);
 const tile=props._loadTile(key,land,sand);
 // A physical query discovers the same shoot before its first draw.
 const pt=new Vector3(x,y,z);
 assert.equal(props.beginGrab(pt,.003),1);
 const g=tile.roots.get(cell).group;
 assert.ok(g);
 for(let i=1;i<=20;i++)props.moveGrab(pt.clone().add(new Vector3(0,.009*i,0)));
 assert.ok(props.hand[0].st.torn);
 props.endGrab();
 const shoot=g.rows.filter(e=>e.blade&&e.grassRoot[0]===x&&e.grassRoot[2]===z);
 assert.equal(shoot.filter(e=>missingLeaf(tile,e)).length,3);
 const tips=pickLeaves(props,tile,g,new Ray(pt,new Vector3(0,-1,0)));
 assert.ok(shoot.filter(e=>!missingLeaf(tile,e)).every(e=>tips.has(g.rows.indexOf(e))));
 assert.equal(tile.plucked.size,1);
 const fragment=tile.groups.at(-1);
 assert.ok(fragment.manual.falling&&fragment.mass>0);
 const before=fragment.x;
 for(let i=0;i<20;i++){sea.time+=1/24;props.stepDynamic(1/24,land,sand);}
 assert.ok(fragment.x>before+.025);
});

const aerial=(a,actors)=>({land:actors.land,ecology:actors.eco,seaLevel:0,sectors:actors.sim.sectorRecords,
 time:0,alongWorldFn:()=>a.homeAlong});
const pose=a=>saved([a.x,a.y,a.z,a.bedY,a.yaw,a.vx,a.vy,a.vz,a.state,a.gait,a.attention,a.gazeYaw,a.gazeWeight,a.stride]);
test('occupied pockets start supported, equilibrate, shelter a small body and erode with blade loss',t=>{
 const ctx=beach(),{land,a,eco,sim}=ctx;
 const p=sim.sectorRecords.get(a.sectorKey).pockets[0];
 assert.ok(a.stride.contacts>0&&p.bound>0&&p.bound<1);
 const {width:w,x,z,yaw}=p;
 assert.ok(rimHeight(p,x-w*.5*Math.sin(yaw),z+w*.5*Math.cos(yaw))>0);
 assert.equal(rimHeight(p,x,z),0);
 assert.ok(pocketCover(p,a)>0);
 assert.equal(pocketCover(p,{...a,width:.02}),0);
 assert.equal(pocketCover(p,{...a,x:x+.1}),0);
 const key=a.sectorKey,cover=eco.canopyAt(key,p.bed,a.homeAlong);
 const work=pocketWork(eco.foodAt('marineOxygen',key),eco.foodAt('sedimentFood',key),cover);
 const quiet=pocketRates(cover,{x:0,z:0},work);
 const old={bound:0};
 for(let i=0;i<2000;i++)consolidate(old,quiet,.05);
 assert.ok(Math.abs(old.bound-p.bound)<1e-5);
 const empty=pocketWork(1,1,0);
 assert.equal(empty,0);
 assert.equal(pocketWork(1,.02,1),0);
 assert.equal(pocketWork(.02,1,1),0);
 const fast={x:.32,z:0},currents=[quiet,pocketRates(cover,fast,work),pocketRates(0,fast,empty)];
 const left=currents.map(rate=>{const q={...p};consolidate(q,rate,10);return q.bound;});
 assert.ok(left[0]>left[1]&&left[1]>left[2]);
 t.diagnostic(JSON.stringify({occupied:p.bound,recovered:old.bound,left}));
 const first=point(a),net=eco.marineBalance(),prey=eco.foodAt('phytoplankton',key),stock=eco.foodAt(a.guild,key);
 a.satiation=.23;a.feedTimer=0;
 const field=aerial(a,ctx);
 stepBedAnimal(a,.05,field);
 assert.ok(eco.foodAt('phytoplankton',key)<prey&&eco.foodAt(a.guild,key)>stock);
 assert.ok(Math.abs(eco.marineBalance()-net)<1e-10);
 assert.ok(first.distanceTo(point(a))<a.len*.001);
 const counter=beach();
 counter.sim.agents=[];
 const before=counter.eco.marineBudget.amphipodFeeding;
 const bare={...aerial(counter.a,counter),seaLevel:counter.a.bedY-1};
 counter.a.feedTimer=0;counter.a.satiation=.1;
 stepBedAnimal(counter.a,.05,bare);
 assert.equal(counter.eco.marineBudget.amphipodFeeding,before);
 assert.ok(counter.a.ashore);
});

test('first feeding phases retain spread after another day under the same conditions',t=>{
 const {a,land,eco}=beach(),ctx={land,ecology:eco};
 const before=eco.marineBalance(),random=randomSequence(498);
 const census=[[],[]];
 for(let i=0;i<128;i++){
  const pod={...a,age:48,energy:.6,satiation:.28+.44*random(),phase:2*Math.PI*random(),gait:2*Math.PI*random()};
  for(const group of census){
   surveyMeals(pod,ctx,()=>.85);
   group.push([pod.satiation,pod.feedTimer]);
  }
  surveyMeals(pod,ctx,()=>0);
  assert.equal(pod.satiation,0);
  assert.equal(pod.feedTimer,0);
 }
 const stats=census.map(group=>{
  const mean=fn=>group.reduce((sum,[x,y])=>sum+fn(x,y),0)/group.length;
  const gut=mean(x=>x),timer=mean((x,y)=>y);
  const spread=Math.sqrt(mean(x=>(x-gut)**2)),cov=mean((x,y)=>(x-gut)*(y-timer));
  assert.ok(spread>.03&&cov>.012&&timer>.4);
  return {gut,timer,spread,cov};
 });
 const [first,later]=stats;
 assert.ok(Math.abs(first.gut-later.gut)<.025&&Math.abs(first.spread-later.spread)<.015);
 assert.ok(Math.abs(first.cov-later.cov)<.02);
 assert.equal(eco.marineBalance(),before);
 t.diagnostic(JSON.stringify(stats));
});

test('a change of current turns the head and braces the legs with no camera or LOD feedback',()=>{
 const ctx=beach(),{a,land,sim}=ctx;
 const vp=smallWildlifeView(sim,land,a.speciesId,a);
 assert.equal(vp.subject,a);
 const original=pose(a),eye=new Vector3(...vp.position);
 function render(focal){
  let parts;
  collectFaunaEllipsoids(sim,eye,2,[],null,(owner,start,end)=>{if(owner===a)parts=end-start;},1,focal);
  return parts;
 }
 assert.ok(render(1200)>render(16));
 assert.deepEqual(pose(a),original);
 const field=aerial(a,ctx),L=a.len,first=point(a),yaw=a.yaw;
 const head=amphipodPose(a).mouth;
 const tail=a.stride.tail.nodes.at(-1),tip=point(tail);
 assert.ok(envelope(a,dimensions(a),land).length>40);
 field.flow={x:.013*Math.sin(yaw),z:-.013*Math.cos(yaw)};
 for(let i=1;i<=25;i++){
  field.time=i*.02;
  const prev=a.yaw;
  stepBedAnimal(a,.02,field);
  assert.ok(Math.abs(Math.sin(a.yaw-prev))<.19);
 }
 assert.ok(Math.abs(a.gazeYaw)>.02&&a.gazeWeight>.02);
 assert.ok(new Vector3(...head).distanceTo(new Vector3(...amphipodPose(a).mouth))>.05*L);
 assert.ok(Math.abs(Math.sin(a.yaw-yaw))>.1);
 assert.ok(tip.distanceTo(point(tail))>.02*L);
 assert.ok(point(a).distanceTo(first)<L);
 field.flow={x:0,z:0};
 for(let i=1;i<=40;i++)stepBedAnimal(a,.025,{...field,time:.5+i*.025});
 assert.ok(a.stride.contacts>0&&a.speed<.003);
});

function moveBuilder(dx,steps){
 const {sim,land,eco,a,tick}=beach();
 sim.agents=[a];
 const key=a.sectorKey,rec=sim.sectorRecords.get(key),rim=rec.pockets[0],old={...rim};
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=point(a),goal=p.clone().add(new Vector3(dx,.06,0));
 assert.equal(fauna.beginGrab(p,.003),1);
 assert.equal(fauna.hand[0].animal,a);
 const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
 grip.struggle(new Vector3(30,0,0),{velocity:new Vector3()},1/60);
 fauna.moveGrab(goal);
 assert.ok(a.carried&&a.stride.contacts===0&&a.stride.held);
 const held=point(a);
 tick();
 assert.ok(point(a).distanceTo(held)<.000001);
 assert.ok(rim.bound<old.bound&&rim.x===old.x&&rim.z===old.z);
 release();fauna.endGrab();
 assert.ok(a.releaseAlarm&&!a.carried);
 tick();
 assert.ok(a.falling&&a.y>rim.bed+.02&&a.y<held.y);
 let running,travel=0;
 for(let i=1;i<steps;i++){
  tick();
  if(!a.falling&&a.state==='escaping')running??=point(a);
  if(running)travel=Math.max(travel,running.distanceTo(point(a)));
 }
 assert.ok(running&&travel>.001);
 return {sim,land,eco,a,key,rec,travel};
}

test('a reachable pocket after release can be reused without building another',()=>{
 const {rec,a}=moveBuilder(.08,180);
 assert.equal(rec.pockets.length,1);
 const [p]=rec.pockets;
 assert.ok(Math.hypot(p.x-a.x,p.z-a.z)<.27*p.length);
 assert.equal(a.state,'filtering');
});

test('a far release leaves the old pocket behind and a new one persists during travel',t=>{
 const {sim,land,eco,a,key,rec,travel}=moveBuilder(.16,100);
 assert.equal(rec.pockets.length,2);
 assert.ok(rec.pockets[1].bound>0);
 t.diagnostic(JSON.stringify({travel,banks:rec.pockets.map(p=>p.bound)}));
 const checkpoint=saved(sim.populationSnapshot()),before=pose(a),banks=saved(rec.pockets);
 sim.restorePopulation(checkpoint,land,eco);
 assert.deepEqual(pose(pods(sim)[0]),before);
 assert.deepEqual(sim.sectorRecords.get(key).pockets,banks);
 const visit=x=>sim.ensureSectorsAround(...worldAtShore(land,-12,x),land);
 visit(864);
 assert.ok(!pods(sim).some(a=>a.sectorKey===key));
 const away=saved(sim.populationSnapshot());
 const home=()=>{
  visit(12);
  const local=pods(sim).filter(a=>a.sectorKey===key);
  assert.equal(local.length,1);
  const q=sim.sectorRecords.get(key).pockets;
  assert.equal(q.length,2);
  assert.ok(Math.abs(local[0].x-a.x)<.0001);
  return [pose(local[0]),saved(q)];
 };
 const after=home();
 sim.restorePopulation(away,land,eco);
 assert.deepEqual(home(),after);
});

test('active simulation, worker and saved empty surveys agree on the builder and its shelter',()=>{
 const {sim,land,eco,a,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 for(let i=0;i<4;i++){tick();worker.step({...input,dt:.05,tick:i+1});}
 assert.deepEqual(pose(a),pose(pods(worker.root.sim)[0]));
 const at=s=>saved(s.sectorRecords.get(a.sectorKey).pockets);
 assert.deepEqual(at(worker.root.sim),at(sim));
 a.alive=false;
 const empty=saved(sim.populationSnapshot()),former=at(sim);
 sim.restorePopulation(empty,land,eco);
 assert.equal(pods(sim).length,0);
 assert.deepEqual(at(sim),former);
 const prior=saved(empty);
 for(const [,s] of prior.active)delete s.pockets;
 sim.restorePopulation(prior,land,eco);
 assert.equal(pods(sim).length,1);
 assert.ok(at(sim)[0].bound>0);
});
