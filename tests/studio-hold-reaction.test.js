import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import R from '@dimforge/rapier3d-compat';
import {RodWorld} from '../src/xpbd-rod.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {advancePhysicalGrip,softGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {prepareLoads,releaseOverloaded} from '../src/asset-studio/joint-load.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {handWrench} from '../src/asset-studio/island-shore/grip-reaction.js';
import {solveStock} from '../src/asset-studio/island-shore/stock-contact.js';
import {closeSweeps} from '../src/asset-studio/island-shore/work-balance.js';

await R.init();
const V=(...p)=>new Vector3(...p);
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

function bench(t,{bed=()=>0,r=.04,mass=2,wrack=false,strength=2.5e6}={}){
 const land={height:()=>0,seed:1},world=new R.World(V());
 const material={tensileStrength:strength,youngModulus:1e8,cohesion:12000};
 const sim={R,world,bodies:new Map(),chunks:new Map(),paintedHinges:{},
  materialWorld:{palette:new Map([['driftwood',material]])},
  matter:{groundHeight:(_,x,z)=>bed(x,z),parts:new Map()}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>{props.dispose();world.free();});
 const hands=new BeachHands(sim,{props});
 const reports=[],sections=[];
 sim.shore={sim,props,land,onContactBalance:b=>reports.push(b)};
 sim.onSectionLoad=(_,face,f,m,result)=>sections.push({face,f,m,...result});
 const g={id:0,x:0,z:0,baseH:.5-r,r:.5+r,mass,indices:[0],itemIndices:[0],timber:!wrack};
 if(wrack)Object.assign(g,{wrackBank:true,wrackRank:.1,wrackSector:'gulf:1',
  grain:{ux:1,uz:0,length:1,thickness:r*2,slopeX:0,slopeZ:0,roll:0,relativeDensity:1.1}});
 const e={cx:0,cy:.5,cz:0,ax:.5,ay:0,az:0,bx:0,by:0,bz:r,nx:0,ny:r,nz:0,anchor:g,boundR:.5+2*r};
 const tile={groups:[g],items:[{x:0,y:.5,z:0,anchor:g,materialId:wrack?'sargassum-wrack':'driftwood'}],ellipsoids:[e]};
 props.land=land;props.tiles.set('0,0',tile);
 function grab(slot,x,cap=500){
  hands.select(slot);
  const p=V(x,.5,0),grip=sim.sphereGrip={target:p.clone(),mass:g.mass,bounded:true,
   items:[],soft:[],packets:[],forceLimit:cap,carrier:{velocity:V(),position:p,move:q=>props.moveGrab(q)}};
  assert.equal(props.beginGrab(p,.018,g),1);
  return grip;
 }
 function step(n,dt=1/120,stock=false){
  for(let i=0;i<n;i++){
   hands.step(advancePhysicalGrip,dt);
   if(stock){solveStock(props,dt,land);closeSweeps(sim.shore);}
  }
 }
 return {sim,g,tile,props,hands,grab,step,sections,reports,material};
}

test('swapping slots, latch order and focus preserves signed load, stored work and position',t=>{
 for(const dt of [1/60,1/120])for(const reverse of [true,false])for(const slot of [0,1]){
  const {grab,step,hands,reports,sections,tile}=bench(t);
  const [a,b]=reverse?[.4,-.4]:[-.4,.4];
  const one=grab(slot,a),two=grab(1-slot,b);
  const [left,right]=reverse?[two,one]:[one,two];
  right.target.x+=.1;
  step(1,dt);
  assert.ok(handWrench(right).force.x>0&&handWrench(right).force.x<120);
  step(179,dt);hands.select(slot);step(180,dt);
  close(handWrench(right).force.x,120);close(handWrench(left).force.x,-120);
  close(sections.at(-1).f.x,120);close(sections.at(-1).m.length(),0);
  close(tile.ellipsoids[0].cx,.05);
  close(reports.at(-1).elasticAfter,3);close(reports.at(-1).input,0);
  right.target.x-=.1;
  step(360,dt);close(handWrench(right).force.length(),0);
  close(reports.at(-1).elasticAfter,0);
  for(const b of reports)close(b.residual,0);
  assert.equal(reports.length,720);
 }
});

