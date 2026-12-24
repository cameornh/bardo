import {vesselRig} from '../../tests/studio-cavity-fixture.js';
import {heat} from '../asset-studio/material-reactions.js';
import {ROOM} from '../asset-studio/material-air.js';

// Six stone walls are heat reservoirs with prescribed temperatures.
// Use the actual collider partition, heat exchange and pressure solver.
export async function sealedBox(side,temperature){
 const r=await vesselRig();
 r.walls(.16);r.box(0,.17,0,.1,.01,.1);
 const surfaces=Array.from(r.sim.bodies.values(),r=>r.field.sites);
 function boundary(wall,celsius){
  for(const [i,sites] of surfaces.entries())for(const s of sites){
   const T=i===wall?273.15+celsius:ROOM;
   heat(s,s.mass*s.material.heatCapacity*(T-s.t));
  }
 }
 boundary(side,temperature);r.connect();
 const p=r.solver.at(r.point(0,.08,0));
 const box={time:0,dispose:()=>r.sim.world.free(),p,
  step(side,temperature){
   boundary(side,temperature);r.advance();this.time+=1/120;
   this.flow=p.flow;this.grid=p.flow.grid;
  },
  stats(){
   let max=0;this.peakK=0;
   for(const k of this.grid.cells){
    this.peakK=Math.max(this.peakK,this.flow.temperature(k));
    const [u,v,w]=this.grid.v;
    max=Math.max(max,Math.hypot(u[k],v[k],w[k]));
   }
   return {max,T:p.T,gauge:p.pressure-p.ambient,heat:r.solver.budget.heatJ};
  }
 };
 box.step(side,temperature);
 return box;
}
