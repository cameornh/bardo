import {incisor,maskProfile,toothRadius} from './subtidal.js';
import {axisPoint} from '../reptile-anatomy.js';
import {gold} from './sea-surface.js';

const {sin,cos,atan2,hypot}=Math;
const lagoon=[.032,.735,.745],wine=[.244,.034,.039],bone=[.716,.601,.467];
const mantle=[.232,.084,.146],sable=[.017,.011,.033],pearl=[.519,.56,.56];

export function skull(a,pose,oval,surface){
 const {face,yaw,pitch}=pose,H=a.height;
 const m=maskProfile(a.rank),{span,chin,form,sockets}=m;
 const shell=(x,y,z,l,h,w,c)=>oval(face(x,y,z),l*H,h*H,w*H,c,yaw,pitch);
 if(surface){
  const e=shell(0,0,0,.184,.291,span+.055,lagoon);
  if(e){
   e.rough=.35;
   e.seaForm={tag:[H,form,H,-14],frame:[span,chin,m.rise,m.toothSpan],aux:sockets};
  }
 }else{
  shell(-.01,.047,0,.137,.146,span,lagoon);
  shell(.032,-.46*chin,0,.064,chin*.47,span*(form===1?.72:.42),lagoon);
  for(const side of [-1,1])shell(.032,-.052,.81*side*span,.072,.048,.054,lagoon);
 }
 const [y,z,r]=sockets;
 for(const side of [-1,1]){
  // Recessed eye, rotating about the centre of the socket. The
  // moving inlay and every tooth share an identical gold finish.
  const b=(a.gazeWeight??0)*sin(a.gazeYaw??0)*.48;
  const up=(a.gazeWeight??0)*sin(a.gazePitch??0)*.45;
  const height=form===0?.066:form===1?.044:.054;
  if(!surface)shell(.056,y,side*z,.04,height,r,wine);
  shell(.056+.039*Math.sqrt(1-b*b-up*up),y+up*height,side*z+b*r,.015,form===0?.032:.026,form===1?.032:.026,gold);
 }
 for(let i=0;i<m.count;i++){
  const [x,y,z]=incisor(m,i);
  const width=m.toothSpan/(m.count-1)*.939;
  if(surface){
   const e=shell(x,y+.006,z,.029,.038,width*1.27,gold);
   if(e)e.seaForm={tag:[H,width,H,-17]};
  }else shell(x,y,z,.021,toothRadius,width,gold);
 }
}

// The compound eye and both combs travel with the articulated head.
// The central tines touch the same point used by the feeding test.
export function rake(a,pose,frame,oval,link,surface,detail){
 const {trunk:T,face:F,yaw,pitch,mouth}=pose,H=a.height;
 const o=(p,l,h,w,c,yaw=a.yaw,roll=0)=>oval(p,H*l,H*h,H*w,c,yaw,roll);
 const tail=a.stride.tail.nodes;
 let prev=axisPoint(a,frame.root,frame.lift);
 for(const [i,q] of tail.entries()){
  const t=(i+1)/tail.length,r=q.r/H;
  const dx=prev.x-q.x,dz=prev.z-q.z;
  const az=atan2(dz,dx),el=atan2(prev.y-q.y,hypot(dx,dz));
  link(prev,q,.76*q.r,mantle);
  const petal=(f,y,w)=>({x:q.x+H*(f*cos(az)-w*sin(az)),y:q.y+H*y,z:q.z+H*(f*sin(az)+w*cos(az))});
  for(const side of [-1,1]){
   const fan=t>.74;
   const b=petal(-.036,.174*r,side*r*.88);
   o(b,r*(fan?2.26:1.59),r*.39,r*.93,fan?pearl:[.215+.16*t,.139+.27*t,.214+.234*t],az-side*(fan?.56:.46),el+.19);
  }
  prev=q;
 }
 o(T(0,.479),.732,.209,.46,mantle);
 const e=o(T(-.056,.691),.989,.544,.748,pearl,a.yaw,a.stride.pitch??0);
 if(surface&&e){e.seaForm={tag:[H,0,H,-16]};e.rough=.246;}
 o(F(.592,-.049),.292,.234,.419,a.color,yaw,pitch);
 for(const side of [-1,1]){
  const eye=.8+.042*side*(a.gazeWeight??0)*sin(a.gazeYaw??0);
  o(F(eye,.008,.289*side),.091,.104,.11,sable,yaw,pitch);
  const joint=F(.818,-.089,.256*side);
  const start=F(1.08,-.236,.148*side),end=F(1.04,-.217,.458*side);
  link(joint,end,H*.037,a.color);
  link(start,end,H*.034,bone);
  const n=detail?10:5;
  for(let i=0;i<n;i++){
   const t=i/(n-1),w=t*side;
   const tip={x:mouth.x+H*(.156*t*t*cos(yaw)-.597*w*sin(yaw)),y:mouth.y+.058*H*t*t,
    z:mouth.z+H*(.156*t*t*sin(yaw)+.597*w*cos(yaw))};
   const bend=F(1.145-.046*t,-.373,side*(.112+.413*t));
   link(F(1.08-.04*t,-.236+.019*t,side*(.148+.31*t)),bend,H*.014,bone);
   link(bend,tip,H*.009,bone);
  }
 }
}

const iris=[.156,.557,.497],pupil=[.007,.008,.027];
export function bellShape(a,pose,oval,link,surface){
 const {yaw,pitch,point,pulse,root,mouth}=pose,L=a.len,R=a.width*.5;
 const shell=oval(a,L*.5,R,R,a.color,yaw,pitch);
 if(surface&&shell){
  shell.seaForm={tag:[L,pulse,L,-18],frame:[R/L,0,0,0]};
  shell.rough=.315;
 }
 const glance=(a.gazeYaw??0)*(a.gazeWeight??0);
 const lift=((a.gazePitch??0)-pitch)*(a.gazeWeight??0);
 oval(mouth,R*.09,R*.087,R*.145,mantle,yaw,pitch);
 for(const side of [-1,1]){
  const eye=point(.364*L,.061*R,side*.443*R);
  oval(eye,R*.18,R*.18,R*.18,iris,yaw,pitch);
  const az=yaw+side*.53+glance,el=pitch+lift;
  const forward=.156*R*cos(el);
  const at={x:eye.x+cos(az)*forward,y:eye.y+.156*R*sin(el),z:eye.z+sin(az)*forward};
  oval(at,R*.045,R*.101,R*.105,pupil,az,el);
  let prev=root(side);
  const nodes=a.bell.feelers[side>0?1:0].nodes;
  for(let i=0;i<nodes.length;i++){
   const q=nodes[i],t=(i+1)/nodes.length;
   const c=[.236+.49*t,.117+.28*t,.367+.036*t];
   link(prev,q,q.r,c);
   const scale=i===nodes.length-1?2.4:1;
   oval(q,q.r*scale,q.r*scale,q.r*scale,c,yaw);
   prev=q;
  }
 }
}
