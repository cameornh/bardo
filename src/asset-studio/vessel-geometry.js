import {Quaternion,Vector3} from 'three';

// Work on the union of nearby solid colliders. Plane coordinates keep even
// sub-millimetre slits explicit. Samples are only needed for curved or skew
// surfaces. The resolution bound applies to one neighbourhood, never the sea.
const xyz=[0,1,2],axis=i=>new Vector3().setComponent(i,1);
const vec=p=>new Vector3().copy(p);
const epsilon=1e-5,limit=36;
const frame=q=>xyz.map(i=>axis(i).applyQuaternion(q));
const extent=(axes,h,i)=>axes.reduce((v,n,j)=>v+Math.abs(n.getComponent(i))*h.getComponent(j),0);

function shape(c,R,origin,inverse){
 const p=vec(c.translation()).sub(origin).applyQuaternion(inverse);
 const axes=frame(inverse.clone().multiply(new Quaternion().copy(c.rotation())).normalize());
 const box=c.shapeType()===R.ShapeType.Cuboid;
 const aligned=box&&axes.every(a=>Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))>1-1e-9);
 const h=box?vec(c.halfExtents()):null;
 let half;
 if(box)half=xyz.map(i=>extent(axes,h,i));
 else if([R.ShapeType.Ball,R.ShapeType.Capsule,R.ShapeType.Cylinder,R.ShapeType.Cone].includes(c.shapeType())){
  const type=c.shapeType();
  half=xyz.map(i=>{
   if(type===R.ShapeType.Ball)return c.radius();
   const a=Math.abs(axes[1].getComponent(i));
   const radial=type===R.ShapeType.Capsule?1:Math.sqrt(Math.max(0,1-a*a));
   return c.radius()*radial+c.halfHeight()*a;
  });
 }else{
  const v=c.vertices();
  if(!v?.length)return;
  half=[0,0,0];
  for(let k=0;k<v.length;k+=3)for(const i of xyz){
   const d=axes.reduce((x,n,j)=>x+v[k+j]*n.getComponent(i),0);
   half[i]=Math.max(half[i],Math.abs(d));
  }
 }
 const bounds=half.map((w,i)=>[p.getComponent(i)-w,p.getComponent(i)+w]);
 return {bounds,aligned};
}

function planes(shapes,i){
 const cuts=[],samples=[];
 for(const s of shapes){
  const [a,b]=s.bounds[i];
  cuts.push(a,b);
  if(!s.aligned)for(let j=1;j<16;j++)samples.push(a+(b-a)*j/16);
 }
 const result=[];
 for(const x of cuts.sort((a,b)=>a-b))if(!result.length||x-result.at(-1)>epsilon)result.push(x);
 // Keep exact wall faces ahead of optional quadrature samples.
 if(result.length>limit-1)return;
 for(const x of samples){
  if(result.length===limit-1)break;
  if(result.every(y=>Math.abs(y-x)>epsilon))result.push(x);
 }
 result.sort((a,b)=>a-b);
 const span=result.at(-1)-result[0];
 return [result[0]-span,...result,result.at(-1)+span];
}

function index(cuts,x){
 if(x<cuts[0]||x>=cuts.at(-1))return -1;
 let a=0,b=cuts.length-1;
 while(a+1<b){
  const j=(a+b)>>1;
  if(cuts[j]<=x)a=j;else b=j;
 }
 return a;
}

function throughPermeability(sites){
 const m=sites?.[0]?.material;
 const connected=Math.max(0,((m?.porosity??0)-.2)/.8);
 return connected*connected*(m?.permeability??0);
}

function raster(grid,shapes){
 const {cuts,n,stride,solid,world}=grid;
 const point=new Vector3();
 for(const s of shapes){
  const lo=xyz.map(i=>index(cuts[i],s.bounds[i][0]+epsilon*.5));
  const hi=xyz.map(i=>index(cuts[i],s.bounds[i][1]-epsilon*.5));
  for(let k=lo[2];k<=hi[2];k++)for(let j=lo[1];j<=hi[1];j++)for(let i=lo[0];i<=hi[0];i++){
   const id=i+n[0]*j+stride[2]*k;
   if(!s.aligned){
    point.set((cuts[0][i]+cuts[0][i+1])/2,(cuts[1][j]+cuts[1][j+1])/2,(cuts[2][k]+cuts[2][k+1])/2);
    if(!s.c.containsPoint(world(point)))continue;
   }
   // For overlapping material, the least permeable solid controls the seal.
   if(!solid[id]||solid[id].permeability>s.permeability)solid[id]=s;
  }
 }
}

