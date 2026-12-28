import {advanceGaze,notice,surfaceThreat} from './animal-attention.js';
import {exert,advanceAlarm,power} from './wildlife-defence.js';
import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {floatingCover,gripPoint,nearestStem,parcelVelocity} from './raft-habitat.js';
import {feedingSite} from './raft-feeding.js';

const {cos,sin,hypot,atan2}=Math;
const limit=(x,r=1)=>Math.max(-r,Math.min(r,x));
const angle=x=>atan2(sin(x),cos(x));
const levelAt=(ctx,x,z)=>ctx.sea?.height?.(x,z)??ctx.seaLevel;

// A swimming pose is relative to the free surface at the last decision.
// The wave continues to move between decisions. Resolve that same pose in
// the current water frame for observation and picking as well as physics.
function heavedHeight(a,level,bed){
 if(a.level==null||a.carried||a.y>a.level+.47*a.height||a.level<=bed)return a.y;
 return Math.max(bed+.5*a.height,a.y+(level-a.level));
}

export function wavePose(a,sea){
 if(!sea||a.carried||a.level==null)return a;
 const level=sea.height?.(a.x,a.z)??sea.seaLevel;
 if(level==null||level===a.level)return a;
 return {...a,y:heavedHeight(a,level,a.bedY),level};
}

// Local joints are in metres. The legs can keep moving while a hand is
// carrying the shell without any changes to their world-space supports.
export function localFrame(a){
 const c=cos(a.yaw),s=sin(a.yaw);
 return ([u,h,v])=>[a.x+c*u-s*v,a.y+h,a.z+s*u+c*v];
}

export function startMotor(a){
 const m=a.motor={beat:a.phase,stroke:0,turn:0,rate:0,drive:0,load:0};
 if(a.paddles){
  m.legs=[];
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const hip=[(.13-.14*i)*a.width,0,side*.29*a.width];
   m.legs.push({side,i,hip,toe:[...hip],knee:[...hip]});
  }
  plantFeet(a,0,null,null,null,true);
 }else{
  m.tail=Array.from({length:3},()=>({bend:0,speed:0}));
 }
}

// A knee lies on the intersection circle of the two limb spheres. Bias it
// upwards while retaining the prescribed lengths even on a tilted stem.
function bend(leg,toe,L){
 const [x,y,z]=leg.hip;
 let u=toe[0]-x,h=toe[1]-y,v=toe[2]-z;
 const d=hypot(u,h,v)||1e-9;
 u/=d;h/=d;v/=d;
 const r=Math.min(2*L,d),w=Math.sqrt(Math.max(0,L*L-r*r*.25));
 const planar=hypot(u,v)||1e-9;
 leg.toe=[x+r*u,y+r*h,z+r*v];
 leg.knee=[x+r*u*.5-w*u*h/planar,y+r*h*.5+w*planar,z+r*v*.5-w*v*h/planar];
}

