// Contact force events include the solver's impulse even when it arrives a step
// after the first intersection (common with CCD and compound convex shapes).
import {workLevel,workSound} from './sound-work.js';
export {workLevel};

export function motionSound(point,material,other,size,mass,speed,kind){
 if(!(speed>.075&&mass>0&&size>0))return null;
 const energy=.5*mass*speed*speed;
 return workSound(kind??(material?.phase==='liquid'||other?.phase==='liquid'?'splash':'impact'),
  point,material,other,size,energy,speed);
}

// Grip friction is a small cue. The subsequent landing has its own energy.
export function handlingSound(kind,point,material,size,mass){
 const pickup=kind==='pickup';
 const event=motionSound(point,material,undefined,size,mass,pickup?.18:.10,kind);
 if(event)event.level*=pickup?.38:.21;
 return event;
}

export function surfaceSound(type,point,material,other,width,mass,speed){
 // Only a share of the displaced water's work radiates sound. A scattered
 // return has a much smaller coherent pressure front than the initial hit.
 const share=type==='return'?.035:type==='impulse'?.22:.42;
 const event=motionSound(point,material,other,width,mass*share,speed,'splash');
 if(event){event.splashType=type;event.parcel=type==='return';if(event.parcel)event.releaseId=point.releaseId;}
 return event;
}

