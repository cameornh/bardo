import {blocked,clipsHull} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {propRadiusSquared} from './coastal-props.js';

export const floor=(geo,p)=>floorBelow(geo.land,p.x,p.z,-Infinity);
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// The aperture axis points into the chamber. Check the whole capsule,
// including a rounded joint just outside the lip and the blind end.
// Radial distance is convex along a segment, so its maximum on the
// interior span is at an end. Bound the rounded lip in four short slices.
function fitsMouth(o,a,b,r){
 const depth=p=>(p.x-o.x)*o.dx+(p.y-o.y)*o.dy+(p.z-o.z)*o.dz;
 let lo=depth(a),hi=depth(b);
 if(lo>hi){[lo,hi]=[hi,lo];[a,b]=[b,a];}
 if(hi<=-r)return true;
 if(hi+r>o.depth)return false;
 function offset(d){
  const t=(d-lo)/(hi-lo||1);
  return Math.hypot(a.x+(b.x-a.x)*t-o.x-d*o.dx,
   a.y+(b.y-a.y)*t-o.y-d*o.dy,a.z+(b.z-a.z)*t-o.z-d*o.dz);
 }
 if(hi>=0&&(Math.max(offset(Math.max(lo,0)),offset(hi))+r>o.radius))return false;
 if(lo<0){
  const start=Math.max(-r,lo),end=Math.min(hi,0);
  let prev=offset(start);
  for(let i=1;i<=4;i++){
   const d=start+(end-start)*i/4,cur=offset(d);
   if(Math.max(prev,cur)+Math.sqrt(Math.max(0,r*r-d*d))>o.radius)return false;
   prev=cur;
  }
 }
 return true;
}

// Reconstruct the world covariance from the same conditional height
// ellipse used by the feet. For any s > 0 the ellipsoid with covariance
// (1+s)C + (1+1/s)r²I encloses the lobe plus a ball of radius r. Intersect
// bounds at the principal world extents to avoid inflating a long log by
// the ratio of its length to its thickness. Each line test is continuous.
function clipsWood(shape,x,y,z,u,v,w,r){
 const [,,,xx,zz,xz,,sx,sz,h]=shape;
 const xy=xx*sx+xz*sz,yz=xz*sx+zz*sz,yy=h*h+sx*xy+sz*yz;
 for(const variance of [yy,xx,zz]){
  const s=r/Math.sqrt(variance*propRadiusSquared);
  const k=(1+s)*propRadiusSquared,pad=r?r*r*(1+1/s):0;
  const a=k*xx+pad,b=k*yy+pad,c=k*zz+pad,d=k*xy,e=k*xz,f=k*yz;
  // Minimize the quadratic in the adjugate metric along the segment.
  const A=b*c-f*f,B=a*c-e*e,C=a*b-d*d,D=e*f-c*d,E=d*f-b*e,F=d*e-a*f;
  const det=a*A+d*D+e*E;
  const U=u*A+v*D+w*E,V=u*D+v*B+w*F,W=u*E+v*F+w*C;
  const t=Math.max(0,Math.min(1,-(x*U+y*V+z*W)/(u*U+v*V+w*W||1)));
  const X=x+t*u,Y=y+t*v,Z=z+t*w;
  if(X*X*A+Y*Y*B+Z*Z*C+2*(X*Y*D+X*Z*E+Y*Z*F)>=det)return false;
  if(!r)break;
 }
 return true;
}

export function clear(geo,a,b,r,parts,mouth,passage){
 if(mouth&&!fitsMouth(mouth,a,b,r))return false;
 if(blocked(geo.field,a.x,a.y,a.z,b.x,b.y,b.z,r))return false;
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 for(const p of parts){
  if(p.interior||Math.abs(a.x-p.x)>p.r+r+Math.abs(dx)||Math.abs(a.z-p.z)>p.r+r+Math.abs(dz))continue;
  const x=a.x-p.x,y=a.y-p.y-(p.datum==null?0:floor(geo,p)-p.datum),z=a.z-p.z;
  if(p.faces){
   p.planes??=p.faces.flatMap(({n,d})=>[n.x,n.y,n.z,d]);
   if(clipsHull(p.planes,x,y,z,dx,dy,dz,r))return false;
  }else if(clipsWood(p.shape.shape,x,y,z,dx,dy,dz,r))return false;
 }
 return clearBed(geo.land,a,b,r,passage);
}

// The ordinary bed has one height per column. A tunnel can put
// intervening sediment between two different heights in one column.
export function clearBed(land,a,b,r,passage){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 const spacing=passage?.spacing??Math.max(.004,r);
 const n=Math.min(passage?.spacing?1024:100,Math.max(1,Math.ceil(Math.hypot(dx,passage?dy:0,dz)/spacing)));
 for(let i=0;i<=n;i++){
  const f=i/n;
  const x=a.x+dx*f,z=a.z+dz*f,y=a.y+dy*f-r,h=floorBelow(land,x,z,-Infinity);
  if(passage?.spacing?!passage(x,y,z,h):h>y+.001&&!passage?.(x,y,z,h))return false;
 }
 return true;
}
