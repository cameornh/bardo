import {tags} from './gas-combustion.js';
import {Vector3} from 'three';
import {CurrentGrid} from './current-grid.js';
import {GasTransport,buoyancy,dryAir} from './gas-transport.js';
import {configurePhase} from './chamber-sweep.js';

const axes=[0,1,2],closed=[false,false,false];
const sitesOf=f=>f.sites??f.record.field?.sites;
export const airR=287.05,steamR=461.5;
export const gasCapacity=(air,steam,other)=>718*air+1450*steam+900*other;

function layout(g){
 if(g.flowLayout)return g.flowLayout;
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
 for(const c of g.cells)for(const a of axes){
  lo[a]=Math.min(lo[a],c.lo[a]);hi[a]=Math.max(hi[a],c.hi[a]);
 }
 // Keep the viscous timestep bounded for hairline gaps. The pressure
 // model still uses the exact volume.
 const span=hi.map((x,a)=>x-lo[a]),h=Math.max(.003,Math.max(...span)/8);
 const n=span.map(x=>Math.max(1,Math.round(x/h)));
 const origin=lo.map((x,a)=>x+(span[a]-n[a]*h)/2);
 return g.flowLayout={origin,n,h};
}

// The exact wall partition still decides connectivity, pressure, displacement
// and leak area. Refine *inside* each label, in the moving wall frame, for
// transport within each fluid on its own side of the liquid surface.
export class ChamberDomain{
 constructor(p,liquid=false){
  this.liquid=liquid;
  this.configure(p);
 }
 fit(g){
  const {origin,n,h}=layout(g);
  this.origin=origin;
  const reuse=this.grid&&n.every((v,i)=>v===this.grid.shape[i]);
  if(!reuse)this.grid=new CurrentGrid(...n,h,dryAir,{open:closed});
  const grid=this.grid;
  grid.h=h;
  this.centres=[];
  for(let z=0;z<n[2];z++)for(let y=0;y<n[1];y++)for(let x=0;x<n[0];x++){
   this.centres[grid.index(x,y,z)]=new Vector3(...[x,y,z].map((v,a)=>origin[a]+(v+.5)*h));
  }
  if(reuse)return;
  const field=()=>new Float64Array(grid.p.length);
  this.energy=field();
  this.allocate(grid,field);
 }
 configure(p){
  if(this.region?.grid.cuts!==p.g.grid.cuts)this.fit(p.g);
  const {g,level}=p,{grid:q,centres}=this;
  this.region=g;this.level=level;this.pocket=p;
  this.sx=p.surface?.x??0;this.sz=p.surface?.z??0;
  // Build the receiving mask before a moving surface closes any faces.
  const next=new Uint8Array(q.p.length);
  const world=new Vector3();
  const topology=g.grid;
  const ids=new Int32Array(q.p.length).fill(-1);
  for(let k=0;k<centres.length;k++)if(centres[k]){
   const pos=topology.world(world.copy(centres[k]));
   if((pos.y<=p.surfaceAt(pos))===this.liquid){
    const id=topology.indexOf(pos);
    if(topology.label[id]===g.id)ids[k]=id;
   }
  }
  cells:for(let k=0;k<ids.length;k++){
   const id=ids[k];
   if(id<0)continue;
   // Two fluid centres may have a thin solid between them in the exact
   // partition. Rasterize that wall on one side of the unresolved face.
   for(const a of axes){
    const j=ids[k+q.stride[a]],d=topology.stride[a];
    for(let i=id+d;i<j;i+=d)if(topology.label[i]!==g.id)continue cells;
   }
   next[k]=1;
  }
  const occupied=this.volume&&q.cells.length;
  const swept=configurePhase(this,next,this.liquid?p.fill:p.V);
  this.walls=[];
  if(this.front&&this.front.mask.some((x,k)=>x!==q.fluid[k]))this.front=null;
  if(!q.cells.length)return;
  this.initialize(p,occupied,swept);
  // Uniform pressure needs just one resultant per wall. Thermal contact
  // needs area samples along its face so a hot edge can start a roll.
  for(const f of g.faces){
   const sites=sitesOf(f);
   if(!sites?.length)continue;
   const centre=g.grid.local(f.point),n=g.grid.axes.map(axis=>axis.dot(f.normal));
   const a=n.findIndex(v=>Math.abs(v)>.99),d=q.stride[a]*Math.sign(n[a]);
   const strip=[];
   for(const k of q.cells){
    if(q.fluid[k+d])continue;
    const v=centres[k],offset=(centre.getComponent(a)-v.getComponent(a))*n[a];
    if(offset<0||offset>q.h*1.05)continue;
    if(f.bounds&&axes.some(j=>j!==a&&(v.getComponent(j)<f.bounds[j][0]||v.getComponent(j)>f.bounds[j][1])))continue;
    strip.push(k);
   }
   if(!strip.length&&((f.point.y<=p.surfaceAt(f.point))===this.liquid))strip.push(this.nearest(f.point));
   if(!strip.length)continue;
   const area=Math.min(q.h*q.h,f.area/strip.length);
   for(const k of strip){
    const point=g.grid.world(world.copy(centres[k]).setComponent(a,centre.getComponent(a)));
    const s=sites.reduce((u,v)=>u.position.distanceToSquared(point)<v.position.distanceToSquared(point)?u:v);
    this.walls.push({k,s,area,face:f,point:this.liquid?null:point.clone()});
   }
  }
 }
 moved(p){
  return this.region!==p.g||Math.abs(this.level-p.level)>1e-5||
   Math.abs(this.sx-(p.surface?.x??0))+Math.abs(this.sz-(p.surface?.z??0))>1e-4;
 }
 nearest(point){
  const v=this.region.grid.local(point);
  let best=Infinity,index;
  for(const k of this.grid.cells){
   const d=this.centres[k].distanceToSquared(v);
   if(d<best){best=d;index=k;}
  }
  return index;
 }
 sample(point){
  const {grid:q,region:g}=this;
  if(g.grid.at(point)!==g||((point.y<=this.pocket.surfaceAt(point))!==this.liquid)||!q.cells.length)return;
  const k=this.nearest(point),velocity=new Vector3();
  for(const a of axes)velocity.addScaledVector(g.grid.axes[a],.5*(q.v[a][k]+q.v[a][k-q.stride[a]]));
  return {velocity,temperature:this.temperature(k),...this.composition?.(k)};
 }
}

