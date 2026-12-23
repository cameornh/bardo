import {Vector3} from 'three';
import {shellGrowth,growthFrame} from './shell.js';

const {sin,cos,PI,abs,max,min,hypot}=Math;
const V=Vector3,cache=new WeakMap();
export const vaultBase=a=>a.height*.5;

// A single growth surface, from the folded apex down over a broad
// shoulder and back in under the animal. The last growth front is the
// aperture. Increase the bulb radius independently of the aperture by
// continuing the meridian after its widest point.
const arc=2.61,wall=.044;
function mantle(v){
 const {phase,wash,style}=shellGrowth(v.form,v.seed);
 const hand=sin(phase),slope=.38+.049*cos(phase);
 const fold=(u,q)=>u+.079*cos(q+phase)+.021*sin(3*q-3*u+phase)+.012*sin(5*q+u);
 function at(u,q,inset=0){
  const t=u*arc,h=cos(t),r=sin(t),g=fold(u,q),f=q+phase;
  // Uneven growth of the margin produces fluted shoulders. The longest
  // lobes turn back towards the apex. The inside grows over the flutes.
  const lobe=(station,n,skew)=>{
   const d=(g-station)/.074;
   const wave=n*q+skew+phase+1.45*sin(2*q+skew)+2*g;
   const tip=(.5+.5*cos(wave))**3;
   return (.013+.122*tip*(.68+.32*cos(3*q+skew)))*Math.exp(-d*d*(d>0?1.8:.74));
  };
  const flute=(lobe(.262,5,.7)+lobe(.472,7,2.8)+.91*lobe(.675,8,5.4))*
   min(1,2.3*r)*(1-.9*inset/wall);
  const curl=Math.exp(-12*u*u),flank=.072*sin(f*3+5*u)+.036*cos(5*q+4*u)+.026*sin(7*q+phase-8*u);
  const roll=.02*Math.exp(-(((u-.979)/.028)**2));
  // A recurved beak tapers out of the older growth at the pole.
  // Eccentric thickening sweeps the shoulders up one side of the bulb.
  const beak=Math.exp(-38*u*u);
  const radius=r*(1+flank*(1-u**4)-.24*curl);
  const lift=(.098*cos(q+phase)+.039*sin(2*q+phase))*r*sin(PI*u)**2;
  const dx=-.026-slope*curl+.058*h*r-.108*beak;
  const x=dx+(.628*radius+r*(roll-inset)+r*flute)*cos(q);
  const y=.452*(h-cos(arc))-.053+lift+.105*curl+.099*beak+flute*(h+.36*r)+h*(roll-inset);
  const z=hand*(.174*curl-.077*r*h)+.073*beak+(.552*radius+r*(roll-inset)+r*flute)*sin(q);
  return new V(x,y,z);
 }
 function tint(p,q,u,inside){
  const g=fold(u,q),f=phase+22*g+.42*sin(q*4+phase);
  const band=(.5+.5*cos(f))**4;
  const patina=.5+.5*sin(4*q-1.6*f+phase);
  const moon=.5+.5*sin(6*q+phase);
  if(inside){
   const light=.32+.5*u*u;
   return [light,light*(.735+.13*moon),light*(.62+.21*moon)];
  }
  const clay=band*(.31+.22*patina);
  const c=(.786+.086*wash-.176*clay-.025*patina)*(.76+.24*min(1,max(0,p.y*4)));
  return [c,c*(.916-.16*clay),c*(.793-.208*clay+.055*moon)];
 }
 return {at,tint,phase,style};
}

// Extending the thorax pitches the case on its rear shoulder. Use the
// same rigid transform for surface samples, hands and walking contact.
export function vaultPose(a){
 const t=a.extension,angle=.78*t*(1.25-.25*t),c=cos(angle),s=sin(angle);
 return {c,s,x:.37*(c-1),y:.47*s};
}

