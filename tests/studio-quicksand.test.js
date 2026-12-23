import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {AeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {SandBearing} from '../src/asset-studio/island-shore/sand-bearing.js';
import {columnStress,sedimentLaw,settle} from '../src/asset-studio/island-shore/pore-stress.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {StudioWalk} from '../src/asset-studio/walk.js';

const close=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' != '+y);
const sand={phase:'granular',density:1600,friction:.6,porosity:.4,permeability:2e-10};
function fixture(m=sand){
 const layer={depth:.4,head:.41,bed:0,level:0,edit:0};
 const land={barrierRunup:1,height:()=>layer.bed,sedimentAt:()=>({d:261,sheet:0,shoal:layer.depth,cut:0}),aquiferHead:()=>layer.head};
 const sea={seaLevel:0,height:()=>layer.level,flow:()=>({x:0,y:0,z:0})};
 const sim={groundMaterial:m,pondSea:sea,sandTerrain:{base:{landscape:land},height:land.height,offset:()=>layer.edit}};
 const soil=new SandBearing(sim);
 sim.shore={soil,sea,land,sim};
 return {sim,soil,layer,land,sea};
}

test('upward head at the critical gradient cancels submerged weight, dry and high water controls retain it',()=>{
 const law=sedimentLaw(sand);
 const base=columnStress(law,.4,0,0,0);
 const head=base.confinement/(law.fluidDensity*law.gravity);
 const seep=columnStress(law,.4,0,head,0);
 close(seep.critical,seep.gradient);
 close(seep.fraction,1);
 close(seep.effective,0);
 const high=columnStress(law,.4,0,head,.6);
 assert.equal(high.saturated,1);
 assert.equal(high.fraction,0);
 const dry=columnStress(law,.4,.8,head,0,1e6);
 assert.equal(dry.saturated,0);
 assert.equal(dry.fraction,0);
 const load=c=>settle(c,.105,1,0,.15,1/62,.035,1/60);
 assert.equal(load(high).depth,0);
 assert.equal(load(dry).depth,0);
 assert.ok(load(seep).depth>0);
});
test('saturation, packing and permeability determine the sign and lifetime of a shared pressure pulse',()=>{
 for(const rate of [1,.2]){
  const {soil,layer}=fixture({...sand,permeability:sand.permeability*rate});
  layer.head=0;
  const shoe={},load=()=>soil.load(shoe,-.03,.01,0,0,.125,11000);
  const before=load(),p=soil.pressure(-.03,.01);
  assert.ok(p>500&&soil.pressure(.08,.01)>0);
  assert.equal(soil.pressure(1,1),0);
  assert.ok(soil.column(.01,.01,0,0).fraction>0);
  for(let i=0;i<30;i++){soil.advance(1/30);load();}
  close(soil.pressure(-.03,.01),p*Math.exp(-1/before.tau),.3);
  assert.ok(rate===1?soil.pressure(-.03,.01)<.6*p:soil.pressure(-.03,.01)>.8*p);
  const reduced=soil.pressure(-.03,.01);
  soil.load(shoe,-.03,.01,0,0,.125,11000,.05);
  assert.ok(soil.pressure(-.03,.01)>reduced);
  soil.advance(180);
  assert.equal(soil.cells.size,0);
 }
 const {soil,layer}=fixture({...sand,porosity:.32});
 soil.press(0,0,.12,700);
 assert.ok(soil.pressure(0,0)<0);
 layer.edit=-.4;
 assert.equal(soil.column(0,0,-.4,0),null);
 layer.edit=0;layer.depth=0;
 assert.equal(soil.column(0,0,0,0),null);
 layer.edit=.18;
 close(soil.column(0,0,.18,0).depth,.18);
});

function rock(density,head,level=0,n=120){
 const scene=fixture(),{soil,sea,layer}=scene;
 Object.assign(layer,{head,level});
 const stones=new RollingStones(sea,()=>0,0,0);
 stones.motion.soil=soil;
 const g={id:0,x:0,z:0,baseH:0,indices:[0],itemIndices:[0],grain:{length:.16,thickness:.09,relativeDensity:density,ux:1,uz:0}};
 const body=stones.track(g);
 const tick=()=>{soil.advance(1/24);stones.advance(1/24,false);};
 for(let k=0;k<n;k++)tick();
 return {...scene,body,stones,tick,g};
}

