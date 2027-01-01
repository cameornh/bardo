import {billResistance,fisherForms} from './fishing-bill.js';
import {trailingChain,resizeChain,advanceChain} from './passive-chain.js';
import {contactForces,solveLimb} from './ground-stride.js';
import {contactSpace,footing,reaction,resolveTrunk} from './animal-support.js';
import {localWater,floatingCenter} from './limb-water.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {billLandmarks} from './beach-birds.js';
import {birdAnatomy,liveBirdForms} from './shorebird-form.js';
import {hits} from './wildlife-barriers.js';

const {min,max,sin,cos,hypot,atan2,exp,abs,sqrt}=Math;
const turn=t=>atan2(sin(t),cos(t));
const bound=(x,r)=>min(r,max(-r,x));
// Reference length (m), mass (kg), fraction of length squared swept
// by one extended foot. A growing animal has the same bulk density.
const build={
 redhead:[.486,1.04,.034],
 'lesser-scaup':[.433,.79,.034],
 'blue-winged-teal':[.39,.365,.016],
 'yellow-rumped-warbler':[.141,.013,.0006],
 'northern-mockingbird':[.242,.048,.0008],
 'american-oystercatcher':[.43,.55,.002],
 'snowy-plover':[.158,.041,.00145],
 'wilsons-plover':[.18,.063,.0015],
 'great-blue-heron':[1.16,2.45,.0021],
 'snowy-egret':[.61,.37,.002],
 'semipalmated-plover':[.176,.047,.00165],
 'ruddy-turnstone':[.225,.112,.0017],
 willet:[.36,.215,.0017],
 'sanderling':[.19,.060,.0015],
 'least-tern':[.22,.045,.006],
 'black-skimmer':[.45,.315,.008],
 'royal-tern':[.46,.41,.008],
 'laughing-gull':[.39,.29,.009]
};

function frameOf(a){
 const scale=a.sizeScale??1,{l:L,h:H}=dimensions(a);
 const rig=a.bipedRig,R=rig.legH*scale;
 const [adult,kg,web]=build[a.speciesId];
 const p=birdAnatomy(a.speciesId,a.plumageAge,a.natalSite?.plan?.flight??a.natalSite?.plan?.young);
 const base=R+.38*H;
 // The supporting leg needs enough slack for the other foot to clear
 // its toes and swing forward. Project its extension limit onto the bed.
 const toes=(p.toe??0)*L,b=rig.legs[0];
 const reach=.99*(b.L1+b.L2)*scale;
 const travel=max(.1*R,sqrt(max(0,reach**2-(base-.35*H-.006*L)**2))-abs(b.hipFwd*scale));
 const stanceTravel=travel<.79*R?travel:0;
 const span=(a.wingSpan??2*a.len)*scale;
 const area=1.55*L*p.chord*span;
 // Scale the muscle cycle to adult wing loading, even in a chick with
 // tiny developing wings. Short wings cannot compensate with infinite rpm.
 const adultSpan=span*adult/L;
 const matureSpan=a.plumageAge==null?adultSpan:2.32*adult;
 const loading=9.81*kg/(1.55*adult*p.chord*matureSpan);
 const hz=1.45*sqrt(2*loading)/(Math.PI*.64*.84*matureSpan);
 return {length:L,tail:(p.freeTail??0)*L,leg:R,kg:kg*(L/adult)**3,span,area,feather:p.wing,hz,base,
  feet:rig.legs.map(b=>({pair:b.side,side:b.side,f:0,z:b.hipSide*scale,hip:b.hipFwd*scale,
   up:-.35*H,hipZ:b.hipSide*scale,l1:b.L1*scale,l2:b.L2*scale,pole:-1})),
  reach:R*.91,stride:stanceTravel?.89*travel:.79*R,stanceTravel,legExposed:R>H,
  clearance:max(.28*R,1.13*toes),stepTime:(.145+.56*toes/L)*sqrt(L),sole:.006*L,
  contactTolerance:R*.20,variableCadence:true,maxTurn:7,inertia:.038*L*L,
  webArea:web*L*L,planArea:.105*L*L,frontalArea:.048*L*L,depth:.29*L,density:p.immersedDensity??370};
}

