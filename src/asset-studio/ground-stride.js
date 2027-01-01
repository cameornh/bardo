import {urchinFrame} from './urchin-frame.js';
import {grazerFrame,graspStrip} from './meadow-frame.js';
import {bankFrame} from './bank-form.js';
import {reefFrame} from './reef-frame.js';
import {raccoonFrame} from './raccoon-form.js';
import {springtailFrame,beetleFrame,hopperFrame,isopodFrame,earwigFrame,roveFrame,amphipodFrame,mudFrame} from './hopper-frame.js';
import {clubFrame} from './sketch-fauna/eyed-crab.js';
import {lanternFrame} from './lantern-form.js';
import {nightFrame,stanceHeight} from './night-life/anatomy.js';
import {stepFoot,solveLimb,plantContact} from './stance-foot.js';
export {solveLimb} from './stance-foot.js';
import {pairFrame,advancePair} from './sketch-fauna/biped.js';
import {contactSpace,footing,reaction,anchor,follow} from './animal-support.js';
import {hits} from './wildlife-barriers.js';
import {stepAxial} from './axial-motion.js';
import {trailingChain,resizeChain,advanceChain} from './passive-chain.js';
import {animalMass} from './wildlife-anatomy.js';
import {axisPoint,reptileFrame} from './reptile-anatomy.js';
import {localWater,immerse,sweep} from './limb-water.js';
import {advanceGaze} from './animal-attention.js';

const {abs,min,max,sin,cos,hypot,atan2,exp}=Math;
const turn=x=>atan2(sin(x),cos(x));
const clamp=(x,limit)=>max(-limit,min(limit,x));
const at=(a,f,y,z)=>({x:a.x+f*cos(a.yaw)-z*sin(a.yaw),y:a.y+y,z:a.z+f*sin(a.yaw)+z*cos(a.yaw)});

// Local coordinates in metres, centre of the footprint at rest. Limb
// lengths are hip-to-elbow and elbow-to-wrist. Opposite pairs can take
// turns bearing weight. Positive pole bends the joint towards the head.
export const mouseFrame={
 feet:[-1,1].flatMap(side=>[
  {side,rear:true,f:-.020,z:.0115*side,hip:-.016,up:.018,l1:.013,l2:.013,pole:1,pair:side},
  {side,rear:false,f:.017,z:.0073*side,hip:.011,up:.016,l1:.011,l2:.011,pole:-1,pair:-side,grip:.00445}
 ]),
 minFreeboard:.08,centerHeight:.020,curledTail:true,massFraction:.012,tailSpan:.057,root:-.034,lift:.015,tailRadius:.0018,links:7,
 bend:.66,stiffness:21,drag:14,friction:15,reach:.017,bodyRadius:.015,inertia:.00062,
 stride:.012,clearance:.005,stepTime:.056,maxTurn:9,sole:.00155
};

export const articulatedStride=a=>!!(a.stride?.hopper||a.stride?.biped||a.stride?.reptile||a.stride?.night||a.stride?.walker);

function start(a,frame){
 const mass=animalMass(a),torsoMass=frame.reptile||frame.night||frame.walker?mass*(1-frame.massFraction):mass;
 const makeChain=side=>{
  const {root,dir}=frame.socket?.(a)??frame.paired?.(a,side)??{root:at(a,frame.root,frame.lift,0),dir:{x:-cos(a.yaw),z:-sin(a.yaw)}};
  const chain=trailingChain(root,dir,frame.tailSpan,frame.tailRadius,mass*frame.massFraction/(frame.paired?2:1),frame.links,frame.tailProfile);
  if(frame.lateral&&dir.tangent){
   let p=root;
   for(let i=0;i<frame.links;i++){
    const d=dir.tangent((i+.5)/frame.links),q=chain.nodes[i];
    q.x=p.x+d.x*chain.length;q.y=p.y+d.y*chain.length;q.z=p.z+d.z*chain.length;
    p=q;
   }
  }else if(dir.y)for(let i=0;i<chain.nodes.length;i++)chain.nodes[i].y+=dir.y*(i+1)*chain.length;
  return chain;
 };
 const tail=frame.biped||frame.tailless?null:makeChain(-1);
 if(frame.biped==='shell'){a.footExtension=a.retracted?0:1;a.shellRoll=0;}
 if(frame.curledTail)for(let i=0;i<tail.nodes.length;i++){
  const t=(i+1)/tail.nodes.length,q=tail.nodes[i];
  const r=t*(9*sin(4.4*t+6*(a.rank??.5))+5*sin((a.phase||0)-3*t));
  Object.assign(q,at(a,frame.root-.053*t,.00138+.014*(1-t)**3+.0011*sin(t*Math.PI),.001*r));
 }
 const feet=frame.feet.map(f=>({...(f.extensor?{extensor:true}:{}),...at(a,f.f,frame.sole-(frame.base??0),f.z),yaw:a.yaw,plant:true,swing:0,load:0,slip:0}));
 a.vx=a.vz=a.vy=0;
 return a.stride={...(frame.tailless&&!frame.walker?{hopper:true}:{}),...(frame.biped?{biped:frame.biped,rhythm:Number.isFinite(a.id)?a.id:Math.floor((a.phase??0)*31),lean:0,stoop:0,rollRate:0,pushSide:-1}:{}),...(frame.night||frame.walker?{night:frame.night,walker:frame.walker,other:frame.paired?makeChain(1):null}:{}),reptile:frame.reptile,length:frame.length,flex:0,tuck:0,x:a.x,y:a.y,z:a.z,mass:torsoMass,tail,feet,rate:0,pair:1,pitch:0,contacts:0};
}

