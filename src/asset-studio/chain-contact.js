// A pair is only eligible when its closest material points are far
// enough apart along the centreline to be separate skin. A straight
// chain cannot fold back farther than its arc length minus its chord.
const {min,max,sqrt}=Math;
const unit=x=>min(1,max(0,x));
export function selfPairs(nodes,link){
 let length=0,thick=0;
 const first=nodes[0],last=nodes[nodes.length-1];
 let a=first;
 for(const b of nodes){
  length+=sqrt((b.x-a.x)**2+(b.y-a.y)**2+(b.z-a.z)**2);
  thick=max(thick,b.r);
  b.arc=length;a=b;
 }
 const slack=length-sqrt((last.x-first.x)**2+(last.y-first.y)**2+(last.z-first.z)**2);
 const margin=link*.28;
 if(slack<.4*link)return null;
 let pairs=null;
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i],r=max(a.r,b.r)+margin;
  const x=min(a.x,b.x)-r,X=max(a.x,b.x)+r;
  const y=min(a.y,b.y)-r,Y=max(a.y,b.y)+r;
  const z=min(a.z,b.z)-r,Z=max(a.z,b.z)+r;
  for(let j=i+2;j<nodes.length;j++){
   const c=nodes[j-1],d=nodes[j];
   if(c.arc-b.arc>slack+r+thick)break;
   const R=max(c.r,d.r);
   if(min(c.x,d.x)>X+R||max(c.x,d.x)<x-R||min(c.z,d.z)>Z+R||max(c.z,d.z)<z-R||
      min(c.y,d.y)>Y+R||max(c.y,d.y)<y-R)continue;
   const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z;
   const vx=d.x-c.x,vy=d.y-c.y,vz=d.z-c.z;
   const wx=a.x-c.x,wy=a.y-c.y,wz=a.z-c.z;
   const A=ux*ux+uy*uy+uz*uz,B=ux*vx+uy*vy+uz*vz,C=vx*vx+vy*vy+vz*vz;
   const D=ux*wx+uy*wy+uz*wz,E=vx*wx+vy*wy+vz*wz;
   const det=A*C-B*B;
   let s=det>1e-10*A*C?unit((B*E-C*D)/det):0;
   const t=unit((B*s+E)/(C||1));
   s=unit((B*t-D)/(A||1));
   const radius=a.r+s*(b.r-a.r)+c.r+t*(d.r-c.r);
   if(c.arc+t*(d.arc-c.arc)-a.arc-s*(b.arc-a.arc)<1.48*radius)continue;
   let nx=wx+s*ux-t*vx,ny=wy+s*uy-t*vy,nz=wz+s*uz-t*vz;
   let dist=sqrt(nx*nx+ny*ny+nz*nz);
   if(dist>radius+margin)continue;
   // At an exact intersection prefer the incoming side.
   if(dist<1e-10){
    nx=uy*vz-uz*vy;ny=uz*vx-ux*vz;nz=ux*vy-uy*vx;
    if(!nx&&!ny&&!nz){nx=-uz;ny=0;nz=ux;if(!nx&&!nz)nx=1;}
    dist=sqrt(nx*nx+ny*ny+nz*nz);
    if(nx*(a.ox-c.ox)+ny*(a.oy-c.oy)+nz*(a.oz-c.oz)<0)dist=-dist;
   }
   const wa=(1-s)/a.m,wb=s/b.m,wc=(1-t)/c.m,wd=t/d.m;
   const effective=1/((1-s)*wa+s*wb+(1-t)*wc+t*wd);
   (pairs??=[]).push({a,b,c,d,nx:nx/dist,ny:ny/dist,nz:nz/dist,radius,s,t,wa,wb,wc,wd,effective});
  }
 }
 return pairs;
}

// Frozen separating plane for one substep. Equal and opposite normal
// impulses distributed to both pairs of endpoints preserve total momentum.
export function projectSelf(p){
 const {a,b,c,d,nx,ny,nz,s,t}=p;
 const x=a.x+s*(b.x-a.x)-c.x-t*(d.x-c.x);
 const y=a.y+s*(b.y-a.y)-c.y-t*(d.y-c.y);
 const z=a.z+s*(b.z-a.z)-c.z-t*(d.z-c.z);
 const j=(p.radius-x*nx-y*ny-z*nz)*p.effective;
 if(j<=0)return;
 const q=j*p.wa,r=j*p.wb,u=j*p.wc,v=j*p.wd;
 a.x+=nx*q;a.y+=ny*q;a.z+=nz*q;
 b.x+=nx*r;b.y+=ny*r;b.z+=nz*r;
 c.x-=nx*u;c.y-=ny*u;c.z-=nz*u;
 d.x-=nx*v;d.y-=ny*v;d.z-=nz*v;
}
