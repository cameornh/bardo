import {Vector3} from 'three';
import {solveTwoLinkIK} from './coastal-kinematics.js';
import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {power,exert} from './wildlife-defence.js';
import {levelAt} from './swale-surface.js';

const {min,max,cos,sin,atan2,hypot,sqrt,PI}=Math;
const sat=x=>max(0,min(1,x));
const v=p=>new Vector3(p.x,p.y,p.z);
const point=p=>({x:p.x,y:p.y,z:p.z});
export const frogLength=a=>a.len*(a.sizeScale??1);

function axes(o,dir,across,L){
 const normal=across.clone().cross(dir);
 return {dir,normal,across,at:(f,h=0,z=0)=>v(o).addScaledVector(dir,f*L).addScaledVector(normal,h*L).addScaledVector(across,z*L)};
}

function frame(o,yaw,pitch,L){
 const across=new Vector3(-sin(yaw),0,cos(yaw));
 const dir=new Vector3(cos(yaw)*cos(pitch),sin(pitch),sin(yaw)*cos(pitch));
 return axes(o,dir,across,L);
}

export function frogFrame(a){
 const b=a.frog,L=frogLength(a),body=frame(a,a.yaw,b.pitch,L);
 // Turn in the plane of the shoulders, including on a vertical stem.
 const d=body.dir.clone().multiplyScalar(cos(b.turn)).addScaledVector(body.across,sin(b.turn));
 const w=body.across.clone().multiplyScalar(cos(b.turn)).addScaledVector(body.dir,-sin(b.turn));
 const head=axes(body.at(.169,.032),d.multiplyScalar(cos(b.nod)).addScaledVector(body.normal,sin(b.nod)),w,L);
 return {body,head,mouth:head.at(.347,-.027),L};
}

// The same hips, wrists and terminal pads feed rendering and collision.
// Hind knees fold forward with heels behind. Front elbows fold back.
function root(body,s,hind){return body.at(hind?-.257:.139,-.051,s*(hind?.117:.14));}
export function frogPose(a){
 const {body,head,L,mouth}=frogFrame(a),b=a.frog;
 const legs=[];
 for(let i=0;i<4;i++){
  const s=i%2?1:-1,hind=i>=2,foot=b.feet[i];
  const hip=root(body,s,hind),stretch=b.stretch;
  const target=foot?v(foot):body.at(hind?-.48-.48*stretch:.275+.135*stretch,
   -.163-.142*stretch,s*(hind?.235+.11*stretch:.291));
  const pole=body.dir.clone().multiplyScalar(hind?.93:-.84).addScaledVector(body.across,s*.79);
  const ik=solveTwoLinkIK(...hip.toArray(),...target.toArray(),L*(hind?.432:.223),L*(hind?.46:.246),...pole.toArray());
  const joint=new Vector3(ik.kx,ik.ky,ik.kz),pad=new Vector3(ik.fx,ik.fy,ik.fz);
  const palm=pad.clone().lerp(joint,.14);
  legs.push({s,hind,hip,joint,palm,pad,foot});
 }
 return {body,head,L,mouth,legs};
}

export function holdFrog(a,dt,burst=0){
 const b=a.frog;
 b.feet.fill(null);b.push=0;b.grip=null;b.perched=b.swimming=false;
 b.phase+=dt*13;
 b.stretch+=(burst*(.5+.45*sin(b.phase))-b.stretch)*-Math.expm1(-18*dt);
 b.pitch*=Math.exp(-dt*6);
}

// A rooted cylinder can be gripped anywhere along its intact length.
// Measure the cross section at the height of each foot, separately.
function section(stem,y){
 if(!stem||y<stem.a.y||y>stem.b.y||stem.b.y-stem.a.y<.001)return;
 return stem.a.clone().lerp(stem.b,(y-stem.a.y)/(stem.b.y-stem.a.y));
}

export function settleGrip(a,stem,y,yaw){
 const L=frogLength(a),p=section(stem,y);
 if(!p)return false;
 const r=stem.radius+.192*L;
 a.yaw=yaw;
 a.x=p.x-r*cos(yaw);a.z=p.z-r*sin(yaw);a.y=y;
 a.frog.pitch=PI/2-atan2((stem.b.x-stem.a.x)*cos(yaw)+(stem.b.z-stem.a.z)*sin(yaw),stem.b.y-stem.a.y);
 return true;
}

