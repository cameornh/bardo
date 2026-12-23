import {crabForms} from './crab-form.js';
import {buildBodyBasis} from './coastal-kinematics.js';
import {aperturePose,housePose,whorls,whorlTint} from './hermit-house.js';
import {shellSurface} from './sketch-fauna/shell.js';

const ivory=[.876,.799,.599],ink=[.025,.014,.009];
const tint=(c,k)=>c.map(v=>v*k);
const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);

export function drawHermit(a,out,pixels,density,underwater,oval,segment){
 const {len:d,form,seed,spiral,color}=a.hermit.home;
 const L=a.len*a.sizeScale,detail=pixels>39,mid=pixels>12;
 const {compact,stalk=.252}=crabForms[a.speciesId]??{};
 const b=buildBodyBasis(a,{});
 const axis=(f,h,s)=>[f*b.fx+h*b.ux+s*b.lx,f*b.fy+h*b.uy+s*b.ly,f*b.fz+h*b.uz+s*b.lz];
 function point(f,h,s){
  const [x,y,z]=axis(f,h,s);
  return [a.x+x,a.y+y,a.z+z];
 }
 function body(p,l,r,w,c,rough=.51){
  const e=oval(out,...p,...axis(l,0,0),...axis(0,0,w),r/w,...c,density,.083,underwater,rough);
  if(e)e.micro=true;
  return e;
 }
 function line(p,q,r,c){
  segment(out,...p,...q,r*L,...c,density,.09,underwater,1,.49);
  if(out.length)out.at(-1).micro=true;
 }
 const [x,y,z]=housePose(a);
 if(spiral){
  for(const [f,u,w,v] of whorls(d)){
   const e=body(point(x+f*d,y,z),u*d,v*d,w*d,whorlTint(color,f!==0,d),.68);
   if(e)e.mottle=true;
  }
 }else if(pixels>6){
  const rotate=p=>axis(d*p[0],d*p[1],d*p[2]);
  for(const row of shellSurface(form,seed,pixels>90?2:mid?1:0)){
   const [f,h,s]=row.p,side=rotate(row.b);
   const e=oval(out,...point(x+d*f,y+d*h,z+d*s),...rotate(row.a),...side,
    d*row.thickness/Math.hypot(...side),...row.color,density,.062,underwater,.72);
   if(!e)break;
   [e.nx,e.ny,e.nz]=axis(...row.normal);
   e.bend=row.bend;e.etch=row.etch;e.skin=e.micro=true;
  }
 }else body(point(x,y+.12*d,z),.42*d,.4*d,.36*d,[.74,.61,.51]);
 const {t,target,spread}=aperturePose(a,point);
 if(!t)return;
 // Larger animals invest more of the reach in the chelae. Pigmentation
 // and the width of the pale longitudinal marks develop with carapace
 // length, independently of when the next shell becomes available.
 const u=Math.max(0,Math.min(1,Math.log(L/.023)/Math.log(.104/.023)));
 const adult=u*u*(3-2*u);
 const olive=mix(compact?[.149,.197,.098]:[.127,.209,.079],[.173,.159,.104],adult);
 const ochre=mix(compact?[.192,.259,.131]:[.183,.268,.096],[.373,.205,.107],adult);
 const chest=mix([.565,.256,.092],[.373,.205,.107],adult);
 const reach=.71+.29*adult;
 const fold=p=>t===1?p:mix(target,p,t);
 const local=(u,h,w)=>fold(point(L*u,L*h,L*w));
 const span=L*spread;
 body(local(.077,-.038,0),.36*span,.194*span,.32*span,olive);
 body(local(.355,.018,0),.172*span,.161*span,.292*span,chest);
 if(!a.crabRig)return;
 const joint=(f,name)=>fold([f[name+'X'],f[name+'Y'],f[name+'Z']]);
 function striped(p,q,r,c){
  line(p,q,r,c);
  if(!detail||adult<.04)return;
  const flank=axis(0,.88*r*L,0);
  const stripe=t=>p.map((v,i)=>v+(q[i]-v)*t+flank[i]);
  line(stripe(.08),stripe(.91),r*(.06+.35*adult),mix(c,ivory,adult));
 }
 for(const f of a.crabRig.legs){
  const hip=joint(f,'hip'),knee=joint(f,'knee'),foot=joint(f,'foot');
  if(compact){
   // A continuous outer edge over the two solved links, with a plump toe.
   line(hip,knee,.072,olive);
   line(knee,foot,.069,ochre);
   continue;
  }
  if(!mid){line(hip,foot,.044,olive);continue;}
  striped(hip,knee,.058,olive);
  striped(knee,foot,.041,ochre);
  if(detail)body(knee,.039*L,.038*L,.038*L,ochre);
 }
 for(const f of a.crabRig.claws){
  const elbow=joint(f,'el'),tip=joint(f,'tip');
  if(compact){
   line(joint(f,'sh'),elbow,.076,olive);
   line(elbow,tip,.063,ochre);
  }else{
   striped(joint(f,'sh'),elbow,.065,olive);
   striped(elbow,tip,.081*reach,ochre);
   body(tip,.102*L*reach,.096*L*reach,.086*L*reach,tint(ochre,.81));
  }
  if(!mid)continue;
  if(!compact)for(const side of [-1,1]){
   const digit=(u,h,w)=>axis(u*L*reach*t,h*L*reach*t,w*L*reach*t).map((v,i)=>v+tip[i]);
   const bend=digit(.102,side*.055,0);
   line(digit(.02,side*.04,0),bend,.043*reach,ochre);
   line(bend,digit(.16,side*(.013+.06*(f.open??.12)),0),.025*reach,mix(ochre,ivory,.33+.67*adult));
  }
  const s=f.side,look=a.gazeWeight??0;
  const yaw=s*.28+.58*(a.gazeYaw??0)*look,pitch=.79+.46*(a.gazePitch??0)*look;
  const eyeReach=stalk*Math.cos(pitch);
  const eye=local(.395+eyeReach*Math.cos(yaw),.069+stalk*Math.sin(pitch),s*.13+eyeReach*Math.sin(yaw));
  striped(local(.395,.069,s*.13),eye,.032,ochre);
  const r=span*(compact?.029:.042);
  body(eye,r,r*1.05,r,ink,.14);
  if(detail&&!compact){
   const base=local(.455,.063,s*.175),bend=local(.61,.164,s*.302);
   line(base,bend,.014,ochre);
   line(bend,local(.947,.248,s*.588),.007,ochre);
  }
 }
}
