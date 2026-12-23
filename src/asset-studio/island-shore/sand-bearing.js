import {binding,columnStress,resistance,sedimentLaw,settle} from './pore-stress.js';
import {looseDepth} from '../tidal-landforms.js';
import {key,CELL} from './pools.js';

const pi=Math.PI;

// Excess pressure is an Eulerian field. Hands, feet and solids exchange
// stress with the same samples. The regional lens and tide are open head
// boundaries. Drainage follows the first mode of vertical consolidation.
export class SandBearing{
 constructor(sim){
  this.sim=sim;
  this.law=sedimentLaw(sim.groundMaterial,sim.pondDensity||1000,Math.abs(sim.world?.gravity?.y??9.81));
  this.cells=new Map();
  this.contacts=new WeakMap();
  this.loads=new WeakMap();
  this.rests=new WeakMap();
  this.displaced=new Map();
  this.time=0;
 }
 advance(dt){
  this.time+=dt;
  for(const [id,c] of this.cells){
   c.p*=Math.exp(-dt/c.tau);
   if(Math.abs(c.p)<.25)this.cells.delete(id);
  }
  for(const [owner,row] of this.displaced)if(this.time-row.time>.25)this.displaced.delete(owner);
 }
 pressure(x,z){
  if(!this.cells.size)return 0;
  const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const read=(i,j)=>this.cells.get(key(i,j))?.p??0;
  return (1-b)*((1-a)*read(i,j)+a*read(i+1,j))+b*((1-a)*read(i,j+1)+a*read(i+1,j+1));
 }
 profile(x,z,owner){
  const bed=this.sim.sandTerrain,land=bed.base.landscape;
  const previous=owner&&this.contacts.get(owner);
  if(previous&&previous.x===x&&previous.z===z&&previous.rev===land.barrierRevision)return previous;
  const f=land.sedimentAt(x,z);
  const row={x,z,rev:land.barrierRevision,loose:f?looseDepth(f):0,d:f?.d??0};
  if(owner)this.contacts.set(owner,row);
  return row;
 }
 column(x,z,bed,surface,owner){
  const land=this.sim.sandTerrain.base.landscape;
  const row=this.profile(x,z,owner);
  // The stable substrate stays at the bottom of the original deposit.
  // Digging can remove it. Newly poured granular fill can add to it.
  const edit=this.sim.sandTerrain.offset?.(x,z)??0;
  const depth=row.loose+edit;
  if(depth<=.006)return null;
  const head=land.aquiferHead(row.d);
  if(bed-Math.max(head,surface)>.055&&!this.displaced.has(owner))return null;
  const plants=this.sim.sandTerrain.base.aeolian;
  if(plants?.rootCover&&row.losses!==plants.history.state.losses){
   row.losses=plants.history.state.losses;
   row.roots=plants.rootCover(x,z);
  }
  const c=columnStress(this.law,depth,bed,head,surface,this.pressure(x,z));
  c.roots=(row.roots??0)*Math.exp(-Math.abs(edit)/.12);
  return c;
 }
 // Remaining slope resistance and lower boundary for the conservative
 // edited-bed transport. Compute each donor once per transport sweep.
 slope(x,z,bed){
  const c=this.column(x,z,bed,this.sim.pondSea.height(x,z));
  if(!c?.fraction)return null;
  const relief=c.fraction-binding(c,0)/(Math.max(.01,this.law.mu)*c.confinement);
  return relief>0?{base:bed-c.depth,scale:1-relief}:null;
 }
 disturb(x,z,radius,stress,column){
  const dp=stress*column.contract;
  if(Math.abs(dp)<.5)return;
  // Average a circular footprint over the cells. Normalise the transferred
  // load, so a tiny grain cannot exert full pressure on an entire footprint.
  const r2=radius*radius+CELL*CELL/3;
  const u=x/CELL,v=z/CELL,k=CELL*CELL/r2;
  const range=2.3/Math.sqrt(k);
  const i0=Math.ceil(u-range),i1=Math.floor(u+range),j0=Math.ceil(v-range),j1=Math.floor(v+range);
  let norm=0;
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)norm+=Math.exp(-k*((u-i)**2+(v-j)**2));
  const peak=dp*pi*radius*radius/(norm*CELL*CELL);
  if(peak>0)this.sim.sandTerrain.disturb?.(x,z,range*CELL);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const value=peak*Math.exp(-k*((u-i)**2+(v-j)**2));
   if(Math.abs(value)<.25)continue;
   const id=key(i,j),c=this.cells.get(id)??{p:0};
   c.tau=column.tau;
   c.p=Math.min(column.confinement,Math.max(-column.confinement,c.p+value));
   this.cells.set(id,c);
  }
 }
 press(x,z,radius,force){
  if(!(radius>0&&force>0))return;
  const bed=this.sim.sandTerrain.height(x,z);
  const column=this.column(x,z,bed,this.sim.pondSea.height(x,z));
  if(column)this.disturb(x,z,radius,.32*force/(pi*radius*radius),column);
 }
 // Stress increments and shear strain cause a pressure pulse. A sustained
 // dead load does not inject a new pulse on every solver iteration.
 load(owner,x,z,bed,surface,radius,stress,slip=0){
  const c=this.column(x,z,bed,surface,owner);
  if(!c){this.loads.delete(owner);return null;}
  const old=this.loads.get(owner);
  const previous=old&&this.time-old.time<.24?old.stress:0;
  const compression=Math.max(0,stress-previous);
  const shear=Math.min(1,Math.abs(slip)/radius)*Math.min(stress,c.confinement);
  const pulse=.25*compression+.42*shear;
  if(old){old.time=this.time;old.stress=stress;}
  else this.loads.set(owner,{time:this.time,stress});
  if(pulse>.5){
   this.disturb(x,z,radius,pulse,c);
   return this.column(x,z,bed,surface,owner);
  }
  return c;
 }
 // Keep the small set of actual bearing sites when an assembly sleeps.
 // A falling tide can lose a support without any other body touching it.
 watch(b){
  const sites=[];
  for(const a of b.points)if(a.depth>0&&a.area>0){
   const p=a.p.clone().applyQuaternion(b.q).add(b.pos);
   sites.push({x:p.x,z:p.z,radius:Math.sqrt(a.area/pi)});
  }
  if(sites.length)this.rests.set(b.st,{sites,time:this.time});
 }
 unstable(st){
  const rest=this.rests.get(st);
  if(!rest||this.time-rest.time<.2)return false;
  rest.time=this.time;
  const {sandTerrain,pondSea}=this.sim;
  let bearing=0;
  for(const a of rest.sites){
   const {x,z,radius}=a;
   const c=this.column(x,z,sandTerrain.height(x,z),pondSea.height(x,z),a);
   if(!c)return false;
   bearing+=pi*radius**2*resistance(c,radius,radius,0).bearing;
  }
  if(bearing>=st.g.mass*this.law.gravity)return false;
  this.rests.delete(st);
  return true;
 }
 // An isolated length of stock normally uses a single hard floor.
 // Use the distributed contact solve wherever its footprint can yield.
 beneath(st){
  const {g,dx,dz,dy}=st;
  if(st.bodyState?.inSediment)return true;
  const x=g.x+dx,z=g.z+dz;
  const {sandTerrain:bed,pondSea:sea}=this.sim;
  if(g.baseH+dy>bed.height(x,z)+g.r+.1)return false;
  const local=(u,v)=>this.column(u,v,bed.height(u,v),sea.height(u,v));
  return !!(local(x,z)||local(x+g.r,z)||local(x-g.r,z)||local(x,z+g.r)||local(x,z-g.r));
 }
 // Swash solids retain their normal flight and wave drag outside the bed.
 // Resolve only the part of their volume below the exterior interface.
 support(s,level,dt,landing=false){
  const {px:x,pz:z,invMass,thickness:h,relativeDensity:rho}=s;
  const old=s.embed||0,bed=s.top;
  if(!(invMass>0&&h>0&&rho>0)||!Number.isFinite(bed))return false;
  const row=this.profile(x,z,s);
  if(!old&&row.loose<=.006&&this.sim.sandTerrain.tiles?.size===0)return false;
  const {gravity}=this.law;
  const area=1/(invMass*1000*rho*h),r=Math.sqrt(area/pi);
  const free=Math.max(0,Math.min(h-old,level-bed));
  const load=gravity*(1/(invMass*area)-this.law.fluidDensity*free);
  const impact=Math.max(0,-s.vy);
  const c=this.load(s,x,z,bed,level,r,Math.max(0,load+impact/(.04*area*invMass)),dt*s.speed);
  if(!c&&!old)return false;
  let depth=0,speed=0;
  if(c){
   const v=(s.sinkSpeed||0)+impact+(landing?0:dt*load*area*invMass);
   const result=settle(c,r,h,old,v,invMass,area,dt);
   depth=result.depth;speed=depth>0?result.speed:0;
   if(depth>0){
    const keep=1/(1+result.drag);
    s.vx*=keep;s.vz*=keep;s.wx*=keep;s.wy*=keep;s.wz*=keep;
    s.vy=0;
   }
  }
  s.embed=depth;s.sinkSpeed=speed;s.floor=bed-depth;
  this.displace(s,x,z,area,h,depth);
  return old!==depth;
 }
 // The hand solver feeds position corrections back to the grip. Resolve
 // attempted motion through a buried patch before the usual swept contacts.
 pull(s,bed,level,dt){
  const depth=Math.max(0,bed-s.floor);
  if(!depth&&s.floor+s.vy*dt>=bed){this.release(s);s.embed=0;return;}
  const {px:x,pz:z,invMass,thickness:h,relativeDensity:rho}=s;
  const area=1/(invMass*1000*rho*h),r=Math.sqrt(area/pi);
  const c=this.load(s,x,z,bed,level,r,(this.law.gravity+Math.max(0,-s.vy)/dt)/(area*invMass),dt*s.speed);
  if(!c){s.embed=0;return;}
  // Travel above the bed is unresisted. Resolve only the submerged part.
  const air=Math.max(0,s.floor-bed)/dt;
  const f=resistance(c,r,h,depth),k=area*invMass*dt;
  // Weight and the unloaded hand trajectory are integrated by the grip.
  const keep=1/(1+k*f.drag*Math.min(1,depth/r));
  s.vx*=keep;s.vz*=keep;s.speed*=keep;
  if(s.vy>0)s.vy=Math.max(0,s.vy-k*f.slide)/(1+k*(f.drag+f.refill));
  else s.vy=-air-Math.max(0,-s.vy-air-k*(f.bearing+f.slide))/(1+k*f.drag);
  s.vy=Math.max(s.vy,(bed-s.floor-c.depth)/dt);
  s.embed=Math.max(0,bed-s.floor-s.vy*dt);
  this.displace(s,x,z,area,h,s.embed);
 }
 // The mixture displaced by an immersed solid raises a rim. The annular
 // kernel u exp(-u) integrates to pi R². Removal lets the grains flow back
 // into the vacated volume, without depositing new material or saving edits.
 displace(owner,x,z,area,height,depth){
  const volume=area*Math.min(height,Math.max(0,depth));
  if(!volume){this.displaced.delete(owner);return;}
  const r2=2.25*area/pi+.30*depth*depth+.0036;
  const row=this.displaced.get(owner)??{};
  Object.assign(row,{x,z,r2,volume,amplitude:volume/(pi*r2),time:this.time});
  this.displaced.set(owner,row);
 }
 // Only the presentation has a budget. Pick the largest visible
 // contributions by projected height, keeping the physical field intact.
 pack(out,eye){
  if(!this.displaced.size)return 0;
  const rows=[];
  for(const h of this.displaced.values()){
   const d2=(h.x-eye.x)**2+(h.z-eye.z)**2;
   if(d2>24*24||h.amplitude<.0001)continue;
   h.weight=h.amplitude/Math.sqrt(.01+d2);
   rows.push(h);
  }
  if(rows.length>out.length/4)rows.sort((a,b)=>b.weight-a.weight);
  const n=Math.min(rows.length,out.length/4);
  for(let i=0;i<n;i++){
   const h=rows[i];
   out[4*i]=h.x;out[4*i+1]=h.z;out[4*i+2]=1/h.r2;out[4*i+3]=h.amplitude;
  }
  return n;
 }
 rise(x,z,except){
  let total=0;
  for(const [owner,h] of this.displaced){
   if(except===owner)continue;
   const u=((h.x-x)**2+(h.z-z)**2)/h.r2;
   if(u<20)total+=h.amplitude*u*Math.exp(-u);
  }
  return total;
 }
 release(owner){
  this.displaced.delete(owner);
  this.contacts.delete(owner);
  this.loads.delete(owner);
 }
}
