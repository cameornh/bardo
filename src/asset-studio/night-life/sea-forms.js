import {axisPoint} from '../reptile-anatomy.js';
import {incisor,maskProfile,toothRadius} from './subtidal.js';

const {sin,cos,PI,atan2,hypot}=Math;
const lagoon=[.033,.77,.82],jade=[.015,.371,.432],glaze=[.162,.90,.903],deep=[.006,.101,.135];
export const gold=[.99,.607,.036];
const wine=[.414,.051,.038],umber=[.139,.017,.023],pearl=[.81,.849,.78];
const dusk=[.06,.022,.109],mulberry=[.41,.063,.219],plum=[.169,.032,.17],silver=[.436,.643,.74];
export const goldEye=[1,.76,.055];

// The jaw, teeth and sockets are set in the head frame. The eyes can
// finish looking toward a target without rotating the skull any farther.
function skull(a,pose,oval,detail){
 const {face,yaw,pitch}=pose,H=a.height;
 const m=maskProfile(a.rank),{span,chin,form,tilt}=m;
 const shell=(x,y,z,l,h,w,c,angle=0)=>oval(face(x,y,z),l*H,h*H,w*H,c,yaw,pitch+angle);
 const look=a.gazeWeight??0;
 const across=.022*look*sin(a.gazeYaw??0),up=.026*look*sin(a.gazePitch??0);
 const dome=[.17,.14,.154][form];
 shell(-.01,.202-dome,0,.14,dome-.01,span,lagoon,tilt);
 shell(.008,-.011,0,.115,.078,span*.93,lagoon);
 shell(.029,-chin*.50,0,.067,chin*.45,span*.49,lagoon,.08);
 for(const side of [-1,1]){
  const w=side*span;
  shell(.039,-.039,w*.828,.076,.046,span*.394,lagoon);
  if(form===1)shell(.017,-.081,w*.957,.055,.023,.045,jade);
  if(form===2)shell(-.023,.122,w*.693,.076,.085,span*.343,lagoon,-.33);
  const z=w*.483,y=m.eyeHeight;
  const r=.285*span;
  shell(.098,y+.021,z,.023,.085,r*1.19,jade);
  shell(.108,y,z,.027,.068,r*1.129,umber);
  shell(.121,y-.004,z,.021,.06,r,wine);
  shell(.14,y-.01+up,z+across,.016,.025,.024,goldEye);
  if(detail){
   shell(.154,y+.001+up,z+across-.007,.004,.005,.005,pearl);
   // Small inlaid points trace the sweep of the zygomatic flares.
   for(let i=0;i<3+form;i++){
    const u=i/(2+form),k=.009-.004*u;
    shell(.117-.018*u*u,-.046+.015*u,w*(.77+.335*u),.006,k,k,i===0?jade:glaze);
   }
  }
 }
 shell(.108,-.039,0,.019,.029,.027,deep,.38);
 if(detail&&form!==0)for(let i=-1;i<=1;i++){
  const k=i===0?.017:.009;
  shell(.112,.134-.009*Math.abs(i),i*.037,.013,k*1.48,k,form===1?glaze:jade,-.43);
 }
 // The ends of the upper jaw flare beyond the distal teeth.
 const n=detail?14:9;
 for(let j=0;j<=n;j++){
  const t=1.36*(2*j/n-1);
  const [x,y,z]=incisor(m,(t+1)*.5*(m.count-1));
  // Align each ridge with the tangent of the compound curve, including
  // the backward sweep at both corners of the grin.
  const p=face(x-.034,y+.041,z);
  const q=face(x-.034-2*m.sweep*t,y+.041+2*m.rise*t,z+m.toothSpan);
  const dx=q.x-p.x,dz=q.z-p.z;
  oval(p,H*.066,H*.03,H*(.044-.008*t*t),lagoon,atan2(dz,dx),atan2(q.y-p.y,hypot(dx,dz)));
 }
 for(let i=0;i<m.count;i++){
  const [x,y,z]=incisor(m,i);
  shell(x,y,z,toothRadius,toothRadius,toothRadius,gold);
 }
}