// Morphological opening at a sequence of diameters. Rank a cell by the
// largest empty cube that can cover it, not by the width of the cell itself.
// Query occupancy and mark coverage in O(1) per box with corner sums.
function clearance({cuts,n,solid}){
 const [nx,ny,nz]=n,s=nx+1,t=s*(ny+1);
 const integral=new Int32Array(t*(nz+1)),cover=new Int32Array(integral.length);
 const rank=new Int16Array(solid.length).fill(-1);
 let left=0;
 for(let z=0,k=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,k++){
  if(solid[k])integral[x+s*y+t*z]=1;
  else left++;
 }
 function sum(a){
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++){
   let row=0;
   for(let i=s*y+t*z,end=i+nx;i<end;i++){
    row+=a[i];
    a[i]=row+(y?a[i-s]:0)+(z?a[i-t]:0)-(y&&z?a[i-s-t]:0);
   }
  }
 }
 sum(integral);
 // Use the spare row/column/plane as the zero prefix before each axis.
 for(let r=0;left&&r<=40;r++){
  const d=2**(1-r/2);
  const [xs,ys,zs]=cuts.map(c=>{
   // Anchor at either wall. Otherwise a thin slice at the high end of
   // an empty chamber could falsely become a throat across its full width.
   const pairs=[];
   for(let i=0;i<c.length-1;i++){
    let j=i+1;
    while(j<c.length&&c[j]-c[i]<d)j++;
    if(j<c.length)pairs.push(i,j);
    j=i;
    while(j>=0&&c[i+1]-c[j]<d)j--;
    if(j>=0&&c[i]-c[j]>=d)pairs.push(j,i+1);
   }
   return pairs;
  });
  if(!xs.length||!ys.length||!zs.length)continue;
  cover.fill(0);
  // A whole row of box queries shares four prefix rows and four
  // difference rows. Keep the inner loop on flat numeric coordinates.
  for(let iz=0;iz<zs.length;iz+=2)for(let iy=0;iy<ys.length;iy+=2){
   const y=ys[iy]*s,v=ys[iy+1]*s,z=zs[iz]*t,w=zs[iz+1]*t;
   const b=y?y-s:s*ny,c=z?z-t:t*nz,j=v-s,k=w-t;
   const jk=j+k,bk=b+k,jc=j+c,bc=b+c;
   for(let ix=0;ix<xs.length;ix+=2){
    const x=xs[ix],u=xs[ix+1],a=x?x-1:nx,i=u-1;
    if(integral[i+jk]-integral[a+jk]-integral[i+bk]-integral[i+jc]
      +integral[a+bk]+integral[a+jc]+integral[i+bc]-integral[a+bc])continue;
    cover[x+y+z]++;cover[u+y+z]--;cover[x+v+z]--;cover[u+v+z]++;
    cover[x+y+w]--;cover[u+y+w]++;cover[x+v+w]++;cover[u+v+w]--;
   }
  }
  sum(cover);
  for(let z=0,k=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,k++){
   if(rank[k]<0&&cover[x+s*y+t*z]){rank[k]=r;left--;}
  }
 }
 return rank;
}

