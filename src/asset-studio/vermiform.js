import {fluidImpulse} from './animal-water.js';
import {animalMass} from './wildlife-anatomy.js';
import {floorBelow} from './wildlife-routes.js';
import {advanceGaze} from './animal-attention.js';

// Muscle and contact properties, in body lengths and seconds. Positive
// spatial phase travels toward the head. The pad velocity is relative to
// the segment, never a target velocity for the animal in world space.
export const wormPlans={
 'pink-thread':{span:.83,links:12,hz:3.2,bend:.13,wave:-8,strain:.26,bristles:1,stress:44,gravity:.13},
 'ribbon-worm':{span:.94,links:12,hz:1.2,bend:.24,wave:-8,cilia:.39,stress:165,gravity:.095},
 'parchment-tube-worm':{span:.96,links:20,hz:1.55,bend:.125,wave:-8,strain:.19,bristles:1,stress:83,gravity:.085,
  section:t=>.032+.014*Math.sin(Math.PI*t)+.011*Math.exp(-((t-.25)**2)/.011)-.016*t**4},
 'clam-worm':{span:.97,links:16,hz:2.75,bend:.55,wave:9,stroke:.072,lead:2.34,stress:224,gravity:.072},
 'swale-larvae':{span:.92,links:12,hz:3.8,bend:1.04,wave:-5.3,prolegs:true,bias:1,hook:4,stress:125,lead:-1.6,gravity:.034}
};
const {cos,sin,max,min,exp,PI}=Math;
const clamp=(x,limit)=>min(limit,max(-limit,x));

// Material coordinates run from the anterior sensory end to the tail.
// Segment mass stays fixed even as a muscular section shortens and swells.
export function startWorm(a,land){
 const plan=wormPlans[a.speciesId],N=plan.links,L=a.len*a.sizeScale;
 const length=L*plan.span/N,root=N/2,phase=a.gait??a.phase??0;
 const nodes=[],joints=[],elevations=[],radii=[];
 let sum=0,x=0,z=0;
 for(let i=0;i<=N;i++){
  const t=i/N;
  if(i){
   const theta=a.yaw+plan.bend*sin(phase+plan.wave*(i-.5)/N);
   x-=length*cos(theta);z-=length*sin(theta);
  }
  const r=plan.section?L*plan.section(t):plan.bristles?L*(.059+.026*sin(PI*t)+.039*(1-t)**9):
   .5*a.height*a.sizeScale*(1-.32*t**4-.12*sin(PI*t*2));
  const m=r*r*(i===0||i===N?.5:1);
  nodes.push({x,y:0,z,m,r,rest:r,vx:0,vy:0,vz:0});
  sum+=m;
 }
 const dx=a.x-nodes[root].x,dz=a.z-nodes[root].z,mass=animalMass(a);
 const clearance=max(0,a.y-floorBelow(land,a.x,a.z,a.y)-.5*a.height*a.sizeScale);
 for(const [i,q] of nodes.entries()){
  q.x+=dx;q.z+=dz;q.m*=mass/sum;
  q.y=floorBelow(land,q.x,q.z,a.y)+q.r+clearance;
  if(a.refuge?.upright){
   const {bearing,door}=a.refuge;
   q.x=door.x+(door.radius-q.r)*cos(bearing);
   q.z=door.z+(door.radius-q.r)*sin(bearing);
   q.y=a.y+(i-root)*length;
  }
  joints.push(q.x,q.z);elevations.push(q.y);radii.push(q.r);
 }
 a.axial=a.worm=true;
 a.spine={x:a.x,z:a.z,root,joints,elevations,radii,course:a.yaw,
  body:{nodes,length,turn:0,effort:0,phase,activation:0,stance:0}};
 if(plan.stroke){
  a.spine.paddles=nodes.map(()=>0);
  a.spine.reach=nodes.map(()=>.5);
 }
 a.x=a.spine.x=nodes[root].x;a.z=a.spine.z=nodes[root].z;
 a.y=nodes[root].y;a.ashore=a.y>(land.climate?.seaLevelOffset??0);
}

export function wormSense(a,dt,ctx){
 const s=a.spine,b=s.body,n=b.nodes;
 const head=n[0],neck=n[1];
 const bearing=Math.atan2(head.z-neck.z,head.x-neck.x);
 if(a.attention){
  // Measure gaze from the actual sensory segment, independently of the
  // course of the trunk. Turn the front links through a muscle moment.
  const focus={...head,yaw:bearing,attention:a.attention,gazeWeight:a.gazeWeight,gazeYaw:a.gazeYaw,gazePitch:a.gazePitch};
  advanceGaze(focus,dt,ctx.time??0);
  a.attention=focus.attention;a.gazeYaw=focus.gazeYaw;a.gazePitch=focus.gazePitch;a.gazeWeight=focus.gazeWeight;
 }
 b.look=(a.gazeWeight??0)*(a.gazeYaw??0);
 const y=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,a.x,a.z)??ctx.seaLevel??-Infinity;
 const flow=y>a.y-a.len?ctx.sea?.flow?.(a.x,a.z):null;
 b.flowX=flow?.x??0;b.flowY=flow?.y??0;b.flowZ=flow?.z??0;
 return y;
}

