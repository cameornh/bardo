import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import R from '@dimforge/rapier3d-compat';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {sliceFibres} from '../src/asset-studio/island-shore/strand-pull.js';
import {advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {applyEnvironment} from '../src/asset-studio/fluid-forces.js';
import {prepareLoads,releaseOverloaded} from '../src/asset-studio/joint-load.js';
import {sectionFailure} from '../src/asset-studio/island-shore/hull-stress.js';
import {excavate,solidFaces} from '../src/asset-studio/island-shore/hull-section.js';
import {assess,composite,ellipse,hullSection,soundFraction} from '../src/asset-studio/island-shore/residual-section.js';
import {rootFailure} from '../src/asset-studio/island-shore/plant-pull.js';
import {weakestSection} from '../src/asset-studio/island-shore/timber-load.js';
import {balance,motion,settle} from '../src/asset-studio/island-shore/work-balance.js';

const V=(...p)=>new Vector3(...p),scale=V(1,1,1),axis=V(0,1,0);
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const material={density:700,tensileStrength:2.5e6,youngModulus:8e9,fractureGrain:.8,cutEnergy:400,
 fuelEnergy:18e6,ignitionTemperature:600,initialTemperature:300};
const palette=new Map([['stock',material]]);
const stock=()=>{
 const s={type:'box',center:[0,0,0],half:[.05,.5,.05],materialId:'stock'};
 return {...s,faces:solidFaces(s)};
};

function fixture(notch,temperature=300){
 const slot=(shapes,k)=>excavate(shapes,[
  {n:axis,d:.01},{n:V(0,-1,0),d:.01},{n:V(k,0,0),d:-.02}
 ],scale).halves[0];
 const shapes=notch?slot(slot([stock()],-1),1):[stock()];
 const fixed={translation:()=>V(),rotation:()=>new Quaternion(),isDynamic:()=>false,
  isFixed:()=>true,angvel:()=>V(),velocityAtPoint:()=>V(),mass:()=>0};
 const group=[-.3,.3].map(y=>({material,t:temperature,local:V(0,y,0),fuel:1}));
 const r={field:{shapes,scale:1,mapping:shapes.map(()=>group)},body:fixed,mass:0,cutAnchor:V(0,-.5,0),
  priorSpin:V(),scale,forceSamples:[],weakSections:[{n:axis,d:0}],sawn:true};
 const sim={world:{gravity:V()},materialWorld:{palette}};
 return {r,group,sim};
}

// Actual hand impulse, fluid traction, pin reaction and integrated gravity
// all exert 150 N m about the test section. Match the moment, including
// the changed centre of mass of a notched half, rather than actuator inputs.
function drive(t,{r,sim},type,dt,impact){
 const p=V(0,.25,0),mass=600/9.81;
 if(type==='gravity'){
  const removed=r.field.shapes.length===1?0:.06*.1*.01;
  sim.world.gravity.x=150/(material.density*(.005*.25-removed*.005));
 }else if(type==='wind'){
  r.fluidVolume=.01;
  r.floats=[{p,extent:V(.05,.25,.05),volume:.01}];
  const speed=Math.sqrt(600*.55**2/(.61*4*.25*.05))/(.72+.28*p.y/2);
  applyEnvironment(r,null,1000,{heading:0,speed},0,dt);
 }else if(type==='hand'){
  const body=r.body;
  body.isValid=()=>true;
  sim.sphereGrip={target:p.clone().add(V(600*(1+23*dt+155*dt**2)/(mass*155),0,0)),
   items:[{body,record:r,local:p,mass,offset:V()}],soft:[],mass,bounded:true,forceLimit:1650};
  advancePhysicalGrip(sim,dt);
 }else{
  const world=new R.World(V(9.81,0,0));
  t.after(()=>world.free());
  world.timestep=dt;
  const mount=world.createRigidBody(R.RigidBodyDesc.fixed());
  const b=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.25,0));
  world.createCollider(R.ColliderDesc.ball(.05).setMass(mass),b);
  const child={body:b,fluidVolume:.01};
  const joint=world.createImpulseJoint(R.JointData.spherical(p,V()),mount,b,true);
  const links=[{child,parent:r,anchorChild:V(),joint,j:{},support:1}];
  const before=prepareLoads(links,world.gravity);
  world.step();
  if(impact){
   r.body.handle=mount.handle;
   sim.shore={edgeBodies:new Map([[b.handle,{credits:[impact]}],[mount.handle,{}]])};
  }
  releaseOverloaded({world,shore:sim.shore},before,dt,links);
 }
}
function middle({r,sim},dt,books){
 let sample;
 sim.onSectionLoad=(_,face,force,moment,result)=>{
  if(face.normal.y>.999&&Math.abs(face.origin.y)<1e-8)sample={...result,moment:moment.z,area:face.area};
 };
 const split=sectionFailure(sim,r,dt,books);
 return {...sample,split};
}
test('matched bending from a grip, wind, hanging mass and self-weight at two step sizes',async t=>{
 await R.init();
 for(const [cut,temp] of [[false,300],[true,300],[false,750],[true,750]]){
  const values=[];
  for(const dt of [1/120,1/240])for(const kind of ['weight','wind','hand','gravity']){
   const beam=fixture(cut,temp);
   drive(t,beam,kind,dt);
   const c=middle(beam,dt);
   close(c.moment,-150,.005);
   close(c.area,cut?.004:.01);
   assert.equal(c.ratio>1,cut||temp>300);
   assert.equal(!!c.split,cut||temp>300);
   values.push(c.ratio);
  }
  const spread=Math.max(...values)-Math.min(...values);
  assert.ok(spread<.0005);
  t.diagnostic(`${cut?'slotted':'intact'} at ${temp} K, load / capacity ${values[0].toFixed(4)}, spread ${spread}`);
 }
});

