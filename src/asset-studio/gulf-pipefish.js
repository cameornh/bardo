import {dorsalRig,coil,curlTail,dorsalAxis,seahorseMouth,seahorseSpine,watchBlades} from './lined-seahorse.js';
import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse} from './animal-water.js';
import {notice,advanceGaze,obscured} from './animal-attention.js';
import {meadowSite} from './submerged-cover.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {advanceReserves,packReserves,reserveRates} from './wildlife-metabolism.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {intervalClimate} from './coastal-ecology.js';
import {bladePrey,pipefish,seahorse,aerobicScope,mealInterval,mealGain} from './coastal-bed-stocks.js';
import {advanceAlarm,respondToCue,exert,power} from './wildlife-defence.js';

const {sin,cos,atan2,hypot,min,max,PI}=Math;
const clamp=(v,lo,hi)=>min(hi,max(lo,v));
const wrap=v=>atan2(sin(v),cos(v));
const span=a=>a.len*a.sizeScale;
const tailStart=-.08,link=.14,hinge=.32;
const plus=(p,d,yaw,dip)=>({x:p.x+d*cos(yaw)*cos(dip),y:p.y-d*sin(dip),z:p.z+d*sin(yaw)*cos(dip)});

// Body-relative joint angles keep the same anatomy when carried, translated
// or restored. Distances along the spine are fractions of standard length.
export function pipePoint(a,u,v=0,w=0){
 const L=span(a),rig=a.pipe;
 let p=a,yaw=a.yaw,dip=a.pitch,offset=u;
 if(u>hinge){
  p=plus(a,L*hinge,yaw,dip);offset-=hinge;
  yaw+=rig.neck;dip+=rig.nod;
 }else if(u<tailStart){
  p=plus(a,L*tailStart,yaw,dip);offset-=tailStart;
  for(const q of rig.tail){
   yaw+=q.angle;
   if(offset>=-link)break;
   p=plus(p,-L*link,yaw,dip);offset+=link;
  }
 }
 const along=L*(offset*cos(dip)+v*sin(dip));
 return {x:p.x+along*cos(yaw)-L*w*sin(yaw),z:p.z+along*sin(yaw)+L*w*cos(yaw),
  y:p.y+L*(v*cos(dip)-offset*sin(dip))};
}

// Same hinges, taper and snout for hand contact and projection at all scales.
// The dorsal membrane and the tips of paired fins are flexible and yield.
export const pipeSections=[[-.50,.006],[-.44,.008],[-.36,.012],[-.22,.016],[-.08,.022],
 [.07,.024],[.225,.021],[.32,.017],[.373,.019],[.412,.008],[.5,.006]];
export function pipeHull(a,add){
 const L=a.len*a.sizeScale;
 if(a.seahorse){
  const nodes=seahorseSpine(a);
  for(let i=1;i<nodes.length;i++){
   const p=nodes[i-1],q=nodes[i],r=L*(p.r+q.r)*.5;
   add(p,q,min(r,.061*L),r);
  }
  return;
 }
 for(let i=1;i<pipeSections.length;i++){
  const [u,r]=pipeSections[i-1],[v,s]=pipeSections[i];
  const radius=.5*L*(r+s);
  add(pipePoint(a,u),pipePoint(a,v),radius,radius*(u>=.412?1:1.33));
 }
}

// Rearward travelling wave on a short dorsal fin. Project the normal
// resistance of each panel along the body. Reversing the wave reverses
// thrust. A rigid blade cannot propel the fish.
export const finOffset=(rig,t)=>.019*rig.amplitude*sin(rig.wave-2*PI*t);
export function dorsalForce(rig,L,surge,sway){
 let push=0,side=0;
 for(let i=0;i<8;i++){
  const slope=(finOffset(rig,(i+1)/8)-finOffset(rig,i/8))*8/.22;
  const speed=.019*L*rig.amplitude*rig.frequency*cos(rig.wave-2*PI*(i+.5)/8);
  const v=speed+sway+slope*surge;
  const load=-46*v*Math.abs(v)/(8*L*(1+slope*slope));
  push+=slope*load;side+=load;
 }
 return {push,side};
}

