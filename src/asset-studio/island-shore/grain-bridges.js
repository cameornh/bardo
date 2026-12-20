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
function predict(p,ground,g,dt,world){
 const v=p.body.linvel(),m=p.mass;
 p.vx=v.x;p.vy=v.y+g*dt*(1-p.pores.immersion*waterDensity*volume(p)/m);p.vz=v.z;
 p.inv=1/m;
 const w=p.body.angvel?.();
 p.invI=w?2.5/(m*p.radius**2):0;
 p.wx=w?.x??0;p.wy=w?.y??0;p.wz=w?.z??0;
 p.rx=p.rz=0;
 p.normal=0;p.bearing=0;p.loadArea=0;p.bondArea=0;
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
 const scale=Math.min(1,limit/Math.max(1e-12,Math.hypot(rx,rz)));
 p.wx+=rx*scale-p.rx;p.wz+=rz*scale-p.rz;
 p.rx=rx*scale;p.rz=rz*scale;
}

function prepare(l,dt){
 const {a,b}=l,dx=b.position.x-a.position.x,dy=b.position.y-a.position.y,dz=b.position.z-a.position.z;
 const length=Math.hypot(dx,dy,dz);
 if(length<1e-8)return false;
 const x=l.x=dx/length,y=l.y=dy/length,z=l.z=dz/length;
 const {area,tension,shear}=limits(a,b);
 l.area=area;l.cap=tension*dt;l.mu=tension?shear/tension:0;
 a.bondArea+=area;b.bondArea+=area;
 l.reduced=1/(a.inv+b.inv);
 // Apply the force at one shared face. A shear force at a centre alone
 // would create an external couple and hold up even a leaning stack.
 l.ra=length*a.radius/(a.radius+b.radius);l.rb=length-l.ra;
 l.tangent=1/(a.inv+b.inv+l.ra*l.ra*a.invI+l.rb*l.rb*b.invI);
 l.inertia=a.invI+b.invI?1/(a.invI+b.invI):0;
 l.bias=Math.min(20,.2/dt)*Math.max(0,length-l.rest);
 l.bending=false;
 l.jx=l.jy=l.jz=l.tx=l.ty=l.tz=0;
 return true;
}

function project(l){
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
 if(!l.inertia)return;
 const mx=y*iz-z*iy,my=z*ix-x*iz,mz=x*iy-y*ix;
 a.wx+=ra*a.invI*mx;a.wy+=ra*a.invI*my;a.wz+=ra*a.invI*mz;
 b.wx+=rb*b.invI*mx;b.wy+=rb*b.invI*my;b.wz+=rb*b.invI*mz;
 // Opposing couples at the plastic moment of a circular neck.
 // Compressive contact extends the rolling resistance over the face.
 const moment=(l.cap*4/(3*Math.PI)+Math.max(0,-n))*Math.sqrt(l.area/Math.PI);
 const tx=l.tx+(b.wx-a.wx)*l.inertia,ty=l.ty+(b.wy-a.wy)*l.inertia,tz=l.tz+(b.wz-a.wz)*l.inertia;
 const torque2=tx*tx+ty*ty+tz*tz,k=torque2>moment**2?moment/Math.sqrt(torque2):1;
 l.bending=k<1;
 const ux=k*tx-l.tx,uy=k*ty-l.ty,uz=k*tz-l.tz;
 l.tx+=ux;l.ty+=uy;l.tz+=uz;
 a.wx+=a.invI*ux;a.wy+=a.invI*uy;a.wz+=a.invI*uz;
 b.wx-=b.invI*ux;b.wy-=b.invI*uy;b.wz-=b.invI*uz;
}

export function supportLoads(capillary,ground,gravity,dt,world){
 if(!capillary.islands.some(i=>!i.cached))return;
 const links=[],feet=[];
 for(const island of capillary.islands){
  if(island.cached)continue;
  island.feet=[];island.loaded=false;
  for(const p of island.packets){
   predict(p,ground,gravity,dt,world);
   if(!p.body.isSleeping())island.loaded=true;
  }
  for(const p of island.feet)feet.push(p);
 }
 for(const l of capillary.links.values()){
  if(!l.a.island.cached&&l.a.island===l.b.island&&prepare(l,dt))links.push(l);
 }
 for(let i=0;i<32&&links.length;i++){
  for(const p of feet)bearing(p);
  if(i%2)for(let j=links.length-1;j>=0;j--)project(links[j]);
  else for(const l of links)project(l);
 }
 for(const p of feet){
  if(!links.length)bearing(p);
  p.loadArea+=p.normal*p.mass;
 }
 for(const l of links){
  const {a,b,jx:x,jy:y,jz:z}=l;
  const n=x*l.x+y*l.y+z*l.z,compression=Math.max(0,-n);
  a.loadArea+=compression;b.loadArea+=compression;
  const limit=l.mu*(l.cap+compression);
  if(l.bending||n>=l.cap||x*x+y*y+z*z-n*n>limit*limit)a.island.loaded=true;
 }
 // Wake a connected pile together so a change in one limit never causes
 // the result to depend on where that link appeared in the iteration.
 for(const {a,b,jx:x,jy:y,jz:z} of links){
  if(!a.island.loaded)continue;
  a.body.applyImpulse({x,y,z},true);
  b.body.applyImpulse({x:-x,y:-y,z:-z},true);
 }
 for(const island of capillary.islands)if(!island.cached)for(const p of island.packets){
  if(p.invI&&!p.body.isSleeping())p.body.setAngvel({x:p.wx,y:p.wy,z:p.wz},false);
  const face=volume(p)/(2*p.radius);
  p.pores.pressure=p.loadArea/(dt*Math.max(face,p.bondArea+p.bearing*face));
 }
}
