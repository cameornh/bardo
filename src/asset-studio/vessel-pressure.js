import {settleMotion} from './chamber-load.js';
import {reactingGas} from './combustion-front.js';
import {nucleate,entrained,storedHeat,moveBubbles} from './boiling-bubbles.js';
import {sectionAt,advanceSurface,levelAt,meanHead} from './vessel-surface.js';
import {tags,combust,oxygenShare,vapourTags,sootOpacity} from './gas-combustion.js';
import {AIR_OXYGEN} from './material-air.js';
import {bathFlow} from './bath-flow.js';
import {recordLoad} from './fracture.js';
import {activeMass,conditionLiquid,heat} from './material-reactions.js';
import {waterSaturationK} from './boiling.js';
import {candidates,changed,overlaps,voids} from './vessel-geometry.js';
import {wetFraction,moveWater} from './vessel-water.js';
import {airR,steamR,gasCapacity,chamberFlow} from './chamber-flow.js';
import {chamberShares,restoreLayers} from './chamber-remap.js';
import {exchangeFilm,remapFilms,locateFilms} from './chamber-film.js';

const thermalWall=air=>s=>Math.abs(s.t-air.temperature)>1||s.sparkJ>0;
const displacement=s=>Math.max(0,s.mass*(1-s.lost))/s.material.density;
const fields=['air','steam','other','otherRT','waterRef','otherRef',...tags];

// Isentropic orifice with a discharge coefficient. Limit downstream ratio
// at Mach one. Both air and vapours cross in the upstream mass proportions.
export function discharge(area,up,down,T,R){
 const k=1.34,r=Math.max((2/(k+1))**(k/(k-1)),down/up);
 return .66*area*up*Math.sqrt(Math.max(0,2*k/((k-1)*R*T)*(r**(2/k)-r**((k+1)/k))));
}

