// Opt in with bench-beach.mjs ... vesselSealed vesselLeak vesselSpread.
// Each case gets its own temporary beach. The same six fixed stone panels
// see the same heat input and prescribed 6 mm floor stroke.
import {asset,part,stamp} from '../../src/asset-studio/model.js';
import {Wetland} from '../../src/asset-studio/wetland.js';

const id='pressure-bench';
let centre;
export function prepare(View,mode,waterline,ix,iz){
 const rebuild=View.prototype.rebuild;
 View.prototype.rebuild=function(lib,...args){
  if(!centre){
   const w=lib.world,ground=lib.materials.find(m=>m.id===w.groundMaterialId);
   const land=new Wetland(w.wetlandSeed,w.climate,ground,w.coastVersion,w.barrierRunup);
   const shore=waterline(land,0),x=shore.x+7*ix,z=shore.y+7*iz;
   centre=[x,land.height(x,z)+.75,z];
   const panels=asset('Pressure test');
   panels.id=id;panels.spacing=.025;panels.parts=[];
   const gap=mode==='vesselLeak'?.0015:-.002;
   const offset=mode==='vesselSpread'?.28:0;
   for(const [axis,name] of ['side','end','plate'].entries())for(const sign of [-1,1]){
    const dim=[0,2,1][axis],half=[.21,.16,.21],position=[0,0,0];
    half[dim]=.025;
    position[dim]=sign*(.185+offset+(dim===1?(sign===1?gap:-.002):0));
    const wall=part(name+sign,[stamp('box','add',position,half,'stone',0)]);
    wall.id=wall.name;wall.physics={fixed:true};
    panels.parts.push(wall);
   }
   lib.assets.push(panels);
   w.instances.push({assetId:id,id,transform:{position:centre,rotation:[0,0,0],scale:[1,1,1]}});
  }
  return rebuild.call(this,lib,...args);
 };
}

export async function measure({mode,sim,v,idle,sample,samples,meta}){
 const walls=[...sim.bodies.values()].filter(r=>r.instance?.id===id);
 if(walls.length!==6)throw Error('Missing pressure test panels');
 const hot=walls.find(r=>r.part.id==='side-1');
 const floor=walls.find(r=>r.part.id==='plate-1').body,start=floor.translation();
 const [x,y,z]=centre;
 v.controls.target.set(x,y,z);v.camera.position.set(x+1.6,y+.7,z+1.8);v.controls.update();
 const w=sim.materialWorld,solver=w.liquids.pressureSolver,b=solver.budget;
 const at=()=>solver.at({x,y,z});
 const discover=solver.discover,advance=solver.advance,rebuild=solver.rebuild;
 let reused=0,searches=0,peak=0,peakHeap=0,returned,mark,rest,tolerance;
 solver.discover=function(...args){
  const before=this.grids,grids=discover.apply(this,args);
  searches++;
  for(const grid of grids)if(before.some(a=>a.label===grid.label))reused++;
  return grids;
 };
 solver.rebuild=function(...args){
  rebuild.apply(this,args);
  // Measure compression before a wide opening can vent in this same tick.
  const p=at();
  if(p)peak=Math.max(peak,p.pressure-p.ambient);
 };
 solver.advance=function(...args){
  advance.apply(this,args);
  const p=at();
  peakHeap=Math.max(peakHeap,performance.memory?.usedJSHeapSize??0);
  if(!p)return;
  peak=Math.max(peak,p.pressure-p.ambient);
  if(mark!=null&&returned==null&&Math.abs(p.pressure-p.ambient-rest)<tolerance)
   returned=sim.steps+1-mark;
 };
 const move=dy=>floor.setTranslation({...start,y:start.y+dy},true);
 async function phase(name,duration,act){
  const steps=sim.steps,prior={...b};
  reused=searches=peakHeap=0;peak=-Infinity;
  await sample(name,duration,act);
  const s=samples.at(-1),p=at();
  s.vessel={panels:walls.length,physics_steps:sim.steps-steps,peak_js_heap_mib:peakHeap/1048576,
   searches,reused,gas_cells:p?.flow?.grid.cells.length??0,opening_mm2:(p?.g.leak??0)*1e6,
   internal_ms_sim_s:(s.cpu.pocketAdvance??0)/s.seconds,peak_gauge_pa:p?peak:0,
   exhaust_mg:(b.exhaustAirKg-prior.exhaustAirKg)*1e6,intake_mg:(b.intakeAirKg-prior.intakeAirKg)*1e6,
   heat_j:b.heatJ-prior.heatJ,work_j:b.workJ-prior.workJ,recovery_steps:returned??''};
 }
 await idle(1);
 meta.vessel={centre,mode,panels:walls.map(r=>r.part.stamps[0]),start:sim.steps,
  initialGaugePa:at()?at().pressure-at().ambient:null,budget:{...b}};
 const cap=hot.field.sites[0].material.heatCapacity;
 await phase('Heating',1.5,()=>w.heatVolumeOver(hot,'stone',cap*65,1));
 const p=at(),spread=mode==='vesselSpread',sealed=mode==='vesselSealed';
 if(spread?solver.pockets.size:!p?.flow||!(samples.at(-1).vessel.heat_j>0)||(p.g.leak===0)!==sealed)
  throw Error('Unexpected chamber, leakage or heating '+JSON.stringify(samples.at(-1).vessel));
 rest=p?p.pressure-p.ambient:0;
 await phase('Compression',.5,()=>move(.006));
 const compressed=peak;
 tolerance=.1*Math.abs(compressed-rest);
 await phase('Recovery',1,()=>{mark=sim.steps;move(0);});
 if(spread?b.workJ||b.exhaustAirKg:!(compressed>rest&&samples.at(-2).vessel.work_j<0)||(b.exhaustAirKg===0)!==sealed)
  throw Error('Missing pressure response '+JSON.stringify(samples.map(s=>s.vessel)));
}
