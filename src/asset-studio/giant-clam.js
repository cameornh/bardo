import {solarGeometry} from './coastal-climate.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {mantleProperties,pearlProperties} from './organism-materials.js';
import {floorBelow} from './wildlife-routes.js';
import {dimensions,animalMass} from './wildlife-anatomy.js';
import {envelope,nearestPoint} from './wildlife-envelope.js';
import {gulfSector} from './wildlife-presence.js';
import {fluidImpulse} from './animal-water.js';
import {cavityLoads,contract,joinValves,releaseValves} from './clam-physiology.js';
import {seat} from './clam-vault.js';
import {mantleTop,seatX,seatZ} from './clam-form.js';

const {abs,min,max,exp,hypot,PI,sqrt}=Math;
const unit=x=>min(1,max(0,x));
export const giantClam={id:'giant-clam',name:'Giant clam'};
export const giantPearl={id:'giant-pearl',name:'Giant pearl'};

// The adult survey covers a strip of the Gulf shelf in metres. Beyond
// this strip the depth field levels out and we have no settlement data.
const attenuation=.135;
export function settlement(e,datum){
 const depth=datum-e.elevation;
 const light=exp(-attenuation*depth);
 return unit((e.salinity-.75)/.20)*unit((depth-6.5)/2)*unit((light-.10)/.14)*
  unit((.14-e.slope)/.10)*(1-unit(e.sandMobility));
}

function opening(light,depth,a){
 const wet=unit(depth/a.height+.5);
 return .61*wet*unit(light*exp(-attenuation*max(depth,0))/130)*unit(1-2.8*a.alarm);
}

function body(type,id,x,y,z,yaw,len,width,height,densityKgM3,materialId){
 // Adults have no locomotor stroke. The substrate takes their load,
 // but there is no bond to it. A free concretion has no motor either.
 return {id,speciesId:type.id,commonName:type.name,shellBody:true,subtidal:true,
  emerged:true,locomotion:{fixed:true},x,y,z,yaw,len,width,height,
  densityKgM3,materialId,vx:0,vy:0,vz:0,carried:false};
}

// Adult boundary population. Constant recruitment and loss during the
// prehistory give an exponential residence time. The first irritation
// nucleates a concretion. Later onset leaves less carbonate to deposit.
// This is a finite mature inventory, not an in-session growth clock.
export function surveyShellBed(land,index,at,rng,subtidalLife=false){
 const bodies=[],datum=land.climate.seaLevelOffset??0;
 const light=solarGeometry(land.climate).globalWm2;
 for(let i=0;i<10;i++){
  // Leave one adult radius between the centre and each survey cell
  // edge, including adjacent cells first visited in a different order.
  const margin=subtidalLife?5:1;
  const offshore=154+30*i+margin+(30-2*margin)*rng();
  const along=index*FAUNA_SECTOR_M+margin+(FAUNA_SECTOR_M-2*margin)*rng();
  const [x,z]=at(land,-offshore,along);
  // Settlement reflects the sustained shelf slope. The last wave's
  // mobile sand affects the load-bearing height of a resident only.
  const e=(land._baseLandForSand??land).environment(x,z);
  const chance=rng(),years=-17*Math.log1p(-rng()),onset=-96*Math.log1p(-rng());
  const age=1-exp(-years/14),size=rng();
  const len=subtidalLife?6.2+2.35*age+.54*size:.74+.36*age+.085*size;
  const yaw=PI*2*rng(),id='gulf:'+index+':clam:'+i;
  const hinge={ribs:5+Math.floor(2*rng()),phase:2*PI*rng(),finish:rng(),palette:Math.floor(3*rng()),rate:0};
  if(chance>=.72*settlement(e,datum))continue;
  const bed=floorBelow(land,x,z,Infinity);
  const w=(subtidalLife?.68:.46)*len,h=(subtidalLife?.544:.36)*len;
  // A pair of curved plates ~.03 L thick and a shallow saddle.
  // Water fills the remaining volume. Nacre supply per irritant is
  // limited by the secreting patch, not the full area of both valves.
  const volume=subtidalLife?.067*len**3:PI*len*w*h/6;
  const mineral=subtidalLife?.045*len**3:.32*volume;
  const supply=subtidalLife?.00021*len*len:.091*mineral;
  const deposited=years>onset ? supply*(1-exp(-(years-onset)/9)) : 0;
  const mass=(volume-mineral)*mantleProperties.density+mineral*2650-deposited*pearlProperties.density;
  const a=body(giantClam,id,x,bed+h/2,z,yaw,len,w,h,mass/volume,'shell-calc');
  a.alive=true;a.alarm=0;a.hinge=hinge;
  if(subtidalLife)joinValves(a,mineral*2650-deposited*pearlProperties.density,volume-mineral);
  hinge.angle=opening(light,datum-a.y,a);
  bodies.push(a);
  if(deposited>0){
   const d=Math.cbrt(6*deposited/PI);
   const p=body(giantPearl,id+':pearl',x,a.y+(a.valves?seat:mantleTop)*len+d/2,z,yaw,d,d,d,pearlProperties.density,'porcelain-pearl');
   p.loose=true;
   bodies.push(p);
  }
 }
 return bodies;
}

