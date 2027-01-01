import {seekBlade,poseBlade} from './arrow-shrimp.js';
import {stepStride} from './ground-stride.js';
import {aboveBlade,grazerFrame,onBlade,segmentPoint} from './meadow-frame.js';
import {notice} from './animal-attention.js';
import {power} from './wildlife-defence.js';
import {aerobicScope,bedById,handlingTime} from './coastal-bed-stocks.js';
import {bedExposure} from './coastal-bed-life.js';
import {surveyMeals} from './coastal-bed-meals.js';

const {sin,cos,min,max,hypot,atan2,abs}=Math;
const length=a=>a.len*a.sizeScale;
// A longer lever takes more time to sweep through the same angle.
export const strokeRate=(a,s)=>s.browse.strokeRate*Math.sqrt(s.span/length(a));
const distance=(u,v)=>hypot(u.x-v.x,u.y-v.y,u.z-v.z);
const foodKey=a=>a.foodSector??a.sectorKey;
const canopy=(a,ctx)=>ctx.ecology.canopyAt(foodKey(a),a.bedY,ctx.alongWorldFn?.(ctx.land,a.x,a.z)??a.homeAlong);
const clamp=(v,h)=>min(h,max(-h,v));

export function startBrowser(a,land){
 const t=bedById.get(a.speciesId).browse;
 a.densityKgM3=t.density;
 a.bodyMaterial='crab-chitin';
 a.bed??=a.bedY;
 a.browse??={clasp:!!t.clasp,blade:null,support:null,scan:0,bite:0,eyes:[0,0]};
 if(!a.stride)stepStride(a,0,{land},null,grazerFrame(a));
}

// Local shelter is the part of the silhouette screened by a nearby span.
// Effective width falls off with separation. Project the same living span
// again at encounter time so neither a cut nor a move leaves stale cover.
export function grazerExposure(a,ctx){
 const cover=canopy(a,ctx),b=poseBlade(a.browse.blade,ctx,cover);
 if(!b||a.carried)return 1;
 const L=length(a),d=distance(b,a),W=a.width*a.sizeScale;
 const fraction=min(1,2*b.half/L)*min(1,2*b.w/W)/(1+(d/L)**2);
 return bedExposure(.15+max(0,cover-.15)*fraction);
}

// The front links sweep a narrow track on the leaf. The same solved
// pincers determine access to food, visible tips and collision geometry.
export function pick(a,draw){
 const r=a.browse,b=!a.carried&&r.support,L=length(a),hook=r.clasp;
 const reach=bedById.get(a.speciesId).browse.reach*L;
 const p=(f,y,w)=>segmentPoint(a,L*f,L*y,L*w);
 let contacts=0;
 for(const side of [-1,1]){
  const stroke=sin(a.gait+side*1.8);
  const root=hook?p(.293,.044,side*.03):p(.159,-.06,side*.148);
  let tip=hook?p(.614+.071*stroke,.106,side*.115):p(.777+.057*stroke,-.166,side*.365);
  if(b){
   const along=hook?.48*L:(root.x-b.x)*b.fx+(root.y-b.y)*b.fy+(root.z-b.z)*b.fz;
   const end=onBlade(b,clamp(along+L*.071*stroke,b.half),side*min(b.w,L*.052));
   const d=distance(root,end),forward=(end.x-root.x)*cos(a.yaw)+(end.z-root.z)*sin(a.yaw);
   if(d<reach*.994&&d>reach*.12&&forward>-.11*L){
    tip=end;contacts++;
   }
  }
  if(draw)draw(root,tip,reach,side,stroke);
 }
 return contacts*.5;
}

function accessible(a,s,ctx){
 if(!a.browse.bite||!a.stride.contacts||a.ashore||a.carried||
    (s.browse.clasp&&!a.stride.onAxis))return 0;
 const e=ctx.ecology,key=foodKey(a);
 const air=max(0,e.foodAt('marineOxygen',key)-.02);
 const film=max(0,e.foodAt(s.food,key)-.02);
 return a.browse.bite*aerobicScope(air)*handlingTime(s,canopy(a,ctx)-.15,film);
}

function seek(a,ctx,height){
 const r=a.browse;
 if(!ctx.land.barrierRunup)return;
 r.blade=seekBlade(ctx.land,a.x,a.bedY+height,a.z,ctx,height*.45);
 r.scan=1.1+.46*cos(a.phase);
}

