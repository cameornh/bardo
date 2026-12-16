// A pair gathers loose grains from its own perch tile. Keep only immutable
// references to the original finds in the wildlife graph, never a copy of
// their changing positions, velocities or ownership.
export function pebbleSite(tile,key,seat,land){
 const sea=land.climate.seaLevelOffset;
 const [xx,zz,xz]=perchShape(tile.ellipsoids[seat.i]);
 const normal=Math.atan2(2*xz,xx-zz)*.5+Math.PI*.5;
 const r=Math.max(.24,seat.radius*1.7+.16);
 const x=seat.x+r*Math.cos(normal),z=seat.z+r*Math.sin(normal);
 if(land.height(x,z)<sea+.045)return;
 const finds=[];
 for(const {x:px,z:pz,baseH,id,grain,mass,fixed,indices} of tile.groups){
  if(fixed||!indices.length||!grain?.stone?.startsWith('pebble-')||grain.length>.034||baseH<sea+.05)continue;
  const d=Math.hypot(px-x,pz-z);
  if(d<.17||d>5)continue;
  finds.push({id,x:px,z:pz,baseH,mass,grain:{...grain},stoneId:px+','+pz,d});
 }
 if(!finds.length)return;
 finds.sort((a,b)=>a.d-b.d);
 return {x,z,normal,key,finds:finds.slice(0,10)};
}

function perchShape(e){
 const {ax,az,bx,bz,nx,nz}=e;
 return [ax*ax+bx*bx+nx*nx,az*az+bz*bz+nz*nz,ax*az+bx*bz+nx*nz];
}

function slot(site,j){
 const angle=site.normal+(j-3.5)*.445;
 return {x:site.x+.103*Math.cos(angle),z:site.z+.103*Math.sin(angle)};
}

// At first residency the pair has already gathered its local stones. Move
// the original bodies once. A washed-out site must be repaired by its owners,
// even after unloading the sector and returning to it much later.
export function establishCrescents(sim,stones){
 if(!sim?.sketchWildlife||!stones?.motion||!sim.sectorRecords?.size)return;
 if(stones.shingleStream===sim._lastStreamKey&&stones.shingleId===sim.nextId)return;
 stones.shingleStream=sim._lastStreamKey;stones.shingleId=sim.nextId;
 const settled=stones.settledSites??=new Set();
 for(const a of sim.agents){
  const site=a.pebbleSite;
  if(!site)continue;
  const key=site.key+'/'+site.x+','+site.z;
  if(settled.has(key))continue;
  settled.add(key);
  for(let j=0;j<Math.min(site.finds.length,8);j++){
   const f=site.finds[j],{x,z}=slot(site,j);
   if(stones.local.has(f.stoneId)||stones.bed(x,z)<stones.sea.seaLevel+.015)continue;
   const s=stones.track(f,site.key);
   place(s,x,z,stones,0);
   s.rotation.identity();s.angle=0;
  }
 }
}

export function stopGathering(a,time){
 a.haulId=null;a.fetchIndex=null;a.probe=null;
 a.gatherAfter=time+6;
}

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// Centre of the pebble in forward/up/side body lengths. The renderer wraps
// the nose around this point and the physics clock moves the original grain.
export function noseGrip(a){
 const probe=a.probe,bow=probe?.bow??0;
 const walk=Math.min(1,(a.speed??0)/.26);
 const y=-.054+.021*walk*(1-Math.cos(2*a.gait))+.024*(a.turnStep??0);
 if(!bow)return [.322,y,0];
 const scale=a.len*a.sizeScale,c=Math.cos(a.yaw),s=Math.sin(a.yaw);
 const x=(probe.x-a.x)/scale,z=(probe.z-a.z)/scale;
 return [.322+bow*(x*c+z*s-.322),y+bow*((probe.y-a.y)/scale-y),bow*(z*c-x*s)];
}

// Keep the feet planted for the bow. Close only on contact, then reverse
// the motion at the destination before walking off empty.
function handlePebble(a,f,time){
 const p=a.probe,t=time-p.start;
 p.bow=ease(t/.45)*ease((1.25-t)/.45);
 const close=ease((t-.45)/.35);
 p.curl=p.setting?1-close:close;
 if(p.setting&&t>=.48){
  a.placedStone=f.stoneId;a.haulId=null;
 }else if(!p.setting&&t>=.76){
  a.haulId=f.stoneId;a.placedStone=null;
 }
 if(t>=1.25){
  if(p.setting)stopGathering(a,time);
  else a.probe=null;
 }
 return {paused:true,action:p.setting?'setting down a pebble':'scooping up a pebble'};
}