const landmarks=['x','y','z','yaw','kx','ky','kz','hx','hy','hz'];
function remember(a,s){
 const last=s.previous??={feet:[],nodes:[]};
 if(s.other)for(let i=0;i<s.other.nodes.length;i++){
  const p=(last.other??=[])[i]??={},q=s.other.nodes[i];
  p.x=q.x;p.y=q.y;p.z=q.z;
 }
 for(const key of ['x','y','z','yaw','phase','gazeYaw','gazePitch','gazeWeight','stoop','extension','grip'])last[key]=a[key]??0;
 if(a.clubbed)last.vergence=a.vergence??0;
 if(s.biped){
  last.shellRoll=a.shellRoll;last.footExtension=a.footExtension;last.lean=s.lean;last.stoop=s.stoop;
 }
 last.pitch=s.pitch;last.flex=s.flex;last.tuck=s.tuck;
 for(let i=0;i<s.feet.length;i++){
  const f=last.feet[i]??={};
  for(const k of landmarks)f[k]=s.feet[i][k];
 }
 for(let i=0;s.tail&&i<s.tail.nodes.length;i++){
  const p=last.nodes[i]??={},q=s.tail.nodes[i];
  p.x=q.x;p.y=q.y;p.z=q.z;
 }
}

// Drawing and picking sample exactly the same interval. No render-time
// input can move the simulated joints or change the next footfall.
export function sampleStride(a,lag){
 const s=a.stride,p=s?.previous;
 if(!p||!(lag>0)||a.carried||s.held)return a;
 const t=min(1,lag);
 function sample(b,old,keys){
  const r={...b};
  for(const k of keys)if(Number.isFinite(old[k])&&Number.isFinite(b[k])){
   const d=old[k]-b[k];
   r[k]+=t*(k==='yaw'?turn(d):d);
  }
  return r;
 }
 const animal=sample(a,p,['x','y','z','yaw','phase','gazeYaw','gazePitch','gazeWeight','stoop','extension','grip']);
 if(a.clubbed&&p.vergence!=null)animal.vergence=(1-t)*(a.vergence??0)+t*p.vergence;
 const stride=animal.stride=sample(s,p,['pitch','flex','tuck']);
 stride.feet=s.feet.map((f,i)=>sample(f,p.feet[i],landmarks));
 if(s.biped){
  if(Number.isFinite(p.shellRoll))animal.shellRoll+=t*(p.shellRoll-a.shellRoll);
  if(Number.isFinite(p.footExtension))animal.footExtension+=t*(p.footExtension-a.footExtension);
  stride.lean+=t*(p.lean-s.lean);
  stride.stoop+=t*(p.stoop-s.stoop);
 }
 if(s.tail)stride.tail={nodes:s.tail.nodes.map((q,i)=>sample(q,p.nodes[i],['x','y','z']))};
 if(s.other&&p.other)stride.other={nodes:s.other.nodes.map((q,i)=>sample(q,p.other[i],['x','y','z']))};
 return animal;
}

