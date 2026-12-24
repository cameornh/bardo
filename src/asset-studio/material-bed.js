import {accelerateLayer,carryMomentum,finishLayer} from './shallow-current.js';
import {depositState,mixDeposit,takeDeposit} from './deposit-heat.js';
import {equilibrate} from './material-transfer.js';
import {SurfaceWork} from './sound-work.js';
import {entrainment,repose,launchGrain,driftGrain} from './wind-sand.js';

// Finite, non-repeating deposits. h is the thickness in metres over a square
// cell. Ground and objects contribute to the same free-surface elevation.
export const BED_CELL=.20,MAX_BED_NODES=6144;
const area=BED_CELL**2;
// Exact integer keys throughout the editable world; retain a collision-free
// fallback for material transported beyond that range.
export const bedKey=(x,z)=>Math.abs(x)<2**24&&Math.abs(z)<2**24?x+2**25*z:x+','+z;
const directions=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[-1,-1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2]];
export class MaterialBed{
 constructor(material,liquid,sim){this.sim=sim;this.material=material;this.liquid=liquid;this.nodes=new Map();this.version=0;this.grains=[];this.grainCredit=0;this.seed=71;this.thermalCells=[];this.thermalCursor=0;}
 at(x,z){return this.nodes.get(bedKey(x,z));}
 add(x,z,volume,owner,thermal=null,velocity=null){
  const u=x/BED_CELL,v=z/BED_CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const corners=[[i,j,(1-a)*(1-b)],[i+1,j,a*(1-b)],[i,j+1,(1-a)*b],[i+1,j+1,a*b]];
  if(this.nodes.size+corners.filter(([x,z,w])=>w>0&&!this.at(x,z)).length>MAX_BED_NODES)return false;
  const changed=[];
  for(const [x,z,w] of corners)if(w){
   const c=this.node(x,z,owner),dest=mixDeposit(this,c,volume*w,thermal,BED_CELL);
   const h=volume*w/area;
   if(this.liquid&&this.sim?.resolveCurrents){
    const alpha=h/(h+c.h);
    c.vx=(1-alpha)*(c.vx??0)+alpha*(velocity?.x??0);
    c.vz=(1-alpha)*(c.vz??0)+alpha*(velocity?.z??0);
   }
   c.h+=h;
   if(dest)changed.push(dest);
  }
  if(thermal){takeDeposit(thermal,volume*this.material.density);changed.push(thermal);}
  if(changed.length)equilibrate(this.sim,changed,this.liquid);
  this.version++;return true;
 }
 node(x,z,owner){
  const k=bedKey(x,z);let c=this.nodes.get(k);
  if(!c){c={x,z,h:0,owner};this.nodes.set(k,c);}
  return c;
 }
 sample(x,z){
  const u=x/BED_CELL,v=z/BED_CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  return (1-a)*(1-b)*(this.at(i,j)?.h||0)+a*(1-b)*(this.at(i+1,j)?.h||0)
   +(1-a)*b*(this.at(i,j+1)?.h||0)+a*b*(this.at(i+1,j+1)?.h||0);
 }
 thermalAt(x,z,probe=false){
  if(!probe&&!this.thermalCells.length)return null;
  const u=x/BED_CELL,v=z/BED_CELL,i=Math.floor(u),j=Math.floor(v);let best=0,cell=null;
  for(const dx of [0,1])for(const dz of [0,1]){
   const c=this.at(i+dx,j+dz),weight=(c?.h||0)*(1-Math.abs(i+dx-u))*(1-Math.abs(j+dz-v));
   if((probe||c?.thermal)&&weight>best){best=weight;cell=c;}
  }
  return cell?depositState(this,cell,BED_CELL):null;
 }
 volume(){let h=0;for(const c of this.nodes.values())h+=c.h;return h*area;}
 // Diameter of a uniform disc with the same volume-weighted second moment.
 spreadDiameter(){
  let mass=0,x=0,z=0;
  for(const c of this.nodes.values()){mass+=c.h;x+=c.h*c.x;z+=c.h*c.z;}
  if(!mass)return 0;x/=mass;z/=mass;
  let moment=0;for(const c of this.nodes.values())moment+=c.h*((c.x-x)**2+(c.z-z)**2);
  return BED_CELL*Math.sqrt(8*(moment/mass+1/6));
 }
 move(c,nx,nz,amount){
  if(amount<=0||(!this.at(nx,nz)&&this.nodes.size>=MAX_BED_NODES))return 0;
  const neighbour=this.node(nx,nz,c.owner);
  const dest=mixDeposit(this,neighbour,amount*area,c.thermal,BED_CELL);
  if(c.thermal)takeDeposit(c.thermal,amount*area*this.material.density);
  neighbour.h+=amount;c.h-=amount;
  if(dest)equilibrate(this.sim,c.thermal?[dest,c.thermal]:[dest],this.liquid);
  return amount;
 }
 random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296;}
 saltate(dt,wind,wx,wz,shear,cells,floor){
  for(let i=this.grains.length-1;i>=0;i--){
   const g=this.grains[i];driftGrain(g,dt,wind,wx,wz);
   if(g.y>floor(g.x,g.z)+this.sample(g.x,g.z))continue;
   // Return to the donor if the bounded sparse footprint cannot grow further.
   if(!this.add(g.x,g.z,g.load,g.donor.owner)){g.donor.h+=g.load/area;this.version++;}
   this.grains.splice(i,1);
  }
  this.grainCredit=shear?Math.min(8,this.grainCredit+dt*shear*Math.min(5,cells.length*area*.6)):0;
  while(this.grainCredit>=1&&this.grains.length<96){
   this.grainCredit--;const c=cells[Math.floor(this.random()*cells.length)];if(c.h<.001)continue;
   const x=(c.x+this.random()-.5)*BED_CELL,z=(c.z+this.random()-.5)*BED_CELL;
   const load=Math.min(.003,c.h*.20)*area;
   const g=launchGrain(x,floor(x,z)+this.sample(x,z),z,load,wind,wx,wz,Math.min(70,shear),()=>this.random());
   c.h-=load/area;g.donor=c;this.grains.push(g);this.version++;
  }
 }
 advance(dt,wind,floor,obstructed,reportSound,substrate){
  if(!this.nodes.size)return;
  const m=this.material,angle=wind.heading*Math.PI/180,wx=Math.cos(angle),wz=Math.sin(angle);
  const threshold=this.liquid?.009:repose(m),shear=Math.max(0,wind.speed-entrainment(m));
  // The viscosity slider is in Pa·s. Kinematic viscosity sets the time to
  // relax a shallow film; equal volumes still reach the same resting slope.
  const mobility=this.liquid?1/(1+(m.viscosity/m.density)/8e-6):1;
  const spread=Math.min(.20,dt*(this.liquid?5*mobility:3.5));
  // A shallow liquid keeps a thin film. Grain friction and cohesion permit a finite slope.
  const film=this.liquid?.002:.0015,keys=[...this.nodes.values()];
  if(!this.liquid)this.saltate(dt,wind,wx,wz,shear,keys,floor);
  // Record the signed transport of the liquid that actually crossed each
  // face. A reaction from immersed solids feeds back on the next discharge.
  const momentum=this.liquid&&this.sim?.resolveCurrents;
  const current=!momentum&&this.liquid&&this.sim?.shore?.grainStrength;
  if(current)for(const c of keys)c.mx=c.mz=0;
  const support=new Map(),flux=new Float64Array(directions.length);
  const elevation=(x,z)=>{
   const k=bedKey(x,z);let h=support.get(k);
   if(h===undefined){h=obstructed?.(x,z)?Infinity:floor(x*BED_CELL,z*BED_CELL);support.set(k,h);}
   return h;
  };
  if(momentum)accelerateLayer(this,keys,dt,BED_CELL,film,elevation,wind);
  // Measure successful downhill transfers locally. A distant puddle and a
  // nearby avalanche must retain separate source positions.
  const sound=reportSound?(this.surfaceWork??=new SurfaceWork()):null;
  if(!sound)this.surfaceWork=null;
  let moved=0;
  for(const c of keys){
   if(c.h<=film+.000004||momentum&&!c.mobile)continue;
   // Allow a moving obstacle to displace material already inside its footprint.
   const base=floor(c.x*BED_CELL,c.z*BED_CELL);
   let demand=0;
   for(let k=0;k<directions.length;k++){
    const [dx,dz,dist]=directions[k],x=c.x+dx,z=c.z+dz;
    const other=this.at(x,z);
    const level=elevation(x,z)+(momentum?(other?.height0??0):(other?.h??0));
    const diff=(base+(momentum?c.height0:c.h)-level)/(dist*dist)-threshold*BED_CELL/dist;
    const drift=momentum?0:Math.max(0,dx*wx+dz*wz)*shear*.00013*dt/dist;
    const spill=momentum&&dist===1?Math.min(c.mobile,Math.max(0,base+c.height0-elevation(x,z))):0;
    let kick=0;
    if(spill){
     const u=other?.mobile ? .5*(c.vx+other.vx) : c.vx;
     const w=other?.mobile ? .5*(c.vz+other.vz) : c.vz;
     kick=(u*dx+w*dz)*dt*spill/BED_CELL;
    }else if(current&&dist===1)kick=((c.du??0)*dx+(c.dw??0)*dz)*dt*c.h/BED_CELL;
    const value=level===Infinity?0:Math.max(0,diff)*spread*.55+Math.min(c.h*.03,drift)+kick;
    flux[k]=value>1e-6?value:0;demand+=flux[k];
   }
   if(!demand)continue;
   const scale=momentum?Math.min(1,c.mobile/demand):Math.min(1,(c.h-film)/demand)*(this.liquid?(c.thermal?.melt??1):1);
   let amount=0;
   for(let k=0;k<directions.length;k++)if(flux[k]){
    const [dx,dz]=directions[k],flow=this.move(c,c.x+dx,c.z+dz,flux[k]*scale);
    amount+=flow;
    if(momentum&&flow)carryMomentum(c,this.at(c.x+dx,c.z+dz),flow);
    if(current&&flow){
     const b=this.at(c.x+dx,c.z+dz);
     c.mx+=dx*flow;c.mz+=dz*flow;
     b.mx=(b.mx??0)+dx*flow;b.mz=(b.mz??0)+dz*flow;
    }
   }
   moved+=amount;
   if(sound&&amount>.00001)sound.record(c.x*BED_CELL,c.z*BED_CELL,area*amount,
    Math.min(BED_CELL,demand/Math.max(.001,spread)),amount/dt);
  }
  if(momentum)finishLayer(this.nodes.values());
  if(current)for(const c of this.nodes.values()){
   const scale=BED_CELL/(2*dt*Math.max(film,c.h));
   c.vx=c.mx*scale;c.vz=c.mz*scale;c.du=c.dw=0;
  }
  if(moved>0)this.version++;
  sound?.flush(dt,(x,z)=>floor(x,z)+this.sample(x,z),m,substrate,this.liquid,reportSound);
 }
 push(point,force,dt){
  const size=Math.hypot(force.x,force.z);if(!size)return;
  if(this.liquid&&this.sim?.resolveCurrents){
   // Distribute the applied impulse once over the mobile mass in reach.
   let sum=0;
   const nearby=[];
   for(const c of this.nodes.values()){
    const d2=(c.x*BED_CELL-point.x)**2+(c.z*BED_CELL-point.z)**2;
    if(d2>.75**2||c.h<=.002)continue;
    const w=Math.exp(-8*d2)*(c.thermal?.melt??1);
    if(!w)continue;
    sum+=w*c.h;nearby.push({c,w});
   }
   if(!sum)return 0;
   const dv=dt/(sum*this.material.density*area);
   for(const {c,w} of nearby){
    c.vx=(c.vx??0)+force.x*dv*w;c.vz=(c.vz??0)+force.z*dv*w;
   }
   return sum*area;
  }
  const dx=Math.abs(force.x)>.4*size?Math.sign(force.x):0,dz=Math.abs(force.z)>.4*size?Math.sign(force.z):0;
  let moved=0;
  for(const c of [...this.nodes.values()]){
   const d2=(c.x*BED_CELL-point.x)**2+(c.z*BED_CELL-point.z)**2;
   if(d2>.75**2)continue;
   moved+=this.move(c,c.x+dx,c.z+dz,Math.min(c.h*.35,size*dt/(this.material.density*area)*.07*Math.exp(-8*d2))*(this.liquid?(c.thermal?.melt??1):1));
  }
  if(moved)this.version++;
  return moved*area;
 }
}
