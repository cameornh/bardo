// Working envelope in body lengths. The stroke can reach into a
// sediment face. Only parcel occupancy determines whether it is open.
import {indexAt,level,step,surface,solid,width} from './sediment-volume.js';
import {bottomLayer} from './urchin-bed.js';

const {min,max,abs,sqrt,cos,sin,PI,hypot}=Math;
export const reach=.777,bend=.18;
export function looseDepth(land,x,z,h,L){
 return bottomLayer(land,x,z,h,L).soft;
}

export function section(p){
 const depth=p.soil?max(0,-surface(p,indexAt(p,p.x,p.z),level-p.dig.depth+1)/p.length):
  p.bound*(p.cut??(.55-.117*p.lining));
 const q=sweepSection(p,depth);
 if(p.soil)q.fork=p.dig.fork;
 return q;
}

export function sweepSection(p,depth){
 const r=p.r/p.length,flare=p.flare??.174*(1-p.lining);
 const run=2*(reach-bend),rise=max(0,depth-r-bend);
 const path=run+PI*bend+2*rise;
 // The turning bay widens over the central run, tapering to each neck.
 // One blind side excavation descends from the widened wall. It stores
 // water but contributes no second outlet to the hydraulic circuit.
 const clearance=max(0,(p.soft??Infinity)-depth);
 const fork=flare>0?min(1,flare/.174,(clearance+.15*r)/.126)*max(0,min(1,(depth-2*r)/.16)):0;
 return {r,flare,depth,path,fork};
}

function halfBay(q,x){
 const t=min(1,max(0,(.65-abs(x))/.24));
 return q.flare*t*t*(3-2*t);
}

// Lower intersection with the round bore including its quarter-turn
// elbows. The origin for y is the undisturbed surface at this point.
export function invert(q,u,v){
 const {depth,r}=q;
 const x=abs(u),s=max(0,x-(reach-bend));
 const side=max(0,abs(v)-halfBay(q,x));
 const h=r*r-side*side;
 const a=bend+sqrt(max(0,h));
 let bottom=h>0&&s<a?min(0,r-depth+bend-sqrt((a-s)*(a+s))):0;
 if(q.fork){
  const t=max(0,min(.36*q.fork,v-.26));
  const b=(.85*r*q.fork)**2-(u-.4*t)**2-(v-.26-t)**2;
  if(b>0)bottom=min(bottom,r-depth-.35*t-sqrt(b));
 }
 return bottom;
}

// A solved foot or bristle rests on solid material below the working
// axis. The first intact layer overhead is a roof, not a foothold.
function volumeBed(p,q,land,inside){
 const cell=width(p),k=level-p.dig.depth+Math.max(1,Math.round(q.r/step));
 return {
  floor(x,z){
   const i=indexAt(p,x,z),h=land.height(x,z);
   return h+surface(p,i,inside?k:undefined);
  },
  confine:inside?(node,h)=>{
   const y=node.y-land.height(node.x,node.z);
   if(y>node.r)return;
   const c=cos(p.yaw),s=sin(p.yaw);
   for(const dir of [-1,1]){
    const dx=-s*dir,dz=c*dir;
    for(let t=.5*cell;t<node.r;t+=cell){
     if(!solid(p,indexAt(p,node.x+dx*t,node.z+dz*t),y))continue;
     const push=min(h*p.length*1.8,node.r-t);
     node.x-=dx*push;node.z-=dz*push;
     break;
    }
   }
  }:null,
  height:()=>-Infinity
 };
}

export function localBed(p,q,land,inside){
 if(p.soil)return volumeBed(p,q,land,inside);
 const L=p.length,c=cos(p.yaw)/L,s=sin(p.yaw)/L;
 return {
  floor(x,z){
   const h=land.height(x,z);
   const dx=x-p.x,dz=z-p.z;
   const u=c*dx+s*dz,v=c*dz-s*dx;
   if(inside)return h+L*invert(q,u,v);
   return h+L*bank(q,u,v);
  },
  // Project a finite segment against the curved cheeks. The vertical
  // floor alone would let a bristle walk out through the side, then
  // teleport up onto the roof at the next support sample. Only push
  // inward below the lip. Above it the animal can slide straight out.
  confine:inside?(node,h,floor)=>{
   const dx=node.x-p.x,dz=node.z-p.z;
   const u=c*dx+s*dz,v=c*dz-s*dx;
   const wall=max(0,abs(v)-halfBay(q,u));
   if(!wall||abs(u)>reach+q.r||wall>=q.r)return;
   const y=(node.y-floor)/L+invert(q,u,v);
   const radius=node.r/L;
   if(y>=radius||q.depth<=0)return;
   const offset=min(0,y+q.depth-q.r);
   const dist=hypot(offset,wall);
   const push=min(h*L*1.8,L*(dist+radius-q.r)*wall/dist);
   if(push<=0)return;
   const dv=Math.sign(v)*push*L;
   node.x+=s*dv;node.z-=c*dv;
  }:null,
  height:()=>-Infinity
 };
}