function carry(a,s){
 const dx=a.x-s.x,dy=a.y-s.y,dz=a.z-s.z;
 if(s.other)for(const q of s.other.nodes){q.x+=dx;q.y+=dy;q.z+=dz;}
 if(s.tail)for(const q of s.tail.nodes){q.x+=dx;q.y+=dy;q.z+=dz;}
 for(const f of s.feet){
  f.x+=dx;f.y+=dy;f.z+=dz;
  f.plant=false;f.anchor=null;f.swing=0;f.load=0;
 }
 if(s.onAxis)s.onAxis=false;
 if(a.urchin){a.burrowDepth=a.urchin.effort=0;}
 if(a.browse){a.browse.blade=a.browse.support=null;a.browse.bite=0;}
 s.contacts=0;
 a.vx=a.vy=a.vz=s.rate=0;
 s.previous=null;
}

// A muscular sole has continuous contact, with a travelling pressure
// wave instead of swinging legs. Under each quadrature point the skin
// shears backwards while loaded and recovers under low pressure. Over a
// cycle the prescribed skin velocity averages to zero. Pressure times
// velocity does not. Friction and the support get the actual impulse.
function pedalContacts(a,s,frame,space,walk,turnRate,h,contacts){
 const c=cos(a.yaw),sn=sin(a.yaw);
 const strain=Math.hypot(walk,frame.span*turnRate);
 const active=Math.min(1,strain/(frame.length*.09));
 const frequency=Math.min(4,1.4+strain*3/frame.length);
 s.wave=((s.wave??0)+active*frequency*h*2*Math.PI)%(2*Math.PI);
 const modulation=.93;
 // Bound the displacement of a patch of skin by a fraction of the
 // sole length even if a flight response requests a very fast stroke.
 const stroke=Math.min(2/modulation,frame.length*.075*2*Math.PI*frequency/Math.max(strain,1e-6));
 const bottom=a.y-frame.base;
 for(let i=0;i<s.feet.length;i++){
  const f=s.feet[i],b=frame.feet[i];
  const previous=f.anchor;
  const x=c*b.f-sn*b.z,z=sn*b.f+c*b.z;
  f.x=a.x+x;f.z=a.z+z;f.yaw=a.yaw;
  f.anchor=null;f.plant=false;f.load=0;f.y=bottom+frame.sole+b.f*sin(s.pitch);
  if(a.carried)continue;
  const ground=footing(space,f.x,f.z,bottom+frame.reach);
  if(abs(ground.y-f.y+frame.sole)>frame.reach)continue;
  f.y=ground.y+frame.sole;f.plant=true;
  f.anchor=anchor(ground.part,f);
  if(!previous||!f.anchor||previous.handle!==f.anchor.handle||previous.id!==f.anchor.id)f.supportVX=f.supportVZ=0;
  const wave=cos(s.wave-b.offset);
  const pressure=1+modulation*active*wave;
  const shear=wave*stroke;
  contacts.push({f,part:ground.part,mu:ground.friction,pressure,
   vx:f.supportVX+shear*(c*walk-z*turnRate),
   vz:f.supportVZ+shear*(sn*walk+x*turnRate)});
 }
}

// A flexible sole can turn onto a fixed, rooted axis. Only skin in
// reach supplies shear. Adhesion scales with the width of the contact
// strip, while the weight and impulse to arrest a slip scale with mass.
// The support takes the opposite reaction at the fixed land boundary.
function climbAxis(a,s,frame,{axis,bed,speed},h,lift){
 const L=frame.length,base=frame.base,t=(a.y-bed)/axis.height;
 const x=axis.x+axis.dx*t,z=axis.z+axis.dz*t;
 const dx=x-a.x,dz=z-a.z,d=hypot(dx,dz),gap=d-axis.radius-base;
 const error=turn(atan2(dz,dx)-a.yaw);
 if(t<0||t>=1||!d||abs(gap)>frame.reach||abs(error)>.59)return false;
 const nx=dx/d,nz=dz/d;
 const width=min(axis.radius*2,.32*L);
 const shear=frame.adhesion*width*.63*L*(1-(gap/frame.reach)**2)*cos(error);
 const accel=shear/s.mass;
 if(!accel)return false;
 const rate=-Math.expm1(-60*h)/h;
 const ay=(speed-a.vy)*rate+9.81-lift;
 const ax=(axis.dx*speed/axis.height+gap*nx*18-a.vx)*rate;
 const az=(axis.dz*speed/axis.height+gap*nz*18-a.vz)*rate;
 const scale=min(1,accel/(hypot(ax,ay,az)||1));
 a.vx+=ax*h*scale;a.vz+=az*h*scale;a.vy+=(ay*scale+lift-9.81)*h;
 s.rate+=(clamp(5*error,frame.maxTurn)-s.rate)*rate*h*scale;
 s.wave=((s.wave??0)+h*speed/L*8*Math.PI)%(2*Math.PI);
 s.contacts=s.feet.length;s.onAxis=true;
 for(let i=0;i<s.feet.length;i++){
  const f=s.feet[i],b=frame.feet[i],w=clamp(b.z,width*.43);
  const radial=base+gap-frame.sole;
  f.x=a.x+nx*radial-nz*w;f.z=a.z+nz*radial+nx*w;
  f.y=a.y+b.f;f.yaw=a.yaw;f.plant=true;f.anchor=null;
  f.load=abs(ay)*s.mass*scale*(1+.9*cos(s.wave-b.offset))/s.contacts;
 }
 return true;
}