test('an eccentric ellipse has the same strength as a stem, loose stock and a faceted solid',()=>{
 // Two opposing force couples. No net translation, angular acceleration
 // or shear at the middle. Only the 9 N m bending moment remains.
 const a=.016,b=.025,applied=9;
 const origin=V(),n=axis,torque=V(0,0,applied);
 const row={cx:0,cy:0,cz:0,ax:0,ay:.5,az:0,bx:a,by:0,bz:0,nx:0,ny:0,nz:b,dryKg:1,band:0};
 const st={g:{itemIndices:[0],indices:[0]},tile:{items:[{materialId:'stock'}],ellipsoids:[row]},
   key:'0,0:0',reactions:[[-.45,1],[-.25,-1],[.25,-1],[.45,1]].map(([y,s])=>({p:V(0,y,0),f:V(-45*s,0,0)}))};
 const points=Array.from({length:128},(_,i)=>V(a*Math.cos(i*Math.PI/64),0,b*Math.sin(i*Math.PI/64)));
 const shape={materialId:'stock',grainAxis:1};
 const state={material,local:origin,t:300,fuel:1};
 const r={field:{shapes:[shape],mapping:[[state]]},scale:V(a,1,b),stemRadius:1,
  body:{rotation:()=>new Quaternion()}};
 const link={child:r,anchorChild:origin,support:1,flexTorque:V(0,0,-3)};
 let ratio;
 const sim={world:{gravity:V()},materialWorld:{palette,lightning:{sites:new Map([['wood/0,0/0/0',state]])}},
  onSectionLoad:(_owner,face,f,m,check)=>{close(Math.abs(m.z),applied);ratio=check.ratio;}};
 const hull=hullSection(r,palette,[{shape,points}],n);
 for(const t of [300,600]){
  state.t=t;
  const expected=applied/(Math.PI*a*a*b*.25*material.tensileStrength)*(t===300?1:2);
  assert.equal(rootFailure(sim,link,V(),V(0,0,6)),expected>1);
  close(ratio,expected);
  assert.equal(!!weakestSection(sim,st),expected>1);
  close(ratio,expected);
  close(assess(hull,V(),torque).ratio/expected,1,.001);
 }
});

test('grain, roll and local heat move the tensile limit without changing the load',()=>{
 const strong=ellipse(V(),V(.01,0,0),V(0,0,.02),material);
 const bend=(p,t=V(0,0,3))=>assess(composite([p],axis),V(),t).ratio;
 close(bend(strong),2*bend(strong,V(3,0,0)));
 assert.ok(bend(strong)<1&&bend({...strong,cosine:0})>1);
 const isotropic={...strong,material:{...material,fractureGrain:0}};
 close(bend({...isotropic,cosine:0}),bend(isotropic));
 const {r,sim,group}=fixture(false);
 // The same sections are cached while temperature changes in place.
 const samples=()=>{
  const out=[];
  sim.onSectionLoad=(_r,face,_f,_m,c)=>{if(face.normal.y>.99)out.push([face.origin.y,c.ratio]);};
  r.forceSamples=[{force:V(),point:V(0,.5,0),torque:V(0,0,150)}];
  sectionFailure(sim,r,1/120);
  return out.sort((a,b)=>a[0]-b[0]).map(p=>p[1]);
 };
 const cold=samples();
 group[0].t=750;
 const hot=samples();
 assert.ok(hot[0]>1&&hot.at(-1)<1);
 group[0].t=300;assert.deepEqual(samples(),cold);
 const site={mass:1,fuel:.6,charFuel:.2,t:300};
 close(soundFraction(material,site),.4);
 close(soundFraction(material,site,.6),.4/.6);
 site.core={mass:3,t:300,fuel:1};close(soundFraction(material,site),.85);
});

test('a bearing directly beneath the load protects a notch, and uniform free fall adds no bending',()=>{
 const beam=fixture(true),{r,sim}=beam;
 r.mass=7;r.body.isFixed=()=>false;r.body.localCom=()=>V();
 sim.world.gravity.set(-9.81,0,0);
 const section=()=>middle(beam,1/120);
 const F=(y,f)=>({point:V(0,y,0),force:V(f,0,0)});
 assert.equal(section().split,undefined);
 r.forceSamples=[F(0,-1200),F(.25,600),F(-.25,600)];
 const spanning=section();
 close(spanning.moment,-150);assert.ok(spanning.split);
 r.forceSamples=[F(0,-1200),F(0,1200)];
 const supported=section();
 close(supported.moment,0);assert.equal(supported.split,undefined);
 r.forceSamples=[];assert.equal(section().split,undefined);
});

