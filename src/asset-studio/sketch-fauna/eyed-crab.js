import {axisPoint} from '../reptile-anatomy.js';

const {cos,sin,hypot,min,max}=Math;
const frames=new WeakMap();
const size=a=>a.len*(a.sizeScale??1);
const shoulder={f:.285,y:-.081,w:.412};
const socket=(a,side,L)=>axisPoint(a,shoulder.f*L,shoulder.y*L,side*shoulder.w*L);
export const eyeOffset=.347;
export const eyeSocket=(a,side)=>axisPoint(a,.381*size(a),.131*size(a),side*eyeOffset*size(a));

// A pair of muscular two-link arms. The terminal pad carries most of
// the mass. The aim here is a rest direction, never a wrist position.
function arm(a,side){
 const root=socket(a,side,size(a));
 const guard=max(a.fear??0,+(!!a.carried||!!a.releaseAlarm));
 const aim=(a.gazeWeight??0)*(a.gazeYaw??0);
 const angle=a.yaw+side*(.345+.18*guard)+.17*aim;
 const tangent=t=>{
  const bend=t<.5?1:-1;
  const yaw=angle+side*.19*bend,pitch=.22*bend+.36*guard-.024+(a.stride?.pitch??0);
  return {x:cos(yaw)*cos(pitch),y:sin(pitch),z:sin(yaw)*cos(pitch)};
 };
 return {root,dir:{...tangent(.25),muscle:112,tangent}};
}

// Three opposing pairs, splayed like a fan. All dimensions scale at
// ecdysis, including the mass distribution and contact radii of the clubs.
export function clubFrame(a){
 const L=size(a),old=frames.get(a);
 if(old?.length===L)return old;
 const feet=[];
 for(const side of [-1,1]){
  for(const [hip,w,f,z,span,pair] of [
   [.145,.51,.46,1.26,.94,1],[-.09,.53,-.235,1.37,.98,-1],[-.29,.375,-.93,1.025,1.07,1]
  ])feet.push({side,pair:side*pair,hip:hip*L,hipZ:side*w*L,up:-.07*L,
   f:f*L,z:z*side*L,l1:.53*span*L,l2:.47*span*L,pole:.018*pair,outward:side*.069});
 }
 // Shoulder to pad centre, measured along both links, excluding the club tip.
 const meanLeg=feet.reduce((sum,b)=>sum+b.l1+b.l2,0)/feet.length;
 const frame={walker:true,lateral:true,feet,length:L,height:a.height*(a.sizeScale??1),base:.5*a.height*(a.sizeScale??1),
  wade:true,depth:.57*L,frontalArea:.58*L*L,planArea:1.04*L*L,
  paired:arm,links:2,root:shoulder.f*L,tailSpan:1.7*meanLeg,tailRadius:.16*L,padLength:.239*L,tailProfile:t=>L*(t<.5?.055:.16),
  massFraction:.095,bend:.83,stiffness:9,drag:18,friction:12,passes:6,
  bodyRadius:.51*L,span:.39*L,inertia:.244*L*L,reach:.21*L,contactTolerance:.091*L,
  variableCadence:true,stride:.36*L,clearance:.12*L,sole:.033*L,stepTime:.108,maxTurn:3.25,turnResponse:8};
 frame.extent=L*hypot(shoulder.f,shoulder.y,shoulder.w)+frame.tailSpan+frame.padLength;
 frames.set(a,frame);
 return frame;
}

const underside=[.61,.478,.349],joint=[.79,.671,.502],rim=[.133,.176,.181],white=[.984,.992,.962];
// The carapace edge and limb joints share a warmer band of the animal's own ivory.
const cream=[.97,.87,.72];
const xyz=p=>[p.x,p.y,p.z];

// Splayed at rest, the visual axes converge on nearby objects. Only the
// pupil coordinates change. The globe and its overlapping rim stay put.
export function setPupil(iris,eyes,tilt){
 const gaze=eyes.gazeWeight??0,side=iris.side;
 const yaw=side*.105*(1-gaze)+gaze*(eyes.gazeYaw??0)-side*(eyes.vergence??0);
 const pitch=(tilt+.43)*(1-gaze)+gaze*(eyes.gazePitch??0);
 iris.f=-side*Math.tan(yaw)-.19;
 iris.h=Math.tan(pitch)/cos(yaw)-.13;
}

// Share the full pose with the hand, including the bulges beyond each wrist.
export function drawEyedCrab(a,out,oval,line,density,mid=true,detail=true){
 const frame=clubFrame(a),L=frame.length,c=cos(a.yaw),s=sin(a.yaw),tilt=a.stride?.pitch??0,C=a.color;
 const wet=+(a.stride?.immersion>.5);
 function body(p,l,h,w,color,angle=0){
  return oval(out,...xyz(p),L*l*c*cos(angle),L*l*sin(angle),L*l*s*cos(angle),
   -L*w*s,0,L*w*c,h/w,...color,density,.094,wet,.39);
 }
 // Preserve anatomical adjacency even when both forearms overlap
 // in projection. The contact envelope uses the same unblended volumes.
 function attached(row,parent=null){
  if(row){
   row.skinParent=parent;
   row.joinTint=cream;
  }
  return row;
 }
 function tube(p,q,r,color,parent){
  return attached(line(out,...xyz(p),...xyz(q),r*L,...color,density,.098,wet,1,.43),parent);
 }
 const shell=attached(body(a,.50,.257,.725,C,tilt));
 if(!mid||!a.stride)return;
 if(detail)attached(body(axisPoint(a,.025*L,-.115*L),.425,.155,.623,underside,tilt),shell);
 for(const f of a.stride.feet){
  const k={x:f.kx,y:f.ky,z:f.kz};
  const upper=tube({x:f.hx,y:f.hy,z:f.hz},k,.057,C,shell);
  const lower=tube(k,f,.044,C,upper);
  if(detail)attached(body(f,.047,.033,.04,joint),lower);
 }
 for(const side of [-1,1]){
  const [elbow,pad]=(side<0?a.stride.tail:a.stride.other).nodes;
  const upper=tube(socket(a,side,L),elbow,.055,C,shell);
  const forearm=tube(elbow,pad,.05,C,upper);
  // The long axis of the blunt tip follows its last link.
  const dx=pad.x-elbow.x,dy=pad.y-elbow.y,dz=pad.z-elbow.z;
  const span=hypot(dx,dy,dz)||1,flat=hypot(dx,dz),r=frame.tailRadius,k=frame.padLength/span;
  attached(oval(out,...xyz(pad),dx*k,dy*k,dz*k,flat?-r*dz/flat:-r*s,0,flat?r*dx/flat:r*c,
   .96,...C,density,.096,wet,.34),forearm);
  const eye=eyeSocket(a,side),R=.205*L;
  // The lip overlaps the globe and stays fixed to the carapace as the eye turns.
  const socketRim=body(axisPoint(a,.321*L,.106*L,side*eyeOffset*L),.24,.24,.24,rim);
  if(socketRim)socketRim.eye=true;
  const lens=oval(out,...xyz(eye),R*side*s,0,-R*side*c,R*c,0,R*s,1,...white,density,.071,wet,.16);
  if(lens)setPupil(lens.iris={side,round:true,sclera:true},a,tilt);
 }
}
