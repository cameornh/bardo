// Contact force events include the solver's impulse even when it arrives a step
// after the first intersection (common with CCD and compound convex shapes).
export const workLevel=energy=>-Math.expm1(-.48*Math.pow(energy,.23));

export function motionSound(point,material,other,size,mass,speed,kind){
 if(!(speed>.075&&mass>0&&size>0))return null;
 const energy=.5*mass*speed*speed;
 const level=workLevel(energy);
 return {point:{x:point.x,y:point.y,z:point.z},material,other,size,level,speed,energy,
  kind:kind??(material?.phase==='liquid'||other?.phase==='liquid'?'splash':'impact')};
}

export class ImpactContacts{
 constructor(sim,report){
  this.sim=sim;this.report=report;this.queue=new sim.R.EventQueue(true);
  this.history=new Map();this.watched=new Set();this.pairs=new Map();this.sweep=0;
  for(const r of sim.bodies.values())for(const c of r.colliders)this.watch(c);
  for(const {body} of sim.chunks.values())for(let i=0;i<body.numColliders();i++)this.watch(body.collider(i));
  for(const g of sim.matter.parts.values())if(g.capillary)for(const p of g.packets)this.watch(p.body.collider(0));
  this.drop=(d,speed,bed)=>{
   const fluid=sim.sea?sim.groundMaterial:sim.waterMaterial;
   this.motion(d,fluid,bed===true?sim.groundMaterial:bed||fluid,2*d.r,4.189*d.r**3*fluid.density,speed,undefined,true);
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
 wake(record){
  if(this.sim.time<(record.soundWakeAt??0)||!record.body.isDynamic())return;
  record.soundWakeAt=this.sim.time+.18;
  const v=record.body.linvel(),speed=Math.hypot(v.x,v.y,v.z),wet=record.wetFraction??0;
  const size=Math.cbrt(record.fluidVolume);
  // Radiated flow noise follows displaced medium and drag work (area × speed cubed).
  if(speed<(wet>.05?.65:4)||size*speed<.3)return;
  const fluid=this.sim.sea?this.sim.groundMaterial:this.sim.waterMaterial;
  const mass=size*size*speed*.18*(1.2+wet*(fluid?.density??1000));
  const event=motionSound(record.body.worldCom(),record.colliders[0]?.soundMaterial,fluid,size,mass,speed,'swish');
  if(event){event.level*=wet>.05?.12:.055;event.owners=[record.body.handle];this.report(event);}
 }
 impulse(point,material,radius,force){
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
