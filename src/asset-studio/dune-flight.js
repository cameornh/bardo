import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {backshoreExtension} from './coastal-morphology.js';
import {nectarGuilds} from './coastal-phenology.js';
import {REED_TILE} from './wetland.js';
import {animalMass} from './wildlife-anatomy.js';
import {power} from './wildlife-defence.js';

const {min,max,hypot,sin,cos}=Math,tau=2*Math.PI;

// Substrate limits for soil burrows. Ground cover and litter over
// the entrance depend separately on the surrounding habitat.
export function drainedSand(e,water){
 const sat=x=>max(0,min(1,x));
 return sat((e.elevation-water-.07)/.26)*sat((.5-e.moisture)/.24)*
  sat((.42-e.slope)/.29)*sat((1.76-e.sandMobility)/.73);
}
export function* duneFlowers(land,atShore,mid,rng,plantSites,terraceFraction=1,eligible=id=>nectarGuilds[id]){
 const seen=new Set();
 const origin=ALONG_DIR_X*land.x+ALONG_DIR_Z*land.z;
 for(const offset of [-15,0,15]){
  const along=mid+offset,extra=land.coastProfile?backshoreExtension(land.coastProfile,origin+along):0;
  const [u,v]=atShore(land,terraceFraction*extra+19+12*rng(),along);
  const i=Math.floor(u/REED_TILE),j=Math.floor(v/REED_TILE);
  if(seen.has(i+','+j))continue;
  seen.add(i+','+j);
  const flowers=(plantSites?.(i,j,land)??land.crowns?.(i,j)??[]).filter(p=>eligible(p.speciesId));
  if(flowers.length)yield flowers;
 }
}
export function flowerPatch(flowers,x,z,radius,limit){
 return flowers.filter(q=>hypot(q.x-x,q.z-z)<radius).slice(0,limit)
  .map(({id,x,y,z,yaw,size,variant,speciesId})=>({id,x,y,z,yaw,size,variant,speciesId}));
}

const wingAcceleration=21;
export function canLift(a,extraMass){
 return wingAcceleration*power(a)>9.81*(1+extraMass/animalMass(a));
}

// Average thrust over the unresolved wingbeats. A pair of coupled wings
// can supply about two body weights at full effort. Lift scales as tip
// speed squared. Wing amplitude lags demand even under restraint.
export function beatWings(a,dt,drive,b=a.buzz??={phase:a.phase,amplitude:0,tilt:0}){
 b.amplitude+=(min(1,drive)-b.amplitude)*-Math.expm1(-dt*48);
 const frequency=a.strokeHz??176,reference=a.strokeLength??.008;
 b.phase=(b.phase+tau*frequency*dt*b.amplitude*Math.sqrt(reference/(a.size*(a.sizeScale??1))))%tau;
 if(a.carried&&b.feet)b.feet=[];
 return wingAcceleration*b.amplitude**2*power(a);
}

// Each visit exchanges a fraction of the surface pollen. Keep the
// dominant donor until the new pollen displaces its remaining cover.
export function mixPollen(a,q,coat){
 if(!(coat>0))return;
 const old=a.dust;
 if(!old||old.id===q.id||old.cover<=coat){
  a.dust={id:q.id,species:q.species,cover:min(1,(old?.id===q.id?old.cover:0)+coat)};
 }else old.cover-=coat;
}

export const approachRate=12;

