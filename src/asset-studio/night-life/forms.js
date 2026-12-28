import {bellShape} from './marine-anatomy.js';
import {gold,wetGold} from './sea-surface.js';
import {oceanBody,oceanColony} from './sea-forms.js';
import {collar,cowlShell} from './cowl.js';
import {capProfile} from './porcelain.js';
import {spinePose,links} from '../serpentine.js';
import {axisPoint} from '../reptile-anatomy.js';
import {nightCommunity} from './residents.js';
import {nightFrame,posture} from './anatomy.js';

const {cos,sin,PI,max,min}=Math;
const tapetum=[.227,.301,.344];
const silver=[.47,.53,.61],chalk=[.82,.808,.83],blush=[.253,.046,.099],velvet=[.054,.021,.044];
const soot=[.018,.018,.026],black=[.004,.003,.007],dusk=[.042,.042,.063],steel=[.14,.16,.215];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

// The same pose supplies the material axes for the renderer and the
// contact ellipsoids for picking. Distances in this file are in metres.
export function nightShape(a,oval,link,detail=true,surface=false){
 if(a.jet)return bellShape(a,posture(a),oval,link,surface);
 const s=nightCommunity.get(a.speciesId),c=a.color,H=a.height;
 if(a.axial){
  let last;
  for(let i=0;i<=links;i++){
   const [x,y,z,r]=spinePose(a,i);
   const q={x,y,z};
   if(last)link(last,q,r,c);
   if(!i||detail||i===links)oval(q,r,r,r,c,0);
   last=q;
  }
  return;
 }
 const pose=posture(a,s),{trunk,face,yaw,pitch,section}=pose;
 const rig=a.stride,frame=nightFrame(a);
 const ball=(p,r,k=c)=>oval(p,r,r,r,k,0,0);
 if(s.pedal){
  // The sole spreads along the actual contact patch. Its black tip
  // trails the loaded part of the foot through bends and over ledges.
  const W=a.width;
  for(let i=0;i<rig.feet.length;i+=2){
   const l=rig.feet[i],r=rig.feet[i+1],p=between(l,r,.5);
   // Keep the sole on the pressure samples. The pedal muscle is
   // tallest beneath the collar and tapers towards both ends.
   const t=i/(rig.feet.length-2);
   const rise=H*(.145+.26*sin(PI*t)**.85+.095*(1-t));
   p.y+=.5*rise-frame.sole;
   oval(p,a.len*.129,.5*rise,W*(.38+.064*sin(PI*t)-.14*t*t),soot,a.yaw,rig.pitch);
  }
  let last=axisPoint(a,frame.root,frame.lift);
  for(const q of rig.tail.nodes){
   link(last,q,q.r,soot);
   oval(q,1.37*q.r,q.r,1.42*q.r,soot,Math.atan2(last.z-q.z,last.x-q.x));
   last=q;
  }
  // The foot wraps the base of the same arc that positions the
  // feeding mouth. Its upper collar goes with the hood as it bends.
  const neck=section(.5*collar);
  oval(neck,.165*H,.146*H,.144*H,soot,yaw,neck.tilt);
  cowlShell(pose,H,c,oval,surface);
  // Two eyes share one cheek. Both pupils sit on the same outward
  // pole in hood coordinates, even when the head folds under to feed.
  for(const f of [-.087,.105]){
   // The rear socket sits over the last pleat. The cheek narrows
   // towards the mouth.
   const cheek=.182-.24*f;
   ball(face(f,-.009,cheek),H*.048,black);
   ball(face(f+.008,-.009,cheek+.043),H*.016,[.98,.98,.98]);
  }
  return;
 }
 if(s.subtidal)oceanBody(a,s,pose,frame,oval,link,detail,surface);
 else if(s.hip){
  const stout=s.form==='crest',slim=s.form==='hook',round=s.form==='round';
  const T=(f,h,w=0)=>trunk(f,h,w);
  const F=(f,h,w=0)=>face(f,h,w);
  const neck=slim?.034:round?.047:.059;
  const width=a.width/H;
  const n=stout?.118:slim?.069:round?.146:.122;
  // A curved, tapering back leaves the notch below the projecting jaw open.
  const back=T(-.032,s.shoulder),brow=T(0,s.brow);
  link(T(-.029,s.hip),back,H*width*.385,c);
  link(back,brow,neck*H,c);
  oval(T(-.016,s.hip+.034),H*width*.35,H*.074,H*width*.485,c,a.yaw,-(a.stoop??0));
  oval(back,H*neck,H*.08,H*width*.51,c,a.yaw,-(a.stoop??0));
  const head=(x,y,rx,ry,rz,tilt=0,k=c)=>oval(F(x,y),H*rx,H*ry,H*rz,k,yaw,pitch+tilt);
  head(.003,0,n,s.crown*(stout?.53:round?.71:.92),n*.89,-.08);
  if(!slim)oval(T(.048,s.shoulder+.015),H*.116,H*.047,H*width*.38,c,a.yaw,-(a.stoop??0));
  if(stout){
   head(.14,-.019,.213,.082,.113);
   head(.016,.143,.072,.193,.072,-.04);
   head(.017,.258,.043,.072,.043);
  }else if(slim){
   head(.072,-.024,.056,.089,.05,.15);
  }else if(round){
   head(.048,.005,.136,.15,.115,.2);
   head(.013,-.141,.057,.061,.066,.56);
  }else{
   for(let i=0;i<8;i++){
    const t=i/7;
    head(.315*t,.063-.188*t,.091-.048*t,.161-.128*t,.103-.069*t,-.78);
   }
  }
  head(...s.bill);
  for(const side of [-1,1]){
   const radius=H*(slim?.029:round?.051:stout?.033:.032);
   const socket=F(slim?.037:.032,stout?.012:.006,side*n*.835);
   ball(socket,radius*1.15,black);
   ball(F(slim?.038:.033,stout?.012:.006,side*n*.963),radius,tapetum);
   const chain=side<0?rig.tail:rig.other;
   let prev=frame.paired(a,side).root;
   for(const q of chain.nodes){
    link(prev,q,H*s.leg*.925,c);
    prev=q;
   }
   const r=H*s.leg;
   if(slim||round){
    for(const f of [-1,1]){
     const tip={x:prev.x+f*cos(a.yaw)*r*1.5,y:prev.y-H*(slim?.082:.052),z:prev.z+f*sin(a.yaw)*r*1.5};
     tip.y=max(prev.ground??-Infinity,tip.y);
     link(prev,tip,r*.54,c);
    }
   }else{
    oval(prev,1.45*r,2.32*r,1.22*r,c,a.yaw);
    if(stout&&detail)for(const t of [-1,0,1]){
     oval({...prev,y:prev.y+t*r*1.18},r*2.26,r*.53,r*1.48,dusk,a.yaw);
    }
   }
  }
 }else{
  const worm=s.form==='worm',fork=s.form==='fork';
  const shell=worm?chalk:c;
  const y=worm?.068:.023;
  oval(trunk(0,.5),H*(fork?1.2:worm?.493:.767),H*(fork?.31:worm?.237:.416),a.width*.46,worm?soot:c,a.yaw);
  if(fork)for(const side of [-1,1]){
   oval(trunk(0,.707,side*.215),1.013*H,.132*H,.093*H,steel,a.yaw);
  }
  const p=worm?.39:.635;
  const skull=face(p,y);
  if(worm){
   for(let i=0;i<9;i++){
    const t=i/8;
    oval(face(.66*t-.448,.30*t-.16),H*.085,H*.277,H*.211,mix(silver,chalk,.46+i%2*.44),yaw,pitch+.63);
   }
  }else if(!fork){
   for(let i=0;i<6;i++){
    const t=(i/5-.5)*2;
    oval(trunk(t*.58,.695-.21*t*t),H*.243,H*.333,H*.485,mix(c,dusk,.085*i),a.yaw,-t*.71);
   }
  }
  if(!fork){
   const r=H*.323;
   ball(skull,r,shell);
   for(const side of [-1,1]){
    ball(face(p+r/H*.748,y+.04,r/H*.634*side),r*.262,black);
    if(!worm)link(face(p+.1,y-.17,side*.13),face(p+.273,y-.31,side*.058),H*.087,black);
   }
  }
  let last=frame.socket?.(a).root??axisPoint(a,frame.root,frame.lift);
  for(const q of rig.tail.nodes){
   link(last,q,q.r*1.13,soot);
   ball(q,q.r*1.12,soot);
   last=q;
  }
  if(fork){
   const base=rig.tail.nodes.at(-2);
   const off=H*.081;
   ball(last,H*.17,blueGrey);
   for(const side of [-1,1]){
    ball({x:last.x-side*sin(yaw)*H*.148,y:last.y+H*.042,z:last.z+side*cos(yaw)*H*.148},H*.051,black);
    const t=between(base,last,1.63);
    t.x+=side*(last.z-base.z)*.38;t.z-=side*(last.x-base.x)*.38;
    t.y=max((last.ground??-Infinity)+off,t.y);
    link(last,t,off,soot);
   }
  }
 }
 for(const f of rig.feet){
  const hip={x:f.hx,y:f.hy,z:f.hz},knee={x:f.kx,y:f.ky,z:f.kz};
  const r=H*(s.leg??.072),leg=s.hip||s.form==='rake'?c:soot;
  link(hip,knee,r,leg);link(knee,f,.93*r,leg);
  ball(knee,r,leg);
  oval(f,1.45*r,.91*r,.94*r,leg,f.yaw);
 }
}
const blueGrey=[.039,.045,.07];

