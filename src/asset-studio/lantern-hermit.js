import {forEachAnimal,available} from './wildlife-presence.js';
import {gulfPassages,removeVisitor} from './coastal-migration.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {driveWalker} from './ground-stride.js';
import {notice,obscured} from './animal-attention.js';
import {stepEscape} from './island-shore/release-response.js';
import {rimSupport} from './sketch-fauna/vault.js';
import {chela} from './lantern-form.js';

const {sin,cos,abs,hypot,min,max,atan2}=Math;
export const lantern={id:'lantern-hermit',name:'Lantern hermit'};
export const vacant={id:'giant-hobbleshell',name:'Empty giant hobbleshell'};
export const vaultKinds=[lantern,vacant];

export function houseTraits(empty){
 const type=empty?vacant:lantern;
 return {speciesId:type.id,commonName:type.name,scientific:'Imagined species',guild:'vaults',skipNursery:true,sessile:empty,loose:empty,
  // Bulk density over the bounding ellipsoid. A hollow lamellar
  // case is mostly air. Only the occupied case includes living mass.
  densityKgM3:empty?4.6:81,pace:.39,extension:0,grip:0,color:[.14,.26,.235],
  state:empty?'vacant':'withdrawn',stateLabel:empty?'empty shell':'waiting inside'};
}

// A cross-shore transect of an offshore adult population. Its houses
// arrive at their final size. Do not put them into the small-shell pool.
export function surveyVault(land,shore,along,rng){
 if(rng()>=.088)return;
 const empty=rng()<.085,station=rng();
 const strand=station<.44,deep=station>.72;
 const limit=-128-76*rng();
 const sea=land.climate?.seaLevelOffset??0;
 const len=3.48+.37*rng();
 const vault={empty,seed:Math.floor(rng()*4294967296),form:Math.floor(4*rng()),major:rng()<.5?-1:1,
  offshore:limit,inbound:deep||(!strand&&rng()<.5),rest:deep||strand?70+430*rng():0};
 // Keep both ends on a gently sloping connected profile. An inlet
 // without a dry berm can't host the shore end of this migration.
 const line=along+24*(rng()-.5);
 let best=Infinity;
 for(let i=0;i<6;i++){
  const d=9+9*rng(),[x,z]=shore(land,d,line),y=land.height(x,z);
  if(y<sea+.23||y>sea+1.32)continue;
  const slope=max(...[-1,1].flatMap(s=>[abs(land.height(x+s*1.65,z)-y),abs(land.height(x,z+s*1.65)-y)]));
  if(slope<min(best,.167)){best=slope;vault.berm=d;}
 }
 if(vault.berm==null)return;
 const d=strand?vault.berm:deep?limit:limit+(vault.berm-limit)*rng();
 const [x,z]=shore(land,d,line),bedY=land.height(x,z);
 if(deep&&bedY>sea-3)return;
 const [u,v]=shore(land,d+(vault.inbound?1:-1),line);
 const yaw=atan2(v-z,u-x)+(vault.rest?6.28*rng():0);
 return {...houseTraits(empty),vault,lifeStage:'adult',growth:1,age:24*365*18*.9*rng(),maxAge:24*365*18,
  len,width:1.08*len,height:.84*len,x,z,y:bedY+.42*len,yaw,bedY,homeAlong:line,homeX:x,homeZ:z};
}

export function vacate(a){
 a.vault.empty=true;
 Object.assign(a,houseTraits(true),{alive:true,visibility:1,age:0,stride:null,attention:null,
  releaseAlarm:null,handMemory:null,vx:0,vy:0,vz:0});
}

// A large grounded silhouette (roughly fox-sized or larger) can
// disturb a concealed animal. Reacquisition has a wider tracking range.
// The walk observer has a position, but no edible body or food reserve.
function sense(a,ctx,sim){
 const v=a.vault,p=ctx.stimuli?.player;
 if(v.shy&&(!p||hypot(p.x-a.x,p.z-a.z)>2.2*a.len))v.shy=false;
 let best=null;
 function consider(b,observer){
  if(!b||b===a||b.vault||b.sessile||b.alive===false||b.emerged===false||b.carried||
     b.isPlaced||b.airborne||b.refuge?.gap!=null||(b.visibility??1)<.15)return;
  const dx=b.x-a.x,dz=b.z-a.z;
  if(abs(dx)>3*a.len||abs(dz)>3*a.len)return;
  const id=observer?'player':b.id??b.speciesId+'@'+b.homeX+','+b.homeZ;
  const tracking=id!=null&&a.attention?.id===id&&a.attention.until>ctx.time;
  const d=hypot(dx,dz);
  if(d>(tracking?2.8:1.85)*a.len)return;
  if(!observer){
   if(!available(b,ctx.ecology))return;
   const size=dimensions(b);
   if(!(max(size.l,size.w)>=.44)||!(animalMass(b,size)>=3))return;
  }
  const y=observer?b.y-.82:b.y;
  if(abs(y-a.y)>.54*a.len||obscured(ctx.land,a,b.x,y,b.z))return;
  for(const k of [.25,.5,.75])if(ctx.land.height(a.x+k*dx,a.z+k*dz)>a.y+(y-a.y)*k)return;
  const score=d/(tracking?1.45:1);
  if(!best||score<best.score)best={b,observer,id,y,d,score,heading:atan2(dz,dx)};
 }
 if(!v.shy)consider(p,true);
 forEachAnimal(sim,b=>consider(b,false));
 return best;
}