function joints(a,s,frame){
 const rig=a.bipedRig,ik={};
 rig.supportCount=0;
 for(let i=0;i<2;i++){
  const f=s.feet[i],b=rig.legs[i];
  solveLimb(a,s,f,frame.feet[i],ik);
  b.hipX=f.hx;b.hipY=f.hy;b.hipZ=f.hz;
  b.kneeX=f.kx;b.kneeY=f.ky;b.kneeZ=f.kz;
  b.footX=f.x;b.footY=f.y;b.footZ=f.z;
  b.inSwing=!f.plant;b.footYaw=f.yaw;
  if(f.plant&&f.load>0)rig.supportCount++;
 }
}

// Long rectrices are a light flexible fan. Its centre line carries
// the feather mass. The root moves with the rump, leaving the tip free.
export function tailSocket(a,L){
 const x=-cos(a.yaw),z=-sin(a.yaw),slope=liveBirdForms[a.speciesId]?.tailSlope??(.43-.33*a.bipedRig.spread);
 const root={x:a.x+.20*L*x,y:a.y+.045*L,z:a.z+.20*L*z};
 return {root,dir:{x:x*cos(slope),y:sin(slope),z:z*cos(slope)}};
}
const fan={bend:.082,stiffness:128,drag:4,friction:14};
const fanMass=.024;
function trail(a,s,frame,space,h){
 const {root,dir}=tailSocket(a,frame.length);
 const impulse=advanceChain(s.tail,space,root,dir,h,s,fan,space.water);
 a.x+=impulse.bx;a.y+=impulse.by;a.z+=impulse.bz;
 a.vx+=impulse.x/s.mass;a.vy+=impulse.y/s.mass;a.vz+=impulse.z/s.mass;
 s.rate+=((root.x-a.x)*impulse.z-(root.z-a.z)*impulse.x+impulse.moment)/(s.mass*frame.inertia);
}
export function initBird(a,frame=frameOf(a)){
 const rig=a.bipedRig;
 a.vx??=0;a.vy??=0;a.vz??=0;a.yaw??=0;
 a.densityKgM3=frame.kg/animalMass({...a,densityKgM3:1});
 rig.spread=a.airborne?1:0;
 const {x,y,z,yaw}=a;
 const feet=frame.feet.map((b,i)=>({
  x:x-sin(yaw)*b.z,z:z+cos(yaw)*b.z,
  y:(a.airborne?y-frame.base:rig.legs[i].footY-.004)+frame.sole,
  plant:!a.airborne,swing:0,load:0,slip:0,yaw
 }));
 const s=rig.motion={x,y,z,feet,tuck:a.tucked?1:0,pair:1,mass:animalMass(a),rate:0,contacts:0,beat:a.phase??0,stroke:0,effort:0};
 if(frame.tail){
  const {root,dir}=tailSocket(a,frame.length);
  s.tail=trailingChain(root,dir,frame.tail,.023*frame.length,s.mass*fanMass,4);
  s.mass*=1-fanMass;
 }
 joints(a,s,frame);
 return s;
}

export function floatBird(a,surface){
 const frame=frameOf(a);
 a.y=floatingCenter(surface,frame);
 const s=initBird(a,frame);
 for(const foot of s.feet){
  foot.y=a.y-.103*frame.length;
  foot.plant=false;
 }
 joints(a,s,frame);
}

const bodyKeys=['x','y','z','yaw','vx','vy','vz','airborne','headYaw','pitch','roll','bedY','bed','speed'];
const poseKeys=['x','y','z','yaw','pitch','roll','headYaw','gazePitch','gazeYaw','gazeWeight','phase','strikeY'];
const limbKeys=['hipX','hipY','hipZ','kneeX','kneeY','kneeZ','footX','footY','footZ','footYaw'];
const rigKeys=['gape','wingFlap','wingOuterFlap','spread','neckPitch'];
function copy(out,a,keys){for(const k of keys)out[k]=a[k];return out;}

// Behaviour predicts a desired step, including turns, takeoff and
// landing. Preserve the physical state while it decides. No predicted
// position, velocity or instantaneous heading survives the actuator pass.
export function beginBird(a){
 const rig=a.bipedRig,s=rig.motion??initBird(a);
 const p=s.previous??={legs:[{},{}]};
 if(s.tail)p.tail=s.tail.nodes.map(({x,y,z})=>({x,y,z}));
 copy(p,a,poseKeys);copy(p,rig,rigKeys);
 for(let i=0;i<2;i++)copy(p.legs[i],rig.legs[i],limbKeys);
 rig.intent=copy({},a,bodyKeys);
}