// Circle area below a horizontal plane y from its centre.
function segment(r,y){
 if(y<=-r)return 0;
 if(y>=r)return PI*r*r;
 return r*r*Math.acos(-y/r)+y*sqrt(r*r-y*y);
}

// Excavated bulk per L³ at equal packing. A complete sweep has volume
// area × path. During digging, integrate clipped elbows in eight slices
// across the bore. Opposite bends together make one circular segment
// with another subtracted from the inside of the turn.
export function capacity(q){
 const {r,depth,flare,path,fork}=q;
 if(depth<=0)return 0;
 const y=depth-r,h=y-bend;
 let volume=PI*r*r*path;
 if(h<0){
  volume=segment(r,y)*2*(reach-bend);
  const step=Math.acos(max(0,-y/r))/8;
  for(let i=0;i<8;i++){
   const b=r*cos((i+.5)*step);
   volume+=2*b*step*(segment(bend+b,h)-segment(bend-b,h));
  }
 }
 // The taper integrates to a half-length of .53. Approximate the
 // small overlap at the blind junction by the end of the branch.
 const strip=2*.53*2*flare*min(depth,2*r);
 return volume+strip+PI*(.85*r*fork)**2*.36*fork;
}

// Analytical integration reference for unvoxelized sections only.
// Each exit receives half the spoil. Integrate 2πρ h(ρ) dρ outward
// from the bore for the quadratic apron. A cohesive tube's rim is
// secreted above the sediment and is not part of this grain budget.
export function apron(p,q){
 const height=q.depth>0?q.r*.75*p.bound:0;
 const area=height?capacity(q)/(4*PI*height):0;
 // More material travels away from the run. Average the square
 // of the angular spread (1 + .74 cos θ) over the annulus.
 const k=1+.74**2/2;
 const width=(sqrt(4*q.r*q.r+12*k*area)-2*q.r)/k;
 return {height,width};
}

export function bank(q,u,v){
 const {r,width,height}=q;
 if(!width)return 0;
 const x=abs(u)-reach,d=hypot(x,v);
 if(d<r-1e-9)return 0;
 const t=(d-r)/(width*(1+.74*x/d));
 return height*max(0,1-t)**2;
}

// Signed distance in the local section, negative in the water. The two
// quarter circles join the straight run tangentially to the risers.
// The blind end starts on the far cheek of the turning chamber.
export function bore(q,u,y,v){
 const {r,depth,fork}=q;
 const x=abs(u),s=x-reach+bend,h=y+depth-r-bend;
 const d=s<=0?h+bend:h>=0?s-bend:hypot(s,h)-bend;
 const w=max(0,abs(v)-halfBay(q,x));
 let wall=hypot(d,w)-r;
 if(fork){
  const t=max(0,min(.36*fork,v-.26));
  wall=min(wall,hypot(u-.4*t,y+depth-r+.35*t,v-.26-t)-.85*r*fork);
 }
 return wall;
}

// The survey section removes the roof for inspection only. A real
// probe must enter via a neck or already be within the passage.
export function galleryProbe(p,eye){
 const q=section(p),L=p.length,c=cos(p.yaw)/L,s=sin(p.yaw)/L;
 const open=(x,y,z,h)=>{
  const dx=x-p.x,dz=z-p.z,u=c*dx+s*dz,v=c*dz-s*dx;
  const d=(y-h)/L;
  if(eye&&d>=.025*q.r-q.depth){
   const back=(eye.z-p.z)*c-(eye.x-p.x)*s>0?-v:v;
   if(back<=.31*q.r+halfBay(q,u)&&hypot(max(0,abs(u)-reach),v)<q.r+q.flare+.075+max(0,d+q.depth)*1.9)return true;
  }
  if(p.soil)return !solid(p,indexAt(p,x,z),y-h);
  const port=p.ports[u<0?0:1];
  const deposit=max(0,h-port.bed);
  if(deposit&&d>-.14&&hypot(abs(u)-reach,v)<q.r+.02){
   const open=max(0,q.r-deposit/(L*p.bound*(.75+.66*p.lining)));
   if(hypot(abs(u)-reach,v)>=open)return false;
  }
  return bore(q,u,d,v)<0;
 };
 if(p.soil)open.spacing=.5*width(p);
 return open;
}
