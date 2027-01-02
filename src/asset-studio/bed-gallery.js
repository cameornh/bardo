import {circuit,establishedBed,excavate} from './gallery-earthwork.js';
import {advanceGround,indexAt,surface,width,volumes} from './sediment-volume.js';
import {section,reach,looseDepth,apron,bank,capacity} from './gallery-section.js';
import {consolidate,pocketRates} from './sediment-pocket.js';
import {meadowSite,meadowSalt} from './submerged-cover.js';
import {changeFood} from './coastal-food.js';
import {bedById} from './coastal-bed-stocks.js';
const {min,max,hypot,sin,cos,abs,PI}=Math;
const clamp=v=>max(0,min(1,v));
const still={x:0,z:0};
export function gallery(a,land){
 const {duct}=bedById.get(a.speciesId);
 const {x,z,yaw}=a,length=a.len*a.sizeScale,r=duct.opening*length;
 const ports=[-1,1].map(sign=>{
  const u=sign*reach*length,bx=x+cos(yaw)*u,bz=z+sin(yaw)*u;
  return {x:bx,z:bz,bed:land.height(bx,bz)};
 });
 const bed=land.height(x,z);
 const soft=min(...[{x,z,bed},...ports].map(b=>looseDepth(land,b.x,b.z,b.bed,length)));
 return {x,z,bed,yaw,length,r,ports,sweep:duct.stroke*duct.fans*duct.hz,lining:duct.lining,bound:0,flare:duct.flare,soft:soft/length,cut:min(duct.depth,soft/length),
  scour:bedScour(land,x,z)};
}

// Mean depth and estuarine salinity govern establishment. Momentary
// flooding at each opening governs exchange once a gallery exists.
export function suitableBottom(s,land,x,z,bed,L=s.span){
 const depth=(land.climate?.seaLevelOffset??0)-bed;
 if(looseDepth(land,x,z,bed,L)<2*s.duct.opening*L||depth>s.maxDepth||depth<.09||land.slope?.(x,z,bed)>.29)return false;
 return !land.coastProfile||meadowSalt(land,x,z,bed,land.shoreDistance(x,z))>=s.minSalt;
}

export function bedScour(land,x,z){
 if(!land.coastProfile)return 0;
 const bed=meadowSite(land,x,z);
 return max(bed.scour??1,land.sedimentAt?.(x,z)?.cut??0);
}

export function sustainable(duct,scour,eco,key,bed){
 // Can the banks stand above the working radius of the paddles?
 const {limit}=galleryRates({bed,scour,lining:duct.lining},eco,key,still,activity(eco.foodAt('marineOxygen',key)));
 return limit*(.75+.66*duct.lining)*duct.opening>duct.radius;
}

export function galleryRates(p,eco,key,flow=still,effort=0){
 const fines=max(0,eco.foodAt('sedimentFood',key)-.02);
 const cover=eco.canopyAt(key,p.bed);
 // A cemented lining resists shear better than a loose bank. Express
 // that as a lower effective velocity in the shared erosion law.
 const cohesion=1+p.lining;
 // The habitat's exposure estimates unresolved wave stirring. Add its
 // variance to the resolved current, without changing the mean flow.
 return pocketRates(cover,{x:hypot(flow.x,.45*p.scour)/cohesion,z:flow.z/cohesion},effort*fines/(.19+fines));
}

// Height above the sediment, excluding the hollow of each port.
export function galleryHeight(p,x,z){
 if(p.soil)return surface(p,indexAt(p,x,z));
 const q=section(p),dx=(x-p.x)/p.length,dz=(z-p.z)/p.length;
 const u=dx*cos(p.yaw)+dz*sin(p.yaw),v=dz*cos(p.yaw)-dx*sin(p.yaw);
 const d=hypot(abs(u)-reach,v);
 const lip=.66*q.r*p.bound*p.lining*clamp(1-abs(d-q.r)/(.17*q.r));
 return p.length*(bank({...q,...apron(p,q)},u,v)+lip);
}

// A bridge needs two submerged mouths. Deposits narrow the radius of
// each opening independently. Series resistance scales as length / r^4.
// The pump's slip resistance sets free discharge at the measured stroke.
// This is a cycle average. The solid bed takes the pressure reaction.
export function vent(p,land,water,pump,ambient,demand){
 const R=p.r,q=section(p);
 // An open trench leaks the whole stroke to ambient water. A roof
 // confines the flow. Only the through path contributes resistance.
 if(!p.soil&&q.depth<=2*q.r)return {flow:0,oxygen:0};
 const channel=p.soil&&circuit(p);
 const V=channel?channel.volume:capacity(q)*p.length**3;
 let resistance=1+.13*q.path*(q.r/(q.r+q.flare*.5))**4;
 const area=PI*(R/width(p))**2;
 if(channel){
  if(channel.leak>=area)return {flow:0,oxygen:0};
  resistance+=channel.leak/area;
 }
 for(const [i,b] of p.ports.entries()){
  const floor=land.height(b.x,b.z),top=b.bed+R*p.bound*(.75+.66*p.lining);
  const aperture=channel?Math.sqrt(min(1,channel.ends[i]/area))*clamp((min(water,b.bed+R)-max(b.bed,floor))/R):
   clamp((min(water,top)-max(b.bed,floor))/R);
  if(aperture<=0)return {flow:0,oxygen:0};
  resistance+=.15/aperture**4;
 }
 const flow=pump/resistance;
 // Quasi-steady mixing against first-order wall respiration. Oxygen
 // here is a concentration, never an extra stock added to the water.
 return {flow,oxygen:flow?ambient*flow/(flow+demand*V):0};
}

