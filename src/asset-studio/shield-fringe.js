import {Vector3} from 'three';
import {trailingChain,advanceChain} from './passive-chain.js';
import {floorBelow} from './wildlife-routes.js';
import {horseshoe} from './shield-geometry.js';

const {sin,cos,abs,hypot,exp,sqrt,min,max,PI}=Math;
const ridge=(x,w)=>exp(-(x*x)/(w*w));

// The roots and the dorsal patches share the same curved shield.
export function helmet(u,v){
 const a=abs(u),t=(v-.33)/.67,r=sqrt(max(0,1-u*u)),b=max(0,-t)*2.03;
 const z=u*.25*(1-.07*b*b);
 const x=t<0?.056-b*(.109+.133*a**8):.056+.257*t*r;
 const flank=(1-u*u)*max(0,1-t*t);
 const ridgeHeight=.012*ridge(a-.54+.18*t,.072)+.009*ridge(a,.053)-.007*ridge(a-.405,.067);
 const y=-.034+(.112+ridgeHeight)*sqrt(flank)+.005*ridge(flank-.064,.042)
  -.018*b*a+.009*ridge(b-.88,.085);
 return [x,y,z];
}

// Sample the front arc at equal angles, continuing around both cheeks.
function comb(n){
 const result=[];
 for(let j=0;j<n;j++){
  const t=2*(j+.17*sin(j*3.7))/(n-1)-1,theta=min(PI/2,abs(t)*2.06)*Math.sign(t);
  const side=max(0,(abs(t)-.76)/.24);
  // The follicle sits under the rolled rim. A root on the upper face
  // would let the first segment emerge twice as it curved under the shell.
  const [x,y,z]=helmet(sin(theta),1-.88*side);
  const direction=theta+Math.sign(t)*.42*side+.13*sin(1.9*j)+.091*cos(2.5*j);
  result.push({x,y:y-.004,z,dx:cos(direction),dz:sin(direction)});
 }
 return result;
}

const adult=comb(21),young=comb(11);
const support={parts:[]},limits={bend:.83,stiffness:16,friction:18,drag:3.8,passes:4};
const v=new Vector3();
// A lock represents a small bundle. Mass is relative to a unit-mass
// carrier. The water field is sampled at body scale, immersion per link.
export function stepFringe(a,dt,land,surface,flow,turn){
 const w=a.walk,l=a.len*a.sizeScale;
 if(!(l>0&&dt>0))return;
 const hair=l>.12?adult:young,n=hair.length,c=cos(a.yaw),s=sin(a.yaw);
 if(w.fringe?.length!==l)w.fringe={length:l,locks:[]};
 const strands=w.fringe;
 const body={held:a.carried,mass:1};
 const medium={surface,flow,resistance:14,density:1.19,
  floor:land?(x,z)=>floorBelow(land,x,z,a.y):()=>-Infinity};
 const steps=min(6,Math.ceil(dt*40)),h=min(dt/steps,1/40);
 let fx=0,fz=0,torque=0;
 for(let j=0;j<n;j++){
  const f=hair[j];
  v.set(l*(f.x*c-f.z*s),l*f.y,l*(f.z*c+f.x*s));
  if(turn)v.applyQuaternion(turn);
  const root={x:a.x+v.x,y:a.y+v.y,z:a.z+v.z};
  v.set(f.dx*c-f.dz*s,.13,f.dz*c+f.dx*s).normalize();
  if(turn)v.applyQuaternion(turn);
  const span=l*(.259+.037*sin(j*1.48)+.022*sin(j*7.6+l*73));
  let lock=strands.locks[j];
  if(!lock){
   lock=strands.locks[j]=trailingChain(root,v,span,.005*l,.002/n,l>.12?5:4);
   lock.root=root;
   for(const q of lock.nodes){
    q.ground=medium.floor(q.x,q.z);
    q.y=max(q.y,q.ground+q.r);
   }
  }
  const p=lock.root,dx=root.x-p.x,dy=root.y-p.y,dz=root.z-p.z;
  // Transport discontinuous relocation (travel, hand pickup) without
  // injecting the entire jump as spring energy into centimetre links.
  const k=max(0,1-lock.length/(hypot(dx,dy,dz)||1e-12));
  if(k)for(const q of lock.nodes){
   q.x+=dx*k;q.y+=dy*k;q.z+=dz*k;
   q.ground=medium.floor(q.x,q.z);
  }
  for(let i=steps-1;i>=0;i--){
   const d=(1-k)*i/steps;
   const at=i?{x:root.x-d*dx,y:root.y-d*dy,z:root.z-d*dz}:root;
   const impulse=advanceChain(lock,support,at,v,h,body,limits,medium);
   fx+=impulse.x;fz+=impulse.z;
   torque+=(root.x-a.x)*impulse.z-(root.z-a.z)*impulse.x;
  }
  lock.root=root;
 }
 // The bed supports the vertical load. A prescribed grip takes the
 // reaction while the animal is held.
 if(!a.carried&&!a.falling&&w.contacts){
  a.vx+=fx;a.vz+=fz;w.spin+=torque/(horseshoe.inertia*l*l);
 }
}

