import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {loadPhysics,StudioPhysics} from '../src/asset-studio/physics.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LooseMatter} from '../src/asset-studio/loose-matter.js';
import {MaterialBed,BED_CELL} from '../src/asset-studio/material-bed.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LiquidHeat,setCoating} from '../src/asset-studio/liquid-heat.js';
import {gels} from '../src/asset-studio/island-shore/gels.js';
import {discharge} from '../src/asset-studio/vessel-pressure.js';
import {ATM,waterSaturationK,boilingPoint,localPressure} from '../src/asset-studio/boiling.js';
import {surfaceState,activeMass,heat,conditionLiquid,ventLiquid,exchangePair,react} from '../src/asset-studio/material-reactions.js';

const materials=seedLibrary().materials,mat=id=>materials.find(m=>m.id===id);
const water=mat('water');
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const gas=()=>({water:0,vapour:0,heat:0});
function live(){
 const w=new MaterialWorld(materials);
 w.fire=new FireDynamics(w);w.liquids=new LiquidHeat();
 return w;
}
test('steam-table temperatures, elevation and liquid head, including every liquid and shore gel',()=>{
 for(const [p,t] of [[80000,366.635],[ATM,373.124],[200000,393.362],[1e6,453.036],[10e6,584.149]])close(waterSaturationK(p),t,.002);
 assert.ok(localPressure(ATM,2000,0,1000,9.81,293)<82000);
 close(localPressure(ATM,0,10,1000,9.81,293),ATM+98100);
 for(const m of [...materials.filter(m=>m.phase==='liquid'),...Object.values(gels)]){
  close(boilingPoint(m,ATM),m.boilingPoint,.03);
  assert.ok(boilingPoint(m,80000)<boilingPoint(m,ATM)&&boilingPoint(m,200000)>boilingPoint(m,ATM));
 }
});
test('pressure release flashes hot water and accounts for mass and energy on the plateau',()=>{
 const s=surfaceState(water,'water',new Vector3(),.02,.5),c=gas();
 conditionLiquid(s,200000);heat(s,.5*4184*90);
 close(s.t,383.15);close(ventLiquid(s,c),0);
 const before=s.h*activeMass(s);
 conditionLiquid(s,ATM);close(s.t,waterSaturationK(ATM));
 const kg=ventLiquid(s,c);
 assert.ok(kg>.009&&kg<.01);
 close(before,s.h*activeMass(s)+(s.h+2260000)*kg);
 close(c.water,kg);close(activeMass(s)+kg,.5);close(s.bulkWater,activeMass(s));
 close(ventLiquid(s,c),0);
});
test('brine and gel concentrate then leave solids, oil vapour does not humidify air',()=>{
 for(const m of [mat('brine'),...Object.values(gels).map(g=>({...water,...g}))]){
  const s=surfaceState(m,'solution',new Vector3(),.01,.1),c=gas();
  conditionLiquid(s,ATM);const initial=s.boilK;
  heat(s,120000);ventLiquid(s,c);
  assert.ok(s.boilK>initial&&s.bulkWater>0);
  heat(s,180000);ventLiquid(s,c);
  close(c.water,.1*m.waterContent);close(activeMass(s),.1*(1-m.waterContent));close(c.vapour,0);
  assert.ok(s.residue);close(s.melt,0);close(ventLiquid(s,c),0);
 }
 const oil=surfaceState(mat('oil'),'oil',new Vector3(),.01,.1),c=gas();
 conditionLiquid(oil,ATM);heat(oil,80000);
 assert.ok(ventLiquid(oil,c)>0);close(c.water,0);assert.ok(c.vapour>0);
});

