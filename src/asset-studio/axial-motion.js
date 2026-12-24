import {wormPlans,wormSense,wormMuscle,wormResistance} from './vermiform.js';
import {constrain} from './passive-chain.js';
import {anchor,contactSpace,footing,follow,reaction,supportPlane} from './animal-support.js';
import {hits} from './wildlife-barriers.js';
import {fitSpine,links,rememberSpine,spineLength,spinePose} from './serpentine.js';
import {animalMass} from './wildlife-anatomy.js';
import {advanceGaze} from './animal-attention.js';

const {abs,hypot,atan2,min,max,sin,cos,sqrt,exp}=Math;
const clamp=(x,r)=>min(r,max(-r,x));
const wrap=x=>atan2(sin(x),cos(x));

// Convert the initial centreline to a tapered, free chain. No point of it
// is a locomotion controller. In particular the head has ordinary inertia.
export function axialBody(a,land){
 if(a.spine?.body)return a.spine.body;
 fitSpine(a);
 const s=a.spine,mass=animalMass(a);
 let sum=0;
 const nodes=[];
 for(let i=0;i<=links;i++){
  const [x,y,z,r]=spinePose(a,i,land);
  const m=r*r*(i===0||i===links?.5:1);
  nodes.push({x,y,z,m,r,vx:0,vy:0,vz:0});
  sum+=m;
 }
 for(const q of nodes)q.m*=mass/sum;
 s.elevations=nodes.map(q=>q.y);
 delete s.track;
 return s.body={nodes,length:spineLength(a)/links,turn:0,effort:0};
}

// A travelling change of preferred curvature, in material coordinates.
// Fit each overlapping stretch to its own centre of mass and best rotation.
// The corrections sum to zero force and zero yaw moment. Neither the course
// nor an absolute translation appears in this projection.
function flex(n,start,end,gain){
 let mass=0,x=0,z=0,u=0,v=0;
 for(let i=start;i<=end;i++){
  const q=n[i],m=q.m;
  mass+=m;x+=m*q.x;z+=m*q.z;u+=m*q.u;v+=m*q.v;
 }
 x/=mass;z/=mass;u/=mass;v/=mass;
 let dot=0,cross=0;
 for(let i=start;i<=end;i++){
  const q=n[i],du=q.u-u,dv=q.v-v;
  dot+=q.m*((q.x-x)*du+(q.z-z)*dv);
  cross+=q.m*((q.z-z)*du-(q.x-x)*dv);
 }
 const d=hypot(dot,cross);
 if(d<1e-14)return;
 const c=dot/d,s=cross/d;
 // The actuator bends in the local horizontal plane. Its leverage
 // vanishes on a vertical hanging section.
 let incline=0;
 for(let i=start+1;i<=end;i++){
  const q=n[i],p=n[i-1],dy=q.y-p.y;
  incline+=dy*dy/(1e-10+dy*dy+(q.x-p.x)**2+(q.z-p.z)**2);
 }
 gain*=exp(-7*incline/(end-start));
 for(let i=start;i<=end;i++){
  const q=n[i],du=q.u-u,dv=q.v-v;
  q.x+=gain*(x+c*du-s*dv-q.x);
  q.z+=gain*(z+s*du+c*dv-q.z);
 }
}

function contract(n,body,phase,h){
 const {turn,length}=body;
 let u=n[0].u=0,v=n[0].v=0;
 for(let i=1;i<n.length;i++){
  const q=n[i],t=(i-.5)/(n.length-1);
  const angle=.62*sin(phase-11*t)+turn*(.5-t);
  // Leave the vertical degree of freedom to gravity and link tension.
  const dy=q.y-n[i-1].y,d=sqrt(max(0,length*length-dy*dy));
  q.u=u-=cos(angle)*d;q.v=v-=sin(angle)*d;
 }
 fitBends(n,h,8);
}

function fitBends(n,h,width){
 const gain=-Math.expm1(-95*h);
 for(let i=0;i+width<n.length;i+=width/2)flex(n,i,i+width,gain);
 for(let i=n.length-width-1;i>=0;i-=width/2)flex(n,i,i+width,gain);
}

