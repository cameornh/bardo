import {skull,noseString,rake} from './marine-anatomy.js';

const {sin,cos,PI}=Math;
const pearl=[.81,.849,.78],mulberry=[.41,.063,.219],plum=[.169,.032,.17],silver=[.436,.643,.74];

export function oceanBody(a,s,pose,frame,oval,link,detail,surface){
 const {trunk:T}=pose;
 const H=a.height,c=a.color,rig=a.stride;
 if(s.hip){
  const centre=T(-.011,s.shoulder);
  link(T(0,s.hip),centre,.042*H,c);
  link(centre,T(0,s.brow),.032*H,c);
  oval(T(0,s.hip),.036*H,.035*H,.07*H,c,a.yaw);
  oval(centre,.032*H,.028*H,.071*H,c,a.yaw);
  for(const side of [-1,1]){
   let prev=frame.paired(a,side).root;
   for(const q of (side<0?rig.tail:rig.other).nodes){
    link(prev,q,q.r,c);
    oval(q,q.r,q.r,q.r,c);
    prev=q;
   }
  }
  const mask=skull(a,pose,oval,surface);
  if(mask.noseSpan)noseString(a,pose,mask,oval);
  return;
 }
 rake(a,pose,frame,oval,link,surface,detail);
}

export function oceanColony(a,s,p,oval,link,H,W,detail){
 const phase=a.rank*2*PI;
 if(s.form==='cup'){
  const e=oval(p(0,.5,0),W*.503,H*.532,W*.491,a.color,a.yaw,0,1,.5);
  if(e){
   // Extinction in inverse metres, including scattering out of the ray.
   e.seaForm={tag:[W,phase,H,-15],frame:[0,85,0,0],optics:[1.407,.91,.32,0]};
   e.rough=.392;
  }
  return;
 }
 // A flat colony follows the sediment grade. Each strand forks into
 // finer branches and terminates in a cluster of pale growth points.
 const rays=5+Math.floor(a.rank*4);
 oval(p(0,.16,0),W*.346,H*.376,W*.303,a.color,a.yaw,0,.476,.92);
 function vein(x,z,angle,len,r,level){
  const dx=cos(angle)*len,dz=sin(angle)*len;
  oval(p(x+dx*.5,.27,z+dz*.5),W*len*.746,H*.25,W*r*.81,level===2?plum:a.color,a.yaw+angle,0,.94,.49);
  if(detail)oval(p(x+dx*.5,.483,z+dz*.5),W*len*.627,H*.124,W*r*.254,level?mulberry:silver,a.yaw+angle,0,.83,.39);
  x+=dx;z+=dz;
  if(level>0){
   const bend=.58+.37*sin(7*angle+phase);
   vein(x,z,angle+bend,len*.67,r*.62,level-1);
   vein(x,z,angle-.71*bend,len*.82,r*.74,level-1);
  }else oval(p(x,.44,z),W*.023,H*.25,W*.016,silver,a.yaw+angle,0,.9,.29);
 }
 for(let i=0;i<rays;i++){
  const t=i*2*PI/rays;
  vein(0,0,t,.178+.04*cos(t*3+phase),.078,detail?2:1);
  oval(p(.081*cos(t),.46,.081*sin(t)),.08*W,.234*H,.033*W,mulberry,a.yaw+t,0,.82,.49);
 }
 oval(p(0,.54,0),.046*W,.31*H,.046*W,pearl);
}
