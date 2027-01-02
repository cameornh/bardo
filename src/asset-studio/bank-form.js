import {marshIsopodFrame,marshIsopodShape} from './marsh-isopod.js';

const {cos,sin,PI}=Math;
export const bean='coffee-bean-snail',burrower='saltmarsh-isopod';

export function bankFrame(a){
 const L=a.size*a.sizeScale,W=a.width*a.sizeScale,H=a.height*a.sizeScale;
 const wet={wade:true,depth:H,frontalArea:.74*W*H,planArea:.76*L*W};
 if(a.kind===burrower)return {...marshIsopodFrame(a),...wet};
 const feet=[];
 for(let i=0;i<6;i++)for(const side of [-1,1]){
  const u=(i+.5)/6;
  feet.push({f:(u-.5)*.63*L,z:side*.15*W,offset:u*2*PI});
 }
 return {...wet,walker:'bank',tailless:true,feet,pedal:true,adhesion:205,solverHz:120,length:L,base:H*.5,
  bodyRadius:W*.5,sole:H*.043,span:L*.26,reach:H*.17,inertia:(.63**2*L*L+W*W)/12,
  maxTurn:2.7,root:0,tailSpan:0,massFraction:0};
}

// Pitch carries the head and shell around the same sole when it turns
// from a horizontal bed onto an upright surface. The mouth travels with
// the head, so a raised or turned animal cannot eat at its old position.
export function bankPose(a,dy=0){
 const L=a.size*a.sizeScale,c=cos(a.yaw),s=sin(a.yaw),pitch=a.stride?.pitch??0;
 const point=(u,h,w=0)=>{
  const f=u*cos(pitch)-h*sin(pitch);
  return [a.x+L*(f*c-w*s),a.y+dy+L*(u*sin(pitch)+h*cos(pitch)),a.z+L*(f*s+w*c)];
 };
 const snail=a.kind===bean,turn=(a.gazeYaw??0)*(a.gazeWeight??0)*(snail?.55:.14);
 const lift=(a.gazePitch??0)*(a.gazeWeight??0)*(snail?.24:.12);
 const head=(u,h,w=0)=>point((snail?.265:.328)+u*cos(turn)-w*sin(turn),
  (snail?-.179:0)+h+u*lift,u*sin(turn)+w*cos(turn));
 const jaw=snail?head(.192,-.093):head(.154,-.064);
 return {point,head,jaw,turn,lift,pitch};
}

export function bankShape(a,out,span,dy=0,fine=true){
 const pose=bankPose(a,dy);
 if(a.kind===burrower)return marshIsopodShape(a,pose,out,span,dy,fine);
 const L=a.size*a.sizeScale,{point:p,head,jaw,turn}=pose;
 const line=(u,v,r,col,h=1,rough=.48,material='clam-mantle')=>{
  const e=span(out,...u,...v,L*r,...col,1,.012,0,h,rough);
  if(e){
   e.micro=true;
   e.materialId=col===ink?'fauna-eye-gloss':material;
  }
  return e;
 };
 const k=.72+.44*a.pigment;
 const ink=[.009,.006,.004];
 const foot=[.195*k,.117*k,.068*k],lip=[.44*k,.286*k,.168*k];
 const shell=[.178*k,.060*k,.022*k],chestnut=[.092*k,.029*k,.012*k];
 line(p(-.376,-.208),p(.308,-.208),.136,foot,.52,.32);
 line(head(-.08,.017),head(.177,.016),.112,foot,.84,.31);
 // Each coil is smooth. Carry the pigment of the two pale growth
 // bands on the body whorl in its own moving coordinates.
 const body=line(p(-.3,.121),p(.257,-.035),.228,shell,1.04,.27,a.bodyMaterial);
 if(body){
  body.skinParent=null;
  body.bandPigment=[.51*k,.256*k,.118*k];
  body.bandSpacing=1.62+.27*a.pigment;
 }
 line(p(-.414,.164),p(-.18,.091),.139,chestnut,1,.27,a.bodyMaterial);
 if(!fine)return;
 line(p(-.485,.182),p(-.346,.148),.075,shell,1,.27,a.bodyMaterial);
 for(const f of a.stride?.feet??[]){
  const skin=[f.x,f.y+dy,f.z];
  line(skin,p(.11,-.197),.035,foot,1,.28);
 }
 for(const side of [-1,1]){
  const tip=head(.295,.146,.155*side+.038*turn);
  line(head(.085,.045,.056*side),tip,.016,lip,1,.36);
  line(head(.124,.065,.091*side),head(.155,.065,.092*side),.017,ink,1,.25);
  line(head(.116,-.036,.056*side),jaw,.027,lip);
 }
}
