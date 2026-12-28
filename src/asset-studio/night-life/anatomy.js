import {incisor,maskProfile,toothRadius} from './subtidal.js';
import {bellPose} from './bell-pose.js';
import {nightCommunity} from './residents.js';
import {axisPoint} from '../reptile-anatomy.js';

const {cos,sin}=Math;
const frames=new WeakMap();

// A flexible hood bends from an upright collar into the direction
// of attention. Integrate its tangent along a constant length arc.
// Local cross sections stay perpendicular as it lowers to graze.
function hood(a){
 const H=a.height,focus=a.gazeWeight??0;
 const yaw=a.yaw+focus*(a.gazeYaw??0)*.82;
 const origin=axisPoint(a,-a.len*.07,-.226*H);
 const base=1.748+.31*(a.stride?.pitch??0)-Math.min(1.02,a.stoop??0);
 const bend=1.765-.58*focus*(a.gazePitch??0);
 const radius=H*.736/bend;
 function section(u){
  const tilt=base-bend*u;
  const f=radius*(sin(base)-sin(tilt));
  return {x:origin.x+f*cos(yaw),y:origin.y+radius*(cos(tilt)-cos(base)),z:origin.z+f*sin(yaw),tilt};
 }
 const head=section(1),pitch=head.tilt;
 const face=(f,y,w=0)=>{
  const x=H*(f*cos(pitch)-y*sin(pitch));
  return {x:head.x+x*cos(yaw)-w*H*sin(yaw),y:head.y+H*(y*cos(pitch)+f*sin(pitch)),
   z:head.z+x*sin(yaw)+w*H*cos(yaw)};
 };
 return {face,yaw,pitch,head,mouth:face(.131,-.11),section,radius};
}

// Coordinates in standing heights. A flexing trunk carries both shoulders.
// The head can look away from the direction of travel.
export function posture(a,s=nightCommunity.get(a.speciesId)){
 if(a.jet)return bellPose(a);
 const H=a.height,tilt=a.stoop??0,angle=a.yaw;
 if(a.axial){
  const head=a.spine?.body?.nodes[0]??{x:a.x,y:a.y+.5*H,z:a.z};
  return {mouth:head,head,yaw:angle};
 }
 if(s.pedal)return hood(a);
 const hip=s.hip??.5;
 const trunk=(f,y,w=0)=>axisPoint(a,H*(cos(tilt)*f+sin(tilt)*(y-hip)),H*(hip-.5+cos(tilt)*(y-hip)-sin(tilt)*f),w*H);
 const neck=trunk(0,s.brow??.56);
 const yaw=angle+(a.gazeWeight??0)*(a.gazeYaw??0)*.78;
 const pitch=-tilt*.62+(a.gazeWeight??0)*(a.gazePitch??0)*.56;
 const face=(f,y,w=0)=>{
  const u=H*(cos(pitch)*f-sin(pitch)*y);
  return {x:neck.x+u*cos(yaw)-H*w*sin(yaw),y:neck.y+H*(sin(pitch)*f+cos(pitch)*y),z:neck.z+u*sin(yaw)+H*w*cos(yaw)};
 };
 let mouth,head=neck;
 if(s.form==='mask'){
  const mask=maskProfile(a.rank);
  head=face(.121,mask.eyeHeight);
  // A gap changes which cutting edge makes contact at this pitch.
  // Use the soft arch itself if none of the teeth developed.
  if(!mask.count)mouth=face(.107,-mask.chin+.004);
  for(let i=0;i<mask.count;i++){
   const tip=face(...incisor(mask,i));
   tip.y-=H*toothRadius;
   if(!mouth||tip.y<mouth.y)mouth=tip;
  }
 }else if(s.form==='rake'){
  head=face(.701,.122);
  mouth=face(.79,-.532);
  // The flexible tips close against the bottom during a downward stroke.
  mouth.y=Math.max(a.bedY??-Infinity,mouth.y);
 }else if(s.bill){
  // Lowest point of the actual pitched bill ellipsoid, including the
  // change in which part touches the ground as the neck bends.
  const [x,y,r,v,,t]=s.bill,down=sin(pitch+t),up=cos(pitch+t);
  const length=Math.hypot(r*down,v*up);
  const u=-r*r*down/length,w=-v*v*up/length;
  mouth=face(x+cos(t)*u-sin(t)*w,y+sin(t)*u+cos(t)*w);
 }else if(s.form==='fork'){
  const nodes=a.stride?.tail.nodes;
  const head=nodes?.at(-1)??trunk(.86,.56);
  const prev=nodes?.at(-2)??neck;
  return {face,trunk,head,mouth:head,yaw:Math.atan2(head.z-prev.z,head.x-prev.x),pitch};
 }else mouth=face(s.form==='worm'?.58:.79,-.28);
 return {face,trunk,mouth,yaw,pitch,head};
}

// Flex the knees as the torso folds. A standing-height pose and the
// reach calculation must agree on the height of the hip above the feet.
export function stanceHeight(a,s,bend){
 return a.height*(.5-(s.hip??0)*.37*(1-cos(bend*.96))*.5);
}

