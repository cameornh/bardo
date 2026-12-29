// Measure CPU chamber transfer separately from the drive and chemistry.
// No graphics, wildlife or beach generation. Use the same histories for
// the unchanged and changing masks and keep the time step fixed.
import {tank} from '../../tests/studio-vessel-motion.js';
import {chamberFlow} from '../../src/asset-studio/chamber-flow.js';
import {bathFlow} from '../../src/asset-studio/bath-flow.js';
import {sectionAt} from '../../src/asset-studio/vessel-surface.js';

const stats=times=>{
 times.sort((a,b)=>a-b);
 const ms=q=>+times[Math.floor(times.length*q)].toFixed(3);
 return {steps:times.length,median:ms(.5),p95:ms(.95)};
};
async function transfer(angle){
 const {p,s,sim,point,w}=await tank();
 const pos=point(-.07,.09,.03);
 p.receive(.00001,.00003,225,380,2e6,pos,w.palette.get('oil'));
 const f=p.flow,b=bathFlow(p);
 b.restoreTemperature(p);
 const dt=[],traces=[];
 let lost=0;
 for(let i=0;i<288;i++){
  const x=i%2?0:angle;
  p.surface={x,z:0,changed:true};
  sectionAt(p,p.fill);
  const t=performance.now();
  chamberFlow(p);bathFlow(p);
  if(i>=48)dt.push(performance.now()-t);
  let right=0,total=0,min=Infinity,max=-Infinity;
  for(const k of f.grid.cells){
   if(f.centres[k].x>0)right+=f.other[k];
   total+=f.other[k];
   min=Math.min(min,f.temperature(k));
   max=Math.max(max,f.temperature(k));
  }
  lost=Math.max(lost,Math.abs(total-p.other));
  if(i<2||i===23)traces.push({step:i+1,farMg:right*1e6,minK:min,maxK:max});
 }
 console.log({angle,...stats(dt),lostKg:lost,liquidK:s.t,traces});
 sim.world.free();
}
async function driveVessel(){
 const {p,s,sim,w,point,solver,drive,wallEnergy}=await tank();
 const T=p.T;
 p.receive(0,.00001,225,T,2e6,point(-.07,.09,.03),w.palette.get('oil'));
 const E=()=>p.energy+p.chemical+s.mass*s.h+wallEnergy()+solver.budget.workJ;
 const start=E(),times=[];
 let minK=Infinity,maxK=-Infinity,errorJ=0;
 for(let i=0;i<96;i++){
  const speed=i%48<12||i%48>=36?.36:-.36;
  const t=performance.now();
  drive(speed,.3*speed);
  times.push(performance.now()-t);
  for(const k of p.flow.grid.cells){
   minK=Math.min(minK,p.flow.temperature(k));
   maxK=Math.max(maxK,p.flow.temperature(k));
  }
  errorJ=Math.max(errorJ,Math.abs(E()-start));
 }
 console.log({driveHz:120,...stats(times),minK,maxK,errorJ});
 sim.world.free();
}
await transfer(-.31);
await transfer(-.04);
await driveVessel();
