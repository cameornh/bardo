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
export function spiralHouse(len,color){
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

export const whorls=[[0,.575,.36,.30],[-.68,.36,.18,.15]];
export function appendWhorl(tile,land,shell,append){
 const {x,z,len,yaw,serial,color,mass}=shell,baseH=land.height(x,z);
 const sx=(land.height(x+.04,z)-baseH)/.04,sz=(land.height(x,z+.04)-baseH)/.04;
 const grain=looseGrain(len,.6*len,1.53,{nx:-sx,ny:1,nz:-sz},land.shoreDistance(x,z)>135);
 const g={x,z,baseH,id:tile.groups.length,indices:[],itemIndices:[tile.items.length],fixed:false,
  mass,r:len*1.4,grain,whorl:shell,stoneId:'whorl:'+x+','+z+':'+serial};
 const c=cos(yaw),s=sin(yaw);
 for(const [u,l,w,h] of whorls){
  const dx=c*u*len,dz=s*u*len;
  append(tile.ellipsoids,g,x+dx,baseH+sx*dx+sz*dz+h*len,z+dz,
   [c*l*len,(sx*c+sz*s)*l*len,s*l*len,-s*w*len,(sz*c-sx*s)*w*len,c*w*len,
    -sx*h*len,h*len,-sz*h*len],...color,.38,24,0);
 }
 tile.groups.push(g);
 tile.items.push({x,y:baseH+.3*len,z,r:g.r,anchor:g,materialId:'spiral-shell',label:'Spiral shell'});
 return g;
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
 if(spiral)for(const [u,l,b,h] of whorls)include(u,0,0,l,h,b);
 else for(const path of shellFit(form,seed).tubes)for(const [u,v,w,r] of path)include(u,v,w,r,r,r);
 return size;
}

// Translation from thorax centre to the mineral body's local origin.
// A folded animal drops the case to the substrate.
export function housePose(a){
 const home=a.hermit.home,L=a.len*a.sizeScale,d=home.len;
 const lift=a.retracted?-.58*a.height*a.sizeScale:.032*L;
 if(home.spiral)return [-.17*L,lift+.30*d,0];
 const {sole,pivot}=shellFit(home.form,home.seed);
 // Keep the front of the folded abdomen at the shoulder as the
 // internal chamber widens around it.
 return [-Math.max(.2*L,.38*d*pivot[3])-d*pivot[0],lift-d*sole,-d*pivot[2]];
}