export function contactForces(a,s,frame,space,order,h,dt,alpha){
 const {feet,mass}=s,hand=a.carried;
 const error=turn(order.heading-a.yaw);
 // Lateral walkers can direct their pushes independently of their
 // facing. Stance forces and the next foothold share the same request.
 const walk=order.speed*(frame.lateral?cos(error):max(0,cos(error)));
 const side=frame.lateral?order.speed*sin(error):0;
 const yaw=clamp(10*(order.facing==null?error:turn(order.facing-a.yaw)),frame.maxTurn);
 const ux=walk*cos(a.yaw)-side*sin(a.yaw),uz=walk*sin(a.yaw)+side*cos(a.yaw);
 const base=frame.base??0;
 if(frame.webArea)s.dive=order.depthGoal==null?0:clamp((a.y-order.depthGoal)/(order.brakingDistance??frame.length),1);
 const lift=frame.webArea||frame.wade?immerse(a,s,frame,space.water,h,walk,yaw):0;
 if(order.strip&&!hand&&graspStrip(a,s,frame,order.strip,h,lift))return;
 if(order.climb&&frame.adhesion&&!hand&&climbAxis(a,s,frame,order.climb,h,lift))return;
 const contacts=[];
 if(frame.pedal)pedalContacts(a,s,frame,space,walk,yaw,h,contacts);
 else for(let i=0;i<feet.length;i++){
  const f=feet[i],b=frame.feet[i];
  if(!hand&&s.paddling>.14){
   sweep(a,s,f,b,frame,space.water,h,walk,yaw,solveLimb);
   continue;
  }
  stepFoot(a,s,f,b,frame,space,h,walk,yaw,hand,b.grip&&order.reach,side);
  if(!f.plant)continue;
  plantContact(a,f,frame,space,h,dt,alpha,contacts);
 }
 s.contacts=contacts.length;
 if(hand)return;
 // An extensor releases stored elastic energy over its working stroke.
 // Only loaded, reachable feet transmit it. A sliding foot loses thrust
 // to the same friction cone and returns the same reaction as a walk.
 if(frame.spring){
  const planted=contacts.filter(c=>c.f.extensor);
  if(!planted.length||a.y-a.bed>base+frame.spring.travel)s.extension=0;
  else if(!s.extension&&order.jump&&Math.abs(error)<.55&&a.vy<.03&&s.time>=(s.ready??0)){
   s.extension=frame.spring.travel;
   s.ready=s.time+frame.spring.recovery;
  }
 }
 const inertia=mass*frame.inertia;
 let ix=0,iz=0,spin=0,support=0;
 const loadSum=frame.pedal?contacts.reduce((n,c)=>n+c.pressure,0):contacts.length;
 for(const {f,mu,part,vx,vz,pressure=1} of contacts){
  const x=f.x-a.x,z=f.z-a.z;
  const share=mass*pressure/loadSum;
  const push=f.extensor&&s.extension>0?.5*mass*frame.spring.accel*s.extension/frame.spring.travel:0;
  const normal=push+share*max(0,9.81-lift+1300*(f.y-frame.sole+base-a.y)-46*a.vy);
  // A sole supplies the local skin speed above. Legs instead
  // target the body velocity through independent planted strokes.
  const angular=frame.pedal?-s.rate*27:(yaw-s.rate)*(frame.turnResponse??31);
  const fx=share*(((frame.pedal?0:ux)+vx-a.vx)*27-z*angular)+(push?push*frame.spring.slope*cos(a.yaw):0);
  const fz=share*(((frame.pedal?0:uz)+vz-a.vz)*27+x*angular)+(push?push*frame.spring.slope*sin(a.yaw):0);
  const scale=min(1,mu*normal/(hypot(fx,fz)||1e-12));
  const jx=fx*h*scale,jz=fz*h*scale;
  ix+=jx;iz+=jz;spin+=x*jz-z*jx;support+=normal;
  f.load=normal;
  if(scale<1){
   // The part of the intended stroke that failed to move the body
   // slips at the contact instead. Keep the slipped anchor next tick.
   const d=-(1-scale)*h/27/share;
   f.x+=fx*d;f.z+=fz*d;f.slip+=hypot(fx,fz)*abs(d);
   f.anchor=anchor(part,f);
  }
  reaction(space,part,f,-jx,-normal*h,-jz);
 }
 a.vx+=ix/mass;a.vz+=iz/mass;
 s.rate+=spin/inertia;
 a.vy+=(support/mass+lift-9.81)*h;
 if(s.extension>0)s.extension=max(0,s.extension-max(0,a.vy)*h);
}