export function plantFeet(a,dt,sites,sea,bed,first=false){
 const m=a.motor,W=a.width,c=cos(a.yaw),s=sin(a.yaw),world=localFrame(a);
 let load=0,x=0,z=0,y=0;
 for(const leg of m.legs){
  const {i,side,hip}=leg;
  const phase=m.beat+i*2.1+side*1.57;
  const want=[(.35-.33*i)*W, -.32*W,side*(.76+.08*sin(phase))*W];
  const [u,v,w]=world(want);
  const feetAir=bed==null||a.y-bed>W;
  const last=leg.grip;
  let hold;
  if(!a.carried&&!a.releaseAlarm&&sites){
   const branch=last&&sites.find(p=>p.seed===last.seed);
   if(branch)hold=gripPoint(branch,last.index,last.t,sea);
   else if(last?.ground&&!feetAir)hold=last;
   if(!hold&&sin(phase)>-.6){
    let gap=.54*W;
    for(const p of sites){
     if(Math.abs(a.x-p.x)>p.r*1.45||Math.abs(a.z-p.z)>p.r*1.45||Math.abs(a.y-p.y)>W+p.h*2)continue;
     const q=nearestStem(p,{x:u,y:v,z:w},sea);
     const d=hypot(u-q.x,v-q.y,w-q.z);
     if(d<gap){hold=q;gap=d;}
    }
    if(!hold&&!feetAir&&Math.abs(v-bed)<.2*W)hold={x:u,y:bed,z:w,ground:true};
   }
  }
  if(hold){
   const dx=hold.x-a.x,dz=hold.z-a.z;
   const toe=[dx*c+dz*s,hold.y-a.y,dz*c-dx*s];
   // Unhook on extension, on slip or during the recovery stroke.
   const reach=hypot(toe[0]-hip[0],toe[1],toe[2]-hip[2]);
   if(reach<=.84*W&&sin(phase)>-.89){
    leg.grip=hold;
    bend(leg,toe,.42*W);
    // A flexed leg pulls its normal resting footprint towards the
    // planted toe. Deflection is bounded by the reach of the leg.
    x+=hold.x-u;y+=hold.y-v;z+=hold.z-w;load++;
    continue;
   }
  }
  leg.grip=null;
  want[1]+=.15*W*(1-sin(phase));
  const gain=first?1:-Math.expm1(-dt*28);
  bend(leg,want.map((q,j)=>leg.toe[j]+gain*(q-leg.toe[j])),.42*W);
 }
 m.load=load;
 return load?{x:x/load,y:y/load,z:z/load}:null;
}

// A damped chain behind the rigid skull. The water resists lateral motion.
// The paired undulating median fins can reverse without turning the trunk.
function fins(a,dt,flow,effort){
 const m=a.motor;
 const slip=((a.vz-flow.z)*cos(a.yaw)-(a.vx-flow.x)*sin(a.yaw))/a.len;
 let prior=m.rate;
 for(let i=0;i<m.tail.length;i++){
  const link=m.tail[i],target=.31*effort*sin(m.beat-.88*i)+.08*limit(slip);
  const torque=380*(target-link.bend)-24*link.speed-4*prior;
  link.speed+=dt*torque;
  const next=link.bend+dt*link.speed;
  link.bend=limit(next,.54);
  if(link.bend!==next)link.speed=0;
  prior=link.speed;
 }
}

// Endpoints in body lengths, shared by contact and drawing. The final
// endpoint is the middle ray of the tail fin.
export function tailShape(m){
 const points=[[-.164,0,0]];
 let b=0;
 for(const link of m.tail){
  const [x,,z]=points.at(-1);
  b+=link.bend;
  points.push([x-.057*cos(b),0,z-.057*sin(b)]);
 }
 const [x,,z]=points.at(-1);
 return {points,x,z,b};
}

// Inelastic stop against rigid bodies or bank grains. Only evaluate a
// sweep near solids. Contact can stall a reverse stroke or a turn.
function tips(a,x,y,z){
 const {points,b,x:u,z:v}=tailShape(a.motor);
 points.push([u-.16*cos(b),0,v-.16*sin(b)]);
 const c=a.len*cos(a.yaw),s=a.len*sin(a.yaw);
 return points.map(([u,,v])=>[x+c*u-s*v,y,z+s*u+c*v]);
}

