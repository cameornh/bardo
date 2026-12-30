// Length here is adult standing height. The flexible end of the tail
// can extend below it. All coordinates are in the swimming body frame.
const {sin,cos,min,max,atan2,hypot}=Math;
const clamp=(v,l,h)=>min(h,max(l,v));
const neutral=[-.24,-.12,.06,.19,.24,.3,.38,.46,.55,.63,.67,.72,.74,.7];
const ds=.056;
export const coil=()=>neutral.map(angle=>({angle,rate:0}));
// The fin mechanics are shared, while each articulated spine keeps its own shape.
export const dorsalRig=a=>a.seahorse??a.pipe;
export const dorsalAxis={forward:.48,up:Math.sqrt(1-.48**2)};

const mouth=[.294,-.014];
export const trunk=[[-.04,-.155,.046],[-.013,-.088,.079],[.009,-.008,.101],
  [.012,.066,.094],[-.024,.124,.067],[-.084,.181,.047],[-.121,.254,.042],
  [-.101,.329,.045],[-.038,.374,.053]];
export const snout=[[.028,.009,.069],[.097,.008,.064],[.143,-.008,.041],
  [.177,-.014,.019],[...mouth,.014]];
export const eyeSite=[.1,.023,.05];
export const seahorseMouth=a=>seahorseFrame(a).head(...mouth);
export function seahorseFrame(a){
 const r=a.seahorse,L=a.len*a.sizeScale;
 function frame(p,yaw,dip){
  const c=cos(yaw),s=sin(yaw),u=cos(dip),v=sin(dip);
  return (x,y,z=0)=>{
   const d=x*u+y*v;
   return {x:p.x+L*(c*d-s*z),y:p.y+L*(u*y-v*x),z:p.z+L*(s*d+c*z)};
  };
 }
 const body=frame(a,a.yaw,a.pitch);
 const [x,y]=trunk.at(-1),root=body(x,y);
 const dip=a.pitch+.26+r.nod,head=frame(root,a.yaw+r.neck,dip);
 return {body,head,L,dip};
}

// Variable-radius centreline shared by the body envelope, bed contacts,
// solid sweeps and the visible rings. Last node is the suction aperture.
export function seahorseSpine(a,{body,head}=seahorseFrame(a)){
 const nodes=[];
 let [x,y]=trunk[0],angle=0;
 for(const [i,q] of a.seahorse.tail.entries()){
  angle+=q.angle;
  x+=ds*sin(angle);y-=ds*cos(angle);
  nodes.push({...body(x,y),r:.009+.037*(1-(i+1)/neutral.length)});
 }
 nodes.reverse();
 for(const [u,v,r] of trunk)nodes.push({...body(u,v),r});
 for(const [x,y,r] of snout)nodes.push({...head(x,y),r});
 return nodes;
}

// A coiled tail has nonzero rest curvatures. Resolve the local water
// velocity normal to each link in its bending plane. Resist angular
// motion of all the upstream joints, and give the load back to the fish.
export function curlTail(a,h,L,surge,sway,rise,wet){
 let angle=-a.pitch,turn=0,x=0,y=0;
 const d=L*ds;
 for(const [i,q] of a.seahorse.tail.entries()){
  angle+=q.angle;
  const c=cos(angle),s=sin(angle);
  const velocity=c*surge+s*rise+d*(turn+.5*q.rate);
  const force=-wet*clamp(13*velocity,-5,5);
  q.rate+=h*(188*(neutral[i]-q.angle)-20*q.rate+.39*force/d);
  const next=q.angle+h*q.rate;
  q.angle=clamp(next,neutral[i]-.26,min(.91,neutral[i]+.26));
  if(next!==q.angle)q.rate=0;
  turn+=q.rate;
  surge+=turn*d*c;rise+=turn*d*s;
  const mass=.018*(1-i/neutral.length);
  x+=mass*c*force;y+=mass*s*force;
 }
 return {x,y,side:-1.2*sway};
}

// Either eye can follow a nearby moving target while the opposite
// one continues to scan. Changes of fixation take time even at rest.
export function watchBlades(a,dt,time){
 const {head}=seahorseFrame(a),r=a.seahorse,f=a.attention;
 for(const [i,eye] of r.eyes.entries()){
  const sign=2*i-1,p=head(eyeSite[0],eyeSite[1],eyeSite[2]*sign),yaw=a.yaw+r.neck;
  const dx=f?.x-p.x,dz=f?.z-p.z;
  const side=sign*(dz*cos(yaw)-dx*sin(yaw));
  const along=dx*cos(yaw)+dz*sin(yaw);
  const sees=f&&time<f.until&&side>-.4*along;
  const pan=sees?clamp(atan2(along,side),-1.04,1.14):.19+.54*sin(2*a.phase+4*i);
  const tilt=sees?clamp(atan2(f.y-p.y,hypot(dx,dz)),-.88,.69):.18*cos(a.phase+2*i);
  const g=-Math.expm1(-11*dt);
  eye.pan+=(pan-eye.pan)*g;eye.tilt+=(tilt-eye.tilt)*g;
 }
}
