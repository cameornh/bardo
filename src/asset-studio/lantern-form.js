import {vaultBase,vaultPose,vaultRows} from './sketch-fauna/vault.js';
import {axisPoint} from './reptile-anatomy.js';

const {sin,cos,hypot}=Math;
const frames=new WeakMap();
const look=a=>(a.gazeWeight??0)*(a.gazeYaw??0);
const site=(a,x,y,z)=>axisPoint(a,x*a.len,y*a.len-vaultBase(a),z*a.len);
const headX=a=>-.18+.565*a.extension;
function feeler(a,side){
 const angle=a.yaw+.75*side+.42*look(a);
 const root=site(a,headX(a)+.098,.21+.039*a.extension,.11*side);
 return {root,dir:{x:cos(angle)*.97,y:.243,z:sin(angle)*.97}};
}

// Three pairs of load-bearing legs. Withdrawal brings the thorax back
// inside the vault, leaving the dactyls planted until they need to step.
export function lanternFrame(a){
 const L=a.len;
 let frame=frames.get(a);
 if(!frame||frame.length!==L){
  const feet=[];
  for(const side of [-1,1])for(let i=0;i<3;i++){
   feet.push({i,side,pair:i===1?-side:side,pole:i===0?-1:.87,outward:1.8*side,
    up:.146*L-vaultBase(a),hipZ:.119*side*L,l1:.162*L,l2:.181*L});
  }
  frame={feet,walker:true,length:L,height:a.height,paired:feeler,
   massFraction:.0008,links:6,tailSpan:.233*L,tailRadius:.006*L,passes:5,
   bend:.54,stiffness:30,drag:12,friction:9,span:.23*L,base:vaultBase(a),root:.52*L,
   bodyRadius:.32*L,inertia:.123*L*L,reach:.107*L,contactTolerance:.05*L,
   variableCadence:true,stride:.099*L,clearance:.039*L,stepTime:.36,sole:.014*L};
  frames.set(a,frame);
 }
 const t=a.extension;
 frame.maxTurn=.062+1.16*t;
 for(const b of frame.feet){
  const k=b.i;
  b.hip=(-.19+.114*k+t*(.21+.048*k))*L;
  b.f=(-.14+.122*k+t*(.087+.215*k))*L;
  b.z=b.side*(.135+.012*k+t*(.082+.067*k))*L;
 }
 return frame;
}

// Use the same claw landmarks for pursuit, contact, picking and drawing.
// Opposed fingers close as a target comes within the reach of the wrist.
export function chela(a,side){
 const t=a.extension,k=a.vault.major===side?1:.8;
 // Strike with the heavy claw. Its lower finger can skim the bed,
 // while the shorter claw stays clear of the closing arc.
 const aim=(a.gazePitch??0)*(a.gazeWeight??0);
 const f=headX(a),x=f+.064+.154*t,z=side*(.125+(k===1?-.006:.021)*t);
 const h=.155+t*((k===1?-.048:-.018)+.062*aim);
 const yaw=a.yaw-side*(.26+(k===1?.448:.236)*t)+.13*look(a);
 const p=site(a,x,h,z);
 const tip=(dx,dy,dz)=>({x:p.x+a.len*k*(cos(yaw)*dx-sin(yaw)*dz),y:p.y+a.len*k*dy,
  z:p.z+a.len*k*(sin(yaw)*dx+cos(yaw)*dz)});
 return {shoulder:site(a,f,.185,.094*side),elbow:site(a,f+.018+.053*t,.139,side*(.159+.132*t)),
  p,yaw,tip,k,center:tip(.137,0,0)};
}

const ink=[.021,.053,.068],deep=[.046,.151,.162],teal=[.116,.278,.274],
 copper=[.566,.214,.108],gold=[.883,.493,.223],cream=[.87,.77,.527],black=[.014,.018,.025];
const xyz=p=>[p.x,p.y,p.z];
const mix=(p,q,t)=>[p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t,p.z+(q.z-p.z)*t];

