import test from 'node:test';
import assert from 'node:assert/strict';
import {Pools,AREA,CELL} from '../src/asset-studio/island-shore/pools.js';
import {S} from '../src/asset-studio/island-shore/wake.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {WaterExchange,fluidImpulse,pressure} from '../src/asset-studio/animal-water.js';
import {swimMantle} from '../src/asset-studio/mantle-motion.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {applyLoads} from '../src/asset-studio/animal-support.js';

const dt=1/24,h=.25,x=S/2,z=S/2;
const close=(a,b,tol=1e-11)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
function tank(height=()=>0,level=h){
 const sea=new WindSea(0,0);
 sea.seaLevel=level;sea.sampleTime(0);
 const land={height},p=sea.pools=new Pools(sea,height);
 const e=new WaterExchange({land,sea},dt);
 const at=(y,u=x,w=z)=>e.point(u,y,w,level,height(u,w));
 const push=(y,jx,jy,jz,u,w)=>fluidImpulse({vx:0,vy:0,vz:0},1,at(y,u,w),-jx,-jy,-jz);
 return {sea,land,p,e,at,push};
}

test('opposite submerged strokes in one hydraulic cell retain shear in both horizontal directions',()=>{
 for(const axis of ['x','z']){
  const {sea,p,e,at,push}=tank();
  const a=h-.031,b=.031;
  const stroke=(y,f)=>push(y,axis==='x'?f:0,0,axis==='z'?f:0);
  stroke(a,.01);stroke(b,-.01);
  const upper=at(a),lower=at(b);
  assert.notEqual(upper,lower);
  const v=axis==='x'?upper.u:upper.w;
  assert.ok(v>.009);
  close(axis==='x'?lower.u:lower.w,-v);
  e.finish();
  close(sea.flow(x,z)[axis],0);
  close(sea.flow(x,z,a)[axis],v);
  close(sea.flow(x,z,b)[axis],-v);
  close(sea.flow(x,z,h+.01)[axis],0);
  close(sea.flow(x,z,-.01)[axis],0);
  // The fine field has zero depth integral in each box.
  for(const u of [x,x+S,x-S]){
   let mean=0;
   for(let i=0;i<256;i++)mean+=sea.flow(u,z,h*(i+.5)/256)[axis]/256;
   close(mean,0);
  }
  const volume=p.volume();
  let energy=p.wake.energy();
  for(let i=0;i<80;i++){
   p.advance(dt);
   if(!i)assert.ok(sea.flow(x,z,a)[axis]>0);
   assert.ok(p.wake.energy()<=energy);
   energy=p.wake.energy();
   close(p.volume()-p.exchange,volume);
  }
  assert.equal(p.wake.rows.size,0);
  assert.equal(p.cells.size,0);
 }
});

test('a downward stroke returns up the four sides with zero divergence and a single bed reaction',()=>{
 const {p,e,push}=tank();
 const y=.153;
 push(y,0,-.015,0);
 e.finish();
 const at=(u,y,w)=>p.wake.sample(u,y,w);
 const down=at(x,y,z).y;
 assert.ok(down<-.01);
 let sum=down;
 for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const up=at(x+S*dx,y,z+S*dz).y;
  assert.ok(up>0);sum+=up;
 }
 close(sum,0);
 for(const u of [x,x+S,x-S]){
  close(at(u,0,z).y,0);close(at(u,h,z).y,0);
  for(const v of [.101,.139,y,.199]){
   const t=1e-6;
   const divergence=at(u+t,v,z).x-at(u-t,v,z).x+at(u,v+t,z).y-at(u,v-t,z).y+
    at(u,v,z+t).z-at(u,v,z-t).z;
   close(divergence/(2*t),0,1e-7);
  }
 }
 const vol=p.volume();
 p.advance(dt);
 close(p.bedImpulse.y,-.015);
 close(p.volume()+p.infiltration-p.exchange,vol);
});

test('hydrostatic support generates pressure alone and thin films carry only the mean',()=>{
 const {e,at,p}=tank();
 pressure(at(.12),.025);
 e.finish();
 p.advance(dt);
 assert.equal(p.wake,undefined);
 close(p.bedImpulse.y,-.025);
 const thin=tank(()=>0,.006);
 thin.push(.003,.0001,0,0);thin.e.finish();
 assert.equal(thin.p.wake,undefined);
 close(thin.sea.flow(x,z,.003).x*1000*AREA*.006,.0001);
});

test('a second moving contact feels a wake and passive exchange dissipates total kinetic energy',()=>{
 const {p,e,push,land,sea}=tank();
 push(.16,.01,.004,-.005);e.finish();
 const before=p.wake.energy();
 const next=new WaterExchange({land,sea},dt);
 const water=next.point(x,.16,z,h,0),q={vx:0,vy:0,vz:0},mass=.094;
 const column=p.get(x,z),M=1000*h*AREA;
 const energy=()=>p.wake.energy()+.5*M*(column.vx**2+column.vz**2)+.5*mass*(q.vx**2+q.vy**2+q.vz**2);
 const total=energy();
 fluidImpulse(q,mass,water,water.u,water.v,water.w,1);
 assert.ok(q.vx>column.vx&&q.vy>0&&q.vz<column.vz);
 next.finish();
 close(M*column.vx+mass*q.vx,.01);
 close(M*column.vz+mass*q.vz,-.005);
 assert.ok(energy()<total&&p.wake.energy()<before);
});