// Elastic ligament opens the valves. Adductor effort changes the rest
// angle. Integrate the critically damped mode exactly at fixed exposure.
function articulate(a,dt,light,depth,loads,land){
 const hinge=a.hinge;
 a.alarm=a.carried?1:a.alarm*exp(-dt*.78);
 if(a.valves){
  const wet=unit(depth/a.height+.5),irradiance=light*exp(-attenuation*max(depth,0));
  return contract(a,dt,.61*wet*unit(irradiance/130),irradiance*wet,loads,land);
 }
 const target=opening(light,depth,a);
 const k=(target<hinge.angle?16:2.4)/sqrt(a.len);
 const delta=hinge.angle-target,v=hinge.rate+k*delta,q=exp(-k*dt);
 hinge.angle=max(0,min(.61,target+(delta+v*dt)*q));
 hinge.rate=hinge.angle===0||hinge.angle===.61?0:(hinge.rate-k*v*dt)*q;
 a.state=hinge.angle<.05?'closed':hinge.rate<-.04?'withdrawing':'mantle extended';
}

function seabed(b){
 const {a,bed}=b;
 if(a.carried)return;
 const floor=bed+.5*a.height;
 if(a.y>floor)return;
 a.y=floor;
 // Inelastic landing and Coulomb sliding against the terrain reservoir.
 const drag=unit(-a.vy*b.friction/max(1e-10,hypot(a.vx,a.vz)));
 a.vx*=1-drag;a.vz*=1-drag;a.vy=max(0,a.vy);
}

function move(b,dt,ctx){
 const {a,mass,bed,level}=b;
 if(a.carried)return;
 const wet=unit((level-a.y)/a.height+.5),rho=1.2+(1025-1.2)*wet;
 // Slow heavy bodies couple to the mean water column at the footprint.
 const water=wet&&ctx.exchange?(b.column??=ctx.exchange.at(a.x,a.z,level,bed)):null;
 const flow=wet&&!water?ctx.sea?.flow?.(a.x,a.z):null;
 const x=(water?.u??flow?.x??0)-a.vx,z=(water?.w??flow?.z??0)-a.vz;
 const y=(water?.v??flow?.y??0)-a.vy;
 const swept=.25*PI*hypot(a.height*a.width*x,a.len*a.width*y,a.len*a.height*z);
 const drag=.5*rho*swept*dt/mass,k=drag/(1+drag);
 fluidImpulse(a,mass,water,k*x,k*y,k*z,k);
 a.vy-=9.81*dt*(1-rho/a.densityKgM3);
 // Static friction must act before translation, or even a gentle tidal
 // current moves a seated shell by one free substep on every tick.
 if(a.y<=bed+.5*a.height&&a.vy<0)seabed(b);
 a.x+=dt*a.vx;a.z+=dt*a.vz;a.y+=dt*a.vy;
 seabed(b);
}

// Sphere against posed shell and mantle lobes. No parent or retained
// offset. The same contact also supports a foreign pearl dropped in an
// empty shell. Send the opposite impulse to the valve or the held load.
function contact(shell,ball){
 const a=shell.a,p=ball.a,r=p.len/2;
 if(p.carried&&a.carried||hypot(a.x-p.x,a.y-p.y,a.z-p.z)>.62*a.len+r)return;
 const center={x:p.x-a.x,y:p.y-a.y,z:p.z-a.z};
 // In the clear middle of the mantle, use its tangent plane at the
 // projection of the sphere centre. Outside this patch test the ridges.
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
 const u=(c*center.x+s*center.z)/a.len,v=(c*center.z-s*center.x)/a.len;
 const saddle=a.valves?seat:mantleTop;
 if(a.hinge&&abs(u)<.068&&abs(v)<.025&&r<.09*a.len&&center.y>(saddle-.027)*a.len&&center.y<.06*a.len){
  const du=-2*seatX*u,dv=-2*seatZ*v,h=hypot(du,1,dv);
  const gap=(center.y-a.len*(saddle+seatX*u*u+seatZ*v*v))/h;
  if(gap<r)separate(shell,ball,(c*du-s*dv)/h,1/h,(s*du+c*dv)/h,r-gap);
  return;
 }
 const parts=shell.parts??=envelope({...a,x:0,y:0,z:0},dimensions(a));
 let normal,depth=0;
 for(const e of parts){
  if(e.center.distanceToSquared(center)>(r+max(e.l,e.h,e.w))**2)continue;
  const n=nearestPoint(e,center).sub(center),d=n.length();
  if(r-d<=depth||d<1e-10)continue;
  normal=n.multiplyScalar(-1/d);depth=r-d;
 }
 if(normal)separate(shell,ball,normal.x,normal.y,normal.z,depth);
}

