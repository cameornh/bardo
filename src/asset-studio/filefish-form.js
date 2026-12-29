import {depthRatio} from './filefish-life.js';
import {filefishProfile as profile,fishSection} from './fish-form.js';
import {localFrame,tailShape} from './raft-motion.js';
import {upperLip,lowerLip} from './raft-feeding.js';

const {cos,sin,hypot,max,min}=Math;
const [nose]=upperLip,ink=[.096,.066,.026],fin=[.52,.34,.082],amber=[.65,.419,.083];
const delta=(p,q)=>p.map((x,i)=>(x-q[i])*.5);
const mid=(p,q)=>p.map((x,i)=>(x+q[i])*.5);

// The last three nodes trail the trunk. Each section, fin root and
// collision sample uses the same shortening and lateral displacements.
export function drawFilefish(a,out,oval,segment,detail,contact){
 const L=a.len,m=a.motor,world=localFrame(a);
 const depth=depthRatio(L);
 const point=(u,h=0,w=0)=>world([(nose-u)*L,h*depth*L,w*L]);
 const {points,x,z,b}=tailShape(m);
 const bend=[points[1][2],points[2][2],z,.335+x];
 const at=(u,h=0,w=0)=>{
  const t=min(3,max(0,(u-.668)/.057)),i=min(2,Math.floor(t));
  return point(u-bend[3]*t/3,h,w+points[i][2]+(points[i+1][2]-points[i][2])*(t-i));
 };
 const span=(p,q,r,tint)=>segment(out,...p,...q,r*L,...tint,1,.055,1);
 const bodyTint=profile.flank.map((c,i)=>c*(1+(a.tint-.5)*[.39,.18,-.31][i]));
 const emit=(p,ax,up,width,tint,tag,frame,mate,name)=>{
  const row=oval(out,...p,...ax,...up,L*width/hypot(...up),...tint,1,.049,1,name==='eye'?.32:.42);
  if(row)row.fish={tag,frame,mate,name};
 };
 const section=(u,y,w,r,h,width,tint,tag,frame,mate,name)=>emit(at(u,y,w),
  delta(at(u-r,y,w),at(u+r,y,w)),delta(at(u,y+h,w),at(u,y-h,w)),width,tint,tag,frame,mate,name);
 if(contact){
  // The full projection box includes empty space above the snout.
  // Narrow-phase hand contact uses overlapping samples of the profile.
  for(let j=0;j<22;j++){
   const u=.866*(j+.5)/22,[middle,r]=fishSection(profile,u);
   section(u,middle,0,.041,r,r*profile.ratio,bodyTint);
  }
 }else{
  const width=profile.ratio*profile.height+max(...bend.slice(0,3).map(Math.abs));
  emit(point(.433),delta(point(-.017),point(.883)),delta(point(.433,.23),point(.433,-.23)),
   width,bodyTint,[profile.id,L,depth,-5],bend,[...profile.back,a.tint],'body');
 }
 for(const [i,[x,y]] of [upperLip,lowerLip].entries()){
  const u=nose-x+.01,r=i?.024:.028,h=i?.006:.008;
  oval(out,...at(u,y),...delta(at(u-r,y),at(u+r,y)),...delta(at(u,y+h),at(u,y-h)),.012/(h*depth),
   ...(i?fin:[.254,.149,.027]),1,.05,1);
 }
 // First dorsal spine grows from the skull, ahead of the fin membrane.
 span(at(.292,.16),at(.409,.353),.006,ink);
 span(at(.292,.16),at(.334,.231),.009,fin);
 // The two axes of a membrane follow its chord and transverse margin.
 const sheet=(a0,a1,b0,b1,tint,kind,rays,lo,hi,name)=>{
  emit(mid(a0,a1),delta(a1,a0),delta(b1,b0),.003,tint,[profile.id,kind,rays,-6],lo,hi,name);
 };
 for(const side of [-1,1]){
  const [u,y,base]=profile.eye,[center,r]=fishSection(profile,u);
  const w=profile.ratio*Math.sqrt(r*r-(y-center)**2),radius=base*(1.18-min(.27,L*1.35));
  // A single cornea. Its iris and pupil move together in the surface
  // coordinates of this lens. All reflections come from the lighting.
  const yaw=(a.gazeYaw||0)*(a.gazeWeight||0),pitch=(a.gazePitch||0)*(a.gazeWeight||0);
  section(u,y,side*(w-.10*radius),radius,.99*radius,.58*radius,amber,
   [profile.id,side,0,-7],[.24*cos(yaw-side*1.32),.24*sin(pitch),0,0],[0,0,0,0],'eye');
  const edge=(t)=>{
   const u=.411+t*.348,[y,r]=fishSection(profile,u);
   const lift=.08*(.54+.46*sin(Math.PI*t))*(1-.55*t);
   return {u,y:y+side*(r-.014),h:lift+.014,z:.028*m.drive*sin(m.beat-5*t)};
  };
  // Adjacent strips share a moving margin. The root stays inside the body.
  const count=detail?9:3;
  for(let j=0;j<count;j++){
   const p=edge(j/count),q=edge((j+1)/count),h=max(p.h,q.h);
   const c=(p.y+q.y+side*h)*.5;
   const range=Math.abs(p.y-q.y)*.5+h*.5;
   const lo=(p.y-c)/range,hi=(q.y-c)/range;
   const s=lo+side*p.h/range,t=hi+side*q.h/range;
   const a0=at(p.u,c,p.z),a1=at(q.u,c,q.z);
   sheet(a0,a1,at(p.u,c-range),at(p.u,c+range),fin,4,36/count,
    [lo,(lo*2+hi)/3,(lo+hi*2)/3,hi],[s,(2*s+t)/3,(s+2*t)/3,t],side>0?'dorsal':'anal');
  }
  // In mature males the second soft dorsal ray extends beyond the fin.
  // The base and tip participate in the same travelling fin wave.
  if(side>0&&a.sex==='M'&&a.file){
   const extension=min(1,max(0,(L-a.file.mature)/.036));
   if(extension>0){
    const root=edge(.05);
    let previous=at(root.u,root.y+.8*root.h,root.z);
    for(let i=1;i<=5;i++){
     const t=i/5;
     const next=at(root.u+.195*extension*t,root.y+root.h+extension*(.174*t-.122*t*t),
      root.z+.024*extension*t*m.drive*sin(m.beat-2*t));
     span(previous,next,.006-.0026*t,fin);
     previous=next;
    }
   }
  }
  const tail=(u,v)=>point(nose-x+u*cos(b),side*v,z-u*sin(b));
  sheet(tail(.076,0),tail(.076,.095),tail(-.017,0),tail(.169,0),fin,1,6,
   [-1,-.87,-.36,.12],[.94,.99,.85,.33],'tail');
  if(!detail)continue;
  const flare=side*(.106+.023*m.stroke);
  sheet(at(.357,-.012,side*.059),at(.491,-.012,flare),at(.357,-.077),at(.357,.053),
   fin,2,11,[-.13,-.64,-.94,-.14],[.14,.39,.49,-.14],'pectoral');
 }
}