export function finishBird(a,dt,ctx){
 const rig=a.bipedRig,p=rig.intent;
 const fly=!!(p.flight??a.airborne);
 const speed=hypot(a.vx||0,a.vz||0)*(a.vx*cos(a.yaw)+a.vz*sin(a.yaw)<0?-1:1);
 const order={heading:a.yaw,speed,flight:fly,probing:p.probing,headYaw:a.headYaw??0,
  pitch:a.pitch??0,roll:a.roll??0,vx:a.vx||0,vz:a.vz||0,vy:bound((a.y-p.y)/max(.001,dt),3.5)};
 copy(a,p,bodyKeys);
 rig.intent=null;
 if(p.order)Object.assign(order,p.order);
 if(p.quarry&&!order.flight&&!a.releaseAlarm){
  const dx=p.quarry.x-a.x,dz=p.quarry.z-a.z;
  const {tip}=billLandmarks(a,.78);
  const gap=hypot(dx,dz)-hypot(tip.x-a.x,tip.z-a.z);
  order.heading=atan2(dz,dx);
  order.headYaw=0;
  order.speed=bound(gap*6,p.order?.strideLimit??1.7*a.len);
  order.probing=abs(gap)<a.len*.22&&abs(turn(order.heading-a.yaw))<.39;
 }
 stepBird(a,dt,ctx,order);
}

export function sampleBird(a,lag){
 const rig=a.bipedRig,p=rig.motion?.previous;
 if(!p||!lag||a.carried)return a;
 function mix(b,old,keys){
  const v={...b};
  for(const k of keys)if(Number.isFinite(old[k])&&Number.isFinite(b[k])){
   const d=old[k]-b[k];
   v[k]+=min(1,lag)*(k==='yaw'||k==='footYaw'?turn(d):d);
  }
  return v;
 }
 const v=mix(a,p,poseKeys);
 v.bipedRig=mix(rig,p,rigKeys);
 if(p.tail)v.bipedRig.motion={...rig.motion,tail:{nodes:rig.motion.tail.nodes.map((q,i)=>mix(q,p.tail[i],['x','y','z']))}};
 v.bipedRig.legs=rig.legs.map((b,i)=>mix(b,p.legs[i],limbKeys));
 return v;
}

