import {clearance} from './chamber-clearance.js';
import {obliqueAxes,obliqueBox} from './chamber-overlap.js';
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
 // Rounded segments have a cheap exact inside test in the grid frame.
 const round=c.shapeType()===R.ShapeType.Ball||c.shapeType()===R.ShapeType.Capsule;
 return {bounds,aligned,center:round?p:null,axis:round?axes[1]:null};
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

export function throughPermeability(m){
 const connected=Math.max(0,((m?.porosity??0)-.2)/.8);
 return connected*connected*(m?.permeability??0);
}

function raster(grid,shapes){
 const {cuts,n,stride,solid,world}=grid;
 const point=new Vector3();
 for(const s of shapes){
  const lo=xyz.map(i=>index(cuts[i],s.bounds[i][0]+epsilon*.5));
  const hi=xyz.map(i=>index(cuts[i],s.bounds[i][1]-epsilon*.5));
  // At a float32 boundary defer to Rapier, including far from the origin.
  const {center,axis}=s,tol=grid.precision;
  const inner=Math.max(0,s.radius-tol)**2,outer=(s.radius+tol)**2;
  for(let k=lo[2];k<=hi[2];k++)for(let j=lo[1];j<=hi[1];j++)for(let i=lo[0];i<=hi[0];i++){
   const id=i+n[0]*j+stride[2]*k;
   if(!s.aligned){
    point.set((cuts[0][i]+cuts[0][i+1])/2,(cuts[1][j]+cuts[1][j+1])/2,(cuts[2][k]+cuts[2][k+1])/2);
    let inside=false;
    if(center){
     const x=point.x-center.x,y=point.y-center.y,z=point.z-center.z;
     const t=s.height?Math.max(-s.height,Math.min(s.height,x*axis.x+y*axis.y+z*axis.z)):0;
     const r2=(x-t*axis.x)**2+(y-t*axis.y)**2+(z-t*axis.z)**2;
     if(r2>outer)continue;
     inside=r2<inner;
    }
    if(!inside&&!s.c.containsPoint(world(point)))continue;
   }
   // For overlapping material, the least permeable solid controls the seal.
   if(!solid[id]||solid[id].permeability>s.permeability)solid[id]=s;
  }
 }
}