function steer(a,dt,ctx,near,flow){
 const W=a.width,L=a.len,crab=a.paddles,m=a.motor;
 const alarm=a.releaseAlarm;
 const support=near?.site;
 const threat=surfaceThreat(a,a,ctx);
 const fright=alarm?.risk??threat?.threat??0;
 const escaping=fright>.24;
 const bite=!escaping&&feedingSite(a,support,ctx,flow,dt);
 let x=0,y=0,z=0;
 if(support){
  if(bite?.seek){
   x=bite.x;y=bite.y;z=bite.z;
   const target=bite.target;
   notice(a,support.seed,'food',target.x,target.y,target.z,1.1,ctx.time,.35);
  }else if(crab){
   // Seek the closest load-bearing branch, then walk toward its denser
   // forks. Re-evaluate it when another frond offers the better refuge.
   const twig=nearestStem(support,a,ctx.sea);
   x=twig.x;y=twig.y+.31*W;z=twig.z;
  }else{
   const r=support.r*(.46+.25*cos(.73*ctx.time+a.phase));
   const b=a.phase+.64*ctx.time;
   x=support.x+r*cos(b);z=support.z+r*sin(b);
   y=support.y-support.h-L*(1.33+.53*sin(b)+.41*(1-near.score));
  }
  if(!bite?.seek)notice(a,support.seed,'cover',x,y,z,.4+.56*near.score,ctx.time,.82);
  x-=a.x;y-=a.y;z-=a.z;
 }else{
  const f=a.attention;
  if(f?.kind==='cover'&&f.until>ctx.time){
   x=f.x-a.x;y=f.y-a.y;z=f.z-a.z;
  }else{
   // Swim across the current while searching for another canopy.
   const b=a.phase+.53*ctx.time;
   x=L*cos(b);z=L*sin(b);y=levelAt(ctx,a.x,a.z)-a.y-(crab?.045:.19);
  }
 }
 if(escaping){
  x=alarm?.x??(a.x-threat.threatX);z=alarm?.z??(a.z-threat.threatZ);
  y=-.53*Math.max(.05,hypot(x,z));
 }
 const drive=power(a),fast=escaping?drive:1;
 // Fast muscle fatigue and longer-term food reserves have separate clocks.
 const condition=a.nutrition?Math.sqrt(a.nutrition.fill):1;
 const pace=a.pace*fast*condition*(escaping?2.5:support?1:.52);
 const distance=hypot(x,y,z);
 const approach=crab?2*W:(bite?.seek ? .55 : 2.7)*L;
 const thrust=pace/Math.max(escaping ? .001 : approach,distance);
 advanceGaze(a,dt,ctx.time);
 // Legs and paddles work sideways. The carapace can keep facing a
 // threat or a branch while the animal backs away.
 const bearing=atan2(z,x);
 const aim=bite?.seek?bite.angle:crab?bearing+(escaping?Math.PI:0):bearing;
 m.turn=limit(angle(aim-a.yaw),1.45);
 a.state=escaping?'escaping':bite?.seek?'foraging':support?'sheltering':'searching';
 a.stateLabel=escaping?'diving away':bite?.seek?'approaching a submerged twig':!support?'searching in open water':
  crab?(m.load?'holding a stem':'paddling among fronds'):'hovering under floating cover';
 return {x:x*thrust,y:y*thrust,z:z*thrust};
}

function strokeCycle(a,h,flow,effort){
 const m=a.motor;
 m.drive+=(effort-m.drive)*(-Math.expm1(-16*h));
 m.beat+=h*(10+38*m.drive);
 m.stroke=m.drive*sin(m.beat);
 if(a.paddles)m.paddle=cos(m.beat)*m.drive;
 else fins(a,h,flow,m.drive);
}

export function holdSwimmer(a,dt,effort=1){
 const flow={x:a.vx,z:a.vz},steps=Math.max(1,Math.ceil(dt*90));
 a.motor.turn=a.motor.rate=0;
 delete a.level;
 for(let i=0;i<steps;i++){
  strokeCycle(a,dt/steps,flow,effort);
  if(a.paddles)plantFeet(a,dt/steps);
 }
}