// Flood from wide spaces into narrow necks. A broad saddle belongs to
// one well-mixed volume. A constriction retains two pressure unknowns.
// The padded exterior is reservoir 0, solid is -1.
function partition(grid){
 const {n,stride,solid}=grid;
 const rank=clearance(grid),label=new Int32Array(rank.length).fill(-1);
 const levels=[],peak=[-Infinity],parent=[0];
 const root=k=>parent[k]===k?k:parent[k]=root(parent[k]);
 for(let i=0;i<rank.length;i++)if(!solid[i]){
  if(rank[i]<0||n.some((m,j)=>Math.floor(i/stride[j])%m===0||Math.floor(i/stride[j])%m===m-1))label[i]=0;
  else (levels[rank[i]]??=[]).push(i);
 }
 const steps=stride.flatMap(i=>[i,-i]);
 for(const [r,level] of levels.entries())for(const i of level??[]){
  if(label[i]!==-1)continue;
  const cells=[i],touch=new Set();
  label[i]=-2;
  for(const k of cells)for(const step of steps){
   const j=k+step;
   if(label[j]>=0)touch.add(root(label[j]));
   else if(label[j]===-1&&rank[j]===r){label[j]=-2;cells.push(j);}
  }
  let id;
  if(!touch.size){
   id=peak.length;peak.push(r);parent.push(id);
  }else{
   for(const j of touch)if(id==null||peak[j]<peak[id])id=j;
   // Four half-octaves = a throat one quarter of the smaller chamber.
   for(const j of touch)if(r-peak[j]<=4)parent[j]=id;
  }
  for(const k of cells)label[k]=id;
 }
 for(let i=0;i<label.length;i++)if(label[i]>0)label[i]=root(label[i]);
 return label;
}

// CDF of height in a rotated rectangular cell. In local coordinates the
// vertical projection is a sum of independent uniform intervals.
function below(cell,y){
 const {bottom,top,spans}=cell;
 if(y<=bottom)return 0;
 if(y>=top)return 1;
 const h=y-bottom,[a,b,c]=spans;
 if(!b)return h/a;
 if(!c)return (h*h-Math.max(0,h-a)**2-Math.max(0,h-b)**2)/(2*a*b);
 const cube=x=>Math.max(0,x)**3;
 return (h**3-cube(h-a)-cube(h-b)-cube(h-c)+cube(h-a-b)+cube(h-a-c)+cube(h-b-c))/(6*a*b*c);
}
export function filled(g,y){
 let v=0;
 for(const cell of g.cells)v+=cell.volume*below(cell,y);
 return v;
}
export function waterline(g,volume){
 let a=g.bottom,b=g.top;
 if(volume<=0)return a;
 if(volume>=g.volume)return b;
 if(g.cells.length===1&&g.cells[0].spans.length===1)return a+(b-a)*volume/g.volume;
 for(let j=0;j<23;j++){
  const mid=(a+b)*.5;
  if(filled(g,mid)<volume)a=mid;
  else b=mid;
 }
 return (a+b)*.5;
}