test('an impact cannot pay for a snapped section twice or with insufficient work',()=>{
 const beam=fixture(true),{r}=beam;
 r.forceSamples=[{force:V(600,0,0),point:V(0,.25,0)}];
 const check=books=>middle(beam,1/120,books);
 const price=check().price;
 close(price,.004*material.cutEnergy);
 const credit=j=>motion(balance('rigid'),1,j,0);
 const a=credit(price*.7),b=credit(price*.4);
 assert.equal(check([a]).split,undefined);close(a.remaining,.7*price);
 assert.ok(check([a,b]).split);
 close(a.separation+b.separation,price);
 assert.equal(check([a,b]).split,undefined);
 const events=[],shore={onContactBalance:e=>events.push(e)};
 settle(shore,a);settle(shore,b);
 for(const e of events)close(e.residual,0);
 close(events.reduce((s,e)=>s+e.heat,0),price*.1);
});

test('a rotating, partly burnt strip splits off-centre without losing its local velocities',()=>{
 const g={rings:true,indices:[0],itemIndices:[0],mass:3,dryMass:4,id:0};
 const row={cx:1,cy:2,cz:3,ax:1,ay:0,az:0,bx:0,by:.04,bz:0,nx:0,ny:0,nz:.04,dryKg:4,left:.75};
 const tile={groups:[g],items:[{}],ellipsoids:[row]};
 const st={key:'0,0:0',tile,g,vx:1,vy:2,vz:3,bodyState:{omega:V(0,0,4)}};
 const props={view:{activePhysics:{materialWorld:{}}},cuts:new Map(),dynamicGroups:new Map(),settledEdits:new Map(),
  _activateGroup:(key,tile,g)=>g.manual={tile,g},_savePose(){}};
 assert.ok(sliceFibres(props,st,V(1.5,2,3),V(1,0,0),false));
 const momentum=V();
 let energy=0;
 for(const {manual:a,mass,indices} of tile.groups){
  const e=tile.ellipsoids[indices[0]];
  close(a.vy,2+4*(e.cx-1));
  assert.deepEqual(a.stockSpin,V(0,0,4));
  const v=V(a.vx,a.vy,a.vz);
  momentum.addScaledVector(v,mass);
  energy+=.5*mass*(v.lengthSq()+a.stockSpin.z**2*(e.ax**2/3+e.by**2/4));
 }
 close(momentum.distanceTo(V(3,6,9)),0);
 close(energy,1.5*(14+16*(1/3+.04**2/4)));
});

test('the live wind stand carries only the material in each stem and survives still air',async t=>{
 const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
 lib.world.instances=[];
 const sim=await StudioPhysics.create(lib,'world','arch');
 t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 const wind=sim.stand.windWorld;
 for(const speed of [0,6]){
  wind.wind={speed,heading:35,turbulence:0};
  for(let i=0;i<90;i++)wind.step();
  assert.equal(wind.broken,0);
 }
 const sample=sim.stand.samples.find(s=>sim.stand.assets[s.site.variant].id==='example-cabbage-palm');
 const tree=sim.stand.activate({...sample.site,id:'live',x:10,z:10,y:4});
 assert.ok(tree.records.length);
 for(const r of tree.records){
  const ref=wind.get(sample.site.id,r.part.id);
  close(ref.mass/r.mass,1,.0001);
  close(ref.fluidVolume/r.fluidVolume,1,.0001);
  close(ref.stemRadius,r.stemRadius);
 }
});

test('a load transmitted through a pin cannot spend impact work twice at the mounting',async t=>{
 await R.init();
 const beam=fixture(true),dt=1/120;
 const impact=motion(balance('rigid'),1,1.8,0);
 drive(t,beam,'weight',dt,impact);
 const credits=beam.sim.shore.edgeBodies.get(beam.r.body.handle).credits;
 assert.ok(middle(beam,dt,credits).split);
 close(impact.separation,1.6);
 assert.equal(middle(beam,dt,credits).split,undefined);
 close(impact.remaining,.2);
});

test('one softened ligament moves the neutral axis and changes the moment from an axial pull',()=>{
 const skin={fuel:1,t:300},radius=.01,offset=.02;
 const strip=x=>ellipse(V(x,0,0),V(radius,0,0),V(0,0,radius),material,1,
  ()=>x<0?1:soundFraction(material,skin));
 const face=composite([strip(-offset),strip(offset)],axis);
 const pull=x=>assess(face,V(0,600,0),V(0,0,600*x)).ratio;
 const one=600/(Math.PI*radius**2*material.tensileStrength);
 close(pull(0),one/2);
 skin.t=600;
 // The right-hand strip has half the stiffness of its neighbour. Moving
 // the load line a third of the offset left restores uniform elongation.
 close(pull(-offset/3),one/1.5);
 assert.ok(pull(0)>pull(-offset/3));
 skin.t=300;
 close(pull(0),one/2);
});
