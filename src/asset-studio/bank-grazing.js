import {cordgrassRadius} from './coastal-flora.js';
import {REED_TILE} from './wetland.js';
import {stemFrame,stemIntact,marshCover} from './coastal-periwinkles.js';
import {power} from './wildlife-defence.js';
import {notice} from './animal-attention.js';
import {stepCrabIK} from './coastal-kinematics.js';
import {crabAnatomy} from './crab-form.js';

export const climber='marsh-tree-crab';
const cruiseSpeed=width=>4*width;
export function treeCrab(stem,size){
 const width=.013+.009*size;
 return {speciesId:climber,commonName:'Marsh tree crab',scientific:'Aratus pisonii',
  width,len:.92*width,height:.48*width,walkCruise:cruiseSpeed(width),forageStem:stem,burrowRadius:0,
  color:[.105+.035*size,.109-.021*size,.041],accent:[.46,.087+.047*size,.038],
  stateLabel:'foraging at the foot of cordgrass'};
}

export const purple='purple-marsh-crab';
const {hypot,min,max,floor,atan2}=Math;

// The same burrow inventory supports mud feeders and stem grazers. A
// grazer needs a rooted culm within a short round trip of the opening.
// Consult neighbouring tiles too, without consuming a snail's stem slot.
export function bankStem(sim,land,cache,x,z,range){
 if(!land.crowns&&!sim.marshCrowns)return;
 let best,nearest=range;
 for(let i=floor((x-range)/REED_TILE);i<=floor((x+range)/REED_TILE);i++){
  for(let j=floor((z-range)/REED_TILE);j<=floor((z+range)/REED_TILE);j++){
   const key='bank/'+i+'/'+j;
   if(!cache.has(key)){
    const crowns=sim.marshCrowns?.(i,j,land)??land.crowns(i,j);
    cache.set(key,crowns.filter(p=>p.speciesId==='smooth-cordgrass').map(p=>{
     const base=sim.marshAssets?.[p.variant]?.parts?.find(q=>q.id==='base-0');
     const radius=base?.stamps?.[0]?.size?.[0]??base?.radius??cordgrassRadius;
     return {...stemFrame(p,sim),radius:radius*p.size};
    }));
   }
   for(const stem of cache.get(key)){
    const distance=hypot(stem.x-x,stem.z-z);
    if(distance>=nearest||!(stem.height>0)||!stemIntact(stem,sim.marshStand))continue;
    nearest=distance;best=stem;
   }
  }
 }
 return best;
}

export function stemGrazer(stem,sex,size){
 const width=.019+.009*size;
 // Larger shells, especially those of males, take on the violet cast.
 const violet=size*(sex==='M'?1:.72);
 return {speciesId:purple,commonName:'Purple marsh crab',scientific:'Sesarma reticulatum',
  width,len:.91*width,height:.55*width,burrowRadius:.85*width,forageStem:stem,
  color:[.096+.013*violet,.073-.018*violet,.054+.065*violet],
  accent:[.178+.037*violet,.108-.019*violet,.076+.063*violet],stateLabel:'foraging beside cordgrass'};
}

// Resolve the rooted axis at claw height. A broken base is no longer a
// feeding site. The stock is standing swale tissue in this stretch.
function stemPoint(stem,bed,y){
 const f=max(0,min(1,(y-bed)/stem.height));
 return {x:stem.x+f*stem.dx,z:stem.z+f*stem.dz};
}
export function grazeBank(a,ctx,waterAt,history){
 const stem=a.forageStem,site=a.foodSector??a.sectorKey;
 const w=a.width*a.sizeScale,form=crabAnatomy(a);
 const bed=stem&&ctx.land.height(stem.x,stem.z);
 const green=stemIntact(stem,ctx.marshStand)&&marshCover(ctx.ecology,site)>0&&bed>=waterAt(stem.x,stem.z);
 const goal=green?stemPoint(stem,bed,a.y):{x:a.burrowX,z:a.burrowZ};
 const dx=goal.x-a.x,dz=goal.z-a.z,d=hypot(dx,dz);
 const lateral=.5*w*form.tip,forward=.69*a.len*a.sizeScale;
 const side=a.clawRight?1:-1;
 const radius=form.climber?stem.radius:0;
 const gap=d-(green?hypot(forward+radius,lateral):0);
 const speed=max(-1.6*w,min(3.8*w,5*gap));
 a.vx=d?dx*speed/d:0;a.vz=d?dz*speed/d:0;
 a.yaw=atan2(dz,dx)-(green?side*atan2(lateral,forward+radius):0);
 a.state=green?'foraging':'returning';
 a.stateLabel=green?'approaching cordgrass':form.climber?'returning to the bank':'returning to bank burrow';
 if(!green)return false;
 notice(a,stem.id,'food',goal.x,bed+.5*w,goal.z,.5,ctx.time,.4);
 // Use the solved pincers, including their actual opening and elevation.
 for(const c of a.crabRig.claws){
  if(c.tipY<bed||c.tipY>bed+stem.height)continue;
  const p=stemPoint(stem,bed,c.tipY);
  if(Math.abs(hypot(c.tipX-p.x,c.tipZ-p.z)-radius)>.5*w*form.finger+.0013)continue;
  a.state='feeding';a.stateLabel='clipping cordgrass';
  return !history&&c.open<.27;
 }
 return false;
}