// Quasi-steady force envelope at the second moment of wing area.
// Frequency and stroke amplitude set RMS airspeed. Incidence and bank
// steer within that envelope. The air column is the external reservoir.
function wingStroke(a,frame,ctx,order,space,h,held){
 const rig=a.bipedRig,s=rig.motion,L=frame.length;
 const fly=order.flight&&!a.downy;
 const climb=fly?order.vy??0:-1.25;
 const altitude=a.y-a.bed-frame.base;
 const flare=!held&&!fly&&altitude>.24*frame.leg&&!s.immersion;
 const target=fly||flare?1:a.wingPractice||0;
 const dx=(order.vx??order.speed*cos(order.heading))-a.vx,dz=(order.vz??order.speed*sin(order.heading))-a.vz;
 const error=turn(order.heading-a.yaw);
 const vertical=max(0,9.81+6*(climb-a.vy));
 const demand=hypot(vertical,3*dx,3*dz);
 const rho=ctx.airDensity??1.225;
 const windX=ctx.windX??0,windZ=ctx.windZ??0;
 const vx=a.vx-windX,vz=a.vz-windZ;
 const advance=max(0,vx*cos(a.yaw)+vz*sin(a.yaw));
 const maxSpan=.5*frame.span,omega=2*Math.PI*frame.hz;
 const sweep=omega*maxSpan*.64*.84;
 const coeff=.5*rho*frame.area*1.65*frame.feather/s.mass;
 const needed=sqrt(max(0,1.18*demand/max(.001,coeff)-advance*advance)*2)/sweep;
 const power=target*(held?1:min(1,needed));
 let clearance=1;
 if(target||rig.spread>.01){
  for(const b of space.parts)for(const side of [-1,1]){
   const x=-side*sin(a.yaw)*maxSpan,z=side*cos(a.yaw)*maxSpan;
   if(hits(b,a.x,a.y+.04*L,a.z,x,.56*maxSpan,z,.025*L,true)||
      hits(b,a.x,a.y+.04*L,a.z,x,0,z,.025*L,true))clearance=0;
  }
 }
 rig.spread+=(target*clearance-rig.spread)*(1-exp(-h*17));
 s.effort+=(power-s.effort)*(1-exp(-h*23));
 s.beat=(s.beat+omega*h)%(2*Math.PI);
 rig.wingFlap=.84*s.effort*sin(s.beat);
 // Distal primaries lag the driven shoulder. Limit extension against
 // the substrate, particularly during liftoff and landing.
 const floor=fisherForms[a.speciesId]?max(a.bed,space.water?.surface??-Infinity):a.bed;
 const low=-(a.y-floor+.02*L)/(.81*maxSpan);
 rig.wingFlap=max(rig.wingFlap,low);
 rig.wingOuterFlap=max(low,rig.wingOuterFlap+(1-exp(-h*omega))*(1.12*rig.wingFlap-rig.wingOuterFlap));
 s.lift=0;
 if(held||(!target&&rig.spread<.01))return;
 const velocity2=advance**2+.5*(s.effort*sweep*rig.spread)**2;
 const extent=clearance*rig.spread*(1-(s.immersion||0));
 const budget=coeff*velocity2*extent;
 const k=min(1,budget/max(.001,demand));
 const drag=.5*rho*frame.frontalArea*.29*hypot(vx,vz)*extent/s.mass;
 const traction=min(3*k,budget*.77/(hypot(dx,dz)||1));
 s.lift=vertical*k*s.mass;
 a.vx+=(traction*dx-drag*vx)*h;a.vz+=(traction*dz-drag*vz)*h;
 a.vy+=vertical*k*h;
 // Differential wing loading has a finite moment arm.
 s.rate+=bound((bound(error*6,5)-s.rate)*10,budget*maxSpan*.14/frame.inertia)*h;
}

function foldLegs(a,frame,h,tuck,air){
 const s=a.bipedRig.motion;
 const c=cos(a.yaw),sn=sin(a.yaw),g=1-exp(-h*27);
 let back=-tuck*frame.leg*1.07,drop=frame.base-frame.leg*tuck*.8;
 let x=a.x,y=a.y,z=a.z;
 if(tuck&&frame.legExposed){
  // A long free leg trails progressively as horizontal airspeed
  // builds. Balance drag against weight at the scale of the limb.
  const speed=max(0,(a.vx-(air.windX??0))*c+(a.vz-(air.windZ??0))*sn);
  const sweep=atan2(speed*speed,9.81*frame.leg);
  back=-sin(sweep)*frame.leg;
  drop=frame.base-frame.leg*(1-cos(sweep));
  // Relax in the hip frame so translational speed cannot pull the
  // ankle past full extension on a steady glide.
  x+=a.vx*h/g;y+=a.vy*h/g;z+=a.vz*h/g;
 }
 for(let i=0;i<2;i++){
  const f=s.feet[i],b=frame.feet[i];
  f.x+=g*(x+c*back-sn*b.z-f.x);f.z+=g*(z+sn*back+c*b.z-f.z);
  f.y+=g*(y-drop-f.y);
  f.yaw+=g*turn(a.yaw-f.yaw);
  f.anchor=null;f.plant=false;f.load=f.swing=0;
 }
 s.contacts=0;
}

export function holdBird(a,dt){
 const frame=frameOf(a),s=a.bipedRig.motion;
 for(const f of s.feet){f.x+=a.x-s.x;f.y+=a.y-s.y;f.z+=a.z-s.z;}
 if(s.tail)for(const q of s.tail.nodes){q.x+=a.x-s.x;q.y+=a.y-s.y;q.z+=a.z-s.z;}
 s.previous=null;s.x=a.x;s.y=a.y;s.z=a.z;s.rate=0;
 a.bed=a.y-frame.length;
 foldLegs(a,frame,dt,0);
 wingStroke(a,frame,{}, {heading:a.yaw,speed:0,flight:true},{parts:[]},dt,true);
 joints(a,s,frame);
}

