import {seahorseFrame,seahorseSpine,dorsalAxis} from './lined-seahorse.js';
import {finOffset} from './gulf-pipefish.js';

const {sin,cos,hypot,min,ceil,PI}=Math;
const brass=[.43,.233,.055],umber=[.18,.071,.019],lichen=[.268,.155,.043],oat=[.7,.546,.263];
const straw=[.54,.353,.128],iris=[.82,.406,.084],pupil=[.012,.009,.004],fin=[.66,.569,.28];

export function drawSeahorse(a,pixels,out,oval,visibility){
 const frame=seahorseFrame(a),{body,head,L}=frame;
 const spine=seahorseSpine(a,frame),r=a.seahorse;
 const fine=pixels>125,mid=pixels>32;
 // The narrow axis of each plate runs across the laterally compressed
 // fish. Keep it perpendicular to the segment even during a head turn.
 function segment(p,q,w,h,color,yaw=a.yaw,overlap=.75,trans=0,rough=.42){
  const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,d=hypot(x,y,z);
  if(!d)return;
  const k=.5+overlap*h*L/d;
  const dot=(z*cos(yaw)-x*sin(yaw))/(d*d);
  const u=-sin(yaw)-dot*x,v=-dot*y,t=cos(yaw)-dot*z;
  const s=w*L/hypot(u,v,t);
  oval(out,(p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,k*x,k*y,k*z,s*u,s*v,s*t,h/w,
   ...color,visibility,.054,a.ashore?0:1,rough,0,trans,0);
 }
 const skull=a.yaw+r.neck;
 const between=(p,q,t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});
 const last=spine.length-1;
 for(let i=1;i<=last;i++){
  const p=spine[i-1],q=spine[i],headPart=i>last-5;
  const v=(q.r+p.r)*.5,w=min(.061,v);
  const band=sin(i*2.17+a.gait)+.4*cos(i*4.8);
  const color=headPart?brass:band<-.87?lichen:band>.92?straw:brass;
  const yaw=headPart?skull:a.yaw;
  segment(p,q,w,v,color,yaw,.84);
  if(!mid||headPart||i>=last-6)continue;
  // Each ring carries a ridge along either flank. The lighter markings
  // belong to the plate margins, independent of light and viewing angle.
  const n=fine?ceil(hypot(p.x-q.x,p.y-q.y,p.z-q.z)/(.038*L)):1;
  for(let j=0;j<n;j++){
   const b=between(p,q,(j+.53)/n),d=v*(i<=r.tail.length?.12:.072);
   const hi=between(b,q,.065),lo=between(b,p,.065);
   segment(lo,hi,w*1.04,v*1.032,band>.19?straw:lichen,yaw,.106);
   if(fine)for(const side of [-1,1]){
    const offset=p=>({x:p.x-side*w*L*sin(yaw),y:p.y,z:p.z+side*w*L*cos(yaw)});
    segment(offset(b),offset(hi),d,d,band<-.3?brass:oat,yaw);
   }
  }
 }
 if(!mid)return;
 // Sloping coronet, narrow flared mouth and recessed lower jaw.
 const face=(u,v,z,x,y,t,w,h,c,opacity=0,rough=.42)=>segment(head(u,v,z),head(x,y,t),w,h,c,skull,.72,opacity,rough);
 face(.027,.037,0,.024,.111,0,.029,.031,lichen);
 face(.282,-.015,0,.296,-.014,0,.018,.019,straw);
 face(.14,-.034,0,.289,-.025,0,.009,.005,straw);
 for(const s of [-1,1]){
  face(.024,.08,.017*s,.016,.128,.031*s,.009,.012,brass);
  face(.035,.076,.012*s,.057,.119,.022*s,.012,.009,straw);
  for(let j=0;j<(fine?4:2);j++){
   const y=.033-.021*j;
   face(.008,y-.003,.057*s,.081,.018+(y-.012)*.23,.063*s,.004,.0045,oat);
  }
  face(.074,.021,.053*s,.119,.021,.053*s,.023,.03,umber);
  face(.085,.022,.066*s,.113,.022,.066*s,.016,.023,iris);
  const {pan,tilt}=r.eyes[(s+1)/2];
  const x=.1+.012*sin(pan),y=.022+.012*sin(tilt);
  face(x-.006,y,.079*s,x+.006,y,.079*s,.008,.013,pupil,0,.14);
  const sweep=.081+.034*sin(r.wave+1.17*s);
  face(.006,.007,.05*s,-.055,-.021,sweep*s,.004,.019,fin,.61);
  if(fine){
   segment(body(-.098,.204,.043*s),body(-.047,.143,.054*s),.003,.004,oat);
   segment(body(-.021,.132,.055*s),body(.056,.08,.055*s),.004,.007,oat);
   segment(body(.013,.10,.057*s),body(.046,.047,.059*s),.003,.004,oat);
  }
 }
 // A transparent fin with the same oblique travelling wave used for thrust.
 const rays=fine?22:9;
 for(let i=0;i<=rays;i++){
  const t=i/rays,d=.22*t;
  const x=-.052-d*dorsalAxis.forward,y=.078-d*dorsalAxis.up;
  const reach=.022+.042*sin(PI*t);
  segment(body(x+.105,y-.016),body(x-reach,y+.51*reach,finOffset(r,t)),.0025,fine?.006:.013,fin,a.yaw,.45,.57);
 }
}
