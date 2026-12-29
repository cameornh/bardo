import {radialContact} from './carved-solid.js';
import {hasBedPose} from '../shore-bedload.js';

// Reconstruct the same world-space lobe as writeMovingPart. Reuse the
// caller's scratch object so scanning shore finds doesn't allocate per lobe.
export function posedLobe(e,shift,out){
 const part=e.movingPart,p=part?.load.pose;
 if(hasBedPose(p)){
  const c=part.load.parts[0].source,v=part.rotated;
  out.cx=c.cx+p.dx+v[0];out.cy=c.cy+p.dy+v[1]+shift;out.cz=c.cz+p.dz+v[2];
  out.ax=v[3];out.ay=v[4];out.az=v[5];out.bx=v[6];out.by=v[7];out.bz=v[8];
  out.nx=v[9];out.ny=v[10];out.nz=v[11];
 }else{
  out.cx=e.cx;out.cy=e.cy+shift;out.cz=e.cz;
  out.ax=e.ax;out.ay=e.ay;out.az=e.az;out.bx=e.bx;out.by=e.by;out.bz=e.bz;
  out.nx=e.nx;out.ny=e.ny;out.nz=e.nz;
 }
 out.boundR=Math.max(e.boundR,part?.strandReach??0);out.maxRange=e.maxRange;out.planes=e.planes;out.carving=e.carving;
 return out;
}

// Find the lowest point of an ellipsoid by projecting its covariance
// onto world down. For a thin tilted valve that point can be well away
// from the pivot. Never lift something that is already partly buried.
function gap(e,bed){
 const r=Math.hypot(e.ay,e.by,e.ny);
 if(!r)return 0;
 const x=e.cx-(e.ax*e.ay+e.bx*e.by+e.nx*e.ny)/r;
 const z=e.cz-(e.az*e.ay+e.bz*e.by+e.nz*e.ny)/r;
 return e.cy-r-bed.height(x,z);
}

// The mat slides with the wash and changes size around its bed contact.
// Draw, support and pickup all need the same transformed pose.
export function wrackPose(e,load,shift,out,s=load.drawSize??1){
 const {group:g,manual:m,pose:p}=load;
 const x=g.x+(m?.dx??0),y=g.baseH+(m?.dy??0),z=g.z+(m?.dz??0);
 out.cx=x+p.dx+s*(e.cx-x);out.cy=y+p.dy+s*(e.cy-y)+shift;out.cz=z+p.dz+s*(e.cz-z);
 out.ax=e.ax*s;out.ay=e.ay*s;out.az=e.az*s;
 out.bx=e.bx*s;out.by=e.by*s;out.bz=e.bz*s;
 out.nx=e.nx*s;out.ny=e.ny*s;out.nz=e.nz*s;
 out.boundR=e.boundR*s;out.maxRange=s?e.maxRange:0;out.planes=e.planes;
 return out;
}

// One resting offset for a rigid find, one per flexible mat lobe.
// Never feed these offsets back into the swash solver.
const support={};
export function seatLooseProp(g,bed){
 const load=g.load;
 let drop=Infinity;
 if(g.woodSupport){
  drop=propClearance(g.woodSupport,(x,z)=>bed.height(x,z));
 }else if(load){
  for(const {source:e} of load.parts){
   if(g.wrackSector)wrackPose(e,load,g.shift,support);
   else posedLobe(e,g.shift,support);
   if(g.wrackBank){
    // The near shader thins bank ribbons to 45% of their full thickness.
    // Support the visible core and allow the ends of twigs to turn up.
    const {cx,cy,cz,ax,ay,az,ny}=support;
    let d=cy-.40*Math.abs(ny)-bed.height(cx,cz);
    for(let j=-1;j<=1;j+=2){
     const k=j*.68;
     d=Math.min(d,cy+k*ay-.16*Math.abs(ny)-bed.height(cx+k*ax,cz+k*az));
    }
    e.matDrop=Math.max(0,d);
   }else{
    drop=Math.min(drop,gap(support,bed));
    if(drop<=0)return;
   }
  }
 }else if(g.litter)for(const e of g.litter)drop=Math.min(drop,gap(e,bed)+g.shift);
 if(drop>0&&Number.isFinite(drop))g.restDrop=drop;
}