// Resist gravity and separation through real planted contacts only.
// The force budget scales with pad area, the supported weight with volume.
function contacts(a,stem,body,L,ctx,bed,water,dt){
 const b=a.frog,r=stem?.radius;
 let hind=0,pads=0,gripping=0;
 const correction=new Vector3();
 // A fast slide leaves less than a pad width to form contact.
 const canPlant=!b.push&&b.stretch<.32&&a.vy<.28&&a.vy>-(12*L);
 for(let i=0;i<4;i++){
  const s=i%2?1:-1,rear=i>=2,hip=root(body,s,rear);
  const reach=(rear?.88:.457)*L;
  let foot=b.feet[i];
  if(foot){
   const p=foot.stem&&section(stem,foot.y);
   const lost=foot.stem?!p||Math.abs(hypot(p.x-foot.x,p.z-foot.z)-r)>.043*L:
    Math.abs(ctx.land.height(foot.x,foot.z)-foot.y)>.065*L;
   if(lost||hip.distanceTo(foot)>reach)b.feet[i]=foot=null;
  }
  if(!foot&&canPlant){
   const tip=body.at(rear?-.4:.31,-.19,s*.264);
   // While treading water a front foot can reach up to the dry stem.
   if(!rear&&a.y<water&&water-a.y<.2*L)tip.y=water+.023*L;
   const shaft=section(stem,tip.y);
   if(shaft&&tip.y>water&&r>.047*L&&hypot(a.x-shaft.x,a.z-shaft.z)<r+.32*L){
    const side=atan2(a.z-shaft.z,a.x-shaft.x)-s*.79;
    const p=shaft.add(new Vector3(r*cos(side),0,r*sin(side)));
    if(hip.distanceTo(p)<reach)foot={...point(p),stem:true,side,radius:r};
   }
   if(!foot&&a.y-bed<.34*L){
    tip.y=ctx.land.height(tip.x,tip.z);
    if(hip.distanceTo(tip)<reach&&tip.y<=a.y+.07*L)foot={...point(tip),stem:false};
   }
   b.feet[i]=foot;
  }
  if(!foot)continue;
  pads++;if(rear)hind++;
  if(foot.stem){
   gripping++;
   const rest=body.at(rear?-.4:.31,-.19);
   // Include the wrap of the hand around the stalk in the rest length.
   const p=section(stem,foot.y);
   correction.add(v(foot).sub(p).multiplyScalar(1/cos(.79)).add(p).sub(rest));
  }
 }
 const m=animalMass(a);
 const traction=pads*.00041*L*L*1e5*power(a)/m;
 if(gripping&&!b.push){
  const f=correction.multiplyScalar(3900/gripping).addScaledVector(new Vector3(a.vx,a.vy,a.vz),-91);
  f.y+=9.81;
  const limit=traction*gripping/pads;
  f.clampLength(0,limit);
  a.vx+=dt*f.x;a.vy+=dt*f.y;a.vz+=dt*f.z;
 }
 return {hind,pads,gripping,traction};
}

