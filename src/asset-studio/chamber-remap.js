import {ChamberFlow,chamberFlow,sameDomain} from './chamber-flow.js';
import {bathFlow} from './bath-flow.js';
import {tags} from './gas-combustion.js';
import {obliqueAxes,obliqueBox} from './chamber-overlap.js';

const scalars=['air','steam','other','energy',...tags];

// Keep coordinates on the wall during rigid motion. If that collider
// disappears, the two grids only have world space in common.
function local(from,to,k){
 const a=from.region.grid,b=to.grid,x=from.centres[k];
 return a.anchor.handle===b.anchor.handle?x:b.local(a.world(x.clone()));
}

function distance(point,region){
 let best=Infinity;
 for(const {lo,hi} of region.cells){
  let d=0;
  for(let i=0;i<3;i++){
   const x=point.getComponent(i);
   d+=Math.max(0,lo[i]-x,x-hi[i])**2;
  }
  best=Math.min(best,d);
  if(!best)break;
 }
 return Math.sqrt(best);
}

// The exact partition (including liquid displacement) sets each share
// of the old free volume. Assign equal-volume gas samples to those shares
// from the interior out. Only split the boundary layer. This keeps a
// uniform mixture uniform even for a divider between sample centres.
function divide(flow,shares){
 const cells=flow.grid.cells;
 const order=shares.slice().sort((a,b)=>a.f-b.f);
 const samples=cells.map(k=>{
  const point=local(flow,order[0].target,k);
  return {k,left:1,d:order.map(s=>distance(point,s.target))};
 });
 for(let i=0;i<order.length;i++){
  const s=order[i],weights=s.weights=new Float64Array(flow.energy.length);
  if(i===order.length-1){
   for(const sample of samples)weights[sample.k]=sample.left;
   break;
  }
  for(const a of samples){
   let next=Infinity;
   for(let j=i+1;j<a.d.length;j++)next=Math.min(next,a.d[j]);
   a.score=a.d[i]-next;
  }
  samples.sort((a,b)=>a.score-b.score);
  let need=cells.length*s.f;
  for(let start=0;need>0&&start<samples.length;){
   let end=start,total=0;
   while(end<samples.length&&samples[end].score-samples[start].score<1e-9)total+=samples[end++].left;
   const fraction=total?Math.min(1,need/total):0;
   for(;start<end;start++){
    const a=samples[start];
    weights[a.k]=a.left*fraction;
    a.left-=weights[a.k];
   }
   need-=total*fraction;
  }
 }
}

// Snapshot *before* reusing any pocket. Gas enthalpy offsets travel
// with their respective species. Bubbles have their own point transfer.
export function chamberShares(p,parts){
 const total=[...parts.values()].reduce((a,b)=>a+b,0);
 const shares=Array.from(parts,([target,v])=>({target,p,f:v/total}));
 const changed=shares.length>1||!sameDomain(p.g,shares[0].target);
 const flow=changed&&p.flow?chamberFlow(p):null;
 if(flow&&shares.length>1)divide(flow,shares);
 for(const s of shares){
  const {weights,f}=s;
  s.changed=changed;
  s.flow=flow;
  s.bath=changed?p.bath:null;
  s.fill=p.fill;
  const state=s.state={V:p.V*f};
  for(const name of scalars){
   if(weights){
    let amount=0;
    for(const k of flow.grid.cells)amount+=weights[k]*flow[name][k];
    state[name]=amount;
   }else state[name]=(name==='energy'?p.T*p.capacity():p[name])*f;
  }
  state.waterRef=p.waterRef*(p.steam?state.steam/p.steam:f);
  const other=p.other?state.other/p.other:f;
  state.otherRef=p.otherRef*other;
  state.otherRT=p.otherRT*other;
 }
 return shares;
}

// Use the same intersection for circulation samples and pressure cells.
function stencil(field,point,h,axes){
 const {grid,origin}=field,w=grid.h,r=h/2;
 const rotated=axes&&obliqueBox(point,[r,r,r],axes);
 const spans=origin.map((a,i)=>{
  const lo=(rotated?rotated.lo[i]:point.getComponent(i)-r)-a;
  const hi=(rotated?rotated.hi[i]:point.getComponent(i)+r)-a,row=[];
  for(let j=Math.max(0,Math.floor(lo/w));j<grid.shape[i]&&j*w<hi;j++){
   const d=Math.min((j+1)*w,hi)-Math.max(j*w,lo);
   if(d>1e-10)row.push([j,d]);
  }
  return row;
 });
 const links=[];
 for(const [x,a] of spans[0])for(const [y,b] of spans[1])for(const [z,c] of spans[2]){
  const k=grid.index(x,y,z);
  if(!grid.fluid[k])continue;
  const v=rotated?rotated.overlap(field.centres[k].toArray(),[w/2,w/2,w/2]):a*b*c;
  if(v>0)links.push([k,v]);
 }
 return links;
}

