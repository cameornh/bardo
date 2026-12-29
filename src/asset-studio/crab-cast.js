import {crabMolts} from './crab-development.js';
import {clubFrame} from './sketch-fauna/eyed-crab.js';
import {clawPose,crabForms} from './crab-form.js';
import {createCrabRig} from './coastal-kinematics.js';
import {carapace,clawTip,swimmerLimbs} from './raft-limbs.js';

const {sin,cos,hypot,PI}=Math;
// Fit thin strips over a lifted dorsal plate. The empty limb sheaths
// retain the reach of the previous instar, folded flat as the cast settles.
export function crabCast(c,bed,rows){
 const fork=c.speciesId==='mudbean';
 const w=fork?c.len*.748:c.width,l=fork?c.len*.41:c.len,h=fork?c.len*.31:c.height;
 const C=cos(c.yaw),S=sin(c.yaw);
 const turn=(u,v,t)=>[u*C-t*S,v,u*S+t*C];
 const pigment=(c.color??[.3,.21,.12]).map((v,i)=>.37*v+[.46,.352,.226][i]);
 function patch([x,y,z],a,side,depth,k){
  rows.push({cx:c.x+x,cy:bed+y,cz:c.z+z,a,side,depth,
   r:pigment[0]*k,green:pigment[1]*k,b:pigment[2]*k});
 }
 function tube(x,z,u,v,r){
  const d=hypot(u-x,v-z)||1;
  patch([(x+u)/2,0,(z+v)/2],[(u-x)*.59,0,(v-z)*.59],
   [(z-v)*r/d,0,(u-x)*r/d],r*.6,.82);
 }
 if(c.legs){
  // A single domed plate, lifted along its rear edge, above the
  // collapsed underside. Use the living ellipsoid's normal gradients.
  const [rx,ry,rz]=carapace,tilt=.31;
  patch(turn(.055*w,0,0),turn(.238*w,0,0),turn(0,0,.398*w),.014*w,.91);
  patch(turn(0,.69*ry*w,0),turn(rx*w*cos(tilt),-rx*w*sin(tilt),0),
   turn(0,0,rz*w),.02*w,1);
  const cap=rows.at(-1);
  [cap.nx,cap.ny,cap.nz]=turn(sin(tilt),cos(tilt),0);
  cap.bend=[ry/rx,ry/rz,0,0];
 }else for(let i=0;i<11;i++){
  const t=PI*((i+.5)/11-.5);
  patch(turn(0,h*(.1+.52*cos(t)),w*.49*sin(t)),turn(l*(.31+.19*cos(t)),-h*.115,0),
   turn(0,-h*.118*sin(t),w*.111*cos(t)),w*.017,.94+.09*cos(t*3));
 }
 if(c.legs){
  function span([x,,z],[u,,v],r,scale=w){
   const p=turn(x*scale,0,z*scale),q=turn(u*scale,0,v*scale);
   tube(p[0],p[2],q[0],q[2],r*w);
  }
  for(const [hip,knee,toe] of c.legs){
   span(hip,knee,.038,1);span(knee,toe,.026,1);
  }
  for(const side of [-1,1]){
   const {spine,arm:[a,b,d],paddle:[e,f,g]}=swimmerLimbs(side,c);
   span(...spine,.042);
   span(a,b,.061);span(b,d,.056);
   span(d,[.53,0,.43*side],.09);
   span([.53,0,.43*side],clawTip(side,0),.031);
   span(e,f,.042);span(f,g,.045);
   patch(turn((g[0]-.071)*w,0,g[2]*w),turn(.159*w,0,0),turn(0,0,.09*w),.012*w,.88);
  }
 }else if(crabMolts[c.speciesId]?.clubbed){
  const frame=clubFrame(c);
  for(const leg of frame.feet){
   const [x,,z]=turn(leg.hip,0,leg.hipZ),[u,,v]=turn(leg.f,0,leg.z);
   tube(x,z,u,v,.043*l);
  }
  for(const side of [-1,1]){
   const [x,,z]=turn(.285*l,0,side*.412*l),[u,,v]=turn(.285*l+.94*frame.tailSpan,0,side*(.412*l+.34*frame.tailSpan));
   tube(x,z,u,v,.052*l);
   patch([u,0,v],turn(frame.padLength,0,0),turn(0,0,frame.tailRadius),.061*l,.88);
  }
 }else if(fork){
  for(const s of [-1,1])for(let i=-1;i<=1;i++){
   const [x,,z]=turn(i*.21*l,0,s*.32*w),[u,,v]=turn(i*.45*l,0,s*.56*w);
   tube(x,z,u,v,.04*w);
  }
 }else{
  // Hermits keep chelipeds from settlement. Their cast contains
  // flattened palm and finger sheaths as well as walking leg sheaths.
  const hermit=!!crabForms[c.speciesId]?.housed;
  if(hermit)for(const s of [-1,1]){
   const p=clawPose({},w*.5,l*.5,h*.5,s,false,1,0,0,0,crabForms[c.speciesId]);
   const [x,,z]=turn(p.shF,0,p.shS),[u,,v]=turn(p.elF,0,p.elS),[f,,b]=turn(p.tpF,0,p.tpS);
   tube(x,z,u,v,.056*w);tube(u,v,f,b,.084*w);
   for(const sign of [-1,1]){
    const [dx,,dz]=turn(.125*l,0,sign*.035*w);
    tube(f,b,f+dx,b+dz,.034*w);
   }
  }
  const rig=createCrabRig({...c,hermit,x:0,y:h*.92,z:0,lifeStage:'juvenile',crabStage:c.stage,sizeScale:1});
  for(const f of rig.legs){
   tube(f.hipX,f.hipZ,f.kneeX,f.kneeZ,.054*w);
   tube(f.kneeX,f.kneeZ,f.footX,f.footZ,(f.isPaddle?.085:.033)*w);
  }
 }
}