test('actual joint, confined end and a second hand carry the same axial pull',t=>{
 const dt=1/120,load=120;
 for(const attached of [false,true]){
  const {grab,step,sections}=bench(t,{bed:x=>attached&&x<-.23?.8:0});
  const right=grab(1,.4);
  if(!attached)grab(0,-.4);
  right.target.x+=load/1200;
  step(360,dt);
  close(handWrench(right).force.x,load);
  const section=sections.at(-1);
  close(section.f.x,load);close(section.ratio,load/(2.5e6*Math.PI*.04**2));
  if(attached)close(right.points[0].bearing.f.x,-load);
 }
 // This support is a real rigid joint. Read its reaction from momentum
 // balance, independently of the grip solver and section calculation.
 const {sim}=bench(t),{world}=sim;
 world.timestep=dt;
 const fixed=world.createRigidBody(R.RigidBodyDesc.fixed());
 const body=world.createRigidBody(R.RigidBodyDesc.dynamic());
 world.createCollider(R.ColliderDesc.ball(.1).setMass(2),body);
 const parent={body:fixed,forceSamples:[]},child={body,fluidVolume:.01,forceSamples:[]};
 const anchor=V(-.4,0,0);
 const joint=world.createImpulseJoint(R.JointData.fixed(anchor,{x:0,y:0,z:0,w:1},anchor,{x:0,y:0,z:0,w:1}),fixed,body,true);
 const links=sim.joints=[{child,parent,anchorChild:anchor,joint,j:{},support:1}];
 const mass=body.mass(),local=V(.4,0,0);
 const grip=sim.sphereGrip={target:V(1,0,0),mass,bounded:true,forceLimit:load,
  items:[{body,record:child,local,mass,offset:V()}],soft:[]};
 advancePhysicalGrip(sim,dt);
 const before=prepareLoads(links,world.gravity);
 world.step();releaseOverloaded(sim,before,dt,links);
 close(handWrench(grip).force.x,load);
 close(parent.forceSamples[0].force.x,load,.001);
 close(child.forceSamples[1].force.x,-load,.001);
 close(child.forceSamples[0].force.x,load);
 assert.equal(child.forceSamples.length,2);
 dropBodies(sim);close(handWrench(grip).force.length(),0);
});

test('a real stop loads a held beam and removing it ends the compression',t=>{
 const {sim,g,grab,step,sections,reports}=bench(t);
 const wall=sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(-.65,.5,0));
 sim.world.createCollider(R.ColliderDesc.cuboid(.1,.25,.25),wall);
 sim.bodies.set('stop',{body:wall});
 const grip=grab(0,.4,120),st=g.manual;
 step(1,1/24,true);
 grip.target.x-=1;
 step(20,1/24,true);
 close(st.dx,-.01,.0001);close(grip.carrier.velocity.x,0,.0001);
 close(handWrench(grip).force.x,-120);
 close(st.reactions[0].f.x,120,.001);
 close(sections.at(-1).f.x,-120,.001);
 close(sections.at(-1).ratio,0);
 for(const b of reports)close(b.residual,0,.00001);
 sim.bodies.clear();sim.world.removeRigidBody(wall);
 step(5,1/24,true);
 assert.ok(st.dx<-.5);assert.equal(st.reactions.length,0);
});

test('removing the fill under load releases the bearing without a new grab',t=>{
 let covered=true;
 const {grab,g,step,tile}=bench(t,{bed:x=>covered&&x<-.15?1:0});
 const grip=grab(0,.4);
 grip.target.z=.05;
 step(120);
 const {bearing,reaction}=grip.points[0];
 close(reaction.f.z,60);
 close(bearing.f.z,-60);
 close(bearing.torque.y,60*(reaction.p.x-bearing.p.x));
 assert.ok(g.manual.locked);
 covered=false;
 step(90);
 assert.ok(!g.manual.locked&&g.manual.held);
 assert.ok(grip.carrier.position.z>.049);
 assert.equal(tile.groups.length,1);
});

