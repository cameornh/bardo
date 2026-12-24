import {supportPlane,reaction,follow,anchor} from './animal-support.js';

const {min,max,abs,cos,sin,hypot}=Math;

// Signed distance to a finite tubular wall. Retain the open bore, the
// bottom and both rounded contact transitions at its lip. The supporting
// collar is measured from the same diametrically opposite rim samples
// that define the shelter. The model is only for upright apertures.
function canal(o,q){
 const x=q.x-o.x,y=q.y-o.y,z=q.z-o.z,R=hypot(x,z)||1e-12;
 const outer=R-o.outer,inner=o.radius-R,base=-o.depth-y;
 const radial=max(outer,inner),side=inner>outer?-1:1;
 const dx=max(0,radial),dy=max(0,y);
 const d=hypot(dx,dy);
 let gap=d+min(0,max(radial,y)),h=d?dx/d:radial>y?1:0;
 let ny=d?dy/d:1-h;
 if(inner>outer&&base>-gap){gap=-base;ny=1;h=0;}
 return {gap:gap-q.r,nx:h*side*x/R,ny,nz:h*side*z/R};
}

export function nearCollars(ctx,a,reach){
 const parts=ctx.shelters?.nearby?.(a.x,a.z,reach);
 return parts?.filter(p=>p.outer>p.radius&&p.dy<-.98&&
   (p.x-a.x)**2+(p.z-a.z)**2<(reach+p.outer)**2);
}

// A film or hooked pad carries a bounded tensile stress (Pa), never a
// positional attachment. A contact must first close within film reach.
// Short strokes can then follow the local tangent up or down a wall.
export function padContact(q,space,plan,heading,elevation,h,dt){
 let best,part;
 for(const p of space.parts){
  const margin=1.25*q.r;
  if(abs(q.x-p.x)>p.hx+margin||abs(q.z-p.z)>p.hz+margin||abs(q.y-p.y)>p.hy+margin)continue;
  const b=supportPlane(p,q.x,q.y,q.z,q.r);
  if(b.gap>.2*q.r||b.ny>.98||best&&best.gap<b.gap)continue;
  best=b;part=p;
 }
 for(const o of space.collars??[]){
  const b=canal(o,q);
  if(b.gap>.2*q.r||best&&best.gap<b.gap)continue;
  best=b;part=o;
 }
 if(!best){q.wall=null;return null;}
 const {nx,ny,nz}=best,mu=part.friction??q.mu;
 const prev=follow(space.parts,q.wall);
 const moving=prev?.part===part;
 const dx=moving?(prev.x-q.x)*h/dt:0,dy=moving?(prev.y-q.y)*h/dt:0,dz=moving?(prev.z-q.z)*h/dt:0;
 const x=cos(heading),z=sin(heading),dot=x*nx+z*nz;
 const slope=elevation??-dot;
 const vertical=slope*(1-abs(ny));
 const normal=dot+vertical*ny;
 let tx=x-nx*normal,ty=vertical-ny*normal,tz=z-nz*normal;
 const k=1/max(.12,hypot(tx,ty,tz));
 tx*=k;ty*=k;tz*=k;
 // The same wave of grip and recovery used on the bed supplies shear.
 const area=Math.PI*q.r*q.r;
 const tensile=plan.stress*area*q.wet*min(1,q.grip)*h*h/q.m;
 const slip=-q.pad*h;
 q.wall=anchor(part,q);
 return {q,part,nx,ny,nz,mu,tensile,gap:best.gap,
  x:q.x+dx,y:q.y+dy,z:q.z+dz,tx:tx*slip,ty:ty*slip,tz:tz*slip,
  n:0,u:0,v:0,w:0};
}

export function padConstraint(b){
 const {q,nx,ny,nz}=b;
 const dx=q.x-b.x,dy=q.y-b.y,dz=q.z-b.z;
 const normal=dx*nx+dy*ny+dz*nz;
 const j=max(-b.tensile,b.n-normal-b.gap);
 const u=b.u+b.tx-dx+normal*nx,v=b.v+b.ty-dy+normal*ny,w=b.w+b.tz-dz+normal*nz;
 const maxSlip=b.mu*(max(0,j)+b.tensile)*q.grip;
 const k=min(1,maxSlip/(hypot(u,v,w)||1));
 q.x+=(j-b.n)*nx+k*u-b.u;q.y+=(j-b.n)*ny+k*v-b.v;q.z+=(j-b.n)*nz+k*w-b.w;
 b.n=j;b.u=k*u;b.v=k*v;b.w=k*w;
}

export function padReaction(space,b,h){
 const {q,nx,ny,nz,n,u,v,w}=b,j=-q.m/h;
 reaction(space,b.part,q,j*(nx*n+u),j*(ny*n+v),j*(nz*n+w));
 return abs(n)+abs(u)+abs(v)+abs(w)>0;
}

// Paired muscle moments around an anterior joint. The two couples have
// opposite torque about the same horizontal axis. This lets a sensing
// end flex around an edge while the rear is still supported on the wall.
export function pitchJoint(front,joint,rear,heading,elevation,gain){
 const c=cos(heading),s=sin(heading);
 const x=front.x-joint.x,y=front.y-joint.y,z=front.z-joint.z;
 const u=rear.x-joint.x,v=rear.y-joint.y,w=rear.z-joint.z;
 const d=x*c+z*s,e=u*c+w*s;
 const A=d*d+y*y,B=e*e+v*v;
 if(A<1e-12||B<1e-12)return;
 const moment=gain*Math.max(-1,Math.min(1,Math.atan2(y,d)-elevation))/
  ((1/front.m+1/joint.m)/A+(1/rear.m+1/joint.m)/B);
 const i=moment/A,k=-moment/B;
 const xf=i*y,zf=-i*d,xr=k*v,zr=-k*e;
 front.x+=c*xf/front.m;front.z+=s*xf/front.m;front.y+=zf/front.m;
 rear.x+=c*xr/rear.m;rear.z+=s*xr/rear.m;rear.y+=zr/rear.m;
 joint.x-=c*(xf+xr)/joint.m;joint.z-=s*(xf+xr)/joint.m;joint.y-=(zf+zr)/joint.m;
}