function separate(shell,ball,x,y,z,depth){
 const a=shell.a,p=ball.a;
 const w=p.carried?0:1/ball.mass,inverseMass=a.carried?0:1/shell.mass;
 // The bed supplies a normal reaction on a supported valve. At rest it
 // can also take a contact load inside the same Coulomb friction cone.
 const supported=y>0&&a.y<=shell.bed+.5*a.height&&a.vy<=0;
 const sticks=supported&&!a.vx&&!a.vz&&hypot(x,z)<=y*shell.friction;
 const v=sticks?0:inverseMass,freeY=supported?0:inverseMass;
 const inv=w+v*(x*x+z*z)+freeY*y*y;
 if(inv<1e-12)return;
 const closing=(a.vx-p.vx)*x+(a.vy-p.vy)*y+(a.vz-p.vz)*z;
 const speed=max(0,closing);
 for(const [q,f,g] of [[p,w/inv,w/inv],[a,-v/inv,-freeY/inv]]){
  q.x+=f*x*depth;q.y+=g*y*depth;q.z+=f*z*depth;
  q.vx+=f*x*speed;q.vy+=g*y*speed;q.vz+=f*z*speed;
 }
 if(speed>.16||p.carried)a.alarm=1;
 seabed(shell);seabed(ball);
}

export function stepShellBeds(records,dt,ctx,sim){
 const bodies=[],shells=[],balls=[];
 let steps=max(1,Math.ceil(dt*90));
 for(const rec of records)for(let i=0;i<(rec.shellBed?.length??0);i++){
  let a=rec.shellBed[i];
  if(a.valves&&a.alive===false&&!a.carried){
   rec.shellBed.splice(i,1,...releaseValves(a,ctx,sim));
   a=rec.shellBed[i];
  }
  const bed=floorBelow(ctx.land,a.x,a.z,a.y);
  const level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
  const b={a,bed,level,mass:animalMass(a),friction:ctx.land.frictionAt?.(a.x,a.z)??.61};
  bodies.push(b);
  (a.hinge||a.valve?shells:balls).push(b);
  if(!a.carried)steps=max(steps,min(128,Math.ceil(hypot(a.vx,a.vy,a.vz)*dt/(.22*a.height))));
 }
 if(!bodies.length)return;
 let loads,light;
 for(const {a,level} of shells)if(a.hinge&&a.alive!==false){
  if(a.valves)loads??=cavityLoads(ctx,sim,bodies);
  light??=solarGeometry(ctx.land.climate,ctx.weather).globalWm2;
  articulate(a,dt,light,level-a.y,loads,ctx.land);
 }
 for(let i=0;i<steps;i++){
  for(const b of bodies)move(b,dt/steps,ctx);
  for(const p of balls)for(const a of shells)contact(a,p);
 }
}

// Offscreen, use the still-water boundary. Replay short flights before
// relaxing the hinge under the returning light for the remaining time.
export function resumeShellBed(rec,elapsed,land,sim){
 const ctx={land,seaLevel:land.climate.seaLevelOffset??0,ecology:sim?.ecology};
 let remaining=elapsed;
 // A release from rest can have zero velocity and no support yet.
 while(remaining>0&&remaining>elapsed-12){
  if(remaining<elapsed&&!rec.shellBed.some(a=>hypot(a.vx,a.vy,a.vz)>1e-5||
     a.valves&&(a.alarm>.001||abs(a.hinge.rate)>.0001||a.hinge.spent&&a.hinge.angle<.60)))break;
  const dt=min(remaining,1/15);
  stepShellBeds([rec],dt,ctx,sim);
  remaining-=dt;
 }
 if(remaining>0){
  const light=solarGeometry(land.climate).globalWm2;
  for(const a of rec.shellBed)if(a.hinge)articulate(a,remaining,light,ctx.seaLevel-a.y,[],land);
 }
}

// A bed can become empty. Retain that fact when a carried shell changes
// sectors and even when the larger regional census ages out of the cache.
export function rehomeShellBeds(sim){
 for(const [key,rec] of sim.sectorRecords){
  const list=rec.shellBed;
  if(!list)continue;
  for(let i=list.length-1;i>=0;i--){
   const a=list[i];
   if(a.carried)continue;
   const next=(sim.land.shoreDistance(a.x,a.z)>155?'bay:':'gulf:')+gulfSector(a).slice(5);
   if(key===next)continue;
   const dest=sim.sectorRecords.get(next);
   if(!dest)continue;
   list.splice(i,1);
   (dest.shellBed??=[]).push(a);
  }
 }
}
