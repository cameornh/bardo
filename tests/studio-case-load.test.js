import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {trackRoof} from '../src/asset-studio/shelter-geometry.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {SwashBodies,makeBody,collide} from '../src/asset-studio/island-shore/rigid-swash.js';
import {bindCase,sweepCases,rememberStart} from '../src/asset-studio/island-shore/case-contact.js';

const near=(x,y,e=1e-8)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
const up=new V(0,1,0);
const lobe=(x,y,z,r)=>({cx:x,cy:y,cz:z,ax:r,ay:0,az:0,bx:0,by:r,bz:0,nx:0,ny:0,nz:r});
function shape(parts,h=.024,l=.1){
 const g={x:0,z:0,baseH:0,grain:{length:l,thickness:h,relativeDensity:2.6,slopeX:0,slopeZ:0,ux:1,uz:0}};
 const s=makeBody(g,0,0,'0');
 if(parts)bindCase(s,g,parts);
 s.floor=0;return s;
}
const dry={seaLevel:-1,height:()=>-1,flow:()=>({x:0,y:0,z:0})},bed=()=>0;

function rotor(scale=1,sign=1){
 const r=.00065*scale,arm=.08*scale;
 const a=shape([lobe(0,0,0,2*r),lobe(arm,0,0,r)],.01*scale,.16*scale);
 const b=shape(null,2*r,r/.45);
 a.rotation.setFromAxisAngle(up,-.025*sign);
 a.wy=5*sign;
 b.px=arm;a.lift=.2;b.lift=.2-r;
 return {a,b,r,arm};
}
const firstHit=(arm,r)=>(.025-2*Math.asin(r/arm))/5;
test('a rotating tip crosses between two clear poses, in either order, size and direction',()=>{
 for(const scale of [1,.22])for(const sign of [1,-1]){
  const {a,b,r,arm}=rotor(scale,sign);
  const delta=new V(-arm,r,0),v=new V();
  const hit=sweepCases(a,b,delta,v,.01),reverse=sweepCases(b,a,delta.clone().negate(),v,.01);
  // The solver tolerance is a distance. Compare the distance
  // between centres at first contact as well as the analytical time.
  near(2*arm*Math.sin((.025-5*hit.time)/2),2*r,1e-7);
  near(hit.time,firstHit(arm,r),1.01e-7/(5*arm));
  near(reverse.time,hit.time);
  near(hit.normal.dot(reverse.normal),-1);
  assert.equal(sweepCases(a,b,delta.clone().setY(4*r),v,.01),undefined);
  a.wy=720*sign;
  const fast=sweepCases(a,b,delta,v,.01);
  near(720*fast.time,5*firstHit(arm,r),1.01e-7/arm);
  a.wy=0;
  assert.equal(sweepCases(a,b,delta,v,.01),undefined);
  a.rotation.setFromAxisAngle(up,.025*sign);
  assert.equal(sweepCases(a,b,delta,v,.01),undefined);
 }
});

test('a narrow clearance at the hub cannot exhaust the sweep before the moving tip hits',()=>{
 const {a,r,arm}=rotor();
 // The second target patch has a constant 1 µm gap to the centre sphere.
 const b=shape([lobe(0,0,0,r),lobe(-arm+3*r+1e-6,0,0,r)]);
 const hit=sweepCases(a,b,new V(-arm,0,0),new V(),.01);
 near(hit.time,firstHit(arm,r),1e-7/(5*arm));
});

test('two turning cases close a gap between tips even when each arc alone falls short',()=>{
 const {a,r,arm}=rotor();
 const b=shape([lobe(0,0,0,2*r),lobe(-arm,0,0,r)]);
 // Equal yaw about separate axes drives the facing tips in opposite directions.
 b.rotation.copy(a.rotation);b.wy=a.wy;
 const delta=new V(-2*arm,0,0);
 const hit=sweepCases(a,b,delta,new V(),.004);
 near(hit.time,firstHit(arm,r/2),1e-7/(10*arm));
 b.wy=0;
 assert.equal(sweepCases(a,b,delta,new V(),.004),undefined);
});

test('withdrawal from one patch does not hide a later impact on the opposite lip',()=>{
 const a=shape([lobe(-.025,0,0,.005),lobe(.025,0,0,.005)]),b=shape(null,.01,.005/.45);
 a.lift=.5;b.lift=.495;b.px=-.015;b.vx=1;
 rememberStart(a);rememberStart(b);b.px+=.04;
 collide(a,b,null,null,.04);
 assert.ok(a.vx>0&&b.vx<1);
 near(a.vx/a.invMass+b.vx/b.invMass,1/b.invMass);
});

