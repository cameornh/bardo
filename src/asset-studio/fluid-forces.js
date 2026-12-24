import {recordLoad} from './fracture.js';
import {Vector3, Quaternion} from 'three';

const _center=new Vector3(),_rot=new Quaternion(),_inv=new Quaternion(),_up=new Vector3();
const _pt=new Vector3(),_vel=new Vector3(),_force=new Vector3(),_dir=new Vector3();
const _com=new Vector3(),_arm=new Vector3(),_netForce=new Vector3(),_netTorque=new Vector3();
const _linvel=new Vector3(),_angvel=new Vector3(),_cross=new Vector3();

// At most eight displaced-volume samples per body, independent of view or render spacing.
export function flotationSamples(shapes,scale){
 const points=[],centroid=new Vector3();let total=0;
 for(const s of shapes){
  const h=s.half??[s.radius,s.radius+(s.halfHeight||0),s.radius];
  const v0=s.volume??(s.half?8*h[0]*h[1]*h[2]:Math.PI*s.radius**2*(4*s.radius/3+2*(s.halfHeight||0)));
  const volume=v0*scale.x*scale.y*scale.z/8;
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
   const p=new Vector3(s.center[0]+x*h[0]*.45,s.center[1]+y*h[1]*.45,s.center[2]+z*h[2]*.45).multiply(scale);
   const extent=new Vector3(...h).multiply(scale).multiplyScalar(.55);
   points.push({p,volume,extent});centroid.addScaledVector(p,volume);total+=volume;
  }
 }
 centroid.divideScalar(total);const bins=new Map();
 for(const {p,volume,extent} of points){
  const key=(p.x>centroid.x?1:0)+(p.y>centroid.y?2:0)+(p.z>centroid.z?4:0);
  if(!bins.has(key))bins.set(key,{p:new Vector3(),volume:0,extent:new Vector3()});
  const b=bins.get(key);b.p.addScaledVector(p,volume);b.extent.addScaledVector(extent,volume);b.volume+=volume;
 }
 for(const b of bins.values()){b.p.divideScalar(b.volume);b.extent.divideScalar(b.volume);}
 return [...bins.values()];
}

