// Use the projected footprint of each physical timber lobe, including
// inclined forks. Sample a swept disk so a fast step cannot cross a thin
// branch in a single tick. The underside can clear a walking animal.
export function timberFloor(a,x,z,floor,parts=a.perch?.readWood?.(),point=false){
 if(!parts?.length)return floor;
 const r=point?0:.19*a.len*a.sizeScale,h=a.height*a.sizeScale;
 const n=point?1:Math.max(1,Math.min(10,Math.ceil(Math.hypot(x-a.x,z-a.z)/r)));
 let top=floor;
 for(const [cx,cy,cz,xx,zz,xz,det,sx,sz,b] of parts){
  if(Math.abs(cx-x)>1.32*Math.sqrt(xx)+r+Math.abs(x-a.x)||
     Math.abs(cz-z)>1.32*Math.sqrt(zz)+r+Math.abs(z-a.z))continue;
  for(let j=1;j<=n;j++){
   const dx=a.x+(x-a.x)*j/n-cx,dz=a.z+(z-a.z)*j/n-cz;
   const gx=zz*dx-xz*dz,gz=xx*dz-xz*dx;
   const t=Math.min(Math.hypot(dx,dz),r)/(Math.hypot(gx,gz)||1);
   const u=dx-gx*t,v=dz-gz*t;
   const cap=1.71-(zz*u*u-2*xz*u*v+xx*v*v)/det;
   if(cap<=0)continue;
   const y=cy+sx*u+sz*v,dy=b*Math.sqrt(cap);
   if(y-dy<Math.max(a.y+.5*h,floor+h))top=Math.max(top,y+dy);
  }
 }
 return top;
}
