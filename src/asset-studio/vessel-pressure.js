import {recordLoad} from './fracture.js';
import {activeMass,conditionLiquid,heat} from './material-reactions.js';
import {waterSaturationK} from './boiling.js';
import {candidates,changed,overlaps,voids,waterline} from './vessel-geometry.js';
import {wetFraction,moveWater} from './vessel-water.js';

const airR=287.05,steamR=461.5;
const displacement=s=>Math.max(0,s.mass*(1-s.lost))/s.material.density;
const fields=['air','steam','other','otherRT','waterRef','otherRef'];

// Isentropic orifice with a discharge coefficient. Limit downstream ratio
// at Mach one. Both air and vapours cross in the upstream mass proportions.
export function discharge(area,up,down,T,R){
 const k=1.34,r=Math.max((2/(k+1))**(k/(k-1)),down/up);
 return .66*area*up*Math.sqrt(Math.max(0,2*k/((k-1)*R*T)*(r**(2/k)-r**((k+1)/k))));
}

class Pocket{
 constructor(g,pa,T){
  this.g=g;this.ambient=pa;this.T=T;this.members=[];
  this.steam=this.other=this.otherRT=this.waterRef=this.otherRef=0;
  this.air=null;this.pressure=pa;
 }
 get energy(){return this.capacity()*this.T+this.waterRef+this.otherRef;}
 get mass(){return this.air+this.steam+this.other;}
 get gasConstant(){return this.air*airR+this.steam*steamR+this.otherRT;}
 capacity(){return 718*this.air+1450*this.steam+900*this.other;}
 update(){
  const volume=this.members.reduce((sum,s)=>sum+displacement(s),0);
  this.V=Math.max(.02*this.g.volume,this.g.volume-volume);
  this.air??=this.ambient*this.V/(airR*this.T);
  this.pressure=this.gasConstant*this.T/this.V;
  if(this.fill!==volume||this.container!==this.g){
   this.container=this.g;this.fill=volume;
   this.level=waterline(this.g,volume);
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
  this.pressure=this.gasConstant*this.T/this.V;
 }
 // Limit a flash by the saturation pressure reached during the same heat
 // step. Unspent energy stays in the liquid, ready to flash on release.
 flash(s,kg,latent){
  const m=s.material,mass=activeMass(s),wet=m.waterContent>.5;
  const gasR=wet?steamR:8.314*latent/((m.vaporEntropy??88)*m.boilingPoint);
  const C=this.capacity(),cv=wet?1450:900;
  const inventory=this.pressure*this.V/this.T;
  const initial=wet?waterSaturationK(this.pressure):0;
  let lo=0,hi=kg;
  for(let i=0;i<18;i++){
   const x=.5*(lo+hi);
   const mixT=(C*this.T+x*cv*s.t)/(C+x*cv);
   const pressure=(inventory+x*gasR)*mixT/(this.V+x/m.density);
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
  const dew=waterSaturationK(this.steam*steamR*this.T/this.V);
  const kg=Math.min(s.bulkWater,activeMass(s)*.05,Math.max(0,s.t-dew)*s.area*dt*32/2.26e6);
  if(!kg)return;
  const h=s.h;
  s.bulkWater-=kg;s.lost+=kg/s.mass;s.evaporated+=kg;
  heat(s,-kg*2.26e6);
  this.receive(kg,0,airR,s.t,h+2.26e6);
  conditionLiquid(s,this.pressure);
 }
 receive(water,other,R,T,h){
  const c=1450*water+900*other;
  this.T+=(T-this.T)*c/(this.capacity()+c);
  // Carry the difference between the liquid enthalpy datum (including
  // both phase changes) and the sensible energy of the gas mixture.
  this.waterRef+=water*(h-1450*T);
  this.otherRef+=other*(h-900*T);
  this.steam+=water;this.other+=other;this.otherRT+=other*R;
  this.update();
 }
 exchange(dt,budget){
  const exchange=(s,area,h)=>{
   if(!s)return;
   const C=this.capacity();
   const joules=(s.t-this.T)*Math.min(C,activeMass(s)*s.material.heatCapacity)*(-Math.expm1(-dt*h*area/C));
   this.T+=joules/C;heat(s,-joules);budget.heatJ+=joules;
  };
  for(const s of this.members)exchange(s,s.area,65);
  for(const f of this.g.faces){
   const sites=f.sites??f.record.field?.sites;
   if(!sites?.length)continue;
   const s=sites.reduce((a,b)=>a.position.distanceToSquared(f.point)<b.position.distanceToSquared(f.point)?a:b);
   exchange(s,f.area,8);
   if(this.steam>0){
    const dew=waterSaturationK(this.steam*steamR*this.T/this.V);
    const kg=Math.min(this.steam,Math.max(0,dew-s.t)*90*f.area*dt/2.26e6);
    if(!kg)continue;
    const ref=this.waterRef*kg/this.steam,joules=ref+kg*1450*this.T;
    this.steam-=kg;this.waterRef-=ref;
    s.water+=kg;heat(s,joules);budget.heatJ-=joules;budget.condensedKg+=kg;
   }
  }
  this.update();
 }
 load(dt,gravity){
  const density=this.fill?this.members.reduce((m,s)=>m+s.mass*(1-s.lost),0)/this.fill:0;
  for(const {record,normal,area,point} of this.g.faces){
   const gauge=this.pressure-this.ambient+density*gravity*Math.max(0,this.level-point.y);
   if(Math.abs(gauge)<.01)continue;
   const force=normal.clone().multiplyScalar(gauge*area);
   recordLoad(record,force,point);
   if(record.body.isDynamic())record.body.applyImpulseAtPoint(force.multiplyScalar(dt),point,true);
  }
 }
}

function exhaust(sim,liquids,p,fraction,dt,port,budget,enthalpy){
 const water=p.steam*fraction,other=p.other*fraction;
 const point=port?.far??p.g.outlet??p.g.center,air=sim.materialWorld.air;
 budget.exhaustJ+=enthalpy;budget.exhaustAirKg+=p.air*fraction;
 // Outdoor cells store sensible excess over the ambient reservoir.
 const cell=air.at(point);
 if(cell){
  cell.water+=water;cell.vapour+=other;
  cell.heat+=fraction*p.capacity()*(p.T-air.temperature);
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
 const T=src?.T??sim.materialWorld.air.temperature;
 const up=src?.pressure??a.ambient,down=(dst?.pressure??a.ambient)+backPressure;
 if(up<=down)return;
 const R=src?src.gasConstant/src.mass:airR,cv=src?src.capacity()/src.mass:718;
 let kg=dt*discharge(area,up,down,T,R);
 if(port.resistance){
  const density=up/(R*T);
  kg=Math.min(kg,dt*area*density*(up-down)/(1.81e-5*port.resistance));
 }
 // Limit a finite step at pressure equalization, including the change in
 // each mixture's heat capacity. Do not overshoot in a very small cavity.
 const h=(cv+R)*T;
 function difference(m){
  const from=src?(src.gasConstant-m*R)*(src.capacity()*T-m*h)/((src.capacity()-m*cv)*src.V):up;
  const to=dst?(dst.gasConstant+m*R)*(dst.capacity()*dst.T+m*h)/((dst.capacity()+m*cv)*dst.V)+backPressure:down;
  return from-to;
 }
 if(src)kg=Math.min(kg,src.capacity()*T/h);
 if(difference(kg)<0){
  let lo=0;
  for(let i=0;i<30;i++){
   const mid=(lo+kg)/2;
   if(difference(mid)>0)lo=mid;else kg=mid;
  }
  kg=lo;
 }
 if(!kg)return;
 const f=src?kg/src.mass:0;
 if(dst){
  const energy=dst.capacity()*dst.T+kg*h;
  if(src)for(const k of fields)dst[k]+=src[k]*f;
  else{dst.air+=kg;budget.intakeAirKg+=kg;budget.intakeJ+=kg*h;}
  dst.T=energy/dst.capacity();dst.update();
 }else exhaust(sim,liquids,src,f,dt,port,budget,kg*h+f*(src.waterRef+src.otherRef));
 if(src){
  const energy=src.capacity()*T-kg*h;
  for(const k of fields)src[k]*=1-f;
  src.T=energy/src.capacity();src.update();
 }
}

export class VesselPressure{
 pockets=new Set();
 grids=[];
 budget={workJ:0,ambientWorkJ:0,heatJ:0,condensedKg:0,exhaustJ:0,exhaustAirKg:0,intakeJ:0,intakeAirKg:0,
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
 discover(sim,liquids,baths){
  const grids=[],seen=new Set(),old=this.grids;
  if(!liquids.vessels?.size)return grids;
  const visit=point=>{
   if(grids.some(g=>g.at(point)))return;
   const entries=candidates(sim,liquids.vessels,point);
   if(!entries.length)return;
   const key=entries.map(e=>e.c.handle).join('/');
   if(seen.has(key))return;
   seen.add(key);
   const cached=old.find(g=>g.key===key);
   const grid=cached&&!changed(cached)?cached:voids(sim,entries,cached);
   if(grid){grid.key=key;grids.push(grid);}
  };
  for(const p of this.pockets)visit(p.g.center);
  for(const s of baths)if(!s.residue)visit(s.position);
  const pools=(sim.pondSea??sim.sea)?.pools;
  if(pools?.cells?.size)for(const {body} of liquids.vessels.values()){
   if(!body.isValid()||grids.some(g=>g.bodies.has(body)))continue;
   const p=body.translation(),c=pools.get(p.x,p.z);
   if(c?.d>0&&Math.abs(p.y-c.surface)<1.6)visit(p);
  }
  return grids;
 }
 rebuild(sim,liquids,baths){
  const grids=this.discover(sim,liquids,baths);
  const air=sim.materialWorld.air;
  const active=new Set(),incoming=new Map(),members=new Map();
  const prior=this.pockets;
  for(const p of prior){
   const previousMembers=p.members;
   for(const s of previousMembers)s.pocket=null;
   p.members=[];
   const g=p.g;
   const next=grids.find(grid=>grid===g.grid)??grids.find(grid=>grid.anchor.handle===g.grid.anchor.handle)
    ??grids.find(grid=>grid.at(g.center));
   const parts=next===g.grid?new Map([[g,g.volume]]):next?overlaps(g,next):new Map();
   if(!parts.size){
    const open=g.faces.find(f=>f.record.body.isValid()&&f.record.body.isDynamic());
    if(open){g.outlet=open.point;g.jet=open.normal;}
    exhaust(sim,liquids,p,1,.125,null,this.budget,p.energy);
    continue;
   }
   // Snapshot before reusing objects. Splitting a moving volume must
   // neither inject another atmosphere nor duplicate any vapour.
   const state={V:p.V,sensible:p.T*p.capacity()};
   for(const k of fields)state[k]=p[k];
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
   const total=[...parts.values()].reduce((a,b)=>a+b,0);
   for(const [target,dv] of parts){
    active.add(target);
    if(!incoming.has(target))incoming.set(target,[]);
    incoming.get(target).push({p,state,f:dv/total});
   }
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
  // Include initially dry chambers reachable in either direction.
  const adjacent=new Map();
  for(const grid of grids)for(const g of grid.regions)if(g){
   g.pocket=null;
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
   p.g=g;g.pocket=p;p.ambient=ambient;p.members=sites;
   for(const s of sites)s.pocket=p;
   let previous=0;
   if(contributions.length){
    for(const k of fields)p[k]=0;
    let sensible=0;
    for(const {state,f} of contributions){
     for(const k of fields)p[k]+=state[k]*f;
     previous+=state.V*f;sensible+=state.sensible*f;
    }
    p.T=sensible/p.capacity();
   }
   p.resize(previous,this.budget);
  }
 }
 advance(sim,liquids,dt){
  if(!this.pockets.size)return;
  const sites=[];
  for(const p of this.pockets)for(const s of p.members){
   if(s.drop)s.position.copy(s.drop);
   sites.push(s);
  }
  if(this.grids.some(changed)){
   this.rebuild(sim,liquids,sites);
   for(const s of sites)liquids.condition(sim,s);
  }else if(sites.some(s=>this.at(s.position)!==s.pocket))this.transfer(sim,liquids,sites);
  const gravity=Math.abs(sim.world.gravity?.y??9.81);
  for(const p of this.pockets)p.exchange(dt,this.budget);
  for(const p of this.pockets)for(const port of p.g.ports){
   const {wet,exposed,backPressure}=wetFraction(port,sim,gravity);
   if(wet>0)moveWater(sim,liquids,port,wet,dt,gravity,this.budget);
   if(wet<1)gasFlow(sim,liquids,port,port.area*(1-wet),dt,this.budget);
   // Gas on the dry side can displace a flooded outlet once pressure
   // overcomes its water head. There is no open gas path below that.
   if(exposed>0)gasFlow(sim,liquids,port,port.area*exposed,dt,this.budget,backPressure);
  }
  for(const p of this.pockets){
   p.load(dt,gravity);
   for(const s of p.members)if(s.pressurePa!==p.pressure)conditionLiquid(s,p.pressure);
  }
 }
 connect(sim,liquids,baths){
  const sea=sim.pondSea??sim.sea;
  this.rebuild(sim,liquids,baths);
  if(sea)sea.cavities=this.pockets.size?this:null;
 }
}