// Run decisions identically against the live stone map and a worker snapshot.
export function gatherTarget(a,p,ctx,busy){
 const site=a.pebbleSite,stones=ctx.sea?.stones,{time,land,seaLevel}=ctx;
 if(!site||!stones||!p||busy||Math.hypot(p.x-site.x,p.z-site.z)>1.1||land.height(site.x,site.z)<seaLevel+.015){
  if(a.haulId||a.fetchIndex!=null)stopGathering(a,time);
  return;
 }
 if(a.fetchIndex==null){
  a.gatherAfter??=time+3+(a.id%5);
  if(!a.onPerch||time<a.gatherAfter)return;
  // Share a half circle, starting beside the branch and building out.
  // Recheck each slot so a wave or a hand can undo the work.
  const offset=a.seatSide>0?1:0;
  for(let j=offset;j<8;j+=2){
   const {x,z}=slot(site,j);
   let occupied=false;
   for(const find of site.finds){
    const b=stones.local.get(find.stoneId);
    if(b&&!b.held&&!b.skipper&&Math.hypot(b.px-x,b.pz-z)<.034){occupied=true;break;}
   }
   if(occupied)continue;
   for(let i=offset;i<site.finds.length;i+=2){
    const f=site.finds[i],s=stones.local.get(f.stoneId);
    if(s&&(s.held||s.skipper||s.speed>.035||s.lift>.01||Math.hypot(s.px-site.x,s.pz-site.z)<.16))continue;
    const px=s?.px??f.x,pz=s?.pz??f.z;
    if(land.height(px,pz)<seaLevel+.02||Math.hypot(px-site.x,pz-site.z)>5)continue;
    a.fetchIndex=i;a.dropX=x;a.dropZ=z;a.gatherUntil=time+68;
    break;
   }
   break;
  }
  if(a.fetchIndex==null){a.gatherAfter=time+14;return;}
 }
 const f=site.finds[a.fetchIndex];
 if(!f||a.haulId&&a.haulId!==f.stoneId){stopGathering(a,time);return;}
 const s=stones.local.get(f.stoneId);
 const x=s?.px??f.x,z=s?.pz??f.z;
 if(time>a.gatherUntil||s?.held||s?.skipper&&s.skipper!==a.id||
    (!a.haulId&&(s?.speed>.08||land.height(x,z)<seaLevel))){
  stopGathering(a,time);return;
 }
 if(a.probe){
  if(!a.probe.setting&&!a.haulId&&Math.hypot(x-a.probe.x,z-a.probe.z)>.006){
   stopGathering(a,time);return;
  }
  return handlePebble(a,f,time);
 }
 const tx=a.haulId?a.dropX:x,tz=a.haulId?a.dropZ:z;
 const dx=tx-a.x,dz=tz-a.z,d=Math.hypot(dx,dz),scale=a.len*a.sizeScale;
 const reach=.57*scale;
 if(!a.onPerch&&!a.jumping&&!a.turnLeft&&Math.abs(d-reach)<.035*scale&&
    dx*Math.cos(a.yaw)+dz*Math.sin(a.yaw)>.994*d){
  const y=land.height(tx,tz)+.5*f.grain.thickness;
  if(a.y-y>.93*scale){stopGathering(a,time);return;}
  a.probe={x:tx,y,z:tz,start:time,setting:!!a.haulId};
  return handlePebble(a,f,time);
 }
 return {x:tx,z:tz,reach};
}

// Apply the published intent on the physics clock, outside the renderer.
// The very same pebble stays pickable. A player grip always takes precedence.
export function moveGatheredStones(sim,stones){
 if(!sim?.sketchWildlife||!stones?.motion)return;
 const claims=stones.gathered??=new Map();
 for(const [id,{body,animal}] of claims){
  if(animal.haulId===id&&animal.alive!==false&&animal.emerged!==false&&!animal.carried&&!animal.releaseAlarm&&
     !body.held&&sim.agents.includes(animal))continue;
  delete body.skipper;
  if(!body.held){
   if(animal.placedStone===id&&Math.hypot(body.px-animal.dropX,body.pz-animal.dropZ)<.09)
    place(body,animal.dropX,animal.dropZ,stones,0);
   body.dropped=true;body.i=undefined;
  }
  claims.delete(id);
 }
 for(const a of sim.agents){
  if(!a.haulId||a.carried||a.releaseAlarm||a.alive===false||a.emerged===false)continue;
  const site=a.pebbleSite,f=site?.finds[a.fetchIndex];
  if(!f||a.haulId!==f.stoneId)continue;
  const s=stones.track(f,site.key);
  if(s.held||s.skipper&&s.skipper!==a.id||Math.hypot(s.px-a.x,s.pz-a.z)>.21)continue;
  if(!s.skipper){
   claims.set(f.stoneId,{body:s,animal:a});s.skipper=a.id;
  }
  const [x,y,z]=noseGrip(a),scale=a.len*a.sizeScale,c=Math.cos(a.yaw),sn=Math.sin(a.yaw);
  place(s,a.x+scale*(c*x-sn*z),a.z+scale*(sn*x+c*z),stones,a.y+scale*y-.5*s.thickness);
 }
}
function place(s,x,z,stones,y){
 s.px=x;s.pz=z;s.dx=x-s.x;s.dz=z-s.z;s.travel=s.dx*s.ux+s.dz*s.uz;
 s.floor=stones.bed(x,z);s.lift=y?Math.max(0,y-s.floor):0;
 s.vx=s.vz=s.vy=s.wx=s.wy=s.wz=s.speed=0;
 if(Math.abs(s.px-s.indexX)>4||Math.abs(s.pz-s.indexZ)>4){
  s.indexX=s.px;s.indexZ=s.pz;stones.motion.revision++;
 }
 s.revision++;s.i=undefined;stones.cues=null;
}
