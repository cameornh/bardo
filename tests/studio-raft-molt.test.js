import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore,CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {originError} from '../src/asset-studio/coastal-origins.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {castDensity,castMass,castThickness} from '../src/asset-studio/crab-development.js';
import {driftField} from '../src/asset-studio/pelagic-drift.js';
import {swimmer,ageSwimmerCrab} from '../src/asset-studio/raft-molt.js';
import {capacity,requestMeal,settleMeals} from '../src/asset-studio/raft-feeding.js';
import {openRaftHabitat,rememberSwimmers,driftCensus,swimPatch} from '../src/asset-studio/raft-fauna.js';
import {stepSwimmer} from '../src/asset-studio/raft-motion.js';
import {drawSwimmer} from '../src/asset-studio/raft-forms.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {broadsideSpeed,waterPressure} from '../src/asset-studio/island-shore/water-entry.js';

const key='gulf:0',near=(x,y=0,tol=1e-12)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const ledger=e=>e.origins.rafts.visitors[swimmer.id];
function check(e,list){
 const b=ledger(e),live=list.filter(a=>a.alive!==false);
 near(b.tissue,live.reduce((v,a)=>v+animalMass(a)/PATCH_COUNT,0));
 near(b.stored,live.reduce((v,a)=>v+capacity(a)*a.nutrition.fill,0));
 near(e.marineBalance(),0,1e-9);
 near(originError(e.origins),0,1e-10);
}

// Close the boundary after a natural arrival. Isolate maintenance and
// capture at a stationary, submerged pair of claws with no water renewal.
function tank(temp=25){
 const seed=2187;
 const land={seed,climate:{seaLevelOffset:0},height:()=>-2,shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z};
 const e=new CoastalEcologySim({naturalOrigins:true});
 const r=e.origins.rafts;
 e.waterTempC=temp;r.transport=null;r.field=driftField(seed);
 const ctx={land,ecology:e,time:0,elapsedHours:.5,worldAtShoreFn:worldAtShore,seaLevel:0};
 const rec={sectorIdx:0};
 openRaftHabitat(rec,ctx);
 const a=rec.raftAnimals.find(a=>a.paddles&&a.softHours===0);
 rec.raftAnimals=[a];
 const [x,z]=worldAtShore(land,-20,20);
 Object.assign(a,{x,z,y:-.23,yaw:0,foodSector:key});
 const tick=()=>{
  const batch=new Map();
  e.ecoHours+=ctx.elapsedHours;
  ageSwimmerCrab(a,ctx);
  if(a.alive)requestMeal(batch,a,null,ctx);
  settleMeals(batch,e);
 };
 return {a,rec,e,ctx,r,tick,casts:e.crabCuticle.casts};
}

test('feeding funds successive larger shells, six pairs of leg segments and the mass of every shed case',t=>{
 const {a,rec,e,tick,casts,ctx}=tank();
 const first=a.width,id=a.id,initial=e.resources.plankton;
 const times=[];
 let sum=0;
 for(let i=0;i<240*48&&a.width<a.shellCycle.limit-1e-9;i++){
  const w=a.width,count=casts.length;
  tick();
  assert.ok(a.alive&&a.nutrition.fill>=0&&a.nutrition.fill<=1);
  if(!(i%50))check(e,[a]);
  if(a.width===w)continue;
  times.push(e.ecoHours);
  const old=casts.at(-1);
  assert.equal(casts.length,count+1);
  near(old.width,w);
  sum+=castMass(old)/PATCH_COUNT;
  near(sum,ledger(e).casts);
  assert.ok(a.softHours>0&&a.motor.load===0&&!a.shellCycle.built);
  for(const leg of a.motor.legs){
   assert.equal(leg.grip,null);
   near(Math.hypot(...leg.hip.map((v,i)=>v-leg.knee[i])),.42*a.width);
   near(Math.hypot(...leg.toe.map((v,i)=>v-leg.knee[i])),.42*a.width);
  }
  const food=e.resources.plankton;
  tick();near(e.resources.plankton,food);
 }
 assert.equal(a.id,id);
 assert.ok(times.length>=5&&e.resources.plankton<initial&&ledger(e).meals>0);
 assert.equal(a.stage,'adult');
 near(a.width,a.shellCycle.limit);
 const count=casts.length;
 for(let i=0;i<100;i++)tick();
 assert.equal(casts.length,count);
 check(e,[a]);
 t.diagnostic(JSON.stringify({first,final:a.width,molts:times,food:initial-e.resources.plankton,casts:sum,error:originError(e.origins)}));

 // Picking, release and both rendering detail levels use the expanded rig.
 const original=structuredClone(a);
 for(const detail of [false,true]){
  const rows=[],add=(out,...v)=>{assert.ok(v.every(Number.isFinite));out.push(v);};
  drawSwimmer(a,rows,add,add,detail);
  assert.ok(rows.length>=20);
 }
 assert.deepEqual(a,original);
 const sim=new CoastalFaunaSim(2187);
 sim.land=ctx.land;sim.sectorRecords=new Map([[key,rec]]);
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const target=new Vector3(a.x,a.y,a.z);
 assert.equal(view.beginGrab(target,.07),1);
 view.moveGrab(target.add(new Vector3(0,.08,0)));
 assert.ok(a.carried);
 view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm?.swim);
 const {x,y,z}=a;
 for(let i=0;i<8;i++)stepSwimmer(a,1/30,{...ctx,time:i/30});
 assert.ok(a.y<y&&Math.hypot(a.x-x,a.z-z)>.03*a.len);
});

