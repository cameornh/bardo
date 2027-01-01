import {isopodFrame} from './hopper-frame.js';

const {cos,sin,PI}=Math;
export const bean='coffee-bean-snail',burrower='saltmarsh-isopod';

export function bankFrame(a){
 const L=a.size*a.sizeScale,W=a.width*a.sizeScale,H=a.height*a.sizeScale;
 const wet={wade:true,depth:H,frontalArea:.74*W*H,planArea:.76*L*W};
 if(a.kind===burrower){
  const frame=isopodFrame(a);
  for(const f of frame.feet){
   f.hipZ*=.48;f.up*=.54;f.z*=.42;f.f*=.87;f.l1*=.62;f.l2*=.62;
  }
  return {...frame,...wet,walker:'bank',base:.084*L,bodyRadius:.09*L,clearance:.027*L,sole:.007*L,
   reach:.133*L,stride:.093*L,stepTime:.053};
 }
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
 const snail=a.kind===bean,turn=(a.gazeYaw??0)*(a.gazeWeight??0)*(snail?.55:.32);
 const lift=(a.gazePitch??0)*(a.gazeWeight??0)*.24;
 const head=(u,h,w=0)=>point((snail?.265:.328)+u*cos(turn)-w*sin(turn),
  (snail?-.179:0)+h+u*lift,u*sin(turn)+w*cos(turn));
 const jaw=snail?head(.192,-.093):head(.154,-.064);
 return {point,head,jaw,turn};
}

export function bankShape(a,out,span,dy=0,fine=true){
 const L=a.size*a.sizeScale,{point:p,head,jaw,turn}=bankPose(a,dy);
 const line=(u,v,r,col,h=1,rough=.48,material=a.kind===bean?'clam-mantle':a.bodyMaterial)=>{
  const e=span(out,...u,...v,L*r,...col,1,.012,0,h,rough);
  if(e){
   e.micro=true;
   e.materialId=col===ink?'fauna-eye-gloss':material;
  }
  return e;
 };
 const k=.72+.44*a.pigment;
 const ink=[.009,.006,.004];
 if(a.kind===bean){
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
  return;
 }
 const plate=[.205*k,.184*k,.138*k],edge=[.355*k,.309*k,.211*k],back=[.129*k,.124*k,.084*k];
 line(p(-.385,0),p(.341,0),.061,plate,.84);
 line(head(-.006,.001),head(.145,-.003),.066,back,.86);
 line(p(-.495,-.018),p(-.303,0),.052,plate,.55);
 if(!fine)return;
 for(let i=0;i<7;i++){
  const u=.283-.093*i,r=.07-.001*(i-3)**2;
  line(p(u-.057,.003),p(u+.048,.003),r,plate,.84);
  for(const side of [-1,1]){
   line(p(u+.024,.028,.047*side),p(u-.061,-.013,r*side),.014,edge);
   const offset=.025+.011*sin(13*a.pigment+2.2*i+side);
   line(p(u-.028,r*.819,offset*side),p(u+.017,r*.781,offset*side),.009,back);
  }
 }
 for(const side of [-1,1]){
  line(p(-.332,.012,.041*side),p(-.475,-.023,.065*side),.023,edge,.49);
  line(head(.066,.034,.058*side),head(.102,.03,.055*side),.017,ink,1,.26);
  const bend=head(.206,.035,.089*side);
  line(head(.113,.013,.044*side),bend,.009,edge);
  line(bend,head(.288,.014,.12*side+.046*turn),.005,plate);
  line(head(.118,.024,.024*side),head(.215,.069,.035*side),.007,edge);
  line(head(.091,-.033,.035*side),jaw,.012,plate);
 }
 for(const [i,f] of a.stride.feet.entries()){
  const knee=[f.kx,f.ky+dy,f.kz];
  line([f.hx,f.hy+dy,f.hz],knee,.015,edge);
  const tip=[f.x,f.y+dy,f.z];
  if(i%7===6){
   line(knee,tip,.022,plate);
   line(tip,[f.x+.035*L*cos(f.yaw),tip[1]+.018*L,f.z+.035*L*sin(f.yaw)],.009,edge);
  }else line(knee,tip,.009,plate);
 }
}
