import {DX,random,strand,clamp,sample,stamp} from './model.js';

// Independent rest elevations let sediment bury and later uncover objects.
// Only a moving object climbs a new bank. A stationary one can settle down.
export function seedDebris(f){
 const rng=random(477),objects=[];
 for(let i=0;i<194;i++){
  const stone=i>=148;
  const x=(rng()-.5)*Math.min(10,.84*f.w);
  const z=clamp(strand(x)+(stone ? .45:1.42)+(rng()-.5)*(rng()<.39 ? .54:3.63),-.38*f.d,.38*f.d);
  const r=stone ? .019+rng()**2*.058:.012+rng()**2*.042;
  objects.push({stone,x,z,r,y:sample(f,f.soil,x,z),vx:0,vz:0,angle:rng()*6.28,roll:0,
   tint:rng(),exposure:1,scour:0,lock:.65+.76*rng()});
 }
 return objects;
}

function current(f,x,z){
 const depth=sample(f,f.water,x,z);
 const den=Math.max(.005,depth);
 return {depth,u:sample(f,f.water,x,z,1)/den,v:sample(f,f.water,x,z,2)/den};
}

// Redirect grains around the exposed flanks on the ebb. Two small scour
// channels feed a tapering lee deposit. Every cut pays for its own ridge.
export function backwash(f,o,flow,dt,large=false){
 const {u,v,depth}=flow,speed=Math.hypot(u,v);
 const strength=clamp((-v-.072)*2.9)*clamp(depth/.009)*clamp(1-depth/.24)*(o.exposure??1);
 if(!strength){o.scour=Math.max(0,(o.scour??0)-dt*.014);return;}
 const gain=Math.min(1-(o.scour??0),dt*strength*.83);
 if(gain<=0)return;
 o.scour=(o.scour??0)+gain;
 const dx=u/speed,dz=v/speed,r=o.r;
 const width=large?r*.24:Math.max(DX*.72,r*.61);
 const reach=large?r*2.18:Math.max(.14,r*4.5);
 const n=Math.max(4,Math.ceil(reach/width));
 for(let i=0;i<n;i++){
  const t=(i+.5)/n,along=(large ? .68:.43)*r+t*reach;
  const x=o.x+dx*along,z=o.z+dz*along;
  const side=(large ? .96:.78)*r*(1-.68*t)+.4*width;
  const mass=gain*(1-t)*width*reach/n*(large ? .011:.0065);
  if(Math.abs(x)+side+2*width>f.w/2||Math.abs(z)+side+2*width>f.d/2)continue;
  for(const sign of [-1,1]){
   const cut=-stamp(f,x+sign*dz*side,z-sign*dx*side,width,-mass);
   stamp(f,x+sign*dz*width*.14,z-sign*dx*width*.14,width*1.14,cut);
  }
 }
}

// Integrate a round shell/pebble profile over each touched water column.
// Small objects displace a fraction of a cell rather than plugging it.
export function debrisFootprints(f,debris){
 for(const o of debris){
  if(!o.exposure)continue;
  const u=o.x/DX+f.nx/2,v=o.z/DX+f.nz/2,r=o.r/DX;
  const h=o.r*o.exposure*(o.stone ? .82:.22);
  for(let j=Math.max(0,Math.floor(v-r));j<Math.min(f.nz,v+r);j++)
   for(let i=Math.max(0,Math.floor(u-r));i<Math.min(f.nx,u+r);i++){
    let area=0;
    for(let y=0;y<3;y++)for(let x=0;x<3;x++){
     const d2=(i+(x+.5)/3-u)**2+(j+(y+.5)/3-v)**2;
     area+=Math.max(0,1-d2/(r*r));
    }
    const p=i+f.nx*j;
    f.barrier[p]=Math.max(f.barrier[p],h*area/9);
   }
 }
 f.barrierDirty=true;
}

export function moveDebris(hand,dt){
 const {f,rocks,debris}=hand;
 for(const o of debris){
  const bed=sample(f,f.soil,o.x,o.z);
  const relief=o.r*(o.stone ? .94:.32);
  o.y=Math.min(o.y,bed);
  o.exposure=clamp(1-(bed-o.y)/relief);
  const flow=current(f,o.x,o.z);
  const {u,v,depth}=flow;
  const speed=Math.hypot(u,v);
  const mobility=clamp(depth/relief)*o.exposure;
  // Drag grows with area and squared relative velocity, while submerged
  // weight grows with volume. Smaller, exposed shells move first.
  const threshold=(o.stone?1.89:1.10)*Math.sqrt(o.r)*o.lock;
  const tug=mobility*clamp((speed*mobility-threshold)*2.5);
  const drag=clamp(dt*(o.stone?5:10));
  o.vx+=(u*tug*(o.stone ? .47:.76)-o.vx)*drag;
  o.vz+=(v*tug*(o.stone ? .47:.76)-o.vz)*drag;
  if(!tug){o.vx*=.48;o.vz*=.48;}
  if(Math.hypot(o.vx,o.vz)>.003&&o.exposure>.12){
   let x=o.x+o.vx*dt,z=o.z+o.vz*dt;
   for(const r of rocks){
    const a=x-r.x,b=z-r.z,d=Math.hypot(a,b),gap=r.r*.93+o.r;
    if(d<gap&&d>.001&&r.exposure>.1){
     x+=a*(gap/d-1);z+=b*(gap/d-1);
    }
   }
   const dist=Math.hypot(x-o.x,z-o.z);
   o.x=clamp(x,-f.w*.42,f.w*.42);o.z=clamp(z,-f.d*.42,f.d*.42);
   o.y=sample(f,f.soil,o.x,o.z);
   o.angle+=dist/o.r*(o.tint-.5);o.roll+=dist/o.r;
  }
  if(o.exposure>.25&&speed>.095)backwash(f,o,flow,dt);
 }
 for(const r of rocks){
  // Sample outside the hydraulic footprint, including both flanks.
  const a=current(f,r.x-r.r*1.05,r.z),b=current(f,r.x+r.r*1.05,r.z);
  backwash(f,r,{u:(a.u+b.u)*.5,v:(a.v+b.v)*.5,depth:(a.depth+b.depth)*.5},dt,true);
 }
}
