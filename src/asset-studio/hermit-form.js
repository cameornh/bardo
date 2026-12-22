import {buildBodyBasis} from './coastal-kinematics.js';
import {housePose,whorls} from './hermit-house.js';
import {shellSurface} from './sketch-fauna/shell.js';

const olive=[.173,.159,.104],ochre=[.373,.205,.107],ivory=[.876,.799,.599],ink=[.025,.014,.009];
const tint=(c,k)=>c.map(v=>v*k);

export function drawHermit(a,out,pixels,density,underwater,oval,segment){
 const {len:d,form,seed,spiral,color}=a.hermit.home;
 const L=a.len*a.sizeScale,detail=pixels>39,mid=pixels>12;
 const b=buildBodyBasis(a,{});
 const axis=(f,h,s)=>[f*b.fx+h*b.ux+s*b.lx,f*b.fy+h*b.uy+s*b.ly,f*b.fz+h*b.uz+s*b.lz];
 function point(f,h,s){
  const [x,y,z]=axis(f,h,s);
  return [a.x+x,a.y+y,a.z+z];
 }
 function body(p,l,r,w,c,rough=.51){
  const e=oval(out,...p,...axis(l,0,0),...axis(0,0,w),r/w,...c,density,.083,underwater,rough);
  if(e)e.micro=true;
 }
 function line(p,q,r,c){
  segment(out,...p,...q,r*L,...c,density,.09,underwater,1,.49);
  if(out.length)out.at(-1).micro=true;
 }
 const [x,y,z]=housePose(a);
 if(spiral){
  for(const [f,u,w,v] of whorls)body(point(x+f*d,y,z),u*d,v*d,w*d,tint(color,f?.82:1));
  if(detail)for(let i=0;i<4;i++){
   const f=-.14-.194*i,h=(.369-.049*i)*d;
   body(point(x+f*d,y,z),d*.057,h*.86,h,tint(color,.49+.067*i));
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
 if(a.retracted)return;
 const local=(u,h,w)=>point(L*u,L*h,L*w);
 body(local(.077,-.038,0),.36*L,.194*L,.32*L,olive);
 body(local(.355,.018,0),.172*L,.161*L,.292*L,ochre);
 if(!a.crabRig)return;
 const joint=(f,name)=>[f[name+'X'],f[name+'Y'],f[name+'Z']];
 function striped(p,q,r,c){
  line(p,q,r,c);
  if(!detail)return;
  const flank=axis(0,.88*r*L,0);
  const stripe=t=>p.map((v,i)=>v+(q[i]-v)*t+flank[i]);
  line(stripe(.08),stripe(.91),r*.41,ivory);
 }
 for(const f of a.crabRig.legs){
  const hip=joint(f,'hip'),knee=joint(f,'knee'),foot=joint(f,'foot');
  if(!mid){line(hip,foot,.044,olive);continue;}
  striped(hip,knee,.058,olive);
  striped(knee,foot,.041,ochre);
  if(detail)body(knee,.039*L,.038*L,.038*L,ochre);
 }
 for(const f of a.crabRig.claws){
  const elbow=joint(f,'el'),tip=joint(f,'tip');
  striped(joint(f,'sh'),elbow,.065,olive);
  striped(elbow,tip,.081,ochre);
  body(tip,.102*L,.096*L,.086*L,tint(ochre,.72));
  if(!mid)continue;
  for(const side of [-1,1]){
   const digit=(u,h,w)=>axis(u*L,h*L,w*L).map((v,i)=>v+tip[i]);
   const bend=digit(.102,side*.055,0);
   line(digit(.02,side*.04,0),bend,.043,ochre);
   line(bend,digit(.16,side*(.013+.06*(f.open??.12)),0),.025,ivory);
  }
  const s=f.side,look=a.gazeWeight??0;
  const yaw=s*.28+.58*(a.gazeYaw??0)*look,pitch=.79+.46*(a.gazePitch??0)*look;
  const reach=.252*Math.cos(pitch);
  const eye=local(.395+reach*Math.cos(yaw),.069+.252*Math.sin(pitch),s*.13+reach*Math.sin(yaw));
  striped(local(.395,.069,s*.13),eye,.032,ochre);
  body(eye,.042*L,.044*L,.042*L,ink,.14);
  if(detail){
   const base=local(.455,.063,s*.175),bend=local(.61,.164,s*.302);
   line(base,bend,.014,ochre);
   line(bend,local(.947,.248,s*.588),.007,ochre);
  }
 }
}
