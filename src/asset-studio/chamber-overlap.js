// A surviving anchor carries the old coordinates with it. Only a
// replacement can leave the old cells oblique in the receiving frame.
export function obliqueAxes(from,to){
 if(from.anchor.handle===to.anchor.handle)return;
 const forward=from.axes.map(u=>to.axes.map(v=>u.dot(v)));
 const inverse=to.axes.map((_,i)=>forward.map(row=>row[i]));
 const common=[];
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)
  if(Math.abs(forward[(i+1)%3][j])+Math.abs(forward[(i+2)%3][j])<1e-10)common.push([i,j]);
 if(common.length===3)return;
 // Four corners, at most one additional vertex per clipping plane.
 return {forward,inverse,common:common[0],a:new Float64Array(20),b:new Float64Array(20)};
}

// Intersect a rectangular face with the six half spaces of the other
// box in the face's own two tangent coordinates. Reuse the scratch
// polygon for thousands of intersections on a changed wall frame.
function area(frame,i,d,half,axes,offset,other){
 const j=(i+1)%3,k=(i+2)%3,u=half[j],v=half[k];
 let {a,b}=frame,n=8;
 a[0]=a[6]=-u;a[2]=a[4]=u;
 a[1]=a[3]=-v;a[5]=a[7]=v;
 for(let m=0;m<3;m++){
  if(frame.common?.[1]===m)continue; // prism length already clipped
  const distance=offset[m]+d*axes[i][m],dx=axes[j][m],dy=axes[k][m];
  const reach=u*Math.abs(dx)+v*Math.abs(dy);
  if(Math.abs(distance)>other[m]+reach)return 0;
  for(let s=-1;s<=1;s+=2){
   const limit=other[m]-s*distance;
   if(limit>=reach)continue;
   let x=a[n-2],y=a[n-1],p=limit-s*(x*dx+y*dy),count=0;
   for(let l=0;l<n;l+=2){
    const X=a[l],Y=a[l+1],q=limit-s*(X*dx+Y*dy);
    if(p*q<0){
     const t=p/(p-q);
     b[count++]=x+t*(X-x);b[count++]=y+t*(Y-y);
    }
    if(q>=0){b[count++]=X;b[count++]=Y;}
    x=X;y=Y;p=q;
   }
   if(count<6)return 0;
   const swap=a;a=b;b=swap;n=count;
  }
 }
 let sum=0;
 for(let m=0,p=n-2;m<n;p=m,m+=2)sum+=a[p]*a[m+1]-a[m]*a[p+1];
 return Math.max(0,sum*.5);
}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const volume=r=>8*r[0]*r[1]*r[2];
export function obliqueBox(point,half,frame){
 const {forward,inverse,common}=frame;
 const radius=inverse.map(row=>row.reduce((t,v,j)=>t+half[j]*Math.abs(v),0));
 const lo=radius.map((r,i)=>point.getComponent(i)-r);
 const hi=radius.map((r,i)=>point.getComponent(i)+r);
 const offset=[0,0,0],back=[0,0,0];
 function overlap(center,size){
  for(let i=0;i<3;i++){
   offset[i]=point.getComponent(i)-center[i];
   if(Math.abs(offset[i])>=radius[i]+size[i])return 0;
  }
  // With a common axis the intersection is a prism. This also avoids
  // counting coincident end faces twice.
  if(common){
   const [i,j]=common;
   const length=Math.min(hi[j],center[j]+size[j])-Math.max(lo[j],center[j]-size[j]);
   return length*area(frame,i,0,half,forward,offset,size);
  }
  // Signed pyramids from the receiving centre to each surviving face
  // of either box. Some heights can be negative when the centre is out.
  let sum=0;
  for(let i=0;i<3;i++)back[i]=-dot(forward[i],offset);
  for(let i=0;i<3;i++)for(let s=-1;s<=1;s+=2){
   sum+=(half[i]-s*back[i])*area(frame,i,s*half[i],half,forward,offset,size);
   sum+=size[i]*area(frame,i,s*size[i],size,inverse,back,half);
  }
  return Math.max(0,Math.min(volume(half),volume(size),sum/3));
 }
 return {lo,hi,overlap};
}
