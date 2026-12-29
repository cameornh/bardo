import {localFrame,wavePose} from './raft-motion.js';
import {carapace,clawTip,orange as shellColor,swimmerLimbs} from './raft-limbs.js';
import {drawFilefish} from './filefish-form.js';
import {incubation} from './raft-brood.js';

const {cos,sin}=Math;
const eye=[.008,.005,.009],cream=[1,.855,.55];

// Dimensions are fractions of total fish length or carapace width.
export function drawSwimmer(a,out,ellipsoid,segment,detail=true,contact=false){
 if(!a.paddles)return drawFilefish(a,out,ellipsoid,segment,detail,contact);
 const m=a.motor,L=a.width;
 const world=localFrame(a),c=cos(a.yaw)*L,s=sin(a.yaw)*L;
 const point=(u,v,w)=>world([u*L,v*L,w*L]);
 const shell=(u,v,w,r,h,b,color,rough=.4,tilt=0)=>{
  const k=cos(tilt);
  return ellipsoid(out,...point(u,v,w),r*c*k,r*L*sin(tilt),r*s*k,-s*b,0,c*b,h/b,
   ...color,1,.055,1,rough);
 };
 const link=(p,q,r,color,flat=1)=>segment(out,...point(...p),...point(...q),r*L,...color,1,.06,1,flat);
 const gaze=(a.gazeYaw||0)*(a.gazeWeight||0),look=(a.gazePitch||0)*(a.gazeWeight||0);
 const orange=shellColor(a.tint),rust=[.62,.037,.002],apricot=[1,.31,.023];
 shell(0,0,0,...carapace,orange);
 shell(.055,-.051,0,.238,.114,.398,apricot);
 if(a.shellCycle?.incubation!=null){
  // One porous egg mass tucked under the abdomen. Resolve its volume
  // from carried wet mass at an estimated packing fraction of 0.62.
  const radius=Math.cbrt(a.shellCycle.eggKg/(1000*.62*4*Math.PI/3*.45*1.45))/L;
  // Development consumes the yellow yolk and replaces it with darker
  // embryos. Use the same thermal and oxygen clock as hatching.
  const t=Math.min(1,a.shellCycle.incubation/incubation);
  const yolk=1-t;
  shell(-.05,-.152,0,radius,.45*radius,1.45*radius,
   [.034+.946*yolk,.027+.59*yolk**3,.018+.012*t],.52);
 }
 for(const side of [-1,1]){
  const leg=(x,y,z)=>[x,y,z*side];
  const {spine,arm:[shoulder,elbow,wrist],paddle:[base,joint,end]}=swimmerLimbs(side,m);
  link(...spine,.042,orange,.72);
  if(detail){
   for(let i=1;i<8;i++){
    const b=i*.19;
    link(leg(.23*cos(b),.027,.38*sin(b)),leg(.291*cos(b),.024,.462*sin(b)),.021,apricot);
   }
  }
  link(shoulder,elbow,.061,rust);
  link(elbow,wrist,.056,orange);
  shell(.46,.024,side*.447,.153,.086,.095,orange,.29);
  for(const h of [-1,1]){
   link(leg(.53,.021+.033*h,.43),leg(.695,.03+.052*h,.302),.031,apricot);
   if(detail)link(leg(.687,.03+.052*h,.308),clawTip(side,h),.019,cream);
  }
  const bx=.279+.025*cos(gaze-side*.55),by=.06+look*.043,bz=side*.165+.026*sin(gaze);
  link(leg(.18,0,.15),[bx,by,bz],.045,apricot);
  shell(bx,by,bz,.048,.048,.048,eye,.38);
  // The hind pair has flattened distal paddles.
  link(base,joint,.042,rust);
  link(joint,end,.045,orange);
  shell(end[0]-.071,end[1],end[2],.159,.034,.09,apricot,.24,.46*m.stroke);
 }
 for(const leg of m.legs){
  segment(out,...world(leg.hip),...world(leg.knee),L*.038,...orange,1,.07,1);
  segment(out,...world(leg.knee),...world(leg.toe),L*.026,...apricot,1,.07,1);
 }
}

export function drawSwimmers(list,eye,maxDist,out,ellipsoid,segment,record,focal,outside,sea){
 for(const animal of list){
  if(!animal.alive||eye&&Math.hypot(animal.x-eye.x,animal.z-eye.z)>14)continue;
  const a=wavePose(animal,sea);
  const d=eye?Math.hypot(a.x-eye.x,a.z-eye.z,a.y-eye.y):0;
  const size=Math.max(a.len,a.width);
  if(d>Math.min(maxDist,14)||outside?.(a))continue;
  const pixels=(focal||600)*size/Math.max(.002,d);
  if(pixels<1)continue;
  const first=out.length;
  drawSwimmer(a,out,ellipsoid,segment,pixels>12);
  // The local water frame already includes surface heave. Sand mesh
  // corrections would move the shell away from its pickable position.
  for(let i=first;i<out.length;i++){
   out[i].bedAligned=true;
   out[i].micro=true;
  }
  if(out.length>first)record?.(animal,first,out.length);
 }
}
