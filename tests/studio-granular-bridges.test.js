import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {MaterialBed,BED_CELL} from '../src/asset-studio/material-bed.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {waterline} from '../src/asset-studio/island-shore/index.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Pools,AREA} from '../src/asset-studio/island-shore/pools.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {limits,refresh,strength,suction,supportLoads} from '../src/asset-studio/island-shore/grain-bridges.js';
import {weatherGrains} from '../src/asset-studio/island-shore/grain-flow.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol,`${a} ≠ ${b}`);
const water=seedLibrary().materials.find(m=>m.id==='water');
const sand={waterAffinity:.5,porosity:.38,friction:.6,permeability:1e-12,density:1600};
const group={material:sand,wet:1,capillary:true};
function parcel(x=0,y=.08,z=0,r=.08,wet=1){
 const p={radius:r,volume:(2*r)**3,position:new Vector3(x,y,z),shoreWet:wet};
 const v=new Vector3();
 p.body={linvel:()=>v,setLinvel:w=>v.copy(w),applyImpulse:j=>v.addScaledVector(j,1/p.mass),
  isSleeping:()=>false,wakeUp(){}};
 strength(p,group);
 return p;
}

function scene(grains,level,speed){
 const sim={pondSea:{height:()=>level,openHeight:()=>level,flow:()=>({x:speed,z:0}),ripple(){}},
  matter:{parts:new Map([['pile',{...group,packets:grains}]]),beds:new Map(),groundHeight:()=>0}};
 sim.shore={grainStrength:strength,pools:new Pools(sim.pondSea,()=>0,sand)};
 return sim;
}

test('moisture and packing set tension, compression raises only frictional capacity',()=>{
 const a=parcel(),b=parcel();
 near(suction(0,.62),0);near(suction(1,.62),0);
 assert.ok(suction(.12,.62)>suction(.5,.62));
 assert.ok(suction(.12,.62)>suction(.12,.49));
 const free=limits(a,b),clamped=limits(a,b,25);
 near(clamped.tension,free.tension);near(clamped.shear-free.shear,15);
 b.pores.water=b.pores.capacity;refresh(b);
 near(limits(a,b).tension,0);near(limits(a,b,25).shear,15);
});

test('wave and a finite pour with the same depth and discharge produce the same uptake and traction',t=>{
 const p=parcel(),q=parcel(),r=parcel();
 const pour=scene([q],-2,0),pools=pour.shore.pools;
 const v=.018;
 pools.transit=v;pools.land({x:0,z:0,r:.07,vx:1.6,vy:-.5,vz:0,poolVolume:v});
 const c=pools.get(0,0),d=c.d;
 near(c.vx,1.6);
 pour.pondSea.flow=(x,z)=>({x:pools.get(x,z)?.vx??0,z:0});
 const wave=scene([p],d,c.vx),vessel=scene([r],-2,0);
 const bed=new MaterialBed(water,true,vessel);
 vessel.matter.beds.set('pour',bed);
 bed.add(0,0,d*BED_CELL**2,'source');
 const column=bed.at(0,0);column.vx=c.vx;
 const liquid=bed.thermalAt(0,0,true),mass=liquid.mass;
 liquid.h=water.heatCapacity*320+water.latentHeat;liquid.t=320;
 const old=p.pores.water,step=.1;
 for(const sim of [wave,pour,vessel])weatherGrains(sim,step,sim.shore.pools);
 const uptake=p.pores.water-old,impulse=p.mass*p.body.linvel().x;
 assert.ok(impulse>0&&uptake>0&&p.pores.shear>0);
 for(const g of [q,r]){
  near(g.pores.water,p.pores.water);near(g.pores.shear,p.pores.shear);
  near(g.mass*g.body.linvel().x,impulse);
 }
 near(mass-liquid.mass,uptake*1000);
 near(r.pores.excessHeat,(320-293.15)*water.heatCapacity*uptake*1000,1e-7);
 near(v-pools.volume(),uptake);near(d*BED_CELL**2-bed.volume(),uptake);
 near((d*1.6-c.d*c.vx)*AREA*1000,impulse);
 near((d*1.6-column.h*column.vx)*BED_CELL**2*1000,impulse);
 near(wave.shore.pools.exchange,uptake);
 near(wave.shore.pools.reservoirImpulse.x-uptake*1000*1.6,-impulse);
 near(pools.volume()+pools.infiltration,v);
 t.diagnostic(`Matched water uptake ${(uptake*1e6).toFixed(3)} mL and impulse ${impulse.toFixed(5)} N s`);
});