function region(grid,id){
 return {grid,id,cells:[],center:new Vector3(),volume:0,bottom:Infinity,top:-Infinity,
  faces:[],ports:[],leak:0,largest:0};
}
function surfaces(grid){
 const {label,solid,n,stride,axes,cuts,world,regions}=grid;
 // Local occupancy survives rigid motion. Face accumulators and all
 // world-space heights, normals, port rises and load points do not.
 const contacts=new Map();
 for(const k of grid.interior){
  const id=label[k];
  const g=regions[id]??=region(grid,id);
  const ijk=xyz.map(i=>Math.floor(k/stride[i])%n[i]);
  const lo=xyz.map(i=>cuts[i][ijk[i]]),hi=xyz.map(i=>cuts[i][ijk[i]+1]);
  const widths=hi.map((x,i)=>x-lo[i]),volume=widths[0]*widths[1]*widths[2];
  const center=world(new Vector3(...widths.map((w,i)=>lo[i]+w*.5)));
  const spans=widths.map((x,i)=>x*Math.abs(axes[i].y)).filter(x=>x>1e-8);
  const height=spans.reduce((x,y)=>x+y,0);
  g.cells.push({lo,hi,center,volume,spans,bottom:center.y-height/2,top:center.y+height/2});
  g.bottom=Math.min(g.bottom,center.y-height/2);g.top=Math.max(g.top,center.y+height/2);
  g.volume+=volume;g.center.addScaledVector(center,volume);
  for(const i of xyz)for(const sign of [-1,1]){
   const step=sign*stride[i];
   let j=k+step;
   if(label[j]===id)continue;
   const area=volume/widths[i],normal=axes[i].clone().multiplyScalar(sign);
   const point=center.clone().addScaledVector(normal,widths[i]/2);
   let resistance=0;
   if(solid[j]){
    const {record,sites}=solid[j];
    // Integrate distributed loads once per oriented collider face. The
    // pressure resultant at the area centroid preserves its moment.
    let patches=contacts.get(solid[j]);
    if(!patches)contacts.set(solid[j],patches=new Map());
    const key=id*6+2*i+Number(sign>0);
    let patch=patches.get(key);
    if(!patch){
     patch={record,sites,normal,panels:[],bounds:solid[j].bounds,point:new Vector3(),area:0};
     patches.set(key,patch);g.faces.push(patch);
    }
    patch.point.addScaledVector(point,area);patch.area+=area;
    patch.panels.push({point,area,spans:widths.map((d,a)=>a===i?0:d)});
    // Consecutive porous layers act in series. Never terminate the search
    // inside a wall or let a permeable liner bypass an impermeable backing.
    while(solid[j]){
     const {permeability}=solid[j];
     if(!permeability)break;
     const a=Math.floor(j/stride[i])%n[i];
     resistance+=(cuts[i][a+1]-cuts[i][a])/permeability;
     j+=step;
    }
    if(solid[j]||label[j]===id)continue;
   }
   const target=label[j];
   if(target&&target<id)continue;
   const entry=ijk[i]+Number(sign>0),exit=Math.floor(j/stride[i])%n[i]+Number(sign<0);
   const far=point.clone().addScaledVector(normal,Math.abs(cuts[i][entry]-cuts[i][exit]));
   const rise=height-widths[i]*Math.abs(normal.y);
   const port={source:g,target,area,normal,point,far,resistance,rise};
   g.ports.push(port);
   if(!target){
    if(!resistance)g.leak+=area;
    if(area>g.largest){g.largest=area;g.outlet=far;g.jet=normal;}
   }
  }
 }
 for(const g of regions)if(g){
  g.center.divideScalar(g.volume);
  for(const patch of g.faces)patch.point.divideScalar(patch.area);
  for(const port of g.ports)port.destination=regions[port.target];
 }
}

function pose(b){
 return {p:b.translation(),q:b.rotation(),count:b.numColliders()};
}
// Scalar shape setters can change Rapier's dimensions without replacing
// its JS shape object. Read those dimensions directly, in the body frame.
function localShape(c,R){
 const type=c.shapeType(),T=R.ShapeType;
 const box=type===T.Cuboid;
 const tall=type===T.Capsule||type===T.Cylinder||type===T.Cone;
 return {geometry:c.shape,offset:c.translationWrtParent(),rotation:c.rotationWrtParent(),
  half:box?vec(c.halfExtents()):null,radius:tall||type===T.Ball?c.radius():null,
  height:tall?c.halfHeight():null};
}

function unchangedShape(s){
 const {c,offset,rotation,record,slot,sites}=s;
 if(!c.isValid()||!c.isEnabled()||c.isSensor()||c.shape!==s.geometry||
    sites!==record.field?.mapping[slot]||s.permeability!==throughPermeability(sites))return false;
 const p=c.translationWrtParent(),q=c.rotationWrtParent();
 return p&&offset&&q&&rotation&&p.x===offset.x&&p.y===offset.y&&p.z===offset.z&&
  q.x===rotation.x&&q.y===rotation.y&&q.z===rotation.z&&q.w===rotation.w&&
  (!s.half||s.half.equals(c.halfExtents()))&&(s.radius===null||s.radius===c.radius())&&
  (s.height===null||s.height===c.halfHeight());
}
export function changed(grid){
 for(const [b,{p,q,count}] of grid.bodies){
  if(!b.isValid()||b.numColliders()!==count)return true;
  const a=b.translation(),r=b.rotation();
  if(Math.abs(a.x-p.x)+Math.abs(a.y-p.y)+Math.abs(a.z-p.z)
   +Math.abs(r.x-q.x)+Math.abs(r.y-q.y)+Math.abs(r.z-q.z)+Math.abs(r.w-q.w)>epsilon)return true;
 }
 return !grid.shapes.every(unchangedShape);
}

