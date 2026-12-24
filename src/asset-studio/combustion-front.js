import {CurrentGrid} from './current-grid.js';
import {dryAir,GasTransport} from './gas-transport.js';
import {OXYGEN_ENERGY} from './material-air.js';
import {tags} from './gas-combustion.js';

const names=['air','steam','other','energy',...tags];
const {floor}=Math;

// Keep momentum and pressure at the chamber scale. Advect each scalar
// only once, on subcells. A linear interpolation of each normal face
// speed preserves both its integrated flux and the parent divergence.
export class CombustionFront{
 constructor(flow,n){
  this.parent=flow;this.n=n;
  const q=flow.grid;
  const g=this.grid=new CurrentGrid(...q.shape.map(x=>x*n),q.h/n,dryAir,{open:q.open});
  const count=g.p.length;
  const parent=this.index=new Int32Array(count);
  this.fraction=q.stride.map(()=>new Float64Array(count));
  g.configure((x,y,z)=>{
   const k=g.index(x,y,z),j=q.index(floor(x/n),floor(y/n),floor(z/n));
   parent[k]=j;
   this.fraction[0][k]=(1+x%n)/n;this.fraction[1][k]=(1+y%n)/n;this.fraction[2][k]=(1+z%n)/n;
   return !q.fluid[j];
  });
  this.mask=q.fluid.slice();
  this.children=q.cells.map(j=>({j,keys:[]}));
  const byIndex=this.byIndex=[];
  for(const b of this.children)byIndex[b.j]=b.keys;
  for(const k of g.cells)byIndex[parent[k]].push(k);
  this.walls=[];
  for(const {s,area,face,k} of flow.walls){
   const axes=flow.region.grid.axes;
   const a=axes.findIndex(v=>Math.abs(v.dot(face.normal))>.99);
   const side=axes[a].dot(face.normal)>0?1:1/n;
   for(const i of byIndex[k])if(this.fraction[a][i]===side)this.walls.push({k:i,s,area:area/(n*n)});
  }
  this.released=new Float64Array(count);
  this.transport=new GasTransport(g,names.map(name=>this[name]=new Float64Array(count)));
  this.transfer=dt=>{
   let rate=0;
   for(const k of g.cells){
    const j=parent[k];
    const nu=g.visc[k]=q.visc[j];
    let speed=0;
    for(let a=0;a<3;a++){
     const u=q.v[a],minus=u[j-q.stride[a]],plus=u[j];
     g.v[a][k]=minus+(plus-minus)*this.fraction[a][k];
     speed+=Math.max(Math.abs(plus),Math.abs(minus));
    }
    rate=Math.max(rate,(speed+6*nu/(.72*g.h))/g.h);
   }
   const steps=Math.max(1,Math.ceil(rate*dt/.9));
   for(let i=0;i<steps;i++)this.transport.transfer(dt/steps);
  };
 }
 temperature(k){return this.energy[k]/(718*this.air[k]+1450*this.steam[k]+900*this.other[k]);}
 // After port, phase and wall exchange, preserve existing gradients
 // when removing inventory. Apply new material over its parent cell.
 sync(){
  this.released.fill(0);
  for(const name of names){
   const a=this[name],b=this.parent[name];
   for(const {j,keys} of this.children){
    let sum=0;
    for(const k of keys)sum+=a[k];
    if(sum===b[j])continue;
    if(b[j]>sum){
     const add=(b[j]-sum)/keys.length;
     for(const k of keys)a[k]+=add;
    }else{
     const factor=b[j]/sum;
     for(const k of keys)a[k]*=factor;
    }
   }
  }
 }
 gather(){
  for(const name of names){
   const a=this[name],b=this.parent[name];
   for(const {j,keys} of this.children){
    let sum=0;
    for(const k of keys)sum+=a[k];
    b[j]=sum;
   }
  }
 }
}

export function reactingGas(p,flow){
 if(!flow)return;
 // Bound the live scalar volume to about 5,000 cells and leave
 // negligible tails (less than 0.05 K of available heat) on the coarse grid.
 if(Math.min(p.chemical,p.oxygen*OXYGEN_ENERGY)<p.capacity()*.05){
  flow.front=null;return flow;
 }
 const n=p.refinement??Math.min(4,Math.max(2,floor(Math.cbrt(5000/flow.grid.cells.length))));
 const f=flow.front;
 if(!f||f.n!==n||f.mask.some((x,k)=>x!==flow.grid.fluid[k]))flow.front=new CombustionFront(flow,n);
 flow.front.sync();
 return flow.front;
}
