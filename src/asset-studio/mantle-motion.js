import {fluidImpulse,pressure} from './animal-water.js';
import {animalMass} from './wildlife-anatomy.js';
import {power} from './wildlife-defence.js';
import {floorBelow,bodyClearance} from './wildlife-routes.js';
import {barriers,blocked} from './wildlife-barriers.js';

const {min,max,cos,sin,hypot,exp}=Math;
const clamp=(v,lo,hi)=>min(hi,max(lo,v));
const g=9.81;
export function waterline(a,ctx){
 return ctx.waterHeightAtFn?.(ctx.sea,ctx.land,a.x,a.z)??ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
}

// Volume of an ellipsoid below a horizontal plane. The shell can vent
// its buoyancy chamber to the sea. Water inside the flooded part is free
// to circulate, so only the sealed volume displaces water. At neutral
// trim the sealed volume just supports the animal when fully submerged.
export function immersed(y,level,r){
 const t=clamp(.5+.5*(level-y)/r,0,1);
 return t*t*(3-2*t);
}

function mantle(a){
 return a.mantle??={trim:0,rest:false,load:(a.gait??0)/(2*Math.PI),effort:0,
  plant:+!!a.grounded,bendX:0,bendZ:0,lift:0};
}

// Accumulate swimming work in equivalent seconds of sustained propulsion.
// A rest can end early for food or travel. In a trough allow some loss
// of depth before giving up the surface and feeling for the bed.
export function surfaceRest(a,s,dt,level,available){
 a.densityKgM3??=s.mantle.density;
 const m=mantle(a),h=a.height*a.sizeScale;
 const depth=level-a.bedY;
 const recover=m.rest&&immersed(a.y,level,.5*h)<.9;
 m.load=clamp(m.load+dt*(recover?-.1:a.grounded&&!a.speed?-.03:m.effort*.17),0,1);
 m.rest=available&&a.densityKgM3<1000&&depth>h*(m.rest?1.13:1.65)&&(m.rest?m.load>0:m.load>=1);
 return m.rest;
}

// One overdamped bending mode per axis for the loose skirt. Drag is
// measured in the inertial frame, so a turn does not rotate the wake.
function trail(a,m,dt,u,v,w,L,gap){
 const dx=u-a.vx,dz=w-a.vz,rate=Math.sqrt(g/L);
 const k=.22/(.32+hypot(dx,dz)),t=1-exp(-rate*dt);
 m.bendX+=(k*dx-m.bendX)*t;
 m.bendZ+=(k*dz-m.bendZ)*t;
 m.lift+=(clamp((v-a.vy)*.36+.19*hypot(dx,dz),-.08,.29)-m.lift)*t;
 m.plant=clamp(1-(gap/L-.39)/.21,0,1);
}

export function settleMantle(a){
 const m=mantle(a);
 m.effort=m.trim=m.lift=m.bendX=m.bendZ=0;
 m.plant=1;m.rest=false;m.level=null;
 a.vy=0;
}

