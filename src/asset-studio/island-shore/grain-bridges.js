// Movable bulk sand. Volume is the original packed volume in m³, not the
// visual sphere. Its dry mass is invariant. Liquid mass rides with the solid.
export const unit=x=>Math.max(0,Math.min(1,x));
export const waterDensity=1000;
export const volume=p=>p.volume??4*Math.PI*p.radius**3/3;

// Laplace pressure scale for a wetted throat. A sparse liquid content
// connects only part of the face. Flooding removes the air/water interface.
// The pore scale belongs to the medium and is independent of parcel size.
export function wettingPressure(saturation,packing,throat=4.6e-6){
 return .144/throat*(packing/.62)**2*(1-unit(saturation))**.9;
}

export function suction(saturation,packing,throat){
 return wettingPressure(saturation,packing,throat)*(1-Math.exp(-28*unit(saturation)));
}

export function initPores(p,group){
 if(p.pores)return p.pores;
 const m=group.material??{},v=volume(p),voids=unit(m.porosity??.38);
 const wet=unit(p.shoreWet??group.surfaceMoisture??group.wet??0);
 const capacity=voids*v,retention=unit(m.waterAffinity??.5);
 const s=p.pores={capacity,packing:1-voids,retention,water:capacity*retention*wet,
  dry:v*(m.density??1600),friction:m.friction??.6,permeability:m.permeability??1e-12,
  throat:m.poreThroat,pressure:0,immersion:0,excessHeat:0};
 refresh(p);
 return s;
}

export function refresh(p){
 const s=p.pores;
 s.saturation=s.capacity?unit(s.water/s.capacity):0;
 s.suction=suction(s.saturation,s.packing,s.throat);
 p.shoreWet=unit(s.saturation/Math.max(.001,s.retention));
 s.bond=unit(s.suction/9000);
 // A bridge reaches about one meniscus radius beyond contact. Similar
 // parcels scale that reach with the cube root of available water volume.
 s.reach=.16*Math.cbrt(s.water*(1-s.saturation)/volume(p));
}

// Change the collider mass without silently accelerating it. Outgoing
// water leaves at the grain velocity. Incoming water brings its own impulse.
export function wetMass(p){
 const s=p.pores;
 const m=s.dry+s.water*waterDensity;
 if(p.mass===m)return;
 p.mass=m;
 if(!p.body?.collider)return;
 p.body.collider(0).setMass(m);
 p.body.recomputeMassPropertiesFromColliders();
}

export function takeWater(p,amount,flow,heatPerVolume=0){
 const s=p.pores;
 if(amount<0&&s.water)s.excessHeat*=Math.max(0,1+amount/s.water);
 if(amount>0)s.excessHeat+=amount*heatPerVolume;
 if(amount>0&&flow&&!p.resting&&p.body?.linvel){
  const v=p.body.linvel();
  const share=waterDensity*amount/(s.dry+waterDensity*(s.water+amount));
  p.body.setLinvel({x:v.x+(flow.x-v.x)*share,y:v.y+((flow.y??0)-v.y)*share,z:v.z+(flow.z-v.z)*share},false);
  const w=p.body.angvel?.();
  if(w)p.body.setAngvel({x:w.x*(1-share),y:w.y*(1-share),z:w.z*(1-share)},false);
 }
 s.water+=amount;
 refresh(p);
}

export function strength(p,group){
 const s=initPores(p,group);
 wetMass(p);
 p.lastBond=s.suction;
 return {adhesion:p.scoured?0:s.bond,yield:p.scoured?0:s.suction/9000};
}

// Harmonic mean of opposing face areas. Splitting the same section into
// narrower parallel paths partitions its strength. Series links carry the
// same force. Compression increases the shear that friction can carry.
export function bridgeFace(a,b){
 return 1/(a.radius/volume(a)+b.radius/volume(b));
}
export function limits(a,b,compression=0){
 const area=bridgeFace(a,b),sa=a.pores,sb=b.pores;
 const tension=area*Math.min(sa.suction,sb.suction);
 return {area,tension,shear:Math.min(sa.friction,sb.friction)*(tension+Math.max(0,compression))};
}