// The neck leads the shell. A travelling bend casts the sensory tip
// across the path. Close inspection concentrates that sweep on a scent.
function probe(a,h=0){
 const rig=a.stride;
 const urgency=a.activity??1;
 const phase=(rig?.scan??0)+h*(6.4+4.9*urgency);
 if(rig&&h)rig.scan=phase;
 const focus=a.gazeWeight??0,aim=focus*(a.gazeYaw??0);
 const amplitude=urgency*(.78-.65*focus);
 const tangent=t=>{
  const yaw=a.yaw+aim*(.51+.62*t)+amplitude*sin(phase-2.7*t);
  const pitch=.82-.99*t+.17*sin(phase*1.31-4*t)+focus*((a.gazePitch??0)-.34);
  return {x:cos(yaw)*cos(pitch),y:sin(pitch),z:sin(yaw)*cos(pitch)};
 };
 const dir=tangent(0);
 if(h){dir.tangent=tangent;dir.muscle=43*urgency;}
 return {root:axisPoint(a,.86*a.height,.034*a.height),dir};
}

function shoulder(a,side){
 const s=nightCommunity.get(a.speciesId);
 const H=a.height,tilt=a.stoop??0,arm=s.shoulder-s.hip;
 const root=axisPoint(a,H*(-.011*cos(tilt)+sin(tilt)*arm),
  H*(s.hip-.5+cos(tilt)*arm+.011*sin(tilt)),side*a.width*(s.subtidal?.17:.48));
 const c=cos(a.yaw),u=sin(a.yaw),out=side*(s.subtidal?.61:.81);
 return {root,dir:{x:-u*out,y:-Math.sqrt(1-out*out),z:c*out}};
}

// All walking forms use the same planted-contact solver. The short prolegs
// of the worm carry only the front of its long flexible abdomen.
export function nightFrame(a){
 const old=frames.get(a);
 if(old?.length===a.len&&old.height===a.height)return old;
 const s=nightCommunity.get(a.speciesId),H=a.height,L=a.len,W=a.width;
 if(s.pedal){
  // Two rows of pressure samples on a single sole. A full wavelength
  // fits on the foot so the impulse is independent of starting phase.
  const feet=[];
  for(let i=0;i<6;i++)for(const side of [-1,1]){
   const u=(i+.5)/6;
   feet.push({f:(u-.5)*.51*L,z:side*.226*W,offset:u*2*Math.PI});
  }
  const frame={feet,night:true,pedal:true,solverHz:60,length:L,height:H,base:H*.5,
   bodyRadius:W*.45,sole:H*.044,span:L*.23,reach:H*.194,
   inertia:(.51**2*L*L+W*W)/12,maxTurn:1.85,
   tailSpan:L*.32,tailRadius:W*.27,massFraction:.094,links:6,
   root:-.197*L,lift:-.39*H,bend:.54,stiffness:22,drag:8,friction:11,passes:5};
  frames.set(a,frame);
  return frame;
 }
 const tall=!!s.hip,hip=(s.hip??.42)*H;
 const feet=[],pairs=s.pairs??1,sole=tall?H*s.leg:H*.058;
 for(let j=0;j<pairs;j++)for(const side of [-1,1]){
  const i=pairs===1?0:j/(pairs-1)-.5;
  const fore=tall?0:H*(s.form==='fork'?1.69:s.form==='worm'?.54:1.05)*i;
  const span=tall?hip*.544:Math.hypot(hip,W*.29)*.595;
  feet.push({side,f:tall?-side*hip*.09:fore,z:side*W*(tall?.36:.62),hip:fore*.86,hipZ:side*W*(s.subtidal&&tall?.148:.31),
   up:hip-H*.5,l1:span,l2:span,pole:tall?1:-.46,outward:side*(tall?.04:1),pair:j%2?-side:side});
 }
 const frame={feet,night:true,hip:s.hip,variableCadence:true,solverHz:60,length:L,height:H,base:H*.5,bodyRadius:W*.38,sole,
  inertia:(L*L+W*W)*(tall?.14:.072),span:tall?W*.36:H*.33,
  reach:tall?hip*.54:H*.51,stride:tall?hip*.55:H*.39,clearance:tall?hip*.16:H*.15,
  stepTime:tall?.192:s.form==='fork'?.051:.09,maxTurn:tall?2.1:6,contactTolerance:tall?hip*.12:.006,
  bend:tall?.53:.72,passes:4,stiffness:tall?24:18,drag:tall?4:11,friction:13,
  massFraction:tall?.056:.16,links:tall?3:s.form==='grub'?3:8,root:tall?0:-H*.43,
  lift:-H*.115,tailSpan:tall?s.arm*H:s.form==='grub'?H*.22:L*.61,
  tailRadius:tall?H*s.leg:H*(s.form==='fork'?.24:.195),
  ...(s.form==='fork'?{socket:probe,massFraction:.082,drag:16,tailProfile:(t,r)=>r*(1+.32*t)}:{}),
  ...(s.subtidal?{wade:true,depth:H,frontalArea:W*H*(tall?.47:.7),planArea:L*W*.62}:{}),
  ...(s.form==='rake'?{tailProfile:(t,r)=>r*(1.36-.85*t)}:{}),
  ...(tall?{paired:shoulder,tailProfile:(t,r)=>(s.subtidal?H*s.leg:r)*(1-.16*t)}:{})};
 frames.set(a,frame);
 return frame;
}
