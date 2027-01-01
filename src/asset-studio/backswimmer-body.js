import {fluidImpulse,pressure} from './animal-water.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {levelAt} from './swale-surface.js';

const {cos,sin,hypot,max,min,abs,exp,PI}=Math;
const sat=x=>min(1,max(0,x));
const sides=[-1,1];

// Local y points up, including on an inverted swimmer.
// Fold the hairs on the recovery stroke. The legs sweep about the hip
// in a plane inclined by the animal, with a shorter inside stroke.
function paddle(s,side){
 const swing=(s.arc??.83)*s.drive*(1-side*s.turn*.52);
 const sweep=swing*cos(s.phase)-.13;
 const f=sin(sweep),r=cos(sweep),up=sin(s.incline),fore=cos(s.incline);
 const scale=s.reach??1;
 const point=(along,out)=>[-.114+along*fore*scale,(s.hipY??.032)+along*up*scale,side*((s.hipZ??.104)+out*scale)];
 const joint=(l,bend)=>point(f*l-r*bend,r*l+f*bend);
 return {root:point(0,0),knee:joint(.32,-.064),foot:joint(.665,.006),
  tip:joint(.955,.085),spread:sat(.5+2.4*sin(s.phase))};
}
export function frame(a,L){
 const c=cos(a.yaw),b=sin(a.yaw),u=cos(a.oars.pitch),v=sin(a.oars.pitch);
 const point=(f,y=0,r=0)=>[a.x+L*((f*u-y*v)*c-r*b),a.y+L*(y*u+f*v),a.z+L*((f*u-y*v)*b+r*c)];
 const turn=(a.gazeYaw??0)*(a.gazeWeight??0)*.56;
 const nod=((a.gazePitch??0)-a.oars.pitch)*(a.gazeWeight??0)*.5;
 const head=(f,y=0,r=0)=>{
  const x=f*cos(nod)-y*sin(nod);
  return point(.32+x*cos(turn)-r*sin(turn),f*sin(nod)+y*cos(nod),x*sin(turn)+r*cos(turn));
 };
 return {point,head};
}
export function hindLeg(s,side,point){
 const o=paddle(s,side);
 return {root:point(...o.root),knee:point(...o.knee),foot:point(...o.foot),tip:point(...o.tip),spread:o.spread};
}
export function backswimmerPose(a){
 const {point,head}=frame(a,a.size*(a.sizeScale??1)),s=a.oars,legs=[];
 for(const side of sides){
  // The front pair close toward the beak. Middle legs reach ahead
  // and out to intercept small prey, independently of the oars.
  const open=1-s.grip;
  legs.push({root:point(.265,.064,.073*side),knee:point(.385,.172,.166*side),
   foot:point(.49,.194,side*(.045+.091*open)),tip:point(.462,.106,side*(.017+.071*open))},
   {root:point(.086,.065,.099*side),knee:point(.125,.147,.32*side),
    foot:point(.339,.177,side*(.24+.12*open)),tip:point(.412,.15,side*(.153+.18*open))});
  legs.push(hindLeg(s,side,point));
 }
 return {point,head,legs};
}
function stroke(s,h,drive,turn,incline){
 const gain=1-exp(-h*13);
 s.turn+=(turn-s.turn)*gain;
 s.drive+=(drive-s.drive)*gain;
 s.incline+=(incline-s.incline)*gain;
 s.phase=(s.phase+2*PI*h*(s.hz??9.4)*s.drive)%(2*PI);
 s.grip+=(+(s.hold>0)-s.grip)*gain;
 s.hold=max(0,s.hold-h);
}
// Exchange with the atmosphere only through the tip of the abdomen.
// Residual gas remains after usable oxygen declines.
function breathe(s,y,L,h,water){
 const tail=y+L*((s.ventY??.086)*cos(s.pitch)-(s.ventX??.47)*sin(s.pitch));
 const vent=sat(.5+(tail-water)/(.035*L));
 s.air=sat(s.air+(1-s.air)*(1-exp(-h*8*vent))-h*(1-vent)*(.045+.14*s.drive*s.drive));
}
export function holdOars(a,dt,burst,surface=a.surface){
 breathe(a.oars,a.y,a.size*(a.sizeScale??1),dt,surface);
 stroke(a.oars,dt,.35+.64*burst,0,0);
 a.oars.spin*=exp(-dt*14);
}