export function rebaseStride(a,held){
 const frame=a.urchin?urchinFrame(a):a.stride?.walker==='grazer'?grazerFrame(a):a.stride?.walker==='springtail'?springtailFrame(a):a.stride?.walker==='mud'?mudFrame(a):a.stride?.walker==='bank'?bankFrame(a):a.stride?.walker==='rove'?roveFrame(a):a.stride?.walker==='earwig'?earwigFrame(a):a.stride?.walker==='amphipod'?amphipodFrame(a):a.stride?.walker==='isopod'?isopodFrame(a):a.stride?.walker==='beetle'?beetleFrame(a):a.stride?.walker==='reef'?reefFrame(a):a.kind==='raccoon'?raccoonFrame(a):a.stride?.hopper?hopperFrame(a):a.stride?.biped?pairFrame(a):a.clubbed?clubFrame(a):a.vault?lanternFrame(a):a.stride?.night?nightFrame(a):a.stride?.reptile?reptileFrame(a):mouseFrame;
 const s=a.stride;
 if(!s)return;
 carry(a,s);
 s.held=held;s.x=a.x;s.y=a.y;s.z=a.z;
 const ik={};
 for(let i=0;i<s.feet.length;i++)solveLimb(a,s,s.feet[i],frame.feet[i],ik);
}

export function carryStride(a){rebaseStride(a,true);}

export function initPair(a,land){
 a.stride=null;
 if(a.speciesId==='hobbleshell'&&a.retracted==null){
  a.retracted=true;
  if(land&&!a.isPlaced)a.y=land.height(a.x,a.z)+.5*a.height*(a.sizeScale??1);
 }
 stepStride(a,0,{land},null,pairFrame(a));
}