function beat(rig,dt,effort){
 rig.amplitude+=(effort-rig.amplitude)*-Math.expm1(-22*dt);
 rig.frequency=2*PI*(4+9*rig.amplitude);
 rig.wave=(rig.wave+dt*rig.frequency)%(2*PI);
}

// Three inertial links. Each pivot resists bending and dissipates speed.
// Water drag acts on the moving midpoint, including the angular velocity
// of its parents. Return its net force to the centre-of-mass solver.
function trail(a,dt,L,surge,sway,wet){
 let bend=0,turn=a.pipe.turn,side=0;
 for(const q of a.pipe.tail){
  bend+=q.angle;
  const lateral=sway*cos(bend)-surge*sin(bend)-L*link*(turn+q.rate*.5);
  const resistance=-wet*clamp(9*lateral,-4,4);
  q.rate+=dt*(-195*q.angle-18*q.rate-2*resistance/(L*link));
  const next=q.angle+dt*q.rate;
  q.angle=clamp(next,-.37,.37);
  if(q.angle!==next)q.rate=0;
  turn+=q.rate;sway-=turn*L*link;
  side+=.055*resistance*cos(bend);
 }
 return side;
}

export function holdPipefish(a,dt,burst,flow,surface){
 const n=Math.ceil(120*dt),L=span(a);
 const dx=(a.vx??0)-(flow?.x??0),dz=(a.vz??0)-(flow?.z??0);
 for(let i=0;i<n;i++){
  beat(dorsalRig(a),dt/n,burst);
  const u=dx*cos(a.yaw)+dz*sin(a.yaw),v=dz*cos(a.yaw)-dx*sin(a.yaw);
  if(a.seahorse)curlTail(a,dt/n,L,u,v,(a.vy??0)-(flow?.y??0),Number(a.y<surface));
  else trail(a,dt/n,L,u,v,Number(a.y<surface));
 }
}

function meadow(land,x,z,h){
 return land.barrierRunup&&land.coastProfile?meadowSite(land,x,z,h).cover:0;
}

// Reconsider nearby stands on a biological clock. The fish can lose a
// meadow in a current and search elsewhere, with no tether to its nursery.
function search(a,ctx,water){
 const {land}=ctx,L=span(a);
 let best=-Infinity;
 for(let i=0;i<7;i++){
  const angle=a.yaw+(.3*sin(a.phase)+i)*2*PI/7;
  const x=a.x+3*L*cos(angle),z=a.z+3*L*sin(angle);
  const bed=floorBelow(land,x,z,a.y);
  const score=meadow(land,x,z,bed)+.15*cos(angle-a.yaw)+.12*sin(a.phase*3+i*2)
    -max(0,bed+L-water)/L;
  if(score>best&&!obscured(land,a,x,max(a.y,bed+.5*L),z)){
   best=score;a.bearing=angle;
  }
 }
 a.stateTimer=.72+.29*sin(3*a.phase);
}

// Sweep the joints as well as the centre. A blocked stroke loses its
// momentum to the solid. Preserve the bend and change the animal's
// intention, allowing the next stroke to pull away from the surface.
function sweep(a,before,field,shells){
 const start=a.seahorse&&seahorseSpine(before),end=a.seahorse&&seahorseSpine(a);
 for(let i=0;i<(end||pipeSections).length;i++){
  const p=start?start[i]:pipePoint(before,pipeSections[i][0]);
  const q=end?end[i]:pipePoint(a,pipeSections[i][0]);
  const radius=span(a)*(end?q.r:pipeSections[i][1]);
  if(!blocked(field,p.x,p.y,p.z,q.x,q.y,q.z,radius,true)&&
     !blocked(shells,p.x,p.y,p.z,q.x,q.y,q.z,radius,true))continue;
  const {x,y,z,bedY,yaw,pitch}=before,rig=dorsalRig(before);
  Object.assign(a,{x,y,z,bedY,yaw,pitch,vx:0,vy:0,vz:0});
  Object.assign(dorsalRig(a),{neck:rig.neck,nod:rig.nod,turn:0,tail:rig.tail});
  if(q.x!==p.x||q.z!==p.z){
   a.bearing=atan2(p.z-q.z,p.x-q.x);a.stateTimer=.5;
   if(a.releaseAlarm){
    a.escapeX=a.releaseAlarm.x=cos(a.bearing);
    a.escapeZ=a.releaseAlarm.z=sin(a.bearing);
   }
  }
  return;
 }
}

