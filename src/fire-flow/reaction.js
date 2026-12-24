import {reactionFraction,sootYield,sootOpacity,activationRange as range,reactionTime as tau} from '../asset-studio/gas-combustion.js';
import {OXYGEN_ENERGY,ROOM} from '../asset-studio/material-air.js';

// Single-step oxidation of metered vapour, with a soot residue. Only
// oxidised mass releases energy. Radiation and wall film cool the mixture.
// Both backends return increments, never rounded copies of the inventory.
export const fuelJ=17e6,oxygenRatio=fuelJ/OXYGEN_ENERGY;
export {sootYield};
const ignition=475,film=18,sigma=5.67e-8;
export function rates(fuel,oxygen,energy,soot,area,capacity,h,dt,out,i){
 const K=ROOM+energy/capacity;
 const fraction=reactionFraction(K,ignition,dt);
 const burn=fraction*Math.min(fuel,oxygen/(oxygenRatio*(1-sootYield)));
 const opacity=sootOpacity(soot,h);
 const loss=film*area*(K-ROOM)+sigma*4*h*h*opacity*(K**4-ROOM**4);
 out[i]=burn;out[i+1]=Math.min(energy,loss*dt);
}
export function reference(box,dt){
 const {fuel,oxygen,energy,smoke,area,capacity,grid,changes}=box;
 for(const k of grid.cells)rates(fuel[k],oxygen[k],energy[k],smoke[k],area[k],capacity,grid.h,dt,changes,k*2);
 return changes;
}

export const shader=`
struct Settings { capacity:f32, h:f32, dt:f32, count:u32 };
@group(0) @binding(0) var<storage,read> gas:array<vec4f>;
@group(0) @binding(1) var<storage,read> wall:array<f32>;
@group(0) @binding(2) var<storage,read_write> delta:array<vec2f>;
@group(0) @binding(3) var<uniform> settings:Settings;

@compute @workgroup_size(64)
fn react(@builtin(global_invocation_id) id:vec3u) {
 let i=id.x;
 if (i>=settings.count) {return;}
 let g=gas[i];
 let K=${ROOM}+g.z/settings.capacity;
 let hot=clamp((K-${ignition}.0)/${range}.0,0.,1.);
 let burn=(1.-exp(-settings.dt*hot*hot/${tau}))*min(g.x,g.y/${oxygenRatio*(1-sootYield)});
 let h2=settings.h*settings.h;
 let opacity=1.-exp(-240.*g.w/h2);
 let loss=${film}.0*wall[i]*(K-${ROOM})+${sigma}*4.*h2*opacity*(K*K*K*K-${ROOM**4});
 delta[i]=vec2f(burn,clamp(loss*settings.dt,0.,g.z));
}`;
