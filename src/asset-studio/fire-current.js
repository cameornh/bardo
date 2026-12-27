import {airObstacles,airVelocity} from './air-current.js';
import {remapAir} from './current-remap.js';
import {heat,activeMass} from './material-reactions.js';
import {CurrentGrid} from './current-grid.js';
import {GasTransport,buoyancy,dryAir} from './gas-transport.js';
import {AIR_CAPACITY,clamp} from './material-air.js';

// The surface solver has already spent oxygen and allocated radiation,
// contact heat and hot products. Keep the convected heat and soot here
// until they cross into the metre air cells. No second fuel or heat source.
const nx=7,ny=11,nz=7;
const {min,max,hypot,floor}=Math;
export class FireCurrent{
 constructor(air){
  this.air=air;
  this.sources=[];
  this.pendingJ=this.pendingKg=this.steps=0;
  this.inJ=this.inKg=this.outJ=this.outKg=this.deliveredJ=0;
 }
 create(p,h,wind){
  const g=this.grid=new CurrentGrid(nx,ny,nz,h,dryAir,{faceBounds:true});
  const angle=wind.heading*Math.PI/180;
  this.x=p.x-h*(nx/2-Math.cos(angle));
  this.y=p.y-1.65*h;
  this.z=p.z-h*(nz/2-Math.sin(angle));
  const field=()=>new Float64Array(g.p.length);
  this.heat=field();this.smoke=field();
  this.transport=new GasTransport(g,[this.heat,this.smoke]);
  this.capacity=AIR_CAPACITY*h**3;
  this.locations=[];
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   this.locations[g.index(x,y,z)]={x:this.x+h*(x+.5),y:this.y+h*(y+.5),z:this.z+h*(z+.5)};
  }
  // Batch the many exit faces mapping to the same outdoor air cell.
  const cells=new Map(),exits=[];
  for(const k of g.cells){
   const p=this.locations[k],key=[floor(p.x),floor(p.y),floor(p.z)].join();
   if(!cells.has(key))cells.set(key,{p,J:0,kg:0});
   exits[k]=cells.get(key);
  }
  this.outlets=Array.from(cells.values());
  this.transport.onExit=(k,i,q)=>{if(i)exits[k].kg+=q;else exits[k].J+=q;};
 }
 returnToAir(p,J,kg){
  if(!(J||kg))return;
  // The outer grid has a hard active-cell budget. Excess gas leaves
  // the resolved system if its receiving reservoir is not allocated.
  const cell=this.air.at(p);
  if(cell){cell.heat+=J;cell.smoke+=kg;}
  this.outJ+=J;this.outKg+=kg;
 }
 retire(){
  if(!this.grid)return;
  for(const k of this.grid.cells)this.returnToAir(this.locations[k],this.heat[k],this.smoke[k]);
  for(const s of this.sources)this.returnToAir(s.position,s.J,s.kg);
  this.sources.length=0;
  this.pendingJ=this.pendingKg=0;
  this.grid=this.transport=this.locations=this.smoke=this.heat=null;
 }
 contains(p){
  if(!this.grid)return false;
  const h=this.grid.h,x=(p.x-this.x)/h,y=(p.y-this.y)/h,z=(p.z-this.z)/h;
  return min(x,y,z,nx-x,ny-y,nz-z)>.6;
 }
 plan(sim,flux,dt){
  // One local volume on the strongest sustained heat flux. Hysteresis
  // prevents two nearby fronts from continuously remeshing one another.
  let best=0,site;
  for(const s of flux){
   const w=s.plume*(this.contains(s.site.position)?1.5:1);
   if(w>best){best=w;site=s.site;}
  }
  if(!site){this.retire();return;}
  const wind=sim.wind,p=site.position;
  const diameter=Math.sqrt((site.stock?.activeArea??site.area)*4/Math.PI);
  const h=max(.055,min(.18,diameter/4),.03*wind.speed);
  let previous;
  if(!this.contains(p)||this.grid.h<h*.75||this.grid.h>h*1.6){
   const {grid,x,y,z,heat,smoke,locations}=this;
   if(grid)previous={grid,x,y,z,heat,smoke,locations};
   this.create(p,h,wind);
  }
  this.configure(sim,p);
  if(previous)this.remap(previous);
  this.interval=dt;
 }
 remap(old){
  // These are cell totals, not concentrations. Export the part outside
  // the new fluid volume (including displaced gas) at the old location.
  const covered=remapAir(old,this,(i,j,f)=>{
   this.heat[j]+=f*old.heat[i];
   this.smoke[j]+=f*old.smoke[i];
  });
  for(const k of old.grid.cells){
   const f=1-covered[k];
   if(f>0)this.returnToAir(old.locations[k],f*old.heat[k],f*old.smoke[k]);
  }
  // A partly emitted source still belongs to its physical surface.
  // Recompute its support without buying another interval of fuel.
  let n=0;
  for(const s of this.sources){
   s.cells=this.footprint(s.position,s.area);
   if(s.cells)this.sources[n++]=s;
   else{
    this.returnToAir(s.position,s.J,s.kg);
    this.pendingJ-=s.J;this.pendingKg-=s.kg;
   }
  }
  this.sources.length=n;
 }
 configure(sim,p){
  const g=this.grid,h=g.h,obstructed=airObstacles(sim,this);
  const local=this.air.currents?.sample(p.x,p.y+2*h,p.z,{});
  g.configure((i,j,k)=>{
   const id=g.index(i,j,k),loc=this.locations[id];
   const blocked=obstructed(i,k,loc);
   if(blocked&&(this.heat[id]||this.smoke[id])){
    this.returnToAir(loc,this.heat[id],this.smoke[id]);
    this.heat[id]=this.smoke[id]=0;
   }
   return blocked;
  },local?[local.x,0,local.z]:airVelocity(sim.wind));
 }
 footprint(loc,area){
  if(!this.contains(loc))return;
  const g=this.grid,h=g.h;
  const r2=max(h*h*.38,area/(4*Math.PI));
  const cells=[];
  let total=0;
  // Integrate a finite source footprint over exposed cells. A moving
  // obstacle can cover part or all of the hot surface.
  for(const k of g.cells){
   const p=this.locations[k],dy=p.y-loc.y;
   if(dy<-.35*h||dy>1.3*h)continue;
   const d=((p.x-loc.x)**2+(p.z-loc.z)**2)/r2;
   if(d>6)continue;
   const w=Math.exp(-.5*d-2*(dy/h-.35)**2);
   cells.push({k,w});total+=w;
  }
  if(!total)return;
  for(const c of cells)c.w/=total;
  return cells;
 }
 deposit(s,J,kg){
  const loc=s.position,area=s.stock?.activeArea??s.area,cells=this.footprint(loc,area);
  if(!cells)return false;
  this.pendingJ+=J;this.pendingKg+=kg;this.inJ+=J;this.inKg+=kg;
  this.sources.push({position:{x:loc.x,y:loc.y,z:loc.z},area,cells,J,kg,time:this.interval});
  return true;
 }
 step(dt,gravity){
  const g=this.grid;
  if(!g)return;
  let n=0;
  for(const s of this.sources){
   const f=min(1,dt/s.time),J=f*s.J,kg=f*s.kg;
   for(const {k,w} of s.cells){
    if(!g.fluid[k])this.returnToAir(s.position,J*w,kg*w);
    else{this.heat[k]+=J*w;this.smoke[k]+=kg*w;}
   }
   s.time-=dt;s.J-=J;s.kg-=kg;this.pendingJ-=J;this.pendingKg-=kg;
   if(f<1)this.sources[n++]=s;
  }
  this.sources.length=n;
  const T=this.air.temperature;
  for(const k of g.cells)g.accel[1][k]=buoyancy(T+this.heat[k]/this.capacity,T,gravity);
  this.steps+=this.transport.advance(dt,9);
  for(const o of this.outlets)if(o.J||o.kg){
   this.returnToAir(o.p,o.J,o.kg);o.J=o.kg=0;
  }
 }
 // The surface law already exchanges with ambient air. Here transfer
 // just the additional convective load from the hot stream. An opaque
 // face receives heat from the neighbouring fluid on its exposed side.
 contact(s,dt){
  if(!this.contains(s.position))return 0;
  const p=s.position,g=this.grid,h=g.h;
  const k=g.index(floor((p.x-this.x)/h),floor((p.y-this.y)/h),floor((p.z-this.z)/h));
  const cells=g.fluid[k]?[k]:g.stride.flatMap(d=>[k-d,k+d]).filter(j=>g.fluid[j]);
  if(!cells.length)return 0;
  const a=min(s.area/cells.length,h*h),c=activeMass(s)*s.material.heatCapacity;
  const C=c*this.capacity/(c+this.capacity);
  let total=0;
  for(const j of cells){
   const excess=this.heat[j]/this.capacity;
   const delta=max(0,min(excess,this.air.temperature+excess-s.t));
   if(!delta)continue;
   const speed=hypot(g.v[0][j],g.v[1][j],g.v[2][j]);
   const J=delta*C*(-Math.expm1(-dt*(8+2*Math.sqrt(speed))*a/C));
   this.heat[j]-=J;heat(s,J);total+=J;
  }
  this.deliveredJ+=total;
  return total;
 }
 occluded(p,b){
  const g=this.grid,h=g.h;
  const n=Math.ceil(2*hypot(p.x-b.x,p.y-b.y,p.z-b.z)/h);
  for(let i=1;i<n;i++){
   const f=i/n,x=floor((p.x+(b.x-p.x)*f-this.x)/h),
    y=floor((p.y+(b.y-p.y)*f-this.y)/h),z=floor((p.z+(b.z-p.z)*f-this.z)/h);
   if(x<0||y<0||z<0||x>=nx||y>=ny||z>=nz)break;
   if(g.solid[g.index(x,y,z)]&&i>1&&i<n-1)return true;
  }
  return false;
 }
 // Stop only the normal component at an impermeable face. Subdivide
 // a tracer step so even one blocked cell cannot be skipped.
 move(p,dt){
  const g=this.grid,h=g.h;
  const n=Math.ceil(2*dt*max(Math.abs(p.vx),Math.abs(p.vy),Math.abs(p.vz))/h)||1;
  const q=dt/n;
  const open=(x,y,z)=>{
   const i=floor((x-this.x)/h),j=floor((y-this.y)/h),k=floor((z-this.z)/h);
   return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz||g.fluid[g.index(i,j,k)];
  };
  for(let i=0;i<n;i++){
   if(open(p.x+p.vx*q,p.y,p.z))p.x+=p.vx*q;else p.vx=0;
   if(open(p.x,p.y+p.vy*q,p.z))p.y+=p.vy*q;else p.vy=0;
   if(open(p.x,p.y,p.z+p.vz*q))p.z+=p.vz*q;else p.vz=0;
  }
 }
 sample(x,y,z,out){
  const g=this.grid;
  if(!g)return;
  const i=(x-this.x)/g.h,j=(y-this.y)/g.h,k=(z-this.z)/g.h;
  if(!g.sample(i,j,k,out))return;
  const id=g.index(floor(i),floor(j),floor(k));
  out.blocked=!g.fluid[id];
  out.excess=this.heat[id]/this.capacity;
  out.weight=clamp(min(i,j,k,nx-i,ny-j,nz-k),0,1);
  return out;
 }
}
