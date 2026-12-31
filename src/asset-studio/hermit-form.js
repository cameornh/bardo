import {crabForms,chelaLength,chelaRadius,toeRadius,earlyHermit,crabAnatomy} from './crab-form.js';
import {buildBodyBasis} from './coastal-kinematics.js';
import {aperturePose,firstHouse,exposure,housePose,whorls,whorlTint} from './hermit-house.js';
import {shellSurface} from './sketch-fauna/shell.js';

const ivory=[.876,.799,.599],ink=[.025,.014,.009];
const tint=(c,k)=>c.map(v=>v*k);
const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);

function hermitAxes(a,level=false){
 const b=buildBodyBasis(level?{yaw:a.yaw}:a,{});
 const axis=(f,h,s)=>[f*b.fx+h*b.ux+s*b.lx,f*b.fy+h*b.uy+s*b.ly,f*b.fz+h*b.uz+s*b.lz];
 function point(f,h,s){
  const [x,y,z]=axis(f,h,s);
  return [a.x+x,a.y+y,a.z+z];
 }
 return {axis,point};
}

// Original nine primitives from 68daadd, shared with the old scene and
// hand queries. The live animal supplies the occupied whorl independently
// of body length. A molt alone cannot enlarge a borrowed shell.
export function firstHermit(a,body,out,oval,segment,dens,uw,detail){
 const young=earlyHermit(a),rig=young?a.crabRig:null;
 const {axis,point}=hermitAxes(a,!young);
 if(young){
  const {width,height,span}=crabAnatomy(a),l=.5*span*a.len*a.sizeScale;
  body={l,w:l*width,h:l*height};
 }
 const {l,w,h}=young?firstHouse(a.hermit.home.len):body;
 const [x,y,z]=young?housePose(a):[-.14*l,.16*h,0];
 const target=point(x,y,z);
 const ext=young?exposure(a):a.retracted?0:1;
 // Preserve the original palette on a pale whorl and carry the mineral
 // tint with a replacement house.
 const pigment=c=>c.map((v,i)=>v*a.hermit.home.color[i]/[.8,.72,.6][i]);
 const bulb=young?pigment([.36,.30,.22]):a.color,spire=young?pigment([.58,.50,.36]):a.accent;
 oval(out,...target,...axis(.72*l,.12*h,0),...axis(0,0,.84*w),.82*h/Math.max(1e-4,.84*w),
  ...bulb,.97*dens,.07,uw,.46,.02,0,.02);
 segment(out,...point(-.28*l,y+.14*h,0),...point(-.92*l,y+.54*h,.36*w),
  .48*w,...spire,.96*dens,.07,uw,.92,.48,.02,0,.02);
 if(!ext)return;
 const {l:hl,w:hw,h:ht}=body;
 const fold=p=>ext===1?p:mix(target,p,ext);
 const head=.42*hl;
 oval(out,...fold(point(head,-.06*ht,0)),...axis(.24*hl*ext,0,0),...axis(0,0,.44*hw),
  .65,.74,.38,.22,.94*dens,.07,uw,.36,.04,0,.01);
 if(!detail)return;
 // One tapered stroke per limb. Attach to the planted contacts, falling
 // back to the old local landmarks only before the solver's first step.
 const joint=(leg,key)=>[leg[key+'X'],leg[key+'Y'],leg[key+'Z']];
 for(const side of [-1,1]){
  const c=chelaLength(side),claw=rig?.claws.find(f=>f.side===side);
  const posed=claw&&claw.open!=null;
  const sh=posed?joint(claw,'sh'):point(head,-.12*ht,.28*side*hw);
  const tip=posed?joint(claw,'tip'):point(head*(1+c),-.59*ht,.48*side*hw);
  segment(out,...fold(sh),...fold(tip),chelaRadius(hw,side),.34,.36,.20,.92*dens,.07,uw,.85,.34,.04,0,0);
  for(let k=0;k<2;k++){
   const leg=rig?.legs.find(f=>f.index===k&&f.side===side);
   const swing=leg?0:Math.sin((a.phase||0)*10+k*2.1+side*1.4)*hl*.22;
   const f=head-hl*k*.18+swing;
   const hip=leg?joint(leg,'hip'):point(f,-.10*ht,.26*side*hw);
   const foot=leg?joint(leg,'foot'):point(f-.12*hl,-.84*ht,(.95+k*.12)*side*hw);
   segment(out,...fold(hip),...fold(foot),toeRadius(hw),.26,.30,.17,.90*dens,.07,uw,.9,.38,.02,0,0);
  }
 }
}

export function drawHermit(a,out,pixels,density,underwater,oval,segment){
 const {len:d,form,seed,spiral,color}=a.hermit.home;
 const L=a.len*a.sizeScale,detail=pixels>39,mid=pixels>12;
 if(earlyHermit(a))return firstHermit(a,null,out,oval,segment,density,underwater,mid);
 const {compact,stalk=.252}=crabForms[a.speciesId]??{};
 const {axis,point}=hermitAxes(a);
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
 const banded=a.speciesId==='bay-hermit-crab';
 const olive=banded?[.325,.216,.114]:mix(compact?[.149,.197,.098]:[.127,.209,.079],[.173,.159,.104],adult);
 const ochre=banded?[.54,.39,.213]:mix(compact?[.192,.259,.131]:[.183,.268,.096],[.373,.205,.107],adult);
 const chest=banded?[.66,.54,.32]:mix([.565,.256,.092],[.373,.205,.107],adult);
 const reach=banded?.91:.71+.29*adult;
 const fold=p=>t===1?p:mix(target,p,t);
 const local=(u,h,w)=>fold(point(L*u,L*h,L*w));
 const span=L*spread;
 body(local(.077,-.038,0),.36*span,.194*span,.32*span,olive);
 body(local(.355,.018,0),.172*span,.161*span,.292*span,chest);
 if(!a.crabRig)return;
 const joint=(f,name)=>fold([f[name+'X'],f[name+'Y'],f[name+'Z']]);
 function striped(p,q,r,c){
  if(banded&&detail){
   const base=mix(p,q,.19),end=mix(p,q,.73);
   line(p,base,r,olive);
   line(base,end,r,mix(c,ivory,.53));
   line(end,q,r*.94,c);
   return;
  }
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
  const palm=banded&&f.side>0?1.43*reach:reach;
  if(compact){
   line(joint(f,'sh'),elbow,.076,olive);
   line(elbow,tip,.063,ochre);
  }else{
   striped(joint(f,'sh'),elbow,.065,olive);
   striped(elbow,tip,.081*palm,ochre);
   body(tip,.102*L*palm,.096*L*palm,.086*L*palm,banded?mix(ochre,ivory,.34):tint(ochre,.81));
  }
  if(!mid)continue;
  if(!compact)for(const side of [-1,1]){
   const digit=(u,h,w)=>axis(u*L*palm*t,h*L*palm*t,w*L*palm*t).map((v,i)=>v+tip[i]);
   const bend=digit(.102,side*.055,0);
   line(digit(.02,side*.04,0),bend,.043*palm,ochre);
   line(bend,digit(.16,side*(.013+.06*(f.open??.12)),0),.025*palm,banded?ivory:mix(ochre,ivory,.33+.67*adult));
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
