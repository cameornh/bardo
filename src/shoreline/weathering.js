import {DX,CAPACITY,clamp,smooth} from './model.js';

const area=DX*DX,block=area*DX;
const saturation=c=>clamp(c.liquid/(.3*c.amount));

// Each shared face is visited once. Bias downward above field capacity.
// Limit both reservoirs before exchanging, including partly eroded cells.
function wick(a,b,down,dt){
 if(!b)return;
 const wet=saturation(a),delta=wet-saturation(b);
 const flux=dt*.3*Math.min(a.amount,b.amount)*(.21*delta+(down ? .39:0)*Math.max(0,wet-.63));
 const amount=clamp(flux,-Math.min(b.liquid,Math.max(0,.3*a.amount-a.liquid)),
  Math.min(a.liquid,Math.max(0,.3*b.amount-b.liquid)));
 a.liquid-=amount;b.liquid+=amount;
}

// Resolve only the sparse structure on the CPU. The two-dimensional
// solver transports the released sediment and liquid on the next tick.
export function weather(s,dt,refresh){
 const {cells,f}=s,{nx,nz,soil,water,impact}=f,plane=nx*nz;
 if(!cells.size)return;
 if(refresh){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const c of cells.values()){
   l=Math.min(l,c.x);r=Math.max(r,c.x);t=Math.min(t,c.z);b=Math.max(b,c.z);
  }
  if(refresh((l+r)/2,(t+b)/2,Math.max(r-l,b-t)*.5+DX)===false)return;
 }
 for(const c of cells.values()){
  wick(c,cells.get(c.key+1),false,dt);
  wick(c,cells.get(c.key+nx),false,dt);
  wick(c,cells.get(c.key-plane),true,dt);
 }
 const sides=[-1,1,-nx,nx,plane,-plane];
 for(const c of cells.values()){
  const p=c.i+nx*c.j,bottom=c.k*DX;
  const foot=bottom<=soil[4*p]+f.edit[p]+.58*DX;
  let air=0,faces=0,submerged=0,stress=0,outlet=-1,donor=-1;
  for(const off of sides){
   if(cells.has(c.key+off)||(off===-plane&&foot))continue;
   const q=Math.abs(off)===plane?p:p+off,k=q*4;
   const bed=soil[k]+f.edit[q],h=Math.max(0,water[k]+impact[k+3]);
   const base=bed+f.barrier[q];
   // A roof sees the open column below it. A bank can touch a side
   // only where the wet interval overlaps the exposed face.
   const lo=off===plane?bottom+DX:bottom;
   const hi=off===-plane?bottom:bottom+DX;
   if(hi<bed-.001)continue;
   const fraction=off===plane||off===-plane?
    smooth(0,.008,Math.min(h,base+h-lo))*Number(base<=hi+.002):
    clamp((Math.min(hi,base+h)-Math.max(lo,base))/DX);
   air+=(1-fraction)*(off===plane?1.5:off===-plane ? .35:.78);
   if(Math.abs(off)!==plane)faces++;
   if(!fraction)continue;
   if(fraction>submerged){submerged=fraction;donor=q;}
   // The normal discharge vanishes right at a wall. Include incoming
   // and tangential faces on its fluid side, also during backwash.
   const vx=Math.max(Math.abs(water[k+1]),Math.abs(water[k-3]??0));
   const vz=Math.max(Math.abs(water[k+2]),Math.abs(water[k-4*nx+2]??0));
   const speed=Math.hypot(vx,vz)/Math.max(.007,h);
   const shear=fraction*smooth(.075,.84,speed);
   if(shear>stress){stress=shear;outlet=q;}
  }
  if(donor>=0){
   const k=4*donor;
   const uptake=Math.min(area*Math.max(0,water[k]+impact[k+3]),
    Math.max(0,.3*c.amount-c.liquid)*clamp(dt*submerged*2.6));
   if(uptake){
    c.liquid+=uptake;s.liquid+=uptake;impact[k+3]-=uptake/area;f.impactDirty=true;
   }
  }
  if(foot){
   // A damp beach feeds the base between waves. Only water above
   // field capacity can drain back into an already drier bed.
   const pores=Math.max(0,soil[4*p+1]+f.moisture[p]);
   const gradient=clamp(pores/CAPACITY)-saturation(c);
   const drain=gradient>0?-Math.min(pores*area,.3*c.amount*gradient*clamp(dt*.29)):
    Math.max(0,c.liquid-.3*c.amount*.62)*clamp(dt*.51);
   if(drain){c.liquid-=drain;s.liquid-=drain;f.moisture[p]+=drain/area;f.moistureDirty=true;}
  }
  // Accelerated sun drying, limited by exposed area and remaining water.
  const loss=Math.min(c.liquid,dt*air*.3*block*.0105*smooth(0,.24,saturation(c)));
  c.liquid-=loss;s.liquid-=loss;s.evaporated+=loss;c.wet=saturation(c);
  const hardness=.8+.4*((Math.imul(c.key,2654435761)>>>0)/4294967296);
  if(stress>0){
   const cohesion=4*c.wet*(1-c.wet);
   let dv=Math.min(c.amount,block*dt*.42*stress/(hardness*(1+cohesion)));
   if(c.amount-dv<.12*block)dv=c.amount;
   const waterLost=c.liquid*(dv/c.amount);
   c.amount-=dv;c.liquid-=waterLost;c.wear=1-c.amount/block;
   s.volume-=dv;s.eroded+=dv;s.liquid-=waterLost;
   f.entrained[outlet]+=dv/area;f.entrainedDirty=true;
   impact[4*outlet+3]+=waterLost/area;f.impactDirty=true;
   if(!c.amount){s.remove(c);s.revision++;}
  }
  // Dry exposed walls ravel back into loose, slope-limited bed sand.
  if(air>0&&(faces||foot)){
   const exposure=foot ? .52:faces;
   c.ravel=Math.max(0,(c.ravel??0)+dt*(1-1.5*smooth(.045,.16,c.wet))*exposure);
   c.loose=c.ravel>3.6*hardness;
  }
 }
 s.moistureRevision++;
}
