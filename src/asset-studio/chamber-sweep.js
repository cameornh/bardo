// A change in sampled fill displaces both phases. Each occupied cell
// represents an equal share of its phase. Sweep those shares through
// faces open on either side of the change, in the moving wall frame.
// There are at most 8^3 cells in a chamber.
function connect(a,b){
 a.neighbours.push(b);b.neighbours.push(a);
}

function components(nodes){
 for(const a of nodes)a.seen=false;
 const pieces=[];
 for(const a of nodes)if(!a.seen){
  const cells=[a];
  let start=0,end=0;
  a.seen=true;
  for(const b of cells){
   start+=b.old;end+=b.next;
   for(const c of b.neighbours)if(!c.seen){c.seen=true;cells.push(c);}
  }
  pieces.push({cells,start,end});
 }
 return pieces;
}

function paths(grid,next,centres){
 const nodes=[],byIndex=[];
 for(let k=0;k<next.length;k++)if(grid.fluid[k]||next[k]){
  const a=byIndex[k]={k,old:grid.fluid[k],next:next[k],neighbours:[],phi:0};
  nodes.push(a);
  for(const d of grid.stride){
   const b=byIndex[k-d];
   if(b&&(a.old&&b.old||a.next&&b.next))connect(a,b);
  }
 }
 let parts=components(nodes),joined=false;
 // A whole island can pass below the circulation resolution. Only
 // then bridge to the closest sample in the same pressure compartment.
 for(const {cells,start,end} of parts)if(!start||!end){
  let best=Infinity,u,v;
  for(const a of cells)for(const b of nodes)if(start?b.next:b.old){
   const distance=centres[a.k].distanceToSquared(centres[b.k]);
   if(distance<best){best=distance;u=a;v=b;}
  }
  if(!u.neighbours.includes(v))connect(u,v);
  joined=true;
 }
 if(joined)parts=components(nodes);
 for(const {cells,start,end} of parts)solve(cells,start/end);
 return nodes;
}

// Least squared volume transport subject to continuity. The graph
// Laplacian has a constant null mode and a zero-sum right hand side.
// This potential describes displacement only, never an extra force.
function solve(cells,ratio){
 const n=cells.length;
 // Compact edges once. Every interior face contributes equal and
 // opposite divergence and one squared difference to the denominator.
 const phi=new Float64Array(n),r=phi.slice(),dir=phi.slice(),lap=phi.slice();
 let norm=0,edges=0;
 for(let i=0;i<n;i++){
  const a=cells[i];
  a.index=i;edges+=a.neighbours.length;
  dir[i]=r[i]=a.old-a.next*ratio;
  norm+=r[i]*r[i];
 }
 const pair=new Uint16Array(edges);
 let at=0;
 for(let i=0;i<n;i++)for(const b of cells[i].neighbours)if(b.index>i){
  pair[at++]=i;pair[at++]=b.index;
 }
 for(let it=0;norm>1e-24&&it<n;it++){
  lap.fill(0);
  let product=0;
  for(let i=0;i<edges;i+=2){
   const u=pair[i],v=pair[i+1],d=dir[u]-dir[v];
   lap[u]+=d;lap[v]-=d;product+=d*d;
  }
  if(!(product>0))break;
  const step=norm/product;
  let next=0;
  for(let i=0;i<n;i++){
   phi[i]+=step*dir[i];
   r[i]-=step*lap[i];
   next+=r[i]*r[i];
  }
  const beta=next/norm;
  for(let i=0;i<n;i++)dir[i]=r[i]+beta*dir[i];
  norm=next;
 }
 for(let i=0;i<n;i++)cells[i].phi=phi[i];
}

// Send old material first. Only a sweep larger than a cell can require
// some of the inflow to travel on in the same step. Downhill order
// makes this conservative and positive even after a large fill change.
function transport(nodes,size){
 nodes.sort((a,b)=>b.phi-a.phi);
 for(const a of nodes){
  let out=0,incoming=0;
  a.links=[];
  for(const b of a.neighbours){
   const d=a.phi-b.phi;
   if(d>0){a.links.push({j:b.k,w:d});out+=d;}
   else incoming-=d;
  }
  for(const link of a.links)link.w/=out;
  a.give=a.next?Math.min(1,out):1;
  a.pass=a.next?(incoming?Math.min(1,Math.max(0,out-a.old)/incoming):0):1;
 }
 const gain=new Float64Array(size);
 return (src,dst,offset=0)=>{
  gain.fill(0);
  for(const a of nodes){
   const k=a.k,own=a.old?src[k-offset]:0,received=gain[k];
   const send=a.give*own+a.pass*received;
   dst[k]=(1-a.give)*own+(1-a.pass)*received;
   for(const {j,w} of a.links)gain[j]+=w*send;
  }
 };
}

function kinetic(grid,volume){
 let sum=0;
 for(let a=0;a<3;a++)for(const k of grid.faces[a])sum+=grid.v[a][k]**2;
 return sum*volume/grid.cells.length;
}

export function configurePhase(field,next,volume){
 const {grid:q,centres}=field;
 const configure=()=>q.configure((x,y,z)=>!next[q.index(x,y,z)]);
 const changed=field.volume&&q.cells.length&&next.includes(1)&&q.fluid.some((v,k)=>v!==next[k]);
 const previous=field.volume;
 field.volume=volume;
 if(!changed){configure();return false;}
 const nodes=paths(q,next,centres);
 const carry=transport(nodes,next.length);
 const weight=new Float64Array(next.length);
 carry(q.fluid,weight);
 if(field.liquid){
  const t=field.temperatureK;
  carry(t,t);
  for(const a of nodes)if(a.next)t[a.k]/=weight[a.k];
 }else for(const values of field.transport.fields)carry(values,values);

 // Each face owns two half cells. Carry both with the same fractions
 // and recombine at the receiver. The boundary takes blocked impulse.
 const before=kinetic(q,previous);
 if(before){
  const left=new Float64Array(next.length),right=left.slice();
  for(let a=0;a<3;a++){
   const v=q.v[a],d=q.stride[a];
   carry(v,right);carry(v,left,d);
   for(const {k} of nodes)if(next[k]&&next[k+d])
    v[k]=(right[k]+left[k+d])/(weight[k]+weight[k+d]);
  }
 }
 configure(); // closes faces, clears old pressure and projects the new velocity
 const after=kinetic(q,volume);
 if(after>before){
  const scale=Math.sqrt(before/after);
  for(let a=0;a<3;a++)for(const k of q.faces[a])q.v[a][k]*=scale;
 }
 return true;
}
