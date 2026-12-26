import {CELL} from './hydraulic-grid.js';
import {eddyViscosity,strainRate} from '../flow-stress.js';

// Control for directional bias. Centre each advecting velocity, stress,
// wet stencil and resistance on the face carrying that discharge.
export function staggered(c,dt,viscosity,links,adjacent){
 c.tx=c.tz=0;
 if(c.d<=.0003)return;
 for(const a of [0,2]){
  const b=links[a];
  if(!b||b.d<=.0003)continue;
  const q=a?'qz':'qx';
  const u=(c.vx+b.vx)*.5,v=(c.vz+b.vz)*.5,t=dt/CELL,d=(c.d+b.d)*.5;
  const stress=p=>{
   if(p.clock===c.age)return p.stress;
   p.clock=c.age;
   const gradient=(p,k,axis)=>((p[adjacent][axis]?.[k]??0)-(p[adjacent][axis+1]?.[k]??0))*.5/CELL;
   return p.stress=eddyViscosity(CELL,strainRate(gradient(p,'vx',0),0,gradient(p,'vz',2),
    0,0,gradient(p,'vx',2)+gradient(p,'vz',0)));
  };
  const nu=viscosity+.5*(stress(c)+stress(b)),mix=Math.min(.12,nu*t/CELL);
  const speed=t*(Math.abs(u)+Math.abs(v)),scale=Math.min(1,(1-4*mix)/(speed||1));
  let value=c[q]*Math.max(0,1-4*mix-speed*scale);
  for(let j=0;j<4;j++){
   const p=links[j];
   if(!p?.d||!p[adjacent][a]?.d)continue;
   value+=p[q]*(mix+scale*t*Math.max(0,(j<2?u:v)*(j%2?1:-1)));
  }
  const flux=value*t*Math.exp(-dt*(3*nu/d+.004*Math.hypot(u,v))/d);
  if(a)c.tz=flux;else c.tx=flux;
 }
}