export function driveWalker(a,dt,ctx,order={heading:a.yaw,speed:0}){
 if(a.stride?.walker==='grazer')return stepStride(a,dt,ctx,order,grazerFrame(a));
 if(a.stride?.walker==='bank')return stepStride(a,dt,ctx,order,bankFrame(a));
 if(a.stride?.walker==='springtail')return stepStride(a,dt,ctx,order,springtailFrame(a));
 if(a.stride?.walker==='rove')return stepStride(a,dt,ctx,order,roveFrame(a));
 if(a.stride?.walker==='earwig')return stepStride(a,dt,ctx,order,earwigFrame(a));
 if(a.stride?.walker==='isopod')return stepStride(a,dt,ctx,order,isopodFrame(a));
 if(a.stride?.walker==='beetle')return stepStride(a,dt,ctx,order,beetleFrame(a));
 if(a.stride?.walker==='reef')return stepStride(a,dt,ctx,order,reefFrame(a));
 if(a.stride?.hopper)return stepStride(a,dt,ctx,order,hopperFrame(a));
 if(a.stride?.biped)return stepStride(a,dt,ctx,order,pairFrame(a));
 if(a.vault||a.clubbed||a.kind==='raccoon'){
  const frame=a.kind==='raccoon'?raccoonFrame(a):a.clubbed?clubFrame(a):lanternFrame(a);
  const s=a.stride;
  if(s&&s.length!==frame.length){
   const mass=animalMass(a);
   s.length=frame.length;s.mass=mass*(1-frame.massFraction);
   for(const chain of [s.tail,s.other])if(chain)resizeChain(chain,frame.tailSpan,frame.tailRadius,
    mass*frame.massFraction/(s.other?2:1),frame.tailProfile);
  }
  a.bed=ctx.land.height(a.x,a.z);
  if(frame.lateral&&order.escaping&&a.attention?.until>ctx.time){
   order={...order,facing:atan2(a.attention.z-a.z,a.attention.x-a.x)};
  }
  stepStride(a,dt,ctx,order,frame);
  a.bedY=a.bed;
  a.speed=hypot(a.vx,a.vz);
  return;
 }
 if(a.worm)return stepAxial(a,dt,ctx,order);
 if(!a.decomposer)return driveReptile(a,dt,ctx,order);
 if(a.axial){
  if(!a.spine)a.y=a.bed=ctx.land.height(a.x,a.z);
  stepAxial(a,dt,ctx,order);
  const {nodes}=a.spine.body;
  a.bedY=a.bed;
  a.speed=hypot(nodes[0].vx,nodes[0].vz);
  return;
 }
 a.bed=ctx.land.height(a.x,a.z);
 const frame=nightFrame(a);
 frame.base=stanceHeight(a,frame,a.stoop??0);
 stepStride(a,dt,ctx,order,frame);
 a.bedY=a.bed;
 a.speed=hypot(a.vx,a.vz);
}

export function driveReptile(a,dt,ctx,order={heading:a.yaw,speed:0}){
 const frame=reptileFrame(a);
 a.bed=a.bedY??ctx.land.height(a.x,a.z);
 const s=a.stride;
 if(s&&(s.length!==frame.length||s.tail.length!==frame.tailSpan/s.tail.nodes.length)){
  // Growth changes rest lengths and mass, not the world-space foot targets.
  const mass=animalMass(a);
  s.length=frame.length;s.mass=mass*(1-frame.massFraction);
  resizeChain(s.tail,frame.tailSpan,frame.tailRadius,mass*frame.massFraction,frame.tailProfile);
 }
 stepStride(a,dt,ctx,order,frame);
 a.bedY=a.bed;
 a.speed=hypot(a.vx,a.vz);
 a.smoothYawRate=a.stride.rate;
}

