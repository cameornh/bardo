import {AREA,CELL} from './pools.js';
import {BED_CELL} from '../material-bed.js';
import {equilibrate,withdraw as takeDeposit} from '../material-transfer.js';
import {bridgeFace,initPores,takeWater,unit,volume,waterDensity,wetMass,wettingPressure} from './grain-bridges.js';

// All contacts sample a free surface and a velocity. The donor owns both
// the finite withdrawal and the opposing horizontal impulse. The spectral
// reservoir is open only where no resolved water column exists.
function contact(sim,pools,p,beds){
 const {x,y,z}=p.position,r=p.radius,sea=sim.pondSea;
 let best,deepest=y-r;
 const sample=(u,w)=>{
  const c=pools.get(u,w);
  const level=c?c.d>0&&c.bed<y+r?c.bed+c.d:-Infinity:sea.height(u,w);
  if(level>deepest){
   best={cell:c,level,x:u,z:w};deepest=level;
  }
 };
 sample(x,z);
 // A raised bed displaces the centre column. Its sides still touch the
 // water just outside the solid footprint. Never reach across a dry gap.
 if(pools.get(x,z)&&deepest<y+r){
  const reach=r+CELL*.5;
  for(const sign of [-1,1]){sample(x+sign*reach,z);sample(x,z+sign*reach);}
 }
 for(const bed of beds){
  const c=bed.at(Math.round(x/BED_CELL),Math.round(z/BED_CELL));
  if(!c?.h||c.thermal?.melt===0)continue;
  const level=sim.matter.groundHeight(sim,x,z)+c.h;
  if(level>deepest){best={bed,cell:c,level};deepest=level;}
 }
 if(best){
  const {cell:c,bed}=best;
  best.flow=bed?{x:c.vx??0,z:c.vz??0}:sea.flow(best.x,best.z,Math.min(best.level,y));
  best.sub=unit((best.level-y+r)/(2*r));
 }
 return best;
}

function withdraw(pools,source,v){
 const {cell:c,bed}=source;
 if(!bed)return pools.imbibe?.(c,v)??v;
 const amount=Math.min(v,c.h*BED_CELL**2*(c.thermal?.melt??1));
 c.h=Math.max(0,c.h-amount/BED_CELL**2);
 if(c.thermal){
  // Pores store sensible heat relative to ambient liquid water. Phase
  // equilibrium of the remaining liquid still uses the new local pressure.
  const ambient=bed.sim.materialWorld?.air?.temperature??293.15;
  source.heatPerVolume=(c.thermal.t-ambient)*bed.material.heatCapacity*bed.material.density;
  takeDeposit(c.thermal,amount*bed.material.density);
  equilibrate(bed.sim,[c.thermal],true);
 }
 bed.version++;
 return amount;
}

function drag(pools,source,p,dt,area,x,z){
 const {cell:c,bed}=source;
 const m=p.mass,water=bed?BED_CELL**2*c.h*bed.material.density:c?AREA*c.d*waterDensity:Infinity;
 if(!water)return;
 // Limit the impulse by the momentum of both bodies at their common
 // velocity, even when several faces drain the same shallow column.
 const k=Math.min(1/(1/m+1/water),dt*area*.5*waterDensity*.025*Math.hypot(x,z));
 if(!k)return;
 // A resting contact passes subcritical traction into the substrate.
 if(!p.resting)p.body?.applyImpulse({x:x*k,y:0,z:z*k},true);
 else if(pools.bedImpulse){pools.bedImpulse.x+=x*k;pools.bedImpulse.z+=z*k;}
 if(!bed){pools.react?.(c,-x*k,-z*k);return;}
 const du=-x*k/water,dw=-z*k/water;
 c.vx=(c.vx??0)+du;c.vz=(c.vz??0)+dw;
 c.du=(c.du??0)+du;c.dw=(c.dw??0)+dw;
}

// Project neighbouring grains onto the incident face. A grain behind
// the face cannot shield it. Stagnant water still wets sheltered surfaces.
function exposure(grid,cell,p,x,z,speed){
 if(!speed)return 1;
 const {x:u,y:v,z:w}=p.position,i=Math.floor(u/cell),j=Math.floor(w/cell);
 let exposed=1;
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
  const list=grid.get(a+','+b);
  if(!list)continue;
  for(const q of list){
   if(p===q)continue;
   const dx=u-q.position.x,dy=v-q.position.y,dz=w-q.position.z;
   const upstream=(dx*x+dz*z)/speed,span=p.radius+q.radius;
   if(upstream<=0||upstream>1.3*span)continue;
   const radial=Math.hypot((dx*z-dz*x)/speed,dy);
   exposed*=1-Math.min(1,q.radius/p.radius,unit((span-radial)/(2*p.radius)))**2;
   if(!exposed)return 0;
  }
 }
 return exposed;
}