test('a downhill deposit generates signed traction, and scarce liquid cannot fill dry pores',()=>{
 const p=parcel(0,.025,0,.025,0),sim=scene([p],-1,0);
 const bed=new MaterialBed(water,true,sim);
 sim.matter.beds.set('cold liquid',bed);
 bed.add(-BED_CELL,0,.012,'source');
 bed.advance(.05,{speed:0,heading:0},x=>-.1*x);
 assert.ok(bed.at(0,0).vx>0);
 weatherGrains(sim,.05,sim.shore.pools);
 assert.ok(p.body.linvel().x>0);
 const q=parcel(0,.08,0,.08,0),small=scene([q],-2,0),pools=small.shore.pools;
 pools.transit=.00001;pools.land({x:0,z:0,r:.02,vx:1,vy:0,poolVolume:.00001});
 for(let i=0;i<6;i++)weatherGrains(small,.1,pools);
 near(q.pores.water+pools.grainEvaporation+pools.volume(),.00001);
 assert.ok(q.pores.saturation<.01&&pools.volume()>=0);
});

test('a dry face wicks a shallow still film only when it reaches the water',()=>{
 const wet=parcel(0,.08,0,.08,0),high=parcel(.2,.11,0,.08,0);
 const sim=scene([wet,high],.012,0),pools=sim.shore.pools;
 pools.activate(0,0);
 const initial=pools.volume();
 near(wet.pores.suction,0);
 weatherGrains(sim,.1,pools);
 assert.ok(wet.pores.water>0&&wet.pores.suction>0);
 near(wet.pores.shear,0);near(high.pores.water,0);
 near(pools.volume()+wet.pores.water+pools.grainEvaporation,initial);
});

test('reversing a current exchanges the exposed and shielded faces, still water only imbibes',()=>{
 for(const speed of [2,-2,0]){
  const a=parcel(-.08),b=parcel(.08),sim=scene([a,b],.29,speed);
  const old=a.pores.water;
  weatherGrains(sim,.1,sim.shore.pools);
  const [up,down]=speed>0?[a,b]:[b,a];
  near(down.pores.shear,0);
  assert.ok(down.pores.water>old);
  if(speed){
   assert.ok(up.pores.shear>0&&up.pores.water>down.pores.water);
   assert.ok(up.body.linvel().x*speed>down.body.linvel().x*speed);
  }else near(a.pores.water,b.pores.water);
 }
});

// Rotation is restrained by the shear fixture. The separate rotating
// control below exercises the same contact with the couples released.
// Same rectangular strip discretised along and across the section. Load
// the free half under gravity, and measure the actual impulse through
// the middle cut. Series contacts cannot increase its failure load.
function strip(n,load){
 const r=.12/n,dt=1/120,island={packets:[]},links=new Map(),section=[];
 let mass=0;
 for(let j=0;j<n;j++)for(let k=0;k<n;k++){
  let prev;
  for(let i=0;i<2*n;i++){
   const p=parcel((2*i+1)*r,(2*j+1)*r,(2*k+1)*r,r);
   p.island=island;island.packets.push(p);mass+=p.mass;
   if(prev){
    const l={a:prev,b:p,rest:2*r,offset:new Vector3(2*r,0,0)};
    links.set(links.size,l);
    if(i===n)section.push(l);
   }
   prev=p;
  }
 }
 supportLoads({islands:[island],links},(x,z,p)=>x<.24?p.position.y-r:-1,-2*load/mass,dt);
 const transmitted=-section.reduce((sum,l)=>sum+l.jy,0)/dt;
 near(island.packets.reduce((sum,p)=>sum+p.body.linvel().y*p.mass,0),0);
 return {mass,transmitted};
}
test('refining the same section preserves mass and the transmitted shear limit',t=>{
 const coarse=strip(2,5000),fine=strip(4,5000);
 near(coarse.mass,fine.mass);
 near(coarse.transmitted,fine.transmitted);
 near(coarse.transmitted,.24**2*.6*suction(.5,.62));
 const light=strip(2,50).transmitted;
 assert.ok(light>40&&light<=50.001);
 t.diagnostic(`16 and 128 parcels · ${coarse.mass.toFixed(4)} kg · ${coarse.transmitted.toFixed(3)} N at yield`);
});

