import {fluidImpulse} from './animal-water.js';

export const fishers={
 leastTerns:{id:'least-tern',guild:'leastTerns',commonName:'Least tern',scientific:'Sternula antillarum',
  group:'Plunge diver',scaleRangeCm:[21,23],bodyHeight:.20,width:.21,span:2.31,legs:.108,
  color:[.60,.65,.71],accent:[.98,.53,.016],surveySalt:80911,cruise:4.6},
 blackSkimmers:{id:'black-skimmer',guild:'blackSkimmers',commonName:'Black skimmer',scientific:'Rynchops niger',
  group:'Surface fisher',scaleRangeCm:[40,50],bodyHeight:.232,width:.23,span:2.51,legs:.112,
  color:[.017,.019,.024],accent:[.84,.071,.015],surveySalt:84263,cruise:5.8}
};

// Fractions of total length. The exposed lower blade sets the tactile
// search area. The same two rotating jaws serve contact and drawing.
export const fisherForms={
 'least-tern':{width:.105,keel:.094,head:.079,neck:.274,crown:.141,bill:.138,lower:.135,
  chord:.098,wrist:.5,sweep:.32,toe:.07,freeTail:.31,tail:.51,tailSlope:.09,fan:[.06,.132]},
 'black-skimmer':{width:.114,keel:.113,head:.088,neck:.275,crown:.148,bill:.166,lower:.244,
  chord:.126,wrist:.49,sweep:.242,toe:.079,freeTail:.223,tail:.423,tailSlope:.05,fan:[.064,.12]}
};
const clamp=x=>Math.max(0,Math.min(1,x));
export const surfaceAt=(ctx,x,z)=>ctx.waterHeightAtFn?.(ctx.sea,ctx.land,x,z)??ctx.seaLevel;
export function fishingBill(a){
 const p=fisherForms[a.speciesId],L=a.len*(a.sizeScale??1),rig=a.bipedRig;
 const dip=rig?.neckPitch??0,opening=rig?.gape??0,spread=rig?.spread??0;
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
 const look=(a.gazeWeight||0)*(1-dip);
 const yaw=a.yaw+(1-look)*(a.headYaw||0)+look*(a.gazeYaw||0);
 const angle=-.045-.84*dip+(a.gazePitch||0)*look;
 const f=p.neck+.024*spread-.083*dip*dip;
 const h=p.crown-.089*spread-.182*dip-f*(a.pitch||0);
 const cx=a.x+L*f*c,cy=a.y+L*h,cz=a.z+L*f*s;
 const fx=Math.cos(yaw),fz=Math.sin(yaw);
 const at=(x,y,z=0)=>({x:cx+L*(x*fx-z*fz),y:cy+L*y,z:cz+L*(x*fz+z*fx)});
 const eye=at(.245*p.head,.113*p.head);
 const hinge=at(.78*p.head,-.015-.018*dip);
 const jaw=(l,t,dy)=>at(.78*p.head+l*Math.cos(t),-.015-.018*dip+dy+l*Math.sin(t));
 const upper=jaw(p.bill,angle+.17*opening,.007);
 const tip=jaw(p.lower,angle-.264*opening,-.005);
 return {at,eye,hinge,tip,upper,fx,fz,radius:L*p.head*.069,length:L*p.lower};
}

// Quadratic drag on the projected, submerged portion of a thin blade.
// The water column receives the opposite impulse just as it does for a foot.
export function billResistance(a,ctx,dt){
 const {hinge,tip,radius,length}=fishingBill(a);
 const water=surfaceAt(ctx,tip.x,tip.z);
 if(!(water>tip.y))return;
 const bed=ctx.land.height(tip.x,tip.z);
 const depth=water-Math.max(bed,tip.y);
 if(depth<=0)return;
 const immersed=clamp(depth/Math.max(radius,hinge.y-tip.y));
 const flow=ctx.flow??ctx.sea?.flow?.(tip.x,tip.z)??{x:0,z:0};
 const cell=ctx.exchange?.point(tip.x,water-depth*.5,tip.z,water,bed,flow);
 const x=(cell?.u??flow.x)-a.vx,y=(cell?.v??flow.y??0)-a.vy,z=(cell?.w??flow.z)-a.vz;
 const mass=a.bipedRig.motion.mass;
 const k=.5*1003*.42*(radius*length*immersed)*Math.hypot(x,y,z)*dt/mass;
 const response=k/(1+k);
 return fluidImpulse(a,mass,cell,x*response,y*response,z*response,response);
}

// Limit cross-section by the scale of the jaws, at selection and contact.
export function preyWidth(p,length){
 const w=(p.width??p.height??.17*p.len)*(p.sizeScale??1);
 return w>0&&w<=.48*length?w:0;
}

// Sweep a capsule between the previous and current solved bill poses.
// Resolve along the blade to half a contact radius. Time of closest
// approach is continuous at each station, even at several metres/sec.
export function bladeContact(a,p,ctx){
 if(!p.emerged||p.carried||p.isPlaced||p.alive===false||a.carried||!a.bipedRig?.motion)return false;
 const now=fishingBill(a),{length,radius}=now;
 const width=preyWidth(p,length);
 if(!width||p.y>surfaceAt(ctx,p.x,p.z)||p.y<ctx.land.height(p.x,p.z))return false;
 const reach=radius+.5*width,rig=a.bipedRig,v=rig.motion.previous;
 const old=v?fishingBill({...a,...v,bipedRig:v}):now;
 const drift=Math.hypot(old.tip.x-now.tip.x,old.tip.y-now.tip.y,old.tip.z-now.tip.z);
 if(Math.hypot(now.tip.x-p.x,now.tip.y-p.y,now.tip.z-p.z)>length+reach+drift)return false;
 const count=Math.ceil(2*length/reach);
 for(let i=count;i>=0;i--){
  const t=i/count,u=1-t;
  const x=u*old.hinge.x+t*old.tip.x-p.x,y=u*old.hinge.y+t*old.tip.y-p.y,z=u*old.hinge.z+t*old.tip.z-p.z;
  const dx=u*now.hinge.x+t*now.tip.x-p.x-x,dy=u*now.hinge.y+t*now.tip.y-p.y-y,dz=u*now.hinge.z+t*now.tip.z-p.z-z;
  const s=clamp(-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1));
  if((x+s*dx)**2+(y+s*dy)**2+(z+s*dz)**2<=reach*reach)return true;
 }
 return false;
}