test('section geometry, material strength and the smaller force limit decide failure',t=>{
 function loaded(radius,strength,cap){
  const {grab,step,tile,hands,reports}=bench(t,{r:radius,strength});
  const a=grab(0,-.4,cap),b=grab(1,.4,400);
  a.target.x-=.15;b.target.x+=.15;
  step(120);
  if(tile.groups.length===1){
   close(handWrench(a).force.x,-cap);close(handWrench(b).force.x,cap);
   hands.select(0);
   hands.garden.props.endGrab();dropBodies(hands.sim);step(180);
   close(handWrench(b).force.x,0,.001);
  }else{
   assert.notEqual(a.points[0].st,b.points[0].st);
   close(a.mass+b.mass,2);
  }
  for(const e of reports)close(e.residual,0);
  return tile.groups.length;
 }
 assert.equal(loaded(.02,1e5,100),1);
 assert.equal(loaded(.02,1e5,150),2);
 assert.equal(loaded(.04,1e5,150),1);
 assert.equal(loaded(.02,2e5,150),1);
});

test('a slack fold carries no load and a taut strand measures the same tension at either end',t=>{
 let force;
 for(const dt of [1/60,1/90,1/120,1/240])for(const reverse of [false,true]){
  const {grab,step,tile}=bench(t,{wrack:true,mass:.25,r:.05});
  const a=grab(+reverse,-.5),b=grab(1-reverse,.5);
  a.target.x+=.1;b.target.x-=.1;
  step(2/dt,dt);
  close(handWrench(a).force.length(),0);
  close(handWrench(b).force.length(),0);
  a.target.x-=.101;b.target.x+=.101;
  step(3/dt,dt);
  const tension=handWrench(b).force.x;
  assert.ok(tension>1);
  close(tension,-handWrench(a).force.x);
  close(tension,force??=tension);
  assert.equal(tile.groups.length,1);
 }
});

test('drawn rods report the final point multiplier once, and release removes it',t=>{
 const {sim,hands}=bench(t),world=sim.paintedHinges.rodWorld=new RodWorld({gravity:0});
 const rod=world.add({points:[[0,0,0],[.25,0,0],[.5,0,0]],lineDensity:1});
 const grips=[];
 for(const i of [0,1]){
  hands.select(i);softGrip(sim,V(i*.5,0,0),.025);
  const g=sim.sphereGrip;
  g.target.x+=i?.1:-.1;g.forceLimit=4;grips.push(g);
 }
 for(let i=0;i<60;i++){hands.step(advancePhysicalGrip,1/120);world.advance(1/120);}
 for(const [i,k] of [rod.handGrip,rod.otherHandGrip].entries()){
  const measured=handWrench(grips[i]).force;
  close(measured.x,k.lambda.x*world.hz**2);
  assert.ok(measured.length()>.1&&measured.length()<=4+1e-8);
 }
 dropBodies(sim);
 close(handWrench(grips[1]).force.length(),0);
 assert.ok(rod.handGrip);
});

test('sharing the weight on uneven lever arms and opening a strained hold',t=>{
 for(const reverse of [true,false]){
  const {sim,hands,grab,step,reports,props}=bench(t);
  sim.world.gravity=V(0,-9.81,0);
  const a=grab(0,reverse?.2:-.4),b=grab(1,reverse?-.4:.2);
  const [left,right]=reverse?[b,a]:[a,b];
  step(90);
  close(handWrench(left).force.y,6.54);
  close(handWrench(right).force.y,13.08);
  close(handWrench(left,V(0,.5,0)).moment.z+handWrench(right,V(0,.5,0)).moment.z,0);
  left.target.x-=.05;right.target.x+=.05;
  step(180);
  close(handWrench(left).force.x,-120);
  close(handWrench(right).force.x,120);
  const heat=sim.shore.contactHeatJ;
  hands.select(0);
  props.endGrab();dropBodies(sim);
  close(handWrench(a).force.length(),0);
  close(sim.shore.contactHeatJ-heat,3);
  close(reports.at(-1).residual,0);
  step(2);
  close(handWrench(b).force.y,19.62);
  assert.equal(reports.filter(b=>b.kind==='release').length,1);
 }
});