async function vessel(){
 const R=await loadPhysics(),sim=new StudioPhysics(R,9.81);
 sim.materialWorld=live();sim.matter=new LooseMatter();sim.wind={speed:0,heading:0};
 sim.groundMaterial=mat('stone');sim.waterMaterial=water;
 sim.ground=sim.world.createRigidBody(R.RigidBodyDesc.fixed());
 const box=(key,id,x,y,z,half)=>{
  const body=sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y,z));
  sim.world.createCollider(R.ColliderDesc.cuboid(...half).setDensity(mat(id).density),body);
  const r={key,body,scale:new Vector3(1,1,1)};
  sim.bodies.set(key,r);
  sim.materialWorld.bind(r,[{type:'box',center:[0,0,0],half,materialId:id}]);
  return r.field.sites;
 };
 const bottom=box('bottom','stone',0,.4,0,[.10,.012,.10]);
 for(const sign of [-1,1]){
  box('side'+sign,'stone',sign*.09,.462,0,[.01,.05,.10]);
  box('end'+sign,'stone',0,.462,sign*.09,[.08,.05,.01]);
 }
 const d={x:0,y:.432,z:0,r:.02,releaseId:1};
 sim.pondSea={height:()=>-1,drops:[d]};
 return {sim,w:sim.materialWorld,bottom,d,box,tick(){sim.time+=.125;sim.materialWorld.step(sim,.125);}};
}
test('a hot stone vessel heats real drops by contact and loses water, a gap cuts conduction',async()=>{
 const {sim,w,bottom,d,tick}=await vessel();
 try{
  sim.world.step();
  const out={...d,x:.5};sim.pondSea.drops.push(out);
  for(const s of bottom)heat(s,activeMass(s)*s.material.heatCapacity*370);
  const s=w.liquids.drop(sim,d),cold=w.liquids.drop(sim,out);
  for(let i=0;i<640&&!w.liquids.vaporizedKg;i++)tick();
  assert.ok(w.liquids.vaporizedKg>0,'vessel reached '+s.t+' K');
  assert.ok(cold.t<310&&d.r<out.r);close(s.t,s.boilK,.1);
  close(w.liquids.support(sim,0,0,.43,.38),.412,1e-4);
  assert.equal(w.liquids.support(sim,.6,0,.43,.38),undefined);
 }finally{sim.world.free();}
});
test('heating loose water spends the whole volume, removes exhausted rigid packets and clears both hands',async()=>{
 const {sim,w,tick}=await vessel();
 try{
  const p={position:new Vector3(.8,.7,0),volume:.0005,radius:.05};
  sim.matter.addPackets(sim,'batch',water,[p]);
  sim.world.step();w.collectLoose(sim);
  const s=w.loose.get('batch/water');
  close(s.mass,.5);w.apply(s,'bulkHeat',1.2);
  tick();assert.ok(s.mass<.48&&s.mass>.45);close(p.volume*1000,s.mass);close(p.body.mass(),s.mass,1e-5);
  const hand=()=>({packets:[p],items:[{body:p.body,mass:s.mass}],mass:s.mass});
  sim.sphereGrip=hand();sim.beachHands={parked:{sphereGrip:hand()}};
  heat(s,activeMass(s)*3e6);tick();
  assert.equal(sim.matter.count,0);assert.equal(sim.matter.parts.size,0);assert.equal(w.loose.size,0);
  assert.equal(sim.sphereGrip.items.length+sim.beachHands.parked.sphereGrip.packets.length,0);
 }finally{sim.world.free();}
});
test('burning wood under a cold stone vessel can bring the water to a boil',async()=>{
 const {sim,w,box,d,tick,bottom}=await vessel();
 try{
  const fuel=box('fuel','wood',0,.26,0,[.13,.045,.13]);
  sim.world.step();
  const s=w.liquids.drop(sim,d);
  for(const f of fuel)heat(f,activeMass(f)*f.material.heatCapacity*430);
  for(let i=0;i<1440&&!w.liquids.vaporizedKg;i++)tick();
  assert.ok(w.fire.totals.burnedKg>0);
  assert.ok(s.rate>0,'water '+s.t+' K, stone '+bottom[0].t+' K, remaining '+s.mass+' kg, fire '+w.fire.totals.burnedKg+' kg');
  close(s.t,s.boilK,.1);
 }finally{sim.world.free();}
});
test('pressure and phase change reach a finite puddle, with the dry salt retained',async()=>{
 const {sim,w,tick}=await vessel();
 try{
  const bed=new MaterialBed(mat('brine'),true);sim.matter.beds.set('brine',bed);
  bed.add(.8,0,.0005,'salt');
  const s=bed.thermalAt(.8,0,true);
  w.air.pressurePa=80000;tick();
  assert.ok(s.boilK<369);
  const before=s.mass;
  heat(s,activeMass(s)*3e6);tick();
  assert.ok(s.residue);close(s.mass,before*.04);
  assert.ok(w.liquids.crust.has(s));
  bed.add(.8,0,.0005,'salt');tick();
  assert.ok(!s.residue&&!w.liquids.crust.has(s));
  close(s.deposit.h*BED_CELL**2*s.material.density,s.mass);
 }finally{sim.world.free();}
});
test('hot bath, finite binder uptake, air drying and rewetting have distinct effects on seagrass',()=>{
 const lib=seedLibrary();installCoastalMaterials(lib);
 const wrack=lib.materials.find(m=>m.id==='seagrass-wrack');
 function soak(id,hot){
  const m=id?{...water,...gels[id]}:water;
  const f=surfaceState(wrack,'strand',new Vector3(),.006,.015);
  f.wrack={};f.radius=.05;
  const b=surfaceState(m,'bath',new Vector3(),.03,.35);
  const w=live(),dt=.125,sim={materialWorld:w,world:{gravity:{y:-9.81}},wind:{speed:2,heading:0}};
  b.radius=.08;b.gelBody={thickness:.03};
  const edges=[];
  const link=(a,b,area)=>edges.push([a,b,area]);
  for(let i=0;i<400;i++){
   conditionLiquid(b,ATM);
   if(hot)heat(b,activeMass(b)*m.heatCapacity*(b.boilK-b.t));
   edges.length=0;
   w.liquids.connect(sim,[b,f],new Map(),link,dt);
   for(const e of edges)exchangePair(...e,dt);
   react(f,w.air,gas(),dt,2);setCoating(f,dt);
   ventLiquid(b,gas());
   assert.ok(f.t<=b.boilK+.01);
  }
  if(!hot){assert.equal(f.treatment,undefined);return;}
  assert.ok(f.treatment.bleach>.8);
  if(id)assert.ok(f.treatment.white>.95);else assert.equal(f.treatment.white,undefined);
  close(f.treatment.bond,0);
  close(activeMass(b)-b.bulkWater+f.treatment.binder,.35*(1-m.waterContent));
  w.liquids.connect(sim,[f],new Map(),link,dt);
  for(let i=0;i<14400;i++){
   react(f,w.air,gas(),dt,2);setCoating(f,dt);
  }
  assert.ok(f.treatment.flake>.48,JSON.stringify([f.treatment,f.water/f.mass]));
  const bond=f.treatment.bond;
  f.submerged=true;f.water=f.mass*.22;setCoating(f,dt);
  close(f.treatment.bond,0);
  return bond;
 }
 soak('slick-film',false);
 close(soak(null,true),0);
 assert.ok(soak('shell-glue',true)>.48);
 assert.ok(soak('slick-film',true)<.1);
 assert.ok(soak('wrack-gel',true)<.2);
});
test('a dropped water parcel settles in a physical vessel, then boils on the contacted floor',async t=>{
 const {sim,w,box,bottom}=await vessel();
 try{
  sim.pondSea.drops=[];
  const fuel=box('fuel','wood',0,.26,0,[.13,.045,.13]);
  const p={position:new Vector3(0,.54,0),volume:.00004,radius:.021};
  sim.matter.addPackets(sim,'cup',water,[p]);
  for(const f of fuel)heat(f,activeMass(f)*f.material.heatCapacity*430);
  const dt=sim.world.timestep;
  for(let i=0;i<180/dt&&!w.liquids.vaporizedKg;i++){
   sim.world.step();sim.time+=dt;sim.matter.update(sim,dt);w.step(sim,dt);
  }
  const s=w.loose.get('cup/water');
  assert.ok(s&&s.rate>0,'water reached '+s?.t+' K');
  assert.ok(w.edges.some(e=>e.a===s&&bottom.includes(e.b)));
  close(p.position.y,.412+p.radius,.004);
  close(s.mass,p.volume*1000);
  t.diagnostic('first boil at '+sim.time.toFixed(2)+' s, '+(s.t-273.15).toFixed(2)+' °C with '+(s.mass*1000).toFixed(2)+' g remaining');
 }finally{sim.world.free();}
});
test('gel evaporation thins a tracked section and prolonged heat damages the spring gel fastest',async()=>{
 const {sim,w,tick}=await vessel();
 try{
  const stones={local:new Map(),gelBodies:new Set()};
  sim.shore={stones};
  const sites=[];
  for(const id of ['wrack-gel','shell-glue','slick-film']){
   const b={px:sites.length+.5,pz:0,floor:.2,lift:0,radius:.08,thickness:.03,invMass:4,id,gel:id,revision:0};
   stones.local.set(id,b);stones.gelBodies.add(b);
   const s=w.liquids.gel(sim,b);
   w.apply(s,'bulkHeat',1.2);sites.push(s);
  }
  for(let i=0;i<60;i++)tick();
  const [bell,glue,film]=sites.map(s=>s.gelBody);
  assert.ok(bell.heatDamage>glue.heatDamage&&glue.heatDamage>film.heatDamage);
  for(const s of sites){
   assert.ok(s.gelBody.concentration>0&&s.mass<.25);
   close(s.gelBody.thickness,.03*s.mass/.25);
   close(s.mass*s.gelBody.invMass,1);
  }
  assert.equal(w.liquids.emissions.length,0);
 }finally{sim.world.free();}
});
test('evaporation of pool water debits transit once and removes empty drops from a parked grip',async()=>{
 const {sim,w,d,tick}=await vessel();
 try{
  const sea=sim.pondSea;
  d.poolVolume=4*Math.PI/3*d.r**3;d.held=true;
  sea.pools={transit:d.poolVolume,evaporated:0,absorbed:0};sea.parkedHand={held:[{drop:d}]};
  const original=d.poolVolume,s=w.liquids.drop(sim,d);
  w.apply(s,'bulkHeat',1.5);tick();
  close(s.mass/1000,d.poolVolume);close(sea.pools.transit,d.poolVolume);close(sea.pools.evaporated+d.poolVolume,original);
  heat(s,3e6*s.mass);tick();tick();
  close(sea.pools.transit,0);close(sea.pools.evaporated,original);
  assert.equal(sea.drops.length,0);assert.equal(sea.parkedHand.held,null);
  for(let i=0;i<10;i++)tick();
  assert.equal(w.liquids.emissions.length,0);
 }finally{sim.world.free();}
});
test('tearing a treated leaf splits the deposited polymer, water and heat between independent pieces',()=>{
 const w=live(),key='1,2',sites=new Map();
 w.lightning={sites};
 const s=surfaceState(mat('wood'),'litter/'+key+'/0',new Vector3(),.02,.08);
 s.wrack={key,index:0};s.water=.025;s.treatment={bleach:.8,binder:.005,bond:.5,flake:.5};
 sites.set(s.key,s);
 const g={itemIndices:[0],treatment:s.treatment},child={itemIndices:[7]};
 const energy=activeMass(s)*s.h;
 w.liquids.splitWrack({materialWorld:w},key,g,child,.35);
 const other=sites.get('litter/'+key+'/7');
 close(s.mass+other.mass,.08);close(s.water+other.water,.025);
 close(s.treatment.binder+other.treatment.binder,.005);
 close(activeMass(s)*s.h+activeMass(other)*other.h,energy);
 assert.notEqual(g.treatment,child.treatment);
 other.submerged=true;setCoating(other,10);
 close(child.treatment.bond,0);close(g.treatment.bond,.5);
});

