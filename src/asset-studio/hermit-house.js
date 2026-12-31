import {earlyHermit,crabAnatomy} from './crab-form.js';
import {shellFit} from './sketch-fauna/shell.js';
import {grainMass,looseGrain} from './shore-bedload.js';

const {cos,sin}=Math;
// Whorl radius and the opening at the foot of the basal bulb. The folded
// abdomen must pass through the opening. Lengths are metres. The spiral's
// size parameter is the grain length used by emitShell.
export const foldedRadius=length=>.196*length;
const abdomen=foldedRadius(1);
// Widening aperture relative to the spire during gastropod growth.
export const spiralFit=len=>len*(.1+2.75*len)/abdomen;
export const spiralLength=fit=>(Math.sqrt(.01+11*fit*abdomen)-.1)/5.5;
export function spiralHouse(len,color=[.8,.72,.6]){
 return {len,spiral:true,color,fit:spiralFit(len),mass:grainMass(len,.6*len,1.53)};
}
export function bulbHouse(len,form,seed){
 const {mouth}=shellFit(form,seed);
 return {len,form,seed,fit:mouth*len/abdomen,mass:grainMass(len,.095*len,1.45)};
}
export function address(g){
 return g.stoneId??(g.x+','+g.z);
}
export function occupied(eco,g){
 return !!((g?.whorl||g?.emptyShell)&&eco?.crabCuticle?.claimed?.[address(g)]);
}

// Relinquishing a house transfers the mineral body, independently of
// shedding cuticle. Keep its shape seed, capacity and dry mass unchanged.
export function abandon(a,life){
 const home=a.hermit?.home;
 if(!home||!life||!Number.isFinite(a.x+a.z))return false;
 const events=life.empties??=[];
 const yaw=a.yaw??0,d=.45*home.len;
 events.push({...home,x:a.x-d*cos(yaw),z:a.z-d*sin(yaw),yaw,serial:(events.at(-1)?.serial??0)+1});
 if(events.length>128)events.shift();
 a.hermit.home=null;a.shellFit=null;
 return true;
}

// A short, inflated whorl grades into a longer spire. The housing keeps
// its proportions and mineral colours across tenants. Size never changes
// with the crab. Fit and mass still use the measured aperture and grain.
export function whorls(d){
 const q=Math.max(0,Math.min(1,(d-.023)/.039)),g=q*q*(3-2*q);
 return [[0,.49+.085*g,.451-.091*g,.376-.076*g],
  [-.49-.19*g,.267+.093*g,.221-.041*g,.204-.054*g]];
}
export function whorlTint(color,spire,d=.023){
 // Retain more of the olive outer coat on the smallest whole shells.
 // Color follows the mineral case even when it is lying empty.
 const coat=Math.max(0,Math.min(1,(.023-d)/.006));
 const mineral=spire?[.98,1.02,1.03]:[.43,.46,.47];
 const organic=spire?[.73,.78,.7]:[.322,.32,.284];
 return color.map((v,i)=>v*(mineral[i]+coat*(organic[i]-mineral[i])));
}
export function appendWhorl(tile,land,shell,append){
 const {x,z,len,yaw,serial,color,mass}=shell,baseH=land.height(x,z);
 const sx=(land.height(x+.04,z)-baseH)/.04,sz=(land.height(x,z+.04)-baseH)/.04;
 const grain=looseGrain(len,.6*len,1.53,{nx:-sx,ny:1,nz:-sz},land.shoreDistance(x,z)>135);
 const g={x,z,baseH,id:tile.groups.length,indices:[],itemIndices:[tile.items.length],fixed:false,
  mass,r:len*1.4,grain,whorl:shell,stoneId:'whorl:'+x+','+z+':'+serial};
 const c=cos(yaw),s=sin(yaw);
 for(const [u,l,w,h] of whorls(len)){
  const dx=c*u*len,dz=s*u*len;
  append(tile.ellipsoids,g,x+dx,baseH+sx*dx+sz*dz+h*len,z+dz,
   [c*l*len,(sx*c+sz*s)*l*len,s*l*len,-s*w*len,(sz*c-sx*s)*w*len,c*w*len,
    -sx*h*len,h*len,-sz*h*len],...whorlTint(color,u!==0,len),.38,24,0);
 }
 tile.groups.push(g);
 tile.items.push({x,y:baseH+.3*len,z,r:g.r,anchor:g,materialId:'spiral-shell',label:'Spiral shell'});
 return g;
}

