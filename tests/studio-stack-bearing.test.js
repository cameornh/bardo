import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {SwashBodies,makeBody} from '../src/asset-studio/island-shore/rigid-swash.js';
import {bindCase} from '../src/asset-studio/island-shore/case-contact.js';
import {SandBearing} from '../src/asset-studio/island-shore/sand-bearing.js';

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const thickness=.024;
const height=s=>s.floor+s.lift;
const lobe=(x,z,r)=>({cx:x,cy:thickness/2,cz:z,ax:r,ay:0,az:0,bx:0,by:r,bz:0,nx:0,ny:0,nz:r});
const parts=[lobe(0,0,.006),lobe(.03,0,.012),lobe(-.03,0,.012),lobe(0,.03,.012),lobe(0,-.03,.012)];

// Four separated bearings give a known stable support polygon and load.
// Neither the grain pressures nor the ground constraint require a film.
function rig(head,sea={seaLevel:0,height:()=>0,flow:()=>({x:0,y:0,z:0})},bed=0){
 const landscape={sedimentAt:()=>({d:0,sheet:0,shoal:.4,cut:0}),aquiferHead:()=>head};
 const terrain={base:{landscape},height:()=>bed};
 const soil=new SandBearing({groundMaterial:{density:1600,porosity:.4,friction:.6},sandTerrain:terrain,pondSea:sea});
 const motion=new SwashBodies(),local=new Set();
 motion.soil=soil;
 function stack(n=4,cross=0,reverse=false){
  for(const s of local)soil.release(s);
  local.clear();
  const bodies=Array.from({length:n},(_,i)=>{
   const g={x:0,z:0,baseH:bed,grain:{length:.1,thickness,relativeDensity:2.6,slopeX:0,slopeZ:0,ux:nx,uz:nz}};
   const s=makeBody(g,0,0,'0');
   bindCase(s,g,parts);
   return Object.assign(s,{floor:bed,lift:i*thickness,px:cross*nx,pz:cross*nz});
  });
  for(const s of reverse?bodies.slice().reverse():bodies)local.add(s);
  return bodies;
 }
 const tick=(dt=1/24)=>{soil.advance(dt);motion.advance(local,sea,terrain.height,dt,false);};
 return {soil,motion,stack,tick,local};
}

test('only the increment in supported weight disturbs the bed, including after unloading and reloading',()=>{
 for(const level of [0,.3]){
  const {soil,motion,stack,tick,local}=rig(0,{seaLevel:level,height:()=>level,flow:()=>({x:0,y:0,z:0})});
  const [base,...upper]=stack();
  const force=3*9.81*(1-(level?1/base.relativeDensity:0))/base.invMass;
  tick();
  const initial=soil.pressure(0,0),c=soil.column(0,0,0,level);
  assert.ok(initial>0);
  near(motion.bearingLoads.get(base).force,force);
  // Four patches and repeated solver passes still inject a single pulse.
  for(let i=0;i<24;i++)tick();
  near(soil.pressure(0,0),initial*Math.exp(-1/c.tau),.1);
  for(const s of upper)local.delete(s);
  tick();
  assert.equal(motion.bearingLoads?.size??0,0);
  const unloaded=soil.pressure(0,0);
  for(const s of upper)local.add(s);
  tick();
  near(soil.pressure(0,0),unloaded*Math.exp(-1/24/c.tau)+initial,.1);
  near(base.floor,0);
 }
});

function sink(head,n,hz,reverse){
 const {stack,soil,tick}=rig(head);
 const bodies=stack(n,0,reverse);
 for(let i=0;i<hz;i++){
  tick(1/hz);
  let energy=0;
  for(const [j,s] of bodies.entries()){
   const y=height(s);
   if(j)assert.ok(y>=height(bodies[j-1])+thickness-.00005);
   assert.ok(y>=-.4);
   const linear=s.vx**2+s.vy**2+s.vz**2+(s.sinkSpeed||0)**2;
   const spin=.4*s.radius**2*(s.wx**2+s.wy**2+s.wz**2);
   energy+=(9.81*(y-j*thickness)+.5*(linear+spin))/s.invMass;
  }
  assert.ok(energy<1e-6);
 }
 if(n===1)near(soil.pressure(0,0),0);
 return bodies[0].embed;
}

test('the same bed holds one layer but yields under four, even when another layer reaches the sediment',()=>{
 near(sink(.22,1,24,false),0);
 near(sink(0,4,24,false),0);
 const shallow=sink(.17,4,24,false),deep=sink(.22,4,24,false);
 assert.ok(shallow>.003&&shallow<thickness&&deep>thickness);
 near(sink(.22,4,24,true),deep,.001);
 near(sink(.22,4,48,false),deep,.004);
 // No remaining effective stress. All four can submerge together.
 assert.ok(sink(.28,4,24,false)>4*thickness);
});

function surf(head){
 const sea=new WindSea(6.8,220,.23);
 const land={seed:2187,coastVersion:1,barrierRevision:0,shoreDistance:(x,z)=>nx*x+nz*z,
  height(x,z){return .15*this.shoreDistance(x,z);}};
 sea.coastal={land,waveDecayLen:18};
 // Put a level test patch under the breaking line. Keep the incident
 // slopes, wave phases and orbitals identical between aquifer trials.
 const d=-3.5,x=d*nx,z=d*nz,bed=land.height(x,z);
 const {stack,soil,motion,tick}=rig(head,sea,bed);
 let lift=0,low=Infinity,sink=0,travel=0,pressure=0;
 for(let cycle=0;cycle<3;cycle++){
  const bodies=stack(4,d);
  let impulse=0;
  for(let i=0;i<80;i++){
   sea.sampleTime((80*cycle+i)/24);
   tick();
   const h=sea.height(x,z);
   lift=Math.max(lift,h-sea.baseHeight(x,z));
   low=Math.min(low,h-bed);
   for(const p of motion.bearingLoads?.values()??[])impulse+=p.j;
   for(const s of bodies){
    assert.ok(height(s)>=bed-.4&&Number.isFinite(s.speed));
    travel=Math.max(travel,Math.hypot(s.px-x,s.pz-z));
    pressure=Math.max(pressure,soil.pressure(s.px,s.pz));
    sink=Math.max(sink,s.embed||0);
   }
  }
  assert.ok(impulse>0);
 }
 assert.ok(lift>.2&&low<0&&travel>.1&&pressure>0);
 return sink;
}

test('three successive stacks in breaking surf penetrate farther with a higher inland head',()=>{
 const drained=surf(-1),seeping=surf(0);
 assert.ok(seeping>drained+thickness);
});