export function findGallery(list,a){
 const L=a.len*a.sizeScale;
 let best=2.8*L,target;
 for(const p of list??[]){
  if(p.r<.5*a.width*a.sizeScale||p.length>1.68*L||p.length<.75*L)continue;
  const d=hypot(p.x-a.x,p.z-a.z,p.bed-a.bedY);
  if(d<best){best=d;target=p;}
 }
 return target;
}

export function engagement(p,a){
 if(!p||a.carried||a.falling||a.ashore||a.alive===false)return 0;
 const dx=a.x-p.x,dz=a.z-p.z;
 const along=dx*cos(p.yaw)+dz*sin(p.yaw),side=dz*cos(p.yaw)-dx*sin(p.yaw);
 const swept=abs(side)+abs(sin(a.yaw-p.yaw))*.28*a.len*a.sizeScale;
 return clamp(1-(swept/p.r)**2)*clamp(1-(along/(.34*p.length))**2)*
  clamp(1-abs(a.bedY-p.bed)/p.r);
}

export const activity=oxygen=>max(0,oxygen-.075)/(max(0,oxygen-.075)+.17);
export function throughput(a,p,ctx,water,effort){
 const {ecology:e,land}=ctx,key=a.foodSector??a.sectorKey;
 const {duct:d}=bedById.get(a.speciesId),L=a.len*a.sizeScale;
 // Phase-staggered fans sweep a cross-section with each power stroke.
 const stroke=PI*(L*d.radius)**2*L*d.stroke*d.fans*d.hz;
 const ambient=max(0,e.foodAt('marineOxygen',key)-.02);
 const microbes=max(0,e.foodAt('microbes',key)-.02),fines=max(0,e.foodAt('sedimentFood',key)-.02);
 const demand=.12*microbes/(microbes+.34)*fines/(fines+.5);
 const {flow,oxygen}=vent(p,land,water,stroke*effort,ambient,demand);
 // Only newly ventilated water contributes to the incremental oxidation.
 const used=flow*(ambient-oxygen);
 const food=max(0,e.foodAt('phytoplankton',key)-.02);
 return {flow,oxygen,used,ration:flow/stroke*food/(food+.16)};
}

// Keep the same decomposition products and oxygen cost as the regional
// plankton solver. Return unused substrate if a receiving pool is full.
export function respire(e,key,used,dt){
 const oxygenPerUnit=.42*.68;
 const required=-changeFood(e,'marineOxygen',key,-used*dt*.11);
 if(!required)return;
 const amount=-changeFood(e,'sedimentFood',key,-required/oxygenPerUnit);
 const n=changeFood(e,'marineNutrients',key,.68*amount);
 const cells=changeFood(e,'microbes',key,.32*amount);
 if(n+cells<amount)changeFood(e,'sedimentFood',key,amount-n-cells);
 const cost=.42*n;
 if(cost<required)changeFood(e,'marineOxygen',key,required-cost);
 e.marineBudget.oxygenUse+=cost;
 e.marineBudget.decomposition+=n+cells;
 e.marineBudget.recycling+=n;
}

export function restoreGround(p,land,eco,key){
 if(p.soil)return;
 // Older saves lack parcels. Use their original reach for this one
 // reconstruction. All subsequent edits and restores retain the cells.
 p.sweep??=.6;
 p.cut??=.55-.117*p.lining;
 establishedBed(p,land,max(0,eco.foodAt('sedimentFood',key)-.02),p.cut*p.bound);
}

export function workBed(p,land,eco,key,dt,effort,flow){
 const rate=galleryRates(p,eco,key,flow,effort);
 consolidate(p,rate,dt);
 const fines=max(0,eco.foodAt('sedimentFood',key)-.02);
 excavate(p,land,dt,effort,fines);
}

export function stepGalleries(rec,key,ctx,dt){
 for(const p of volumes(rec))if(!p.dig)advanceGround(p,ctx.land);
 const list=rec.galleries;
 if(!list)return;
 for(let j=list.length-1;j>=0;j--){
  const p=list[j],flow=ctx.sea?.flow?.(p.x,p.z)??still;
  const stripped=ctx.land.height(p.x,p.z)<p.bed-p.length*p.cut+p.r;
  workBed(p,ctx.land,ctx.ecology,key,dt,p.work??0,flow);
  p.work=0;
  // Losing the bearing layer ends a work site. Keep the physical edits
  // with the ground, even if no resident ever returns.
  if(stripped){
   list.splice(j,1);
   (rec.sediment??=[]).push({x:p.x,z:p.z,bed:p.bed,yaw:p.yaw,length:p.length,soft:p.soft,soil:p.soil});
  }
 }
}