test('growth responds to temperature, oxygen and access to food, with no replacement for a dead visitor',()=>{
 const cool=tank(15),warm=tank(25);
 for(const p of [warm,cool]){
  for(let i=0;i<1400&&!p.casts.length;i++)p.tick();
  assert.equal(p.casts.length,1);
  check(p.e,[p.a]);
 }
 assert.ok(cool.e.ecoHours>warm.e.ecoHours*1.4);
 for(const resource of ['plankton','marineOxygen']){
  const {e,a,tick,casts,ctx}=tank();
  const start=a.width;
  e.resources[resource]=.02;
  e.marineBudget=marineBudget(e);
  const dead=[];
  ctx.leaveVisitor=(animal,amount)=>dead.push({animal,amount});
  for(let i=0;i<600;i++)tick();
  assert.equal(dead.length,1);
  assert.equal(a.deathCause,resource==='plankton'?'starvation':'asphyxia');
  assert.equal(a.width,start);
  assert.equal(casts.length,0);
  near(ledger(e).meals);
  near(dead[0].amount,ledger(e).carrion);
  near(dead[0].amount,animalMass(a)/PATCH_COUNT+capacity(a)*a.nutrition.fill);
  check(e,[]);
 }
});

test('a rigid obstruction, handling or insufficient depth defers expansion without repeated expenditure',()=>{
 const {e,a,ctx,tick,casts}=tank();
 const {x,y,z,width}=a;
 const block={version:4,islands:[{packets:[{position:{x,y,z:z+.54*width},radius:.007*width}]}]};
 setBarriers(ctx.land,null,block);
 for(let i=0;i<1100;i++)tick();
 assert.equal(a.width,width);
 near(a.shellCycle.built,a.shellCycle.required);
 const paid=ledger(e).tissue;
 setBarriers(ctx.land);
 a.carried=true;tick();a.carried=false;
 a.releaseAlarm={risk:.2};tick();delete a.releaseAlarm;
 a.y=-.51*a.height;tick();
 assert.equal(casts.length,0);near(ledger(e).tissue,paid);
 a.y=y;
 setBarriers(ctx.land,null,block);
 a.yaw=Math.PI/2;
 a.motor.rate=2;a.vx=.17;a.vy=-.02;a.vz=-.08;
 const old=animalMass(a);
 tick();
 assert.equal(casts.length,1);
 const cast=casts[0],mass=castMass(cast);
 near(animalMass(a)+mass,old);
 near(animalMass(a)*a.vx+mass*cast.release.vx,old*.17);
 near(animalMass(a)*a.width**2*a.motor.rate-mass*width**2*cast.release.wy,old*width**2*2);
 check(e,[a]);
});

test('a crab-only census eats, grows, sheds and leaves exactly once while the sector is away',()=>{
 const {e,a,rec,ctx,tick}=tank();
 tick();
 const away=rememberSwimmers(rec,ctx.land,e,true),copy=structuredClone(away);
 const archive=new Map([[key,away]]);
 e.startShoreBudget();
 const prior=a.width;
 e.ecoHours+=410;
 driftCensus(archive,e,ctx);
 assert.deepEqual(away,copy);
 const list=archive.get(key).raftCensus;
 assert.equal(list.length,1);
 assert.ok(list[0].width>prior&&ledger(e).meals>0&&ledger(e).casts>0);
 check(e,list);
 const current={sectorIdx:0};
 openRaftHabitat(current,ctx,archive.get(key));
 assert.equal(current.raftAnimals[0].id,a.id);
 assert.deepEqual(current.raftAnimals[0].shellCycle,list[0].shellCycle);
 const active=structuredClone(rememberSwimmers(current,ctx.land,e,false));
 const saved=structuredClone(e.snapshot());
 const other=tank();
 other.e.restore(saved);
 openRaftHabitat(other.rec,other.ctx,active);
 for(const [p,c] of [[current,ctx],[other.rec,other.ctx]])swimPatch(p,c,.05);
 assert.deepEqual(other.rec.raftAnimals,current.raftAnimals);
 assert.deepEqual(ledger(other.e),ledger(e));
 check(e,current.raftAnimals);
 archive.set(key,rememberSwimmers(current,ctx.land,e,true));
 e.origins.rafts.inland+=120;
 driftCensus(archive,e,ctx);
 const exported=ledger(e).departures;
 assert.ok(exported>0);
 driftCensus(archive,e,ctx);
 near(ledger(e).departures,exported);check(e,[]);
});

