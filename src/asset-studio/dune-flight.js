import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {backshoreExtension} from './coastal-morphology.js';
import {nectarGuilds} from './coastal-phenology.js';
import {REED_TILE} from './wetland.js';
import {power} from './wildlife-defence.js';

const {min,max,hypot,sin,cos}=Math,tau=2*Math.PI;

export function* duneFlowers(land,atShore,mid,rng,plantSites){
 const seen=new Set();
 const origin=ALONG_DIR_X*land.x+ALONG_DIR_Z*land.z;
 for(const offset of [-15,0,15]){
  const along=mid+offset,extra=land.coastProfile?backshoreExtension(land.coastProfile,origin+along):0;
  const [u,v]=atShore(land,extra+19+12*rng(),along);
  const i=Math.floor(u/REED_TILE),j=Math.floor(v/REED_TILE);
  if(seen.has(i+','+j))continue;
  seen.add(i+','+j);
  const flowers=(plantSites?.(i,j,land)??land.crowns?.(i,j)??[]).filter(p=>nectarGuilds[p.speciesId]);
  if(flowers.length)yield flowers;
 }
}
export function flowerPatch(flowers,x,z,radius,limit){
 return flowers.filter(q=>hypot(q.x-x,q.z-z)<radius).slice(0,limit)
  .map(({id,x,y,z,yaw,size,variant,speciesId})=>({id,x,y,z,yaw,size,variant,speciesId}));
}

// Average thrust over the unresolved wingbeats. A pair of coupled wings
// can supply about two body weights at full effort. Lift scales as tip
// speed squared. Wing amplitude lags demand even under restraint.
export function beatWings(a,dt,drive){
 const b=a.buzz??={phase:a.phase,amplitude:0,tilt:0};
 b.amplitude+=(min(1,drive)-b.amplitude)*-Math.expm1(-dt*48);
 const frequency=a.strokeHz??176,reference=a.strokeLength??.008;
 b.phase=(b.phase+tau*frequency*dt*b.amplitude*Math.sqrt(reference/(a.size*(a.sizeScale??1))))%tau;
 if(a.carried&&b.feet)b.feet=[];
 return 21*b.amplitude**2*power(a);
}

// Mean stroke reaction and aerodynamic drag against a prescribed air
// reservoir. The caller resolves foot contacts against the new position.
export function wingFlight(a,dt,ctx,dx,dy,dz,speed,landing){
 const air=ctx.windSpeed??0;
 const gain=min(12,speed/max(.0001,hypot(dx,dy,dz)));
 // Close to the sand the canopy shelters the insect from most wind.
 const shelter=min(.13,.025+.27*max(0,a.y-a.bed));
 const wx=shelter*(ctx.windX??air),wz=shelter*(ctx.windZ??0);
 const ax=(gain*dx-a.vx)*16+(a.vx-wx)*3,az=(gain*dz-a.vz)*16+(a.vz-wz)*3;
 const ay=9.81+(gain*dy-a.vy)*16+3*a.vy;
 const request=hypot(ax,ay,az);
 const lift=beatWings(a,dt,landing||a.y<ctx.seaLevel?0:Math.sqrt(request/21))/(request||1);
 a.buzz.tilt+=(-.022*(ax*cos(a.yaw)+az*sin(a.yaw))*lift-a.buzz.tilt)*-Math.expm1(-dt*10);
 a.vx+=dt*(lift*ax+3*(wx-a.vx));a.vz+=dt*(lift*az+3*(wz-a.vz));
 a.vy+=dt*(lift*ay-9.81-3*a.vy);
 a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;
 a.bed=ctx.land.height(a.x,a.z);
}
