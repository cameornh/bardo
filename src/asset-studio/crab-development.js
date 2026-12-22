import {barriers,blocked} from './wildlife-barriers.js';
import {spendRaidFood} from './coastal-raid-food.js';

// Resolved benthic size classes, not a count of larval or microscopic molts.
// Days per first interval at reference temperature. Each successive shell
// covers more area, so the intervals get longer. Adult dimensions belong to
// the individual. Delayed chelae are a deliberate Shell Island trait.
export const development={
 'blue-crab':     {steps:7,ratio:1.24,days:7,aquatic:true},
 'speckled-crab': {steps:6,ratio:1.23,days:8,aquatic:true},
 'ghost-crab':    {steps:6,ratio:1.22,days:7},
 'fiddler-crab':  {steps:5,ratio:1.22,days:6},
 mudbean:         {steps:4,ratio:1.26,days:3}
};
const {max,min,floor,cos,sin}=Math;
const unit=x=>max(0,min(1,x));
const scale=(p,i)=>p.ratio**(i-p.steps);
const hours=(p,i)=>24*p.days*p.ratio**i;

export function setCrabStage(a,progress){
 const p=development[a.speciesId];
 if(!p)return;
 // Retain the continuous fraction of the interval for archived residents.
 // Only a completed molt can change reach, limb anatomy or body size.
 const g=progress??(a.lifeStage==='juvenile'?(a.age===0?0:a.growth??0):1);
 a.growth=unit(g);
 a.crabStage=min(p.steps,floor(a.growth*p.steps));
 a.sizeScale=scale(p,a.crabStage);
 a.lifeStage=a.crabStage===p.steps?'adult':'juvenile';
 if(a.crabStage<p.steps&&a.state==='waving'){
  a.state='feeding';a.stateLabel='deposit-feeding';
 }
}

// Same bounded stream for all shed skins. The terrain consumes a serial
// exactly once and stores the loose body in its ordinary edits.
export function depositCast(life,cast){
 const events=life.casts;
 events.push({...cast,serial:(events.at(-1)?.serial??0)+1});
 if(events.length>128)events.shift();
}

function shell(a,i){
 const s=scale(development[a.speciesId],i);
 const {speciesId,color}=a;
 return {speciesId,stage:i,len:a.len*s,width:a.width*s,height:a.height*s,color};
}

// Reconstruct a recent cast from the elapsed fraction of the current
// interval, just as for the horseshoe nursery. No repeated survey on return.
export function surveyCast(a,life,land){
 const i=a.crabStage;
 if(!(i>0)||!life||a.lifeStage==='adult')return;
 const p=development[a.speciesId],age=hours(p,i)*(a.growth*p.steps-i);
 if(age>96)return;
 const yaw=a.yaw+Math.PI,dist=a.width*(1+Math.sqrt(age/12));
 const x=a.x+cos(yaw)*dist,z=a.z+sin(yaw)*dist;
 if(Math.abs(land.height(x,z)-a.bedY)<=dist)depositCast(life,{...shell(a,i-1),x,z,yaw});
}

// The new skin and expansion cost reserve energy. The old cuticle was
// already part of the body, not a meal drawn from the plankton ledger.
// Away cohorts accrue the same costs and stages without storing positions.
export function growCrab(a,elapsed,eco,land,water){
 const p=development[a.speciesId];
 if(!p||!eco?.crabCuticle)return false;
 if(a.crabStage==null)setCrabStage(a);
 if(!(elapsed>0)||a.carried||a.falling)return false;
 const oxygen=p.aquatic?unit(((eco.foodAt?.('marineOxygen',a.foodSector??a.sectorKey)??1)-.08)/.32):1;
 const temp=p.aquatic?eco.waterTempC:eco.airTempC;
 const rate=oxygen*unit(((temp??25)-10)/15);
 let changed=false;
 while(elapsed>0){
  if(a.softHours>0){
   const rest=min(a.softHours,elapsed);
   a.softHours-=rest;elapsed-=rest;
  }
  if(a.lifeStage==='adult'||!rate||a.energy<=.4||!elapsed)break;
  const i=a.crabStage,next=scale(p,i+1);
  const time=hours(p,i)/(rate*unit((a.energy-.4)*3));
  const remaining=(i+1-a.growth*p.steps)*time;
  if(elapsed<remaining){
   a.growth=min((i+1-1e-8)/p.steps,a.growth+elapsed/(time*p.steps));
   break;
  }
  const cost=.11*next*next;
  if(land){
   const bed=land.height(a.x,a.z),h=a.height*next;
   if(a.releaseAlarm||a.fear>.35||a.y>bed+2*h||p.aquatic&&water<bed+h||
    blocked(barriers(land),a.x,a.y,a.z,a.x,bed+h,a.z,.5*a.width*next)){
    a.growth=(i+1-1e-8)/p.steps;
    break;
   }
   depositCast(eco.crabCuticle,{...shell(a,i),x:a.x,z:a.z,yaw:a.yaw});
   a.y=max(a.y,bed+.5*h);
  }
  if(a.raidFood)spendRaidFood(a,cost,'maintenance');
  a.energy-=cost;
  a.softHours=6*next;
  setCrabStage(a,(i+1)/p.steps);
  changed=true;
  elapsed-=remaining;
 }
 return changed;
}