function swim(a,dt,ctx,heading,depth,effort,water,alarm){
 const {land}=ctx,r=dorsalRig(a),L=span(a),mass=animalMass(a);
 const field=barriers(land),shells=ctx.shellField;
 const before=(field||shells)&&{x:a.x,y:a.y,z:a.z,bedY:a.bedY,yaw:a.yaw,pitch:a.pitch,len:a.len,sizeScale:a.sizeScale,
  [a.seahorse?'seahorse':'pipe']:{neck:r.neck,nod:r.nod,tail:r.tail.map(q=>({angle:q.angle,rate:0}))}};
 const flow=ctx.sea?.flow?.(a.x,a.z);
 const cell=ctx.exchange?.at(a.x,a.z,water,a.bedY,flow);
 const step=dt/Math.ceil(120*dt);
 const upright=!!a.seahorse;
 const finX=upright?dorsalAxis.forward:1,finY=upright?dorsalAxis.up:0;
 const clearance=upright?.41:.033;
 if(upright)watchBlades(a,dt,ctx.time);
 for(let remaining=dt;remaining>1e-10;){
  const wet=clamp(.5+(water-a.y)/((upright?.46:.065)*L),0,1);
  const c=cos(a.yaw),s=sin(a.yaw),error=wrap(heading-a.yaw);
  const u=a.vx-(cell?.u??flow?.x??0),v=a.vy-(cell?.v??flow?.y??0),w=a.vz-(cell?.w??flow?.z??0);
  const along=c*u+s*w,across=c*w-s*u;
  // A fast cross-current can stop a small fish within a single fin step.
  // Resolve at most a quarter of the quadratic resistance time per step.
  // Re-evaluate after each impulse so a short impact stays inexpensive.
  const h=min(step,remaining,.25/(10+wet*46*hypot(u,v,w)/L));
  remaining-=h;
  const gain=-Math.expm1(-12*h);
  const look=upright?(a.gazeWeight??0):0;
  const aim=look?error+look*wrap(a.gazeYaw-error):error;
  const reach=upright?.56:.23;
  r.neck+=(clamp(aim,-reach,reach)-r.neck)*gain;
  r.nod+=((alarm?0:clamp((a.y-depth)/L+.19-(look?look*a.gazePitch*.48:0),-.25,.34))-r.nod)*gain;
  a.pitch+=(clamp((a.y-depth)*3,-.29,.33)-a.pitch)*gain;
  beat(r,h,effort);
  const dorsal=dorsalForce(r,L,finX*along+finY*v,across);
  const tail=upright&&curlTail(a,h,L,along,across,v,wet);
  const drag=tail?tail.side:trail(a,h,L,along,across,wet);
  // Paired fins supply a turning couple and vertical trim in water.
  r.turn+=h*(wet*(24*power(a)*clamp(error,-1,1)-.12*dorsal.side/L)-7*r.turn);
  a.yaw+=h*r.turn;
  const forward=finX*dorsal.push+(tail?tail.x:0)-((upright?4.8:1.65)+1.8*Math.abs(along)/L)*along;
  const lateral=drag+dorsal.side-8*across;
  const lift=clamp(52*(depth-a.y),-2,2)*power(a)-10*v+finY*dorsal.push+(tail?tail.y:0);
  fluidImpulse(a,mass,cell,h*wet*(forward*c-lateral*s),h*wet*lift,h*wet*(forward*s+lateral*c),8*h*wet);
  a.vy-=9.81*h*(1-wet);
  const x=a.x+h*a.vx,z=a.z+h*a.vz;
  const bed=floorBelow(land,x,z,a.y);
  if(bed<=a.y+.2*L){a.x=x;a.z=z;a.bedY=bed;}
  else{a.vx=a.vz=0;a.stateTimer=0;}
  a.y+=h*a.vy;
  if(a.y<a.bedY+clearance*L){a.y=a.bedY+clearance*L;a.vy=max(0,a.vy);}
 }
 // Avoid burying the head or a bent tail on a rising bottom.
 let lift=0;
 if(upright)for(const p of seahorseSpine(a)){
  lift=max(lift,floorBelow(land,p.x,p.z,a.y)+L*p.r-p.y);
 }
 else for(const u of [-.5,-.36,-.22,.32,.5]){
  const p=pipePoint(a,u);
  lift=max(lift,floorBelow(land,p.x,p.z,a.y)+L*(Math.abs(u)>.4?.008:.023)-p.y);
 }
 if(lift>0&&(upright||lift<.22*L)){a.y+=lift;a.vy=max(0,a.vy);}
 if(before)sweep(a,before,field,shells);
 a.speed=hypot(a.vx,a.vz);
}