test('a dry step stops transport, a raised bed clips an existing roll and reversing the current reverses drift',()=>{
 for(const sign of [1,-1]){
  const {sea,p,e,push}=tank();
  const mid=.165;
  push(mid,0,.01,0);push(mid,0,-.01,0,x+S);
  e.finish();
  sea.flow=()=>({x:sign*.52,z:0});
  const centre=()=>{
   let total=0,first=0;
   for(const r of p.wake.rows.values()){
    const energy=r.a**2+r.b**2+r.c**2;
    first+=energy*r.i;total+=energy;
   }
   return first/total;
  };
  const place=centre();
  // A dipole's adjacent opposite signs partly cancel on the first
  // upstream interpolation. Track the surviving energy after .25 s.
  for(let i=0;i<6;i++)p.advance(dt);
  assert.ok(sign*(centre()-place)>.5);
 }
 let raised=false;
 const {p,e,push}=tank(u=>raised||u>=CELL?.4:0);
 push(.1,.02,.01,0);
 e.finish();
 assert.ok(p.wake.rows.size);
 close(p.wake.sample(x+S,.1,z).y,0);
 raised=true;p.advance(dt,true);
 assert.equal(p.wake.rows.size,0);
});

test('queued and published strokes agree across a worker snapshot without a second deposit',()=>{
 const {sea,p,land}=tank(()=>-.31,0);
 const pending=[],physics={animalLoads:pending},X=-81.36,Z=112.13,y=-.072;
 const local=new WaterExchange({sea,land,physics},dt);
 const at=e=>e.point(X,y,Z,0,-.31);
 fluidImpulse({vx:0,vy:0,vz:0},.08,at(local),.16,.04,-.15);
 local.finish();
 assert.ok(pending[0].wake?.length);
 assert.equal(p.cells.size,0);
 const predicted=new WaterExchange({sea,land},dt,pending);
 const expected=at(predicted);
 applyLoads(physics,pending,sea);
 const observed=sea.flow(X,Z,y);
 close(expected.u,observed.x);close(expected.v,observed.y);close(expected.w,observed.z);
 const snapshot=structuredClone(p.snapshot());
 const replica=Pools.fromSnapshot(snapshot);
 const copy=Object.assign(Object.create(WindSea.prototype),sea,{pools:replica});
 const water=at(new WaterExchange({land,sea:copy},dt));
 close(water.u,expected.u);close(water.v,expected.v);close(water.w,expected.w);
 const energy=replica.wake.energy();
 p.advance(dt);
 close(replica.wake.energy(),energy);
});

test('surface foam follows the skin current even at zero net discharge',()=>{
 for(const sign of [1,-1]){
  const {sea,e,push}=tank();
  push(h-.01,.01*sign,0,0);push(.01,-.01*sign,0,0);e.finish();
  close(sea.flow(x,z).x,0);
  const u=sea.flow(x,z,h).x;
  assert.ok(u*sign>0&&sea.flow(x,z,.01).x*sign<0);
  close(u,sea.flow(x,z,h-1e-8).x);
  sea.airX=sea.airZ=0;sea.organicLoad=1;
  sea.whitewater.spawn('foam',x,h+.018,z,{vx:0,vy:0,vz:0},.02,1,{dx:1,dz:0},()=>.5);
  sea.whitewater.advance(sea,dt);
  close(sea.whitewater.particles[0].vx,3*dt*u);
 }
});

test('whole-box drift carries circulation without interpolation loss, including swift currents',()=>{
 for(const shift of [1,2]){
  const {sea,p,e,push}=tank();
  push(.165,.01,0,0,-x);
  // Offset the mean so the pool has no moving free surface.
  push(.04,-.01,0,0,-x);
  e.finish();
  sea.flow=()=>({x:shift*S/dt,z:0});
  const initial=Array.from(p.wake.rows.values(),r=>({...r}));
  p.advance(dt);
  assert.equal(p.wake.rows.size,initial.length);
  for(const r of initial){
   const q=Array.from(p.wake.rows.values()).find(t=>t.i===r.i+shift&&t.j===r.j&&t.l===r.l&&t.axis===r.axis);
   assert.ok(q);
   const k=Math.PI/(r.hi-r.lo);
   for(const [n,axis] of [[1,'a'],[2,'b'],[3,'c']])
    close(q[axis],r[axis]*Math.exp(-.0012*dt*(3/(S*S)+n*n*k*k)));
  }
 }
});

test('a diving nautilus leaves upward flow at its original depth and reversing the jet reverses the shear',()=>{
 const s=sketchById.get('checker-curl'),L=s.length;
 for(const yaw of [0,Math.PI]){
  const {e,land,sea,p}=tank();
  const y=.16,a={speciesId:s.id,x,y,z,yaw,len:L,height:L*s.height,width:L*s.width,bedY:0,energy:1,sizeScale:1};
  swimMantle(a,s,dt,{exchange:e,land,sea},h,{heading:yaw,speed:s.pace,dive:true});
  e.finish();
  const plume=sea.flow(x,z,y),deep=sea.flow(x,z,.02);
  assert.ok(a.vy<0&&plume.y>0);
  close(deep.y,0);
  assert.ok(a.vx*Math.cos(yaw)>0&&(plume.x-deep.x)*a.vx<0);
  p.advance(dt);
  const next=new WaterExchange({land,sea},dt);
  assert.ok(next.point(x,y,z,h,0).v>next.point(x,.02,z,h,0).v);
 }
});

test('two coincident reciprocal pushes and a wall between neighbouring cells leave no remote motion',()=>{
 const {e,p,push}=tank();
 push(.104,.01,-.013,.002);push(.104,-.01,.013,-.002);e.finish();
 assert.equal(p.wake,undefined);
 const wall=tank(u=>u>=CELL?.42:0);
 wall.push(.104,.01,-.013,.002);
 wall.e.finish();
 // A current fast enough to travel two cells still encounters the bank.
 wall.sea.flow=()=>({x:2*S/dt,z:0});
 wall.p.advance(dt);
 assert.equal(wall.p.wake.rows.size,0);
});