// Equalise adjacent pore inventories down their moisture gradient. The
// smaller conductivity is in series with the larger. Neither side can
// contribute more liquid or void space than it actually has.
function wick(a,b,dt){
 const u=a.pores,v=b.pores;
 if(!u?.capacity||!v?.capacity||!u.permeability||!v.permeability)return;
 if(v.saturation>u.saturation)return wick(b,a,dt);
 const gradient=u.saturation-v.saturation;
 if(gradient<1e-6)return;
 const flow=bridgeFace(a,b)*gradient*9000/(.001*(a.radius/u.permeability+b.radius/v.permeability));
 const water=Math.min(flow*dt,gradient/(1/u.capacity+1/v.capacity));
 const heat=u.excessHeat/u.water;
 takeWater(a,-water);takeWater(b,water,a.body?.linvel(),heat);
}

function exchange(sim,pools,source,p,dt,drying,grid,cell){
 const s=p.pores,sub=s.immersion=source?.sub??0,r=p.radius;
 const open=Math.max(.04,1-(p.contacts??0)/9);
 const area=open*volume(p)/r;
 let tau=0,x=0,z=0,face=0;
 if(source){
  const flow=source.flow,v=p.body?.linvel?.();
  x=flow.x-(v?.x??0);z=flow.z-(v?.z??0);
  const speed=Math.hypot(x,z),shadow=exposure(grid,cell,p,x,z,speed);
  face=area*sub*shadow;
  const dynamic=.5*waterDensity*speed**2*shadow;
  // Average head over the submerged part of the face. A meniscus can
  // draw water into a dry pore before bridges span the contact.
  const head=waterDensity*9.81*(source.level-p.position.y+r*(1-sub));
  const capillary=wettingPressure(s.saturation,s.packing,s.throat);
  // Darcy uptake across a surface film and a porous wetting front in series.
  const resistance=.001*(.006/s.permeability+.002/1e-12);
  const demand=dt*area*sub*(capillary+head+dynamic)/resistance;
  const amount=Math.min(s.capacity-s.water,demand);
  if(amount>0){
   const received=withdraw(pools,source,amount);
   if(p.resting&&pools.bedImpulse){
    pools.bedImpulse.x+=received*waterDensity*flow.x;
    pools.bedImpulse.z+=received*waterDensity*flow.z;
   }
   takeWater(p,received,flow,source.heatPerVolume);
  }
  tau=.025*dynamic*sub*open;
 }
 if(sub<1&&s.water){
  const loss=Math.min(s.water,dt*area*(1-sub)*drying);
  if(pools.evaporatedHeat!=null)pools.evaporatedHeat+=loss*s.excessHeat/s.water;
  takeWater(p,-loss);
  if(pools.grainEvaporation!=null)pools.grainEvaporation+=loss;
 }
 wetMass(p);
 // Surface entrainment competes with submerged grain weight, overburden
 // and capillary normal stress. The same stresses bound internal contacts.
 const effective=Math.max(0,s.dry/volume(p)-waterDensity*sub);
 const resistance=s.friction*(s.suction+s.pressure)+.045*effective*9.81*.00025;
 s.shear=tau;
 const mobile=tau>resistance||s.saturation>=1||!s.water;
 if((mobile&&!p.scoured)||(p.resting&&s.bond<.001)){
  p.island?.restore?.();p.resting=false;p.quiet=0;p.body?.wakeUp();
 }
 p.scoured=mobile;
 if(face){
  const v=p.body?.linvel?.();
  drag(pools,source,p,dt,face,source.flow.x-(v?.x??0),source.flow.z-(v?.z??0));
 }
}

export function weatherGrains(sim,dt,pools){
 const {matter}=sim,grains=[];
 let largest=0;
 for(const g of matter.parts.values()){
  if(!g.capillary||g.grip)continue;
  for(const p of g.packets){
   if(p.sphereHeld||p.held)continue;
   initPores(p,g);
   grains.push(p);largest=Math.max(largest,p.radius);
  }
 }
 if(!grains.length)return;
 const grid=new Map(),cell=2.6*largest,beds=[];
 for(const bed of matter.beds?.values()??[]){
  if(bed.liquid&&bed.material.waterContent===1)beds.push(bed);
 }
 const humidity=unit(sim.materialWorld?.air?.humidity??.67);
 const drying=.00013*(1-humidity)*(1+.062*Math.min(sim.wind?.speed??0,24));
 for(const p of grains){
  const k=Math.floor(p.position.x/cell)+','+Math.floor(p.position.z/cell);
  let list=grid.get(k);if(!list)grid.set(k,list=[]);
  list.push(p);
 }
 if(matter.capillary?.links.size){
  const active=new Set(grains);
  for(const {a,b} of matter.capillary.links.values())if(active.has(a)&&active.has(b))wick(a,b,dt);
 }
 for(const p of grains)exchange(sim,pools,contact(sim,pools,p,beds),p,dt,drying,grid,cell);
}
