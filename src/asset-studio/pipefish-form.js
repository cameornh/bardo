import {pipePoint,finOffset,pipeSections as sections} from './gulf-pipefish.js';

const {hypot,cos,sin}=Math;
const olive=[.125,.177,.045],cream=[.48,.445,.188],straw=[.38,.33,.103],reed=[.213,.258,.063];
const fin=[.45,.52,.246],iris=[.6,.393,.078],pupil=[.009,.011,.005];

export function drawPipefish(a,pixels,out,ellipsoid,visibility){
 const L=a.len*a.sizeScale;
 const fine=pixels>=125,medium=pixels>=36;
 function stroke(u,v,w,U,V,W,r,t,color,extend=.67,rough=.39,transmission=0){
  const p=pipePoint(a,u,v,w),q=pipePoint(a,U,V,W);
  const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z;
  const d=hypot(x,y,z),k=.5+extend*r*L/d;
  const f=r*L/(hypot(x,z)||1e-9);
  ellipsoid(out,.5*(p.x+q.x),.5*(p.y+q.y),.5*(p.z+q.z),
   k*x,k*y,k*z,-f*z,0,f*x,t/r,...color,visibility,.063,a.ashore?0:1,rough,0,transmission,0);
 }
 const line=(u,U,r,t,color,up=0,side=0,overlap)=>stroke(u,up,side,U,up,side,r,t,color,overlap);
 if(!medium){
  line(-.5,-.22,.013,.017,olive);line(-.22,.32,.023,.029,reed);line(.32,.495,.013,.017,olive);
  return;
 }
 // Small overlapping plates, grading into a narrow caudal peduncle.
 // Contrasting lateral ridges lie on the same arcs as the armour.
 for(let i=2;i<=7;i++){
  const [u,r]=sections[i-1],[v,s]=sections[i];
  const count=Math.ceil((v-u)/(fine?.022:.064));
  for(let j=0;j<count;j++){
   const f=(j+.5)/count,h=(v-u)/count,x=u+f*(v-u);
   const w=r+(s-r)*f,b=sin(56*x+a.gait)+.7*sin(129*x);
   const shade=b>.58?olive:b<-.59?reed:[.174,.206,.049];
   line(x-h*.5,x+h*.5,w,1.36*w,shade,0,0,.69);
   if(fine){
    line(x-h*.56,x+h*.56,.78*w,.62*w,cream,-.82*w,0,.48);
    for(const side of [-1,1]){
     line(x-h*.45,x+h*.45,.13*w,.13*w,b>.6?reed:straw,.21*w,side*.95*w,.46);
    }
   }
  }
 }
 // A mobile cheek behind a long tubular jaw. The pupil is a dark lens
 // with a clear view-dependent surface, without a painted glint.
 line(.312,.395,.021,.029,olive,.004);
 line(.34,.407,.016,.015,cream,-.013);
 line(.38,.424,.011,.011,reed,.002);
 line(.408,.498,.0064,.0076,olive,.004);
 line(.401,.497,.0051,.004,cream,-.002);
 line(.49,.501,.007,.0085,straw,.005);
 line(.501,.504,.004,.004,pupil,.005,.0,.1);
 const rig=a.pipe;
 for(const side of [-1,1]){
  const y=.011,z=side*.018;
  line(.36,.369,.009,.011,olive,y,z,.8);
  line(.36,.369,.0073,.0092,iris,y,z*1.17,.63);
  const look=(a.gazeWeight??0),yaw=(a.gazeYaw??0)-rig.neck;
  const u=.364+.003*look*cos(yaw),up=y+.003*look*sin((a.gazePitch??0)+rig.nod);
  line(u-.003,u+.003,.0034,.0056,pupil,up,side*.0267,.65,.12);
  const sweep=.033+.014*sin(rig.wave+side);
  stroke(.317,-.001,.018*side,.269,.006,side*sweep,.0028,.012,fin,.45,.31,.55);
 }
 // Spaced rays span the dorsal travelling wave and the small tail fan.
 const rays=fine?19:7;
 for(let i=0;i<=rays;i++){
  const t=i/rays,u=.115-.22*t;
  stroke(u,.026,0,u-.019,.047+.021*sin(Math.PI*t),finOffset(rig,t),
   fine?.002:.003,fine?.007:.013,fin,.4,.34,.61);
 }
 const n=fine?9:5;
 for(let i=0;i<n;i++){
  const t=2*i/(n-1)-1;
  stroke(-.434,.005*t,0,-.506+.011*t*t,.027*t,0,.002,.005,fin,.4,.35,.4);
 }
}
