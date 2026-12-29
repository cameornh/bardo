// Yielding bed under a resolved rigid footprint. The shell has one
// translation and rotation. Local depths follow from that pose, never
// from a collection of independently sinking material points.
import {resistance} from './pore-stress.js';
import {advanceRotation,inertia} from './patch-load.js';

// Each support has a different bed elevation. Express each as the
// altitude of the body's common datum at first contact. The original
// insertion of the mesh into its birth plane remains the zero of depth.
export function bearingTop(s,shape,bed,changed=false){
 if(!changed&&shape.x===s.px&&shape.z===s.pz)return shape.top;
 shape.x=s.px;shape.z=s.pz;shape.top=-Infinity;shape.rest=false;
 for(const p of shape.points){
  p.bed=bed(s.px+p.dx,s.pz+p.dz);
  p.top=p.bed-p.y;
  shape.top=Math.max(shape.top,p.top);
 }
 return shape.top;
}

function sample(s,p,soil){
 const x=s.px+p.dx,z=s.pz+p.dz;
 const level=soil.sim.pondSea.height(x,z),bed=p.bed;
 const column=soil.column(x,z,bed,level,s,p);
 return {x,z,level,bed,column,p};
}

// On a dry, motionless footprint the existing rigid ground constraint
// suffices. Continue checking the outer supports as the water table moves.
export function restingOnFirmBed(s,shape,soil){
 if(!shape.rest||s.lift||s.embed||s.speed||s.vy||s.wx||s.wy||s.wz||s.sx*s.sx+s.sz*s.sz>.08)return false;
 if(soil.sim.pondSea.height(s.px,s.pz)>s.top)return false;
 return !shape.points.some(p=>sample(s,p,soil).column);
}

export function startBearing(s,shape,soil,bed,dt,landing=false){
 if(!shape||!dt)return;
 bearingTop(s,shape,bed);
 const sites=shape.points.map(p=>sample(s,p,soil));
 if(landing&&!sites.some(a=>a.column))return;
 const area=1/(s.invMass*1000*s.relativeDensity*s.thickness);
 return {sites,area,dt,landing,height:shape.height,soil,bed};
}

// Exterior water and the pore mixture occupy complementary slices.
// Apply both at their centres of pressure. On a landing the free-flight
// integrator has already included weight and exterior water for this step.
export function applyBearing(s,seat,contacts,fixed,up,origin){
 const {soil,area,dt,landing,sites}=seat;
 const {gravity,fluidDensity}=soil.law;
 const h=s.thickness;
 const weight=landing?0:gravity*dt/s.invMass;
 let lift=0,loss=0;
 for(const a of sites){
  const {p,column,bed,level}=a;
  const face=area*p.area,r=Math.sqrt(face/Math.PI);
  const depth=p.top-s.floor,buried=Math.max(0,depth-(column?.drop??0));
  const free=Math.max(0,Math.min(h-buried,level-bed+Math.min(depth,column?.drop??0)));
  const f=column&&resistance(column,r,h,depth);
  const j=dt*face*((landing?0:gravity*fluidDensity*free)+(f?.buoyancy??0));
  lift+=j;
  s.wx-=inertia(s)*j*p.arm.z;s.wz+=inertia(s)*j*p.arm.x;
  const c=a.contact={a:s,b:fixed,armA:p.arm,armB:origin,normal:up,bed:true,
   bias:Math.max(0,(column?.drop??0)-depth)/dt};
  if(f){
   // Void above a seat can close freely. Once in contact, only the
   // thickness of loose sediment is available before the firm stratum.
   c.foot={j:0,limit:dt*face*(f.bearing+f.slide),drag:dt*face*f.drag,
    rate:Math.max(0,column.depth-buried)/dt};
   loss+=face*f.drag*Math.min(1,buried/r);
  }
  contacts.push(c);
 }
 seat.own=Math.max(0,weight-lift-s.vy/s.invMass);
 s.vy+=(lift-weight)*s.invMass-(s.sinkSpeed||0);
 const keep=1/(1+dt*s.invMass*loss);
 s.vx*=keep;s.vz*=keep;s.wx*=keep;s.wy*=keep;s.wz*=keep;
}

// Aggregate over the water tick, never over solver iterations. Track
// the whole reaction locally and only the additional load for the film.
export function recordBearing(s,seat,loads,stack){
 if(!loads)return;
 const {sites,own,area,dt}=seat;
 let row=loads.get(s);
 if(!row)loads.set(s,row={j:0,x:0,z:0});
 const pads=row.pads??=new Map();
 const sum=sites.reduce((v,a)=>v+a.contact.load,0);
 const extra=stack&&sum>0?Math.max(0,1-own/sum):0;
 for(const {p,x,z,column,contact} of sites){
  const j=contact.load;
  if(!j)continue;
  row.j+=j*extra;row.x+=j*extra*x;row.z+=j*extra*z;
  if(!column)continue;
  let pad=pads.get(p.id);
  if(!pad)pads.set(p.id,pad={j:0,x:0,z:0,area:0,own:0,slip:0});
  pad.j+=j;pad.x+=j*x;pad.z+=j*z;
  pad.area+=j*area*p.area;
  if(!seat.landing)pad.own+=j*(1-extra);
  pad.slip+=dt*Math.hypot(s.vx+s.wy*p.arm.z-s.wz*p.arm.y,s.vz+s.wx*p.arm.y-s.wy*p.arm.x);
 }
}

export function finishBearing(s,seat,footprint,turned){
 const {soil,dt,landing,sites,bed}=seat;
 // Do not move a resting footprint across a material interface on
 // roundoff left by the iterative velocity solve.
 if(Math.hypot(s.vx,s.vz)<1e-9)s.vx=s.vz=0;
 if(s.radius*Math.hypot(s.wx,s.wy,s.wz)<1e-9)s.wx=s.wy=s.wz=0;
 if(!landing){
  s.px=(seat.x??s.px)+dt*s.vx;s.pz=(seat.z??s.pz)+dt*s.vz;
  if(!turned){
   if(seat.start){s.rotation.copy(seat.start);s.angle=seat.angle;}
   advanceRotation(s,dt);
  }
 }
 const shape=footprint(s);
 // Rotation changes which part is lowest. Keep the integrated pivot
 // altitude, allowing the downhill lip to bury while the other rises.
 const top=bearingTop(s,shape,bed);
 let depth=top-s.floor+shape.height-seat.height-dt*s.vy;
 let drop=0;
 const first=shape.points[0];
 const now=first===sites[0].p&&s.px+first.dx===sites[0].x&&s.pz+first.dz===sites[0].z?
  sites:shape.points.map(p=>sample(s,p,soil));
 for(const {p,column} of now){
  depth=Math.min(depth,top-p.top+(column?column.depth+column.drop:0));
  drop+=p.area*(column?.drop??0);
 }
 if(Math.abs(depth)<1e-8)depth=0;
 s.top=top;s.embed=Math.max(0,depth);s.bedDrop=Math.min(s.embed,drop);
 s.floor=s.top-s.embed;s.lift=Math.max(0,-depth);
 s.sinkSpeed=s.embed&&Math.abs(s.vy)>1e-8?-s.vy:0;
 if(!s.lift)s.vy=0;
 shape.rest=!s.embed&&!s.lift&&!s.wx&&!s.wy&&!s.wz&&!s.vx&&!s.vz;
 seat.sites=now;
 soil.displaceSites(s,seat);
}