// Sequential impulses in the same velocity frame as the rigid solver.
// Include the coming gravity kick and constrain only a unilateral bearing
// in this prediction. Rapier supplies the actual external ground reaction.
// All impulses applied here are internal and equal and opposite.
function carriesLoad(world,p){
 if(!world)return false;
 let seated=false;
 const c=p.body.collider(0);
 world.contactPairsWith(c,other=>{
  if(seated||!other.parent()?.isFixed())return;
  world.contactPair(other,c,(contact,flip)=>{
   if(contact.normal().y*(flip?-1:1)<=.15)return;
   for(let i=0;i<contact.numContacts();i++)if(contact.contactImpulse(i)>0||contact.contactDist(i)<=0){seated=true;break;}
  });
 });
 return seated;
}
// Keep the sweeps on small, consistently shaped numeric records. A live
// packet also accumulates grip, erosion, sound, heat and sleep metadata.
// None of those lookups belong in the per-contact iteration.
function predict(p,ground,g,dt,world){
 const v=p.motion&&!p.resting?p.motion:p.body.linvel(),m=p.mass,w=p.body.angvel?.();
 const u=p.prediction??={vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,rx:0,rz:0,normal:0,
  inv:0,invI:0,mass:0,radius:0};
 u.vx=v.x;u.vy=v.y+g*dt*(1-p.pores.immersion*waterDensity*volume(p)/m);u.vz=v.z;
 u.inv=1/m;u.mass=m;u.radius=p.radius;
 u.invI=w?2.5/(m*p.radius**2):0;
 u.wx=w?.x??0;u.wy=w?.y??0;u.wz=w?.z??0;
 u.rx=u.rz=0;u.normal=0;
 u.jx=u.jy=u.jz=0;u.linked=false;
 p.bearing=0;p.loadArea=0;p.bondArea=0;
 const bed=ground(p.position.x,p.position.z,p);
 const gap=p.position.y-p.radius-bed;
 if(!p.held&&(gap<=.08*p.radius||carriesLoad(world,p))){
  p.bedDatum=bed;
  p.bearing=1;
  p.island.feet.push(p);
 }
}

function bearing(p){
 // The predictor may unload a foot. Never apply a downward constraint
 // to a contact that would lift off the ground.
 const next=Math.max(0,p.normal-p.vy);
 p.vy+=next-p.normal;p.normal=next;
 // The finite bearing can move its centre of pressure within the foot.
 // Once the moment exceeds that lever, the parcel can tip.
 const rx=p.rx-p.wx,rz=p.rz-p.wz,limit=next*p.mass*p.radius*p.invI;
 const r2=rx*rx+rz*rz;
 const scale=r2>limit*limit?limit/Math.sqrt(r2):1;
 p.wx+=rx*scale-p.rx;p.wz+=rz*scale-p.rz;
 p.rx=rx*scale;p.rz=rz*scale;
}

function prepare(link,dt){
 const {a,b}=link,dx=b.position.x-a.position.x,dy=b.position.y-a.position.y,dz=b.position.z-a.position.z;
 const length=Math.sqrt(dx*dx+dy*dy+dz*dz);
 if(length<1e-8)return false;
 const l=link.constraint??={a:null,b:null,x:0,y:0,z:0,cap:0,mu:0,arm:0,reduced:0,
  ra:0,rb:0,tangent:0,inertia:0,bias:0,bending:false,jx:0,jy:0,jz:0,tx:0,ty:0,tz:0};
 const u=l.a=a.prediction,v=l.b=b.prediction;
 l.x=dx/length;l.y=dy/length;l.z=dz/length;
 const {area,tension,shear}=limits(a,b);
 l.arm=Math.sqrt(area/Math.PI);l.cap=tension*dt;l.mu=tension?shear/tension:0;
 a.bondArea+=area;b.bondArea+=area;
 l.reduced=1/(u.inv+v.inv);
 // Apply the force at one shared face. A shear force at a centre alone
 // would create an external couple and hold up even a leaning stack.
 l.ra=length*a.radius/(a.radius+b.radius);l.rb=length-l.ra;
 l.tangent=1/(u.inv+v.inv+l.ra*l.ra*u.invI+l.rb*l.rb*v.invI);
 l.inertia=u.invI+v.invI?1/(u.invI+v.invI):0;
 l.bias=Math.min(20,.2/dt)*Math.max(0,length-link.rest);
 l.bending=false;
 l.jx=l.jy=l.jz=l.tx=l.ty=l.tz=0;
 return true;
}

