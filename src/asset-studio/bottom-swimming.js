import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse} from './animal-water.js';
import {power,exert} from './wildlife-defence.js';

const {sin,cos,atan2,hypot,PI,min,max,exp}=Math;
const clamp=(x,l,h)=>min(h,max(l,x));

// A driven posterior wave against water. Local transverse drag is normal
// to the bent tail. Its forward projection, not the beat clock, propels
// the body. Velocities and link offsets survive pauses and a held stroke.
export function finStroke(a,h,effort,across,turn){
 const L=2*a.size;
 const s=a.fishSpine??={driven:true,swimPhase:a.phase??0,nodes:[0,1,2,3].map(()=>({offset:0,velocity:0}))};
 s.swimPhase=(s.swimPhase+h*2*PI*(1.5+3.2*effort))%(2*PI);
 let thrust=0,side=0;
 for(let i=1;i<=3;i++){
  const q=s.nodes[i],limit=L*[0,.015,.056,.135][i];
  const demand=limit*(effort*sin(s.swimPhase-1.54*i)-.17*turn);
  const lateral=q.velocity+across;
  const drag=-2.4*lateral*Math.abs(lateral)/L;
  q.velocity+=h*(2850*(demand-q.offset)-48*q.velocity+drag);
  const offset=q.offset+q.velocity*h;
  q.offset=clamp(offset,-limit,limit);
  if(offset!==q.offset)q.velocity=0;
  const slope=3*(q.offset-s.nodes[i-1].offset)/L;
  // The narrow peduncle drives a broad fin, adding effective area
  // behind the last joint. Most of the resistance acts there.
  const reaction=drag*(i===3?2.7:1)/(1+slope*slope);
  thrust+=slope*reaction;
  side+=reaction;
 }
 return {thrust,side};
}

// A moving grazer trims to a changing bed clearance. A point feeder
// brakes with paired fins to hold its mouth over a single small target.
export function swimNearBed(v,dt,ctx,escape,destination,goal,skim){
 const L=2*v.size;
 const dx=escape?v.escapeX:destination.x-v.x;
 const dz=escape?v.escapeZ:destination.z-v.z;
 const distance=hypot(dx,dz),heading=destination===v&&!escape?v.yaw:atan2(dz,dx);
 const half=skim?.halfHeight??.14,lip=skim?.lip??.402;
 const surfaceMargin=skim?.halfHeight==null?.21:half+.07,room=skim?.halfHeight==null?.29:2*half+.01;
 const approach=skim?.pace??(goal?clamp((distance/L-.47)*3,0,1):1);
 const dive=goal?clamp(1.5-distance/L,0,1):0;
 const flow=ctx.sea?.flow?.(v.x,v.z);
 const ticks=Math.ceil(dt*120),h=dt/ticks;
 v.vx??=0;v.vz??=0;v.vy??=0;v.turn??=0;v.pitch??=0;
 v.surface=ctx.sea?.height?.(v.x,v.z)??ctx.seaLevel;
 v.bed=ctx.land.height(v.x,v.z);
 const tracking=skim?.submergence!=null||skim?.trackBed;
 const depth=skim?.depth??(escape?.93:goal?.151+.44*(1-dive):.78+.21*cos(v.route*4));
 const mass=tracking?animalMass(v):0;
 const water=tracking?ctx.exchange?.at(v.x,v.z,v.surface,v.bed,flow):null;
 const wet=tracking?clamp((v.surface-Math.max(v.bed,v.y-half*L))/(2*half*L),0,1):clamp((v.surface-v.bed)/(.32*L),0,1);
 const effort=wet*power(v)*(escape?1:skim?.drive??(.07+.51*approach));
 if(!escape)exert(v,.085*effort*effort,dt);
 for(let i=0;i<ticks;i++){
  const c=cos(v.yaw),s=sin(v.yaw);
  const error=atan2(sin(heading-v.yaw),cos(heading-v.yaw));
  const turn=clamp(error*2,-1,1);
  const current=tracking?1:.45;
  const vx=v.vx-(water?.u??flow?.x??0)*current,vz=v.vz-(water?.w??flow?.z??0)*current;
  const along=c*vx+s*vz,across=c*vz-s*vx;
  const fin=finStroke(v,h,effort,across,turn);
  // Bilateral steering torque and braking from spread pectorals.
  const brake=goal?1-approach:0;
  // At low speed the paired fins can scull in either direction.
  // Trim the snout over the prey, up to the fins' available force.
  const trim=wet*brake*power(v);
  const surge=clamp(16*(dx*c+dz*s-lip*L)-7*along,-.4,.4);
  const sway=clamp(16*(dz*c-dx*s)-7*across,-.4,.4);
  const forward=wet*fin.thrust+trim*surge-(.54+.74*Math.abs(along)/L)*along;
  const lateral=.16*wet*fin.side+trim*sway-3.2*across;
  v.turn+=h*(wet*(turn*(escape?42:22)-.14*fin.side/L)-7*v.turn);
  v.yaw+=h*v.turn;
  const du=h*(forward*c-lateral*s),dw=h*(forward*s+lateral*c);
  if(tracking){
   // Thrust, braking and lift react against the same moving water.
   // The vertical trim point stays below the surface. When released in
   // air the body falls until it actually meets water or the bottom.
   const target=skim.trackBed?min(v.surface-surfaceMargin*L,v.bed+depth*L):
    max(v.bed+.18*L,v.surface-skim.submergence*L);
   const lift=clamp(54*(target-v.y),-3,3)-11*(v.vy-(water?.v??flow?.y??0));
   fluidImpulse(v,mass,water,wet*du,wet*h*lift,wet*dw,wet*h*3.2);
   v.vy-=(1-wet)*h*9.81;
  }else{v.vx+=du;v.vz+=dw;}
  const x=v.x+v.vx*h,z=v.z+v.vz*h;
  const floor=ctx.land.height(x,z);
  if(floor+room*L<v.surface&&floor<v.y){v.x=x;v.z=z;v.bed=floor;}
  else v.vx=v.vz=0;
  v.pitch+=(1-exp(-6*h))*((skim?.pitch??.226*dive)-v.pitch);
  if(tracking){
   v.y+=h*v.vy;
   if(v.y<v.bed+half*L){v.y=v.bed+half*L;v.vy=max(0,v.vy);}
   continue;
  }
  const clearance=skim?.clearance??(.124+.024*dive);
  const target=min(v.surface-.21*L,v.bed+depth*L);
  v.vy+=h*(wet*clamp(54*(target-v.y),-3,3)-11*v.vy-(1-wet)*9.81);
  const y=v.y+h*v.vy;
  v.y=max(v.bed+clearance*L,min(v.surface-.15*L,y));
  if(y!==v.y)v.vy=0;
 }
 v.speed=hypot(v.vx,v.vz);
 // A fish dropped in air is still visible while it falls.
 v.visibility=tracking?1:wet;
}
