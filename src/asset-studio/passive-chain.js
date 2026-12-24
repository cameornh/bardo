import {sweepChain} from './chain-sweep.js';
import {hits} from './wildlife-barriers.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {reaction} from './animal-support.js';

const {hypot,cos,max,abs,exp}=Math;

// World-space links, tapering in both mass and contact radius. The rest
// direction is supplied only at the root. The free end has no heading goal.
export function trailingChain(root,direction,span,radius,mass,count,profile){
 const nodes=[];
 for(let i=1;i<=count;i++){
  const t=i/count,x=root.x+direction.x*span*t,z=root.z+direction.z*span*t;
  nodes.push({x,y:root.y,z,r:0,m:0,vx:0,vy:0,vz:0});
 }
 const chain={nodes,length:span/count,load:0};
 resizeChain(chain,span,radius,mass,profile);
 return chain;
}

// A growing appendage keeps its contacts and velocities. Distribute its
// mass by cross-sectional area, using the same radii for collision.
export function resizeChain(chain,span,radius,mass,profile){
 const {nodes}=chain,n=nodes.length;
 chain.length=span/n;
 let weights=0;
 for(let i=0;i<n;i++){
  const q=nodes[i],taper=radius*(1-.61*((i+1)/n));
  q.r=profile?profile((i+.5)/n,taper):taper;
  q.m=q.r*q.r;
  weights+=q.m;
 }
 for(const q of nodes)q.m*=mass/weights;
}

// Mass-weighted distance constraints. A one-way forward pass can amplify
// a millimetre of noise into a whip at the tip even after the animal stops.
// Solve from both ends and apply the opposite projection to the parent.
export function constrain(p,q,length,share){
 const rx=q.x-p.x,ry=q.y-p.y,rz=q.z-p.z;
 // All link displacements are bounded world-space metres.
 const d=Math.sqrt(rx*rx+ry*ry+rz*rz);
 if(d<1e-10)return;
 const error=(d-length)/d;
 share??=q.m/(q.m+p.m);
 p.x+=rx*error*share;p.y+=ry*error*share;p.z+=rz*error*share;
 q.x-=rx*error*(1-share);q.y-=ry*error*(1-share);q.z-=rz*error*(1-share);
}

const weights=new WeakMap();
function linkWeights(chain,parent){
 const n=chain.nodes;
 let r=weights.get(chain);
 if(!r||r.length!==n.length)weights.set(chain,r=new Float64Array(n.length));
 for(let i=0;i<n.length;i++)r[i]=n[i].m/(n[i].m+(i?n[i-1].m:parent));
 return r;
}

