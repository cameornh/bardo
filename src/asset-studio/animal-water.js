import {AREA,CELL,key} from './island-shore/pools.js';

// One finite mass of water per hydraulic cell. A stroke accelerates that
// water before the next stroke samples it. The bathymetry and the native
// wave train are boundary data until the main physics step consumes J.
export class WaterExchange {
 constructor(ctx,dt,unpublished){
  this.ctx=ctx;this.dt=dt;this.cells=new Map();
  // Index outstanding worker loads once. Several limbs and successive
  // ticks may have pushed the same cell before its next snapshot.
  if(unpublished?.length){
   this.pending=new Map();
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
  c={x,z,k,mass,u:flow?.x??0,v:flow?.y??0,w:flow?.z??0,jx:0,jy:0,jz:0};
  const p=this.pending?.get(k);
  if(p){c.u+=p.x/mass;c.w+=p.z/mass;}
  this.cells.set(k,c);
  return c;
 }
 finish(){
  const {physics,sea}=this.ctx;
  for(const c of this.cells.values()){
   if(!c.jx&&!c.jy&&!c.jz)continue;
   const {x,z,k,jx,jy,jz}=c;
   const load={water:true,x,z,k,jx,jy,jz,dt:this.dt};
   if(physics?.animalLoads)physics.animalLoads.push(load);
   else sea?.pools?.fluidLoad?.(load);
  }
 }
}

// dV is the velocity change the limb would receive from an infinite
// column. Solve both masses together. A passive exchange can only lose
// relative kinetic energy. Vertical load goes to the pressure equation.
export function fluidImpulse(q,m,c,dx,dy,dz,response=0){
 if(c){
  const k=1/(1+response*m/c.mass);
  dx*=k;dy*=k;dz*=k;
  c.u-=dx*m/c.mass;c.w-=dz*m/c.mass;
  c.jx-=dx*m;c.jy-=dy*m;c.jz-=dz*m;
 }
 q.vx+=dx;q.vy+=dy;q.vz+=dz;
 return {dx,dy,dz};
}