export function drawVault(a,out,oval,segment,density,wet,lod,pick=false){
 const c=cos(a.yaw),s=sin(a.yaw),L=a.len;
 const pose=vaultPose(a);
 const axis=([f,h,z],d=L)=>{
  const x=pose.c*f-pose.s*h;
  return [d*(x*c-z*s),d*(pose.s*f+pose.c*h),d*(x*s+z*c)];
 };
 const bottom=a.y-vaultBase(a)+pose.y*L;
 for(const row of vaultRows(a.vault,lod)){
  const [x,y,z]=axis(row.p);
  const b=axis(row.b);
  const e=oval(out,a.x+x+pose.x*c*L,bottom+y,a.z+z+pose.x*s*L,...axis(row.a),...b,
   L*row.thick/hypot(...b),...row.color,density,.06,wet,.68);
  if(pick)continue;
  if(!e)break;
  [e.nx,e.ny,e.nz]=axis(row.normal,1);
  e.bend=row.bend;e.etch=row.etch;e.grainScale=.8/L;e.skin=e.micro=true;
  e.ownPigment=true;e.surfaceName='Giant hobbleshell';
 }
 if(a.vault.empty||!a.stride)return;
 const t=a.extension,f=headX(a),yaw=a.yaw;
 // Folded anatomy is always present, including under a lifted shell.
 const shade=.37+.63*t;
 const dye=color=>color.map(x=>x*shade);
 function body(p,l,h,w,color,angle=yaw){
  const e=oval(out,...xyz(p),l*L*cos(angle),0,l*L*sin(angle),-w*L*sin(angle),0,w*L*cos(angle),
   h/w,...dye(color),density,.106,wet,.38);
  if(e&&color!==black)e.mottle=true;
 }
 function line(p,q,r,color,w=1){
  segment(out,...xyz(p),...xyz(q),r*L,...dye(color),density,.092,wet,w,.44);
 }
 function band(p,q,r,color,m=.69){
  segment(out,...mix(p,q,m-.08),...mix(p,q,m+.08),r*L,...dye(color),density,.06,wet,1,.46);
 }
 body(site(a,f-.082*t,.179,0),.19+.142*t,.13,.162,ink);
 body(site(a,f,.188,0),.151,.137,.183,deep);
 body(site(a,f+.037,.233,0),.119,.086,.166,teal);
 for(const b of a.stride.feet){
  const h={x:b.hx,y:b.hy,z:b.hz},k={x:b.kx,y:b.ky,z:b.kz};
  line(h,k,.037,deep);line(k,b,.026,teal);
  if(lod){band(h,k,.039,cream);band(k,b,.027,copper,.82);}
 }
 for(const side of [-1,1]){
  const d=site(a,f+.1,.255,.057*side),angle=yaw+.77*look(a);
  const eye=site(a,f+.155,.335+.046*t+.045*(a.gazePitch??0),.086*side+.053*look(a));
  line(d,eye,.024,teal);band(d,eye,.025,gold,.81);
  body(eye,.033,.037,.031,copper,angle);
  body({...eye,x:eye.x+.016*L*cos(angle),z:eye.z+.016*L*sin(angle)},.025,.028,.026,black,angle);
  const {shoulder,elbow,p,yaw:az,tip,k}=chela(a,side);
  line(shoulder,elbow,.056,teal);line(elbow,p,.054,deep);
  band(elbow,p,.057,cream,.44);
  body(p,.095*k,.079*k,.077*k,teal,az);
  body(tip(.028,.009,0),.075*k,.078*k,.074*k,copper,az);
  for(const sign of [-1,1]){
   const base=tip(.049,.046*sign,0),knuckle=tip(.121,(.061-.026*a.grip)*sign,0);
   const end=tip(sign<0?.189:.177,(.046-.038*a.grip)*sign,.006*side);
   line(base,knuckle,.031*k,copper);
   line(knuckle,end,.019*k,cream);
   if(lod>0)band(base,knuckle,.032*k,gold,.46);
  }
  if(lod>0)for(let i=0;i<5;i++){
   const q=i*1.19;
   body(tip(.018+.046*cos(q),.006+.044*sin(q),side*.065),.011*k,.012*k,.009*k,cream,az);
  }
  let root=feeler(a,side).root;
  for(const q of (side<0?a.stride.tail:a.stride.other).nodes){
   line(root,q,q.r/L,copper);root=q;
  }
 }
}