function touches(a,prey,land){
 const {l,h,w}=dimensions(prey),c=cos(prey.yaw??0),s=sin(prey.yaw??0);
 for(const side of [-1,1]){
  const {center,p,k}=chela(a,side);
  const x=center.x-prey.x,z=center.z-prey.z,r=.063*k*a.len;
  if(hypot((c*x+s*z)/(.5*l+r),(center.y-prey.y)/(.5*h+r),(c*z-s*x)/(.5*w+r))<=1&&
    !obscured(land,p,prey.x,prey.y,prey.z))return true;
 }
 return false;
}

function migrate(a,dt,ctx){
 const v=a.vault;
 if(v.rest>0){
  v.rest=max(0,v.rest-dt);
  return {speed:0,heading:a.yaw};
 }
 const [x,z]=ctx.worldAtShoreFn(ctx.land,v.inbound?v.berm:v.offshore,a.homeAlong);
 const dx=x-a.x,dz=z-a.z;
 if(hypot(dx,dz)<.25*a.len){
  v.inbound=!v.inbound;
  v.rest=350+400*(.5+.5*sin(a.phase));
  return {speed:0,heading:a.yaw};
 }
 return {speed:.008*a.len,heading:atan2(dz,dx)};
}

export function stepLantern(a,dt,ctx,sim){
 const v=a.vault;
 if(!dt||a.carried)return;
 if(v.empty){
  a.bedY=rimSupport(a,ctx.land);
  a.y=max(a.bedY+.5*a.height,a.y+(a.vy-=9.81*dt)*dt);
  if(a.y<=a.bedY+.5*a.height)a.vy=0;
  return;
 }
 a.age+=ctx.elapsedHours??0;
 if(a.age>=a.maxAge){a.alive=false;return;}
 a.satiation=max(0,a.satiation-(ctx.elapsedHours??0)*.015);
 const alarm=a.releaseAlarm;
 const target=!alarm&&!(v.back>0)&&!(a.digestUntil>ctx.time)&&sense(a,ctx,sim);
 // Allow one planted stroke to brake before the shell settles. On
 // a slope the feet may have to finish a swing before regaining grip.
 const closing=target?max(0,a.vx*cos(target.heading)+a.vz*sin(target.heading)):0;
 const close=target?.observer&&target.d<.76*a.len+.36*closing;
 if(close){
  v.shy=true;v.stall=0;v.back=.41*a.len;
  v.awayX=a.x;v.awayZ=a.z;
  // Keep the retreat pointed away even if approached from behind.
  const front=cos(a.yaw-target.heading)>0;
  v.bearing=front?target.heading:target.heading+Math.PI;
  v.reverse=front?-1:1;
 }
 const hunting=target&&!close;
 // Muscular extension and closure are continuous, including interruptions.
 const contact=hunting&&!target.observer&&a.extension>.61&&touches(a,target.b,ctx.land);
 a.extension+=((hunting?1:0)-a.extension)*(-Math.expm1(-dt*(hunting?1.94:3.2)));
 a.grip+=((contact?1:0)-a.grip)*(-Math.expm1(-dt*6));
 if(alarm){stepEscape(a,dt,ctx);return;}
 let order;
 if(hunting){
  const {id,b,y,d,heading,observer}=target;
  notice(a,id,observer?'player':'food',b.x,y,b.z,1,ctx.time,2);
  const reach=.715*a.len;
  const speed=contact?0:min(.355*a.len,max(-.26,(d-reach)*1.54))*a.extension;
  order={speed,heading};
  a.state=contact?'grasping':'pursuing';
  a.stateLabel=contact?'closing its claws':'pursuing a disturbance';
  if(contact&&a.grip>.82&&b.alive!==false){
   const meal=animalMass(b)/animalMass(a);
   // The normal death path withdraws the victim from its local
   // population. A consumed body must not also produce a carcass.
   if(gulfPassages[b.speciesId]){
    if(!removeVisitor(ctx.ecology,b))return;
   }else{
    b.alive=false;b.deathCause='predation';
    ctx.onDeath(b,'predation');
   }
   a.captures=(a.captures??0)+1;
   a.energy=min(1,a.energy+.35*meal);
   a.satiation=min(1,a.satiation+meal);
   a.digestUntil=ctx.time+5+meal*60;
  }
 }else if(v.back>0){
  const distance=v.reverse*((a.x-v.awayX)*cos(v.bearing)+(a.z-v.awayZ)*sin(v.bearing));
  order={speed:v.reverse*min(.27,max(0,v.back-distance)),heading:v.bearing};
  if(distance>=v.back-.035||v.stall>1)v.back=0;
  v.stall=a.speed>.018||abs(a.stride.rate)>.018?0:(v.stall??0)+dt;
  a.state='retreating';a.stateLabel='backing into cover';
 }else{
  order=migrate(a,dt,ctx);
  a.state=order.speed?'migrating':'withdrawn';
  a.stateLabel=order.speed?(v.inbound?'creeping ashore':'creeping offshore'):'waiting inside';
 }
 driveWalker(a,dt,ctx,order);
}