export class ChamberFlow extends ChamberDomain{
 allocate(grid,field){
  this.front=null;
  this.air=field();this.steam=field();this.other=field();
  for(const name of tags)this[name]=field();
  this.transport=new GasTransport(grid,[this.air,this.steam,this.other,this.energy,...tags.map(n=>this[n])]);
 }
 initialize(p,occupied){
  const count=this.grid.cells.length;
  if(!occupied)for(const k of this.grid.cells){
   this.air[k]=p.air/count;this.steam[k]=p.steam/count;
   this.other[k]=p.other/count;this.energy[k]=p.T*p.capacity()/count;
   for(const name of tags)this[name][k]=p[name]/count;
  }
  this.sync(p);
 }
 // Reconcile the resolved distribution with the exact lumped inventories
 // after compression, passage through an orifice or a free-volume change.
 sync(p){
  const {cells}=this.grid;
  const totals=[p.air,p.steam,p.other,p.T*p.capacity(),...tags.map(n=>p[n])];
  for(let i=0;i<totals.length;i++){
   const q=this.transport.fields[i],total=totals[i];
   let sum=0;
   for(const k of cells)sum+=q[k];
   if(sum===total)continue;
   if(sum>0){
    const scale=total/sum;
    for(const k of cells)q[k]*=scale;
   }else for(const k of cells)q[k]=total/cells.length;
  }
 }
 capacity(k){return gasCapacity(this.air[k],this.steam[k],this.other[k]);}
 temperature(k){return this.energy[k]/this.capacity(k);}
 partial(k,p){
  const gasR=this.air[k]*airR+this.steam[k]*steamR+this.other[k]*(p.other?p.otherRT/p.other:0);
  return p.pressure*this.steam[k]*steamR/gasR;
 }
 inject(point,air,steam,other,sensible,packet){
  const k=this.nearest(point);
  if(packet)for(const name of tags)this[name][k]+=packet[name]??0;
  this.air[k]+=air;this.steam[k]+=steam;this.other[k]+=other;this.energy[k]+=sensible;
 }
 advance(p,dt,gravity){
  if(!this.grid.order.length&&!this.front)return;
  const {grid:q}=this,otherR=p.other?p.otherRT/p.other:0,reference=p.gasConstant*p.T/p.mass;
  const vertical=p.g.grid.axes;
  for(const k of q.cells){
   const air=this.air[k],water=this.steam[k],other=this.other[k];
   const R=(airR*air+steamR*water+otherR*other)/(air+water+other);
   const lift=buoyancy(R*this.temperature(k),reference,gravity);
   for(let a=0;a<3;a++)q.accel[a][k]=lift*vertical[a].y;
  }
  if(this.front){
   q.advance(dt,12,this.front.transfer);
   this.front.gather();
  }else this.transport.advance(dt,12);
 }
 composition(k){
  const m=this.air[k]+this.steam[k]+this.other[k];
  return {oxygenFraction:this.oxygen[k]/m,fuelFraction:this.fuel[k]/m,sootFraction:this.soot[k]/m,
   steamFraction:this.steam[k]/m};
 }
}

export function chamberFlow(p){
 let field=p.flow;
 if(!field||!sameDomain(field.region,p.g)){
  field=p.flow=new ChamberFlow(p);
 }else if(field.moved(p)){
  field.configure(p);
 }else field.sync(p);
 return field.grid.cells.length?field:null;
}

export function sameDomain(a,b){
 if(a.grid.label!==b.grid.label||a.id!==b.id||a.grid.anchor.handle!==b.grid.anchor.handle)return false;
 // A moving piston may leave the exact partition intact and still
 // change how many circulation cells fit in it.
 return a.grid.cuts===b.grid.cuts||layout(a).n.every((v,i)=>v===layout(b).n[i]);
}