class Pocket{
 constructor(g,pa,T){
  this.films=new Map();
  this.swept=0;
  this.bubbles=[];this.nuclei=0;this.voidVolume=0;
  this.g=g;this.ambient=pa;this.T=T;this.members=[];
  this.steam=this.other=this.otherRT=this.waterRef=this.otherRef=0;
  this.fuel=this.chemical=this.onset=this.soot=0;this.oxygen=null;
  this.air=null;this.pressure=pa;
 }
 surfaceAt(point){return levelAt(this,point);}
 boil(...args){nucleate(this,...args);}
 get energy(){return storedHeat(this.bubbles)+this.capacity()*this.T+this.waterRef+this.otherRef;}
 get mass(){return this.air+this.steam+this.other;}
 get gasConstant(){return this.air*airR+this.steam*steamR+this.otherRT;}
 capacity(){return gasCapacity(this.air,this.steam,this.other);}
 update(){
  const volume=this.members.reduce((sum,s)=>sum+displacement(s),0);
  const free=Math.max(.02*this.g.volume,this.g.volume+this.swept-volume);
  this.air??=this.ambient*free/(airR*this.T);
  this.oxygen??=this.air*oxygenShare;
  // The same pressure acts on entrained vapour and the free gas.
  // Only gas above the liquid is available for orifice flow.
  const rt=entrained(this.bubbles);
  this.pressure=(this.gasConstant*this.T+rt)/free;
  const displaced=rt/this.pressure;
  this.V=free-displaced;
  if(this.fill!==volume||this.container!==this.g||displaced!==this.voidVolume){
   if(this.container!==this.g&&this.surface)this.surface.changed=true;
   this.voidVolume=displaced;
   this.container=this.g;this.fill=volume;
   sectionAt(this,volume+displaced);
  }
 }
 resize(previous,budget){
  this.update();
  if(!previous||previous===this.V)return;
  // Integral of P dV for a closed ideal mixture between geometry updates.
  const C=this.capacity(),before=this.T;
  this.T*=Math.pow(previous/this.V,this.gasConstant/C);
  budget.workJ+=C*(before-this.T);
  budget.ambientWorkJ+=this.ambient*(this.V-previous);
  this.update();
  // Another port can sample this compartment in the same step. Move
  // the existing layers now if only the fill changed. A repartition
  // still needs the old fields intact until all recipients are known.
  if(this.flow?.region===this.g)chamberFlow(this);
  if(this.bath?.region===this.g)bathFlow(this);
 }
 // Limit a flash by the saturation pressure reached during the same heat
 // step. Unspent energy stays in the liquid, ready to flash on release.
 flash(s,kg,latent){
  const m=s.material,mass=activeMass(s),wet=m.waterContent>.5;
  const gasR=wet?steamR:8.314*latent/((m.vaporEntropy??88)*m.boilingPoint);
  const C=this.capacity(),cv=wet?1450:900;
  const inventory=this.gasConstant,free=this.V+this.voidVolume,rt=entrained(this.bubbles);
  const initial=wet?waterSaturationK(this.pressure):0;
  let lo=0,hi=kg;
  for(let i=0;i<18;i++){
   const x=.5*(lo+hi);
   const mixT=(C*this.T+x*cv*s.t)/(C+x*cv);
   const pressure=((inventory+x*gasR)*mixT+rt)/(free+x/m.density);
   const extra=wet?waterSaturationK(pressure)-initial:
    s.boilK*8.314/(m.vaporEntropy??88)*Math.log(pressure/this.pressure);
   if(mass*(s.h-m.latentHeat-m.heatCapacity*(s.boilK+extra))>=x*latent)lo=x;
   else hi=x;
  }
  return lo;
 }
 evaporate(s,dt){
  // Below the boiling plateau, transfer stops at the water partial
  // pressure in the cavity. It is independent of outdoor wind and RH.
  if(!s.melt||s.gas||!s.bulkWater||s.t<273.16)return;
  const local=this.flow?.grid.cells.length?this.flow:null;
  const dew=waterSaturationK(local?local.partial(local.nearest(s.position),this):this.steam*steamR*this.T/this.V);
  const kg=Math.min(s.bulkWater,activeMass(s)*.05,Math.max(0,s.t-dew)*s.area*dt*32/2.26e6);
  if(!kg)return;
  const h=s.h;
  s.bulkWater-=kg;s.lost+=kg/s.mass;s.evaporated+=kg;
  heat(s,-kg*2.26e6);
  this.receive(kg,0,airR,s.t,h+2.26e6,s.position);
  conditionLiquid(s,this.pressure);
 }
 receive(water,other,R,T,h,position,material){
  const packet=vapourTags(other,material);
  if(position)chamberFlow(this)?.inject(position,0,water,other,gasCapacity(0,water,other)*T,packet);
  if(packet)for(const name of tags)this[name]+=packet[name]??0;
  const c=1450*water+900*other;
  this.T+=(T-this.T)*c/(this.capacity()+c);
  // Carry the difference between the liquid enthalpy datum (including
  // both phase changes) and the sensible energy of the gas mixture.
  this.waterRef+=water*(h-1450*T);
  this.otherRef+=other*(h-900*T);
  this.steam+=water;this.other+=other;this.otherRT+=other*R;
  this.update();
 }
 // A hot surface can release volatiles even without oxygen. Split
 // them over its exposed gas cells, conserving the source inventory.
 reactionSite(s){
  const flow=chamberFlow(this);
  const patches=new Map();
  for(const w of flow?.walls??[])if(w.s===s)patches.set(w.k,(patches.get(w.k)??0)+w.area);
  if(!patches.size)patches.set(flow?.nearest(s.position),s.area);
  const ports=Array.from(patches,([k,area])=>({k,area}));
  let oxygen=0,gas=0,area=0;
  for(const {k,area:a} of ports){
   if(!a)continue;
   area+=a;
   if(flow){
    oxygen+=flow.oxygen[k];gas+=flow.air[k]+flow.steam[k]+flow.other[k];
   }
  }
  if(!flow){oxygen=this.oxygen;gas=this.mass;}
  return {oxygen,fraction:oxygen/(gas*oxygenShare||1),supply:(kg,glow,used,sensible,water)=>{
   const fuel=vapourTags(kg,s.material),mass=kg+glow;
   const energy=this.capacity()*this.T+sensible;
   if(flow)for(const {k,area:a} of ports){
    const f=a/area;
    flow.energy[k]+=f*sensible;flow.other[k]+=f*mass;flow.steam[k]+=f*water;
    if(fuel)for(const tag of tags)flow[tag][k]+=f*(fuel[tag]??0);
    if(oxygen)flow.oxygen[k]*=1-used/oxygen;
   }
   this.other+=mass;this.otherRT+=mass*airR;this.steam+=water;
   this.waterRef+=water*2.26e6;
   this.oxygen=Math.max(0,this.oxygen-used);
   if(fuel)for(const tag of tags)this[tag]+=fuel[tag]??0;
   this.T=energy/this.capacity();this.update();
  }};
 }
 exchange(dt,budget,gravity){
  if(!this.bubbles.length&&!this.flow&&!this.steam&&!this.films.size&&!this.other&&!this.g.ports.length&&!this.loose?.length&&
     this.members.every(s=>Math.abs(s.t-this.T)<1e-9)&&
     this.g.faces.every(f=>!(f.sites??f.record.field?.sites)?.some(s=>Math.abs(s.t-this.T)>1e-9)))return;
  const flow=chamberFlow(this),bath=bathFlow(this);
  const received=bath?.advance(this,dt,gravity,flow)??0;
  let sensible=this.capacity()*this.T+received;
  budget.heatJ+=received;
  const exchange=(s,area,h,k)=>{
   if(!s)return;
   const C=flow?flow.capacity(k):this.capacity(),T=(flow?flow.energy[k]:sensible)/C;
   const joules=(s.t-T)*Math.min(C,activeMass(s)*s.material.heatCapacity)*(-Math.expm1(-dt*h*area/C));
   if(flow)flow.energy[k]+=joules;
   sensible+=joules;heat(s,-joules);budget.heatJ+=joules;
  };
  if(!bath||!flow)for(const s of this.members)exchange(s,s.area,65,flow?.nearest(s.position));
  locateFilms(this,flow);
  const wall=(s,area,k,patch)=>{
   // Linearise net radiation around the two face temperatures.
   // Only the soot optical depth of the adjoining gas emits here.
   let h=8;
   if(flow?.soot[k]){
    const T=flow.temperature(k);
    h+=5.67e-8*s.material.emissivity*sootOpacity(flow.soot[k],flow.grid.h)*(T+s.t)*(T*T+s.t*s.t);
   }
   exchange(s,area,h,k);
   if(this.steam>0||this.films.size)sensible-=exchangeFilm(this,s,patch,area,dt,flow,k,sensible,budget);
  };
  if(flow){
   for(const w of flow.walls)wall(w.s,w.area,w.k,w);
  }else for(const f of this.g.faces){
   const sites=f.sites??f.record.field?.sites;
   if(sites?.length)wall(sites.reduce((a,b)=>a.position.distanceToSquared(f.point)<b.position.distanceToSquared(f.point)?a:b),f.area,undefined,f);
  }
  // Loose heat sites displace no resolved gas cells, so no collider
  // face above could exchange with them. Sample the gas at their centre.
  for(const s of this.loose??[])if(s.position.y>this.surfaceAt(s.position)&&this.g.grid.at(s.position)===this.g)
   wall(s,s.area,flow?.nearest(s.position),s);
  this.T=sensible/this.capacity();
  combust(this,reactingGas(this,flow),dt,budget);
  flow?.front?.gather();
  this.update();
  flow?.advance(this,dt,gravity);
 }
 load(dt,gravity,pressure){
  const density=this.fill?this.members.reduce((m,s)=>m+s.mass*(1-s.lost),0)/this.fill:0;
  for(const {record,normal,area,point,panels} of this.g.faces){
   let wet=0;
   if(density)for(const f of panels)wet+=f.area*meanHead(this,f);
   const gauge=(pressure??this.pressure)-this.ambient+density*gravity*wet/area;
   if(Math.abs(gauge)<.01)continue;
   const force=normal.clone().multiplyScalar(gauge*area);
   recordLoad(record,force,point);
   if(!record.body.isDynamic())continue;
   // Standalone steps have no persistent force accumulator to clear.
   if(pressure==null)record.body.applyImpulseAtPoint(force.multiplyScalar(dt),point,true);
   else{
    this.loaded=pressure;
    record.body.addForceAtPoint(force,point,true);
   }
  }
 }
}