// The broad phase supplies a bounded set of candidate walls. Unrelated
// distant assemblies get their own coordinate frames and plane budgets.
const identity=new Quaternion();
export function candidates(sim,records,seed){
 const entries=[];
 sim.world.collidersWithAabbIntersectingAabb(seed,new Vector3(1.6,1.6,1.6),c=>{
  const record=records.get(c.parent()?.handle);
  if(record&&!c.isSensor()&&c.isEnabled())entries.push({record,c});
  return entries.length<512;
 });
 if(!entries.length||entries.length>=512)return [];
 if(entries.length===1&&entries[0].c.shapeType()!==sim.R.ShapeType.TriMesh)return [];
 // Group overlapping bounds before spending any plane budget. A moving
 // object in the vicinity of a vessel mustn't displace its fine seams.
 const groups=[];
 entries.sort((a,b)=>a.c.handle-b.c.handle);
 for(const e of entries){
  const a=shape(e.c,sim.R,seed,identity);
  if(!a)continue;
  const bounds=a.bounds,items=[e];
  let margin=Math.max(...bounds.map(([lo,hi])=>hi-lo))*.25;
  for(let j=groups.length-1;j>=0;j--){
   const other=groups[j];
   const reach=Math.max(margin,other.margin);
   if(bounds.some(([lo,hi],i)=>lo>other.bounds[i][1]+reach||hi<other.bounds[i][0]-reach))continue;
   margin=reach;
   items.push(...other.items);
   for(const i of xyz){
    bounds[i][0]=Math.min(bounds[i][0],other.bounds[i][0]);
    bounds[i][1]=Math.max(bounds[i][1],other.bounds[i][1]);
   }
   groups.splice(j,1);
   j=groups.length;
  }
  groups.push({bounds,items,margin});
 }
 const local=groups.flatMap(({bounds,items})=>bounds.every(([a,b])=>a<=0&&b>=0)?items:[]);
 if(local.length===1&&local[0].c.shapeType()!==sim.R.ShapeType.TriMesh)return [];
 local.sort((a,b)=>Number(b.record.body.isFixed())-Number(a.record.body.isFixed())||
  Number(b.c.shapeType()===sim.R.ShapeType.Cuboid)-Number(a.c.shapeType()===sim.R.ShapeType.Cuboid)||a.c.handle-b.c.handle);
 return local;
}

// A moving plane can change area and volume without opening a passage.
// Reuse the partition only if the occupancy and *every* interval's
// clearance class are identical. A newly resolvable seam always refloods.
function samePartition(a,b){
 if(!a||a.n.some((n,i)=>n!==b.n[i]))return false;
 for(let i=0;i<a.solid.length;i++)if(!!a.solid[i]!==!!b.solid[i])return false;
 const rank=x=>Math.max(0,Math.ceil(2-2*Math.log2(x)));
 for(const i of xyz){
  const x=a.cuts[i],y=b.cuts[i];
  for(let j=1;j<x.length;j++)for(let k=0;k<j;k++){
   if(rank(x[j]-x[k])!==rank(y[j]-y[k]))return false;
  }
 }
 return true;
}