// Centre of effort of the fringed distal leg, relative to the body.
// Finite differencing includes inclination, steering and stroke reversal.
function blade(s,side){
 const {foot:f,tip:t,spread}=paddle(s,side),c=cos(s.pitch),b=sin(s.pitch);
 const u=(f[0]+t[0])*.5,v=(f[1]+t[1])*.5;
 return {x:c*u-b*v,y:b*u+c*v,z:(t[2]+f[2])*.5,spread};
}
function bladeDrag(a,m,h,L,c,b,cell,water,side,prev){
 const s=a.oars,p=blade(s,side);
 const wet=sat(.5+(water-a.y-L*p.y)/(.035*L));
 if(!wet)return;
 const f=L*((p.x-prev.x)/h-s.spin*p.z),r=L*((p.z-prev.z)/h+s.spin*p.x);
 const u=a.vx-cell.u+c*f-b*r,v=a.vy-cell.v+L*(p.y-prev.y)/h,w=a.vz-cell.w+b*f+c*r;
 // Implicit quadratic drag on the blade. Include its moment arm in
 // the effective inverse mass so a free animal can yaw and coast.
 const area=L*L*(.0015+(s.bladeArea??.043)*p.spread)*wet;
 const k=h*.5*1000*1.36*area*hypot(u,v,w)/m;
 const arm=p.x*(c*w-b*u)-p.z*(c*u+b*w);
 const response=k/(1+k*(2+arm*arm/(.165*(u*u+v*v+w*w+1e-12))));
 return {u,v,w,arm,response};
}

export function row(a,dt,ctx,drive,turn,incline){
 if(!(dt>0))return;
 const size=dimensions(a),L=size.l,m=animalMass(a,size),s=a.oars;
 const bed=a.bed=ctx.land.height(a.x,a.z),level=levelAt(ctx,a.x,a.z);
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z);
 const cell=level>bed?(ctx.exchange?.at(a.x,a.z,level,bed,flow)??
  {u:flow?.x??0,v:flow?.y??0,w:flow?.z??0,mass:Infinity,jx:0,jy:0,jz:0}):null;
 const n=Math.ceil(dt*120),h=dt/n;
 for(let k=0;k<n;k++){
  const water=a.surface+(level-a.surface)*(k+1)/n;
  const c=cos(a.yaw),b=sin(a.yaw),left=blade(s,-1),right=blade(s,1);
  const depth=hypot(size.h*cos(s.pitch),L*sin(s.pitch));
  const wet=cell?sat(.5+(water-a.y)/depth):0;
  breathe(s,a.y,L,h,water);
  const gas=s.capacity*(.39+.61*s.air);
  const buoyancy=9.81*wet*1000*(1+gas)/a.densityKgM3;
  a.vy+=h*(buoyancy-9.81);
  pressure(cell,m*h*buoyancy);
  // Trim follows the buoyant pocket, aft of and above the mass centre.
  const restoring=wet*9.81*gas/(L*.11);
  s.nod-=h*restoring*(.04*cos(s.pitch)+.132*sin(s.pitch));
  s.nod*=exp(-h*(.7+11*wet));
  s.pitch+=h*s.nod;
  stroke(s,h,drive,turn,incline);
  if(cell){
   // Sample both legs before applying either impulse. A symmetric
   // stroke in still water cannot spin the animal.
   const pair=[bladeDrag(a,m,h,L,c,b,cell,water,-1,left),bladeDrag(a,m,h,L,c,b,cell,water,1,right)];
   for(const j of pair)if(j){
    const gain=j.response/(1+j.response*m/cell.mass);
    fluidImpulse(a,m,cell,-j.u*gain,-j.v*gain,-j.w*gain);
    s.spin-=j.arm*gain/(L*.165);
   }
   const u=cell.u-a.vx,v=cell.v-a.vy,w=cell.w-a.vz;
   const drag=h*wet*(4+(.5*1000/m)*size.w*(size.h*hypot(u,w)+.88*L*abs(v)));
   const response=drag/(1+drag);
   fluidImpulse(a,m,cell,u*response,v*response,w*response,response);
  }
  a.yaw+=h*s.spin;
  s.spin*=exp(-h*(.6+wet*13));
  a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;
  const floor=bed+.5*depth;
  if(a.y<=floor){
   a.y=floor;a.vy=max(0,a.vy);
   const loss=exp(-h*24);
   a.vx*=loss;a.vz*=loss;s.spin*=loss;
  }
 }
 a.surface=level;
 a.speed=hypot(a.vx,a.vz);
}