// Coulomb-limited slip relative to the material under each scale. Resisting
// sideways motion more strongly than forward motion rectifies the wave.
// No normal impulse, or no grip, means no horizontal thrust.
function traction(q,p,b,normal){
 const dx=p.x-b.x,dz=p.z-b.z,d=hypot(dx,dz);
 if(d<1e-8||!normal)return;
 const c=dx/d,s=dz/d,x=q.vx-q.sx,z=q.vz-q.sz;
 const along=c*x+s*z,across=c*z-s*x;
 const limit=q.mu*normal;
 const f=clamp(along,limit*(along<0?.43:.24));
 const g=clamp(across,limit*1.18);
 q.vx-=c*f-s*g;q.vz-=s*f+c*g;
 q.ix+=q.m*(c*f-s*g);q.iz+=q.m*(s*f+c*g);
}

function support(space,q,dt){
 const prev=follow(space.parts,q.base);
 const floor=footing(space,q.x,q.z,q.y+q.r*.6);
 const moving=prev&&prev.part===floor.part;
 q.sx=moving?(prev.x-q.x)/dt:0;q.sz=moving?(prev.z-q.z)/dt:0;
 q.mu=max(0,floor.friction);
 q.ix=q.iy=q.iz=0;
 return floor;
}

// Linearize near contacts at the beginning of a short substep. The
// contact point can lie anywhere between two masses. The normal impulse
// changes both velocities, while the link can still slide along the face.
function linkContacts(space,n,floors,length){
 const contacts=[];
 for(let i=1;i<n.length;i++){
  const a=n[i-1],b=n[i],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const margin=.42*length,r=a.r+margin;
  for(const part of space.parts){
   if(part.y+part.hy<=min(floors[i].y,floors[i-1].y)||
      (part===floors[i].part&&part===floors[i-1].part)||
      abs(a.x-part.x)>part.hx+r+abs(dx)||abs(a.y-part.y)>part.hy+r+abs(dy)||
      abs(a.z-part.z)>part.hz+r+abs(dz)||!hits(part,a.x,a.y,a.z,dx,dy,dz,r))continue;
   const count=Math.ceil(length/b.r);
   let best;
   for(let j=0;j<=count;j++){
    const t=j/count,x=a.x+t*dx,y=a.y+t*dy,z=a.z+t*dz;
    const plane=supportPlane(part,x,y,z,a.r+t*(b.r-a.r));
    if(plane.gap>margin||best&&plane.gap>=best.gap)continue;
    best={...plane,x,y,z,t,a,b,part,impulse:0};
   }
   if(best)contacts.push(best);
  }
 }
 return contacts;
}

function separate(c){
 const {a,b,x,y,z,t,nx,ny,nz,gap}=c,s=1-t;
 const depth=-gap-nx*(s*a.x+t*b.x-x)-ny*(s*a.y+t*b.y-y)-nz*(s*a.z+t*b.z-z);
 if(depth<=0)return;
 const j=depth/(s*s/a.m+t*t/b.m),u=j*s/a.m,v=j*t/b.m;
 a.x+=nx*u;a.y+=ny*u;a.z+=nz*u;
 b.x+=nx*v;b.y+=ny*v;b.z+=nz*v;
 c.impulse+=j;
}

// Simultaneous distance projection for a restrained, finely divided body.
// The two runs either side of the pin each have a tridiagonal J M⁻¹ Jᵀ.
// Solve along the actual link tangents so tension can reach a free end
// within a substep. The hand receives the opposite endpoint impulse.
function tension(nodes,pin,dir,work,scale){
 let count=0;
 for(let i=pin.i+dir;i>=0&&i<nodes.length;i+=dir){
  const p=nodes[i-dir],q=nodes[i],w=work[count],prev=work[count-1];
  const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,d=hypot(x,y,z);
  if(d<1e-10)break;
  w.x=x/d;w.y=y/d;w.z=z/d;
  const b=prev?-(prev.x*w.x+prev.y*w.y+prev.z*w.z)/p.m:0;
  w.diagonal=1/q.m+(prev?1/p.m-b*b/prev.diagonal:0);
  w.rhs=d-(dir>0?q:p).span-(prev?b*prev.rhs/prev.diagonal:0);
  w.b=b;
  count++;
 }
 let lambda=0;
 while(count){
  const i=pin.i+dir*count,p=nodes[i-dir],q=nodes[i],w=work[--count];
  lambda=(w.rhs-lambda)/w.diagonal;
  const x=lambda*w.x,y=lambda*w.y,z=lambda*w.z;
  q.x-=x/q.m;q.y-=y/q.m;q.z-=z/q.m;
  if(count){
   p.x+=x/p.m;p.y+=y/p.m;p.z+=z/p.m;
  }else{
   pin.fx+=x*scale;pin.fy+=y*scale;pin.fz+=z*scale;
  }
  lambda*=w.b;
 }
}