// Flood from wide spaces into narrow necks. A broad saddle belongs to
// one well-mixed volume. A constriction retains two pressure unknowns.
// The padded exterior is reservoir 0, solid is -1.
function partition(grid){
 const {n,stride,solid}=grid;
 const rank=clearance(grid),label=new Int32Array(rank.length).fill(-1);
 const levels=[],peak=[-Infinity],parent=[0];
 const root=k=>parent[k]===k?k:parent[k]=root(parent[k]);
 const [nx,ny,nz]=n;
 for(let z=0,k=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,k++){
  if(solid[k])continue;
  if(rank[k]<0||!x||!y||!z||x===nx-1||y===ny-1||z===nz-1)label[k]=0;
  else (levels[rank[k]]??=[]).push(k);
 }
 // The padded boundary already has label zero. No flood can step off
 // the grid. Reuse the queue for every plateau and mark each adjoining
 // root once, in encounter order, preserving ties between equal peaks.
 const steps=stride.flatMap(i=>[i,-i]),cells=new Int32Array(rank.length);
 const touch=[],marked=new Uint8Array(rank.length);
 for(let r=0;r<levels.length;r++){
  const layer=levels[r];
  if(!layer)continue;
  for(const i of layer){
   if(label[i]!==-1)continue;
   cells[0]=i;label[i]=-2;touch.length=0;
   let count=1,id;
   for(let t=0;t<count;t++)for(let h=0;h<6;h++){
    const j=cells[t]+steps[h],value=label[j];
    if(value>=0){
     const k=root(value);
     if(marked[k])continue;
     marked[k]=1;touch.push(k);
     if(id===undefined||peak[k]<peak[id])id=k;
    }else if(value===-1&&rank[j]===r){
     label[j]=-2;cells[count++]=j;
    }
   }
   if(id===undefined){
    id=peak.length;peak.push(r);parent.push(id);
   }
   for(const k of touch){
    marked[k]=0;
    if(r-peak[k]<=4)parent[k]=id;
   }
   for(let t=0;t<count;t++)label[cells[t]]=id;
  }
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
    sites!==record.field?.mapping[slot]||s.permeability!==throughPermeability(sites?.[0]?.material))return false;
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
// For each convex obstacle, a separating plane through a free point
// supplies one escape half-space. In 3D the intersection of at most
// three such homogeneous half-spaces contains a ray. No local maximum
// of clearance can be trapped there. A single concave mesh CAN enclose.
function canConfine(parts,R){
 if(parts.length>=4)return true;
 const t=R.ShapeType;
 return parts.some(({c})=>{
  const k=c.shapeType();
  return k!==t.Ball&&k!==t.Cuboid&&k!==t.Capsule&&k!==t.Cylinder&&k!==t.Cone&&k!==t.ConvexPolyhedron;
 });
}
const origin=new Vector3();
export function candidates(sim,records,seed,survey){
 const entries=[];
 sim.world.collidersWithAabbIntersectingAabb(seed,new Vector3(1.6,1.6,1.6),c=>{
  const record=records.get(c.parent()?.handle);
  if(record&&!c.isSensor()&&c.isEnabled())entries.push({record,c});
  return entries.length<512;
 });
 if(!entries.length||entries.length>=512)return [];
 if(!canConfine(entries,sim.R))return [];
 // All seed points in a discovery pass see one immutable rigid pose.
 // Cache grouping by the exact set returned by the broad phase. Still
 // select each component by the actual test point, including near seams.
 entries.sort((a,b)=>a.c.handle-b.c.handle);
 const key=survey&&entries.map(e=>e.c.handle).join(',');
 let groups=survey?.get(key);
 if(!groups){
  groups=groupWalls(sim,entries);
  survey?.set(key,groups);
 }
 const local=[];
 for(const {bounds,items} of groups)if(bounds.every(([a,b],i)=>{
  const v=i===0?seed.x:i===1?seed.y:seed.z;
  return a<=v&&b>=v;
 }))local.push(...items);
 if(!canConfine(local,sim.R))return [];
 local.sort((a,b)=>Number(b.record.body.isFixed())-Number(a.record.body.isFixed())||
  Number(b.c.shapeType()===sim.R.ShapeType.Cuboid)-Number(a.c.shapeType()===sim.R.ShapeType.Cuboid)||a.c.handle-b.c.handle);
 return local;
}

function groupWalls(sim,entries){
 // Group overlapping bounds before spending any plane budget. A moving
 // object in the vicinity of a vessel mustn't displace its fine seams.
 const groups=[];
 for(const e of entries){
  const a=shape(e.c,sim.R,origin,identity);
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
 return groups;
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

// A round wall is a point or segment swept by a ball. For an escape
// cube of width d, sweep the same ball around that core plus a d-cube.
// Outside the convex hull of these enlarged cores there is always a
// separating direction along which distance to *every* core increases.
// A trapped D-cube must therefore have all its (D-d)-wide set of escape
// centres inside that hull. Project onto any normal with L1 norm 1:
// D-d <= projected core span + d. Since d = D/4, D <= 2 * span.
function roundSpan(shapes){
 // A long chord and a point far from it give a tight normal for a
 // shallow layer, even if the anchor rolls. No best-fit plane required.
 const base=shapes[0].center,line=new Vector3(),normal=new Vector3(),v=new Vector3();
 for(const s of shapes){
  v.subVectors(s.center,base);
  if(v.lengthSq()>line.lengthSq())line.copy(v);
 }
 for(const s of shapes){
  v.subVectors(s.center,base).cross(line);
  if(v.lengthSq()>normal.lengthSq())normal.copy(v);
 }
 if(!normal.lengthSq()){
  normal.crossVectors(line,Math.abs(line.x)>Math.abs(line.y)?axis(1):axis(0));
  if(!normal.lengthSq())normal.set(0,0,1);
 }
 normal.divideScalar(normal.manhattanLength());
 let lo=Infinity,hi=-Infinity;
 for(const s of shapes){
  const x=normal.dot(s.center),extent=s.height?s.height*Math.abs(normal.dot(s.axis)):0;
  lo=Math.min(lo,x-extent);hi=Math.max(hi,x+extent);
 }
 return hi-lo;
}

// A chamber of width D is only distinct if its way out is narrower
// than D/4. Expand every wall by half that opening on each side.
// To seal a void, the union of convex expanded walls needs a closed
// surface in its intersection complex. A vertex with fewer than three
// neighbours cannot contribute to a closed 2-cycle. Peel those walls
// successively. This is rejection only: keep the complete original set
// for rasterization whenever even one possible enclosure remains.
export function possibleChamber(shapes){
 const count=shapes.length;
 if(count>96||shapes.some(s=>!s.center&&!s.aligned))return true;
 if(count<4)return false;
 // A clearance cube cannot be wider than the assembly on any grid
 // axis. The flood measures widths in half-octaves, rounding down.
 let width=Infinity;
 for(const i of xyz){
  let lo=Infinity,hi=-Infinity;
  for(const s of shapes){lo=Math.min(lo,s.bounds[i][0]);hi=Math.max(hi,s.bounds[i][1]);}
  width=Math.min(width,hi-lo);
 }
 if(shapes.every(s=>s.center)){
  const span=roundSpan(shapes);
  // Even the narrowest retained interval is wider than epsilon
  // before its clearance is rounded down by up to a half-octave.
  if(2*span<epsilon/Math.SQRT2)return false;
  width=Math.min(width,2*span+2*epsilon);
 }
 const gap=2**(Math.floor(2*Math.log2(width))/2)/4+2*epsilon;
 const edges=Array.from({length:count},()=>[]),degree=new Int16Array(count);
 for(let j=1;j<count;j++)for(let i=0;i<j;i++){
  const a=shapes[i],b=shapes[j];
  // Boxes are already bounds. For a capsule use the bounds of the
  // axial segment, then test the remaining Euclidean distance against
  // the two radii. Exact for spheres and aligned boxes.
  const r=(a.radius??0)+(b.radius??0);
  let d2=0;
  for(let k=0;k<3;k++){
   const u=a.bounds[k],v=b.bounds[k];
   const d=Math.max(0,u[0]-v[1]+r-gap,v[0]-u[1]+r-gap);
   d2+=d*d;
  }
  if(d2>r*r)continue;
  degree[i]++;degree[j]++;edges[i].push(j);edges[j].push(i);
 }
 const leaves=[];
 for(let i=0;i<count;i++)if(degree[i]<3)leaves.push(i);
 for(const i of leaves)for(const j of edges[i])if(--degree[j]===2)leaves.push(j);
 return leaves.length<count;
}

export function voids(sim,entries,previous,discovery=false){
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
  shapes.push({...s,...localShape(c,sim.R),c,record,slot:j,sites,permeability:throughPermeability(sites?.[0]?.material)});
 }
 if(!shapes.length||shapes.some(s=>s.bounds.some(([lo,hi])=>!(hi-lo>epsilon&&Number.isFinite(hi-lo)))))return;
 if(discovery&&!rigid&&!possibleChamber(shapes))return;
 const cuts=rigid?previous.cuts:xyz.map(i=>planes(shapes,i));
 if(!cuts.every(Boolean))return;
 const n=cuts.map(c=>c.length-1),stride=[1,n[0],n[0]*n[1]];
 const solid=rigid?previous.solid:new Array(stride[2]*n[2]);
 const grid={anchor,bodies,entries,axes,cuts,n,stride,solid,shapes,regions:[],
  precision:1e-6*(1+origin.length()),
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
 // Outside incidence is a property of the local partition. The shape
 // validation above checks the identity of the material sites as well.
 grid.exteriorSites=rigid?previous.exteriorSites:new Set();
 if(!rigid)for(let i=0;i<solid.length;i++){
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
 const axes=obliqueAxes(g.grid,grid);
 for(const cell of g.cells){
  let {lo,hi}=cell;
  let rotated;
  if(axes){
   rotated=obliqueBox(grid.local(cell.center),xyz.map(i=>(hi[i]-lo[i])*.5),axes);
   lo=rotated.lo;hi=rotated.hi;
  }else if(!same){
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
     let dv=length(0,x)*length(1,y)*length(2,z);
     if(rotated&&dv>0){
      const indices=[x,y,z];
      const half=indices.map((j,i)=>(cuts[i][j+1]-cuts[i][j])*.5);
      dv=rotated.overlap(indices.map((j,i)=>cuts[i][j]+half[i]),half);
     }
     if(dv>1e-15)result.set(other,(result.get(other)??0)+dv);
    }
 }
 return result;
}