function porcelain(a,p,oval,link,H,W){
 const profile=capProfile(a.rank),{fan,lean}=profile;
 const w=W*(.164+.145*fan),h=H*(.303-.079*fan),depth=W*(.13+.048*fan);
 // Scale the lean with the aspect ratio of the emerging bud.
 const angle=Math.atan(Math.tan(lean)*Math.sqrt(a.nightGrowth));
 const stalk=p(0,.096,0),top=p(0,.564-.04*fan,-.107*sin(angle));
 const cap=oval(top,w,h,depth,a.color,a.yaw+PI/2,angle);
 if(cap)cap.porcelain=profile;
 // Grow two round, dark cups at the actual surface of each shoulder.
 // Map their centres through the cap deformation without stretching
 // the sockets when one side of the cap expands faster.
 const {pores,shape}=profile;
 for(const i of [0,2]){
  const u=pores[i],v=pores[i+1],brim=fan*u*u;
  const across=w*u/(1-shape[1]*u);
  const high=h*((.975-.188*fan+.51*brim+shape[1]*u)*v-.607*brim+shape[2]*u);
  const front=depth*Math.sqrt(Math.max(0,1-u*u-v*v));
  const side=cos(angle)*across-sin(angle)*high;
  const centre={x:top.x+front*cos(a.yaw)-side*sin(a.yaw),
   y:top.y+sin(angle)*across+cos(angle)*high,z:top.z+front*sin(a.yaw)+side*cos(a.yaw)};
  const r=.186*min(w,h);
  oval(centre,r,r,r,black);
 }
 link(p(0,-.034,0),stalk,.067*W,chalk);
 link(stalk,top,.047*W,chalk);
 oval(stalk,W*.099,H*.136,W*.099,chalk,a.yaw);
}