test('removing the second of two footings wakes a sleeping span and the remaining section yields',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','starter');t.after(()=>sim.dispose());
 sim.pondSea=new WindSea(0,0,0);sim.pondSea.seaLevel=-1;sim.pondDensity=1000;
 sim.shore=new ShoreCoupling(sim);
 const radius=.08,volume=4*Math.PI*radius**3/3,st=sim.sandTerrain;
 const base=sim.matter.groundHeight(sim,0,0);
 const make=(i,j)=>({radius,volume,position:new Vector3(2*i*radius,base+(2*j+1)*radius,0),shoreWet:1});
 const packets=[make(-2,0),make(-2,1),make(2,0),make(2,1),...[-2,-1,0,1,2].map(i=>make(i,2))];
 const mid=packets[6];
 sim.matter.addPackets(sim,'section',sim.groundMaterial,[...packets],true,undefined,true);
 const step=n=>{for(let i=0;i<n;i++)sim.step();};
 step(200);
 const island=mid.island;
 assert.ok(island.cached&&island.feet.length===2);
 const height=mid.position.y,other=island.feet.find(q=>q!==island.support);
 const sign=Math.sign(other.position.x);
 for(let i=1;i<=Math.ceil(.8/CELL);i++)for(let j=-2;j<=2;j++)st.change(sign*i,j,-.38);
 sim.dunes.next=0;sim.dunes.update(sim);step(1);
 assert.ok(!mid.island.cached&&!mid.resting);
 step(180);
 assert.ok(mid.position.y<height-.07,`unsupported middle moved ${height-mid.position.y} m`);
 const remaining=Array.from(sim.matter.parts.values()).flatMap(g=>g.packets);
 const inBed=Array.from(st.tiles.values()).reduce((sum,tile)=>sum+tile.heights.reduce((a,b)=>a+b,0),0)*CELL**2;
 near(inBed+Math.ceil(.8/CELL)*5*.38*CELL**2+remaining.reduce((s,p)=>s+p.volume,0),9*volume,1e-7);
 const pools=sim.shore.pools;
 near(remaining.reduce((s,p)=>s+p.pores.water,0)+pools.grainEvaporation+pools.buriedWater,9*volume*.38*.5,1e-8);
 t.diagnostic(`After losing one foot the span dropped ${(height-mid.position.y).toFixed(3)} m`);
});

test('a freely turning shear pair conserves linear and angular momentum and dissipates slip',()=>{
 const a=parcel(-.08),b=parcel(.08),island={packets:[a,b]};
 const total=()=>{
  const linear=new Vector3(),angular=new Vector3();let energy=0;
  for(const p of island.packets){
   const v=p.body.linvel(),w=p.body.angvel(),I=.4*p.mass*p.radius**2;
   linear.addScaledVector(v,p.mass);
   angular.addScaledVector(p.position.clone().cross(v),p.mass).addScaledVector(w,I);
   energy+=.5*(p.mass*v.lengthSq()+I*w.lengthSq());
  }
  return {linear,angular,energy};
 };
 for(const p of island.packets){
  p.island=island;
  const w=new Vector3();
  p.body.angvel=()=>w;p.body.setAngvel=q=>w.copy(q);
 }
 a.body.linvel().set(0,1,.3);b.body.linvel().set(0,-1,-.3);
 const start=total();
 supportLoads({islands:[island],links:new Map([[0,{a,b,rest:.16}]])},()=>-1,0,1/120);
 const end=total();
 near(start.linear.distanceTo(end.linear),0);near(start.angular.distanceTo(end.angular),0);
 assert.ok(end.energy<start.energy&&a.body.angvel().length()>0);
});

test('equal currents strip a nearly flooded face while additional confinement or shielding keeps it intact',()=>{
 const layer=()=>{const p=parcel();p.pores.water=.999*p.pores.capacity;refresh(p);return p;};
 const exposed=layer(),clamped=layer(),poured=layer(),shielded=layer(),still=layer();
 clamped.pores.pressure=600;
 const bed=new MaterialBed(water,true);
 const dry=scene([poured],-1,0);
 dry.matter.beds.set('sheet',bed);bed.sim=dry;
 bed.add(0,0,.16*BED_CELL**2,'vessel');
 bed.at(0,0).vx=2;
 for(const sim of [scene([exposed],.16,2),scene([clamped],.16,2),dry,
  scene([parcel(-.16),shielded],.16,2),scene([still],.16,0)]){
  weatherGrains(sim,1/24,sim.shore.pools);
 }
 near(exposed.pores.shear,poured.pores.shear);
 near(exposed.pores.water,poured.pores.water);
 assert.ok(exposed.pores.saturation<1&&exposed.scoured&&poured.scoured);
 assert.ok(!clamped.scoured&&!shielded.scoured&&!still.scoured);
});

test('permeability controls uptake, adjacent pores exchange water, and a film can only be lifted once',()=>{
 const a=parcel(),b=parcel(.16),sim=scene([a,b],.22,0),pools=sim.shore.pools;
 a.pores.permeability=0;
 const initial=a.pores.water;
 weatherGrains(sim,.1,pools);near(a.pores.water,initial);
 assert.ok(b.pores.water>initial);
 sim.pondSea.height=()=>-1;sim.materialWorld={air:{humidity:1}};
 sim.matter.capillary={links:new Map([[1,{a,b}]])};
 a.pores.permeability=b.pores.permeability;
 const wet=b.pores.water;
 weatherGrains(sim,.2,pools);
 near(a.pores.water+b.pores.water,initial+wet);
 assert.ok(b.pores.water<wet&&a.pores.water>initial);
 const depth=.5*pools.capacity;
 pools.bury(0,0,depth*AREA);
 near(pools.liftFilm(0,0,AREA,1),depth*AREA);
 near(pools.liftFilm(0,0,AREA,1),0);
});