export function voids(sim,entries,previous){
 const anchor=entries[0].c,origin=vec(anchor.translation());
 const q=new Quaternion().copy(anchor.rotation()).normalize(),axes=frame(q),inverse=q.clone().invert();
 // A compound has just one transform. Reuse the exact local planes and
 // component labels even for empty space. Multiple bodies (including a
 // separately moving lid) must still be rasterized in the anchor frame.
 const rigid=previous?.bodies.size===1&&previous.shapes.length===entries.length&&
  previous.shapes.every((s,i)=>s.c===entries[i].c&&s.record===entries[i].record&&
   s.record.body===entries[0].record.body&&unchangedShape(s));
 const bodies=new Map(),shapes=rigid?previous.shapes:[];
 if(rigid){
  const b=entries[0].record.body;
  bodies.set(b,pose(b));
 }else for(const {c,record} of entries){
  const s=shape(c,sim.R,origin,inverse);
  if(!s)continue;
  const b=record.body;
  if(!bodies.has(b))bodies.set(b,pose(b));
  let j=0;
  while(j<b.numColliders()&&b.collider(j).handle!==c.handle)j++;
  const sites=record.field?.mapping[j];
  shapes.push({...s,...localShape(c,sim.R),c,record,slot:j,sites,permeability:throughPermeability(sites)});
 }
 if(!shapes.length||shapes.some(s=>s.bounds.some(([lo,hi])=>!(hi-lo>epsilon&&Number.isFinite(hi-lo)))))return;
 const cuts=rigid?previous.cuts:xyz.map(i=>planes(shapes,i));
 if(!cuts.every(Boolean))return;
 const n=cuts.map(c=>c.length-1),stride=[1,n[0],n[0]*n[1]];
 const solid=rigid?previous.solid:new Array(stride[2]*n[2]);
 const grid={anchor,bodies,entries,axes,cuts,n,stride,solid,shapes,regions:[],
  world:p=>p.applyQuaternion(q).add(origin),
  local:p=>vec(p).sub(origin).applyQuaternion(inverse),
  indexOf(p){
   const v=this.local(p);
   let k=0;
   for(const i of xyz){
    const j=index(cuts[i],v.getComponent(i));
    if(j<0)return;
    k+=j*stride[i];
   }
   return k;
  },
  at(p){return this.regions[this.label[this.indexOf(p)]];}};
 if(!rigid)raster(grid,shapes);
 if(rigid||samePartition(previous,grid)){
  grid.label=previous.label;
  grid.interior=previous.interior;
 }else{
  grid.label=partition(grid);
  grid.interior=[];
  for(let i=0;i<grid.label.length;i++)if(grid.label[i]>0)grid.interior.push(i);
 }
 // A surface site shared by the inside and outside of a thin wall
 // cannot be wholly assigned to the trapped gas. Only classify sites
 // with no open face as enclosed fuel. Wall heat transfer uses both sides.
 grid.exteriorSites=new Set();
 for(let i=0;i<solid.length;i++){
  const piece=solid[i];
  if(!piece||!stride.some(d=>grid.label[i+d]===0||grid.label[i-d]===0))continue;
  for(const s of piece.sites??piece.record.field?.sites??[])grid.exteriorSites.add(s);
 }
 surfaces(grid);
 return grid;
}

// Remap extensive inventories by intersecting the OLD cells with the new
// partition, in the wall frame so rigid motion contributes no swept volume.
export function overlaps(g,grid){
 const result=new Map(),{cuts,stride,n,label,regions}=grid;
 if(g.grid.cuts===cuts&&g.grid.label===label)return new Map([[regions[g.id],g.volume]]);
 const same=g.grid.anchor.handle===grid.anchor.handle;
 const aligned=same||grid.axes.every(a=>g.grid.axes.some(b=>Math.abs(a.dot(b))>1-1e-9));
 for(const cell of g.cells){
  if(!aligned){
   const other=grid.at(cell.center);
   if(other)result.set(other,(result.get(other)??0)+cell.volume);
   continue;
  }
  let {lo,hi}=cell;
  if(!same){
   // Two opposite corners still span the box when the new frame is
   // translated, reflected along an axis or permuted by a quarter turn.
   const map=v=>grid.local(g.grid.world(new Vector3(...v))).toArray();
   const a=map(lo),b=map(hi);
   lo=xyz.map(i=>Math.min(a[i],b[i]));
   hi=xyz.map(i=>Math.max(a[i],b[i]));
  }
  const start=xyz.map(i=>Math.max(0,index(cuts[i],lo[i])));
  const length=(i,j)=>Math.min(hi[i],cuts[i][j+1])-Math.max(lo[i],cuts[i][j]);
  for(let z=start[2];z<n[2]&&cuts[2][z]<hi[2];z++)
   for(let y=start[1];y<n[1]&&cuts[1][y]<hi[1];y++)
    for(let x=start[0];x<n[0]&&cuts[0][x]<hi[0];x++){
     const other=regions[label[x+y*stride[1]+z*stride[2]]];
     if(!other)continue;
     const dv=length(0,x)*length(1,y)*length(2,z);
     if(dv>1e-15)result.set(other,(result.get(other)??0)+dv);
    }
 }
 return result;
}