// Only planted toes touching the culm can carry load. The weaker side
// limits the pinch. Soft, extended legs lose purchase before full reach.
export function stemGrip(a,stem,bed){
 const w=a.width*a.sizeScale,pad=.5*w*crabAnatomy(a).toeScale;
 let left=0,right=0;
 for(const leg of a.crabRig.legs){
  if(leg.inSwing||leg.footY<bed||leg.footY>bed+stem.height)continue;
  const p=stemPoint(stem,bed,leg.footY);
  const x=leg.footX-p.x,z=leg.footZ-p.z;
  if((z*Math.cos(a.yaw)-x*Math.sin(a.yaw))*leg.side<=0)continue;
  const gap=Math.abs(hypot(x,z)-stem.radius-pad);
  const extension=hypot(leg.footX-leg.hipX,leg.footY-leg.hipY,leg.footZ-leg.hipZ)/(leg.L1+leg.L2);
  const load=max(0,1-gap/pad)*max(0,min(1,(1-extension)/.18));
  if(leg.side<0)left+=load;else right+=load;
 }
 return min(left,right);
}

// Walk to the nearest face of the rooted culm. During the transfer
// ground reaction still supports the body until opposing feet take load.
// Model the rooted lower section as a rigid cylinder on a fixed bed.
export function climbBank(a,dt,ctx,waterAt,refuge){
 if(!(dt>0))return 'stepped';
 const stem=a.forageStem,w=a.width*a.sizeScale;
 const intact=stemIntact(stem,ctx.marshStand)&&marshCover(ctx.ecology,a.foodSector??a.sectorKey)>0;
 const bed=ctx.land.height(stem.x,stem.z),water=waterAt(stem.x,stem.z);
 const floor=ctx.land.height(a.x,a.z)+.92*a.height*a.sizeScale;
 const h=a.y-floor,reach=stem.radius+.72*w;
 const p=stemPoint(stem,bed,a.y),dx=p.x-a.x,dz=p.z-a.z,d=hypot(dx,dz);
 const heading=atan2(dz,dx),turn=atan2(Math.sin(heading-a.yaw),Math.cos(heading-a.yaw));
 const up=refuge&&intact;
 const onGround=h<.06*w;
 if(onGround&&!a.climbAngle&&(!up||d>reach||Math.abs(turn)>.28)){
  if(!up)return;
  const speed=min(cruiseSpeed(w),7*(d-stem.radius-.48*w));
  notice(a,stem.id,'shelter',p.x,bed+stem.height,p.z,.66,ctx.time,.5);
  a.state='seeking';a.stateLabel='approaching high cover';
  a.vx=d?speed*dx/d:0;a.vz=d?speed*dz/d:0;
  a.yaw=heading;
  return 'approach';
 }
 const holding=intact&&d<=reach+.15*w&&a.y<=bed+stem.height+w&&(up||!onGround);
 const toes=holding?stemGrip(a,stem,bed):0;
 const load=onGround?1:min(1,toes);
 const last=a.climbAngle??0;
 a.climbAngle=max(0,min(Math.PI/2,last+(holding?1:-1)*dt*7));
 a.yawRate=max(-6,min(6,turn*9))*load;
 a.yaw+=a.yawRate*dt;
 const goal=up?min(bed+stem.height-.72*w,max(bed+4*w,water+2.5*w)):floor;
 // Braking on the way down can use the full walking cadence. Lifting
 // against gravity limits the uphill stroke to 55% of unloaded speed.
 const cruise=cruiseSpeed(w);
 const desired=max(-cruise,min(.55*cruise,6*(goal-a.y)));
 // One opposed pair can support about 70% of adult dry weight.
 // Load scales with muscle cross-section, weight with volume. The
 // actuator can do work only through a loaded stance. The stem and
 // surrounding water take the opposite impulse.
 const wet=max(0,min(1,.5+(water-a.y)/(.48*w)));
 const gravity=9.81*(1-.82*wet),capacity=6.9*toes*.018/w*power(a);
 const vy=a.vy??0,drag=(1+wet*13)*vy;
 const lift=max(-capacity,min(capacity,(desired-vy)/dt+gravity+drag));
 a.vy=vy+dt*(lift-gravity-drag);
 if(a.y+a.vy*dt<floor)a.vy=(floor-a.y)/dt;
 a.y+=dt*a.vy;
 if(a.y<=floor+1e-7&&a.vy<0)a.vy=0;
 const gap=d-stem.radius-.46*w;
 const speed=max(-2*w,min(2*w,9*gap));
 const ux=speed*dx/(d||1)+a.vy*stem.dx/stem.height,uz=speed*dz/(d||1)+a.vy*stem.dz/stem.height;
 const gain=min(1,load*5.8*dt/max(1e-8,hypot(ux-a.vx,uz-a.vz)));
 a.vx+=(ux-a.vx)*gain;a.vz+=(uz-a.vz)*gain;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 a.speed=hypot(a.vx,a.vy,a.vz);
 a.bedY=floor-.92*a.height*a.sizeScale;
 a.state=holding?(Math.abs(a.vy)<.08*w?'resting':'climbing'):'recovering';
 a.stateLabel=holding?(a.state==='resting'?'gripping cordgrass':a.vy>0?'climbing above water':'descending the stem'):'regaining footing';
 if(holding)notice(a,stem.id,'shelter',p.x,goal,p.z,.52,ctx.time,.5);
 stepCrabIK(a,dt,!holding&&onGround?ctx.land:null,a.vx,a.vz,a.speed,false,0,ctx.time,holding?{stem,bed}:null);
 return 'stepped';
}
