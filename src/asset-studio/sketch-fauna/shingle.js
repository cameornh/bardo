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

export function stopGathering(a,time){
 a.haulId=null;a.fetchIndex=null;
 a.gatherAfter=time+6;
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
   const angle=site.normal+(j-3.5)*.445;
   const x=site.x+.103*Math.cos(angle),z=site.z+.103*Math.sin(angle);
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
 const f=site.finds[a.fetchIndex],s=stones.local.get(f.stoneId);
 const x=s?.px??f.x,z=s?.pz??f.z;
 if(time>a.gatherUntil||s?.held||s?.skipper&&s.skipper!==a.id||
    (!a.haulId&&(s?.speed>.08||land.height(x,z)<seaLevel))){
  stopGathering(a,time);return;
 }
 if(!a.haulId&&Math.hypot(a.x-x,a.z-z)<.044&&!a.jumping){
  a.haulId=f.stoneId;a.placedStone=null;
 }
 if(!a.haulId)return {x,z};
 if(Math.hypot(a.x-a.dropX,a.z-a.dropZ)<.028){
  // Retain the requested placement for the rigid-body tick that sees release.
  a.placedStone=a.haulId;
  stopGathering(a,time);return;
 }
 return {x:a.dropX,z:a.dropZ};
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
  const reach=.262*a.len*a.sizeScale;
  place(s,a.x+reach*Math.cos(a.yaw),a.z+reach*Math.sin(a.yaw),stones,a.y-.01);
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
