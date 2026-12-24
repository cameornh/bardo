import {displayBedOffset} from './fauna-contact.js';
import {wormPlans} from './vermiform.js';

const {hypot,sin,cos}=Math;
const flat=[0,0,0,0];
const ink=[.005,.003,.008],wine=[.31,.063,.033],copper=[.56,.163,.066];
const red=[.46,.128,.071],rose=[.68,.305,.186],russet=[.25,.044,.016],cream=[.87,.7,.48];
const honey=[.65,.32,.04],rust=[.75,.092,.038],brown=[.088,.03,.009];

// Subdivide material links for pigment and bristles only. Every detail
// level uses the same joints, cross sections and paddle displacements.
export function drawWorm(a,out,ellipsoid,pixels,visibility,land,bed){
 const {joints:xz,elevations,radii:r,paddles,reach}=a.spine;
 // Only the drawing uses the tessellated sand. Apply its discrepancy at
 // each contact, preserving the free portion of a lifted body.
 const y=bed&&land&&bed!==land?elevations.map((h,i)=>{
  const x=xz[2*i],z=xz[2*i+1],floor=land.height(x,z);
  return h+displayBedOffset(bed.height(x,z),floor,h-floor,r[i]);
 }):elevations;
 const plan=wormPlans[a.speciesId],fine=pixels>=64,last=r.length-1;
 const nap=!!plan.strain,water=a.ashore?0:1;
 function mark(p,q,radius,color,soft=.065){
  const x=q[0]-p[0],h=q[1]-p[1],z=q[2]-p[2],d=hypot(x,h,z);
  const f=d?.5+.78*radius/d:0,l=hypot(x,z);
  const e=ellipsoid(out,(p[0]+q[0])*.5,(p[1]+q[1])*.5,(p[2]+q[2])*.5,
   d?x*f:radius,h*f,z*f,l?-z*radius/l:0,0,l?x*radius/l:radius,
   1,...color,visibility,soft,water,.58,0,0,0);
  if(e)e.micro=e.bedAligned=true;
 }
 function dot(p,r,c,soft){mark(p,p,r,c,soft);}
 for(let i=0;i<last;i++){
  const x=xz[2*i],z=xz[2*i+1],dx=x-xz[2*i+2],dy=y[i]-y[i+1],dz=z-xz[2*i+3];
  const h=hypot(dx,dz),d=hypot(h,dy)||1e-9,c=h?dx/h:cos(a.yaw),s=h?dz/h:sin(a.yaw);
  // Coordinates along the link, then forward, dorsal and lateral offsets.
  const at=(t,f=0,v=0,w=0)=>{
   const u=(h*f-dy*v)/d;
   return [x-t*dx+c*u-s*w,y[i]-t*dy+(dy*f+h*v)/d,z-t*dz+s*u+c*w];
  };
  const R=.5*(r[i]+r[i+1]),P=at(0),Q=at(1);
  const color=nap?a.color.map(v=>v*(.94+.075*cos(2.6*i))):plan.cilia?wine:plan.prolegs?(!i?brown:i%2?rust:red):i%3?red:rose;
  mark(P,Q,R,color);
  if(pixels<12)continue;
  if(nap){
   dot(P,r[i],color);
   if(fine){
    const count=pixels>240?128:31;
    for(let j=0;j<count;j++){
     const angle=2.39996*j+2.1*i,t=(j+.5)/count;
     const fuzz=.5+.5*sin(j*33.331+i*85.18);
     const radius=(r[i]+(r[i+1]-r[i])*t)*(1.064+.13*fuzz);
     const up=cos(angle),side=sin(angle);
     const p=at(t,0,radius*up,radius*side),d=R*(count>40?.126:.21)*(.86+.32*fuzz);
     const tint=1.05+.19*fuzz;
     const e=ellipsoid(out,...p,d,0,0,0,0,d,1,color[0]*tint,color[1]*tint,color[2]*tint,visibility*.36,.96,water,.83,0,0,0);
     if(e){
      e.nx=-s*side;e.ny=up;e.nz=c*side;
      e.bend=flat;e.skin=e.micro=e.bedAligned=true;
     }
    }
   }
   if(!i)for(const side of [-1,1])dot(at(0,.51*r[0],.58*r[0],side*.64*r[0]),.182*r[0],ink);
  }else if(plan.prolegs){
   for(const side of [-1,1]){
    if(i===1||i===last-1)mark(P,at(.21,0,-.61*R,side*1.84*R),.23*R,honey);
    if(!i)mark(P,at(0,1.34*R,0,side*.46*R),.19*R,brown);
   }
  }else{
   const stripe=plan.cilia?copper:russet;
   if(fine)mark(at(0,0,.93*r[i]),at(1,0,.93*r[i+1]),.23*R,stripe);
   for(const side of [-1,1]){
    if(!i){
     dot(at(.08,0,.83*R,side*.56*R),.185*R,ink);
     if(plan.cilia)dot(at(.38,0,.83*R,side*.56*R),.15*R,ink);
     else mark(P,at(0,1.9*R,.18*R,side*1.21*R),.24*R,honey);
    }
    if(!paddles)continue;
    const count=fine?3:1;
    for(let j=0;j<count;j++){
     const t=(j+.5)/count,f=paddles[i]+(paddles[i+1]-paddles[i])*t;
     const press=reach[i]+(reach[i+1]-reach[i])*t;
     const w=side*R*2.03,h=R*(.42-1.29*press);
     const tip=at(t,f,h,w);
     mark(at(t),tip,.41*R,rose);
     if(fine)for(const sign of [-1,1])mark(tip,at(t,f+sign*.42*R,Math.max(-.97*R,h-.27*R),w*1.4),.085*R,cream);
    }
   }
  }
 }
}
