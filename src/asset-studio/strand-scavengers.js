import {wrackHunter} from './wrack-hunter.js';
import {nightActivity,wrackPrey,takeWrackPrey} from './wrack-hunt.js';
import {edibleScraps,takeScraps,strandAxes,terrainBasis} from './coastal-carrion.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {animalMass} from './wildlife-anatomy.js';
import {visibleTarget} from './animal-attention.js';
import {springtailFrame,beetleFrame} from './hopper-frame.js';
import {springtailPose,beetlePose,springtailShape,carrionShape} from './strand-forms.js';

const {hypot,cos,sin,min,max}=Math;
const sat=x=>min(1,max(0,x));

// A film needs time and moisture to develop. A dry fragment and a
// completely spent one provide little cover. Saturation closes air gaps.
function shelter(wet,dry,soft,spent){
 return (age,moisture)=>sat((moisture-wet)/.104)*sat((dry-moisture)/.21)*
  sat(age/soft)*sat((1-age)/spent);
}
export const springtailFit=shelter(.066,.94,.29,.17);
export const beetleFit=shelter(.024,.57,.16,.38);

function scraps(eco,key){
 const food=edibleScraps(eco,key);
 return food/(food+.028);
}
function mixed(eco,key,hour){
 const larvae=nightActivity(hour)*wrackPrey(eco,key);
 return 1-(1-scraps(eco,key))*(1-larvae);
}

// A distinct carcass can also be investigated outside the strandline.
// Meet its actual rim, including the smaller cross-section near the bed.
export function nearbyRemains(a,ctx,L){
 if(!ctx.ecology?.energyFlow?.carrion)return;
 let best,range=8*L;
 for(const remains of [ctx.carcasses,ctx.hiddenRemains])for(const car of remains??[]){
  if(car.subtidal||!(car.nutrition>0&&car.ttl>0))continue;
  const {x,z}=car,d=hypot(a.x-x,a.z-z);
  if(d>max(0,range)+max(car.len||.1,car.width||.07,.018))continue;
  const {hl,hw,ht}=strandAxes(car);
  if(d>max(0,range)+max(hl,hw))continue;
  const b=terrainBasis(ctx.land,x,z,cos(car.yaw||0),sin(car.yaw||0));
  if(b.h<=ctx.seaLevel)continue;
  const y=b.h+.25*ht*b.ny;
  // Cross-section parallel to the bed at the jaw's actual clearance.
  // The rim recedes below the widest point, especially for tiny mouths.
  function gap(u,h,v){
   const X=u-x,Y=h-b.h,Z=v-z;
   const along=X*b.t1x+Y*b.t1y+Z*b.t1z,across=X*b.t2x+Y*b.t2y+Z*b.t2z;
   const height=(X*b.nx+Y*b.ny+Z*b.nz)/ht-.25;
   const radial=hypot(along/hl,across/hw);
   const section=Math.sqrt(max(0,1-height*height));
   if(Math.abs(height)>1)return hypot(along,across,(Math.abs(height)-1)*ht);
   return radial?hypot(along,across)*(1-section/radial):-section*min(hl,hw);
  }
  const distance=gap(a.x,a.y,a.z);
  if(distance>=range||!visibleTarget(ctx.land,a,{x,y,z}))continue;
  range=distance;
  best={id:'remains/'+car.deathOrder,x,y,z,car,gap};
 }
 return best;
}

function diet(hunts){
 return (a,ctx,edge,hour,dt,history)=>{
  if(!a.stride.contacts||a.carried||a.bed<=ctx.seaLevel)return null;
  const e=ctx.ecology,key=a.foodSector;
  if(edge.car){
   if(!history){
    // An individual bite is proportional to body volume. The meal
    // leaves with the open visitor. Death already paid the source.
    const amount=e.withdrawRemains(edge.car,dt*animalMass(a)*.12);
    if(!amount)return null;
    e.energyFlow.exported+=amount;
   }
   return 'carrion';
  }
  if(hunts&&nightActivity(hour)*wrackPrey(e,key)>0){
   if(!history)takeWrackPrey(e,key,hour);
   return 'kelpFlies.young';
  }
  if(history||takeScraps(e,key,dt*ecologyHoursPerSecond)>0)return 'shoreCarrion';
  return null;
 };
}

// Open visits from intertidal refuges and the wooded backshore.
// Survey only the walking part of a beetle visit.
export const springtails=wrackHunter({
 kind:'wrack-springtail',commonName:'Wrack springtail',scientific:'Anurida maritima',
 prefix:'springtail',group:'springtails',fit:springtailFit,limit:9,minSize:.0022,variation:.0008,
 pace:2.22,reach:.464,traits:()=>({}),body:springtailFrame,pose:springtailPose,shape:springtailShape,
 activity:()=>1,supply:scraps,findFood:nearbyRemains,consume:diet(false)
});
export const carrionBeetles=wrackHunter({
 kind:'carrion-beetle',commonName:'Carrion beetle',scientific:'Necrophila americana',
 prefix:'carrion',group:'carrionBeetles',fit:beetleFit,limit:6,minSize:.013,variation:.007,
 pace:2.66,reach:.47,traits:()=>({}),body:beetleFrame,pose:beetlePose,shape:carrionShape,
 activity:hour=>1-.58*nightActivity(hour),supply:mixed,findFood:nearbyRemains,consume:diet(true)
});