export function stepStride(a,dt,ctx,order,frame=mouseFrame){
 const s=a.stride??start(a,frame);
 if(frame.lateral)s.rhythm??=a.gait??a.phase??0;
 if(frame.extent)s.extent=frame.extent;
 if(!(dt>0)){
  const ik={};
  for(let i=0;i<s.feet.length;i++)solveLimb(a,s,s.feet[i],frame.feet[i],ik);
  return;
 }
 const head=ctx.time??0;
 s.time=head;
 const space=contactSpace(ctx,a,frame.biped?frame.length*1.32:frame.tailSpan+abs(frame.root)+.08+(frame.paired?frame.height:0));
 const base=frame.base??0;
 if(ctx.footingSurface)space.perch=ctx.footingSurface;
 if(!frame.biped)space.water=localWater(ctx,a,frame);
 const external=hypot(a.x-s.x,a.y-s.y,a.z-s.z);
 if(a.carried||s.held||external>.06)carry(a,s);
 else if(frame.pedal||s.feet[0].kx!=null)remember(a,s);
 s.held=!!a.carried;
 if(frame.biped){
  advancePair(a,s,frame,order,space,dt,ctx);
  s.x=a.x;s.y=a.y;s.z=a.z;
  space.finish();
  return;
 }
 const ticks=Math.max(1,Math.ceil(dt*(frame.solverHz??120))),h=dt/ticks,ik={};
 // A sliding contact samples a new spot at every substep, but
 // support transforms only advance once per outer simulation tick.
 if(frame.pedal)for(const f of s.feet){
  const p=follow(space.parts,f.anchor);
  f.supportVX=p?(p.x-f.x)/dt:0;
  f.supportVZ=p?(p.z-f.z)/dt:0;
 }
 const chains=s.other?[s.tail,s.other]:null;
 for(const q of chains?[...s.tail.nodes,...s.other.nodes]:s.tail?.nodes??[]){
  const floor=footing(space,q.x,q.z,q.y+.25*q.r);
  q.ground=floor.y;q.support=floor.part?.handle??null;
 }
 for(let j=1;j<=ticks;j++){
  if(s.onAxis)s.onAxis=false;
  contactForces(a,s,frame,space,order,h,dt,j/ticks);
  if(order.aerodynamics)order.aerodynamics(a,s,h,ctx,order);
  if(!a.carried){
   a.yaw=turn(a.yaw+s.rate*h);
   const x=a.x+a.vx*h,z=a.z+a.vz*h;
   const ground=footing(space,x,z,a.y-base+frame.reach);
   const wall=ground.y>a.y-base+frame.reach||ctx.blockedStep?.(x,z,ground.y)||(frame.minFreeboard!=null&&ground.y<=ctx.seaLevel+frame.minFreeboard)||
    space.parts.some(p=>p!==ground.part&&hits(p,a.x,a.y+(frame.centerHeight??0),a.z,x-a.x,0,z-a.z,frame.bodyRadius,true));
   if(!wall){
    a.phase=(a.phase??0)+hypot(x-a.x,z-a.z)*68;
    a.x=x;a.z=z;a.bed=ground.y;
   }else{
    a.vx=a.vz=0;
    if(j===ticks&&!order.escaping)a.visits=(a.visits??0)+1;
   }
   a.y+=a.vy*h;
   if(a.y<a.bed+base){a.y=a.bed+base;a.vy=max(0,a.vy);}
  }
  advanceGaze(a,h,head-dt+j*h);
  if(frame.flexion){
   // A diagonal pair reaching forward on opposite sides rotates the
   // girdles in opposition. Losing contact unloads the bend.
   let torque=0;
   for(let i=0;i<s.feet.length;i++){
    const f=s.feet[i],b=frame.feet[i];
    const extension=(f.x-a.x)*cos(a.yaw)+(f.z-a.z)*sin(a.yaw)-b.f;
    if(f.plant)torque+=extension*b.pair;
   }
   s.flex+=(1-exp(-h*26))*(frame.flexion*clamp(4*torque/frame.length+.035*s.rate,.88)-s.flex);
  }
  if(frame.webArea)s.tuck+=(1-exp(-h*8))*((a.carried||order.escaping?1:0)-s.tuck);
  if(frame.hip||frame.pedal){
   a.stoop=(a.stoop??0)+(1-exp(-h*4.3))*((order.stoop??0)-(a.stoop??0));
  }
  for(let k=0;k<(chains?2:s.tail?1:0);k++){
   const socket=frame.socket?.(a,h)??frame.paired?.(a,k?1:-1);
   const root=socket?.root??axisPoint(a,frame.root,frame.lift);
   const tangent=s.flex?a.yaw+atan2(2*frame.root*s.flex,frame.length):a.yaw;
   const dir=socket?.dir??{x:-cos(tangent),y:-sin(s.pitch),z:-sin(tangent)};
   const impulse=advanceChain(chains?chains[k]:s.tail,space,root,dir,h,s,frame,space.water);
   if(!a.carried){
    a.x+=impulse.bx;a.z+=impulse.bz;
    a.y=max(a.bed+base,a.y+impulse.by);
    a.vx+=impulse.x/s.mass;a.vz+=impulse.z/s.mass;
    a.vy+=impulse.y/s.mass;
    s.rate+=((root.x-a.x)*impulse.z-(root.z-a.z)*impulse.x+impulse.moment)/(s.mass*frame.inertia);
   }
  }
  for(let i=0;i<s.feet.length;i++)solveLimb(a,s,s.feet[i],frame.feet[i],ik);
 }
 const span=frame.span??.023;
 const fore=at(a,span,0,0),rear=at(a,-span,0,0);
 const top=p=>footing(space,p.x,p.z,a.y-base+frame.reach).y;
 const pitch=s.onAxis?(order.strip?-order.strip.pitch:Math.PI*.5):a.carried||s.paddling>.14?0:atan2(clamp(top(fore)-top(rear),1.5*span),2*span);
 s.pitch+=(1-exp(-dt*23))*(pitch-s.pitch);
 s.x=a.x;s.y=a.y;s.z=a.z;
 space.finish();
}
