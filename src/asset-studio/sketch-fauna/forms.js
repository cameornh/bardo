import {sketchById} from './residents.js';

const ink=[.009,.005,.018],white=[1,.98,.94],chalk=[.91,.84,.71],pearl=[.98,.915,.83],
 coral=[.93,.205,.4],plum=[.29,.057,.245],lilac=[.63,.319,.92],apricot=[1,.255,.025];
const {cos,sin,PI}=Math;
const tint=(color,k)=>color.map(c=>Math.min(1,c*k));

// All sculpt coordinates are in body lengths, forward/up/side. Articulate
// around the physical centre. LOD changes only the emitted covariances.
export function drawSketch(a,L,density,detail,mid,out,ellipsoid,segment){
 const id=a.speciesId,spec=sketchById.get(id),water=spec.swims?1:0;
 const F=cos(a.yaw),Z=sin(a.yaw),C=a.color;
 const struggling=a.carried||a.releaseAlarm,t=struggling?2.5*a.phase:a.gait,move=struggling?1:Math.min(1,(a.speed??0)/spec.pace);
 const sway=id==='hobbleshell'?.168*move*sin(t):0;
 const X=a.x,Y=a.y+(a.onPerch?a.perch?.displayOffset?.()??0:0),W=a.z;
 const pose=([f,h,s])=>[X+L*(F*f-Z*s),Y+L*h,W+L*(Z*f+F*s)];
 function oval(f,h,s,x,y,z,color,angle=0,rough=.48){
  const c=cos(angle),u=sin(angle);
  return ellipsoid(out,...pose([f,h,s]),F*x*L*c,x*L*u,Z*x*L*c,-Z*z*L,0,F*z*L,
   y/z,...color,density,.105,water,rough);
 }
 function line(p,q,r,color,flat=1){
  segment(out,...pose(p),...pose(q),L*r,...color,density,.11,water,flat);
 }
 function eye(f,h,s,r){
  oval(f,h,s,r,r*1.06,r,ink,0,.085);
  if(detail)oval(f+.58*r,h+.52*r,s+.49*r*Math.sign(s),.22*r,.22*r,.22*r,white,0,.1);
 }
 function ribbon(points,r,color,tip=.6){
  for(let i=1;i<points.length;i++)line(points[i-1],points[i],r*(1+(tip-1)*(i-1)/Math.max(1,points.length-2)),color);
 }
 const shape={oval,line,eye,ribbon,C,t,move,detail,mid};
 if(id==='hobbleshell'){
  shell(shape,a.shellForm,a.retracted,sway);return;
 }
 if(id==='blue-veilfin'){veil(shape);return;}
 if(id==='checker-curl'){curl(shape);return;}
 if(id==='violet-lookout'){
  const jump=a.jumping||struggling,look=a.onPerch?.025*sin(a.phase*.43):0;
  const lean=jump?.27:move*.18;
  oval(0,-.093,0,.213,.34,.237,C,-lean);
  oval(.043+lean,.22+look,0,.263,.342,.257,tint(C,1.18),-lean);
  oval(.158,-.09,0,.076,.228,.166,[.43,.177,.67],-lean);
  for(const side of [-1,1]){
   eye(.258+lean,.265+look,side*.122,.056);
   if(!mid)continue;
   const k=side*move*sin(t),foot=.06+.198*k;
   const h=-.56+Math.max(0,k)*.14+(jump?.16:0);
   line([0,-.29,.112*side],[foot-.056,h,.16*side],.069,C);
   oval(foot,h,.16*side,.124,.05,.075,plum);
   const s=.235*side;
   line([.018,.049,s],[-.06-.12*k,jump?.28:-.068+.05*k,s*1.72],.044,C);
   if(detail)oval(.232+lean,.149+look,.157*side,.038,.025,.029,lilac);
  }
  return;
 }
 if(id==='pink-thread'){
  // A head and two contracting segments, joined by a thin flexing waist.
  const p=[];
  for(let j=0;j<3;j++){
   const u=j-1;
   const q=[u*(.328+.044*sin(t)),j===2?.058+.052*cos(t):-.011,.07*sin(2.1*j+t)];
   if(j)line(p[j-1],q,.073,tint(C,.88));
   p.push(q);oval(...q,.161,j===2?.146:.104,.121,tint(C,.9+j*.08));
  }
  if(mid)for(const side of [-1,1])eye(p[2][0]+.115,p[2][1]+.049,p[2][2]+side*.069,.031);
  return;
 }
 if(id==='milk-star'){
  oval(0,-.033,0,.37,.157,.365,C);
  for(let j=0;j<3;j++){
   const f=cos(j*PI*2/3),s=sin(j*PI*2/3),u=-s*.165,v=f*.165;
   oval(u,-.045,v,.204,.106,.204,pearl);
   line([.171*f,-.035,.171*s],[.408*f,.092,.408*s],.118,chalk);
   oval(.406*f,.107,.406*s,.124,.087,.124,white);
   if(detail){
    oval(.436*f,.153,.436*s,.079,.044,.079,[.62,.482,.346]);
    oval(.449*f,.175,.449*s,.054,.026,.054,[.31,.204,.132]);
   }
  }
  return;
 }
 const bean=id==='mudbean',petal=id==='petal-mite';
 oval(0,-.003,0,bean?.203:.325,bean?.15:.215,bean?.36:.308,C);
 if(!mid)return;
 for(const side of [-1,1]){
  if(bean){
   eye(.114,.127,side*.152,.065);
   const wave=.102*sin(t*.55+side),u=side*(.474+wave);
   ribbon([[0,-.018,side*.23],[.02,.08,side*.535],[.1,.311,u]],.076,C,.87);
   for(const fork of [-1,1])line([.1,.292,u],[.11,.445+wave,u+.111*fork],.055,C);
   line([0,-.093,side*.212],[side*.094*move*sin(t),-.239,side*.333],.058,C);
   continue;
  }
  for(let j=0;j<4;j++){
   const f=.242-.156*j,stroke=sin(t+PI*j+side*1.5)*move;
   const tip=[f*1.38+.07*stroke,-.189+.058*stroke,side*(.504-.025*Math.abs(1.5-j))];
   const joint=[f*1.19,.013+.04*stroke,.336*side];
   if(petal)line([f,.012,.177*side],tip,.098,[.98,.647+.039*j,.683],.71);
   else {
    line([f,-.044,side*.208],joint,.049,C);
    line(joint,tip,.04,tint(C,.83));
   }
  }
  oval(.267,.073,side*.131,.139,.126,.123,C);
  eye(.341,.158,side*.143,.063);
 }
}