// Transfer the relative roll in the wall frame. Average the old
// staggered faces at cell centres, then reconstruct only shared faces.
// A pressure projection enforces the new impermeable boundaries. Limit
// roundoff and interpolation gain by the incoming kinetic energy in the
// flow model's constant-density approximation, including cut cells.
function circulation(to,donors){
 const q=to.grid,weight=new Float64Array(q.p.length),momentum=q.v.map(()=>weight.slice());
 let available=0;
 for(const {from,k,links,fraction,volume} of donors){
  const {v,stride,cells}=from.grid,m=volume*fraction/cells.length;
  let u=v.map((field,a)=>{
   const lo=field[k-stride[a]],hi=field[k];
   available+=m*.5*(lo*lo+hi*hi);
   return .5*(lo+hi);
  });
  const old=from.region.grid,next=to.region.grid;
  if(old.anchor.handle!==next.anchor.handle)
   u=next.axes.map(n=>old.axes.reduce((s,b,i)=>s+u[i]*n.dot(b),0));
  let sum=0;
  for(const [,v] of links)sum+=v;
  for(const [j,v] of links){
   const w=m*v/sum;
   weight[j]+=w;
   for(let a=0;a<3;a++)momentum[a][j]+=w*u[a];
  }
 }
 if(!available)return;
 for(let a=0;a<3;a++)for(const k of q.faces[a]){
  const j=k+q.stride[a],m=weight[k]+weight[j];
  if(m)q.v[a][k]=(momentum[a][k]+momentum[a][j])/m;
 }
 q.project(32);q.p.fill(0);
 const volume=to.liquid?to.pocket.fill:to.pocket.V;
 let energy=0;
 for(let a=0;a<3;a++)for(const k of q.faces[a])energy+=q.v[a][k]**2;
 energy*=volume/q.cells.length;
 if(energy>available){
  const scale=Math.sqrt(available/energy);
  for(let a=0;a<3;a++)for(const k of q.faces[a])q.v[a][k]*=scale;
 }
}

// Normalize outgoing weights per donor. A cell swept by the wall
// hands off to the nearest fluid. A newly exposed cell takes a share
// from its closest donor, so opening a gap cannot create gas or vacuum.
function redistribute(to,shares,liquid){
 const cells=to.grid.cells,covered=new Float64Array(to.energy.length),donors=[];
 for(const s of shares){
  const from=liquid?s.bath:s.flow;
  if(!from?.grid.cells.length)continue;
  const axes=obliqueAxes(from.region.grid,to.region.grid);
  for(const k of from.grid.cells){
   const fraction=liquid?1:s.weights?.[k]??s.f;
   if(!fraction)continue;
   const point=local(from,to.region,k);
   if(liquid&&s.f<1&&to.region.grid.at(to.region.grid.world(point.clone()))!==to.region)continue;
   const links=stencil(to,point,from.grid.h,axes);
   if(!links.length)links.push([to.nearest(to.region.grid.world(point.clone())),to.grid.h**3]);
   for(const [j,v] of links)covered[j]+=v;
   donors.push({from,k,point,links,fraction,volume:liquid?s.fill:s.state.V/s.f});
  }
 }
 if(!donors.length)return;
 for(const j of cells)if(!covered[j]){
  let best=Infinity,nearest;
  for(const d of donors){
   const dist=d.point.distanceToSquared(to.centres[j]);
   if(dist<best){best=dist;nearest=d;}
  }
  nearest.links.push([j,to.grid.h**3]);
 }
 circulation(to,donors);
 if(liquid){covered.fill(0);to.temperatureK.fill(0);}
 else for(const name of scalars)to[name].fill(0);
 for(const {from,k,links,fraction} of donors){
  let sum=0;
  for(const [,v] of links)sum+=v;
  for(const [j,v] of links){
   if(liquid){
    covered[j]+=v;
    to.temperatureK[j]+=v*from.temperatureK[k];
   }else{
    const w=fraction*v/sum;
    for(const name of scalars)to[name][j]+=w*from[name][k];
   }
  }
 }
 if(liquid){
  for(const j of cells)to.temperatureK[j]/=covered[j];
 }else{
  // A pocket below the flow resolution only has a bulk inventory.
  for(const s of shares)if(!s.flow)for(const name of scalars){
   for(const j of cells)to[name][j]+=s.state[name]/cells.length;
  }
  to.sync(to.pocket);
 }
}

export function restoreLayers(p,shares){
 if(!shares.some(s=>s.changed))return;
 p.flow=null;p.bath=null;
 if(shares.some(s=>s.flow)){
  const flow=p.flow=new ChamberFlow(p);
  if(flow.grid.cells.length)redistribute(flow,shares,false);
 }
 if(shares.some(s=>s.bath)){
  const bath=bathFlow(p);
  if(bath){
   redistribute(bath,shares,true);
   bath.restoreTemperature(p);
  }
 }
}