const tile=coastalPropsForTile(new Wetland(2187),-1,-3,null,true,true,true);
const g=tile.groups.find(g=>g.emptyShell);
function shell(){
 const s=makeBody(g,0,0,'-1,-3');
 s.slopeX=s.slopeZ=0;
 trackRoof(s,tile,g);
 return s;
}

test('two generated shells can rock and slide off each other without crossing a second facet',()=>{
 const a=shell(),b=shell(),motion=new SwashBodies();
 const down=sweepCases(a,b,new V(0,.55,0),new V(0,-1,0),1);
 a.lift=.55-down.time+.001;
 const delta=new V();
 for(let i=0;i<48;i++){
  motion.advance([a,b],dry,bed,1/48,false);
  delta.set(a.px-b.px,a.lift-b.lift,a.pz-b.pz);
  const overlap=sweepCases(a,b,delta,new V(),0);
  assert.ok(!overlap||overlap.depth<1e-5);
 }
 assert.ok(Math.hypot(delta.x,delta.z)>.10);
 near(a.lift,0);near(b.lift,0);
});

test('a spinning island shell meets a probe at the angle predicted by fine static fits',()=>{
 const s=shell();
 const centers=g.indices.map(i=>{
  const {cx,cy,cz}=tile.ellipsoids[i];
  return new V(cx,cy,cz);
 });
 const pivot=centers[0].clone().sub(new V(g.x,g.baseH,g.z));
 const reach=p=>Math.hypot(p.x,p.z);
 const edge=centers.map(p=>p.clone().sub(centers[0])).reduce((a,b)=>reach(a)>reach(b)?a:b);
 const yaw=Math.atan2(edge.z,edge.x);
 const r=.00075,probe=shape(null,2*r,r/.45);
 const delta=new V(-reach(edge),r-edge.y,0).sub(pivot);
 const fit=angle=>{
  s.rotation.setFromAxisAngle(up,yaw+angle);
  return sweepCases(s,probe,delta,new V(),0);
 };
 assert.equal(fit(.25),undefined);
 assert.ok(fit(0));
 assert.equal(fit(-.25),undefined);
 s.wy=15;
 const hit=sweepCases(s,probe,delta,new V(),.5/s.wy);
 let lo=-.25,hi=0;
 for(let i=0;i<20;i++){
  const mid=(lo+hi)/2;
  if(fit(mid))hi=mid;else lo=mid;
 }
 near(hit.time,(.25+hi)/s.wy,1e-7);
});

test('substep torque transfers momentum and changes the remaining arc without creating energy',()=>{
 for(const scale of [1,.22])for(const sign of [-1,1])for(const equal of [false,true]){
  const {a,b,arm,r}=rotor(scale,sign);
  if(equal)b.invMass=a.invMass;
  const moment=s=>.4*s.radius**2/s.invMass;
  // Subtract the common free fall. Use the centres at impact for orbital momentum.
  const energy=s=>(s.vx**2+(s.vy+.0981)**2+s.vz**2)/s.invMass+moment(s)*(s.wx**2+s.wy**2+s.wz**2);
  const initial=moment(a)*a.wy;
  new SwashBodies().advance([a,b],dry,bed,.01,false);
  assert.ok(b.vz*sign<-.07*scale);
  for(const k of ['vx','vz'])near(a[k]/a.invMass+b[k]/b.invMass,0);
  near(a.vy,-.0981);near(b.vy,-.0981);
  near((moment(a)*a.wy+moment(b)*b.wy-arm*b.vz/b.invMass)/initial,1);
  assert.ok(energy(a)+energy(b)<initial*5*sign);
  const t=firstHit(arm,r);
  near(a.angle,5*t+Math.abs(a.wy)*(.01-t),1e-7/arm);
  near(a.rotation.y,Math.sin(sign*(a.angle-.025)/2));
  const end=sweepCases(a,b,new V(a.px-b.px,a.lift-b.lift,a.pz-b.pz),new V(),0);
  assert.ok(!end||end.depth<5e-7);
 }
});

test('a wildlife sweep spends the incoming spin only up to impact and leaves a clear miss alone',()=>{
 for(const y of [0,.01]){
  const {a,arm,r}=rotor();
  const target={x:arm,y:.2+y,z:0,vx:0,vy:0,vz:0,len:2*r,width:2*r,height:2*r,emerged:true,alive:true};
  a.invMass=1/animalMass(target);
  const sim={agents:[target],sectorRecords:new Map()};
  const props={view:{garden:{fauna:{sim}}},land:{height:bed}};
  const left=animalContacts(props,dry,.01).sweep(a,.01);
  if(y){near(left,.01);near(target.vz,0);near(a.wy,5);continue;}
  near(.01-left,firstHit(arm,r),1e-7/(5*arm));
  near(a.angle,5*(.01-left));
  near(a.vz,-target.vz);
  assert.ok(target.vz<-.07&&a.wy<2);
 }
});