// Fit tangent covariances on the two faces of the same wall. The local
// coordinates drive the same etched growth lines as ordinary hobbleshells.
function tiles(v,lod){
 const {at,tint,phase,style}=mantle(v),rows=[];
 const [nu,nq]=[[14,26],[18,34],[32,56],[53,94]][lod];
 function patch(p,du,dq,color,thick,curve,etched=true,second){
  // A tilted growth front shears the parameter grid. Diagonalize its
  // tangent covariance to preserve coverage without a big flat tile
  // sticking out sideways at every pointed shoulder.
  const theta=.5*Math.atan2(2*du.dot(dq),du.lengthSq()-dq.lengthSq());
  const c=cos(theta),s=sin(theta);
  const a=du.clone().multiplyScalar(c).addScaledVector(dq,s);
  const b=dq.clone().multiplyScalar(c).addScaledVector(du,-s);
  const n=b.clone().cross(a).normalize();
  const A=a.length(),B=b.length();
  let bend=[A*curve,B*curve,0,0];
  if(second){
   // The normal component of the second derivative gives the change
   // of normal across the patch, including the twist at a flared edge.
   const [uu,qq,uq]=second.map(v=>-n.dot(v));
   const cross=(qq-uu)*c*s+uq*(c*c-s*s);
   bend=[(uu*c*c+qq*s*s+2*uq*s*c)/A,(uu*s*s+qq*c*c-2*uq*s*c)/B,
    cross/A,cross/B].map(x=>max(-.85,min(.85,x)));
  }
  const row={p:p.toArray(),a:a.toArray(),b:b.toArray(),normal:n.toArray(),color,thick,bend,reach:A+B};
  if(etched){
   const az=Math.atan2(n.x,n.z),east=new V(cos(az),0,-sin(az));
   row.etch=growthFrame({...row,p:[.8*p.x,.8*(p.y-.42),.8*p.z]},phase,min(.12,A),style);
   row.etch.push(Math.atan2(a.dot(n.clone().cross(east)),a.dot(east)));
  }
  rows.push(row);
 }
 for(const inset of lod?[0,wall]:[.5*wall]){
  const inner=inset===wall,steps=inner?Math.ceil(nu*.58):nu;
  for(let i=0;i<steps;i++){
   const u=(i+.5)/steps,count=max(6,Math.ceil(nq*(inner?.65:1)*min(1,1.23*sin(u*arc))));
   const h=PI/count;
   for(let j=0;j<count;j++){
    const q=(2*j+1)*h,p=at(u,q,inset);
    const d=.5/steps,scale=inner?-.86:.81;
    const near=at(u-d,q,inset),far=at(u+d,q,inset);
    const left=at(u,q-h,inset),right=at(u,q+h,inset);
    const a=far.clone().sub(near).multiplyScalar(scale);
    const b=right.clone().sub(left).multiplyScalar(.82);
    const second=lod?[
     far.add(near).addScaledVector(p,-2).multiplyScalar(4*scale**2),
     right.add(left).addScaledVector(p,-2).multiplyScalar(4*.82**2),
     at(u+d,q+h,inset).sub(at(u+d,q-h,inset)).sub(at(u-d,q+h,inset)).add(at(u-d,q-h,inset)).multiplyScalar(scale*.82)
    ]:null;
    patch(p,a,b,tint(p,q,u,inner),lod?max(.006,.17*min(a.length(),b.length())):.031,1.6,!inner,second);
   }
  }
 }
 // Turn the outer wall into the lining at the rolled lip.
 const count=Math.ceil(.66*nq),h=PI/count,steps=lod?3:1;
 function lip(theta,q){
  const p=at(1,q,wall*.5*(1-cos(theta)));
  const d=.019*sin(theta);
  p.x+=d*cos(q)*cos(arc);p.z+=d*sin(q)*cos(arc);p.y-=d*sin(arc);
  return p;
 }
 for(let j=0;j<count;j++)for(let k=0;k<steps;k++){
  const q=(2*j+1)*h,t=PI*(k+.5)/steps,p=lip(t,q);
  const a=lip(PI*(k+1)/steps,q).sub(lip(PI*k/steps,q)).multiplyScalar(.9);
  const b=lip(t,q+h).sub(lip(t,q-h)).multiplyScalar(.92);
  const light=.9+.07*cos(t);
  patch(p,a,b,[light,.892*light,.748*light],lod?.007:.022,1.2,false);
 }
 return rows;
}
export function vaultRows(v,lod){
 let entry=cache.get(v);
 if(!entry)cache.set(v,entry=[]);
 return entry[lod]??=tiles(v,lod);
}