export function applyEnvironment(record,sea,waterDensity,wind,gravity,dt,column,soundContacts,currents){
 if(!currents&&!sea&&!column&&!wind.speed&&!record.isPlant){record.wetFraction=0;return;}
 const b=record.body;
 if(!b.isDynamic()&&!record.structure&&!record.sawn)return;
 const dynamic=b.isDynamic(),needsSamples=!!record.forceSamples;
 const mass=(record.field?.scale===1&&record.mass!==undefined)?record.mass:b.mass();
 if(!needsSamples){
  _linvel.copy(b.linvel());
  _angvel.copy(b.angvel());
  if(!currents&&!sea&&!column&&wind.speed<1e-4&&_linvel.lengthSq()+_angvel.lengthSq()<1e-8){
   record.wetFraction=0;return;
  }
  _com.copy(b.worldCom());
  _netForce.set(0,0,0);_netTorque.set(0,0,0);
 }
 _center.copy(b.translation());_rot.copy(b.rotation());
 _inv.copy(_rot).invert();
 const angle=wind.heading*Math.PI/180,wx=Math.cos(angle),wz=Math.sin(angle);
 if(!currents&&!sea&&!column&&!needsSamples){
  record.wetFraction=0;
  const wSpd=wind.speed,invFluidVol=1/record.fluidVolume,windScaleX=wSpd*wx,windScaleZ=wSpd*wz;
  const floats=record.floats;
  for(let i=0;i<floats.length;i++){
   const sample=floats[i],e=sample.extent;
   _pt.copy(sample.p).applyQuaternion(_rot).add(_center);
   _vel.crossVectors(_angvel,_arm.subVectors(_pt,_com)).add(_linvel);
   const speed=wSpd*(.72+.28*Math.min(1,Math.max(0,_pt.y)/2));
   _dir.set(speed*wx,0,speed*wz).sub(_vel);
   const relative=_dir.length();
   if(relative>1e-5){
    const portion=sample.volume*invFluidVol,limit=mass*portion*.38/dt;
    _dir.divideScalar(relative).applyQuaternion(_inv);
    const area=4*(Math.abs(_dir.x)*e.y*e.z+Math.abs(_dir.y)*e.x*e.z+Math.abs(_dir.z)*e.x*e.y)*portion/(.55*.55);
    const magnitude=relative*Math.min(limit,.61*area*relative);
    _force.copy(_dir.applyQuaternion(_rot)).multiplyScalar(magnitude);
    _netForce.add(_force);
    _cross.crossVectors(_arm,_force);
    _netTorque.add(_cross);
   }
  }
  if(dynamic&&(_netForce.lengthSq()||_netTorque.lengthSq())){
   b.addForce(_netForce,true);
   b.addTorque(_netTorque,true);
  }
  return;
 }
 _up.set(0,1,0).applyQuaternion(_inv);
 let wetVolume=0;
 let entryX=0,entryY=0,entryZ=0,entryMaterial,largestWetSample=0;
 const locatingEntry=soundContacts&&dynamic&&record.entryArmed;
 const flow=sea?.flow(_center.x,_center.z);
 for(const sample of record.floats){
  _pt.copy(sample.p).applyQuaternion(_rot).add(_center);
  const e=sample.extent,r=Math.max(.01,Math.abs(_up.x)*e.x+Math.abs(_up.y)*e.y+Math.abs(_up.z)*e.z);
  const pool=column?.(_pt.x,_pt.z);
  const level=pool?.top??(!column&&sea?sea.height(_pt.x,_pt.z):-Infinity);
  const wet=pool?Math.max(0,Math.min(_pt.y+r,level)-Math.max(_pt.y-r,pool.bottom))/(2*r):
   Math.max(0,Math.min(1,.5+(level-_pt.y)/(2*r)));
  if(!wet&&!wind.speed&&!record.isPlant&&!currents)continue;
  // A fixed mounting has no free-flight velocity to limit. Its reaction
  // still passes through the surviving material above the mount.
  const portion=sample.volume/record.fluidVolume,limit=!dynamic&&record.sawn?Infinity:mass*portion*.38/dt;
  if(needsSamples)_vel.copy(b.velocityAtPoint(_pt));
  else _vel.crossVectors(_angvel,_arm.subVectors(_pt,_com)).add(_linvel);
  _force.set(0,0,0);
  if(wet){
   const displaced=wet*sample.volume;
   wetVolume+=displaced;
   if(locatingEntry){
    entryX+=displaced*_pt.x;entryY+=displaced*level;entryZ+=displaced*_pt.z;
    if(displaced>largestWetSample){largestWetSample=displaced;entryMaterial=pool?.material;}
   }
   const wMass=sample.volume*(pool?.density??waterDensity)*wet;
   const c=pool?.current;
   if(c)_dir.set(c.vx??0,0,c.vz??0);
   else if(sea?.pools?.wake?.rows.size)_dir.copy(sea.flow(_pt.x,_pt.z,Math.min(_pt.y,level)));
   else if(flow)_dir.copy(flow);
   else _dir.set(0,0,0);
   _dir.sub(_vel);
   const drag=Math.min(wMass*(2+.45*_dir.length()),limit);
   _force.copy(_dir).multiplyScalar(c?drag/(1+drag*dt/pool.currentMass):drag);
   if(c){
    // A moving solid can stir a finite liquid, including when the
    // different samples of a rotating body exert zero net force.
    c.vx=(c.vx??0)-_force.x*dt/pool.currentMass;
    c.vz=(c.vz??0)-_force.z*dt/pool.currentMass;
   }
   _force.y+=wMass*gravity;
  }
  if((wind.speed>0||record.isPlant||currents)&&wet<1){
   // Integrate air pressure over exposed faces. Off-centre pressure loads the joint.
   const speed=wind.speed*(.72+.28*Math.min(1,Math.max(0,_pt.y)/2));
   if(!currents?.sample(_pt.x,_pt.y,_pt.z,_dir))_dir.set(speed*wx,0,speed*wz);
   _dir.sub(_vel);const relative=_dir.length();
   if(relative>1e-5){
    _dir.divideScalar(relative).applyQuaternion(_inv);
    const area=4*(Math.abs(_dir.x)*e.y*e.z+Math.abs(_dir.y)*e.x*e.z+Math.abs(_dir.z)*e.x*e.y)*portion/(.55*.55);
    const magnitude=relative*Math.min(limit,.61*area*relative*(1-wet));
    _force.addScaledVector(_dir.applyQuaternion(_rot),magnitude);
   }
  }
  if(_force.lengthSq()){
   if(needsSamples){recordLoad(record,_force,_pt,null,sample.region);if(dynamic)b.addForceAtPoint(_force,_pt,true);}
   else{_netForce.add(_force);_cross.crossVectors(_arm,_force);_netTorque.add(_cross);}
  }
 }
 if(!needsSamples&&dynamic&&(_netForce.lengthSq()||_netTorque.lengthSq())){
  b.addForce(_netForce,true);
  b.addTorque(_netTorque,true);
 }
 const wet=wetVolume/record.fluidVolume;
 if(soundContacts&&dynamic){
  if(wet<.015)record.entryArmed=true;
  else if(record.entryArmed&&wet>=.06){
   record.entryArmed=false;
   const vy=b.linvel().y,speed=(flow?.y??0)-vy;
   if(vy<-.08&&speed>.12){
    const {sim}=soundContacts,fluid=entryMaterial??(sim.sea?sim.groundMaterial:sim.waterMaterial);
    const x=entryX/wetVolume,y=entryY/wetVolume,z=entryZ/wetVolume;
    if(fluid&&(!sea?.bedHeight||y>sea.bedHeight(x,z))){
     // d(displaced volume)/d(penetration) estimates the wetted footprint,
     // so an edge-first entry excites a different transient from a flat slap.
     const width=Math.cbrt(record.fluidVolume);
     const area=Math.max(0,wet-(record.wetFraction??0))*record.fluidVolume/(dt*speed);
     const footprint=Math.max(.25*width,Math.min(3*width,2*Math.sqrt(area/Math.PI)));
     soundContacts.waterEntry({x,y,z},record.colliders[0]?.soundMaterial,fluid,
      footprint,Math.min(mass,record.fluidVolume*fluid.density),speed,b.handle);
    }
   }
  }
 }
 if(sea&&record.wetFraction!==undefined&&record.wetFraction<.1&&wet>=.1&&b.linvel().y<-.55){
  record.entryImpact=true;
 }
 record.wetFraction=wet;
}

