import {shellFit} from './shell.js';
import {nose} from './residents.js';

const {cos,sin,min}=Math;

// Sculpt coordinates, in forward/up/lateral body lengths. The shell pivots
// about its basal chamber. Its clearance now comes from the body solve.
export function shellPose(a){
 const form=a.shellForm??0,seed=a.shellSeed??a.id;
 const fit=shellFit(form,seed),{sole,pivot:[x,y,z,r]}=fit;
 const roll=a.shellRoll??0,c=cos(roll),s=sin(roll);
 const rot=([f,h,b])=>[f,h*c-b*s,h*s+b*c];
 const offset=a.stride?.biped?0:.134*(a.retracted?0:a.footExtension??1);
 const base=[0,-.46+offset-sole*c+z*s,z*(1-c)-sole*s];
 const local=p=>rot(p).map((v,i)=>v+base[i]);
 const socket=side=>local([x,y-.68*r,z+side*.30*r]);
 return {form,seed,fit,rot,base,local,socket};
}

export function skipperPose(a){
 const s=a.stride,bow=a.probe?.bow??s?.stoop??0;
 const lean=s?.biped?s.lean:(a.jumping?.30:min(1,(a.speed??0)/.26)*.18)+.94*bow;
 const c=cos(lean),sn=sin(lean);
 const body=([x,h,z])=>[x*c+h*sn,h*c-x*sn,z];
 const forward=.186*bow,bob=-.294*bow;
 const root=(x,h,z)=>[x*c+h*sn+forward,h*c-x*sn+bob,z];
 const weight=a.gazeWeight??0;
 const yaw=(a.gazeYaw??0)*weight,tilt=1.03+(a.gazePitch??0)*weight*.64;
 const eye=side=>{
  const base=root(.076,.375,side*.064);
  const aim=yaw+.29*side;
  const reach=.173*cos(tilt);
  return [base[0]+cos(aim)*reach,base[1]+.173*sin(tilt),base[2]+sin(aim)*reach];
 };
 return {body,root,eye,lean,bob,forward};
}

export function worldPoint(a,[f,h,b]){
 const L=a.len*(a.sizeScale??1),c=cos(a.yaw),s=sin(a.yaw);
 return {x:a.x+L*(c*f-s*b),y:a.y+L*h,z:a.z+L*(s*f+c*b)};
}

export function bodyPoint(a,x,y,z){
 const L=a.len*(a.sizeScale??1),c=cos(a.yaw),s=sin(a.yaw);
 return [((x-a.x)*c+(z-a.z)*s)/L,(y-a.y)/L,((z-a.z)*c-(x-a.x)*s)/L];
}

// A bite can meet the lip below the snout or the fleshy tip itself.
// Use the current inclination, including a partial bow at the waterline.
export function feedingContact(a,prey){
 if(a.probe||a.haulId||a.carried)return;
 const {root}=skipperPose(a),L=a.len*a.sizeScale;
 const edge=(prey.width??prey.len??0)*(prey.sizeScale??1)*.5;
 for(const p of [root(.087,.084,0),root(...nose.bulb)]){
  const q=worldPoint(a,p);
  if(Math.hypot(prey.x-q.x,prey.y-q.y,prey.z-q.z)<=edge+L*nose.radii[0])return q;
 }
}

export function footPath(a,f,toe){
 const end=bodyPoint(a,f.x,f.y,f.z),angle=f.yaw-a.yaw;
 return [bodyPoint(a,f.hx,f.hy,f.hz),bodyPoint(a,f.kx,f.ky,f.kz),end,
  [end[0]+toe*cos(angle),end[1]-.005,end[2]+toe*sin(angle)]];
}
