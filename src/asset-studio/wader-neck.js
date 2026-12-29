// The two bends share a cubic centreline in the vertical plane of the
// shoulder-to-nape chord. Solve for its amplitude from the available neck
// length. Distances in the profile are fractions of bill-to-tail length.
export const bend=t=>t*(1-t)*(1-2*t);
export const bendSlope=t=>1-6*t*(1-t);
export const spans=12;
const slopes=Array.from({length:spans/2},(_,i)=>spans*(bend((i+1)/spans)-bend(i/spans)));
const shoulder=[.102,.003,0];
const nape=[-.47,-.15,0];

// Resolve the projection of a fixed-length stroke in the vertical plane.
// A lowered bill can reach farther across shallow water than down a bank.
export function waderFace(a,p,L,point,poseYaw,tilt,contact,rest,faceAt,target,tip){
 const tuck=(a.bipedRig?.spread??(a.airborne?1:0))*(1-contact);
 const c=Math.cos(tilt),s=Math.sin(tilt),pitch=a.pitch||0;
 const fx=Math.cos(a.yaw+poseYaw),fz=Math.sin(a.yaw+poseYaw);
 const f=faceAt-.033*tuck;
 const neutral=rest-.198*tuck-f*pitch;
 const height=neutral+contact*((target-a.y)/L-tip[0]*s-tip[1]*c-neutral);
 const [x,y]=shoulder,[u,v]=nape;
 const fore=p.head*(u*c-v*s),nx=fore*Math.cos(poseYaw),nz=fore*Math.sin(poseYaw);
 const dy=p.head*(u*s+v*c)-y+x*pitch;
 const folded=Math.hypot(f+nx-x,neutral+dy,nz);
 const chord=folded+contact*(p.arc*.993-folded);
 const reach=x-nx+Math.sqrt(Math.max(0,chord*chord-(height+dy)**2-nz*nz));
 const origin=point(reach,height+reach*pitch,0);
 function headPoint(f,h,w){
  const along=f*c-h*s;
  return [origin[0]+L*(fx*along-fz*w),origin[1]+L*(f*s+h*c),origin[2]+L*(fz*along+fx*w)];
 }
 return {headPoint,tip,tilt,neck:throat(p,L,point,headPoint)};
}

function throat(p,L,point,headPoint){
 const start=point(...shoulder),end=headPoint(...nape.map(v=>p.head*v));
 const d=end.map((v,i)=>v-start[i]),length=Math.hypot(...d);
 const [x,y,z]=d,h=Math.hypot(x,z);
 const side=h>1e-9?[x*y/h,-h,z*y/h].map(c=>c/length):[1,0,0];
 // The straight chord is the limiting case. Never shorten the reach
 // requested by the bill solver to introduce a decorative curl.
 const chord=length/L;
 let lo=0,hi=p.arc/.375;
 if(chord<p.arc)for(let j=0;j<12;j++){
  const k=(lo+hi)*.5;
  let arc=0;
  for(const s of slopes)arc+=Math.sqrt(chord*chord+k*k*s*s);
  if(arc<slopes.length*p.arc)lo=k;else hi=k;
 }
 return {start,d,side,length,offset:lo*L};
}

export function throatPoint(neck,t){
 return neck.start.map((v,j)=>v+t*neck.d[j]+neck.side[j]*neck.offset*bend(t));
}
export function throatRadius(t){
 const f=Math.min(1,t/.61);
 return .026+.042*(1-f)*(1-f);
}

// Refine the nearest centreline sample on the continuous curve. This
// keeps the normals smooth across the twelve collision segments. Work
// in the plane of the bend. The lateral component is constant along it.
function distance(x,y,z,offset,chord){
 let best=10,t=0;
 for(let i=0;i<=spans;i++){
  const v=i/spans,r=(x-chord*v)**2+(y-offset*bend(v))**2;
  if(r<best){best=r;t=v;}
 }
 for(let i=0;i<3;i++){
  const v=offset*bendSlope(t),h=y-offset*bend(t);
  const dt=((x-chord*t)*chord+h*v)/Math.max(.01,chord*chord+v*v-h*offset*(12*t-6));
  t=Math.max(0,Math.min(1,t+Math.max(-.07,Math.min(.07,dt))));
 }
 return Math.hypot(x-chord*t,y-offset*bend(t),z)-throatRadius(t);
}

export const throatTolerance=.00016;
export function throatDepth([offset,chord],o,d){
 const ax=.625*chord,ay=.16,az=.079;
 const step=.88/Math.hypot(d.x*ax,d.y*ay,d.z*az);
 const radius=Math.sqrt(Math.max(0,2.58-o.lengthSq()));
 let depth=radius;
 for(let j=0;j<58&&depth>=-radius;j++){
  const x=(o.x+depth*d.x)*ax+.5*chord,y=(o.y+depth*d.y)*ay,z=(o.z+depth*d.z)*az;
  const best=distance(x,y,z,offset,chord);
  if(best<throatTolerance)return depth;
  depth-=step*best;
 }
 return -Infinity;
}

export const throatGLSL=/* glsl */`
 float throatField(vec3 q,vec4 tag){
  vec3 p=q*vec3(.625*tag.y,.16,.079);
  p.x+=.5*tag.y;
  float best=10.,t=0.;
  for(int i=0;i<=${spans};i++){
   float v=float(i)/${spans}.;
   vec2 delta=p.xy-vec2(v*tag.y,tag.x*v*(1.-v)*(1.-2.*v));
   float r=dot(delta,delta);
   if(r<best){best=r;t=v;}
  }
  for(int i=0;i<3;i++){
   float v=tag.x*(1.-6.*t*(1.-t)),h=p.y-tag.x*t*(1.-t)*(1.-2.*t);
   float dt=((p.x-tag.y*t)*tag.y+h*v)/max(.01,tag.y*tag.y+v*v-h*tag.x*(12.*t-6.));
   t=clamp(t+clamp(dt,-.07,.07),0.,1.);
  }
  float g=max(0.,1.-t/.61);
  return length(p-vec3(t*tag.y,tag.x*t*(1.-t)*(1.-2.*t),0.))-(.026+.042*g*g);
 }
`;
