import test from 'node:test';
import assert from 'node:assert/strict';
import {CurrentGrid} from '../src/asset-studio/current-grid.js';
import {MaterialAir} from '../src/asset-studio/material-air.js';
import {AirCurrents} from '../src/asset-studio/air-current.js';
import {MaterialBed,BED_CELL} from '../src/asset-studio/material-bed.js';
import {strainRate,viscousImpulse} from '../src/asset-studio/flow-stress.js';
import {Pools,CELL} from '../src/asset-studio/island-shore/pools.js';
import {WakeField,S} from '../src/asset-studio/island-shore/wake.js';
import {WaterExchange,fluidImpulse} from '../src/asset-studio/animal-water.js';
import {windAt} from '../src/asset-studio/wind.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Quaternion,Vector3} from 'three';
import {applyEnvironment} from '../src/asset-studio/fluid-forces.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {surfaceState} from '../src/asset-studio/material-reactions.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {FirePlume} from '../src/asset-studio/fire-plume.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const dt=1/24,calm={speed:0,heading:0};

function wake(){
 const sea=new WindSea(0,0);
 sea.seaLevel=.625;sea.sampleTime(0);
 const land={height:()=>0},p=sea.pools=new Pools(sea,land.height);
 const e=new WaterExchange({sea,land},dt);
 const at=e.point(S/2,.287,S/2,.625,0);
 fluidImpulse({vx:0,vy:0,vz:0},1,at,-.018,.01,.01);
 e.finish();
 return {sea,p,w:p.wake};
}

test('a current lifts or sinks the actual wake, without changing its amplitude beyond viscosity',()=>{
 for(const shift of [-2,-1,0,1,2]){
  const {p,w,sea}=wake();
  sea.flow=()=>({x:0,y:shift*S/dt,z:0});
  const before=[...w.rows.values()].map(r=>({...r}));
  w.advance(p,dt);
  assert.equal(w.rows.size,before.length);
  for(const r of before){
   const q=[...w.rows.values()].find(q=>q.i===r.i&&q.j===r.j&&q.l===r.l+shift&&q.axis===r.axis);
   assert.ok(q);
   near(q.hi,r.hi+shift*S);near(q.lo,r.lo+shift*S);
   for(const [i,name] of ['a','b','c'].entries()){
    near(q[name],r[name]*Math.exp(-.0012*dt*(3/S**2+((i+1)*Math.PI/(r.hi-r.lo))**2)));
   }
  }
  if(shift){
   for(let i=0;i<10;i++)w.advance(p,dt);
   assert.equal(w.rows.size,0);
  }
 }
});

test('strain transfers energy into a higher harmonic, uniform drift does not, and shear dissipates',()=>{
 function trial(rate,shear){
  const {sea,p,w}=wake(),r=[...w.rows.values()][0];
  w.rows.clear();r.a=.05;r.b=r.c=0;w.rows.set(r.id,r);
  const before=w.energy(),y0=(r.lo+r.hi)*.5;
  sea.flow=(x,z,y=y0)=>({x:shear*(y-y0),y:rate*(y-y0),z:0});
  w.advance(p,dt);
  const after=w.energy();
  assert.ok(after>0&&after<before);
  return {after,fine:w.rows.get(r.id).c};
 }
 const flat=trial(0,0),plus=trial(3,0),minus=trial(-3,0);
 near(flat.fine,0);near(plus.fine,-minus.fine);
 assert.ok(plus.fine>.003&&plus.after<flat.after&&trial(0,7).after<flat.after);
});

test('the induced flow advects itself, matches point samples and survives publication',()=>{
 const {sea,p,w}=wake(),replica=new WakeField();
 replica.receive(structuredClone(w.snapshot()));
 // Independent slow evaluation of the four quadrature points per roll.
 const slow={cells:p.cells,sea:{flow:(x,z,y)=>{
  const v=sea.flow(x,z);
  return y===undefined?v:replica.sample(x,y,z,v);
 }}};
 const original=w.energy();
 w.advance(p,dt);replica.advance(slow,dt);
 const a=w.snapshot(),b=replica.snapshot();
 assert.equal(a.length,b.length);
 for(let k=0;k<a.length;k++)near(a[k],b[k]);
 assert.ok([...w.spare.values()].some(r=>Math.abs(r.vy)>.0001));
 assert.ok(w.energy()<original);
});

test('a horizontal water couple survives the first discharge and retirement of quiet columns',()=>{
 function run(sign){
  const sea={openHeight:()=>.2},p=sea.pools=new Pools(sea,()=>0);
  p.activate(0,0,.95);
  const volume=p.volume();
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   const q=sign*Math.exp(-.22*(i*i+j*j))*.2;
   p.fluidLoad({x:i*CELL,z:j*CELL,jx:-j*q,jz:i*q,jy:0,dt});
  }
  for(let i=0;i<48;i++){
   p.advance(dt);
   near(p.volume()+p.infiltration+p.transit-p.exchange,volume);
  }
  let moment=0;
  for(const c of p.cells.values())moment+=c.d*(c.x*c.vz-c.z*c.vx);
  return moment;
 }
 const a=run(1);
 assert.ok(a>.03);near(a,-run(-1),1e-5);near(run(0),0);
});