function project(l,check){
 const {a,b,x,y,z,ra,rb}=l;
 const wx=a.wx*ra+b.wx*rb,wy=a.wy*ra+b.wy*rb,wz=a.wz*ra+b.wz*rb;
 const dx=b.vx-a.vx-wy*z+wz*y,dy=b.vy-a.vy-wz*x+wx*z,dz=b.vz-a.vz-wx*y+wy*x;
 const correction=(dx*x+dy*y+dz*z)*(l.reduced-l.tangent)+l.bias*l.reduced;
 const jx=l.jx+dx*l.tangent+x*correction,jy=l.jy+dy*l.tangent+y*correction,jz=l.jz+dz*l.tangent+z*correction;
 const n=jx*x+jy*y+jz*z;
 const t2=Math.max(0,jx*jx+jy*jy+jz*jz-n*n);
 const limit=l.mu*(l.cap+Math.max(0,-n));
 const scale=t2>limit*limit?limit/Math.sqrt(t2):1;
 const normal=Math.min(n,l.cap)-scale*n;
 const ix=jx*scale+x*normal-l.jx,iy=jy*scale+y*normal-l.jy,iz=jz*scale+z*normal-l.jz;
 l.jx+=ix;l.jy+=iy;l.jz+=iz;
 a.vx+=ix*a.inv;a.vy+=iy*a.inv;a.vz+=iz*a.inv;
 b.vx-=ix*b.inv;b.vy-=iy*b.inv;b.vz-=iz*b.inv;
 // Residuals use velocity at the lighter grain and surface speed at
 // the smaller inertia. Both must settle, including pure bending.
 const active=check&&(ix*ix+iy*iy+iz*iz)*Math.max(a.inv,b.inv)**2>check;
 if(!l.inertia)return active;
 const mx=y*iz-z*iy,my=z*ix-x*iz,mz=x*iy-y*ix;
 a.wx+=ra*a.invI*mx;a.wy+=ra*a.invI*my;a.wz+=ra*a.invI*mz;
 b.wx+=rb*b.invI*mx;b.wy+=rb*b.invI*my;b.wz+=rb*b.invI*mz;
 // Opposing couples at the plastic moment of a circular neck.
 // Compressive contact extends the rolling resistance over the face.
 const moment=(l.cap*4/(3*Math.PI)+Math.max(0,-n))*l.arm;
 const tx=l.tx+(b.wx-a.wx)*l.inertia,ty=l.ty+(b.wy-a.wy)*l.inertia,tz=l.tz+(b.wz-a.wz)*l.inertia;
 const torque2=tx*tx+ty*ty+tz*tz,k=torque2>moment**2?moment/Math.sqrt(torque2):1;
 l.bending=k<1;
 const ux=k*tx-l.tx,uy=k*ty-l.ty,uz=k*tz-l.tz;
 l.tx+=ux;l.ty+=uy;l.tz+=uz;
 a.wx+=a.invI*ux;a.wy+=a.invI*uy;a.wz+=a.invI*uz;
 b.wx-=b.invI*ux;b.wy-=b.invI*uy;b.wz-=b.invI*uz;
 return active||check&&(ux*ux+uy*uy+uz*uz)*Math.max(a.radius*a.invI,b.radius*b.invI)**2>check;
}

function solve(island,limit,tolerance){
 const joints=island.constraints,feet=island.feet;
 // A disconnected island cannot change this solve. Preserve the original
 // order within each connected component, including the reverse sweep.
 if(!joints?.length){
  for(const p of feet)bearing(p.prediction);
  return;
 }
 let settled=false;
 for(let i=0;i<limit;i++){
  const check=tolerance&&i%4>=2?tolerance*tolerance:0;
  let active=false;
  for(const p of feet){
   const u=p.prediction;
   const vy=u.vy,wx=u.wx,wz=u.wz;
   bearing(u);
   if(check&&((vy-u.vy)**2+u.radius**2*((wx-u.wx)**2+(wz-u.wz)**2)>check))active=true;
  }
  const inc=i%2?-1:1;
  for(let j=inc<0?joints.length-1:0;j>=0&&j<joints.length;j+=inc){
   if(project(joints[j],active?0:check))active=true;
  }
  if(check&&!active&&settled){island.sweeps=i+1;return;}
  settled=!!check&&!active;
 }
 island.sweeps=limit;
}