// One shallow-water sample per animal tick. The short hydrostatic period
// of a small shell needs finer integration than steering or perception.
// speed is effort through water. A drifting animal does no station keeping.
export function swimMantle(a,s,dt,ctx,level,{heading,speed,cruise,rest=false,dive=false,land=false}){
 const m=mantle(a),spec=s.mantle;
 const L=a.len*a.sizeScale,r=.5*a.height*a.sizeScale;
 const bed=floorBelow(ctx.land,a.x,a.z,a.y);
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z);
 const yWet=.5*(max(bed,a.y-r)+min(level,a.y+r));
 const y0=m.level??level;
 const v=flow?.y??clamp((level-y0)/dt,-1,1);
 const c=ctx.exchange?.point(a.x,yWet,a.z,level,bed,flow?.y==null?{...flow,y:v}:flow);
 a.densityKgM3??=spec.density;
 const mass=animalMass(a),rho=a.densityKgM3/1000;
 const n=Math.ceil(dt*max(90,6*Math.sqrt(g/r))),h=dt/n;
 const motor=power(a);
 m.rest=rest;
 if(dive)m.load=min(.48,m.load);
 const rate=rest?spec.trimRate:spec.trimRate*(dive?10:4);
 const angle=heading-a.yaw;
 if(!rest)a.yaw+=clamp(Math.atan2(sin(angle),cos(angle)),-dt*5.2,dt*5.2);
 const thrust=rest?0:speed*motor;
 const f=cos(dive?heading:a.yaw),z=sin(dive?heading:a.yaw);
 const goal=dive?max(bed+r,level-L*2.6):land?bed+r*.81:clamp(cruise,bed+r,max(bed+r,level-r*1.65));
 const y=a.y;
 a.vy??=0;a.vx??=0;a.vz??=0;
 let work=0;
 for(let i=0;i<n;i++){
  const plane=y0+(level-y0)*(i+1)/n;
  const wet=immersed(a.y,plane,r),grip=min(1,wet*2);
  // Open only enough chamber to rise gently while the shell is deep.
  // Expose the full chamber as the water plane cuts the shell.
  const target=rest?min(1,rho*1.18/max(.01,wet)):min(rho,1);
  m.trim=target+((m.trim||min(rho,1))-target)*exp(-h*rate);
  const lift=g*wet*m.trim/rho;
  // Vectorable jet. A submerged animal can dive before turning its
  // shell. The jet loses purchase when the intake leaves the water.
  const fast=dive?.84:land?.32:.25;
  const vy=clamp((goal-a.y)*(dive?11:6),-fast,fast);
  const relative=a.vy-(c?.v??v);
  const jet=rest?0:clamp((vy-relative)*12+spec.drag*vy,-spec.jet,spec.jet)*grip*motor;
  const x=spec.drag*thrust*f*grip,w=spec.drag*thrust*z*grip;
  a.vy+=(lift-g)*h;
  pressure(c,mass*lift*h);
  fluidImpulse(a,mass,c,x*h,jet*h,w*h);
  work+=hypot(jet,x,w)*h;
  const gain=1-exp(-spec.drag*grip*h);
  const vertical=1-exp(-spec.drag*grip*(1+2*(1-wet))*h);
  fluidImpulse(a,mass,c,((c?.u??flow?.x??0)-a.vx)*gain,((c?.v??v)-a.vy)*vertical,((c?.w??flow?.z??0)-a.vz)*gain,max(gain,vertical));
  a.y+=a.vy*h;
  if(a.y<bed+r){a.y=bed+r;a.vy=max(0,a.vy);}
 }
 const field=barriers(ctx.land),radius=bodyClearance(a);
 if(blocked(field,a.x,y,a.z,a.x,a.y,a.z,radius,true)){a.y=y;a.vy=0;}
 const x=a.x+a.vx*dt,b=a.z+a.vz*dt;
 const floor=floorBelow(ctx.land,x,b,a.y);
 if(floor>a.y-r+.16*L||blocked(field,a.x,a.y,a.z,x,max(a.y,floor+r),b,radius,true)){
  a.vx=a.vz=0;a.bedY=bed;
 }else{
  a.x=x;a.z=b;a.bedY=floor;
  if(a.y<floor+r){a.y=floor+r;a.vy=max(0,a.vy);}
 }
 m.level=level;
 m.effort=min(1,work/(dt*s.pace*spec.drag));
 trail(a,m,dt,c?.u??flow?.x??0,c?.v??v,c?.w??flow?.z??0,L,a.y-a.bedY);
 a.ashore=level<=a.bedY;
 a.grounded=a.y<=a.bedY+r+1e-6&&(land||a.ashore);
 a.swimY=a.y;
 a.speed=thrust;
 a.gait+=dt*(.24+4.56*m.effort);
 a.state=a.stateLabel=a.grounded?'resting':dive?'jetting away':rest?(a.y>=level-.15*L?'afloat':'rising'):land?'settling':'swimming';
}