function exhaust(sim,liquids,p,packet,dt,port,budget,enthalpy){
 const {steam:water,other}=packet;
 const point=port?.far??p.g.outlet??p.g.center,air=sim.materialWorld.air;
 budget.exhaustOxygenKg+=packet.oxygen;budget.exhaustFuelJ+=packet.chemical;
 budget.exhaustJ+=enthalpy;budget.exhaustAirKg+=packet.air;
 // Outdoor cells store sensible excess over the ambient reservoir.
 const cell=air.at(point);
 if(cell){
  cell.water+=water;cell.smoke+=packet.soot;cell.vapour+=other-packet.soot;
  cell.oxygenUsed+=Math.max(0,packet.air*oxygenShare-packet.oxygen);
  cell.heat+=gasCapacity(packet.air,water,other)*(packet.T-air.temperature);
 }
 if(!(water+other>0))return;
 liquids.exhaustKg+=water+other;
 if(liquids.emissions.length>=128||water+other<=1e-10)return;
 const last=p.plume;
 if(last&&liquids.time-last.time<.08){last.rate+=(water+other)/.08;return;}
 p.plume={time:liquids.time,position:point.clone(),y:point.y,rate:(water+other)/Math.max(.08,dt),
  radius:Math.max(.012,Math.sqrt((port?.area??p.g.leak)/Math.PI)),jet:port?.normal??p.g.jet,wet:water>=other};
 liquids.emissions.push(p.plume);
}