export class ImpactContacts{
 constructor(sim,report){
  this.sim=sim;this.report=report;this.queue=new sim.R.EventQueue(true);
  this.history=new Map();this.watched=new Set();this.pairs=new Map();this.sweep=0;
  for(const r of sim.bodies.values())for(const c of r.colliders)this.watch(c);
  for(const {body} of sim.chunks.values())for(let i=0;i<body.numColliders();i++)this.watch(body.collider(i));
  for(const g of sim.matter.parts.values())if(g.capillary)for(const p of g.packets)if(p.body)this.watch(p.body.collider(0));
  this.drop=(d,speed,bed)=>{
   const fluid=sim.sea?sim.groundMaterial:sim.waterMaterial;
   const mass=4.189*d.r**3*fluid.density;
   if(bed===false){
    const event=surfaceSound('return',d,fluid,fluid,2*d.r,mass,speed);
    if(event)this.report(event);
   }else this.motion(d,fluid,bed===true?sim.groundMaterial:bed||fluid,2*d.r,mass,speed,undefined,true);
  };
 }
 watch(c){
  if(c.isSensor()||this.watched.has(c))return;
  c.setActiveEvents(c.activeEvents()|this.sim.R.ActiveEvents.CONTACT_FORCE_EVENTS);
  this.watched.add(c);
 }
 motion(point,material,other,size,mass,speed,kind,parcel=false){
  const event=motionSound(point,material,other,size,mass,speed,kind);
  if(event){event.parcel=parcel;this.report(event);}
 }
 waterEntry(point,material,fluid,width,mass,speed,owner,parcel=false){
  const type=parcel&&material?.phase==='liquid'?'return':'entry';
  const event=surfaceSound(type,point,material,fluid,width,mass,speed);
  if(!event)return;
  event.parcel=parcel;
  if(owner!==undefined)event.owners=[owner];
  this.report(event);
 }
 joint(link,angularSpeed,power,dt){
  // Only the component doing work contributes. Integrating over the
  // acoustic window also catches short reversals between presentations.
  let travel=angularSpeed;
  if(link.j.type==='spring'){
   const {parent,child}=link,body=child.body;
   const end=this.sim.worldPoint(child,link.anchorChild);
   const base=parent?this.sim.worldPoint(parent,link.anchorParent):link.anchorParent;
   const axis=end.clone().sub(base),extension=axis.length();
   if(extension>.00001){
    axis.multiplyScalar(1/extension);
    const va=(parent?.body??this.sim.ground).velocityAtPoint(base),vb=body.velocityAtPoint(end);
    const rate=axis.x*(vb.x-va.x)+axis.y*(vb.y-va.y)+axis.z*(vb.z-va.z);
    power=Math.abs(power)+Math.abs(link.j.extensionStiffness*link.support*extension*rate);
    travel+=Math.abs(rate)/Math.max(.04,Math.cbrt(child.fluidVolume));
   }
  }
  const joules=Math.abs(power)*dt;
  link.acousticWork=(link.acousticWork??0)+joules;
  link.acousticTravel=(link.acousticTravel??0)+travel*dt;
  if(this.sim.time<(link.soundAt??0))return;
  link.soundAt=this.sim.time+.16;
  const energy=link.acousticWork,speed=link.acousticTravel/.16;
  link.acousticWork=link.acousticTravel=0;
  if(speed<.045||energy<.00002)return;
  const {child,parent}=link,material=child.colliders[0]?.soundMaterial;
  const size=Math.cbrt(child.fluidVolume);
  const event=workSound('creak',this.sim.worldPoint(child,link.anchorChild),material,
   parent?.colliders[0]?.soundMaterial??this.sim.groundMaterial,size,energy*.008,speed,true);
  if(event){event.owners=parent?[child.body.handle,parent.body.handle]:[child.body.handle];this.report(event);}
 }
 push(record,point,force,dt){
  const v=record.body.velocityAtPoint(point);
  const work=Math.abs(force.x*v.x+force.y*v.y+force.z*v.z)*dt;
  const mat=record.colliders?.[0]?.soundMaterial??record.material;
  this.toolMotion(record,point,mat,Math.cbrt(record.body.mass()/Math.max(1,mat?.density??1000)),work,Math.hypot(v.x,v.y,v.z));
 }
 toolMotion(record,point,mat,size,work,speed){
  record.toolWork=(record.toolWork??0)+work;
  if(this.sim.time<(record.soundPushAt??0))return;
  record.soundPushAt=this.sim.time+.14;
  const event=workSound(mat?.phase==='liquid'?'flow':'scrape',point,mat,mat,size,record.toolWork*.004,speed,true);
  record.toolWork=0;
  if(event){if(record.body)event.owners=[record.body.handle];this.report(event);}
 }
 wake(record){
  if(this.sim.time<(record.soundWakeAt??0)||!record.body.isDynamic())return;
  record.soundWakeAt=this.sim.time+.18;
  const v=record.body.linvel(),w=record.body.angvel(),wet=record.wetFraction??0;
  const size=Math.cbrt(record.fluidVolume);
  const speed=Math.hypot(v.x,v.y,v.z,.3*size*w.x,.3*size*w.y,.3*size*w.z);
  // Radiated flow noise follows displaced medium and drag work (area × speed cubed).
  if(speed<(wet>.05?.65:4)||size*speed<.3)return;
  const fluid=this.sim.sea?this.sim.groundMaterial:this.sim.waterMaterial;
  const mass=size*size*speed*.18*(1.2+wet*(fluid?.density??1000));
  const event=motionSound(record.body.worldCom(),record.colliders[0]?.soundMaterial,wet>.05?fluid:undefined,size,mass,speed,'swish');
  if(event){event.level*=wet>.05?.12:.055;event.owners=[record.body.handle];this.report(event);}
 }
 impulse(point,material,radius,force,launch){
  if(launch){
   const event=surfaceSound('impulse',point,material,material,2*radius,launch.volume*material.density,launch.speed);
   if(event)this.report(event);
   return;
  }
  const mass=Math.max(.001,material.density*radius**3*.35);
  this.motion(point,material,material,radius,mass,Math.min(18,Math.abs(force)*.075/mass));
 }
 drain(){
  const {sim,pairs}=this,time=sim.time,dt=sim.world.timestep;
  pairs.clear();
  this.queue.drainContactForceEvents(event=>{
   const ca=sim.world.getCollider(event.collider1()),cb=sim.world.getCollider(event.collider2());
   if(!ca||!cb||ca.isSensor()||cb.isSensor())return;
   const ba=ca.parent(),bb=cb.parent();
   if(!ba||!bb||ba===bb||ca.soundGroup&&ca.soundGroup===cb.soundGroup)return;
   // Solver support impulses and shear within a bonded pile do no
   // audible impact work. Keep genuine arrivals and strikes by objects.
   const pa=ca.sandPacket,pb=cb.sandPacket;
   if(pa||pb){
    if(pa?.held||pb?.held)return;
    const sandPair=pa&&pb;
    if(sandPair&&pa.island===pb.island)return;
    if((sandPair||ba===sim.ground||bb===sim.ground)&&Math.max(pa?.speed2??0,pb?.speed2??0)<.28**2)return;
   }
   const key=ba.handle<bb.handle?ba.handle+'/'+bb.handle:bb.handle+'/'+ba.handle;
   const impulse=event.totalForceMagnitude()*dt;
   const prev=pairs.get(key);
   if(prev){
    prev.impulse+=impulse;
    if(impulse>prev.peak)Object.assign(prev,{ca,cb,peak:impulse});
   }else pairs.set(key,{ca,cb,impulse,peak:impulse});
  });
  for(const [key,pair] of pairs)this.contact(key,pair,time,dt);
  if(time>=this.sweep){
   this.sweep=time+.5;
   for(const [key,h] of this.history)if(time-h.seen>.45)this.history.delete(key);
   for(const c of this.watched)if(!c.isValid())this.watched.delete(c);
  }
 }
 contact(key,{ca,cb,impulse},time,dt){
  const {sim}=this,ba=ca.parent(),bb=cb.parent();
  const a=ba.isDynamic()?ba.mass():Infinity,b=bb.isDynamic()?bb.mass():Infinity;
  const mass=1/(1/a+1/b);
  if(!(mass>0&&Number.isFinite(mass)))return;
  const kick=impulse/mass;
  let h=this.history.get(key);
  if(!h){h={seen:-Infinity,kick:0,nextHit:-Infinity,nextRub:0};this.history.set(key,h);}
  const staticKick=Math.abs(sim.world.gravity.y)*dt;
  const impact=kick>Math.max(.10,1.65*staticKick)&&time>=h.nextHit&&
   (time-h.seen>2*dt||kick>h.kick*1.65+.08);
  h.seen=time;h.kick=kick;
  if(!impact&&time<h.nextRub)return;
  h.nextRub=time+.09;
  let point,normal;
  sim.world.contactPair(ca,cb,m=>{
   if(!point&&m.numSolverContacts()){point=m.solverContactPoint(0);normal=m.normal();}
  });
  if(!point){
   // Heightfield/CCD pairs can report a normal impulse with no solver points.
   // Query only the two shapes that actually exchanged that impulse.
   const contact=ca.contactCollider(cb,.06);
   if(contact){point=contact.point1;normal=contact.normal1;}
   else if(ba===sim.ground||bb===sim.ground){
    const foot=(ba===sim.ground?cb:ca).translation();
    point={x:foot.x,y:sim.matter.groundHeight(sim,foot.x,foot.z),z:foot.z};normal={x:0,y:1,z:0};
   }else return;
  }
  const material=(a<=b?ca:cb).soundMaterial??sim.groundMaterial;
  const other=(a<=b?cb:ca).soundMaterial??sim.groundMaterial;
  const size=Math.cbrt(Math.min(a/Math.max(1,(ca.soundMaterial??sim.groundMaterial).density),
    b/Math.max(1,(cb.soundMaterial??sim.groundMaterial).density)));
  let event;
  if(impact){
   h.nextHit=time+.065;
   event=motionSound(point,material,other,size,mass,kick);
  }else{
   const va=ba.velocityAtPoint(point),vb=bb.velocityAtPoint(point),x=va.x-vb.x,y=va.y-vb.y,z=va.z-vb.z;
   const vn=x*normal.x+y*normal.y+z*normal.z;
   const slip=Math.sqrt(Math.max(0,x*x+y*y+z*z-vn*vn));
   const wa=ba.angvel(),wb=bb.angvel();
   const roll=.12*size*Math.hypot(wa.x-wb.x,wa.y-wb.y,wa.z-wb.z);
   const motion=slip+Math.min(roll,1.5);
   if(motion>.065&&kick>.005){
    const work=impulse/dt*.09*motion*Math.sqrt(ca.friction()*cb.friction());
    event=motionSound(point,material,other,size,mass,Math.sqrt(2*work/mass),'scrape');
    if(event)event.level*=.34;
   }
  }
  if(event){
   event.owners=[ba.handle,bb.handle].filter(k=>k!==sim.ground?.handle);
   if(ba===sim.ground||bb===sim.ground){
    // Terrain triangles approximate the continuous acoustic surface. Radiate
    // a ground strike from its exposed face even on a steep coarse triangle.
    event.point.y=Math.max(event.point.y,sim.matter.groundHeight(sim,point.x,point.z))+.006;
   }
   this.report(event);
  }
 }
 dispose(){
  for(const c of this.watched)if(c.isValid())c.setActiveEvents(c.activeEvents()&~this.sim.R.ActiveEvents.CONTACT_FORCE_EVENTS);
  this.queue.free();
 }
}