function colony(a,oval,link,detail,far){
 const s=nightCommunity.get(a.speciesId),t=a.nightGrowth;
 const H=a.height*t,W=a.len*Math.sqrt(t),c=a.color;
 const yaw=a.yaw;

 const p=(x,y,z)=>{
  const pt={x:a.x+W*(x*cos(yaw)-z*sin(yaw)),y:a.bedY+H*y,z:a.z+W*(x*sin(yaw)+z*cos(yaw))};
  if(a.substrate)pt.y+=a.substrate(x*W,z*W);
  return pt;
 };
 const bud=(q,r)=>oval(q,r*.84,r*1.2,r*.84,chalk,yaw);
 if(s.subtidal)return oceanColony(a,s,p,oval,link,H,W,detail);
 if(s.form==='cap'){
  porcelain(a,p,oval,link,H,W);
 }else if(s.form==='horn'){
  // One anchored growth axis per individual. The hook sweeps out
  // from the root and folds back into a fleshy, rounded tip.
  const bend=.57+.19*sin(a.rank*8);
  let b=p(0,-.036,0);
  const sections=detail?24:far?5:9;
  for(let i=1;i<=sections;i++){
   const u=(i/sections)**1.35;
   const q=p(.19*sin(PI*u),.9*u,.9*(bend*(1-(1-u)**3)-.21*u*u));
   const r=W*.9*(.031+.11*sin(PI*u*.692));
   const dx=q.x-b.x,dy=q.y-b.y,dz=q.z-b.z;
   const span=Math.hypot(dx,dy,dz)*.59+r*(1.5-.66*u**6);
   oval(between(b,q,.5),span,r,r,c,Math.atan2(dz,dx),Math.atan2(dy,Math.hypot(dx,dz)));
   b=q;
  }
 }else if(s.form==='fan'){
  let b=p(0,-.037,0);
  for(let i=0;i<8;i++){
   const u=(i+1)/8,q=p(.08*sin(u*3),.91*u,.068*sin(u*6));
   link(b,q,W*(.039-.021*u),c);b=q;
   if(i%3!==1&&i<7){
    const d=i%2?1:-1;
    const tip=p(.127*cos(i*7),.91*u+.125,d*(.34-.146*u));
    link(b,tip,W*.019,c);bud(tip,W*.048);
   }
  }
  bud(b,W*.067);
 }else{
  // Thin, optically soft films. Expansion bands share a warped
  // radial coordinate so colour follows the colony's lobed perimeter.
  const phase=a.rank*2*PI;
  const film=(x,z,h,r,l,k,angle,d)=>oval(p(x,h,z),W*r,H*.169,W*l,k,yaw+angle,0,d,.965);
  film(0,0,.18,.35,.24,c,0,.55);
  for(let j=0;j<12;j++){
   const theta=j*2.39996+phase,r=.32*Math.sqrt(j/12);
   film(1.07*r*cos(theta),.72*r*sin(theta),.15,.18,.121,mix(c,velvet,.28+.27*sin(j)),theta,.53);
  }
  if(detail)for(let j=0;j<3;j++){
   const n=13+8*j;
   for(let i=0;i<n;i++){
    const u=i*2*PI/n;
    const r=(.095+j*.121)*(1+.19*sin(3*u+phase)+.11*cos(5*u-phase));
    const x=r*1.18*cos(u),z=r*.79*sin(u);
    const tone=.5+.47*cos(u*3+phase+j);
    const pigment=mix([.028,.061,.197],j===1?[.211,.044,.246]:blush,tone);
    const l=.021+.01*sin(6*u-phase);
    film(x,z,.371,.053,l,pigment,u+PI*.5,.62+.18*sin(i+phase));
    if((i+j)%3!==1)film(x*.953,z*.953,.463,.018,.016,mix(pigment,silver,.235),u,.51);
   }
  }

 }
}

