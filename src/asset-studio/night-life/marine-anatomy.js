import {incisor,incisorAxes,maskProfile,toothRadius} from './subtidal.js';
import {axisPoint} from '../reptile-anatomy.js';
import {gold} from './sea-surface.js';

const {sin,cos,atan2,hypot}=Math;
const lagoon=[.087,.584,.534],wine=[.244,.034,.039],bone=[.716,.601,.467];
const mantle=[.232,.084,.146],sable=[.017,.011,.033],pearl=[.519,.56,.56];

export function skull(a,pose,oval,surface){
 const {face,yaw,pitch}=pose,H=a.height;
 const m=maskProfile(a.rank),{span,chin,form,sockets}=m;
 const shell=(x,y,z,l,h,w,c,id='turquoise',axes)=>{
  const e=oval(face(x,y,z),l*H,h*H,w*H,c,yaw,pitch,1,undefined,axes);
  if(e)e.materialId=id;
  return e;
 };
 const inlay=(x,y,z,l,h,w,axes)=>shell(x,y,z,l,h,w,gold,'gold',axes);
 if(surface){
  const e=shell(0,0,0,.184,.291,span+.055,lagoon);
  if(e){
   e.rough=.35;
   e.liningMaterialId='burgundy-lining';
   e.proceduralPigment=true;
   e.seaForm={tag:[H,form,H,-14],design:m.design,frame:[span,chin,m.rise,m.toothSpan],aux:sockets};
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
  if(!surface)shell(.056,y,side*z,.04,m.orbit,r,wine,'burgundy-lining');
  const size=Math.min(m.orbit,r)*.43;
  inlay(.056+.039*Math.sqrt(1-b*b-up*up),y+up*m.orbit+side*sockets[3]*b*r,side*z+b*r,.014,size,size);
 }
 for(let i=0;i<m.count;i++){
  const [x,y,z]=incisor(m,i);
  const axes=incisorAxes(m,i,yaw,pitch);
  const width=m.toothSpan/(m.slots-1)*.939;
  if(surface){
   const e=inlay(x,y+.006,z,.029,.038,width*1.27,axes);
   if(e)e.seaForm={tag:[H,width,H,-17]};
  }else inlay(x,y,z,.021,toothRadius,width,axes);
 }
 return m;
}

// A taut strand rooted in both cheeks. Sample the same two segments
// for the beads and cord so the stones stay threaded as the head tilts.
export function noseString(a,pose,mask,oval){
 const {face,yaw,pitch}=pose,H=a.height;
 const at=(t,side)=>face(.15-.046*t,-.077+.012*t,side*mask.noseSpan*t);
 const centre=at(0,0);
 const setMaterial=(e,id='turquoise')=>{
  if(e){e.materialId=id;e.skinParent=null;}
 };
 for(const side of [-1,1]){
  setMaterial(taperedLink(centre,at(1,side),.003*H,.003*H,a.color,oval),'midnight-hide');
  const bead=(t,r,c,id)=>setMaterial(oval(at(t,side),r*H,r*H,r*H,c,yaw,pitch),id);
  bead(.27,.0075,bone);
  bead(.445,.0057,lagoon);
  bead(.622,.0092,wine,'burgundy-lining');
  bead(.81,.0087,[.032,.23,.212]);
 }
 // Leave a strip of stone above the dental arch, even on short jaws.
 setMaterial(taperedLink(centre,face(.145,-.708*mask.chin),.0125*H,.003*H,[.246,.323,.28],oval));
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

// Sweep the solved node radii continuously along a link. The two
// segments meeting at a joint share the same spherical end cap.
function taperedLink(p,q,r0,r1,c,oval){
 const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z;
 const length=hypot(x,y,z),r=Math.max(r0,r1);
 if(length<1e-6)return oval(q,r,r,r,c);
 const centre={x:p.x+x*.5,y:p.y+y*.5,z:p.z+z*.5};
 const e=oval(centre,.5*length+r,r,r,c,atan2(z,x),atan2(y,hypot(x,z)));
 if(e)e.seaForm={tag:[length,r0/length,length,-19],frame:[r1/length,0,0,0]};
 return e;
}

const iris=[.205,.143,.083],pupil=[.005,.006,.014];
export function bellShape(a,pose,oval,link,surface){
 const {yaw,pitch,point,pulse,root,mouth,skirt,throat}=pose,L=a.len,R=a.width*.5;
 const shell=oval(a,L*.5,R,R,a.color,yaw,pitch,1,.5);
 if(surface&&shell){
  shell.seaForm={tag:[L,pulse,L,-18],frame:[R/L,92,skirt/R,0],optics:[1.36,.95,.35,0]};
  shell.rough=.26;
 }
 const glance=(a.gazeYaw??0)*(a.gazeWeight??0);
 const lift=((a.gazePitch??0)-pitch)*(a.gazeWeight??0);
 // The stomach runs back from the mouth between two dark gill ribbons.
 // These lie inside the pumped envelope and add no displaced volume.
 oval(point(.15*L,-.117*R),.219*L,.119*R,.136*R,[.062,.032,.065],yaw,pitch);
 link(point(.28*L,-.1*R),throat,.06*R,mantle);
 // A broad, flattened pharynx ends in a recessed transverse opening.
 oval(point(.446*L,-.202*R),.039*L,.051*R,.12*R,[.041,.039,.106],yaw,pitch-.15);
 oval(mouth,R*.019,R*.013,R*.105,sable,yaw,pitch);
 for(const side of [-1,1]){
  const gill=point(.02*L,-.10*R,side*.27*skirt);
  link(root(side),gill,.045*R,mantle);
  link(gill,point(.303*L,-.119*R,side*.126*R),.037*R,mantle);
  oval(gill,.172*L,.066*R,.094*R,[.067,.026,.05],yaw-side*.16,pitch+.18);
  const eye=pose.eye(side);
  // The two sight lines overlap in front of the mouth.
  const az=yaw+side*.43+.49*sin(glance),el=pitch+.48*sin(lift);
  const aim=d=>({x:eye.x+d*R*cos(az)*cos(el),y:eye.y+d*R*sin(el),z:eye.z+d*R*sin(az)*cos(el)});
  oval(eye,R*.078,R*.078,R*.078,sable,yaw,pitch);
  oval(aim(.044),R*.048,R*.063,R*.063,iris,az,el);
  const lens=oval(aim(.072),R*.035,R*.045,R*.045,pupil,az,el);
  if(lens)lens.rough=.17;
  let prev=root(side);
  const nodes=a.bell.feelers[side>0?1:0].nodes;
  for(let i=0;i<nodes.length;i++){
   const q=nodes[i],t=(i+1)/nodes.length;
   const c=[.112+.127*t,.088+.238*t,.152+.239*t];
   if(surface)taperedLink(prev,q,prev.r??q.r,q.r,c,oval);
   else link(prev,q,q.r,c);
   prev=q;
  }
 }
}
