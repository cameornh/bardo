import {fluidImpulse,pressure} from './animal-water.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';

const {sin,cos,hypot,min,max,PI}=Math;
const clamp=x=>max(0,min(1,x));
const middle=1,front=0;
const reach=[.104,.327,.286],heights=[.204,.23,.224];
const gravity=9.81;

// Effective vertical line force on both sides of one non-wetting foot.
// Linearize the meniscus over one capillary length. When the film
// breaks, only the submerged body's displacement can bring it back.
export function filmSupport(depth,velocity,length,tension=.072,wetting=.52){
 if(!(tension>0&&depth>=0))return 0;
 const scale=Math.sqrt(tension/(1000*gravity));
 if(depth>scale)return 0;
 return 2*tension*length*wetting*clamp((depth-.004*velocity)/scale);
}

// Local coordinates in body lengths. The midlegs sweep backwards
// through the film then lift to return. The aft pair trails as rudders.
function stepFoot(s,i){
 const j=i%3,side=i<3?-1:1;
 const p=(s.phase+(s.walking&&((i%2)===1)?.5:0))%1;
 const beat=s.walking?.58:.235,t=p<beat?p/beat:(1-p)/(1-beat);
 const sweep=cos(PI*t)*s.drive*(1-.48*side*s.turn);
 const lift=p<beat?0:sin(PI*t)*s.drive;
 const f=j===front?.51:j===middle?.04:-.954;
 const across=j===front?.18:j===middle?.958:.397;
 const depth=s.walking?.23:heights[j]-(s.retract??0);
 return [f+(s.walking?.11:j===middle?.397:0)*sweep,
  -depth+(j===middle||s.walking?.19*lift:0),side*across];
}
function cycle(s,dt,drive,turn){
 s.turn+=(turn-s.turn)*-Math.expm1(-14*dt);
 s.drive+=(drive-s.drive)*-Math.expm1(-17*dt);
 s.phase=(s.phase+dt*(1.44+3.2*s.drive))%1;
}
export function holdStrider(a,dt,burst){
 const s=a.skate;
 s.planted=[];s.contacts=s.grasp=0;s.walking=false;
 s.spin*=Math.exp(-dt*15);
 cycle(s,dt,.35+.64*burst,0);
}

function frame(a,L){
 const c=cos(a.yaw),b=sin(a.yaw);
 const point=(f,y=0,r=0)=>[a.x+L*(f*c-r*b),a.y+L*y,a.z+L*(f*b+r*c)];
 const turn=(a.gazeYaw??0)*(a.gazeWeight??0)*.52;
 const nod=(a.gazePitch??0)*(a.gazeWeight??0)*.55;
 const head=(f,y=0,r=0)=>point(.33+f*cos(turn)-r*sin(turn),y+f*nod,f*sin(turn)+r*cos(turn));
 return {point,head};
}

// Symmetric two-link IK to the wet or planted end. The outer segment
// lying lengthwise in the film provides the actual supporting line.
export function striderPose(a){
 const L=a.size*(a.sizeScale??1),s=a.skate,{point,head}=frame(a,L),legs=[];
 for(let i=0;i<6;i++){
  const j=i%3,side=i<3?-1:1;
  const root=point([.258,.095,-.074][j],-.025,.061*side);
  const [f,y,r]=stepFoot(s,i);
  const foot=s.planted[i]??point(f,y,r);
  const [x,b,z]=foot.map((v,k)=>v-root[k]),d=hypot(x,b,z)||1e-9,rho=hypot(x,z)||1e-9;
  const k=Math.sqrt(max(0,(L*[.207,.57,.504][j])**2-.25*d*d))/d;
  const knee=[root[0]+x*(.5-k*b/rho),root[1]+.5*b+k*rho,root[2]+z*(.5-k*b/rho)];
  const theta=a.yaw+side*(j===middle?1.85:j===front?-.29:2.87);
  const tip=[foot[0]+L*reach[j]*cos(theta),foot[1],foot[2]+L*reach[j]*sin(theta)];
  legs.push({root,knee,foot,tip});
 }
 return {point,head,legs};
}