export function stepSwimmer(a,dt,ctx){
 if(!(dt>0))return;
 if(a.carried){
  if(!ctx.physics?.sphereGrip)holdSwimmer(a,dt);
  return;
 }
 const m=a.motor,H=a.height,W=a.width,L=a.len;
 const sea=ctx.sea,land=ctx.land,initial=levelAt(ctx,a.x,a.z);
 const bed=a.bedY=floorBelow(land,a.x,a.z,a.y);
 a.y=heavedHeight(a,initial,bed);
 a.level=initial;
 const wet=a.y<initial+.47*H&&initial>bed;
 const flow=wet?parcelVelocity(a,ctx,initial):{x:0,y:0,z:0};
 const near=floatingCover(a,ctx,a.paddles?1.5:2.3,H);
 const goal=steer(a,dt,ctx,near,flow);
 const column=wet?ctx.exchange?.point(a.x,a.y,a.z,initial,bed,flow):null;
 const mass=animalMass(a);
 const steps=Math.ceil(dt*90),h=dt/steps;
 const solids=barriers(land);
 const sweep=m.tail&&solids&&a.x+L>solids.minX&&a.x-L<solids.maxX&&
  a.z+L>solids.minZ&&a.z-L<solids.maxZ;
 const velocity=hypot(goal.x,goal.y,goal.z);
 for(let i=0;i<steps;i++){
  const previousYaw=a.yaw;
  const from=sweep&&tips(a,a.x,a.y,a.z);
  const angles=sweep&&m.tail.map(link=>link.bend);
  strokeCycle(a,h,flow,Math.min(1,velocity/a.pace+.36*Math.abs(m.turn)));
  if(wet||m.load){
   const targetRate=limit(6*m.turn,6);
   const change=targetRate-m.rate;
   m.rate+=change*(-Math.expm1(-12*h));
   const turn=m.rate*h;
   a.yaw+=turn;m.turn-=turn;
  }
  const foot=a.paddles?plantFeet(a,h,near?.sites??[],sea,bed):null;
  if(wet||foot){
   const c=cos(a.yaw),s=sin(a.yaw);
   const swim=wet?(a.paddles?1-m.load/7:1):0;
   // The recovery stroke presents less paddle area. Median fins can
   // supply lateral force, but less than thrust along the body.
   const beat=a.paddles?1+.62*sin(m.beat):1+.26*cos(2*m.beat);
   const across=(goal.z*c-goal.x*s)*(a.paddles?0:.57);
   const gain=-Math.expm1(-h*(a.paddles?24:10));
   const stroke=swim*beat*(a.paddles?.89+.2*Math.abs(m.paddle):1+.12*m.tail[2].speed/16);
   const load=1-swim;
   const dx=stroke*(goal.x+s*across)+load*((foot?.x??0)*16+goal.x*.39);
   const dz=stroke*(goal.z-c*across)+load*((foot?.z??0)*16+goal.z*.39);
   const dy=stroke*goal.y+load*(foot?.y??0)*28;
   // Net stroke and drag act on the same finite column. The thin,
   // compliant stems pass the impulse of a hooked foot into that water.
   const u=column?.u??flow.x,v=column?.v??flow.y,w=column?.w??flow.z;
   fluidImpulse(a,mass,column,gain*(u+dx-a.vx),gain*(v+dy-a.vy),gain*(w+dz-a.vz),gain);
   pressure(column,mass*9.81*h);
  }else a.vy-=9.81*h;
  const x=a.x+h*a.vx,z=a.z+h*a.vz;
  const y=a.y+h*a.vy;
  const to=sweep&&tips(a,x,y,z);
  if(blocked(solids,a.x,a.y,a.z,x,y,z,Math.min(W,H)*.5,true)||
    sweep&&to.some((tip,j)=>blocked(solids,...from[j],...tip,L*(j===to.length-1?.016:.038),true))){
   a.vx=a.vz=a.vy=0;
   if(sweep){
    a.yaw=previousYaw;m.rate=0;
    for(const [j,link] of m.tail.entries()){link.bend=angles[j];link.speed=0;}
   }
  }else{
   a.x=x;a.z=z;a.y=y;
  }
  const bottom=floorBelow(land,a.x,a.z,a.y)+.5*H;
  if(a.y<bottom){a.y=bottom;a.vy=Math.max(0,a.vy);}
  if(wet){
   const top=Math.max(bottom,initial-.44*H);
   if(a.y>top){a.y=top;a.vy=Math.min(a.vy,0);}
  }else if(!foot&&a.y<=bottom){
   a.vx*=Math.exp(-25*h);a.vz*=Math.exp(-25*h);
  }
 }
 if(wet){
  const level=levelAt(ctx,a.x,a.z);
  a.y+=level-initial;a.level=level;
 }
 if(m.load)plantFeet(a,0,near?.sites??[],sea,a.bedY);
 a.speed=hypot(a.vx,a.vz);
 if(a.releaseAlarm)advanceAlarm(a,dt,m.drive);
 else exert(a,.37*m.drive,dt);
 return near?.site;
}