// Mean stroke reaction and aerodynamic drag against a prescribed air
// reservoir. The caller resolves foot contacts against the new position.
export function wingFlight(a,dt,ctx,dx,dy,dz,speed,landing,level=ctx.seaLevel,dry=1){
 // An immersed body already integrated the wet fraction of its weight
 // with displacement and water drag. Only the rest is exposed to air.
 // A captured insect adds inertia without adding wing area.
 const share=a.provision?1-a.provision.mass/animalMass(a):1;
 const gravity=9.81*dry,drag=3*dry*share;
 const air=ctx.windSpeed??0;
 const gain=min(approachRate,speed/max(.0001,hypot(dx,dy,dz)));
 // Close to the sand the canopy shelters the insect from most wind.
 const shelter=min(.13,.025+.27*max(0,a.y-a.bed));
 const wx=shelter*(ctx.windX??air),wz=shelter*(ctx.windZ??0);
 const ax=(gain*dx-a.vx)*16+(a.vx-wx)*drag,az=(gain*dz-a.vz)*16+(a.vz-wz)*drag;
 const ay=gravity+(gain*dy-a.vy)*16+drag*a.vy;
 const request=hypot(ax,ay,az);
 const immersed=a.y<level;
 const thrust=beatWings(a,dt,landing||immersed?0:Math.sqrt(request/(wingAcceleration*share)));
 const lift=immersed&&dry<1?0:thrust*share/(request||1);
 a.buzz.tilt+=(-.022*(ax*cos(a.yaw)+az*sin(a.yaw))*lift-a.buzz.tilt)*-Math.expm1(-dt*10);
 a.vx+=dt*(lift*ax+drag*(wx-a.vx));a.vz+=dt*(lift*az+drag*(wz-a.vz));
 a.vy+=dt*(lift*ay-gravity-drag*a.vy);
 a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;
 a.bed=ctx.land.height(a.x,a.z);
}

// Small inflorescences can support only feet within their disk. Resolve
// an inelastic normal impulse and Coulomb friction on the supporting tips.
// A clipped stalk, strong crosswind or lift can release the contact.
export function insectFooting(a,q,land,dt,frame,stepFoot,count){
 const b=a.buzz,L=a.size*(a.sizeScale??1),feet=b.feet;
 const close=a.y-a.bed<.48*L,relax=-Math.expm1(-dt*32);
 // The ground tangent sets body pitch and roll through the spread feet.
 for(const k of ['x','z']){
  const key=k==='x'?'slopeX':'slopeZ',dx=k==='x'?L:0,dz=k==='z'?L:0;
  const slope=close?(land.height(a.x+dx,a.z+dz)-land.height(a.x-dx,a.z-dz))/(2*L):0;
  b[key]=(b[key]??slope)*(1-relax)+relax*slope;
 }
 const p=frame(a).point;
 // A suspended surface can be passed underneath. For a grounded
 // fragment gravity may carry a small thorax below its top in one
 // step, but there is no clearance between the fragment and the bed.
 const grounded=q?.halfHeight>0&&q.y<=land.height(q.x,q.z)+q.halfHeight;
 let n=0,height=-Infinity;
 for(let i=0;i<count;i++){
  if(b.brushFeet&&i%3===0){feet[i]=null;continue;}
  const tip=stepFoot(p,i,0),old=feet[i];
  const dist=q?hypot(tip[0]-q.x,tip[2]-q.z):Infinity;
  const onSupport=q&&dist<=q.r+.25*L&&(grounded||a.y>q.y);
  const top=onSupport?q.y:a.bed+(tip[0]-a.x)*b.slopeX+(tip[2]-a.z)*b.slopeZ;
  if(onSupport&&dist>q.r){
   tip[0]=q.x+(tip[0]-q.x)*q.r/dist;
   tip[2]=q.z+(tip[2]-q.z)*q.r/dist;
  }
  if(tip[1]>top+.006*L||a.vy>.08){feet[i]=null;continue;}
  if(!old||Math.abs(old[1]-top)>.02*L||hypot(old[0]-tip[0],old[2]-tip[2])>.082*L)feet[i]=[tip[0],top,tip[2]];
  height=max(height,top+a.y-tip[1]);n++;
 }
 if(!n)return;
 const impulse=max(0,-a.vy),friction=min(1,.69*impulse/(hypot(a.vx,a.vz)||1));
 a.vx*=1-friction;a.vz*=1-friction;a.vy+=impulse;
 a.y=max(a.y,height);
}