// Interpolate neighbouring solved locks for close views. Each fibre
// tapers to its own length and shares the bends and contacts of its guides.
export function drawFringe(a,y,bed,pixels,rows,oval,visibility){
 const locks=a.walk?.fringe?.locks;
 if(!locks?.length)return;
 const l=a.len*a.sizeScale,n=locks.length-1;
 const fibres=pixels>=148?7:pixels>=80?4:pixels>=42?2:1;
 const stride=pixels>=42?2:4;
 const lift=y-a.y;
 for(let j=0;j<n*fibres;j++){
  const index=Math.floor(j/fibres),left=locks[index],right=locks[index+1];
  const m=left.nodes.length,seed=j*2.39996+l*12;
  const extent=.89+.108*sin(seed*5.1),tone=.848+.115*cos(seed*.777);
  const gauge=l*(fibres===7?.00385:fibres===4?.0063:fibres===2?.009:.015)*(.94+.21*cos(3.6*seed));
  let x,h,z;
  for(let i=0;;i=Math.min(m,i+stride)){
   const t=i/m;
   const f=(j%fibres+.5+.29*sin(seed*2.82))/fibres;
   // Neighboring ends gather into loose fans, with wisps between them.
   const k=min(1,max(0,f+(.45-f)*.27*t+.19*sin(seed+4*t)*t));
   const A=i?left.nodes[i-1]:left.root,B=i?right.nodes[i-1]:right.root;
   let X=A.x+(B.x-A.x)*k,H=A.y+(B.y-A.y)*k+lift*(1-t),Z=A.z+(B.z-A.z)*k;
   const r=gauge*(1.13-.67*t);
   if(i){
    const end=min(1,1+(extent-t)*m/(i%stride||stride));
    X=x+(X-x)*end;H=h+(H-h)*end;Z=z+(Z-z)*end;
    if(bed)H=max(H,bed.height(X,Z)+r);
    const dx=X-x,dy=H-h,dz=Z-z,d=hypot(dx,dy,dz);
    if(d>1e-7){
     const w=hypot(dx,dz),q=.53+min(.13,.39*r/d);
     const e=oval(rows,(x+X)*.5,(h+H)*.5,(z+Z)*.5,q*dx,q*dy,q*dz,
      w?r*dz/w:r,0,w?-r*dx/w:0,.84,tone,tone*.984,tone*.937,
      visibility*(.94-.16*t),.32,a.ashore?0:1,.62,0,.18,.01);
     if(!e)return;
     e.bedAligned=e.micro=e.worldFibre=true;
    }
   }
   if(i===m||t>=extent)break;
   x=X;h=H;z=Z;
  }
 }
}
