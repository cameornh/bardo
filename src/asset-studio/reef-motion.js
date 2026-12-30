import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse} from './animal-water.js';
import {advanceGaze,notice,perceivePlayer,watchNeighbors} from './animal-attention.js';
import {exert,power} from './wildlife-defence.js';
import {stepStride} from './ground-stride.js';
import {reefPassage,shelter} from './reef-passage.js';
import {reefTraits,scoopSide} from './reef-traits.js';
import {reefFrame} from './reef-frame.js';

const {sin,cos,atan2,exp,hypot,min,max,PI,abs}=Math;
const clamp=(v,r)=>min(r,max(-r,v));
const wrap=x=>atan2(sin(x),cos(x));

// From the broad head to the caudal fan, in fractions of total length.
// The last three links carry the travelling wave. Body-relative angles
// let a hand carry the whole chain without leaving any endpoints behind.
const root=-.053,link=.149;
export function gobyPoint(a,u,y=0,z=0){
 let x=a.x,v=a.z,angle=a.yaw;
 if(u<root){
  x+=a.len*root*cos(angle);v+=a.len*root*sin(angle);u-=root;
  for(const j of a.swim.joints){
   angle+=j.bend;
   if(u>=-link)break;
   x-=a.len*link*cos(angle);v-=a.len*link*sin(angle);u+=link;
  }
 }
 return {x:x+a.len*(u*cos(angle)-z*sin(angle)),y:a.y+a.len*y,z:v+a.len*(u*sin(angle)+z*cos(angle))};
}

// The jaws dip from the front of the skull. The small claw scoops
// independently of the deeper crusher on the other side.
export function mouthPoint(a,offset=0){
 if(a.swim)return gobyPoint(a,.483,-.038-.041*(a.probe??0));
 const side=scoopSide(a,offset),t=a.probe??0;
 const reach=.365+side*offset;
 const f=a.len*(.965+.135*t),w=side*a.len*(reach-min(.18,reach-.07)*t);
 return {x:a.x+f*cos(a.yaw)-w*sin(a.yaw),y:a.y-a.len*(.07+.114*t),z:a.z+f*sin(a.yaw)+w*cos(a.yaw)};
}

// Inertia and torsional stiffness per unit link mass. A link sweeps
// sideways in the water even if its parent is being turned or held.
// Project normal drag back into surge and sway at the body.
function tail(a,h,drive,along,across,wet,pass){
 const r=a.swim,d=a.len*link;
 r.stroke+=(drive-r.stroke)*-Math.expm1(-h*18);
 const frequency=8*Math.sqrt(.034/a.len);
 a.phase=(a.phase+2*PI*frequency*h)%(2*PI);
 let angle=0,omega=r.turn,forward=0,side=0;
 for(let i=0;i<r.joints.length;i++){
  const j=r.joints[i],old=j.bend;
  const target=(.13+.095*i)*r.stroke*sin(a.phase-i*1.31);
  const lateral=across*cos(angle+old)-along*sin(angle+old)-d*(omega+.5*j.rate);
  const drag=-wet*clamp((i===2?49:15)*lateral,8);
  j.rate+=h*((target-old)*4200-64*j.rate-.45*drag/d);
  j.bend=clamp(old+h*j.rate,.48);
  if(abs(j.bend)>=.48)j.rate=0;
  if(pass){
   const p=gobyPoint(a,root-link*(i+1));
   const bed=pass.floor(p.x,p.z);
   if(bed>p.y-.027*a.len||!pass.column(p.x,p.z,p.y-.05*a.len,false)){
    // Blocked hinge transmits an opposing impulse through its root.
    side-=.045*d*j.rate/h;
    j.bend=old;j.rate=0;
   }
  }
  angle+=j.bend;omega+=j.rate;across-=d*omega;
  forward-=.31*drag*sin(angle);side+=.14*drag*cos(angle);
 }
 return {forward,side};
}

function swim(a,dt,ctx,pass,level,flow,heading,drive){
 const r=a.swim,L=a.len,mass=animalMass(a),n=Math.ceil(120*dt),h=dt/n;
 const cell=ctx.exchange?.at(a.x,a.z,level,a.bed,flow);
 const seat=.52*a.height;
 for(let i=0;i<n;i++){
  const wet=max(0,min(1,.5+(level-a.y)/a.height));
  const c=cos(a.yaw),s=sin(a.yaw),error=wrap(heading-a.yaw);
  const u=a.vx-(cell?.u??flow.x),v=a.vy-(cell?.v??flow.y??0),w=a.vz-(cell?.w??flow.z);
  const along=c*u+s*w,across=c*w-s*u;
  const effort=power(a)*drive;
  const bend=tail(a,h,effort,along,across,wet,a.carried?null:pass);
  // Paired pectorals fan unequally during a turn. A weak beat leaves
  // the pelvic disc in frictional contact instead of propelling the fish.
  r.fin+=(clamp(error,1)*effort-r.fin)*-Math.expm1(-h*19);
  advanceGaze(a,h,ctx.time-dt+(i+1)*h);
  if(a.carried)continue;
  r.turn+=h*(wet*(75*r.fin-.6*bend.side/L)-9*r.turn);
  const yaw=a.yaw+h*r.turn;
  const push=bend.forward-(3+1.6*abs(along)/L)*along;
  const lateral=bend.side-12*across;
  const weight=9.81*(1-wet*1025/a.densityKgM3);
  // Drag across the broad side grows with speed and projected area
  // per unit mass. A passive fish settles by weight and displaced volume.
  const drag=2+.55*abs(v)/a.height;
  const lift=(.225*effort-drag*v)/(1+h*wet*drag);
  fluidImpulse(a,mass,cell,h*wet*(push*c-lateral*s),h*wet*lift,h*wet*(push*s+lateral*c),12*h*wet);
  a.vy-=h*weight;
  const x=a.x+h*a.vx,z=a.z+h*a.vz,y=a.y+h*a.vy;
  const bed=pass.floor(x,z);
  const below=max(y-seat,bed);
  // Test both extremities of the curved body against the shelf and
  // the moving valve.
  const oldYaw=a.yaw;
  a.yaw=yaw;
  const nose=gobyPoint(a,.43),end=gobyPoint(a,-.46);
  const free=bed<=a.y+.045*L&&pass.column(x,z,below,false)&&[nose,end].every(p=>{
   const px=p.x+x-a.x,pz=p.z+z-a.z;
   return pass.floor(px,pz)<below+.10*L&&pass.column(px,pz,below,false);
  });
  if(free){a.x=x;a.z=z;a.bed=bed;}
  else{a.yaw=oldYaw;a.vx=a.vz=r.turn=0;a.coverGoal=null;a.bed=pass.floor(a.x,a.z);}
  a.y=y;
  if(y<=a.bed+seat){
   const friction=min(1,max(0,-a.vy)*.72/(hypot(a.vx,a.vz)||1));
   a.vx*=1-friction;a.vz*=1-friction;
   a.y=a.bed+seat;a.vy=max(0,a.vy);
  }
 }
 a.falling=a.y-a.bed>seat+.18*L;
 return !a.falling&&a.y-a.bed<=seat+.05*L;
}