// Probe the actual collision surface, including holes in compound sculpts and fixed parts.
export function waveImpact(sim,record){
 const sea=sim.sea??sim.pondSea,entry=record.entryImpact,b=record.body;
 if(!entry&&(sea.speed<4||sea.time<(record.nextProbe||0)))return;
 const center=new Vector3().copy(record.probeCenter).applyQuaternion(b.rotation()).add(b.translation());
 sampleWaveContact(sea,record,center,record.probeRadius,b.linvel(),(origin,dir,reach)=>{
  const ray=new sim.R.Ray(origin,dir);
  const hit=sim.world.castRayAndGetNormal(ray,reach,true,undefined,undefined,undefined,undefined,c=>c.parent()?.handle===b.handle);
  return hit&&{point:ray.pointAt(hit.timeOfImpact),normal:hit.normal};
 });
}
export function sampleWaveContact(sea,record,center,radius,velocity,probe){
 const entry=record.entryImpact;
 record.entryImpact=false;record.nextProbe=sea.time+.18;
 const level=sea.height(center.x,center.z);
 if(sea.bedHeight&&sea.bedHeight(center.x,center.z)>=level)return;
 if(Math.abs(center.y-level)>radius+(entry?.45:.08))return;
 const flow=sea.flow(center.x,center.z),relative=(flow.x-velocity.x)*sea.wx+(flow.z-velocity.z)*sea.wz;
 if(!entry&&(flow.y<.12||relative<.23||sea.time<(record.nextBreaker||0)))return;
 record.probes=(record.probes||0)+1;
 const lateral=Math.sin(record.probes*2.39996)*.53*radius;
 const x=center.x-sea.wz*lateral,z=center.z+sea.wx*lateral;
 const hit=probe({x:x-sea.wx*(radius+.12),y:sea.height(x,z),z:z-sea.wz*(radius+.12)},
  {x:sea.wx,y:0,z:sea.wz},2*radius+.24);
 if(!hit){
  if(entry){
   const splashReach=Math.max(0.75,Math.min(2.8,0.85+radius*1.8));
   sea.splash(center.x,center.z,Math.min(2.4,.45+Math.abs(velocity.y)*.16,Math.max(.45,radius*2)),0,0,splashReach);
   record.nextBreaker=sea.time+.38;
  }
  return;
 }
 const {point,normal}=hit,sx=point.x+.06*normal.x,sz=point.z+.06*normal.z;
 if(entry){const splashReach=Math.max(0.75,Math.min(2.8,0.85+radius*1.8));sea.splash(sx,sz,Math.min(2.4,.4+Math.abs(velocity.y)*.13,Math.max(.45,radius*2)),normal.x*.5,normal.z*.5,splashReach);}
 else{
  const length=Math.hypot(normal.x,normal.z)||1;
  sea.breakCrest(sx,sz,Math.min(2.5,relative*.7+flow.y*.4),normal.x/length,normal.z/length,false,radius);
 }
 record.nextBreaker=sea.time+.38;
}