// Move a single parcel of upstream composition. Its enthalpy includes
// flow work, so expansion cools the donor and compression heats the receiver.
function gasFlow(sim,liquids,port,area,dt,budget,backPressure=0){
 const a=port.source.pocket,b=port.destination?.pocket;
 const delta=a.pressure-(b?.pressure??a.ambient);
 if(Math.abs(delta)<1e-6||!area)return;
 const src=delta>0?a:b,dst=delta>0?b:a;
 const up=src?.pressure??a.ambient,down=(dst?.pressure??a.ambient)+backPressure;
 if(up<=down)return;
 const flow=src?.flow?.grid.cells.length?src.flow:null;
 const k=flow?.nearest(delta>0?port.point:port.far);
 const local=flow?flow.air[k]+flow.steam[k]+flow.other[k]:0;
 const otherR=src?.other?src.otherRT/src.other:0;
 const localR=local?(flow.air[k]*airR+flow.steam[k]*steamR+flow.other[k]*otherR)/local:airR;
 const localT=local?flow.temperature(k):sim.materialWorld.air.temperature;
 const T=local?localT:src?.T??localT,R=local?localR:src?src.gasConstant/src.mass:airR;
 let kg=dt*discharge(area,up,down,T,R);
 if(port.resistance){
  const density=up/(R*T);
  kg=Math.min(kg,dt*area*density*(up-down)/(1.81e-5*port.resistance));
 }
 // Draw from the mouth of the port first. If more than half a
 // control volume would leave in one step, entrain the balance from
 // the remaining mixture. Include flow work in the pressure limiter.
 let f,l,C,B,E,H;
 function difference(m){
  if(src){
   const first=Math.min(m,local*.5);
   f=(m-first)/(src.mass-first);l=local?first/local*(1-f):0;
   C=src.capacity()*f+(l?flow.capacity(k)*l:0);
   B=src.gasConstant*f+local*localR*l;
   E=src.capacity()*src.T*f+(l?flow.energy[k]*l:0);
   H=E+src.gasConstant*src.T*f+local*localR*localT*l;
  }else{
   C=718*m;B=airR*m;E=C*T;H=(C+B)*T;
  }
  const from=src?(src.gasConstant-B)*(src.capacity()*src.T-H)/((src.capacity()-C)*src.V):up;
  const to=dst?(dst.gasConstant+B)*(dst.capacity()*dst.T+H)/((dst.capacity()+C)*dst.V)+backPressure:down;
  return from-to;
 }
 if(src)kg=Math.min(kg,.99*src.mass);
 if(difference(kg)<0){
  let lo=0;
  for(let i=0;i<30;i++){
   const mid=(lo+kg)/2;
   if(difference(mid)>0)lo=mid;else kg=mid;
  }
  kg=lo;difference(kg);
 }
 if(!kg)return;
 const air=src?src.air*f+(l?flow.air[k]*l:0):kg;
 const steam=src?src.steam*f+(l?flow.steam[k]*l:0):0;
 const other=src?src.other*f+(l?flow.other[k]*l:0):0;
 const waterRef=src?.steam?src.waterRef*steam/src.steam:0,otherRef=src?.other?src.otherRef*other/src.other:0;
 const packet={air,steam,other,otherRT:other*otherR,waterRef,otherRef,T:E/C};
 if(src){
  for(const name of tags)packet[name]=src[name]*f+(l?flow[name][k]*l:0);
 }else{
  const airField=sim.materialWorld.air;
  const cell=airField.at(port.far,false);
  const O2=Math.max(0,AIR_OXYGEN-(cell?.oxygenUsed??0));
  for(const name of tags)packet[name]=0;
  packet.oxygen=kg*oxygenShare*O2/AIR_OXYGEN;
  if(cell)cell.oxygenUsed=Math.max(0,cell.oxygenUsed-(kg*oxygenShare-packet.oxygen));
  budget.intakeOxygenKg+=packet.oxygen;
 }
 if(dst){
  const energy=dst.capacity()*dst.T+H;
  if(!src){budget.intakeAirKg+=kg;budget.intakeJ+=H;}
  if(dst.flow?.grid.cells.length)dst.flow.inject(delta>0?port.far:port.point,air,steam,other,E,packet);
  for(const name of fields)dst[name]+=packet[name];
  dst.T=energy/dst.capacity();dst.update();dst.flow?.sync(dst);
 }else exhaust(sim,liquids,src,packet,dt,port,budget,H+waterRef+otherRef);
 if(src){
  const energy=src.capacity()*src.T-H;
  if(l)for(const q of flow.transport.fields)q[k]*=1-l/(1-f);
  for(const name of fields)src[name]-=packet[name];
  src.T=energy/src.capacity();src.update();flow?.sync(src);
 }
}

