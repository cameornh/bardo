import {BufferAttribute,BufferGeometry,ShapeUtils,Vector2,Vector3} from 'three';

// Half-space intersection for a nonconvex trimming surface. Keep shared
// vertices on each surviving triangle. Cap each cut in the plane's own
// basis, including disconnected little islands of the same relief.
export function trimBoundary(source,[x,y,z,d]){
 const P=source.attributes.position.array,N=source.attributes.normal.array,A=source.attributes.access.array;
 const I=source.index.array;
 const delta=new Float64Array(A.length),ids=new Int32Array(A.length).fill(-1);
 let outside=0;
 for(let i=0;i<delta.length;i++){
  delta[i]=x*P[3*i]+y*P[3*i+1]+z*P[3*i+2]-d;
  if(delta[i]>0)outside++;
 }
 if(!outside)return source;
 const space=delta.length,edges=new Map(),links=new Map(),knots=new Map();
 const normal=new Vector3(x,y,z).normalize();
 const u=new Vector3().crossVectors(normal,Math.abs(normal.x)>.8?new Vector3(0,1,0):new Vector3(1,0,0)).normalize();
 const v=normal.clone().cross(u);
 const p=[],n=[],a=[],idx=[];
 function keep(i){
  if(ids[i]!==-1)return ids[i];
  p.push(P[3*i],P[3*i+1],P[3*i+2]);
  n.push(N[3*i],N[3*i+1],N[3*i+2]);
  return ids[i]=a.push(A[i])-1;
 }
 function crossing(i,j){
  if(i>j)[i,j]=[j,i];
  const key=i*space+j;
  if(edges.has(key))return edges.get(key);
  const t=delta[i]/(delta[i]-delta[j]);
  for(let k=0;k<3;k++){
   const h=i*3+k,l=j*3+k;
   p.push(P[h]+(P[l]-P[h])*t);n.push(N[h]+(N[l]-N[h])*t);
  }
  const id=a.push(A[i]+(A[j]-A[i])*t)-1;
  edges.set(key,id);
  return id;
 }
 // Split cap normals at the arris. Welding by position joins both copies
 // of the original end rings and any previous cut faces.
 function knot(i){
  const point=new Vector3().fromArray(p,3*i);
  const key=[point.x,point.y,point.z].map(q=>Math.round(q*1e7)).join(',');
  if(knots.has(key))return knots.get(key);
  const k=new Vector2(point.dot(u),point.dot(v));
  k.id=a.push(.94)-1;
  p.push(point.x,point.y,point.z);n.push(normal.x,normal.y,normal.z);
  knots.set(key,k);
  return k;
 }
 const poly=[];
 for(let k=0;k<I.length;k+=3){
  const i=I[k],j=I[k+1],l=I[k+2];
  if(delta[i]<=0&&delta[j]<=0&&delta[l]<=0){idx.push(keep(i),keep(j),keep(l));continue;}
  if(delta[i]>0&&delta[j]>0&&delta[l]>0)continue;
  poly.length=0;
  let start,end,prev=l;
  for(let q=k;q<k+3;q++){
   const next=I[q];
   if((delta[prev]>0)!==(delta[next]>0)){
    const cut=crossing(prev,next);
    poly.push(cut);
    if(delta[prev]>0)start=knot(cut);else end=knot(cut);
   }
   if(delta[next]<=0)poly.push(keep(next));
   prev=next;
  }
  // Complete the opposite edge on the cap with the original winding.
  if(start!==end)links.set(start,end);
  idx.push(poly[0],poly[1],poly[2]);
  if(poly.length===4)idx.push(poly[0],poly[2],poly[3]);
 }
 const loops=[];
 while(links.size){
  const first=links.keys().next().value,loop=[];
  let cur=first;
  do{loop.push(cur);cur=links.get(cur);links.delete(loop.at(-1));}while(cur&&cur!==first);
  if(cur&&loop.length>=3)loops.push(loop);
 }
 const holes=loops.filter(ShapeUtils.isClockWise);
 const contains=(loop,point)=>{
  let inside=false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const a=loop[i],b=loop[j];
   if((a.y>point.y)!==(b.y>point.y)&&point.x<a.x+(point.y-a.y)*(b.x-a.x)/(b.y-a.y))inside=!inside;
  }
  return inside;
 };
 for(const loop of loops)if(!ShapeUtils.isClockWise(loop)){
  const inner=holes.filter(h=>contains(loop,h[0])),points=loop.concat(...inner);
  for(const [i,j,k] of ShapeUtils.triangulateShape(loop,inner))idx.push(points[i].id,points[j].id,points[k].id);
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array(p),3));
 g.setAttribute('normal',new BufferAttribute(new Float32Array(n),3));
 g.setAttribute('access',new BufferAttribute(new Float32Array(a),1));
 g.setIndex(idx);
 return g;
}

// Signed tetrahedral integral. Oppositely wound interior faces cancel.
export function boundaryVolume(g){
 const p=g.attributes.position.array,t=g.index.array;
 let s=0;
 for(let i=0;i<t.length;i+=3){
  const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
  s+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
 }
 return s/6;
}