async function pressureTest(t,gap=0,slide=false){
 const {sim,w,box,d,tick,bottom}=await vessel();
 for(const site of bottom)site.material={...site.material,waterAffinity:0};
 t.after(()=>sim.world.free());
 const half=slide?.0799:.1;
 box('cover','stone',0,(slide?.474:.512)+gap+.007,0,[half,.007,half]);
 const cover=sim.bodies.get('cover').body;
 sim.world.step();
 const s=w.liquids.drop(sim,d);
 heat(s,s.mass*water.heatCapacity*86);
 tick();
 function step(n){
  for(let i=0;i<n;i++){
   const dt=1/120;
   w.liquids.pressureSolver.advance(sim,w.liquids,dt);
   sim.world.timestep=dt;sim.world.step();sim.time+=dt;w.step(sim,dt);
  }
 }
 return {sim,w,s,cover,step};
}
test('trapped vapour raises the plateau and a free cover lifts and vents',async t=>{
 const {sim,w,s,cover,step}=await pressureTest(t);
 const p=s.pocket;
 assert.ok(p&&p.pressure>ATM+5000&&p.steam>0&&s.boilK>374);
 assert.equal(p.g.leak,0);
 close(p.steam+s.mass,4*Math.PI*.02**3*1000/3,1e-8);
 assert.equal(w.liquids.emissions.length,0);
 cover.setBodyType(sim.R.RigidBodyType.Dynamic,true);
 step(10);
 assert.ok(cover.translation().y>.54);
 assert.ok(!s.pocket&&w.liquids.exhaustKg>0);
});
test('a thin peripheral opening relieves pressure at the seam',async t=>{
 const {w,s,step}=await pressureTest(t,.0004);
 const p=s.pocket;
 close(p.g.leak,4*.16*.0004,1e-7);
 const initial=p.pressure;
 step(8);
 assert.ok(p.pressure<initial&&w.liquids.exhaustKg>0);
 close(w.liquids.emissions[0].position.y,.5122,.00005);
});
test('a guided face moves against gravity and expands the chamber',async t=>{
 const {sim,s,cover,step}=await pressureTest(t,0,true);
 const p=s.pocket,V=p.V,y=cover.translation().y;
 cover.setBodyType(sim.R.RigidBodyType.Dynamic,true);
 const zero={x:0,y:0,z:0},j=sim.R.JointData.prismatic({x:0,y:y-.4,z:0},zero,{x:0,y:1,z:0});
 const joint=sim.world.createImpulseJoint(j,sim.bodies.get('bottom').body,cover,true);
 joint.setLimits(0,.026);
 step(4);
 assert.ok(cover.translation().y>y+.002&&p.V>V);
 close(cover.translation().x,0,.0001);
 assert.ok(p.g.leak>0);
});
test('a hollow sculpt splits at weak bonds under internal load while a strong copy holds',async t=>{
 for(const weak of [false,true]){
  const l=seedLibrary(),asset=l.assets[0],p=asset.parts[0];
  p.physics={fixed:true};
  const stone=l.materials.find(m=>m.id==='stone');
  Object.assign(stone,{tensileStrength:weak?1200:1e8,fractureDelay:.01});
  p.stamps=[stamp('box','add',[0,0,0],[.22,.22,.22],'stone',0),
   stamp('box','subtract',[0,0,0],[.098,.098,.098],'stone',0)];
  l.world.groundMaterialId='stone';l.world.wind={speed:0,heading:0};
  l.world.instances=[{id:'case',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
  const sim=await StudioPhysics.create(l,'world','starter',0);
  t.after(()=>sim.world.free());
  const w=sim.materialWorld;
  w.liquids=new LiquidHeat();
  sim.matter.addPackets(sim,'batch',water,[{position:new Vector3(0,1,0),radius:.022,volume:.000044}]);
  for(let i=0;i<16;i++)sim.step();
  const s=w.loose.get('batch/water');
  heat(s,s.mass*water.heatCapacity*107);
  for(let i=0;i<15;i++)sim.step();
  assert.ok(s.pocket?.pressure>ATM);
  for(let i=0;i<40;i++)sim.step();
  assert.equal(sim.structures[0].brokenBonds>0,weak);
  if(weak)assert.ok(w.liquids.exhaustKg>0);
 }
});

test('two parcels share one headspace and a small central vent has a finite flow area',async t=>{
 const {sim,w,box,d,tick}=await vessel();
 t.after(()=>sim.world.free());
 for(const sign of [-1,1])box('panel'+sign,'stone',0,.519,.0505*sign,[.1,.007,.0495]);
 sim.world.step();
 const second={...d,x:.04};
 sim.pondSea.drops.push(second);
 const s=w.liquids.drop(sim,d),cold=w.liquids.drop(sim,second);
 heat(s,86*s.mass*water.heatCapacity);tick();
 assert.ok(s.pocket&&s.pocket===cold.pocket);
 close(s.pocket.g.leak,.002*.16,1e-7);
 assert.equal(w.liquids.pressureSolver.pockets.size,1);
});

test('condensation on cooler walls returns latent heat without venting through a closed lid',async t=>{
 const {s,step,w}=await pressureTest(t);
 const p=s.pocket,steam=p.steam,air=p.air;
 const surfaces=[...new Set(p.g.faces.flatMap(f=>f.record.field.sites))];
 const wet=()=>surfaces.reduce((m,s)=>m+s.water,0);
 const prior=wet();
 step(10);
 assert.ok(steam>p.steam);
 close(wet()-prior,steam-p.steam,1e-9);
 close(p.air,air);
 assert.equal(w.liquids.exhaustKg,0);
});

test('vent flow scales with opening area and saturates at the sonic limit',()=>{
 const flow=(a,p)=>discharge(a,240000,p,390,461.5);
 assert.equal(flow(.0001,240000),0);
 assert.ok(flow(.0001,205000)>0&&flow(.0001,205000)<flow(.0001,101325));
 close(flow(.0001,101325),flow(.0001,5000));
 close(flow(.0002,101325),2*flow(.0001,101325));
});
