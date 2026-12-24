import {AREA,CELL,key} from './island-shore/hydraulic-grid.js';
import {WakeStep} from './island-shore/wake.js';

// One finite mass of water per hydraulic cell. A stroke accelerates that
// water before the next stroke samples it. The bathymetry and the native
// wave train are boundary data until the main physics step consumes J.
export class WaterExchange {
 constructor(ctx,dt,unpublished){
  this.ctx=ctx;this.dt=dt;this.cells=new Map();
  // Index outstanding worker loads once. Several limbs and successive
  // ticks may have pushed the same cell before its next snapshot.
  if(unpublished?.length){
   this.pending=new Map();this.unpublished=unpublished;
   for(const p of unpublished){
    const prior=this.pending.get(p.k);
    if(prior){prior.x+=p.jx;prior.z+=p.jz;}
    else this.pending.set(p.k,{x:p.jx,z:p.jz});
   }
  }
 }
 at(x,z,level,bed,flow){
  const k=key(Math.round(x/CELL),Math.round(z/CELL));
  const d=level-bed;
  if(!(d>.0003))return null;
  let c=this.cells.get(k);
  if(c)return c;
  flow??=this.ctx.flow??this.ctx.sea?.flow?.(x,z);
  const mass=1000*AREA*d;
  c={x,z,k,bed,level,mass,u:flow?.x??0,v:flow?.y??0,w:flow?.z??0,jx:0,jy:0,jz:0};
  const p=this.pending?.get(k);
  if(p){c.u+=p.x/mass;c.w+=p.z/mass;}
  this.cells.set(k,c);
  return c;
 }
 // Use the centroid of the immersed portion of each contact. A very
 // thin film carries pressure and discharge without an internal roll.
 point(x,y,z,level,bed,flow){
  const c=this.at(x,z,level,bed,flow);
  if(!c)return null;
  return (this.wake??=new WakeStep(this.ctx,this.unpublished)).at(c,x,y,z);
 }
 finish(){
  this.wake?.finish();
  const {physics,sea}=this.ctx;
  for(const c of this.cells.values()){
   if(!c.jx&&!c.jy&&!c.jz&&!c.wake)continue;
   const {x,z,k,jx,jy,jz}=c;
   const load={water:true,x,z,k,jx,jy,jz,dt:this.dt};
   if(c.wake)load.wake=c.wake;
   if(physics?.animalLoads)physics.animalLoads.push(load);
   else sea?.pools?.fluidLoad?.(load);
  }
 }
}

// Hydrostatic support contributes to column pressure. A resting weight
// does no work on the circulation, unlike a moving paddle or a jet.
export function pressure(c,impulse){
 if(c)(c.column??c).jy-=impulse;
}

// dV is the velocity change the limb would receive from an infinite
// column. Solve both masses together. A passive exchange can only lose
// relative kinetic energy. The mean and curl see the same dynamic
// impulse. Only the mean contributes net momentum.
export function fluidImpulse(q,m,c,dx,dy,dz,response=0){
 if(c){
  const k=1/(1+response*m*(c.inv??1/c.mass));
  dx*=k;dy*=k;dz*=k;
  if(c.column){c.scatter(-dx*m,-dy*m,-dz*m);c=c.column;}
  c.u-=dx*m/c.mass;c.w-=dz*m/c.mass;
  c.jx-=dx*m;c.jy-=dy*m;c.jz-=dz*m;
 }
 q.vx+=dx;q.vy+=dy;q.vz+=dz;
 return {dx,dy,dz};
}