// Load can bridge a pit as long as opposite points of the lip are
// supported. Use the actual growth margin so excavating the floor of a
// hollow does not pull the shell down with the removed sand.
const rims=new WeakMap();
export function rimSupport(a,land){
 let rim=rims.get(a.vault);
 if(!rim){
  const {at}=mantle(a.vault);
  rim=Array.from({length:16},(_,i)=>at(1,PI*i/8,wall/2));
  rims.set(a.vault,rim);
 }
 const c=a.len*cos(a.yaw),s=a.len*sin(a.yaw);
 const bed=p=>land.height(a.x+c*p.x-s*p.z,a.z+s*p.x+c*p.z);
 let top=-Infinity;
 for(let i=0;i<8;i++)top=max(top,min(bed(rim[i]),bed(rim[i+8])));
 return top;
}

// Transform the standing capsule into the mantle frame once. This also
// handles a tilted, held shell without rebuilding the wall or moving its
// aperture away from the drawn one. The 14 contact rings are independent
// of display detail. Fine surface relief lies outside this approximation.
function overlaps(a,p,eye,height,r,turn){
 const L=a.len,h=(height*.5-r)/L;
 const center=new V(p.x-a.x,p.y-eye+height*.5-a.y,p.z-a.z).divideScalar(L);
 if(center.lengthSq()>(1.4+h)**2)return false;
 const axis=new V(0,1,0);
 if(turn){
  center.applyQuaternion(turn);
  axis.applyQuaternion(turn);
 }
 const c=cos(a.yaw),s=sin(a.yaw);
 for(const v of [center,axis])v.set(c*v.x+s*v.z,v.y,c*v.z-s*v.x);
 center.y+=vaultBase(a)/L;
 if(!a.vault.empty){
  const f=-.15+.47*a.extension;
  // The soft body occupies the middle of the aperture.
  const d=max(-h,min(h,-center.dot(axis)+f*axis.x+.21*axis.y));
  if(hypot((center.x+d*axis.x-f)/.23,(center.y+d*axis.y-.21)/.22,(center.z+d*axis.z)/.27)<1)return true;
 }
 const pose=vaultPose(a);
 center.x-=pose.x;center.y-=pose.y;
 for(const v of [center,axis])v.set(pose.c*v.x+pose.s*v.y,pose.c*v.y-pose.s*v.x,v.z);
 const cut=r/L+.028;
 const sx=h*abs(axis.x),sy=h*abs(axis.y),sz=h*abs(axis.z);
 for(const {p:[x,y,z],a:u,b:v,normal:n,reach} of vaultRows(a.vault,0)){
  const X=center.x-x,Y=center.y-y,Z=center.z-z;
  const bound=cut+reach;
  if(abs(X)>sx+bound||abs(Y)>sy+bound||abs(Z)>sz+bound)continue;
  // Minimize squared distance along the capsule in each tile's
  // ellipsoid frame, inflating its radii by the player's radius.
  let ab=0,bb=0,aa=0;
  for(const e of [u,v,n]){
   const l=hypot(...e),m=1/(l*(cut+(e===n?0:l)));
   const A=(X*e[0]+Y*e[1]+Z*e[2])*m,B=(axis.x*e[0]+axis.y*e[1]+axis.z*e[2])*m;
   aa+=A*A;ab+=A*B;bb+=B*B;
  }
  const d=max(-h,min(h,-ab/bb));
  if(aa+d*(2*ab+bb*d)<1)return true;
 }
 return false;
}

export function sweepChambers(agents,start,end,eye,height,r,hand,parked){
 if(!agents)return;
 const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z;
 const span=hypot(x,y,z);
 if(!span)return;
 const n=Math.ceil(span/r);
 for(const a of agents){
  if(!a.vault||abs(a.x-start.x)>1.4*a.len+span||abs(a.z-start.z)>1.4*a.len+span)continue;
  const held=a.carried&&(hand?.find(i=>i.animal===a)??parked?.find(i=>i.animal===a));
  const turn=held?.turn?.clone().invert();
  if(overlaps(a,start,eye,height,r,turn))continue;
  for(let i=1;i<=n;i++){
   if(!overlaps(a,{x:start.x+x*i/n,y:start.y+y*i/n,z:start.z+z*i/n},eye,height,r,turn))continue;
   end.x=start.x+x*(i-1)/n;end.y=start.y+y*(i-1)/n;end.z=start.z+z*(i-1)/n;
   return true;
  }
 }
}