test('an older reserve-only save migrates its previous food exactly once',()=>{
 const {e,a,rec,ctx}=tank();
 delete a.shellCycle;delete a.softHours;
 const meal=new Map();
 requestMeal(meal,a,null,ctx);settleMeals(meal,e);
 const old=ledger(e).stored;
 near(ledger(e).tissue);
 for(let i=0;i<2;i++){
  const state=structuredClone(rememberSwimmers(rec,ctx.land,e,false));
  openRaftHabitat(rec,ctx,state);
  const [animal]=rec.raftAnimals;
  near(capacity(animal)*animal.nutrition.fill,old);
  assert.ok(animal.shellCycle);
 }
 swimPatch(rec,ctx,.05);
 check(e,rec.raftAnimals);
});

test('a whole visitor enters moving carrion once, including its reserve and unfinished molt',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(2187,land.climate);
 Object.assign(sim,{land,ecology,smallBedWildlife:true,habitatTravel:true,marineCarrion:true});
 sim.spawnSector(0,land,'gulf');
 const rec=sim.sectorRecords.get(key);
 const a=rec.raftAnimals.find(v=>v.paddles&&v.shellCycle.built>0&&v.y<0);
 assert.ok(a);
 const mass=animalMass(a)/PATCH_COUNT+capacity(a)*a.nutrition.fill;
 a.shellCycle.stress=1.1;
 const wind={speed:2,x:1,z:1};
 for(let i=0;i<2;i++){
  ecology.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,ecology);
  assert.ok(!rec.raftAnimals.includes(a));
  near(ledger(ecology).carrion,mass);
  near(originError(ecology.origins),0,1e-10);
 }
 const remains=sim.carcasses.filter(c=>c.len===a.len);
 assert.equal(remains.length,1);
 const [c]=remains;
 assert.ok(c.subtidal&&Number.isFinite(c.vx+c.vy+c.vz));
 near(c.unitMass*c.nutrition,mass);
});

test('the opening fall speed balances live drag across scale and reverses for buoyant material',()=>{
 const dt=1e-6,still={x:0,y:0,z:0};
 for(const width of [.014,.023,.05])for(const density of [.9,1,castDensity]){
  const len=swimmer.length*width,thickness=castThickness(len);
  const mass=castMass({width,len})*density/castDensity;
  const speed=broadsideSpeed(width,thickness,mass,density);
  assert.equal(Math.sign(speed),Math.sign(density-1));
  const shell={length:width,thickness,invMass:1/mass,vx:0,vy:-speed,vz:0};
  const wet=waterPressure(shell,1,still,dt);
  near((shell.vy+speed)/dt,9.81*(1-wet/density),.0003);
 }
});

test('a loose casing starts in the current, sinks and keeps its position when the tile reloads',t=>{
 const {e,a,tick,casts}=tank();
 const land=new Wetland(2187);
 const sea={seaLevel:0,height:()=>0,flow:()=>({x:.06,y:0,z:.03})};
 [a.x,a.z]=worldAtShore(land,-70,10);
 a.vx=.06;a.vz=.03;a.motor.rate=.7;
 for(let n=0;n<900&&!casts.length;n++)tick();
 const [cast]=casts;
 assert.ok(cast&&land.height(a.x,a.z)<a.y-.1);
 e.restore(JSON.parse(JSON.stringify(e.snapshot())));
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),a.x,a.z);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true,sea},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=e;
 const tileId=Math.floor(a.x/REED_TILE)+','+Math.floor(a.z/REED_TILE);
 const tile=props._loadTile(tileId,land);
 for(let i=0;i<2;i++)props.syncEmptyShells(land,null,stones);
 const fresh=g=>g.exuvia?.speciesId===swimmer.id&&g.exuvia.serial===cast.serial;
 const [g]=tile.groups.filter(fresh);
 assert.equal(tile.groups.filter(fresh).length,1);
 assert.ok(g.indices.length>25);
 const body=stones.body(g);
 near(body.lift+body.floor,g.release.y);
 near(1/body.invMass,castMass(cast));
 near(body.vx,.06);near(body.vz,.03);near(body.wy,-.7);
 const y=body.floor+body.lift;
 for(let i=0;i<24;i++)stones.advance(1/24);
 assert.ok(body.floor+body.lift<y&&body.px>a.x&&body.pz>a.z);
 const after=body.lift;
 props.tiles.clear();
 const loaded=props._loadTile(tileId,land);
 const copy=loaded.groups.filter(fresh);
 assert.equal(copy.length,1);
 assert.equal(stones.track(copy[0],tileId),body);
 near(body.lift,after);
 t.diagnostic(JSON.stringify({depth:-y,sink:y-(body.floor+body.lift),drift:Math.hypot(body.px-a.x,body.pz-a.z)}));
});