// The same expanding stain follows the top of a shrinking carcass.
export function drawFilm(car,bed,hl,hw,ht,yaw,out,ell,fade,distance){
 const s=nightCommunity.get(car.subtidal?'star-lace':'black-mat'),len=2*Math.min(hl,hw/.68);
 const a={speciesId:s.id,color:s.color,sessile:true,x:car.x,z:car.z,bedY:bed,
  yaw,rank:car.subtidal?Math.abs(car.x*.83+car.z*.45)%1:car.x*.83+car.z*.45,len,width:len*.68,height:len*s.height/s.length,nightGrowth:car.film,
  substrate:(x,z)=>ht*((car.subtidal?0:.25)+Math.sqrt(max(0,1-(x/hl)**2-(z/hw)**2)))};
 drawNight(a,out,ell,null,car.film*fade,distance);
}

export function drawNight(a,out,ell,segment,density,distance,bed,level=0){
 if(distance>144)return;
 const first=out.length,detail=distance<6,s=nightCommunity.get(a.speciesId);
 if(a.sessile&&bed)a={...a,bedY:bed.height(a.x,a.z)};
 function oval(p,x,y,z,c,yaw=0,roll=0,alpha=1,soft=.103){
  const start=out.length;
  const f=cos(roll)*x;
  ell(out,p.x,p.y,p.z,f*cos(yaw),x*sin(roll),f*sin(yaw),-sin(yaw)*z,0,cos(yaw)*z,
   y/z,...(c===gold&&p.y<level?wetGold:c),density*alpha,soft,s.subtidal&&p.y<level?1:0,
   c===tapetum?.19:c===gold?.248:.54,c===gold?1:c===silver?.38:0);
  if(out.length===start)return;
  if(c===tapetum)out.at(-1).retroreflection=.52;
  return out.at(-1);
 }
 function link(p,q,r,c){
  segment(out,p.x,p.y,p.z,q.x,q.y,q.z,r,...c,density,.093,s.subtidal&&p.y+q.y<2*level?1:0);
 }
 // At less than nine projected pixels, retain orientation and extent.
 // Even at this scale a stain must stay optically soft.
 if(distance>17&&!s.hip&&s.form!=='horn'&&s.form!=='cap'){
  if(a.axial&&a.spine){
   let prev;
   for(let i=0;i<=links;i+=4){
    const [x,y,z,r]=spinePose(a,i),p={x,y,z};
    if(prev)link(prev,p,r,a.color);
    prev=p;
   }
  }else{
   const scale=a.sessile?a.nightGrowth:1;
   const centre={x:a.x,z:a.z,y:a.sessile?a.bedY+.5*a.height*scale:a.y};
   if(a.substrate)centre.y+=a.substrate(0,0);
   const span=Math.sqrt(scale);
   oval(centre,a.len*.39*span,a.height*.46*scale,a.width*.41*span,a.color,a.yaw,0,1,s.aggregate?.965:.103);
  }
 }else if(a.sessile){
  if(bed&&s.aggregate){
   // Follow the local grade without turning a soft stain into a
   // rigid disk balanced on its uphill rim. Sample once per patch.
   const d=a.len*.34,x=a.x,z=a.z;
   const gx=(bed.height(x+d,z)-bed.height(x-d,z))/(2*d);
   const gz=(bed.height(x,z+d)-bed.height(x,z-d))/(2*d);
   const u=gx*cos(a.yaw)+gz*sin(a.yaw),v=gz*cos(a.yaw)-gx*sin(a.yaw);
   a={...a,substrate:(x,z)=>u*x+v*z};
  }
  colony(a,oval,link,detail,distance>17);
 }else if(a.stride||a.spine||a.jet)nightShape(a,oval,link,detail,true);
 for(let i=first;i<out.length;i++){
  out[i].micro=true;
  if(s.bodyMaterial)out[i].materialId??=s.bodyMaterial;
 }
}
