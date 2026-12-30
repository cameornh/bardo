import {houseLots} from './mound-huts.js';
import {sitesNear} from './mound-survey.js';

// Section through the same bent wall as the thatch panels. Tabulate the
// curved half-profile once rather than intersecting individual roof splats
// or consulting the visible tiles. Doors go all the way to the floor.
export function windScreen(h){
 const a=h.length-h.overhang,b=h.depth-h.overhang,depth=[];
 for(let i=0;i<=128;i++){
  let t=i/128;
  for(let j=0;j<4;j++)t-=(t*(1+h.swell*(1-t*t))-i/128)/(1+h.swell*(1-3*t*t));
  depth.push(b*Math.sqrt(Math.max(0,1-t*t))*(1+h.swell*t*t));
 }
 const c=Math.cos(h.angle),s=Math.sin(h.angle);
 function wall(u){
  const x=128*Math.abs(u)/a;
  if(x>=128)return 0;
  const i=Math.floor(x);
  return depth[i]+(x-i)*(depth[i+1]-depth[i]);
 }
 return {a,b,c,s,h,wall};
}

function inside(screen,u,v){
 return Math.abs(v)<screen.wall(u);
}

// A path crosses solid thatch unless it passes through the jambs at
// the wall. Interpolate the actual intersection for oblique door shots.
function blocked(screen,u,v,du,dv,start){
 if(inside(screen,u+du,v+dv)===start)return false;
 const {h}=screen;
 if(Math.min(u,u+du)>h.door||Math.max(u,u+du)<-h.door)return true;
 let lo=0,hi=1;
 for(let k=0;k<7;k++){
  const t=(lo+hi)/2;
  if(inside(screen,u+t*du,v+t*dv)===start)lo=t;else hi=t;
 }
 return Math.abs(u+(lo+hi)*.5*du)>=h.door;
}

const size=32;
export class WindScreens{
 constructor(land){this.land=land;this.tiles=new Map();}
 near(x,z){
  const i=Math.floor(x/size),j=Math.floor(z/size),key=i+j*1048576;
  let result=this.tiles.get(key);
  if(!result){
   const cx=(i+.5)*size,cz=(j+.5)*size;
   result=[];
   // Include a whole transport page, its halo and the lee behind
   // a wall even when the page centre is at a cache tile corner.
   for(const site of sitesNear(this.land,cx,cz,80))for(const h of houseLots(site)){
    if(Math.hypot(h.x-cx,h.z-cz)<h.length+48)result.push(windScreen(h));
   }
   if(this.tiles.size>=128)this.tiles.delete(this.tiles.keys().next().value);
   this.tiles.set(key,result);
  }
  return result;
 }
 // The repeating regional bed is an open boundary, shared by many
 // different sites. Exchange only the exposed fraction with that field.
 // Local transport through openings is resolved separately, below.
 exposure(x,z){
  let open=1;
  for(const q of this.near(x,z)){
   const u=Math.abs((x-q.h.x)*q.c+(z-q.h.z)*q.s);
   const v=Math.abs((z-q.h.z)*q.c-(x-q.h.x)*q.s);
   const d=Math.max(u-q.a,v-q.wall(u));
   open=Math.min(open,Math.max(0,d/.85));
  }
  return open;
 }
 intercept(x,z,y,X,Z,Y){
  for(const q of this.near(x,z)){
   const {h,c,s}=q;
   if(Math.min(y,Y)>h.h+h.eave||Math.max(y,Y)<h.h-.5)continue;
   const u=(x-h.x)*c+(z-h.z)*s,v=(z-h.z)*c-(x-h.x)*s;
   if(blocked(q,u,v,(X-x)*c+(Z-z)*s,(Z-z)*c-(X-x)*s,inside(q,u,v)))return true;
  }
  return false;
 }
 // Work in donor space. Stop an entire saltation hop on the approach
 // if its interpolation stencil would straddle a solid panel. The load
 // then stays on the windward side, including at page boundaries.
 screen(flux,mobile,x0,z0,n,pad,step,wx,wz){
  const width=n-2*pad;
  const offsets=[];
  for(const i of new Set([Math.floor(2*wx),Math.ceil(2*wx)]))
   for(const j of new Set([Math.floor(2*wz),Math.ceil(2*wz)]))offsets.push([i*step,j*step]);
  for(const q of this.near(x0+width*step/2,z0+width*step/2)){
   const {h,c,s}=q,range=q.a+3*h.eave;
   const du=wx*c+wz*s,dv=wz*c-wx*s;
   const hops=offsets.map(([x,z])=>[x*c+z*s,z*c-x*s]);
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const dx=x0+(i-pad)*step-h.x,dz=z0+(j-pad)*step-h.z;
    if(dx*dx+dz*dz>range*range)continue;
    const u=dx*c+dz*s,v=dz*c-dx*s,start=inside(q,u,v);
    let pass=1;
    if(start){
     // Backtrace an incoming door jet. Friction on the floor attenuates
     // its transport over a few opening widths, also in a through draft.
     const side=Math.sign(dv);
     const path=side?(q.wall(h.door*.5)+side*v)/Math.abs(dv):Infinity;
     const jamb=Math.abs(u-path*du)/h.door;
     pass=path>=0&&jamb<1?(1-jamb*jamb)*Math.exp(-path/h.door):0;
    }else{
     // Leeward recovery behind a finite-height obstacle.
     const t=Math.min(3*h.eave,Math.max(0,dx*wx+dz*wz));
     if(t>0&&inside(q,u-t*du,v-t*dv)&&blocked(q,u,v,-t*du,-t*dv,false)){
      let lo=0,hi=t;
      for(let k=0;k<6;k++){
       const d=(lo+hi)*.5;
       if(inside(q,u-d*du,v-d*dv))hi=d;else lo=d;
      }
      pass=lo/(3*h.eave);
     }
    }
    if(pass)for(const [a,b] of hops)if(blocked(q,u,v,a,b,start)){pass=0;break;}
    flux[i+j*n]*=pass;
    if(i>=pad&&i<n-pad&&j>=pad&&j<n-pad)mobile[i-pad+(j-pad)*width]*=pass;
   }
  }
 }
}