// Keep the mutable solve buffers local. Sending trial positions, material
// tangents and intermediate impulses to the renderer on every worker tick
// costs considerably more than publishing the converged body alone.
const workspaces=new WeakMap();
function muscleNodes(body){
 let nodes=workspaces.get(body);
 if(!nodes){
  nodes=body.nodes.map(()=>({
   x:0,y:0,z:0,m:0,r:0,rest:0,vx:0,vy:0,vz:0,base:null,
   sx:0,sz:0,mu:0,ix:0,iy:0,iz:0,ox:0,oy:0,oz:0,wet:0,u:0,v:0,
   grip:0,pad:0,stroke:0,extension:0,span:0,normal:0,share:0,chord:0,ground:0
  }));
  workspaces.set(body,nodes);
 }
 for(let i=0;i<nodes.length;i++){
  const q=nodes[i],p=body.nodes[i];
  q.x=p.x;q.y=p.y;q.z=p.z;q.r=p.r;q.m=p.m;q.rest=p.rest??p.r;
  q.span=body.length;
  if(i)q.share=q.m/(q.m+nodes[i-1].m);
  q.vx=p.vx;q.vy=p.vy;q.vz=p.vz;q.normal=p.normal??0;q.base=p.base;
 }
 return nodes;
}

// Assemble each bend bound once per change of muscle length. Use one
// local layout for all axial bodies, including after worker deserialization.
// A sweep over the links then only needs current endpoints and mass ratios.
function projectSpans(n,reverse){
 const count=n.length-1;
 for(let j=0;j<count;j++){
  const i=reverse?count-1-j:j,p=n[i],q=n[i+1];
  if(i+1<count){
   const b=n[i+2];
   const dx=p.x-b.x,dy=p.y-b.y,dz=p.z-b.z;
   if(dx*dx+dy*dy+dz*dz<q.chord*q.chord)constrain(p,b,q.chord);
  }
  constrain(p,q,q.span,q.share);
 }
}

