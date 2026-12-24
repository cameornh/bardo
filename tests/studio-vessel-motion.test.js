import test from 'node:test';
import assert from 'node:assert/strict';
import {tank} from './studio-vessel-motion.js';
import {waterSection} from '../src/asset-studio/vessel-water-view.js';
import {filled} from '../src/asset-studio/vessel-geometry.js';
import {wetFraction} from '../src/asset-studio/vessel-water.js';
import {heat} from '../src/asset-studio/material-reactions.js';
import {OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const vapour=p=>p.bubbles.reduce((s,b)=>s+b.water+b.other,0);
async function fixture(t,opt){
 const r=await tank(opt);t.after(()=>r.sim.world.free());return r;
}

test('a moving half-full vessel wets opposite ports on acceleration and braking, preserving the clipped fill',async t=>{
 for(const axis of ['x','z']){
  const {p,s,drive,sim}=await fixture(t);
  const level=p.level,V=p.V;
  const fraction=side=>{
   const point=p.g.center.clone();
   point.y=level;point[axis]+=.078*side;
   return wetFraction({point,far:point,source:p.g,rise:.006},sim,9.81).wet;
  };
  const history=[];
  for(let j=0;j<90;j++){
   const v=j<15?.115:0;
   drive(axis==='x'?v:0,axis==='z'?v:0);
   near(filled(p.section,p.level),p.fill,1e-9);
   near(p.V,V,1e-9);
   if(j===10){
    const points=new Float32Array(p.g.cells.length*36);
    const count=waterSection(p,points);
    assert.ok(count>=6);
    for(let i=0;i<3*count;i+=3)near(points[i+1],p.surfaceAt({x:points[i],z:points[i+2]}),2e-7);
   }
   history.push(fraction(-1)-fraction(1));
  }
  assert.ok(history[10]>.9&&history[30]<-.9&&history[60]>.9);
  near(p.fill,s.mass/s.material.density);
 }
});

test('constant speed after initialization and zero gravity cannot drive the surface mode',async t=>{
 const {sim,drive,p}=await fixture(t);
 p.surface=null;
 drive(.02);drive(.02);near(p.surface.x,0);
 sim.world.gravity={x:0,y:0,z:0};drive(-.1);
 assert.equal(p.surface,null);
});

test('boiling displaces liquid, then delivers heat and mass to the headspace only after rising',async t=>{
 const {p,s,solver,boil,advance,wallEnergy}=await fixture(t);
 const start=s.mass,kg=boil(19),initial=p.pressure;
 const energy=()=>p.energy+s.mass*s.h+wallEnergy();
 const E=energy(),b=solver.budget;
 assert.ok(kg>0&&p.bubbles.length>1&&initial>p.ambient);
 near(p.steam,0);near(vapour(p),kg,1e-12);
 near(filled(p.section,p.level),p.fill+p.voidVolume,1e-9);
 const y=p.bubbles[0].local.y;
 for(let i=0;i<6;i++)advance();
 assert.ok(p.bubbles[0].local.y>y+.004&&p.steam===0);
 for(let i=0;i<60;i++)advance();
 assert.ok(p.steam>0&&!p.bubbles.length);
 near(s.mass+p.steam+b.condensedKg,start,1e-11);
 near(energy(),E,1e-5);
});

test('cold water collapses a bubble and recovers its enthalpy even without buoyancy',async t=>{
 const {sim,p,s,boil,advance,wallEnergy}=await fixture(t);
 const m=s.mass;
 boil(.9);assert.ok(p.bubbles.length);
 sim.world.gravity={x:0,y:0,z:0};
 heat(s,-65*s.mass*s.material.heatCapacity);
 const E=p.energy+s.mass*s.h+wallEnergy();
 for(let i=0;i<35;i++)advance();
 assert.ok(!p.bubbles.length);near(p.steam,0);near(s.mass,m,1e-12);
 near(p.energy+s.mass*s.h+wallEnergy(),E,1e-5);
});

test('a front ignites in the wall film, travels between finer cells and consumes only available oxygen',async t=>{
 for(const opt of [{},{refinement:3},{starved:true},{ignite:false}]){
  const {p,advance,solver}=await fixture(t,{gas:true,...opt});
  const E=p.energy+p.chemical,m=p.mass,o=p.oxygen,b=solver.budget;
  const width=[];
  for(let j=0;j<26;j++){
   advance();
   const f=p.flow.front;
   if(!f)continue;
   assert.ok(f.grid.h<=p.flow.grid.h/2);
   let reach=0;
   for(const k of f.grid.cells)if(f.released[k]>1e-6)reach=Math.max(reach,k%f.grid.stride[1]);
   width.push(reach);
  }
  if(opt.starved||opt.ignite===false)near(b.combustionJ,0);
  else assert.ok(width[0]===1&&width.at(-1)>2&&b.combustionJ>1);
  near(p.energy+p.chemical+b.sootChemicalJ,E+b.heatJ,1e-6);
  near(b.combustionJ,(o-p.oxygen)*OXYGEN_ENERGY,1e-7);
  near(p.mass,m,1e-12);
 }
});

test('a new baffle partitions submerged gas by location, and removal recovers each packet exactly once',async t=>{
 const {connect,box,point,p,solver,boil,drop,s}=await fixture(t);
 // A second parcel keeps both halves wet after division.
 s.drop.r*=Math.cbrt(.5);s.mass*=.5;s.bulkWater*=.5;
 s.drop.x=-.025;
 drop(.021,.052,.04);
 connect();
 boil(90);
 const packets=new Set(p.bubbles);
 assert.ok(packets.size>2);
 const gas=vapour(p),energy=p.energy,work=solver.budget.workJ;
 const wall=box(0,.08,0,.003,.08,.08);
 for(const count of [2,1]){
  connect();
  assert.equal(solver.pockets.size,count);
  let m=0,j=0;
  const seen=new Set();
  for(const chamber of solver.pockets){
   m+=vapour(chamber);j+=chamber.energy;
   for(const b of chamber.bubbles){
    assert.ok(packets.has(b)&&!seen.has(b));seen.add(b);
   }
  }
  assert.equal(seen.size,packets.size);
  near(gas,m,1e-13);
  near(j+solver.budget.workJ-work,energy,1e-6);
  wall.setTranslation(point(.38,.08,0),true);
 }
});

test('opening a vessel before a volatile bubble surfaces exhausts its unburned chemical energy',async t=>{
 const {sim,w,p,s,solver,point,connect}=await fixture(t);
 const oil=w.palette.get('oil'),kg=1e-6;
 p.boil(0,kg,225,460,2e6,{position:s.position,material:oil});
 near(vapour(p),kg,1e-12);near(p.chemical,0);
 const energy=p.energy;
 const lid=[...sim.bodies.values()].find(r=>r.body.translation().y>1.16);
 lid.body.setTranslation(point(0,.6,0),true);
 connect();
 assert.equal(solver.pockets.size,0);
 near(solver.budget.exhaustFuelJ,kg*oil.fuelEnergy);
 near(solver.budget.exhaustJ,energy);
});