export class VesselPressure{
 pockets=new Set();
 grids=[];
 budget={combustionJ:0,reactedKg:0,sootChemicalJ:0,consumedOxygenKg:0,intakeOxygenKg:0,exhaustOxygenKg:0,exhaustFuelJ:0,
  workJ:0,ambientWorkJ:0,boundaryJ:0,heatJ:0,condensedKg:0,exhaustJ:0,exhaustAirKg:0,intakeJ:0,intakeAirKg:0,
  condensationJ:0,reevaporationJ:0,reevaporatedKg:0,
  liquidInKg:0,liquidOutKg:0,liquidInJ:0,liquidOutJ:0};
 at(point){
  for(const grid of this.grids){
   const p=grid.at(point)?.pocket;
   if(p)return p;
  }
 }
 // Resolve membership atomically. Adding a second copy of the batch
 // before releasing the first would artificially compress the gas.
 transfer(sim,liquids,sites){
  const affected=new Set();
  for(const s of sites){
   const old=s.pocket,present=s.mass*(1-s.lost)>1e-12;
   const next=present?this.at(s.position):null;
   if(old&&old!==next){
    const i=old.members.indexOf(s);
    if(i>=0)old.members.splice(i,1);
    affected.add(old);
   }
   s.pocket=next;
   if(next){
    if(next!==old)next.members.push(s);
    affected.add(next);
   }else if(present)liquids.condition(sim,s);
  }
  for(const p of affected){
   p.resize(p.V,this.budget);
   for(const s of p.members)conditionLiquid(s,p.pressure);
  }
 }
 // Cache both successes and misses. A cold finite parcel can still
 // displace air. Only heat ticks search for newly inserted obstacles.
 discover(sim,liquids,baths,sources){
  const grids=[],seen=new Set(),old=this.grids,survey=new Map();
  if(!liquids.vessels?.size)return grids;
  // Pressure runs before the rigid step. An edited wall can already
  // have a new body pose while its colliders still have the old one.
  // Never cache old planes under the new pose.
  sim.world.propagateModifiedBodyPositionsToColliders();
  const visit=point=>{
   if(grids.some(g=>g.at(point)))return;
   const entries=candidates(sim,liquids.vessels,point,survey);
   if(!entries.length)return;
   // Adding a fixed divider to a moving assembly can change the preferred
   // wall, and even cover the old centroid. Keep the material frame while
   // that collider survives, independently of the new partition.
   const previous=old.find(g=>entries.some(e=>e.c===g.anchor));
   if(previous){
    const i=entries.findIndex(e=>e.c===previous.anchor);
    if(i>0)entries.unshift(...entries.splice(i,1));
   }
   const key=entries.map(e=>e.c.handle).join('/');
   if(seen.has(key))return;
   seen.add(key);
   const cached=old.find(g=>g.key===key);
   const grid=cached&&!changed(cached)?cached:voids(sim,entries,cached,true);
   if(grid){grid.key=key;grids.push(grid);}
  };
  for(const p of this.pockets)visit(p.g.center);
  for(const s of baths)if(!s.residue)visit(s.position);
  for(const s of sources)visit(s.position);
  // A hot (or chilled) wall can drive a dry cavity without a liquid seed.
  const thermal=thermalWall(sim.materialWorld.air);
  for(const {body,field} of liquids.vessels.values()){
   if(!field||!body.isValid()||grids.some(g=>g.bodies.has(body)))continue;
   const site=field.sites.find(thermal);
   if(site)visit(site.position);
  }
  const pools=(sim.pondSea??sim.sea)?.pools;
  if(pools?.cells?.size)for(const {body} of liquids.vessels.values()){
   if(!body.isValid()||grids.some(g=>g.bodies.has(body)))continue;
   const p=body.translation(),c=pools.get(p.x,p.z);
   if(c?.d>0&&Math.abs(p.y-c.surface)<1.6)visit(p);
  }
  return grids;
 }
 rebuild(sim,liquids,baths,sources=[]){
  const grids=this.discover(sim,liquids,baths,sources);
  this.surfaces=new Map();
  const air=sim.materialWorld.air,thermal=thermalWall(air);
  const active=new Set(),incoming=new Map(),members=new Map();
  const prior=this.pockets,entrainedByRegion=new Map(),wet=[];
  for(const p of prior){
   settleMotion(p,this.budget);
   const previousMembers=p.members;
   for(const s of previousMembers)s.pocket=null;
   p.members=[];
   const g=p.g;
   const next=grids.find(grid=>grid===g.grid)??grids.find(grid=>grid.anchor.handle===g.grid.anchor.handle)
    ??grids.find(grid=>grid.at(g.center))
    ??grids.find(grid=>[...g.grid.bodies.keys()].some(b=>grid.bodies.has(b)));
   const parts=next===g.grid?new Map([[g,g.volume]]):next?overlaps(g,next):new Map();
   if(p.films.size){
    wet.push({g,films:p.films});
    p.films=new Map();
   }
   if(!parts.size){
    for(const b of p.bubbles.splice(0))p.receive(b.water,b.other,b.R,b.T,b.h,undefined,b.material);
    const open=g.faces.find(f=>f.record.body.isValid()&&f.record.body.isDynamic());
    if(open){g.outlet=open.point;g.jet=open.normal;}
    exhaust(sim,liquids,p,p,.125,null,this.budget,p.energy);
    continue;
   }
   // A partition redirects each intact bubble exactly once, by its
   // position, independently of the partition of the free gas.
   for(const b of p.bubbles){
    if(next.anchor.handle!==g.grid.anchor.handle)b.local=next.local(g.grid.world(b.local));
    const region=next.at(next.world(b.local.clone()));
    const target=parts.has(region)?region:parts.keys().next().value;
    if(!entrainedByRegion.has(target))entrainedByRegion.set(target,[]);
    entrainedByRegion.get(target).push(b);
   }
   if(parts.size>1){
    // A divider traps a share of the free gas on either side. Liquid
    // displacement follows its parcels, so it cannot also count as air.
    const occupied=new Map();
    for(const s of previousMembers){
     const other=next.at(s.position);
     occupied.set(other,(occupied.get(other)??0)+displacement(s));
    }
    for(const [target,v] of parts)parts.set(target,Math.max(.02*v,v-(occupied.get(target)??0)));
   }
   for(const share of chamberShares(p,parts)){
    const {target}=share;
    active.add(target);
    if(!incoming.has(target))incoming.set(target,[]);
    incoming.get(target).push(share);
   }
  }
  // A quiet chamber can join a hot one before it ever needed a flow
  // grid. Give its uniform gas the old chamber's spatial extent too.
  for(const shares of incoming.values())if(shares.length>1){
   for(const share of shares)share.flow??=chamberFlow(share.p);
  }
  for(const s of baths){
   if(s.residue||s.mass*(1-s.lost)<=1e-12)continue;
   for(const grid of grids){
    const g=grid.at(s.position);
    if(!g)continue;
    active.add(g);
    if(!members.has(g))members.set(g,[]);
    members.get(g).push(s);
    break;
   }
  }
  for(const s of sources)for(const grid of grids){
   const g=grid.at(s.position);
   if(g)active.add(g);
  }
  // Include initially dry chambers reachable in either direction.
  const adjacent=new Map();
  for(const grid of grids)for(const g of grid.regions)if(g){
   g.pocket=null;
   if(g.faces.some(f=>(f.sites??f.record.field?.sites)?.some(thermal)))active.add(g);
   const sea=sim.pondSea??sim.sea;
   for(const port of g.ports)if(!port.destination){
    const {x,y,z}=port.far;
    if(sea?.pools?.get?.(x,z)?.d>0&&sea.height(x,z)>y-port.rise*.5)active.add(g);
   }else{
    for(const [a,b] of [[g,port.destination],[port.destination,g]]){
     if(!adjacent.has(a))adjacent.set(a,[]);
     adjacent.get(a).push(b);
    }
   }
  }
  for(const g of active)for(const neighbour of adjacent.get(g)??[])active.add(neighbour);
  this.grids=grids;this.pockets=new Set();
  for(const g of active){
   const sites=members.get(g)??[],contributions=incoming.get(g)??[];
   const ambient=liquids.pressure(sim,{position:g.center},true);
   const p=contributions.find(c=>!this.pockets.has(c.p))?.p??new Pocket(g,ambient,air.temperature);
   this.pockets.add(p);
   if(p.g!==g)p.swept=0;
   p.bubbles=entrainedByRegion.get(g)??[];
   p.g=g;g.pocket=p;p.ambient=ambient;p.members=sites;p.loose=[];
   for(const s of sites)s.pocket=p;
   let previous=0;
   if(contributions.length){
    for(const k of fields)p[k]=0;
    let sensible=0;
    for(const {state} of contributions){
     for(const k of fields)p[k]+=state[k];
     previous+=state.V;sensible+=state.energy;
    }
    p.T=sensible/p.capacity();
   }
   p.resize(previous,this.budget);
   restoreLayers(p,contributions);
   for(const f of g.faces)for(const s of f.sites??f.record.field?.sites??[]){
    if(g.grid.exteriorSites.has(s))continue;
    const hit=this.surfaces.get(s);
    if(!hit||f.area>hit.area)this.surfaces.set(s,{p,area:f.area});
   }
  }
  if(this.pockets.size)for(const s of this.loose??[]){
   if(!s.pocket&&s.area>0)this.at(s.position)?.loose.push(s);
  }
  if(wet.length)remapFilms(this,wet);
 }
 advance(sim,liquids,dt,integrate){
  if(!this.pockets.size)return;
  const sites=[];
  for(const p of this.pockets){
   settleMotion(p,this.budget);
   for(const s of p.members){
    if(s.drop)s.position.copy(s.drop);
    sites.push(s);
   }
  }
  if(this.grids.some(changed)){
   this.rebuild(sim,liquids,sites);
   for(const s of sites)liquids.condition(sim,s);
  }else if(sites.some(s=>this.at(s.position)!==s.pocket))this.transfer(sim,liquids,sites);
  const gravity=Math.abs(sim.world.gravity?.y??9.81);
  for(const p of this.pockets){
   p.gravity=gravity;
   advanceSurface(p,dt,gravity);
   moveBubbles(p,dt,gravity);
   p.exchange(dt,this.budget,gravity);
  }
  for(const p of this.pockets)for(const port of p.g.ports){
   const {wet,exposed,backPressure}=wetFraction(port,sim,gravity);
   if(wet>0)moveWater(sim,liquids,port,wet,dt,gravity,this.budget);
   if(wet<1)gasFlow(sim,liquids,port,port.area*(1-wet),dt,this.budget);
   // Gas on the dry side can displace a flooded outlet once pressure
   // overcomes its water head. There is no open gas path below that.
   if(exposed>0)gasFlow(sim,liquids,port,port.area*exposed,dt,this.budget,backPressure);
  }
  const loads=integrate?.(this.pockets,dt,sim.world.gravity);
  for(const p of this.pockets){
   p.load(dt,gravity,loads?.get(p)?.pressure);
   for(const s of p.members)if(s.pressurePa!==p.pressure)conditionLiquid(s,p.pressure);
  }
 }
 chamber(s){
  if(!this.pockets.size)return;
  return s.record&&s.mark==null?this.surfaces.get(s)?.p:this.at(s.position);
 }
 connect(sim,liquids,baths,nodes=[]){
  const sea=sim.pondSea??sim.sea;
  this.loose=liquids.vessels?.size?nodes.filter(s=>(!s.record||s.mark!=null)&&!s.boilK):[];
  const sources=this.loose.filter(thermalWall(sim.materialWorld.air));
  this.rebuild(sim,liquids,baths,sources);
  if(sea)sea.cavities=this.pockets.size?this:null;
 }
}
