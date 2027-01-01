// Stance, limb lengths and displaced area all scale with the same animal.
// The short anterior pairs manipulate food and cannot push on the bed.
const {cos,sin,hypot,atan2,min,max}=Math;
export function grazerFrame(a){
 const L=a.len*a.sizeScale,W=a.width*a.sizeScale,H=a.height*a.sizeScale,feet=[];
 const clasp=a.browse.clasp;
 for(const side of [-1,1]){
  if(clasp)for(let i=-1;i<=1;i++){
   feet.push({hip:.106*i*L,hipZ:side*.019*L,up:-.012*L,
    f:i*.167*L,z:side*.118*L,l1:.109*L,l2:.124*L,
    pole:.49*i-.08,outward:side*.55,side,pair:i?side:-side,rotate:true});
  }else for(let i=0;i<4;i++){
   const t=i-1.5;
   feet.push({hip:(.14*t-.091)*L,hipZ:side*(.285-.042*t*t)*L,up:-.052*L,
    f:(.59*t-.092)*L,z:side*(1.31-.131*t*t)*L,l1:.687*L,l2:.653*L,
    pole:.27*t-.08,outward:side*.21,side,pair:i%2?side:-side,rotate:true});
  }
 }
 // A grazing leg can plant outside the default body-length cull.
 // Bound the entire reachable arc from each hip, including a lifted tip.
 let extent=0;
 for(const f of feet)extent=max(extent,hypot(f.hip,f.hipZ,f.up)+f.l1+f.l2);
 return {walker:'grazer',feet,extent,tailless:true,lateral:true,massFraction:0,root:0,tailSpan:0,
  length:L,span:.34*L,bodyRadius:.46*W,base:clasp?.135*L:.5*H,reach:clasp?.19*L:.41*L,
  inertia:(clasp?.115:.49)*L*L,stride:(clasp?.13:.36)*L,clearance:(clasp?.048:.125)*L,
  stepTime:clasp?.066:.12,maxTurn:5,turnResponse:15,variableCadence:true,
  sole:(clasp?.008:.022)*L,solverHz:clasp?180:90,contactTolerance:(clasp?.16:.33)*L,
  wade:true,depth:H,frontalArea:W*H,planArea:L*W};
}

// A tilted local frame for animals that can turn from the bottom onto a stem.
export function segmentPoint(a,f,y,z=0){
 const c=cos(a.yaw),s=sin(a.yaw),u=cos(a.stride.pitch),v=sin(a.stride.pitch);
 const d=f*u-y*v;
 return {x:a.x+c*d-s*z,y:a.y+f*v+y*u,z:a.z+s*d+c*z};
}
export function onBlade(b,u,v=0){
 return {x:b.x+b.fx*u-sin(b.yaw)*v,y:b.y+b.fy*u,z:b.z+b.fz*u+cos(b.yaw)*v};
}
export function aboveBlade(b,h){
 const d=sin(b.pitch)*h;
 return {x:b.x+d*cos(b.yaw),y:b.y+h*cos(b.pitch),z:b.z+d*sin(b.yaw)};
}

// Opposed hooks close on a finite strip. Each planted leg has limited
// force and reach. The opposite load goes through the rooted strip to the
// fixed substrate. Drag can overcome the grip or pull the last toe clear.
export function graspStrip(a,s,frame,b,h,lift){
 const L=frame.length;
 let n=0;
 for(let i=0;i<s.feet.length;i++){
  const f=s.feet[i],leg=frame.feet[i];
  const hip=segmentPoint(a,leg.hip,leg.up,leg.hipZ);
  const p=onBlade(b,leg.f,leg.side*min(b.w,.043*L));
  const reach=hypot(hip.x-p.x,hip.y-p.y,hip.z-p.z);
  if(Math.abs(leg.f)>b.half||reach>.985*(leg.l1+leg.l2)||reach<.03*L){
   f.load=0;f.plant=false;
   continue;
  }
  Object.assign(f,p,{yaw:b.yaw,plant:true,swing:0,anchor:null});
  n++;
 }
 if(!n)return false;
 s.contacts=n;s.onAxis=true;
 const p=aboveBlade(b,frame.base);
 const rate=-Math.expm1(-76*h)/h;
 const dx=((p.x-a.x)*31-a.vx)*rate,dy=((p.y-a.y)*31-a.vy)*rate+9.81-lift,dz=((p.z-a.z)*31-a.vz)*rate;
 // Holding stress over the combined hook contact area (N/m²).
 const demand=hypot(dx,dy,dz),force=3200*(.018*L)*min(b.w,.016*L);
 const scale=min(1,n*force/(s.mass*demand||1e-16));
 for(const foot of s.feet)if(foot.plant)foot.load=scale*demand*s.mass/n;
 a.vx+=h*scale*dx;a.vz+=h*scale*dz;a.vy+=h*(scale*dy+lift-9.81);
 const angle=b.yaw-a.yaw;
 s.rate+=h*rate*scale*(max(-5,min(5,9*atan2(sin(angle),cos(angle))))-s.rate);
 return true;
}
