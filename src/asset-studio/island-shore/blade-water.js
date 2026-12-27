import {WaterExchange,fluidImpulse,pressure} from '../animal-water.js';

export const leafDensity=940; // wet kg/m³, including trapped gas

// Use the shared column and curl modes. The point sampler adds the wake
// itself, so always start from the depth mean, never sea.flow(x,z,y).
export function bladeWater(sim,dt){
 const sea=sim.pondSea;
 if(sea?.height)return new WaterExchange({sea,land:sim.shore?.land},dt);
}

// Input velocity in m/s. Hydrostatic support is an independent pressure
// load. Only the drag on a moving span does work on the wake.
export function exchangeBlade(water,p,q,mass,bed,level,wet,gravity){
 const cell=water.point(p.x,p.y,p.z,level,bed);
 if(!cell)return;
 const dt=water.dt,drag=-Math.expm1(-15*dt*wet);
 const rise=gravity*wet*1000/leafDensity*dt;
 pressure(cell,mass*rise);
 fluidImpulse(q,mass,cell,(cell.u-q.vx)*drag,(cell.v-q.vy)*drag,(cell.w-q.vz)*drag,drag);
 q.vy+=rise;
}