export function holdGoby(a,dt,burst,flow,surface){
 const dx=a.vx-(flow?.x??0),dz=a.vz-(flow?.z??0);
 const c=cos(a.yaw),s=sin(a.yaw),n=Math.ceil(120*dt);
 for(let i=0;i<n;i++)tail(a,dt/n,burst,dx*c+dz*s,dz*c-dx*s,Number(a.y<surface));
}

export function moveResident(a,dt,ctx,level,shells,cuts,covers){
 const {land}=ctx,L=a.len,frame=a.swim?null:reefFrame(a),reach=frame?.reach??.17*L;
 const {near,pass,footingSurface}=reefPassage(a,land,level,shells,cuts,reach,covers);
 const end=ctx.time??(a.clock??0)+dt;
 a.clock=end;
 const grounded=()=>!a.carried&&a.y-a.bed-.52*a.height<=reach;
 const roof=()=>grounded()&&near.length&&pass.fit(a.x,a.z,true)&&pass.gap<=2*L;
 if(a.carried)a.alarm=1;
 else{
  a.alarm*=exp(-dt*1.5);
  if(ctx.nearList)watchNeighbors(a,a,ctx);
  if(ctx.stimuli?.player)a.alarm=max(a.alarm,perceivePlayer(a,ctx.stimuli,level));
 }
 if(!near.length||roof()||!grounded())a.coverGoal=null;
 else if(a.nextProbe==null||end>=a.nextProbe||a.coverGoal&&!near.some(o=>o.id===a.coverGoal.id)){
  a.coverGoal=shelter(a,pass,near,covers);
  a.nextProbe=end+(a.coverGoal ? .43 : 1.2);
 }
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 const goal=a.coverGoal,fear=a.alarm>.1,escape=fear&&!roof();
 const away=a.attention?.kind==='player'?atan2(a.z-a.attention.z,a.x-a.attention.x):a.yaw+(a.swim?0:PI);
 const heading=goal?atan2(goal.z-a.z,goal.x-a.x):escape?away:a.yaw;
 if(goal&&!fear)notice(a,goal.id,'cover',goal.x,goal.y,goal.z,.62,end,.35);
 const drive=escape?1:goal?min(.86,3*hypot(goal.x-a.x,goal.z-a.z)/L):0;
 let attached;
 if(a.swim)attached=swim(a,dt,{...ctx,time:end},pass,level,flow,heading,drive);
 else{
  const blockedStep=near.length&&grounded()&&pass.fit(a.x,a.z)?(x,z)=>!pass.fit(x,z):null;
  const facing=goal?heading+PI*.55:escape?heading+PI:a.yaw;
  stepStride(a,dt,{...ctx,time:end,footingSurface,blockedStep,seaLevel:level,flow},
   {heading,speed:2.2*L*power(a)*drive,facing,escaping:escape},frame);
  a.falling=!grounded();
  attached=a.stride.contacts>=2;
 }
 exert(a,.36*drive*drive,dt);
 a.bedY=a.bed;
 const cover=grounded()&&near.length&&pass.fit(a.x,a.z,true);
 a.refuge=cover&&pass.gap<=2*L?{key:cover.key,kind:cover.kind,gap:pass.gap}:null;
 const reachFood=attached&&a.feeding>0&&!a.carried&&!fear;
 const target=reachFood?.63+.36*sin(a.phase+end*5):0;
 a.probe=(a.probe??0)+(target-(a.probe??0))*-Math.expm1(-dt*14);
 if(!attached)return false;
 const touches=offset=>{
  const tip=mouthPoint(a,offset),d=tip.y-pass.floor(tip.x,tip.z);
  return d>-.04*L&&d<(a.swim?.098:.19)*L&&tip.y<level;
 };
 if(a.swim)return touches(0);
 // Split one intake budget across the scoops actually touching the bed.
 const {shields}=reefTraits(a);
 if(shields.length===1)return touches(shields[0]);
 let fraction=0;
 for(const offset of shields)if(touches(offset))fraction+=1/shields.length;
 return fraction;
}
