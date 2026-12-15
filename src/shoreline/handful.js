import {DX,DT,CAPACITY,clamp,smooth,sample,px,pz} from './model.js';

// Integrate the part of each sand column inside the grip. Open pits can't
// support overhangs, so every intercepted column settles from its top.
export function lift(f,x,z,r,rng){
 const y=sample(f,f.soil,x,z);
 const n=Math.max(2,Math.ceil(.42/r)),area=DX*DX/(n*n);
 const i0=Math.max(0,Math.floor((x-r)/DX+f.nx/2)),i1=Math.min(f.nx,Math.ceil((x+r)/DX+f.nx/2));
 const j0=Math.max(0,Math.floor((z-r)/DX+f.nz/2)),j1=Math.min(f.nz,Math.ceil((z+r)/DX+f.nz/2));
 const slices=[];
 let volume=0,liquid=0,saturation=0;
 for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
  const k=j*f.nx+i;
  const available=Math.max(0,f.soil[4*k+1]+f.moisture[k]);
  const free=Math.max(0,f.water[4*k]+f.impact[4*k+3]);
  const surfaceWet=clamp(available/CAPACITY);
  const wet=surfaceWet+(1-surfaceWet)*Math.max(.32*f.soil[4*k+3],smooth(.0001,.012,free));
  const start=slices.length;
  let removed=0;
  for(let a=0;a<n;a++)for(let b=0;b<n;b++){
   const u=px(f,i)+DX*((a+.5)/n-.5),v=pz(f,j)+DX*((b+.5)/n-.5);
   const dy=Math.sqrt(Math.max(0,r*r-(u-x)**2-(v-z)**2));
   if(!dy)continue;
   const top=Math.min(dy,sample(f,f.soil,u,v)+f.edit[k]-y);
   if(top<=-dy)continue;
   const dv=(top+dy)*area;
   volume+=dv;removed+=dv;saturation+=wet*dv;
   slices.push({x:u-x,z:v-z,bottom:-dy,top,wet,end:volume});
  }
  if(!removed)continue;
  // Move pore water along with its sediment, bounded by available storage.
  const depth=removed/(DX*DX),capacity=.30*depth;
  const pore=Math.min(capacity*surfaceWet,available);
  const absorbed=Math.min(free,Math.max(0,capacity*wet-pore));
  f.edit[k]-=depth;f.moisture[k]-=pore;
  if(absorbed){f.impact[4*k+3]-=absorbed;f.impactDirty=true;}
  liquid+=(pore+absorbed)*DX*DX;
  for(let a=start;a<slices.length;a++)slices[a].fraction=(pore+absorbed)/depth;
 }
 if(!volume)return null;
 f.dirty=f.moistureDirty=true;
 // Systematic volume sampling gives each ballistic packet the same mass.
 // Keep individual offsets and moisture while the hand supports the load.
 const count=Math.round(clamp(360+2600*r,480,1500)),particles=[];
 let k=0;
 for(let i=0;i<count;i++){
  const at=volume*(i+rng())/count;
  while(k<slices.length-1&&slices[k].end<at)k++;
  const s=slices[k],jitter=DX/n;
  particles.push({x:s.x+jitter*(rng()-.5),y:s.bottom+(s.top-s.bottom)*rng(),
   z:s.z+jitter*(rng()-.5),spin:rng()*6.283185,wet:s.wet,amount:volume/count,liquid:s.fraction*volume/count});
 }
 // Preserve the spatial moisture gradient while removing sampling error.
 const sampled=particles.reduce((total,p)=>total+p.liquid,0);
 for(const p of particles)p.liquid=sampled>0?p.liquid*liquid/sampled:liquid/count;
 // Deposit the loose, outermost grains over the denser core in the
 // transparent pass. This ordering is independent of the camera.
 const shell=p=>Math.max(Math.hypot(p.x,p.y,p.z),r+p.y);
 particles.sort((a,b)=>shell(a)-shell(b));
 return {x,y,z,r,volume,liquid,wet:saturation/volume,particles,
  vx:0,vy:0,vz:0,targetX:x,targetZ:z,height:.36,ground:y};
}

export function carry(hand){
 const h=hand.grip,f=hand.f;
 const rock=hand.hit(h.targetX,h.targetZ);
 const bed=sample(f,f.soil,h.targetX,h.targetZ);
 h.ground=Math.max(rock?rock.y+.91*rock.r:bed,h.targetY??bed);
 // Clear the whole scoop, including when the cursor points through
 // the opening between two supports. Keep sideways drops possible.
 for(const c of hand.packed.cells.values()){
  if((c.x-h.targetX)**2+(c.z-h.targetZ)**2<(.9*h.r)**2)h.ground=Math.max(h.ground,c.y+DX*.5);
 }
 // A critically damped hand follows the target in world space. Limit both
 // acceleration and speed, so a flick has a finite, reproducible impulse.
 const mass=1580*h.volume+1000*h.liquid;
 const rate=clamp(19/Math.sqrt(1+mass/60),5,19);
 const ax=rate*(rate*(h.targetX-h.x)-2*h.vx),az=rate*(rate*(h.targetZ-h.z)-2*h.vz);
 const ay=rate*(rate*(h.ground+h.r+h.height-h.y)-2*h.vy);
 const gain=DT*Math.min(1,clamp(1900/mass,3,54)/Math.max(.001,Math.hypot(ax,ay,az)));
 h.vx+=ax*gain;h.vy+=ay*gain;h.vz+=az*gain;
 const damp=Math.min(1,4.6/Math.max(.001,Math.hypot(h.vx,h.vy,h.vz)));
 h.vx*=damp;h.vy*=damp;h.vz*=damp;
 h.x+=h.vx*DT;h.y+=h.vy*DT;h.z+=h.vz*DT;
}

export function release(hand){
 const h=hand.grip;
 if(!h)return;
 // Until first contact, packets from a cohesive handful share a load.
 // A dry spill, hard throw or rock strike breaks that contact network.
 const batch=h.wet>.16?{intact:true}:null;
 for(const p of h.particles){
  // Damp grains fall together. Free grains fan out as they lose support.
  const speed=(.11+.72*(1-p.wet)**2)*(.32+.68*hand.rng());
  const vx=h.vx+speed*(p.x/h.r+.44*Math.cos(p.spin));
  const vz=h.vz+speed*(p.z/h.r+.44*Math.sin(p.spin));
  const vy=h.vy+speed*(hand.rng()-.6);
  hand.grains.push({...p,batch,fromGrip:true,x:h.x+p.x,y:h.y+p.y,z:h.z+p.z,vx,vy,vz});
 }
 hand.grip=null;
}