export function startPipefish(a,land,level,ecology,time){
 if(dorsalRig(a))return;
 a.pitch=0;
 const fin={wave:a.gait,frequency:0,amplitude:0,turn:0,neck:0,nod:0};
 if(a.speciesId===seahorse.id)a.seahorse={...fin,tail:coil(),eyes:[{pan:0,tilt:0},{pan:0,tilt:0}]};
 else a.pipe={...fin,tail:Array.from({length:3},()=>({angle:0,rate:0}))};
 a.bearing=a.yaw;a.stateTimer=0;
 if(a.confined)return;
 // Sample an ongoing stroke at this site's light and cover, leaving
 // nutrition to the regional history. No elapsed motion on exact restore.
 const ctx={land,seaLevel:level,ecology,time};
 // Several drag time constants bring forward speed and yaw to cruise.
 const phase=a.phase,spanSeconds=3.2+.6*sin(phase),steps=Math.ceil(spanSeconds/.05);
 const dt=spanSeconds/steps;
 for(let k=steps-1;k>=0;k--){
  ctx.time=time-k*dt;
  a.phase=phase-k*dt*(2.5+4*(a.activity??1));
  swimPipefish(a,dt,ctx);
  advanceGaze(a,dt,ctx.time);
 }
}

// Estimate reserves at first census from a solar day in this stand. Hold
// cover, prey, depth and swimming work at their local values. Earlier bites
// already belong to the regional history, so only condition the individual.
export function surveyPipefish(a,land,level,ecology){
 if(!ecology?.forcing||!Number.isFinite(land.climate?.solarHour)||!(a.age>0)||a.confined)return;
 const ctx={land,ecology},row=[],rates=[],state=[];
 const seconds=min(24,a.age)/ecologyHoursPerSecond,n=Math.ceil(seconds/.05),dt=seconds/n;
 packReserves(a,dt,ctx,0,row);
 reserveRates(row,0,rates,0);
 let timer=0,portion=0,slot;
 for(let i=n-1;i>=0;i--){
  const ago=i*dt,hours=ago*ecologyHoursPerSecond;
  const band=Math.floor(4*hours);
  if(band!==slot){
   slot=band;
   ctx.marineLight=ecology.forcing(intervalClimate(land.climate,-(band+.5)/4),null,0).marineLight;
   portion=pipeRation(a,ctx,level);
  }
  advanceReserves(row,rates,state);
  row[1]=state[0];row[2]=state[1];row[3]=state[2];
  timer=max(0,timer-dt);
  if(!timer&&portion>0&&row[2]<.72){
   row[2]=min(1,row[2]+portion*mealGain);
   timer=mealInterval(a,a.phase-ago*(2.5+4*(a.activity??1)));
  }
 }
 a.energy=row[1];a.satiation=row[2];a.stamina=row[3];a.fatigue=1-a.stamina;
 a.hunger=a._calcHunger=1-(.65*a.energy+.35*a.satiation);
 a.feedTimer=timer;
}