function divergence(g){
 let peak=0;
 const [u,v,w]=g.v,[i,j,l]=g.stride;
 for(const k of g.cells)peak=Math.max(peak,Math.abs(u[k]-u[k-i]+v[k]-v[k-j]+w[k]-w[k-l])/g.h);
 return peak;
}
test('3D projection turns a jet, removes divergence and transmits no flow across a solid baffle',()=>{
 for(const rho of [1.2,920,1025]){
  const g=new CurrentGrid(10,9,8,.1,{density:rho,viscosity:rho*.00002},{open:[false,false,false]});
  g.configure((x,y,z)=>x===5);
  const [u,v,w]=g.v;
  v[g.index(3,4,3)]=.6;
  assert.ok(divergence(g)>5);
  g.project(120);
  assert.ok(divergence(g)<1e-7);
  assert.ok(u.some(x=>Math.abs(x)>.001)&&w.some(x=>Math.abs(x)>.001));
  for(let i=0;i<10;i++)g.advance(.025,32);
  assert.ok(divergence(g)<.001);
  for(let z=0;z<8;z++)for(let y=0;y<9;y++){
   near(u[g.index(4,y,z)],0);
   for(let x=6;x<10;x++)for(const q of g.v)near(q[g.index(x,y,z)],0);
  }
 }
});

test('equivalent material ratios produce the same circulation, and shear respects rigid rotation',()=>{
 const execute=(rho,nu)=>{
  const g=new CurrentGrid(8,8,8,.1,{density:rho,viscosity:rho*nu},{open:[false,false,false]});
  const [u,,w]=g.v,k=g.index(3,3,3),d=g.stride[2];
  u[k]=w[k+1]=.12;u[k+d]=w[k]=-.12;
  for(let i=0;i<6;i++)g.advance(.02,20);
  return u[k]+w[k+1]-u[k+d]-w[k];
 };
 const a=execute(1.2,.00005);
 near(a,execute(1100,.00005));
 assert.ok(a>0&&execute(1100,.05)<a*.5);
 near(strainRate(0,0,0,0,0,1-1),0);
 near(viscousImpulse(.5,.01,0,4,dt),0);
 const j=viscousImpulse(.08,.035,2,3,dt);
 assert.ok(j>0&&j*3<=2);
});

// This stair-step is a section through a sloping sand surface. A crosswind
// can expose the downstream boundary to reversed flow just above the step.
test('changing wind over a sloped bed lets an eddy leave and draws in ambient air on flow reversal',()=>{
 const height=['33333333','33333333','33333332','33333322','33333322','23333332','22222222','22222222'];
 const g=new CurrentGrid(8,12,8,.5,{density:1.2,viscosity:.000018});
 for(let i=1;i<=48;i++){
  const {speed,heading}=windAt({speed:6.8,heading:65,turbulence:.72},i/8-1/120);
  const a=heading*Math.PI/180;
  g.configure((x,y,z)=>y<Number(height[z][x]),[Math.cos(a)*speed,0,Math.sin(a)*speed]);
  const steps=g.advance(.125);
  assert.ok(steps<30);
  for(const q of g.v)assert.ok(q.every(v=>Math.abs(v)<25));
 }
});
test('buoyancy turns room air, advects combustion products together and leaves no idle patch',()=>{
 function run(sign){
  const air=new MaterialAir(),currents=air.currents=new AirCurrents();
  const c=air.cell(0,0,0,true);
  c.heat=sign*70000;c.smoke=.02;c.oxygenUsed=.01;
  for(let i=0;i<4;i++)air.advance(.125,calm);
  const v=currents.sample(.5,.7,.5);
  for(const q of air.cells.values())near(q.smoke,2*q.oxygenUsed);
  const up=air.cell(0,1,0,false)?.smoke??0,down=air.cell(0,-1,0,false)?.smoke??0;
  assert.equal(currents.sample(20,.5,.5),undefined);
  const side=currents.sample(1.15,.7,.5);
  air.cells.clear();
  for(let i=0;i<10;i++)air.advance(.125,calm);
  assert.equal(currents.volumes.length,0);
  return {v,side,transport:up-down};
 }
 const hot=run(1),cold=run(-1),neutral=run(0);
 assert.ok(hot.v.y>.08&&cold.v.y<-.08);
 assert.ok(hot.side.y<hot.v.y&&hot.transport>0&&cold.transport<0);
 near(neutral.v.y,0);near(neutral.transport,0);
});

test('flame and smoke tracers sample the same three-dimensional velocity with no prescribed lateral motion',()=>{
 const plume=new FirePlume({list:[],step(){}});
 const sim={materialWorld:{air:{currents:{sample:()=>({x:0,y:-1,z:2})}}}};
 for(const kind of [0,1])plume.particles.push({kind,origin:{flameW:1},x:0,y:0,z:0,vx:0,vy:0,vz:0,
  age:0,life:1,prev:[0,0,0],tail:[0,0,0]});
 plume.step(.15,calm,sim);
 assert.equal(plume.particles.length,2);
 for(const p of plume.particles){
  near(p.x,0);assert.ok(p.y<0&&p.z>0);near(p.z,-2*p.y);
 }
});