export function displayShift(e){
 const g=e?.anchor;
 return (g?.shift??0)-(g?.seatMat?((e.matStem??e.movingPart?.source??e).matDrop??0):(g?.restDrop??0));
}

export function displayedLobe(e,out,size){
 const load=e.anchor?.load,shift=displayShift(e);
 return load?.group.wrackSector?wrackPose(e,load,shift,out,size):posedLobe(e,shift,out);
}

// Nearest point on an oriented ellipsoid. A bounding sphere alone can
// select a metre of empty space alongside a long, narrow branch.
export function overlapsLobe(e,p,r,size=1,nearest){
 const x=p.x-e.cx,y=p.y-e.cy,z=p.z-e.cz;
 if(x*x+y*y+z*z>(r+size*e.boundR)**2)return false;
 const a=size*size*(e.ax**2+e.ay**2+e.az**2),b=size*size*(e.bx**2+e.by**2+e.bz**2),c=size*size*(e.nx**2+e.ny**2+e.nz**2);
 if(!a||!b||!c)return false;
 const u=size*(x*e.ax+y*e.ay+z*e.az),v=size*(x*e.bx+y*e.by+z*e.bz),w=size*(x*e.nx+y*e.ny+z*e.nz);
 if(e.planes){
  // Expand each joint by the grip radius along its world normal.
  for(const [nx,ny,nz,d] of e.planes){
   if(nx*u/a+ny*v/b+nz*w/c>d+r*Math.sqrt(nx*nx/a+ny*ny/b+nz*nz/c))return false;
  }
  if(e.carving&&!e.carving.blank&&Math.abs(w)<c&&radialContact(e.carving,u/a,v/b,w/c,r/Math.sqrt(a),r/Math.sqrt(c),null,e.planes)<0)return false;
  if(!nearest)return true;
 }
 const norm=t=>(u/(t+a))**2+(v/(t+b))**2+(w/(t+c))**2;
 if(norm(0)<=1){nearest?.copy(p);return true;}
 let lo=0,hi=Math.hypot(u,v,w);
 for(let i=0;i<20;i++){
  const mid=(lo+hi)*.5;
  if(norm(mid)>1)lo=mid;else hi=mid;
 }
 if(lo*lo*((u/(lo+a))**2/a+(v/(lo+b))**2/b+(w/(lo+c))**2/c)>r*r)return false;
 if(nearest){
  const l=size*u/(lo+a),m=size*v/(lo+b),n=size*w/(lo+c);
  nearest.set(e.cx+l*e.ax+m*e.bx+n*e.nx,e.cy+l*e.ay+m*e.by+n*e.ny,e.cz+l*e.az+m*e.bz+n*e.nz);
 }
 return true;
}

// Sample the lower envelope of perpendicular slices along each wood
// segment. Include the exact lowest point, even on a tilted or forked log.
const sample={};
export function propClearance(st,height,dx=0,dy=0,dz=0,contact){
 let clearance=Infinity;
 for(const i of st.g.indices){
  const source=st.tile.ellipsoids[i],e=st.swashHeld?posedLobe(source,0,sample):source;
  const cross=Math.hypot(e.by,e.ny);
  const n=Math.max(2,Math.ceil(2*Math.hypot(e.ax,e.az)/.095));
  for(let j=0;j<=n+1;j++){
   const t=j>n?-e.ay/(Math.hypot(e.ay,cross)||1):2*j/n-1;
   const w=cross?Math.sqrt(Math.max(0,1-t*t))/cross:0;
   const x=e.cx+dx+t*e.ax-w*(e.bx*e.by+e.nx*e.ny);
   const z=e.cz+dz+t*e.az-w*(e.bz*e.by+e.nz*e.ny);
   const y=e.cy+dy+t*e.ay-w*cross*cross;
   const gap=y-height(x,z);
   if(gap<clearance){
    clearance=gap;
    if(contact)contact.set(x,y,z);
   }
  }
 }
 return clearance;
}
export {propClearance as woodClearance};
