// Geometry is immutable in the body's material frame. Collider hulls form
// a convex decomposition. A shared point or line alone cannot transmit load.
import {Vector3} from 'three';

const V=(...v)=>new Vector3(...v);
const eps=1e-7;

export function area(points){
 const [a,...rim]=points;
 let sum=0;
 for(let i=1;i<rim.length;i++)sum+=rim[i].clone().sub(a).cross(rim[i-1].clone().sub(a)).length();
 return .5*sum;
}

// Intersect two oppositely wound coplanar faces. This also handles a large
// face bearing on several small ones, as left behind by a partial bite.
export function interfacePolygon(a,b){
 if(a.normal.dot(b.normal)>-1+1e-10||a.seams?.some(id=>b.seams?.includes(id)))return;
 if(Math.abs(a.normal.dot(V().subVectors(a.points[0],b.points[0])))>eps)return;
 let poly=a.points;
 const n=V(),rim=b.points;
 for(let j=0;j<rim.length;j++){
  const origin=rim[j];
  n.subVectors(rim[(j+1)%rim.length],origin).cross(b.normal);
  if(n.lengthSq()<eps*eps)continue;
  n.normalize();
  let x=poly.at(-1),u=n.dot(x)-n.dot(origin);
  const out=[];
  for(const y of poly){
   const v=n.dot(y)-n.dot(origin);
   if((u>0)!==(v>0))out.push(x.clone().lerp(y,u/(u-v)));
   if(v<=0)out.push(y);
   x=y;u=v;
  }
  if(out.length<3)return;
  poly=out;
 }
 if(area(poly)>1e-11)return poly;
}

function connected(items,join){
 const parent=items.map((_,i)=>i);
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
  return i;
 }
 for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
  if(root(i)!==root(j)&&join(items[i],items[j]))parent[root(j)]=root(i);
 }
 const groups=new Map();
 items.forEach((item,i)=>{
  const id=root(i);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(item);
 });
 return [...groups.values()];
}

export function remnants(shapes){
 return connected(shapes,(a,b)=>{
  for(let k=0;k<3;k++)if(Math.abs(a.center[k]-b.center[k])>a.half[k]+b.half[k]+eps)return false;
  for(const f of a.faces)for(const g of b.faces)if(interfacePolygon(f,g))return true;
  return false;
 });
}

// A section can consist of several load paths around a hole. A crack
// front can advance between adjacent polygons along a finite shared rim.
function sharedRim(first,second){
 const {points:a}=first,{points:b}=second;
 // Old open lips are also barriers to a new, transverse front.
 for(const f of first.shape.faces??[])if(f.seams)for(const g of second.shape.faces??[])
  if(g.seams&&f.normal.dot(g.normal)<0&&f.seams.some(id=>g.seams.includes(id)))return false;
 const axis=V(),q=V(),cross=V();
 for(let i=0;i<a.length;i++){
  const start=a[i],length=axis.subVectors(a[(i+1)%a.length],start).length();
  if(length<eps)continue;
  axis.divideScalar(length);
  for(let j=0;j<b.length;j++){
   if(cross.crossVectors(axis,q.subVectors(b[j],start)).lengthSq()>eps*eps)continue;
   const x=axis.dot(q);
   if(cross.crossVectors(axis,q.subVectors(b[(j+1)%b.length],start)).lengthSq()>eps*eps)continue;
   const y=axis.dot(q);
   if(Math.min(length,Math.max(x,y))-Math.max(0,Math.min(x,y))>eps)return true;
  }
 }
 return false;
}

export function fronts(part){
 return connected(part.patches,sharedRim);
}

export function frontAt(part,point,tolerance=eps){
 let seed,dist=Infinity;
 const q=V(),v=V();
 for(const patch of part.patches){
  const {points}=patch;
  // Convex section. Measure distance to the polygon, not its centroid.
  const n=patch.lips[0].normal;
  let inside=true;
  for(let i=0;i<points.length;i++){
   const a=points[i];
   v.subVectors(points[(i+1)%points.length],a);
   q.subVectors(point,a);
   if(v.clone().cross(q).dot(n)<-1e-10)inside=false;
   const t=Math.min(1,Math.max(0,v.dot(q)/(v.lengthSq()||1)));
   const d=q.addScaledVector(v,-t).lengthSq();
   if(d<dist){seed=patch;dist=d;}
  }
  if(inside){seed=patch;dist=0;break;}
 }
 if(dist>tolerance*tolerance)return;
 const patches=fronts(part).find(f=>f.includes(seed));
 return {patches,area:patches.reduce((s,p)=>s+p.size,0)};
}

// Assign anchors to the surviving material, including uncut cells on either
// side of a plane. Outside a hull use the nearest supporting half-space.
export function pieceAt(groups,p,scale){
 let best=Infinity,index=0;
 const q=p.clone().divide(scale);
 for(const [j,group] of groups.entries())for(const shape of group){
  let distance=-Infinity;
  for(const {points,normal} of shape.faces){
   const d=normal.dot(q)-normal.dot(points[0]);
   distance=Math.max(distance,d);
   if(distance>=best)break;
  }
  if(distance<=eps)return j;
  if(distance<best){best=distance;index=j;}
 }
 return index;
}

export function partition(r,host,chip=[]){
 const geometry=remnants(host);
 const anchor=r.isPlant&&!r.body.isFixed()?V(0,Math.max(...host.map(s=>s.center[1]+s.half[1]))*r.scale.y,0):r.cutAnchor;
 const first=pieceAt(geometry,anchor,r.scale);
 if(first)geometry.unshift(...geometry.splice(first,1));
 const hosts=geometry.length;
 geometry.push(...remnants(chip));
 return {geometry,hosts,side:p=>pieceAt(geometry,p,r.scale)};
}

// Newly exposed faces retain a paired ID. Further clipping copies it onto
// the daughters. An unrelated contact on the same plane stays bonded.
let serial=0;
export function openFront(r,part,patches){
 const opened=new Map(),split=new Map();
 for(const {shape,pair,lips} of patches){
  if(pair)split.set(shape,pair);
  const id=++serial;
  for(const f of lips){
   if(!opened.has(f))opened.set(f,[...f.seams??[]]);
   opened.get(f).push(id);
  }
 }
 const hulls=[];
 for(const [source,whole] of part.originals){
  for(const h of split.get(source)??[whole]){
   const faces=h.faces.map(f=>opened.has(f)?{...f,seams:opened.get(f),neighbor:'slice'}:f);
   hulls.push(faces.some((f,i)=>h.faces[i]!==f)?{...h,faces}:h);
  }
 }
 return partition(r,hulls);
}
