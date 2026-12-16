// Only a live, mobile actor can push against the hand. Use the same mass
// estimate as heldMass, so a crab cannot drag a heavy mixed grip behind it.
export function struggle(grip,hand){
 const actors=[];
 for(const {animal:a,offset} of hand??[]){
  if(a.alive===false||a.sessile||/(?:^|-)(?:oyster|barnacle|sponge|coral|sea-whip)$/.test(a.speciesId))continue;
  const mass=600*a.len*(a.width??a.len*.3)*(a.height??a.len*.3);
  if(!(mass>0))continue;
  const angle=Math.hypot(offset.x,offset.z)>.002?Math.atan2(offset.z,offset.x):a.yaw||0;
  actors.push({a,mass,angle,offset,origin:offset.clone(),label:a.stateLabel});
  Object.assign(a,{fear:1,alertStage:2,alertTimer:2,panicTimer:1.8,stateLabel:'struggling'});
 }
 if(!actors.length)return;
 let elapsed=0;
 grip.struggle=(force,c,dt)=>{
  elapsed+=dt;
  const fx=force.x+12*c.velocity.x,fz=force.z+12*c.velocity.z,speed=Math.hypot(fx,fz);
  const vertical=force.y-9.81+12*c.velocity.y;
  const dy=Math.abs(vertical)>2?-vertical/Math.max(1,Math.hypot(speed,vertical)):0;
  const lateral=Math.sqrt(1-.88*dy*dy);
  for(const actor of actors){
   const {a,mass,offset,origin}=actor;
   if(a.alive===false)continue;
   const beat=elapsed*Math.min(34,9+4/Math.sqrt(a.len))+(a.id?.length||0);
   const burst=.28+.72*(.5+.5*Math.sin(beat))**2;
   if(speed>.2)actor.angle=Math.atan2(-fz,-fx);
   const angle=actor.angle+.34*Math.sin(beat*.54),x=Math.cos(angle),z=Math.sin(angle);
   const effort=burst*Math.min(26,9+7*Math.sqrt(a.len))*mass/Math.max(mass,grip.mass);
   force.x+=x*effort*lateral;force.z+=z*effort*lateral;force.y+=dy*effort*.75;
   const reach=Math.min(.13,.18*a.len)*burst;
   offset.copy(origin);offset.x+=reach*x*lateral;offset.z+=reach*z*lateral;offset.y+=reach*dy*.75;
   a.yaw=angle;a.phase=(a.phase||0)+dt*(12+14*burst);a.fear=1;
   a.escapeX=x;a.escapeZ=z;
  }
 };
 return ()=>{
  delete grip.struggle;
  for(const {a,angle,label} of actors){
   if(a.alive===false)continue;
   const speed=Math.min(3.5,.35+3*a.len),x=Math.cos(angle),z=Math.sin(angle);
   Object.assign(a,{vx:x*speed,vz:z*speed,threatX:a.x-.2*x,threatZ:a.z-.2*z,
    escapeX:x,escapeZ:z,fear:1,alertStage:2,alertTimer:2,panicTimer:1.8,stateLabel:label});
  }
 };
}