test('two grips on a confined beam load both sides of the bearing in either order',t=>{
 const result=[];
 for(const reverse of [false,true]){
  const {grab,step,sections}=bench(t,{bed:x=>Math.abs(x)<.14?.85:0});
  const a=grab(0,reverse?.4:-.4),b=grab(1,reverse?-.4:.4);
  const [left,right]=reverse?[b,a]:[a,b];
  left.target.x-=.025;right.target.x+=.05;
  step(180);
  const loads=sections.slice(-4).map(s=>s.f.x);
  assert.ok(loads.some(x=>Math.abs(x-30)<1e-6)&&loads.some(x=>Math.abs(x-60)<1e-6));
  result.push(loads);
 }
 assert.equal(result[0].length,result[1].length);
 result[0].forEach((f,i)=>close(f,result[1][i]));
});

for(const [hz,n] of [[60,3],[90,4],[120,5]])test('driven stock sharing its load at '+hz+' Hz',t=>{
 const {sim,g,grab,step,props}=bench(t,{mass:2});
 sim.world.gravity=V(0,-9.81,0);
 const grip=grab(0,0);
 // The load slides on a vertical guide. It has only compressive contact
 // with the stock. Removing it should leave just the stock's weight.
 const cap=sim.world.createRigidBody(R.RigidBodyDesc.dynamic().lockRotations().enabledTranslations(false,true,false).setTranslation(0,.59,0));
 sim.world.createCollider(R.ColliderDesc.cuboid(.035,.05,.035).setMass(1),cap);
 sim.bodies.set('top',{body:cap});
 sim.world.timestep=1/hz;
 for(let i=0;i<55;i++){
  grip.target.y=.5+Math.min(.25,.22*i*n/hz);
  for(let j=0;j<n;j++){step(1,1/hz);sim.world.step();}
  solveStock(props,n/hz,props.land);closeSweeps(sim.shore);
 }
 assert.ok(g.manual.dy>.2&&g.manual.dy<.25);
 close(cap.translation().y,.59+g.manual.dy,.001);
 close(g.manual.reactions.reduce((sum,r)=>sum+r.f.y,0),-9.81,.01);
 close(handWrench(grip).force.y,29.43,.01);
 sim.bodies.clear();sim.world.removeRigidBody(cap);
 for(let i=0;i<30;i++){
  step(n,1/hz);solveStock(props,n/hz,props.land);closeSweeps(sim.shore);
 }
 close(handWrench(grip).force.y,19.62,.01);
});

test('both palms sample the same moving sheet before applying either impulse',t=>{
 for(const reverse of [true,false]){
  const {sim,hands}=bench(t);
  const body={positions:new Float32Array(3),velocities:new Float32Array(3),inverseMass:[1]};
  sim.fabrics={objects:new Set([body])};
  const grips=[];
  for(const sign of [-1,1]){
   hands.select(+(reverse?sign<0:sign>0));
   const point={body,mass:1,ids:[0],w:[1],offset:V()};
   grips.push(sim.sphereGrip={target:V(sign*.05,0,0),items:[],soft:[point],mass:1,bounded:true});
  }
  hands.step(advancePhysicalGrip,1/90);
  const load=handWrench(grips[1]).force.x;
  assert.ok(load>0);close(handWrench(grips[0]).force.x,-load);
  close(body.velocities[0],0);
  dropBodies(sim);
  close(handWrench(grips[1]).force.length(),0);
 }
});