export function stepBird(a,dt,ctx,order){
 const frame=frameOf(a),rig=a.bipedRig,s=rig.motion??initBird(a,frame);
 if(!(dt>0))return;
 if(a.carried)return holdBird(a,dt);
 s.mass=animalMass(a);
 if(s.tail){
  resizeChain(s.tail,frame.tail,.023*frame.length,s.mass*fanMass);
  s.mass*=1-fanMass;
 }
 s.tuck+=((a.tucked?1:0)-s.tuck)*(1-exp(-dt*9));
 frame.base-=.71*frame.leg*s.tuck;
 const space=contactSpace(ctx,a,.55*frame.span+dt*hypot(a.vx,a.vz));
 const perch=ctx.footingSurface??a.perch?.read?.();
 if(typeof perch?.height==='function')space.perch=perch;
 a.bed=footing(space,a.x,a.z,a.y+frame.leg*.2).y;
 space.water=localWater(ctx,a,frame);
 if(s.tail)for(const q of s.tail.nodes){
  const floor=footing(space,q.x,q.z,q.y+.25*q.r);
  q.ground=floor.y;q.support=floor.part?.handle??null;
 }
 const steps=max(1,Math.ceil(dt*(s.tail?120:72))),h=dt/steps;
 const ik={};
 for(let j=1;j<=steps;j++){
  const high=a.y-a.bed-frame.base>frame.reach;
  if(high&&(!space.water||space.water.surface<a.y-.5*frame.depth)){
   s.immersion=s.paddling=0;
   foldLegs(a,frame,h,order.flight?1:0,ctx);
   a.vy-=9.81*h;
  }else contactForces(a,s,frame,space,order,h,dt,j/steps);
  if(order.flight||high||rig.spread>.001||a.wingPractice>0)
   wingStroke(a,frame,ctx,order,space,h,false);
  s.rate*=exp(-h*(s.contacts?3.2:.55));
  a.yaw=turn(a.yaw+s.rate*h);
  a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;
  if(s.tail)trail(a,s,frame,space,h);
  const r=.44*frame.depth;
  resolveTrunk(space,a,r,s.mass);
  const ground=footing(space,a.x,a.z,a.y+r);
  a.bed=ground.y;
  // A compliant bent stance can compress under landing loads.
  const floor=a.bed+frame.base-.23*frame.leg;
  if(a.y<floor){
   reaction(space,ground.part,a,0,s.mass*min(0,a.vy),0);
   a.y=floor;a.vy=max(0,a.vy);
  }
  for(let i=0;i<2;i++)solveLimb(a,s,s.feet[i],frame.feet[i],ik);
 }
 const g=1-exp(-dt*11);
 rig.neckPitch+=g*((order.neckPitch??(order.probing?.78:0))-rig.neckPitch);
 if(fisherForms[a.speciesId]){
  const gape=rig.gape??0;
  rig.gape=gape+((order.gape??0)-gape)*(-Math.expm1(-dt*32));
  if(rig.neckPitch>.01)billResistance(a,ctx,dt);
 }
 a.headYaw=(a.headYaw||0)+g*turn((order.headYaw||0)-(a.headYaw||0));
 a.pitch=(a.pitch||0)+g*((order.pitch||0)-(a.pitch||0));
 a.roll=(a.roll||0)+g*((order.roll||0)-(a.roll||0));
 a.airborne=!s.immersion&&(a.y-a.bed-frame.base>.16*frame.leg||order.flight&&s.lift>s.mass*9.81);
 a.bedY=a.bed;a.speed=hypot(a.vx,a.vz);
 a.yawRate=a.smoothYawRate=s.rate;
 s.x=a.x;s.y=a.y;s.z=a.z;
 joints(a,s,frame);
 space.finish();
}

// A rejected step changes the body position but leaves loaded feet on
// their contacts. Re-solve both knees from the corrected hip positions.
export function rebaseBird(a){
 const s=a.bipedRig.motion;
 if(s.tail)for(const q of s.tail.nodes){q.x+=a.x-s.x;q.y+=a.y-s.y;q.z+=a.z-s.z;}
 for(const f of s.feet)if(!f.plant){
  f.x+=a.x-s.x;f.y+=a.y-s.y;f.z+=a.z-s.z;f.swing=0;
 }
 s.x=a.x;s.y=a.y;s.z=a.z;
 joints(a,s,frameOf(a));
}
