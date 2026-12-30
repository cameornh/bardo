import {conditionLiquid,surfaceState} from './material-reactions.js';
import {mixInventory,withdraw} from './material-transfer.js';
import {levelAt} from './vessel-surface.js';
import {filled} from './vessel-geometry.js';

const sphere=4*Math.PI/3;
const level=(p,sea,point)=>p?p.fill?levelAt(p,point):-Infinity:sea?.height?.(point.x,point.z)??-Infinity;
const submerged=(h,rise)=>rise>1e-8?Math.min(1,Math.max(0,h/rise+.5)):Number(h>0);

// The same aperture can carry water along its bottom and gas above it.
export function wetFraction(port,sim,gravity){
 const sea=sim.pondSea??sim.sea;
 const from=level(port.source.pocket,sea,port.point)-port.point.y;
 const to=level(port.destination?.pocket,sea,port.far)-port.far.y;
 const wet=submerged(Math.max(from,to),port.rise);
 const a=port.source.pocket,b=port.destination?.pocket;
 const drySide=a.pressure>(b?.pressure??a.ambient)?from:to;
 const exposed=wet-submerged(drySide,port.rise);
 const backPressure=(sim.waterMaterial?.density??1000)*gravity*Math.max(0,from,to);
 return {wet,exposed,backPressure};
}

function parcel(s){
 const d=s.drop;
 d.r=Math.cbrt(s.mass/(s.material.density*sphere));
 s.radius=d.r;s.area=4*Math.PI*d.r*d.r;
}

function receive(sim,liquids,p,port,source,volume,pooled){
 const sea=sim.pondSea??sim.sea;
 // Keep the origin of finite pool water with its parcel. A returned
 // parcel pays back only the volume actually taken from that pool.
 let s=p?.members.find(s=>s.drop&&!s.drop.held&&s.material===source.material&&!!s.drop.poolVolume===pooled);
 if(!s){
  if(!sea?.drops||source.material!==sim.waterMaterial)return;
  const point=p===port.source.pocket?port.point:port.far;
  let pos;
  if(p){
   // Place the parcel in free space on the receiving side of the neck.
   const cells=p.g.cells;
   const score=c=>c.center.distanceToSquared(point)+Math.max(0,c.bottom-levelAt(p,c.center))**2;
   pos=cells.reduce((a,b)=>score(a)<score(b)?a:b).center;
  }else pos=point.clone().addScaledVector(port.normal,Math.cbrt(volume/sphere)+1e-5);
  const drop={x:pos.x,y:pos.y,z:pos.z,r:Math.cbrt(volume/sphere),vx:0,vy:0,vz:0,flow:true};
  if(sea.appendDrop){if(!sea.appendDrop(drop))return;}
  else sea.drops.push(drop);
  s=liquids.drop(sim,drop);
  s.mass=s.water=s.bulkWater=0;
  if(p){p.members.push(s);s.pocket=p;}
 }
 return s;
}

// Inertial discharge limited by Darcy flow through permeable stock.
export function waterFlux(material,area,dp,resistance){
 const flow=.66*area*Math.sqrt(2*dp/material.density);
 return resistance?Math.min(flow,area*dp/(resistance*material.viscosity)):flow;
}

export function moveWater(sim,liquids,port,wet,dt,gravity,budget){
 const sea=sim.pondSea??sim.sea;
 const a=port.source.pocket,b=port.destination?.pocket;
 const left=level(a,sea,port.point),right=level(b,sea,port.far);
 const sill=Math.min(port.point.y,port.far.y)-port.rise/2;
 const rho=sim.waterMaterial?.density;
 if(!rho)return;
 const head=Math.max(sill,left)-Math.max(sill,right);
 const delta=a.pressure-(b?.pressure??a.ambient)+rho*gravity*head;
 const src=delta>0?a:b,dst=delta>0?b:a;
 if((delta>0?left:right)<=sill)return;
 const donor=src?.members.find(s=>s.drop&&!s.drop.held&&s.melt>0&&s.material===sim.waterMaterial);
 if(src&&!donor||!src&&!sea?.pools?.withdrawAt)return;
 const area=port.area*wet,dp=Math.abs(delta);
 const flow=waterFlux(sim.waterMaterial,area,dp,port.resistance);
 // Gas springs on either side limit the step before head reversal.
 const stiffness=p=>p?(1+p.gasConstant/p.capacity())*p.pressure/p.V:0;
 let v=Math.min(flow*dt,dp/(stiffness(a)+stiffness(b)));
 if(src){
  const point=src===a?port.point:port.far;
  const offset=levelAt(src,point)-src.level;
  v=Math.min(v,donor.mass/rho,src.fill+(src.voidVolume??0)-filled(src.section,sill-offset));
 }
 if(dst)v=Math.min(v,dst.V-.02*dst.g.volume);
 if(!src)v=Math.min(v,sea.pools.availableAt(port.far));
 if(!(v>1e-12))return;
 const source=donor??surfaceState(sim.waterMaterial,'',port.far,area,rho*v);
 const pooled=!src||!!source.drop.poolVolume;
 const dest=receive(sim,liquids,dst,port,source,v,pooled);
 if(!dest)return;
 mixInventory(dest,source,rho*v);
 if(pooled)dest.drop.poolVolume=(dest.drop.poolVolume??0)+v;
 parcel(dest);
 if(donor){
  withdraw(donor,rho*v);
  if(pooled)donor.drop.poolVolume=Math.max(0,donor.drop.poolVolume-v);
  parcel(donor);
  if(!donor.mass){
   src.members.splice(src.members.indexOf(donor),1);donor.pocket=null;
   const i=sea.drops.indexOf(donor.drop);if(i>=0)sea.drops.splice(i,1);
  }
 }else{
  sea.pools.withdrawAt(port.far,v);
  budget.liquidInKg+=rho*v;budget.liquidInJ+=source.h*rho*v;
 }
 for(const p of [a,b])if(p){
  p.resize(p.V,budget);
  for(const s of p.members)conditionLiquid(s,p.pressure);
 }
 if(!dst){
  budget.liquidOutKg+=rho*v;budget.liquidOutJ+=source.h*rho*v;
  liquids.condition(sim,dest);
 }
}