test('liquid deposits keep incoming momentum, advect it with mass and damp according to viscosity',()=>{
 function trial(viscosity,sign){
  const bed=new MaterialBed({density:920,viscosity,phase:'liquid'},true,{resolveCurrents:true});
  for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)bed.add(x*BED_CELL,z*BED_CELL,.07*BED_CELL**2,'pool');
  for(const s of [-1,1])bed.push({x:.48*s,z:0},{x:0,z:95*s*sign},.1);
  for(let i=0;i<30;i++)bed.advance(.05,calm,()=>0,(x,z)=>Math.max(Math.abs(x),Math.abs(z))>5);
  let h=0,x=0,z=0,moment=0;
  for(const c of bed.nodes.values()){
   h+=c.h;x+=c.h*c.vx;z+=c.h*c.vz;moment+=BED_CELL*c.h*(c.x*c.vz-c.z*c.vx);
  }
  near(h,.07*121);near(x,0);near(z,0);
  return moment;
 }
 const a=trial(.075,1);
 assert.ok(a>.1);near(a,-trial(.075,-1));near(trial(.075,0),0);
 assert.ok(Math.abs(trial(15,1))<.01*a);
 const bed=new MaterialBed({density:1000,viscosity:.001},true,{resolveCurrents:true});
 bed.add(0,0,.002,'pour',null,{x:.1,z:-.3});bed.add(0,0,.001,'pour',null,{x:.4,z:0});
 near(bed.at(0,0).vx,.2);near(bed.at(0,0).vz,-.2);
});

test('reversing the local crosswind swaps the hotter neighbour and preserves the heat budget',()=>{
 const wood=seedLibrary().materials.find(m=>m.id==='wood');
 for(const sign of [-1,0,1]){
  const world={air:{currents:{sample:()=>({x:0,y:0,z:sign*2})}}};
  const f=new FireDynamics(world),c={heat:0};
  const make=z=>surfaceState(wood,'wood'+z,new Vector3(0,z?.2:0,z),.04,.1);
  const site=make(0),a=make(-.08),b=make(.08),start=a.h;
  site.flameW=10000;
  f.flux.push({site,c,radiant:250,plume:750});
  f.transfer({wind:{speed:4,heading:0}},[a,site,b],.125);
  near((a.h+b.h-2*start)*a.mass+c.heat+f.totals.escapedJ,1000,1e-7);
  assert.equal(Math.sign(b.t-a.t),sign);
 }
});

test('a turning immersed body exchanges angular momentum with a liquid even with zero net thrust',()=>{
 const zero=()=>new Vector3();
 for(const sign of [-1,0,1]){
  const torque=zero(),force=zero(),mass=2;
  const body={isDynamic:()=>true,mass:()=>3,linvel:zero,angvel:()=>new Vector3(0,sign,0),
   worldCom:zero,translation:zero,rotation:()=>new Quaternion(),
   addForce:f=>force.add(f),addTorque:t=>torque.add(t)};
  const a={},b={};
  const record={body,fluidVolume:.002,floats:[-.2,.2].map(x=>({p:new Vector3(x,0,0),
   extent:new Vector3(.05,.05,.05),volume:.001}))};
  applyEnvironment(record,null,1000,calm,0,dt,x=>({top:1,bottom:-1,density:920,current:x<0?a:b,currentMass:mass}));
  near(force.length(),0);
  near(torque.y*dt+.2*mass*(a.vz-b.vz),0);
  assert.ok(sign?torque.y*sign<0:torque.y===0);
 }
});

test('wind diverts around a stationary obstacle in unheated air and the patch retires after removal',()=>{
 const air=new MaterialAir(),currents=air.currents=new AirCurrents(),wind={speed:2,heading:0};
 const body={isFixed:()=>true,handle:2,rotation:()=>new Quaternion(),translation:()=>new Vector3()};
 const collider={parent:()=>body,isSensor:()=>false,containsPoint:p=>p.x**2+p.z**2<.32**2};
 const sim={bodies:new Map([[2,{body,fluidVolume:1,probeCenter:new Vector3(0,1,0)}]]),
  world:{collidersWithAabbIntersectingAabb:(center,half,visit)=>{if(sim.bodies.size)visit(collider);}}};
 air.advance(.125,wind,sim);
 assert.equal(air.cells.size,0);
 for(let i=1;i<32;i++)air.advance(.125,wind,sim);
 near(currents.sample(0,1,0).x,0);
 assert.ok(currents.sample(.5,1,0).x<currents.sample(-.5,1,0).x);
 for(const sign of [-1,1])assert.ok(sign*currents.sample(0,1,.5*sign).z>0);
 sim.bodies.clear();
 for(let i=0;i<10;i++)air.advance(.125,wind,sim);
 assert.equal(currents.volumes.length,0);
});