// Four separated feet make tipping and load distribution observable.
const posts=[lobe(0,.012,0,.006),...[[.03,0],[0,.03],[-.03,0],[0,-.03]].map(([x,z])=>lobe(x,.012,z,.012))];
function stack(reverse=false,parts=posts){
 const motion=new SwashBodies();
 const bodies=Array.from({length:4},(_,i)=>Object.assign(shape(parts),{lift:i*.024}));
 const local=new Set(reverse?bodies.slice().reverse():bodies);
 const tick=(dt=1/24,water=dry)=>motion.advance(local,water,bed,dt,false);
 return {bodies,tick,local,motion};
}
test('a ten-second stack shares the load across multiple bearings in either insertion order',()=>{
 const wet={...dry,seaLevel:.5,height:()=>.5};
 for(const [hz,water,reverse,mass] of [[24,dry,false,1],[24,dry,true,1],[24,wet,true,1],[48,dry,true,2]]){
  const {bodies,tick}=stack(reverse);
  bodies[3].invMass/=mass;
  for(let i=0;i<hz*10;i++){
   tick(1/hz,water);
   for(const [j,b] of bodies.entries()){
    near(b.lift,.024*j,1e-6);
    assert.ok(Math.hypot(b.px,b.pz)<1e-5);
    assert.ok(Math.hypot(b.vx,b.vy,b.vz)<1e-5);
   }
  }
  if(water===wet)assert.ok(bodies.every(s=>s.wet>.99));
 }
});

test('the bed receives one additional reaction for the supported mass, reduced by buoyancy',()=>{
 for(const hz of [24,48])for(const water of [dry,{...dry,seaLevel:.5,height:()=>.5}]){
  const {motion,bodies,tick}=stack();
  const loads=[];
  motion.bedPores={contacts:[],press:(x,z,r,force)=>loads.push({x,z,force})};
  const s=bodies[0],buoyancy=water===dry?0:1/s.relativeDensity;
  const expected=3*9.81*(1-buoyancy)/s.invMass;
  for(let i=0;i<10;i++)tick(1/hz,water);
  assert.equal(loads.length,10);
  for(const {x,z,force} of loads){
   near(x,0,1e-6);near(z,0,1e-6);
   near(force/expected,1,1e-6);
  }
 }
});

test('a tilted or off-centre top piece settles without driving the lower layers through each other',()=>{
 for(const angle of [.005,0]){
  const {bodies,tick}=stack();
  const top=bodies[3];
  top.rotation.setFromAxisAngle(new V(1,0,0),angle);
  if(!angle)top.px=.002;
  for(let i=0;i<240;i++){
   tick();
   for(const [j,b] of bodies.entries())near(b.lift,.024*j,.0002);
  }
  assert.ok(Math.abs(top.rotation.x)<.0001);
  assert.ok(Math.hypot(bodies[0].px,bodies[0].pz)<.0006);
 }
});

test('support comes from contact and finite friction, including after a base is removed or the load slides off',()=>{
 const {bodies,tick,local}=stack(true,[lobe(0,.012,0,.012)]);
 for(let i=0;i<120;i++)tick();
 near(bodies[3].lift,.072,1e-6);
 local.delete(bodies[0]);
 tick();
 assert.ok(bodies[3].lift<.065);
 for(let i=0;i<60;i++)tick();
 for(let i=1;i<4;i++)near(bodies[i].lift,(i-1)*.024,1e-6);

 const other=stack(),top=other.bodies[3];
 for(let i=0;i<12;i++)other.tick();
 top.vx=top.speed=1.3;
 for(let i=0;i<120;i++)other.tick();
 assert.ok(top.px>.15);
 near(top.lift,0);
});

test('a small open gap admits motion and an existing overlap cannot launch either body',()=>{
 const a=shape(posts),b=shape(posts);
 a.lift=1;b.lift=1.0243;
 rememberStart(a);rememberStart(b);
 b.vy=-.005;b.lift+=b.vy*.02;
 collide(a,b,null,null,.02);
 near(b.vy,-.005);near(a.vy,0);near(b.lift,1.0242);
 b.lift=1.023;b.vy=0;
 collide(a,b);
 near(a.lift+b.lift,2.023);
 near(b.lift-a.lift,.024);
 for(const s of [a,b])near(Math.hypot(s.vx,s.vy,s.vz,s.wx,s.wy,s.wz),0);
});
