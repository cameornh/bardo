// Local, planar waterline. Rotate the displacement ellipsoid with the
// trunk. A horizontal cut is a spherical cap in normalized body space.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function verticalRadius(a){
 const pitch=a.pitch||0;
 return .5*(a.sizeScale??1)*Math.hypot((a.height||.016)*Math.cos(pitch),(a.len||.07)*Math.sin(pitch));
}
export function immersion(y,surface,radius){
 const h=clamp(1+(surface-y)/Math.max(.0001,radius),0,2);
 return h*h*(3-h)/4;
}

// One commanded swim speed shared between climbing and horizontal motion.
// The preferred depth constrains intent only. A perceived escape bearing
// can point through the interface. The bed remains a solid support.
export function swimColumn(a,dt,bed,surface,target,pace,response,incline){
 const radius=verticalRadius(a);
 const floor=bed+radius;
 const goal=clamp(target,floor,Math.max(floor,surface-radius));
 const desired=incline==null?clamp(1.7*(goal-a.y),-pace,pace):pace*clamp(incline,-1,1);
 const horizontal=Math.sqrt(Math.max(0,pace*pace-desired*desired));
 let y=a.y,vy=a.vy||0,wetTime=0;
 // Neutrally buoyant at full immersion. The surrounding water takes the
 // reaction to propulsion and drag. Resolve the last body diameter in
 // short steps and integrate constant gravity exactly during free flight.
 const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
 for(let i=0;i<steps;i++){
  const wet=immersion(y+.5*h*vy,surface,radius);
  const k=response*wet;
  const accel=k*(desired-vy)-9.81*(1-wet);
  const dv=accel*(k>1e-6?-Math.expm1(-k*h)/k:h);
  y+=(vy+.5*dv)*h;
  vy+=dv;
  wetTime+=h*wet;
  if(y<floor){y=floor;vy=Math.max(0,vy);}
 }
 a.y=y;a.vy=vy;
 // Positive pitch is nose-down. No steering or tail thrust in air.
 const pitch=-Math.atan2(vy,Math.max(.05,a.speed||0));
 a.pitch=(a.pitch||0)+(clamp(pitch,-1.2,1.2)-(a.pitch||0))*(-Math.expm1(-8*wetTime));
 return {horizontal,wetTime};
}