// Solve tangential velocity at the foot against the effective mass of
// the moving body and water column. Angular reaction is about the body's
// centre. Without an active sweep, the impulse dissipates relative energy.
function traction(a,s,m,I,cell,x,z,dx,dz,rate,dt){
 const u=a.vx+dx-s.spin*z-(cell?.u??0),v=a.vz+dz+s.spin*x-(cell?.w??0);
 const lever=(x*v-z*u)/(hypot(u,v)||1);
 const inv=1+lever*lever/I;
 const k=-Math.expm1(-rate*dt*inv)/inv;
 const j=fluidImpulse(a,m,cell,-u*k,0,-v*k,k);
 s.spin+=(x*j.dz-z*j.dx)/I;
}

export function surfaceStride(a,dt,ctx,drive,turn){
 const s=a.skate,size=dimensions(a),L=size.l,m=animalMass(a,size);
 // Effective radius of gyration includes the extended legs.
 const I=(L*.455)**2,bed=a.bed=ctx.land.height(a.x,a.z);
 const level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 const wet=level>bed,flow=wet?(ctx.flow??ctx.sea?.flow?.(a.x,a.z)):null;
 const cell=wet?(ctx.exchange?.at(a.x,a.z,level,bed,flow)??
  {u:flow?.x??0,v:flow?.y??0,w:flow?.z??0,mass:Infinity,jx:0,jy:0,jz:0}):null;
 const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
 if(!(h>0))return;
 const tension=ctx.surfaceTension??.072;
 // Use a tangent plane across the few centimetres spanned by the feet.
 // Large steps of the waterline can actually inundate the body.
 const initial=a.surface??level;
 for(let k=0;k<n;k++){
  const water=initial+(level-initial)*(k+1)/n;
  const c=cos(a.yaw),b=sin(a.yaw);
  const last={...s};
  s.walking=a.y-bed<=.235*L&&bed>=water-.10*L;
  cycle(s,h,drive,turn);
  const immersion=wet?clamp(.5+(water-a.y)/size.h):0;
  // Draw the legs up when immersed so the nonwetting tarsi can
  // meet the meniscus again as the body floats back to the interface.
  s.retract??=0;
  s.retract+=(.145*immersion-s.retract)*-Math.expm1(-h*24);
  const buoyant=immersion*1000/(a.densityKgM3??1000);
  let normal=0,ground=-Infinity;
  s.contacts=s.grasp=0;
  // Reverse left/right order on alternate solves to cancel the
  // small yaw bias of sequential contact impulses.
  s.reverse=!s.reverse;
  for(let q=0;q<6;q++){
   const i=s.reverse?(q+3)%6:q,prev=stepFoot(last,i);
   const j=i%3,[f,y,r]=stepFoot(s,i),x=L*(f*c-r*b),z=L*(f*b+r*c);
   const footY=a.y+y*L,dy=(y-prev[1])*L/h;
   const down=footY<=bed+.00001;
   const load=down||!wet?0:filmSupport(water-footY,a.vy+dy-cell.v,L*reach[j],tension);
   let planted=s.planted[i];
   if(!down)s.planted[i]=null;
   else{
    if(!planted||hypot(a.x+x-planted[0],a.z+z-planted[2])>.055*L)
     planted=s.planted[i]=[a.x+x,bed,a.z+z];
    ground=max(ground,bed-y*L);
   }
   if(!load&&!down)continue;
   s.contacts++;
   if(load&&j===front)s.grasp++;
   normal+=load;
   const sweep=(f-prev[0])*L/h;
   const rate=down?26:(j===middle?23:j===front?.74:1.56)*clamp(6*load/(m*gravity));
   traction(a,s,m,I,down?null:cell,x,z,sweep*c,sweep*b,rate,h);
  }
  const support=m*gravity*buoyant+normal;
  a.vy+=h*(support/m-gravity);
  pressure(cell,h*support);
  if(immersion){
   const drag=-Math.expm1(-h*immersion*(43+180*Math.abs(a.vy-cell.v)));
   fluidImpulse(a,m,cell,(cell.u-a.vx)*drag,(cell.v-a.vy)*drag,(cell.w-a.vz)*drag,drag);
  }
  a.x+=h*a.vx;a.z+=h*a.vz;a.y+=h*a.vy;
  if(a.y<ground){a.y=ground;a.vy=max(0,a.vy);}
  a.yaw+=h*s.spin;
  s.spin*=Math.exp(-h*(.55+immersion*12));
 }
 a.surface=level;
 a.speed=hypot(a.vx,a.vz);
}
