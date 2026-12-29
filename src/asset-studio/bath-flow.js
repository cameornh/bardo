import {ChamberDomain,sameDomain} from './chamber-flow.js';
import {GasTransport} from './gas-transport.js';
import {activeMass,heat} from './material-reactions.js';

// A single miscible Boussinesq bath. The parcels own the enthalpy and
// phase changes. The grid retains spatial temperature deviations inside
// their represented volume, including when one parcel represents a pool.
const capacity=s=>activeMass(s)*s.material.heatCapacity;
class BathFlow extends ChamberDomain{
 allocate(grid,field){
  this.transport=new GasTransport(grid,[this.energy]);
  this.transport.diffusivity=0;
  this.temperatureK=field();
 }
 initialize(p,occupied,swept){
  this.groups=null;this.contacts=null;
  if(!occupied)this.temperatureK.fill(0);
  if(!occupied||swept)this.restoreTemperature(p);
 }
 temperature(k){return this.temperatureK[k];}
 // Apportion the grid's heat capacity by proximity, splitting the last
 // cell of each share. This makes even a small parcel a finite reservoir.
 partition(p,C){
  const {cells}=this.grid;
  const c=C/cells.length,left=new Float64Array(this.energy.length);
  for(const k of cells)left[k]=c;
  const groups=this.groups=[];
  // Fill the least extensive sources first. The largest takes the rest.
  const members=[...p.members].sort((a,b)=>capacity(a)-capacity(b));
  for(const s of members){
   const x=p.g.grid.local(s.position),indices=[],weights=[];
   const order=cells.filter(k=>left[k]>0);
   if(s!==members.at(-1))order.sort((a,b)=>this.centres[a].distanceToSquared(x)-this.centres[b].distanceToSquared(x));
   let remaining=capacity(s);
   for(const k of order){
    const share=Math.min(left[k],remaining);
    weights.push(share);indices.push(k);
    left[k]-=share;remaining-=share;
    if(remaining<=0)break;
   }
   groups.push({s,x,indices,weights,C:capacity(s)});
  }
  this.members=p.members.slice();
 }
 // Couple only the actual interface to the headspace. Both grids
 // share cell centres. A tilted staircase contributes projected area.
 interface(gas){
  if(this.contacts?.gas===gas&&this.contacts.level===gas.level)return this.contacts;
  const faces=[];
  for(const k of this.grid.cells)for(let a=0;a<3;a++){
   const axis=this.region.grid.axes[a];
   const y=axis.y-this.sx*axis.x-this.sz*axis.z,j=k+Math.sign(y)*this.grid.stride[a];
   if(y&&gas.grid.fluid[j])faces.push({k,j,area:Math.abs(y)*this.grid.h**2});
  }
  return this.contacts={gas,level:gas.level,faces};
 }
 // A remapped bath may be sampled before the next heat exchange.
 // Project its temperature deviations onto the receiving parcels now.
 restoreTemperature(p){
  let C=0,sum=0;
  for(const s of p.members){
   const c=capacity(s);
   C+=c;sum+=c*s.t;
  }
  if(!C)return;
  const mean=sum/C,cell=C/this.grid.cells.length;
  this.recenter(p,C,mean);
  for(const j of this.grid.cells)this.temperatureK[j]=mean+this.energy[j]/cell;
 }
 recenter(p,C,mean){
  const {grid,temperatureK:T,energy:E}=this;
  if(!this.groups||this.members.length!==p.members.length||p.members.some((s,i)=>s!==this.members[i])||
   this.groups.some(b=>Math.abs(b.C-capacity(b.s))>1e-6*b.C||
    b.x.distanceToSquared(p.g.grid.local(b.s.position))>.25*grid.h**2))this.partition(p,C);
  // Recenter each parcel on its actual temperature after heat graph
  // contacts, evaporation, freezing and movement through ports.
  E.fill(0);
  for(const b of this.groups){
   const {s,indices,weights}=b;
   let avg=0;
   for(let i=0;i<indices.length;i++)avg+=weights[i]*(T[indices[i]]||s.t);
   avg/=b.C;
   for(let i=0;i<indices.length;i++){
    const k=indices[i];
    E[k]+=weights[i]*((T[k]||s.t)-avg+(s.t-mean));
   }
  }
 }
 advance(p,dt,gravity,gas){
  const {grid,temperatureK:T,energy:E,transport}=this;
  let C=0,sum=0,nu=0,beta=0,alpha=0,mobile=0;
  for(const s of p.members){
   const m=s.material,c=capacity(s);
   C+=c;sum+=c*s.t;mobile+=c*s.melt;
   nu+=c*(m.viscosity??0)/m.density;
   alpha+=c*m.thermalConductivity/(m.density*m.heatCapacity);
   // Effective volumetric expansion for a water-rich liquid. The
   // material's linear expansion describes the solid matrix.
   beta+=c*(m.liquidExpansion??(.00025*m.waterContent+3*m.expansion*(1-m.waterContent)));
  }
  if(!C)return;
  const mean=sum/C,cell=C/grid.cells.length;
  this.recenter(p,C,mean);
  for(const b of this.groups){
   b.before=0;
   for(let i=0;i<b.indices.length;i++)b.before+=E[b.indices[i]]*b.weights[i]/cell;
  }
  // Liquid conduction across half a cell to the wetted wall.
  const film=2*alpha/grid.h/p.fill;
  for(const {k,s,area} of this.walls){
   const c=capacity(s),reduced=cell*c/(cell+c);
   const J=(s.t-mean-E[k]/cell)*reduced*(-Math.expm1(-dt*area*film/reduced));
   E[k]+=J;heat(s,-J);
  }
  let gasHeat=0;
  if(gas)for(const {k,j,area} of this.interface(gas).faces){
   const c=gas.capacity(j),reduced=cell*c/(cell+c);
   const J=(mean+E[k]/cell-gas.temperature(j))*reduced*(-Math.expm1(-dt*65*area/reduced));
   E[k]-=J;gas.energy[j]+=J;gasHeat+=J;
  }
  transport.diffusivity=alpha/C;
  grid.nu=nu/C;
  const direction=p.g.grid.axes;
  const fluidity=mobile/C;
  // The viscous diffusion time can be much shorter than the physics
  // tick in a gel. Take the creeping-flow limit for an immobile fill.
  if(fluidity<.01||grid.nu*dt>grid.h**2){
   for(const v of grid.v)v.fill(0);
   grid.previousDt=0;
   for(const k of grid.cells)grid.visc[k]=grid.nu;
   transport.transfer(dt);
  }else{
   for(const k of grid.cells){
    const lift=gravity*fluidity*Math.max(-.25,Math.min(.25,beta/C*E[k]/cell));
    for(let a=0;a<3;a++)grid.accel[a][k]=lift*direction[a].y;
   }
   transport.advance(dt,12);
  }
  for(const k of grid.cells)T[k]=mean+E[k]/cell;
  for(const b of this.groups){
   let J=-b.before;
   for(let i=0;i<b.indices.length;i++)J+=E[b.indices[i]]*b.weights[i]/cell;
   heat(b.s,J);
  }
  return gasHeat;
 }
}

export function bathFlow(p){
 if(!p.fill||!p.members.length){p.bath=null;return;}
 let bath=p.bath;
 if(!bath||!sameDomain(bath.region,p.g))bath=p.bath=new BathFlow(p,true);
 else if(bath.moved(p))bath.configure(p);
 return bath.grid.cells.length?bath:null;
}