// Estimate a rest tangent at each link. The contraction wave and the
// crawling stroke both do internal work. Only external contact or fluid
// resistance can change horizontal momentum.
export function wormMuscle(body,n,plan,h,L){
 const {length,turn,look}=body,N=n.length-1;
 const cycles=min(2.2,Math.abs(body.effort)/(L*.32));
 const drive=min(1,cycles);
 body.activation+=(drive-body.activation)*(1-exp(-20*h));
 const k=body.activation;
 const contact=n[0].normal>0||n[N].normal>0;
 body.stance+=((contact?1:0)-body.stance)*(1-exp(-17*h));
 body.phase+=h*2*PI*plan.hz*(plan.prolegs?1-.78*body.stance:1)*Math.sign(body.effort)*max(.45,cycles);
 const sign=Math.sign(body.effort),frequency=max(.45,cycles);
 const pad=-(plan.cilia??0)*L*min(2,cycles)*sign;
 const sweep=plan.stroke?L*plan.stroke*2*PI*plan.hz*k:0;
 const steer=plan.prolegs?turn*(1+plan.bias*body.stance*cos(2*body.phase+plan.lead)):turn;
 const bend=plan.prolegs?sin(body.phase):0;
 let u=n[0].u=0,v=n[0].v=0;
 for(let i=0;i<=N;i++){
  const q=n[i],t=i/N,p=body.phase+t*plan.wave;
  const pulse=plan.strain||plan.bristles?k*sin(p):0;
  const contraction=(plan.strain??0)*pulse;
  q.grip=plan.bristles?(.08+1.8*(.5+.5*pulse)**4):1;
  if(plan.prolegs){
   // The anterior and posterior hooks take turns resisting slip while
   // the intervening trunk bends and straightens. To back up, exchange
   // which end anchors during the shortening half of each cycle.
   q.grip=i<2||i>N-2?plan.hook*(.5+.5*(i<2?1:-1)*Math.sign(body.effort)*k*sin(2*body.phase+plan.lead))**3:.014;
  }
  q.pad=pad;
  q.stroke=0;q.extension=0;
  if(plan.stroke){
   const beat=cos(p+plan.lead);
   q.stroke=k*sin(p+plan.lead);
   q.pad+=sweep*beat*frequency*sign;
   q.extension=.5*(1-k*beat);
   q.grip=.028+2*q.extension**2;
  }
  q.r=q.rest/Math.sqrt(1-contraction);
  if(!i)continue;
  const fraction=(i-.5)/N;
  const swing=sin(body.phase+plan.wave*fraction);
  const curl=1.48*(1-2*fraction)*bend;
  const angle=k*plan.bend*(plan.prolegs?swing+(curl-swing)*body.stance:swing)
   +steer*(.5-fraction)+look*.84*max(0,1-fraction*4)**2;
  const dy=q.y-n[i-1].y;
  q.span=length*(1-contraction);
  const d=Math.sqrt(max(0,q.span*q.span-dy*dy));
  q.u=u-=cos(angle)*d;q.v=v-=sin(angle)*d;
 }
}

// Integrate drag in the material frame, including passive transverse drag
// on upright links. Return fluid reaction to the column under this link.
export function wormResistance(body,plan,q,front,rear,h,normal){
 const dx=front.x-rear.x,dz=front.z-rear.z,d=Math.sqrt(dx*dx+dz*dz);
 const c=d<1e-10?1:dx/d,s=d<1e-10?0:dz/d;
 const wet=q.wet;
 if(wet){
  const cell=q.cell;
  const x=q.vx-(cell?.u??body.flowX),z=q.vz-(cell?.w??body.flowZ);
  const rate=wet*h*(.003/max(q.r,.00025)+6);
  const r=1-exp(-2.9*rate),across=(z*c-x*s)*r;
  const paddle=6*q.extension**2;
  const gain=1-exp(-rate*(1+paddle));
  const along=(x*c+z*s+(plan.stroke?q.pad:0))*gain;
  const dy=((cell?.v??0)-q.vy)*(1-exp(-2*rate));
  if(cell)fluidImpulse(q,q.m,cell,s*across-c*along,dy,-s*along-c*across,max(r,gain));
  else{q.vx-=c*along-s*across;q.vz-=s*along+c*across;q.vy+=dy;}
 }
 if(!normal)return;
 const x=q.vx-q.sx,z=q.vz-q.sz;
 const limit=q.mu*normal;
 // A lifted paddle can still push water. Only the fraction of the
 // bristles pressed into the bed carries its stroke into ground friction.
 const contact=plan.stroke?min(1,max(0,(q.extension-.5)*10)):1;
 const f=clamp(x*c+z*s+contact*q.pad,limit*q.grip);
 const g=clamp(z*c-x*s,limit*q.grip*1.32);
 q.vx-=c*f-s*g;q.vz-=s*f+c*g;
 q.ix+=q.m*(c*f-s*g);q.iz+=q.m*(s*f+c*g);
}
