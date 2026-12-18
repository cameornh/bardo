import {smoothMinimum} from './color-patches.js';

// The benthos shader reconstructs the holdfast from centre minus offset.
// Rebase every cluster and fractional split onto the original holdfast.
export function rebase(out,source){
 if(source.benthic){
  const [x,y,z,trait]=source.benthic;
  out.benthic=[x+out.cx-source.cx,y+out.cy-source.cy,z+out.cz-source.cz,trait];
 }
 if(source.deposit){
  const sx=source.anchor?.slopeX??0,sz=source.anchor?.slopeZ??0;
  const gap=source.deposit[3]-(out.cy-source.cy)+sx*(out.cx-source.cx)+sz*(out.cz-source.cz);
  out.deposit=[out.ay-sx*out.ax-sz*out.az,out.by-sx*out.bx-sz*out.bz,
   out.ny-sx*out.nx-sz*out.nz,Math.max(-3,Math.min(-1,gap))];
 }
}

// Fit the zero contour of a local smooth union back into the current cut.
// Everything is in object space, before instance motion, projection and SH
// shading. Never borrow coverage from another object or allocate extra splats.
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

// Radius along a ray, not the support of a tangent plane. The latter would
// join two long thin leaves even when their tips pass well beside each other.
function radius(p,x,y,z){
 const e=p.e;
 const a=x*e.ax+y*e.ay+z*e.az,b=x*p.bx+y*p.by+z*p.bz;
 const u=a*a*p.ia,v=b*b*p.ib;
 return 1/Math.sqrt(u*p.ia+v*p.ib/p.gain2+Math.max(0,1-u-v)*p.ic);
}

function frame(p,e,animal,gain){
 const bx=animal?e.sx:e.bx,by=animal?e.sy:e.by,bz=animal?e.sz:e.bz;
 const a=e.ax**2+e.ay**2+e.az**2,b=bx*bx+by*by+bz*bz;
 const c=animal?b*(e.thirdRatio??1)**2:e.nx**2+e.ny**2+e.nz**2;
 p.e=e;p.bx=bx;p.by=by;p.bz=bz;p.gain2=gain*gain;
 p.ia=1/a;p.ib=1/b;p.ic=1/(c*p.gain2);
 p.span=Math.sqrt(Math.max(a,b*p.gain2,c*p.gain2));
 p.width=Math.sqrt(b)*gain;
 p.valid=a>1e-16&&b>1e-16&&c>1e-16&&Number.isFinite(p.span);
 p.dx=p.dy=p.dz=p.da=p.db=p.dc=p.weight=0;
}

// At a facing tip the two signed distances are 0 and gap. Fit the
// smooth-min displacement there while holding the opposite tip fixed.
// Accumulate both sides before changing any covariance, so ordering cannot
// cascade and inflate a dense cluster.
function accumulate(p,x,y,z,r,bulge){
 const e=p.e;
 const u=(x*e.ax+y*e.ay+z*e.az)*p.ia*r;
 const v=(x*p.bx+y*p.by+z*p.bz)*p.ib*r;
 const a=u*u,b=v*v/p.gain2,c=Math.max(0,1-a-b);
 const w=bulge/r;
 const k=.5*w*w/Math.max(.34,a*a+b*b+c*c);
 p.da+=a*k;p.db+=b*k;p.dc+=c*k;
 p.dx+=x*bulge*w*.5;p.dy+=y*bulge*w*.5;p.dz+=z*bulge*w*.5;
 p.weight+=w;
}

function join(p,q,strength){
 const a=p.e,b=q.e;
 let x=b.cx-a.cx,y=b.cy-a.cy,z=b.cz-a.cz;
 const d2=x*x+y*y+z*z;
 if(d2<1e-16||d2>2.25*(p.span+q.span)**2)return;
 const d=Math.sqrt(d2);x/=d;y/=d;z/=d;
 const r=radius(p,x,y,z),s=radius(q,x,y,z);
 const gap=d-r-s;
 // The blend band is local to the narrower stroke. Strongly overlapping
 // lobes and genuine openings are already represented by the cut.
 const width=Math.min(r,s,p.width,q.width);
 if(Math.abs(gap)>=width)return;
 const parallel=(a.ax*b.ax+a.ay*b.ay+a.az*b.az)**2*p.ia*q.ia;
 const across=1-.5*((x*a.ax+y*a.ay+z*a.az)**2*p.ia+(x*b.ax+y*b.ay+z*b.az)**2*q.ia);
 // A continuous stroke already overlaps along its length.
 strength*=1-smooth((parallel-.80)/.16)*smooth((.16-across)/.10)*(1-smooth(gap/(.18*width)));
 const k=width*(1.08+.52*parallel*across);
 const bulge=(Math.min(0,gap)-smoothMinimum(0,gap,k))*strength*smooth(2-2*Math.abs(gap)/width);
 if(bulge<1e-5*width)return;
 accumulate(p,x,y,z,r,bulge);
 accumulate(q,-x,-y,-z,s,bulge);
}

// A bounded neighbourhood in spatial / anatomical order. A fractional child
// takes only its fraction of a slot, so no neighbour pops at an integer cut.
const ring=Array.from({length:8},()=>({}));
export function unionSilhouette(out,budget,count,{start=0,animal=false,gain=1,emerging,soft=false}){
 const strength=smooth(budget-1)*(1-smooth((budget/count-.55)/.45))*(soft ? .5 : 1);
 if(!strength||out.length-start<2)return;
 let rank=0;
 function flush(p){
  if(!p.weight)return;
  const e=p.e,t=1/p.weight;
  const a=1+p.da*t,b=1+p.db*t,c=1+p.dc*t;
  const f={...e,cx:e.cx+p.dx*t,cy:e.cy+p.dy*t,cz:e.cz+p.dz*t,
   ax:e.ax*a,ay:e.ay*a,az:e.az*a};
  if(animal){
   f.sx=e.sx*b;f.sy=e.sy*b;f.sz=e.sz*b;f.thirdRatio=(e.thirdRatio??1)*c/b;
   // Translucent animal rows accumulate optical depth. Compensate for
   // the increased footprint instead of making a visible dark seam.
   if(soft&&e.density!=null)f.density=e.density/(a*b);
  }else{
   f.bx=e.bx*b;f.by=e.by*b;f.bz=e.bz*b;f.nx=e.nx*c;f.ny=e.ny*c;f.nz=e.nz*c;
   rebase(f,e);
  }
  if(e.boundR!=null)f.boundR=e.boundR*Math.max(a,b,c);
  out[p.index]=f;
 }
 for(let i=start;i<out.length;i++){
  const p=ring[i%8];
  if(i>=start+8)flush(p);
  frame(p,out[i],animal,gain);
  p.index=i;p.rank=rank;
  p.presence=i===emerging?smooth(budget%1):1;
  if(p.valid)for(let j=i-1;j>=start&&j>i-8;j--){
   const q=ring[j%8],range=rank-q.rank;
   if(range>=6)break;
   if(q.valid)join(q,p,strength*p.presence*q.presence*smooth((6-range)/2));
  }
  rank+=p.presence;
 }
 for(let i=Math.max(start,out.length-8);i<out.length;i++){
  const p=ring[i%8];flush(p);p.e=null;
 }
}