// Only microscopic prey are unresolved. Sample their density at the
// articulated snout, limited to the layer grazed by blade-dwelling prey.
export function pipeRation(a,ctx,water){
 const e=ctx.ecology,key=a.foodSector??a.sectorKey;
 if(!e?.foodAt||a.carried||a.ashore)return 0;
 const tip=a.seahorse?seahorseMouth(a):pipePoint(a,.5),bed=floorBelow(ctx.land,tip.x,tip.z,a.y);
 if(tip.y>=water||tip.y<=bed||obscured(ctx.land,a,tip.x,tip.y,tip.z))return 0;
 const grass=max(0,e.canopyAt(key,bed)-.15),height=.25*min(1,grass/.5);
 if(tip.y-bed>=height)return 0;
 const cover=meadow(ctx.land,tip.x,tip.z,bed);
 if(!cover)return 0;
 const sun=ctx.marineLight??=e.forcing(ctx.land.climate,ctx.wind,0,ctx.weather).marineLight;
 const light=sun*Math.exp(-1.45*e.turbidityAt(key)-.32*e.foodAt('phytoplankton',key));
 const prey=bladePrey(grass*cover,light,e.foodAt(pipefish.food,key)-.02);
 return aerobicScope(max(0,e.foodAt('marineOxygen',key)-.02))*prey/(prey+.033);
}

export function swimPipefish(a,dt,ctx){
 const {land,ecology:e,time}=ctx,L=span(a);
 const water=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 a.bedY=floorBelow(land,a.x,a.z,a.y);
 a.ashore=a.y>water+.033*L;
 a.falling=a.ashore&&a.y>a.bedY+(a.seahorse?.55:.034)*L;
 const cue=ctx.stimuli?.senseThreat(a,null,water);
 if(cue?.threat>.24)respondToCue(a,a.attention,time,.24);
 const alarm=a.releaseAlarm;
 if((a.stateTimer-=dt)<=0)search(a,ctx,water);
 const target=alarm?atan2(alarm.z,alarm.x):a.bearing+.31*sin(a.phase);
 const grass=max(0,(e?.canopyAt?.(a.foodSector??a.sectorKey,a.bedY)??.48)-.15);
 // A tall fish must keep its curled tail clear while lowering the
 // snout to the prey layer. Reduce searching effort in dense cover.
 const hover=min(water-.5*L,a.bedY+L*(a.seahorse?clamp(grass*1.3,.58,.89):clamp(grass*2.1,.32,1.25)));
 const depth=alarm?min(water-.35*L,hover+L):hover;
 // One whole cycle on the sampled gait circle avoids a synchronized
 // surge from the partial last cycle of a fractional phase multiplier.
 const effort=alarm?power(a):power(a)*(.41+.105*sin(a.phase+a.gait))*(a.seahorse?clamp(1.2-grass,.45,1):1);
 if(!alarm)notice(a,a.foodSector??a.sectorKey,'forage',a.x+L*cos(target),depth-.3*L,a.z+L*sin(target),.39,time,.61);
 swim(a,dt,ctx,target,depth,effort,water,alarm);
 if(alarm)advanceAlarm(a,dt,effort);
 else{a.fear=max(0,a.fear-dt*.45);exert(a,.058*effort**2,dt);}
 a.state=a.stateLabel=a.ashore?(a.falling?'falling':'stranded'):alarm?'escaping':'searching blades';
 if(!alarm&&a.feedTimer<=0&&a.satiation<.72)return pipeRation(a,ctx,water);
 return 0;
}
