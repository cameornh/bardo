// Snapshot only the inputs to one cricket or katydid movement decision.
const inputs=['x','y','z','bed','phase','rank','voice','yaw','alarm','travel','hop','gait','rest','adult','perch','homeX','homeZ','stamina'];
const outputs=['phase','yaw','alarm','travel','hop','gait','rest','state'];
export function insectInputs(a){
 const copy={};
 for(const key of inputs)copy[key]=a[key];
 return copy;
}
export function sameMotion(a,inputsAtDispatch){
 for(const key of inputs)if(a[key]!==inputsAtDispatch[key])return false;
 return true;
}
export const startleDistance=(a,player)=>.84+.32*a.rank+.09*Math.min(6,player?.speed??0);
export function forecastMotion(a,dt,seaLevel,player,marsh){
  const dx=player?a.x-player.x:0,dz=player?a.z-player.z:0;
  const distance=player&&Math.abs(a.y-player.y)<2.3?Math.hypot(dx,dz):Infinity;
  const startle=startleDistance(a,player);
  a.alarm=Math.max(0,a.alarm-dt);
  if(distance<startle){
   a.alarm=3+5*a.rank;
   a.travel=0;
   if(!marsh&&distance<startle*.53&&a.hop<=0){
    a.yaw=Math.atan2(dz,dx)+.42*Math.sin(a.phase);
    a.hop=.32;
   }
  }
  a.phase=(a.phase+dt*(2+a.voice*.35))%(2*Math.PI);
  if(marsh){
   // Retreat down the sheltered side of the same stem, above the flood line.
   const target=Math.max(seaLevel+.055,a.bed+(a.adult?a.perch*(a.alarm>0?.42:1):.065));
   const delta=Math.max(-dt*.85*Math.sqrt(a.stamina??1),Math.min(dt*.13,target-a.y));
   a.y+=delta;
   a.travel=Math.abs(delta)>.00001?1:0;
   if(a.travel)a.gait=((a.gait??0)+delta*190)%(2*Math.PI);
   a.state=a.travel?'climbing':a.alarm?'hiding':'perched';
  }else{
   a.rest-=dt;
   if(!a.alarm&&a.rest<=0){
    a.rest=8+5*Math.sin(a.phase);
    a.travel=.55+.35*a.rank;
    const homeward=(a.x-a.homeX)**2+(a.z-a.homeZ)**2>.25;
    a.yaw=homeward?Math.atan2(a.homeZ-a.z,a.homeX-a.x):a.phase;
   }
   const stride=a.hop>0?Math.min(dt,a.hop)*1.22*Math.sqrt(a.stamina??1):Math.min(dt,a.travel)*.084;
   a.travel=Math.max(0,a.travel-dt);
   a.hop=Math.max(0,a.hop-dt);
   if(stride){
    const x=a.x+stride*Math.cos(a.yaw),z=a.z+stride*Math.sin(a.yaw);
    a.stepX=x;a.stepZ=z;
    a.gait=((a.gait??0)+stride*270)%(2*Math.PI);
   }
   a.state=a.hop?'jumping':a.alarm?'still and alert':a.travel?'foraging':'resting';
  }
}
export function commitMotion(a,pose,land,seaLevel,marsh){
 if(a!==pose)for(const key of outputs)a[key]=pose[key];
 if(marsh){a.y=pose.y;return;}
 if(pose.stepX!==undefined){
  const bed=land.height(pose.stepX,pose.stepZ);
  if(bed>seaLevel+.015){a.x=pose.stepX;a.z=pose.stepZ;a.bed=bed;}
 }
 // Preserve the two additions in the original body-height expression.
 a.y=a.bed+.007+.105*Math.sin(Math.PI*a.hop/.32);
}
export function predictInsects(rows,dt,seaLevel,player){
 return rows.map(({start,marsh})=>{
  const steps=[];
  let state=start;
  for(let i=0;i<6;i++){
   const pose={...state};
   forecastMotion(pose,dt,seaLevel,player,marsh);
   steps.push(pose);
   // The current edited terrain decides whether this step is possible.
   if(pose.stepX!==undefined)break;
   if(!marsh)pose.y=pose.bed+.007+.105*Math.sin(Math.PI*pose.hop/.32);
   state=pose;
  }
  return steps;
 });
}