// A minimum chord across neighbouring links bounds the hinge angle.
// The first chord uses a virtual link along the parent tangent.
export function advanceChain(chain,space,root,dir,h,body,limits,medium){
 const {nodes,length}=chain,parts=space.parts;
 const chord=2*length*cos(.5*limits.bend);
 const drag=exp(-h*limits.drag);
 const base={...root,m:body.mass};
 const guide={x:base.x-dir.x*length,y:base.y-dir.y*length,z:base.z-dir.z*length,m:body.mass};
 const n=nodes.length;
 for(let i=0;i<n;i++){
  const q=nodes[i];
  q.ox=q.x;q.oy=q.y;q.oz=q.z;
  if(medium&&q.y<medium.surface){
   // Integrate linear drag relative to orbital velocity, with buoyancy.
   const k=medium.resistance,flow=medium.flow;
   const blend=-Math.expm1(-k*h),down=9.81*(1-1/medium.density);
   const cell=medium.exchange?.point(q.x,q.y,q.z,medium.surface,q.ground);
   if(cell){
    // Integrate the same constant gravity and buoyancy under drag.
    // Only the non-gravitational part of the impulse loads the water.
    const dy=(cell.v-q.vy-down/k)*blend+down*h;
    pressure(cell,q.m*(9.81-down)*h);
    fluidImpulse(q,q.m,cell,(cell.u-q.vx)*blend,dy,(cell.w-q.vz)*blend,blend);
    q.vy-=down*h;
    q.x+=q.vx*h;q.z+=q.vz*h;q.y+=q.vy*h;
   }else{
    q.x+=(q.vx+(flow.x-q.vx)*blend)*h;
    q.z+=(q.vz+(flow.z-q.vz)*blend)*h;
    q.y+=(q.vy+((flow.y??0)-q.vy-down/k)*blend)*h;
   }
  }else{
   q.x+=q.vx*drag*h;q.z+=q.vz*drag*h;q.y+=(q.vy*drag-9.81*h)*h;
  }
  q.y=max(q.y,q.ground+q.r);
 }
 // An active chain can recruit muscles to aim successive segments.
 // A damped spring pulls each mass toward the integrated rest curve.
 // Return its impulse and yaw moment to the mounting body. Contacts
 // and joint limits are solved afterwards and can defeat the motion.
 let moment=0;
 if(dir.muscle){
  let x=root.x,y=root.y,z=root.z;
  const k=(h*dir.muscle/(1+h*dir.muscle))**2;
  for(let i=0;i<n;i++){
   const q=nodes[i],axis=dir.tangent((i+.5)/n);
   x+=axis.x*length;y+=axis.y*length;z+=axis.z*length;
   const dx=k*(x-q.x),dy=k*(y-q.y),dz=k*(z-q.z),r=q.m/body.mass;
   moment+=q.m*((q.z-root.z)*dx-(q.x-root.x)*dz)/h;
   q.x+=dx;q.y+=dy;q.z+=dz;
   base.x-=dx*r;base.y-=dy*r;base.z-=dz*r;
  }
 }
 const smooth=1-exp(-h*limits.stiffness);
 // Straightening a bend transfers equal and opposite impulses to its
 // neighbours. This leaves straight translation unchanged.
 for(let i=0;i<n;i++){
  const p=i?nodes[i-1]:base,q=nodes[i],r=i>1?nodes[i-2]:i?base:guide;
  const k=smooth*p.m/(2+p.m/q.m+p.m/r.m);
  const dx=k*(r.x+q.x-2*p.x),dy=k*(r.y+q.y-2*p.y),dz=k*(r.z+q.z-2*p.z);
  p.x+=2*dx/p.m;p.y+=2*dy/p.m;p.z+=2*dz/p.m;
  q.x-=dx/q.m;q.y-=dy/q.m;q.z-=dz/q.m;
  r.x-=dx/r.m;r.y-=dy/r.m;r.z-=dz/r.m;
 }
 // Both endpoint masses stay fixed throughout all constraint sweeps.
 const ratios=parts.length?linkWeights(chain,body.mass):null;
 const contacts=[];
 let bx=0,by=0,bz=0,ix=0,iy=0,iz=0;
 if(!parts.length)sweepChain(nodes,limits.passes??10,h,base,guide,length,chord);
 else for(let pass=0;pass<(limits.passes??10);pass++){
  for(let j=0;j<n;j++){
   const i=pass%2?j:n-1-j;
   const q=nodes[i],p=i?nodes[i-1]:base,r=i>1?nodes[i-2]:i?base:guide;
   if((q.x-r.x)**2+(q.y-r.y)**2+(q.z-r.z)**2<chord*chord)constrain(r,q,chord);
   constrain(p,q,length,ratios[i]);
  }
  for(let i=0;i<n;i++){
   const q=nodes[i];
   q.y=max(q.y,q.ground+q.r);
   for(const p of parts){
    if(q.support!=null&&p.handle===q.support)continue;
    if(abs(p.x-q.x)>p.hx+length||abs(p.z-q.z)>p.hz+length)continue;
    const x=q.x-q.ox,y=q.y-q.oy,z=q.z-q.oz;
    if(!hits(p,q.ox,q.oy,q.oz,x,y,z,q.r,true))continue;
    const c=contacts[i]??={p,x:0,y:0,z:0};
    c.x+=x;c.y+=y;c.z+=z;
    q.x=q.ox;q.y=q.oy;q.z=q.oz;
    // Long-range constraint for a taut, obstructed chain. Project the
    // base onto the reachable sphere. There is no enduring attachment.
    const dx=base.x-q.x,dy=base.y-q.y,dz=base.z-q.z;
    const d=hypot(dx,dy,dz),limit=(i+1)*length;
    if(!body.held&&d>limit){
     const f=(d-limit)/d;
     bx-=dx*f;by-=dy*f;bz-=dz*f;
     base.x-=dx*f;base.y-=dy*f;base.z-=dz*f;
     guide.x-=dx*f;guide.y-=dy*f;guide.z-=dz*f;
     const k=f*body.mass/q.m;
     c.x+=k*dx;c.y+=k*dy;c.z+=k*dz;
    }
    break;
   }
  }
 }
 for(let i=0;i<n;i++){
  const q=nodes[i],contact=contacts[i];
  if(medium?.floor){
   // Small, very light sections can travel several link lengths per
   // sample in a breaker. Limit residual stretch after the bend passes
   // and send the tension impulse back to the carrier.
   const p=i?nodes[i-1]:root;
   const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,d=hypot(x,y,z);
   if(d>length){
    const f=1-length/d;
    q.x-=x*f;q.y-=y*f;q.z-=z*f;
    ix+=x*f*q.m/h;iy+=y*f*q.m/h;iz+=z*f*q.m/h;
   }
   q.ground=medium.floor(q.x,q.z);
   q.y=max(q.y,q.ground+q.r);
  }
  const friction=q.y<=q.ground+q.r+1e-6?exp(-h*limits.friction):1;
  q.vx=(q.x-q.ox)/h*friction;q.vy=(q.y-q.oy)/h;q.vz=(q.z-q.oz)/h*friction;
  if(contact)reaction(space,contact.p,q,q.m*contact.x/h,q.m*contact.y/h,q.m*contact.z/h);
 }
 const x=body.mass/h*(base.x-root.x+guide.x-root.x+dir.x*length-bx);
 const y=body.mass/h*(base.y-root.y+guide.y-root.y+dir.y*length-by);
 const z=body.mass/h*(base.z-root.z+guide.z-root.z+dir.z*length-bz);
 chain.load=hypot(x+ix,y+iy,z+iz)/h;
 return {x:x+ix,y:y+iy,z:z+iz,bx,by,bz,moment};
}