// A saturated bond can still be in static equilibrium. The predictor
// includes the bed normal, but only Rapier sees the other contacts and
// ground friction. Let the full solver demonstrate equilibrium over a
// second quiet interval before accepting sleep at a friction limit.
// Accumulate displacement from one reference, so steady creep is visible.
function settledUnderLoad(island,dt){
 let stable=true;
 for(const p of island.packets){
  if(!p.resting||p.held||p.scoured){stable=false;break;}
  const {x,y,z}=p.position,s=p.pores,q=p.loadReference;
  const slop=Math.min(.001,p.radius*.02);
  if(!q||p.bearing!==q.bearing||p.contacts!==q.contacts||
     p.bearing&&Math.abs(p.bedDatum-q.bed)>slop||
     (x-q.x)**2+(y-q.y)**2+(z-q.z)**2>slop*slop||
     Math.abs(s.suction-q.suction)>Math.max(1,.02*q.suction)||
     Math.abs(s.immersion-q.immersion)*p.radius>slop){
   p.loadReference={x,y,z,bed:p.bedDatum,bearing:p.bearing,contacts:p.contacts,
    suction:s.suction,immersion:s.immersion,seconds:0};
   stable=false;
  }else if((q.seconds+=dt)<.32)stable=false;
 }
 return stable;
}

export function supportLoads(capillary,ground,gravity,dt,world){
 if(!capillary.islands.some(i=>!i.cached))return;
 const links=[];
 const limit=capillary.maxSweeps??32;
 // Stop on two opposite sweeps below 10 µm/s (0.083 µm per 120 Hz
 // step). Re-evaluate every active component every tick, even at rest.
 const tolerance=capillary.convergence===false?0:1e-5;
 for(const island of capillary.islands){
  if(island.cached)continue;
  island.feet=[];island.loaded=false;island.constraints=null;
  for(const p of island.packets){
   predict(p,ground,gravity,dt,world);
   if(!p.body.isSleeping())island.loaded=true;
  }
 }
 for(const l of capillary.links.values()){
  if(!l.a.island.cached&&l.a.island===l.b.island&&prepare(l,dt)){
   links.push(l);(l.a.island.constraints??=[]).push(l.constraint);
  }
 }
 for(const island of capillary.islands)if(!island.cached){
  solve(island,limit,tolerance);
  island.constraints=null;
  for(const p of island.feet)p.loadArea+=p.prediction.normal*p.mass;
 }
 for(const link of links){
  const {a,b,constraint:l}=link;
  const {jx:x,jy:y,jz:z}=l;
  // Expose the resultant on the physical contact for section diagnostics.
  link.jx=x;link.jy=y;link.jz=z;link.tx=l.tx;link.ty=l.ty;link.tz=l.tz;
  const n=x*l.x+y*l.y+z*l.z,compression=Math.max(0,-n);
  a.loadArea+=compression;b.loadArea+=compression;
  // Sum both sides in double precision before crossing the rigid-body
  // boundary. No world steps occur between the individual impulses.
  const u=a.prediction,v=b.prediction;
  u.jx+=x;u.jy+=y;u.jz+=z;v.jx-=x;v.jy-=y;v.jz-=z;
  u.linked=v.linked=true;
  const limit=l.mu*(l.cap+compression);
  if(l.bending||n>=l.cap||x*x+y*y+z*z-n*n>limit*limit)a.island.atLimit=true;
 }
 for(const island of capillary.islands){
  if(island.cached)continue;
  const checking=!island.loaded&&island.atLimit&&world&&island.support;
  if(checking&&!settledUnderLoad(island,dt))island.loaded=true;
  else{
   if(!checking&&island.atLimit)island.loaded=true;
   for(const p of island.packets)p.loadReference=null;
  }
  island.atLimit=false;
 }
 // Wake a connected pile together so a change in one limit never causes
 // the result to depend on where that link appeared in the iteration.
 for(const island of capillary.islands)if(!island.cached)for(const p of island.packets){
  const u=p.prediction;
  if(island.loaded&&u.linked)p.body.applyImpulse({x:u.jx,y:u.jy,z:u.jz},true);
  if(u.invI&&!p.body.isSleeping())p.body.setAngvel({x:u.wx,y:u.wy,z:u.wz},false);
  const face=volume(p)/(2*p.radius);
  p.pores.pressure=p.loadArea/(dt*Math.max(face,p.bondArea+p.bearing*face));
 }
}