export function oceanBody(a,s,pose,frame,oval,link,detail){
 const {trunk:T,face:F,yaw,pitch}=pose;
 const H=a.height,c=a.color,rig=a.stride;
 if(s.hip){
  const centre=T(-.011,s.shoulder);
  link(T(0,s.hip),centre,.042*H,c);
  link(centre,T(0,s.brow),.032*H,c);
  oval(T(0,s.hip),.036*H,.035*H,.07*H,c,a.yaw);
  oval(centre,.032*H,.028*H,.071*H,c,a.yaw);
  for(const side of [-1,1]){
   let prev=frame.paired(a,side).root;
   for(const q of (side<0?rig.tail:rig.other).nodes){
    link(prev,q,q.r,c);
    oval(q,q.r,q.r,q.r,c);
    prev=q;
   }
  }
  skull(a,pose,oval,detail);
  return;
 }
 // Overlapping nacre plates ride the solved abdomen, with the rim
 // of each one exposed as the animal curls or is lifted.
 oval(T(0,.465),H*.807,H*.364,a.width*.48,c,a.yaw);
 let prev=axisPoint(a,frame.root,frame.lift);
 for(const [i,q] of rig.tail.nodes.entries()){
  const dx=prev.x-q.x,dz=prev.z-q.z;
  const u=atan2(dz,dx),v=atan2(prev.y-q.y,hypot(dx,dz)),r=q.r;
  link(prev,q,r,c);
  oval(q,1.43*r,1.22*r,2.01*r,i%2?silver:pearl,u,v);
  if(detail)oval({...q,y:q.y+r},.62*r,.324*r,.81*r,mulberry,u,v);
  prev=q;
 }
 for(let i=-1;i<=1;i++)oval(T(.32*i,.615),H*.332,H*.328,a.width*.494,i===0?silver:pearl,a.yaw,-.29*i);
 oval(F(.524,0),.349*H,.314*H,.48*H,c,yaw,pitch);
 for(const side of [-1,1]){
  const z=side*.315;
  oval(F(.701,.122,z),.106*H,.129*H,.121*H,dusk,yaw,pitch);
  oval(F(.783,.14,z+.052*(a.gazeWeight??0)*sin(a.gazeYaw??0)),.05*H,.066*H,.052*H,goldEye,yaw,pitch);
  const bend=F(.948,-.172,z*.52);
  link(F(.69,-.108,z*.71),bend,H*.056,gold);
  link(bend,pose.mouth,H*.036,gold);
 }
}

export function oceanColony(a,s,p,oval,link,H,W,detail){
 const phase=a.rank*2*PI;
 if(s.form==='cup'){
  const rim=detail?19:10;
  const lean=.134*sin(phase);
  const stem=y=>p(y*y*lean,y,0);
  link(stem(-.04),stem(.49),W*.079,plum);
  oval(stem(.05),W*.16,H*.116,W*.16,dusk);
  oval(stem(.56),W*.187,H*.23,W*.187,a.color);
  oval(stem(.718),W*.218,H*.088,W*.218,dusk);
  for(let i=0;i<rim;i++){
   const t=2*PI*i/rim,flute=sin(5*t+phase);
   const polar=(r,y)=>p(y*y*lean+r*cos(t),y,r*sin(t));
   const lip=polar(.312+.02*flute,.888+.067*flute);
   link(polar(.072,.414),polar(.221,.697),W*.068,a.color);
   link(polar(.221,.697),lip,W*.057,i%3?mulberry:a.color);
   oval(polar(.312+.02*flute,.928+.067*flute),W*.044,H*.05,W*.055,i%2?pearl:silver,a.yaw+t);
  }
  return;
 }
 // A flat colony follows the sediment grade. Each strand forks into
 // finer branches and terminates in a cluster of pale growth points.
 const rays=5+Math.floor(a.rank*4);
 oval(p(0,.16,0),W*.346,H*.376,W*.303,a.color,a.yaw,0,.476,.92);
 function vein(x,z,angle,len,r,level){
  const dx=cos(angle)*len,dz=sin(angle)*len;
  oval(p(x+dx*.5,.27,z+dz*.5),W*len*.746,H*.25,W*r*.81,level===2?plum:a.color,a.yaw+angle,0,.94,.49);
  if(detail)oval(p(x+dx*.5,.483,z+dz*.5),W*len*.627,H*.124,W*r*.254,level?mulberry:silver,a.yaw+angle,0,.83,.39);
  x+=dx;z+=dz;
  if(level>0){
   const bend=.58+.37*sin(7*angle+phase);
   vein(x,z,angle+bend,len*.67,r*.62,level-1);
   vein(x,z,angle-.71*bend,len*.82,r*.74,level-1);
  }else oval(p(x,.44,z),W*.023,H*.25,W*.016,silver,a.yaw+angle,0,.9,.29);
 }
 for(let i=0;i<rays;i++){
  const t=i*2*PI/rays;
  vein(0,0,t,.178+.04*cos(t*3+phase),.078,detail?2:1);
  oval(p(.081*cos(t),.46,.081*sin(t)),.08*W,.234*H,.033*W,mulberry,a.yaw+t,0,.82,.49);
 }
 oval(p(0,.54,0),.046*W,.31*H,.046*W,pearl);
}