export function stepAxial(a,dt,ctx,drive){
 const body=axialBody(a,ctx.land);
 if(!(dt>0))return;
 rememberSpine(a);
 const plan=a.worm&&wormPlans[a.speciesId],water=plan?wormSense(a,dt,ctx):-Infinity;
 const n=muscleNodes(body),length=body.length,s=a.spine,last=n.length-1,L=last*length;
 const space=contactSpace(ctx,a,L+.08),head=n[0],tail=n[last];
 const floors=n.map(q=>support(space,q,dt));
 const pin=a.carried&&body.pin;
 const work=pin&&plan?n.map(()=>({})):null;
 const hanging=!!pin||n.some((q,i)=>q.y>floors[i].y+q.r+.008);
 const steps=max(1,Math.ceil(dt*(hanging?240:120))),h=dt/steps;
 const passes=hanging?16:6;
 if(pin)pin.fx=pin.fy=pin.fz=0;
 const speed=drive?.speed??0,heading=drive?.heading??s.course;
 const drag=exp(-.26*h),bendCos=cos(.46);
 s.held=!!pin;
 for(let k=0;k<steps;k++){
  const course=atan2(head.z-tail.z,head.x-tail.x);
  body.effort+=(speed-body.effort)*(-Math.expm1(-13*h));
  const turn=clamp(2.1*wrap(heading-course),2.8)*min(1,abs(body.effort)*5/L);
  body.turn+=(turn-body.turn)*(-Math.expm1(-5*h));
  if(!plan)a.phase=(a.phase??0)+h*body.effort*16/L;
  const contacts=space.parts.length?linkContacts(space,n,floors,length):null;
  for(const q of n){
   q.ox=q.x;q.oy=q.y;q.oz=q.z;
   let gravity=9.81;
   if(plan){
    q.wet=min(1,max(0,.5+(water-q.y)/(2*q.r)));
    gravity*=1-q.wet*(1-plan.gravity);
   }
   q.x+=h*drag*q.vx;q.z+=h*drag*q.vz;q.y+=h*(drag*q.vy-gravity*h);
  }
  if(plan){
   wormMuscle(body,n,plan,h,L);
   fitBends(n,h,4);
  }else contract(n,body,a.phase,h);
  for(let i=0;i<=last;i++){
   const q=n[i];
   q.normal=0;q.ground=floors[i].y+q.r;
   if(i<last)q.chord=(q.span+n[i+1].span)*bendCos;
  }
  const iterations=contacts?.length?max(12,passes):passes;
  for(let pass=0;pass<iterations;pass++){
   projectSpans(n,pass%2);
   if(pin){
    const q=n[pin.i],x=pin.x-q.x,y=pin.y-q.y,z=pin.z-q.z;
    // Limit a single solve to a fraction of the local link length.
    // A centimetre-scale hand motion can cross many larval segments.
    const delta=work?min(h*6/passes,.09*length):h*6/passes;
    const gain=min(.34,delta/(hypot(x,y,z)||1));
    const force=q.m*gain/(h*dt);
    pin.fx-=x*force;pin.fy-=y*force;pin.fz-=z*force;
    q.x+=x*gain;q.y+=y*gain;q.z+=z*gain;
    if(work){
     tension(n,pin,1,work,1/(h*dt));
     tension(n,pin,-1,work,1/(h*dt));
    }
   }
   if(contacts)for(const contact of contacts)separate(contact);
   for(let i=0;i<n.length;i++){
    const q=n[i],dy=max(0,q.ground-q.y);
    q.y+=dy;q.normal+=dy/h;
   }
  }
  if(contacts)for(const c of contacts)if(c.impulse){
   const j=-c.impulse/h;
   reaction(space,c.part,c,j*c.nx,j*c.ny,j*c.nz);
  }
  for(let i=0;i<n.length;i++){
   const q=n[i],normal=q.normal;
   q.iy-=normal*q.m;
   q.vx=(q.x-q.ox)/h;q.vy=(q.y-q.oy)/h;q.vz=(q.z-q.oz)/h;
   if(plan)wormResistance(body,plan,q,n[max(0,i-1)],n[min(last,i+1)],h,normal);
   else traction(q,n[max(0,i-1)],n[min(last,i+1)],normal);
  }
 }
 for(let i=0;i<n.length;i++){
  const q=n[i],f=floors[i];
  q.base=q.iy<0?anchor(f.part,q):null;
  if(q.iy<0)reaction(space,f.part,q,q.ix,q.iy,q.iz);
  const p=body.nodes[i];
  p.x=q.x;p.y=q.y;p.z=q.z;
  p.vx=q.vx;p.vy=q.vy;p.vz=q.vz;p.base=q.base;p.normal=q.normal;
  if(plan){
   p.r=s.radii[i]=q.r;p.span=q.span;
   if(s.paddles){
    s.paddles[i]=L*plan.stroke*q.stroke;
    s.reach[i]=q.extension;
   }
  }
  s.joints[2*i]=q.x;s.joints[2*i+1]=q.z;s.elevations[i]=q.y;
 }
 // Contact belongs to the entire tick. A segment can leave its support
 // in the last substep after transferring a load earlier in the stride.
 a.contacts=n.some(p=>p.iy<0);
 space.finish();
 a.x=s.x=head.x;a.z=s.z=head.z;a.y=head.y-head.r;a.bed=floors[0].y;
 s.course=atan2(head.z-tail.z,head.x-tail.x);
 const tangent=atan2(head.z-n[1].z,head.x-n[1].x);
 if(plan){
  const q=n[s.root];
  a.x=s.x=q.x;a.z=s.z=q.z;a.y=q.y;a.bed=a.bedY=floors[s.root].y;
  a.vx=q.vx;a.vy=q.vy;a.vz=q.vz;a.speed=hypot(q.vx,q.vz);
  a.falling=!a.contacts&&q.y>water;
  a.ashore=q.y>water;
  a.yaw+=clamp(wrap(tangent-a.yaw),12*dt);
  return;
 }
 const yaw=a.yaw;
 a.yaw=tangent;
 advanceGaze(a,dt,ctx.time??0);
 const goal=tangent+clamp((a.gazeWeight??0)*(a.gazeYaw??0),.83);
 a.yaw=yaw+clamp(wrap(goal-yaw),9*dt);
}