test('a wet beach scoop carries its pore water through the hand and the split into moving grains',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 const st=sim.sandTerrain,sea=sim.pondSea;
 sim.shore=new ShoreCoupling(sim);
 const {x,y:z}=waterline(st.base.landscape,sea.seaLevel);
 const point=new Vector3(x,st.height(x,z),z);
 sea.seaLevel=point.y+.10;sea.setWind(0,0,0);sea.sampleTime(.5);
 physicalGrip(sim,point,.26,{});
 assert.ok(grabBulkMaterials(sim,sea,point,.26));
 const chunk=sim.heldChunk,packets=chunk.handful.packets;
 const mass=chunk.body.mass(),dry=chunk.cut.volume*chunk.material.density;
 const liquid=packets.reduce((sum,p)=>sum+p.pores.water,0);
 assert.ok(liquid>0);
 near(mass,dry+1000*liquid,2e-5);
 dropBodies(sim);releaseChunk(sim);sea.release();
 near(packets.reduce((sum,p)=>sum+p.body.mass(),0),mass,2e-5);
 near(packets.reduce((sum,p)=>sum+p.pores.water,0),liquid);
 t.diagnostic(`Held and released ${dry.toFixed(3)} kg sand and ${(1000*liquid).toFixed(3)} kg pore water`);
});

test('a wet pile sleeps through dry surface wind, keeps exchanging water and wakes on approach and pickup',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{groundMaterialId:'sand',wind:{speed:0,heading:0}});
 const sim=await StudioPhysics.create(lib,'world','starter');t.after(()=>sim.dispose());
 sim.pondSea=new WindSea(0,0,0);sim.pondSea.seaLevel=-2;sim.pondDensity=1000;
 sim.shore=new ShoreCoupling(sim);
 const radius=.08,volume=4*Math.PI*radius**3/3;
 const grains=[0,1].map(i=>({radius,volume,shoreWet:1,
  position:new Vector3(2*i*radius,sim.matter.groundHeight(sim,2*i*radius,0)+radius,0)}));
 const group=sim.matter.addPackets(sim,'bed',sim.groundMaterial,grains,true);
 const step=n=>{for(let i=0;i<n;i++)sim.step();};
 step(150);
 const p=grains[0],mass=p.mass,water=p.pores.water,place=p.position.clone();
 assert.ok(!p.body&&p.island.cached);
 sim.wind.speed=8;group.surfaceMoisture=0;
 step(30);
 assert.equal(sim.matter.activeCount,0);
 assert.ok(!p.body&&p.pores.water<water&&p.mass<mass);
 near(p.mass,p.pores.dry+1000*p.pores.water);
 near(p.position.distanceTo(place),0);
 // A moving solid with a swept path reaching the pile must get actual
 // rigid contacts before it arrives, even though no hand touches the pile.
 const body=sim.world.createRigidBody(sim.R.RigidBodyDesc.dynamic().setTranslation(place.x,place.y+.5,place.z));
 body.setLinvel({x:0,y:-25,z:0},true);
 sim.chunks.set('incoming',{body,radius:.08});
 sim.matter.pagePiles(sim,1/120);
 assert.ok(p.body?.isValid());
 near(p.body.mass(),p.mass,1e-5);
 sim.chunks.delete('incoming');sim.world.removeRigidBody(body);
 step(70);
 assert.ok(!p.body);
 physicalGrip(sim,place,.09,{});
 assert.ok(p.sphereHeld&&p.body?.isValid());
 sim.sphereGrip.target.y+=.5;
 step(12);
 assert.ok(p.position.y>place.y+.02);
 dropBodies(sim);
});

// Two feet braced against fixed contacts. Pretend the rigid-body step sees
// no displacement, then slide one foot a small amount on every step.
test('a saturated contact can sleep only after the loaded pose stops creeping',()=>{
 const a=parcel(),b=parcel(.18),island={packets:[a,b],support:a};
 const link={a,b,rest:.16};
 const structure={islands:[island],links:new Map([[1,link]])};
 for(const p of island.packets){
  p.body.isSleeping=()=>true;
  p.body.applyImpulse=()=>{};
  p.resting=true;p.island=island;p.pores.suction=1;
 }
 const step=()=>supportLoads(structure,()=>0,-9.81,1/120,{});
 for(let i=0;i<80;i++){
  b.position.x+=.00008;step();
  assert.ok(island.loaded);
 }
 for(let i=0;i<45&&island.loaded;i++)step();
 assert.equal(island.loaded,false);
 b.pores.suction=0;
 step();
 assert.ok(island.loaded);
});