test('swash bodies separate by density and stop at the base, with no ejection on drainage',()=>{
 const {body:s,layer,tick,soil}=rock(2.65,.41);
 close(s.floor,-layer.depth);
 close(s.sinkSpeed,0);
 assert.equal(s.lift,0);
 const light=rock(.6,.41).body;
 assert.ok(light.embed>0&&light.embed<.04);
 close(light.embed,.09*600/soil.column(0,0,0,0).density,.002);
 for(const h of [0,-.08]){
  layer.head=h;layer.level=h;
  for(let i=0;i<10;i++)tick();
  close(s.floor,-.4);
 }
 close(rock(2.65,.41,.6).body.floor,0);
 close(rock(2.65,-.6,-.4).body.floor,0);
});
test('withdrawal and sideways slip lose momentum at a buried contact, unlike the exposed control',()=>{
 const {soil,body:s}=rock(2.65,.41);
 s.vx=1;s.vy=2;s.speed=1;
 soil.pull(s,0,0,1/24);
 assert.ok(s.vx<1&&s.vy>0&&s.vy<1);
 s.vy=2;s.floor=.01;soil.pull(s,0,0,1/24);
 assert.equal(s.vy,2);
 assert.equal(soil.displaced.size,0);
});

test('rim volume equals immersion, saturates at body volume and clears on removal',()=>{
 const {soil}=fixture(),a={},b={};
 soil.displace(a,.2,.1,.022,.13,.29);
 soil.displace(b,0,0,.012,.8,.28);
 let v=0;
 for(let i=-145;i<=145;i++)for(let j=-145;j<=145;j++)v+=soil.rise(i*.01,j*.01)*.0001;
 close(v,.022*.13+.012*.28,1e-7);
 const pack=new Float32Array(4);
 assert.equal(soil.pack(pack,{x:0,z:0}),1);
 assert.equal(soil.displaced.size,2);
 soil.release(a);soil.advance(.26);
 assert.equal(soil.rise(.2,.3),0);
});

function walkIn(scene,dt=1/60){
 const {soil,sim,sea}=scene;
 const camera=new PerspectiveCamera(),controls={target:new Vector3(),update(){}};
 const walker=new StudioWalk({camera,controls,activePhysics:sim,sea});
 walker.enter();
 const advance=(keys,s=1)=>{for(let i=0;i<Math.round(s/dt);i++){
  soil.advance(dt);walker.step(dt,new Set(keys));
 }};
 return {walker,advance,p:camera.position};
}
test('on foot, soft sand slows travel and resists jumping, the same ground at high water supports a walk',()=>{
 for(const dt of [1/30,1/120]){
  const scene=fixture();
  const {p,walker,advance}=walkIn(scene,dt);
  advance([],2);
  close(p.y,1.62-scene.layer.depth);
  advance(['Space'],.1);
  assert.ok(p.y<1.5);
  advance(['KeyW']);
  assert.ok(-p.z>.1&&-p.z<1.8);
  scene.layer.depth=0;
  advance(['KeyW'],.25);
  close(p.y,1.62);
  walker.exit();assert.equal(scene.soil.displaced.size,0);
  const high=fixture();
  high.layer.level=.62;
  const control=walkIn(high,dt);
  control.advance(['KeyW']);
  close(control.p.z,-2.6);
  close(control.p.y,1.62);
 }
});
test('shoal transect finds deposits from survey data on multiple islands and changes no head',()=>{
 for(const seed of [2187,1,551]){
  const l=new Wetland(seed,undefined,null,1,initialRunup);
  const {sim,soil}=fixture();
  sim.sandTerrain.base.landscape=l;
  const [x,y,z]=l.regionalView('quicksand',-.21).position;
  close(l.environment(x,z).waterTable,l.aquiferHead(l.shoreDistance(x,z)));
  const a=soil.column(x,z,y-1.62,-.21),b=soil.column(x,z,y-1.62,.56);
  assert.ok(a.fraction>.92&&a.depth>.28);
  assert.equal(b.fraction,0);
  close(b.depth,a.depth);
  assert.equal(soil.cells.size,0);
 }
 assert.equal(new Wetland(2187).regionalView('quicksand'),null);
});