function shell({oval,line,ribbon,C,t,move,detail,mid},form,hidden,sway){
 const n=hidden?-.147:.032*move*Math.abs(sin(t));
 const rock=(f,h,s)=>[f,h+n+s*sway,s-h*sway];
 const body=(f,h,s,x,y,z,c,r=0)=>oval(...rock(f,h,s),x,y,z,c,r,.75);
 if(!hidden)for(const side of [-1,1]){
  const k=side*move*sin(t),x=.141*k,h=-.423+.095*Math.max(0,side*move*cos(t));
  line([-.049,-.131,.102*side],[x,h,.131*side],.025,ink);
  oval(x+.021,h,.131*side,.07,.027,.038,ink);
 }
 const branch=form===1||form===3;
 body(-.036,-.116,0,branch?.263:.308,.145,.211,tint(C,.79),.14);
 body(-.062,branch?-.036:.054,.018,branch?.218:.283,branch?.155:.241,.241,C,-.14);
 if(!mid)return;
 // Uneven accretion builds four distinct outlines around a hidden animal.
 if(!branch){
  body(-.173,.132,0,.252,.28,.226,pearl,-.36);
  if(form===0){
   ribbon([[.015,.202,0],[.238,.304,-.036],[.331,.065,-.05],[.36,-.159,-.047],[.512,-.199,-.033]].map(p=>rock(...p)),.108,C,.59);
   body(.505,-.174,-.036,.082,.057,.112,pearl,.31);
  }else{
   ribbon([[.084,-.075,0],[.242,-.126,.021],[.39,-.052,.026],[.483,.086,.017]].map(p=>rock(...p)),.128,C,.43);
   line(rock(.23,-.087,.012),rock(.482,-.085,.023),.057,pearl);
  }
  if(detail)for(const side of [-1,1]){
   let last;
   for(let j=0;j<=19;j++){
    const u=j/19,r=.248-.21*u,a=u*6.52+.5;
    const p=rock(-.114+r*cos(a),.089+r*sin(a),side*(.249-1.77*r*r));
    if(last)line(last,p,.018+.007*(1-u),tint(chalk,.64+.17*u));
    last=p;
   }
  }
 }else{
  const tips=form===1?[[.41,.21,.014],[.072,.41,-.06],[-.32,.257,.073],[-.427,-.039,-.084],[.28,-.063,.24]]:
   [[.435,.414,-.066],[.053,.46,.048],[-.361,.367,-.021],[-.432,.048,.115],[.421,.037,.161]];
  for(const [j,[x,h,z]] of tips.entries()){
   const end=rock(x,h,z),knee=rock(.71*x-.026,h*.5,.62*z);
   ribbon([rock(0,-.103,0),knee,end],form===1?.113:.086,j%2?pearl:C,.74);
   if(form===3)line(knee,rock(x-.118,h*.94,z-.13),.055,C);
   else body(x,h,z,.065,.079,.083,pearl,-.41*x);
  }
 }
 if(detail&&!branch)for(let i=0;i<14;i++){
  const a=2*PI*i/14,r=.212+.028*cos(7.42*i);
  body(-.025+1.00*r*cos(a),-.146+.026*cos(a*3),.89*r*sin(a),.085,.052,.042,tint(C,.9+.09*cos(4*i)));
 }
}

