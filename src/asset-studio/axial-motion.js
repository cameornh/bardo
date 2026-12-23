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

function contract(body,phase,h){
 const {nodes:n,turn,length}=body;
 let u=n[0].u=0,v=n[0].v=0;
 for(let i=1;i<n.length;i++){
  const q=n[i],t=(i-.5)/(n.length-1);
  const angle=.62*sin(phase-11*t)+turn*(.5-t);
  // Leave the vertical degree of freedom to gravity and link tension.
  const dy=q.y-n[i-1].y,d=sqrt(max(0,length*length-dy*dy));
  q.u=u-=cos(angle)*d;q.v=v-=sin(angle)*d;
 }
 const gain=-Math.expm1(-95*h);
 for(let i=0;i+8<n.length;i+=4)flex(n,i,i+8,gain);
 for(let i=n.length-9;i>=0;i-=4)flex(n,i,i+8,gain);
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

export function stepAxial(a,dt,ctx,drive){
 const body=axialBody(a,ctx.land);
 if(!(dt>0))return;
 rememberSpine(a);
 const {nodes:n,length}=body,s=a.spine,L=links*length;
 const space=contactSpace(ctx,a,L+.08),head=n[0],tail=n[links];
 const floors=n.map(q=>support(space,q,dt));
 const pin=a.carried&&body.pin;
 const hanging=!!pin||n.some((q,i)=>q.y>floors[i].y+q.r+.008);
 const steps=max(1,Math.ceil(dt*(hanging?240:120))),h=dt/steps;
 const passes=hanging?16:6;
 if(pin)pin.fx=pin.fy=pin.fz=0;
 const speed=drive?.speed??0,heading=drive?.heading??s.course;
 const drag=exp(-.26*h),chord=2*length*cos(.46);
 s.held=!!pin;
 for(let k=0;k<steps;k++){
  const course=atan2(head.z-tail.z,head.x-tail.x);
  body.effort+=(speed-body.effort)*(-Math.expm1(-13*h));
  const turn=clamp(2.1*wrap(heading-course),2.8)*min(1,abs(body.effort)*5/L);
  body.turn+=(turn-body.turn)*(-Math.expm1(-5*h));
  a.phase=(a.phase??0)+h*body.effort*16/L;
  const contacts=space.parts.length?linkContacts(space,n,floors,length):null;
  for(const q of n){
   q.ox=q.x;q.oy=q.y;q.oz=q.z;
   q.x+=h*drag*q.vx;q.z+=h*drag*q.vz;q.y+=h*(drag*q.vy-9.81*h);
  }
  contract(body,a.phase,h);
  for(const q of n)q.normal=0;
  const iterations=contacts?.length?max(12,passes):passes;
  for(let pass=0;pass<iterations;pass++){
   for(let j=0;j<links;j++){
    const i=pass%2?links-j-1:j,p=n[i],q=n[i+1],b=n[i+2];
    if(b&&(p.x-b.x)**2+(p.y-b.y)**2+(p.z-b.z)**2<chord*chord)constrain(p,b,chord);
    constrain(p,q,length);
   }
   if(pin){
    const q=n[pin.i],x=pin.x-q.x,y=pin.y-q.y,z=pin.z-q.z;
    const gain=min(.34,h*6/(passes*(hypot(x,y,z)||1)));
    const force=q.m*gain/(h*dt);
    pin.fx-=x*force;pin.fy-=y*force;pin.fz-=z*force;
    q.x+=x*gain;q.y+=y*gain;q.z+=z*gain;
   }
   if(contacts)for(const contact of contacts)separate(contact);
   for(let i=0;i<n.length;i++){
    const q=n[i],dy=max(0,floors[i].y+q.r-q.y);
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
   traction(q,n[max(0,i-1)],n[min(links,i+1)],normal);
  }
 }
 for(let i=0;i<n.length;i++){
  const q=n[i],f=floors[i];
  q.base=q.iy<0?anchor(f.part,q):null;
  if(q.iy<0)reaction(space,f.part,q,q.ix,q.iy,q.iz);
  s.joints[2*i]=q.x;s.joints[2*i+1]=q.z;s.elevations[i]=q.y;
 }
 space.finish();
 a.x=s.x=head.x;a.z=s.z=head.z;a.y=head.y-head.r;a.bed=floors[0].y;
 s.course=atan2(head.z-tail.z,head.x-tail.x);
 const tangent=atan2(head.z-n[1].z,head.x-n[1].x);
 const yaw=a.yaw;
 a.yaw=tangent;
 advanceGaze(a,dt,ctx.time??0);
 const goal=tangent+clamp((a.gazeWeight??0)*(a.gazeYaw??0),.83);
 a.yaw=yaw+clamp(wrap(goal-yaw),9*dt);
}