export function stepFrogBody(a,dt,ctx,stem,aim,bed=ctx.land.height(a.x,a.z)){
 const b=a.frog,L=frogLength(a),m=animalMass(a);
 const water=levelAt(ctx,a.x,a.z),wet=sat(.5+(water-a.y)/(.342*L));
 const {body}=frogFrame(a);
 const {hind,pads,gripping,traction}=contacts(a,stem,body,L,ctx,bed,water,dt);
 const {dx,dz,drive,loft}=aim;
 const d=hypot(dx,dz),u=d?dx/d:0,w=d?dz/d:0;
 const delta=d?atan2(dz,dx)-a.yaw:0;
 const turn=atan2(sin(delta),cos(delta));
 const planted=pads&&!gripping,waterborne=wet>.4;
 const effort=power(a)*drive;
 const spin=(planted||waterborne)&&!b.push?max(-8,min(8,turn*11)):0;
 b.spin+=(spin-b.spin)*-Math.expm1(-dt*24);
 a.yaw+=b.spin*dt;
 const pitch=gripping?PI/2-atan2((stem.b.x-stem.a.x)*cos(a.yaw)+(stem.b.z-stem.a.z)*sin(a.yaw),stem.b.y-stem.a.y):
  waterborne?.06:!pads?max(-.58,min(.7,.5*a.vy)):.08;
 b.pitch+=(pitch-b.pitch)*-Math.expm1(-dt*(gripping?18:12));
 let yaw=a.gazeYaw||0,nod=(a.gazePitch||0)-b.pitch;
 if(gripping){
  const sight=a.attention&&v(a.attention).sub(a);
  const up=sight?max(.18*L,sight.dot(body.dir)):1;
  yaw=sight?atan2(sight.dot(body.across),up):0;
  nod=sight?atan2(sight.dot(body.normal),up):.36;
 }
 b.turn+=(.38*yaw-b.turn)*-Math.expm1(-dt*12);
 b.nod+=(max(gripping?.09:-.38,min(.36,.57*nod))-b.nod)*-Math.expm1(-dt*13);
 b.recover=max(0,b.recover-dt);
 if(!b.push&&hind&&!b.recover&&effort>.1&&(gripping||Math.abs(turn)<.96)){
  b.push=.046;
  b.recover=.32+.16*effort;
  b.thrust={u,w,loft,effort};
  b.feet[0]=b.feet[1]=null;
 }
 let work=0;
 if(b.push){
  const impulse=min(dt,b.push)*min(traction*hind/max(1,pads),57*hind/2)*b.thrust.effort;
  const q=b.thrust,forward=sqrt(1-q.loft*q.loft);
  a.vx+=impulse*q.u*forward;a.vz+=impulse*q.w*forward;a.vy+=impulse*q.loft;
  b.push=max(0,b.push-dt);
  b.stretch=min(1,b.stretch+dt*22);work=q.effort;
  if(!hind||!b.push){b.feet.fill(null);b.push=0;}
 }else if(!gripping&&pads){
  const drag=min(1,dt*traction/max(.08,hypot(a.vx,a.vz)));
  a.vx*=1-drag;a.vz*=1-drag;
 }
 a.vy-=9.81*dt;
 if(wet>0&&water>bed){
  const flow=ctx.sea?.flow?.(a.x,a.z);
  const c=ctx.exchange?.at(a.x,a.z,water,bed,flow);
  const lift=wet*9.81*dt*1000/a.densityKgM3;
  a.vy+=lift;pressure(c,m*lift);
  const drag=-Math.expm1(-dt*wet*21);
  fluidImpulse(a,m,c,((c?.u??flow?.x??0)-a.vx)*drag,((c?.v??flow?.y??0)-a.vy)*drag,((c?.w??flow?.z??0)-a.vz)*drag,drag);
  if(dt>0&&!pads&&!b.push&&effort>0){
   // A broad foot presses backward on extension and folds on recovery.
   const prev=b.stretch;
   b.phase+=dt*21*effort;
   b.stretch+=(.5-.5*cos(b.phase)-prev)*-Math.expm1(-dt*41);
   const speed=.48*L*(b.stretch-prev)/dt;
   const force=1000*.063*L*L*speed*Math.abs(speed)*(speed>0?1:.12);
   const dv=wet*force*dt/m;
   fluidImpulse(a,m,c,dv*cos(a.yaw),dv*.12,dv*sin(a.yaw));
   work=effort;
  }
 }
 if(!b.push&&!work)b.stretch*=Math.exp(-dt*11);
 a.x+=a.vx*dt;a.y+=a.vy*dt;a.z+=a.vz*dt;
 a.bed=a.vx*dt===0&&a.vz*dt===0?bed:ctx.land.height(a.x,a.z);
 const floor=a.bed+L*(.185+.22*Math.abs(sin(b.pitch)));
 if(a.y<floor){a.y=floor;a.vy=max(0,a.vy);}
 b.perched=gripping>0;b.swimming=waterborne&&!pads;
 a.airborne=!pads&&!waterborne;
 if(!a.releaseAlarm)exert(a,work,dt);
 return work;
}