// The first hermit model measured both the crab and its house in
// half body lengths. Match its broad .72-radius bulb to the actual
// occupied whorl. A molt alone cannot enlarge the borrowed house.
export function firstHouse(d,scale=d){
 const l=whorls(d)[0][1]*scale/.72;
 return {l,w:.78*l,h:.72*l};
}

// Clearance of the mineral part in the same upright pose as the
// contact envelope. Include the offset from the centre of the torso.
export function caseClearance(a,size){
 const {len:d,spiral,form,seed}=a.hermit.home;
 const [x,y,z]=housePose(a);
 function include(u,v,w,l,h,b){
  size.l=Math.max(size.l,2*(Math.abs(x+d*u)+d*l));
  size.h=Math.max(size.h,.58*a.height*a.sizeScale+y+d*(v+h));
  size.w=Math.max(size.w,2*(Math.abs(z+d*w)+d*b));
 }
 if(earlyHermit(a)){
  const {l,w,h}=firstHouse(d,1);
  include(0,0,0,.72*l,.82*h,.84*w);
  include(-.46*l,.34*h,.18*w,.42*l,.2*h+.48*w,.66*w);
 }else if(spiral)for(const [u,l,b,h] of whorls(d))include(u,0,0,l,h,b);
 else for(const path of shellFit(form,seed).tubes)for(const [u,v,w,r] of path)include(u,v,w,r,r,r);
 return size;
}

// Fraction of the soft body outside the lip. Approach the tucked pose
// faster than the exploratory reach back onto the substrate.
export function exposure(a){
 const t=a.hermit?.extension??(a.retracted?0:1);
 return t*t*(3-2*t);
}
export function stepAperture(a,dt){
 const m=a.hermit;
 if(!m||!(dt>0))return;
 const t=m.extension??(a.retracted?1:0);
 const urgent=a.shellWait>0||a.fear>.28||a.carried;
 const duration=(a.retracted?(urgent?.21:.54):.86)*
  Math.sqrt(Math.max(.5,a.sizeScale));
 m.extension=Math.max(0,Math.min(1,t+(a.retracted?-dt:dt)/duration));
}

// Fold exposed reaches toward the aperture. The terminal, concealed
// portion is unresolved. The same map applies to limb contact and skin.
export function aperturePose(a,point){
 const t=exposure(a);
 const {spiral,len:d,form,seed}=a.hermit.home;
 const [x,y,z]=housePose(a);
 const pivot=spiral?null:shellFit(form,seed).pivot;
 const target=pivot?point(x+d*pivot[0],y+d*pivot[1],z+d*pivot[2]):point(x,y,z);
 // As the appendages close, their spread tends to the folded diameter.
 const packed=2*abdomen;
 return {t,target,spread:packed+(1-packed)*t};
}

// Translation from thorax centre to the mineral body's local origin.
// A folded animal drops the case to the substrate.
export function housePose(a){
 const home=a.hermit.home,L=a.len*a.sizeScale,d=home.len;
 const t=exposure(a);
 const lift=t*.032*L-(1-t)*.58*a.height*a.sizeScale;
 if(earlyHermit(a)){
  const {l,h}=firstHouse(d);
  const rest=.82*h-.58*a.height*a.sizeScale;
  return [-.14*l,rest+t*.15*L,0];
 }
 if(home.spiral){
  // A small thorax can fit far inside the last whorl. In an extended
  // stance the lip must clear the eye stalks. Both clearance and drawing
  // measure this from the actual case, even after a change of shell.
  const [,radius,,height]=whorls(d)[0],lip=crabAnatomy(a)?.lip;
  const back=lip==null?.17*L:Math.max(.17*L,radius*d-lip*L);
  return [-back,lift+height*d,0];
 }
 const {sole,pivot}=shellFit(home.form,home.seed);
 // Keep the front of the folded abdomen at the shoulder as the
 // internal chamber widens around it.
 return [-Math.max(.2*L,.38*d*pivot[3])-d*pivot[0],lift-d*sole,-d*pivot[2]];
}