function curl({oval,line,ribbon,eye,C,t,detail,mid}){
 // The neck bends up into a pale hook. Stagger the colored scales around
 // its circumference so the pattern remains readable from below.
 oval(.078,.137,0,.235,.226,.207,C,-.38);
 line([-.232,-.116,0],[-.051,.167,0],.175,pearl);
 oval(.255,.092,0,.147,.158,.16,pearl);
 if(!mid)return;
 for(const side of [-1,1]){
  oval(.306,.063,.113*side,.091,.085,.056,white);
  eye(.347,.081,.145*side,.044);
 }
 for(let i=0;i<5;i++){
  const s=(i-2)*.052,f=-.238+.067*cos(3*i);
  const wave=.084*sin(1.4*t+1.51*i);
  ribbon([[f,-.122,s],[f-.077,-.242,s*1.35],[f+wave-.12,-.37,s*1.55],[f+wave-.196,-.41+.032*i,s*1.84]],.04,i%2?coral:[.71,.147,.454],.44);
 }
 if(!detail)return;
 for(let row=0;row<4;row++){
  const f=-.167+.039*row,h=-.016+.057*row;
  for(let i=0;i<8;i++){
   const angle=(i+.5*(row%2))*PI/4;
   oval(f+.141*cos(angle),h-.097*cos(angle),.168*sin(angle),.032,.036,.036,apricot,.83);
  }
 }
 for(let j=0;j<2;j++)oval(-.237+.043*j,-.121+.05*j,0,.191,.038,.192,white,-.53);
}

function veil({oval,line,ribbon,eye,C,t,detail,mid}){
 const blue=[.037,.25,.64],pale=[.068,.443,.816],pink=[.64,.092,.382];
 oval(-.093,0,0,.386,.157,.238,C,.045,.29);
 oval(-.287,-.015,0,.238,.105,.155,C);
 oval(.278,.011,0,.145,.116,.179,pink);
 if(!mid)return;
 for(const side of [-1,1]){
  oval(.321,.037,side*.149,.063,.061,.042,[.94,.542,.773]);
  eye(.338,.044,.179*side,.035);
  const n=detail?18:7;
  let prev;
  for(let j=0;j<=n;j++){
   const u=j/n,s=sin(PI*u),f=-.498+.747*u;
   const h=.039*sin(10*u+t*1.8)*s;
   const p=[f,h-.016,side*(.035+.285*s**.69)];
   line([f,h*.2,side*.142*s],p,.049,blue,.42);
   if(prev)line(prev,p,.014,pale);
   prev=p;
  }
  for(let i=0;i<3;i++){
   const s=side*(.023+i*.031),w=.028*sin(t+i);
   ribbon([[.346,.011,s],[.436,w+.038,s*1.32],[.493+i*.015,w,s*1.52],[.54-i*.02,w-.023,s*1.82]],.025,pink,.44);
  }
  if(detail)for(let j=0;j<10;j++){
   const f=-.39+.055*j,x=(f+.093)/.386,r=Math.sqrt(1-x*x);
   const z=side*r*(.105+.03*sin(j*.8)),h=.154*Math.sqrt(Math.max(0,1-x*x-(z/.238)**2));
   oval(f,h,z,.021,.012,.045+.01*cos(j),j%3?pale:blue,.15);
   oval(f,h*.67,side*.19*r,.012,.012,.018,pale);
  }
 }
}