// Hold the stance with finite contact forces. Travel sideways or back up
// while facing a reachable blade. Exposure and loss of grip leave the body
// to the same current, weight and bed reaction as any other walking animal.
export function browseMeadow(a,dt,ctx,s,water,escape){
 const L=length(a),r=a.browse,frame=grazerFrame(a),cover=canopy(a,ctx);
 const wet=water>a.bedY+frame.base,alert=escape!=null;
 r.scan-=dt;
 if(!wet||cover<=.15||alert)r.blade=null;
 // Reconsider an inaccessible span from the current footing.
 if(wet&&cover>.15&&!alert&&r.scan<=0&&!a.stride.onAxis&&(!r.blade||!r.bite))
  seek(a,ctx,r.clasp?max(frame.base,a.y-a.bedY):.45*L);
 let b=poseBlade(r.blade,ctx,cover);
 if(!b||b.y>water||distance(a,b)>max(.27,3*L)){
  b=r.blade=null;
 }
 r.support=b;
 let heading=a.yaw,facing=heading,speed=0;
 if(alert){
  facing=escape;heading=escape;speed=3.1*s.speed*power(a);
 }else if(b){
  const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);
  facing=atan2(dz,dx);
  const gap=d-L*s.browse.stance;
  heading=facing+(gap<0?Math.PI:0);
  speed=min(s.speed,abs(gap)*4);
  const target=onBlade(b,min(b.half,.33*L));
  notice(a,r.blade.id,'food',target.x,target.y,target.z,.55,ctx.time,.48);
 }else{
  const left=a.yaw+.79,right=a.yaw-.79;
  const bed=t=>ctx.land.height(a.x+L*cos(t),a.z+L*sin(t));
  heading=facing=wet?a.yaw+.51*sin(a.gait*.35+a.phase):bed(left)<bed(right)?left:right;
  speed=s.speed*(wet?.66:.32);
 }
 stepStride(a,dt,ctx,{heading,facing,speed,escaping:alert,strip:r.clasp&&b},frame);
 a.speed=hypot(a.vx,a.vz);
 a.bedY=a.bed;a.ashore=a.y>=water;
 a.falling=!a.stride.contacts&&a.y>a.bed+frame.base+.04*L;
 a.gait+=dt*strokeRate(a,s);
 const w=a.gazeWeight??0;
 for(let i=0;i<2;i++){
  const sign=i*2-1;
  const look=clamp((a.gazeYaw??0)*w-sign*.37*w+.23*sin(a.gait*.41+3*i)*(1-w),.8);
  r.eyes[i]+=(look-r.eyes[i])*-Math.expm1(-12*dt);
 }
 r.bite=pick(a);
 const ration=accessible(a,s,ctx);
 a.state=a.stateLabel=a.falling?(a.ashore?'falling':'sinking'):alert?'escaping':a.ashore?'seeking water':
  ration?'grazing':a.stride.onAxis?'clinging':'searching';
 if(a.ashore)a.energy=max(0,a.energy-dt*.002);
 return ration;
}

// Conditional on an occupied meadow, take a local span at a sampled
// feeding height. Settle the legs and eyes with live mechanics. Integrate
// meals already paid for in the regional history only at first survey.
export function settleBrowser(a,s,land,ecology,seaLevel,bladeCuts,opening=true){
 const ctx={land,ecology,seaLevel,bladeCuts},L=length(a),r=a.browse;
 const height=r.clasp?.093+.044*sin(a.phase):.45*L;
 seek(a,ctx,height);
 const b=poseBlade(r.blade,ctx,canopy(a,ctx));
 if(b&&b.y<seaLevel){
  if(r.clasp){
   Object.assign(a,aboveBlade(b,L*s.browse.stance),{yaw:b.yaw});
  }else{
   const dx=L*s.browse.stance;
   a.x=b.x-dx*cos(a.yaw);a.z=b.z-dx*sin(a.yaw);
  }
  a.bedY=a.bed=land.height(a.x,a.z);
  if(!r.clasp)a.y=a.bedY+.5*a.height*a.sizeScale;
  a.stride=null;
  startBrowser(a,land);
  if(r.clasp)a.stride.pitch=-b.pitch;
 }
 let total=0;
 for(let i=-15;i<=0;i++){
  ctx.time=i/30;
  total+=browseMeadow(a,1/30,ctx,s,seaLevel,null);
 }
 // Start at the last full day of residence, retaining the fraction of
 // this day. A common cutoff synchronises otherwise independent meals.
 if(opening)surveyMeals(a,ctx,()=>total/16,strokeRate(a,s),24+a.age%24);
}