test('reinforcement follows surviving stands across a tile edge and is independent of pore pressure',()=>{
 const {soil,sim,layer}=fixture();
 const root={x:18.05,z:.12,width:.24,obstruction:.91};
 const bed=Object.create(AeolianBed.prototype);
 bed.history={state:{losses:[]}};
 bed.plantSites=(i,j)=>i===1&&j===0?[root]:[];
 sim.sandTerrain.base.aeolian=bed;
 const shoe={},sample=()=>soil.column(17.99,.12,0,layer.level,shoe);
 const step=c=>settle(c,.118,1.7,0,9.81/60,1/73,.0437,1/60);
 const initial=sample();
 assert.ok(initial.roots>.5);
 assert.equal(step(initial).depth,0);
 bed.history.state.losses=[{...root,remaining:0}];
 const bare=sample();
 close(bare.fraction,initial.fraction);
 assert.equal(bare.roots,0);
 assert.ok(step(bare).depth>0);
});


test('mounds spread and excavations refill from their sides without creating sand or mobilising the unedited slope',()=>{
 function trial(height,head,level){
  const {layer,soil,land,sim}=fixture();
  Object.assign(layer,{head,level});
  const base={height:x=>.015*x,landscape:land};
  const bed=sim.sandTerrain=new SandTerrain(base,{...sand,moisture:0,adhesion:0,cohesion:0});
  const i=-32;
  bed.change(i,0,height);
  for(let n=0;n<20;n++)bed.advance(.05,null,null,soil);
  let sum=0;
  for(const tile of bed.tiles.values())for(const v of tile.heights)sum+=v;
  close(sum,height,1e-9);
  assert.equal(bed.offset((i+18)*CELL,0),0);
  return bed.node(i,0);
 }
 for(const dz of [-.10,.10]){
  assert.ok(Math.abs(trial(dz,.53,0))<.04);
  close(trial(dz,.53,.65),dz);
  close(trial(dz,-.2,-.2),dz);
 }
});

test('a falling cobble transmits its impact at the crossing and loses speed instead of bouncing on the soft bed',()=>{
 const {soil,body,layer,tick}=rock(2.65,.23,0,0);
 body.lift=.014;body.vy=-1.3;body.dropped=true;
 tick();
 assert.ok(soil.pressure(0,0)>100);
 assert.equal(body.lift,0);
 assert.ok(body.embed>0&&body.sinkSpeed>0&&body.sinkSpeed<1.8);
 for(let i=0;i<60;i++)tick();
 assert.ok(body.embed<=layer.depth&&body.floor>=-layer.depth);
});


test('changing head under a stationary stone releases it, and a grip can pull against the refilled pores',()=>{
 const {body:s,stones,sea,tick,layer,g}=rock(2.65,.41,.6);
 close(s.floor,0);
 layer.level=0;
 for(let i=0;i<5;i++)tick();
 const before=s.floor;
 assert.ok(before<-.01&&before>-.4);
 let corrected=0;
 stones.motion.rocks=new RockContacts({sea,props:{_applyGroupTransform:()=>corrected++}});
 const tile={items:[{}],ellipsoids:[{nx:0,ny:1,nz:0}]};
 const st={g,tile,dx:0,dy:0,dz:0,vx:0,vy:0,vz:0,vRoll:0,vPitch:0,
  swashHeld:{dx:0,dz:0,bedRise:s.floor,travel:0}};
 stones.carry(g,st);
 st.dy+=.04;tick();
 assert.ok(corrected&&s.floor>before&&s.floor<before+.04);
 close(s.floor,st.dy+st.swashHeld.bedRise);
 for(let i=0;i<60&&s.floor<.06;i++){st.dy+=.08;tick();}
 assert.ok(s.floor>=.06&&!s.embed);
 const h=s.floor;
 stones.release(st);
 close(s.floor+s.lift,h);
});
