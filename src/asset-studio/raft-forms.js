import {localFrame,tailShape,wavePose} from './raft-motion.js';

const {cos,sin,sqrt}=Math;
const eye=[.008,.005,.009],cream=[1,.855,.55],gold=[.95,.50,.055];

// Ellipsoids and skeletal spans are shared by rendering and hand contact.
// Dimensions below are fractions of total length or carapace width.
export function drawSwimmer(a,out,ellipsoid,segment,detail=true){
 const m=a.motor,L=a.paddles?a.width:a.len;
 const world=localFrame(a),c=cos(a.yaw)*L,s=sin(a.yaw)*L;
 const point=(u,v,w)=>world([u*L,v*L,w*L]);
 const shell=(u,v,w,r,h,b,color,shine=.4,tilt=0)=>{
  const k=cos(tilt);
  return ellipsoid(out,...point(u,v,w),r*c*k,r*L*sin(tilt),r*s*k,-s*b,0,c*b,h/b,
   ...color,1,.055,1,shine);
 };
 const link=(p,q,r,color,flat=1)=>segment(out,...point(...p),...point(...q),r*L,...color,1,.06,1,flat);
 const gaze=(a.gazeYaw||0)*(a.gazeWeight||0),look=(a.gazePitch||0)*(a.gazeWeight||0);
 const spot=(x,y,z,r,color)=>{
  const e=shell(x,y,z,r,r,r,color,.18);
  if(e)e.eye=true;
 };
 if(a.paddles){
  const orange=[.97,.095+.18*a.tint,.008],rust=[.62,.037,.002],apricot=[1,.31,.023];
  shell(0,0,0,.285,.155,.436,orange);
  shell(.055,-.051,0,.238,.114,.398,apricot);
  for(const side of [-1,1]){
   const leg=(x,y,z)=>[x,y,z*side];
   link(leg(.007,.01,.32),leg(-.033,.012,.51),.042,orange,.72);
   if(detail){
    for(let i=1;i<8;i++){
     const b=i*.19;
     link(leg(.23*cos(b),.027,.38*sin(b)),leg(.291*cos(b),.024,.462*sin(b)),.021,apricot);
    }
    for(const [x,z,r] of [[.11,.14,.041],[-.056,.258,.051],[-.149,.09,.031],[.012,.307,.021],[.15,.203,.018]]){
     const h=.155*sqrt(1-(x/.285)**2-(z/.436)**2);
     shell(x,h-.006,side*z,r,.016,r*.83,cream);
    }
   }
   const elbow=leg(.17,.018,.57),wrist=leg(.41,.013,.49);
   link(leg(.1,0,.24),elbow,.061,rust);
   link(elbow,wrist,.056,orange);
   shell(.46,.024,side*.447,.153,.086,.095,orange,.29);
   for(const h of [-1,1]){
    link(leg(.53,.021+.033*h,.43),leg(.695,.03+.052*h,.302),.031,apricot);
    if(detail)link(leg(.687,.03+.052*h,.308),leg(.717,.035+.027*h,.278),.019,cream);
   }
   if(detail)shell(.449,.102,side*.47,.045,.015,.029,cream);
   const bx=.279+.025*cos(gaze-side*.55),by=.06+look*.043,bz=side*.165+.026*sin(gaze);
   link(leg(.18,0,.15),[bx,by,bz],.045,apricot);
   spot(bx,by,bz,.048,eye);
   if(detail)spot(bx+.025,by+.032,bz+side*.019,.011,cream);
   // The hind pair has flattened distal paddles.
   const sweep=m.paddle??0;
   const joint=leg(-.33,.018+.14*m.stroke,.5);
   const end=leg(-.53+.17*sweep,.02-.12*m.stroke,.58-.16*sweep);
   link(leg(-.12,0,.22),joint,.042,rust);
   link(joint,end,.045,orange);
   shell(end[0]-.071,end[1],end[2],.159,.034,.09,apricot,.24,.46*m.stroke);
  }
  for(const leg of m.legs){
   segment(out,...world(leg.hip),...world(leg.knee),L*.038,...orange,1,.07,1);
   segment(out,...world(leg.knee),...world(leg.toe),L*.026,...apricot,1,.07,1);
  }
  return;
 }
 const olive=[.49+.21*a.tint,.31+.12*a.tint,.048],umber=[.115,.062,.012],ochre=[.8,.49,.074];
 shell(.071,0,0,.326,.222,.0775,olive);
 shell(.246,-.019,0,.244,.139,.064,ochre,.47,-.37);
 shell(.432,-.10,0,.078,.045,.037,olive,.46,-.32);
 shell(.504,-.124,0,.022,.014,.031,umber,.44,-.13);
 shell(.50,-.137,0,.021,.010,.033,ochre);
 // Narrow spine just behind the eye, distinct from the soft dorsal.
 link([.167,.166,0],[.104,.347,0],.012,umber);
 link([.158,.215,0],[.108,.337,0],.006,cream);
 for(const side of [-1,1]){
  const dot=(x,y,r,h,color)=>{
   const v=.080*sqrt(Math.max(0,1-((x-.071)/.326)**2-(y/.222)**2));
   shell(x,y,side*(v-.002),r,h,.013,color);
  };
  dot(-.077,.045,.071,.072,umber);
  dot(.09,-.057,.049,.052,umber);
  if(detail){
   for(let i=0;i<19;i++){
    const x=.16-.017*i,y=(.149-.045*(i/19)**4)*sin(i*2.4+a.tint*4);
    dot(x,y,.008+.005*(i%3),.011,i%3?cream:ochre);
   }
   link([.17,-.048,side*.073],[.149,.047,side*.078],.006,umber);
   link([.15,0,side*.07],[.039,-.042,side*(.13+.05*m.stroke)],.035,ochre,.39);
  }
  const x=.218,y=.076,z=.063*side;
  spot(x,y,z,.051,umber);
  spot(x+.002,y,z+.015*side,.042,gold);
  const u=x+.018*cos(gaze-side*.91),v=y+.02*look;
  spot(u,v,z+.035*side,.029,eye);
  if(detail)spot(u+.009,v+.017,z+.057*side,.008,cream);
  for(let j=0;j<(detail?10:4);j++){
   const t=j/(detail?9:3),x=.031-t*.208;
   const h=.20*sqrt(1-((x-.071)/.326)**2);
   link([x,side*h,0],[x-.059,side*(h+.08-.039*t),.049*m.drive*sin(m.beat-4*t)],
    detail?.015:.037,j%3?ochre:gold,.8);
  }
 }
 const {points,x,z,b}=tailShape(m);
 for(let i=0;i<m.tail.length;i++)
  link(points[i],points[i+1],.051-.01*i,i===1?umber:olive,2.5-.65*i);
 for(let i=-4;i<=4;i++){
  const t=.16-.037*(i/4)**2;
  link([x,0,z],[x-t*cos(b),.025*i,z-t*sin(b)],.016,i%2?gold:ochre);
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
