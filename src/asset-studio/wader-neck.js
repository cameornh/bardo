// The two bends share a cubic centreline in the vertical plane of the
// shoulder-to-nape chord. Solve for its amplitude from the available neck
// length. Distances in the profile are fractions of bill-to-tail length.
// The lower loop takes more of the bend as the neck draws back.
const asymmetry=.35;
export const bendBias=(drift,offset)=>asymmetry*drift/Math.max(1e-8,Math.hypot(drift,offset));
export const bend=(t,bias=0)=>t*(1-t)*(1-2*t+bias);
export const bendSlope=(t,bias=0)=>1-6*t*(1-t)+bias*(1-2*t);
export const spans=12;
const slopes=Array.from({length:spans},(_,i)=>spans*(bend((i+1)/spans)-bend(i/spans)));
const shoulder=[.16,.009,0];
const nape=[-.53,-.4,0];

// Resolve the projection of a fixed-length stroke in the vertical plane.
// A lowered bill can reach farther across shallow water than down a bank.
export function waderFace(a,p,L,point,poseYaw,tilt,contact,rest,faceAt,target,tip){
 const tuck=(a.bipedRig?.spread??(a.airborne?1:0))*(1-contact);
 const c=Math.cos(tilt),s=Math.sin(tilt),pitch=a.pitch||0;
 const fx=Math.cos(a.yaw+poseYaw),fz=Math.sin(a.yaw+poseYaw);
 // An elevated gaze unfolds the throat. With the wings out, carry
 // the bill ahead of the breast and fold the neck under the chin.
 const stalk=Math.min(1,Math.max(0,-tilt*2.15))*(1-contact);
 const f=faceAt+(.452-faceAt)*tuck;
 const neutral=(rest-.105*stalk)*(1-tuck)+.053*tuck-f*pitch;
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
 return {headPoint,tip,tilt,neck:throat(p,L,point,headPoint,(.36*stalk+.41)*(1-tuck)+1.08*tuck)};
}

function throat(p,L,point,headPoint,flex){
 const start=point(...shoulder),end=headPoint(...nape.map(v=>p.head*v));
 const d=end.map((v,i)=>v-start[i]),length=Math.hypot(...d);
 const [x,y,z]=d,h=Math.hypot(x,z);
 const side=h>1e-9?[x*y/h,-h,z*y/h].map(c=>c/length):[1,0,0];
 // The straight chord is the limiting case. Never shorten the reach
 // requested by the bill solver to introduce a decorative curl.
 // Tilt the fold towards the head as the bill comes down. In flight
 // the centreline can double back along the chord as well as across it.
 const chord=length/L,along=Math.sin(flex),across=Math.cos(flex),bias=asymmetry*along;
 let lo=0,hi=2*p.arc/.375;
 if(chord<p.arc)for(let j=0;j<15;j++){
  const k=(lo+hi)*.5;
  let arc=0;
  for(let i=0;i<spans;i++){
   const s=slopes[i]+bias*(1-(2*i+1)/spans);
   arc+=Math.sqrt((chord+along*k*s)**2+(across*k*s)**2);
  }
  if(arc<slopes.length*p.arc)lo=k;else hi=k;
 }
 return {start,d,side,length,bias,offset:across*lo*L,drift:along*lo*L};
}

export function throatPoint(neck,t){
 const b=bend(t,neck.bias),u=t+neck.drift*b/neck.length;
 return neck.start.map((v,j)=>v+u*neck.d[j]+neck.side[j]*neck.offset*b);
}
export function throatRadius(t){
 const bib=Math.max(0,1-t/.68),nape=Math.max(0,(t-.64)/.36);
 return .032+.042*bib*bib+.005*nape*nape;
}

// Refine the nearest centreline sample on the continuous curve. This
// keeps the normals smooth across the twelve collision segments. Work
// in the plane of the bend. The lateral component is constant along it.
function distance(x,y,z,offset,chord,drift,bias){
 let best=10,t=0;
 for(let i=0;i<=spans;i++){
  const v=i/spans,b=bend(v,bias),r=(x-chord*v-drift*b)**2+(y-offset*b)**2;
  if(r<best){best=r;t=v;}
 }
 for(let i=0;i<3;i++){
  const s=bendSlope(t,bias),u=chord+drift*s,v=offset*s,b=bend(t,bias);
  const dx=x-chord*t-drift*b,dy=y-offset*b;
  const dt=(dx*u+dy*v)/Math.max(.01,u*u+v*v-(dx*drift+dy*offset)*(12*t-6-2*bias));
  t=Math.max(0,Math.min(1,t+Math.max(-.07,Math.min(.07,dt))));
 }
 const b=bend(t,bias);
 return Math.hypot(x-chord*t-drift*b,y-offset*b,z)-throatRadius(t);
}

export const throatTolerance=.00016;
export function throatDepth([offset,chord,drift=0],o,d){
 const bias=bendBias(drift,offset);
 const ax=.625*chord,ay=.16,az=.079;
 const step=.88/Math.hypot(d.x*ax,d.y*ay,d.z*az);
 const radius=Math.sqrt(Math.max(0,2.58-o.lengthSq()));
 let depth=radius;
 for(let j=0;j<58&&depth>=-radius;j++){
  const x=(o.x+depth*d.x)*ax+.5*chord,y=(o.y+depth*d.y)*ay,z=(o.z+depth*d.z)*az;
  const best=distance(x,y,z,offset,chord,drift,bias);
  if(best<throatTolerance)return depth;
  depth-=step*best;
 }
 return -Infinity;
}

export const throatGLSL=/* glsl */`
 float throatField(vec3 q,vec4 tag){
  vec3 p=q*vec3(.625*tag.y,.16,.079);
  p.x+=.5*tag.y;
  vec2 axis=vec2(tag.y,0.),fold=tag.zx;
  float bias=${asymmetry}*fold.x/max(1e-8,length(fold));
  float best=10.,t=0.;
  for(int i=0;i<=${spans};i++){
   float v=float(i)/${spans}.;
   vec2 delta=p.xy-axis*v-fold*v*(1.-v)*(1.-2.*v+bias);
   float r=dot(delta,delta);
   if(r<best){best=r;t=v;}
  }
  for(int i=0;i<3;i++){
   vec2 tangent=axis+fold*(1.-6.*t*(1.-t)+bias*(1.-2.*t));
   vec2 delta=p.xy-axis*t-fold*t*(1.-t)*(1.-2.*t+bias);
   float dt=dot(delta,tangent)/max(.01,dot(tangent,tangent)-dot(delta,fold)*(12.*t-6.-2.*bias));
   t=clamp(t+clamp(dt,-.07,.07),0.,1.);
  }
  float g=max(0.,1.-t/.68),n=max(0.,(t-.64)/.36);
  return length(p-vec3(axis*t+fold*t*(1.-t)*(1.-2.*t+bias),0.))-(.032+.042*g*g+.005*n*n);
 }
`;
