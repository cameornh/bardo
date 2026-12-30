import {reefFood,reefResidence,colonists,recruitRim,reefBalance,reefDemand} from './reef-settlement.js';
import {moveResident} from './reef-motion.js';
import {randomSequence} from './family.js';
import {coastalDatum,gulfTideState} from './coastal-climate.js';
import {lunarClockHours} from './coastal-astronomy.js';
import {filtrationCapacity} from './coastal-mollusks.js';
import {easternOyster} from './coastal-bed-stocks.js';
import {localStock} from './coastal-food.js';
import {recruitDrill,forageDrill} from './oyster-drill.js';
import {porcelainArrival,walkPorcelain,fanClearance,nourishPorcelain,residenceHours} from './porcelain-crab.js';
import {settlementSites} from './intertidal-settlement.js';

const {min,max,exp}=Math;
const clamp=x=>min(1,max(0,x));
// Edible mass in regional equivalents. Shell length records peak growth.
// Calcification and the subsequent fate of mineral shell are outside this budget.
const tissue=d=>.055*d**3;
export const spatMass=tissue(.004);
export const immersion=(a,level)=>clamp((level-a.y-.5*a.height*a.ny)/(.14*a.len));
export function waterFood(e,key){
 const supply=k=>max(0,(localStock(e,k,key)??0)-.02);
 return {...reefFood(e,key),larvae:supply('plankton'),algae:supply('phytoplankton'),oxygen:localStock(e,'marineOxygen',key)??0};
}

// A common suspended larval concentration gives a higher encounter rate
// on a larger vacant surface. Store integrated arrivals between tides.
export function larvalContact(b,h,water){
 if(b.threshold==null){
  const u=randomSequence(b.seed+3547*b.cohort)();
  b.threshold=-Math.log(1-u);
 }
 b.arrivals=(b.arrivals??0)+h*.93*b.diameter**2*water.larvae*filtrationCapacity(water.oxygen);
 return b.arrivals>=b.threshold;
}

const ribbedMussel={id:'ribbed-mussel',name:'Ribbed mussel',scientific:'Geukensia granosissima'};
export {settleBivalve as settleOyster};
export function settleBivalve(b){
 b.cohort++;
 b.arrivals=0;b.threshold=null;b.empty=false;
 const rng=randomSequence(b.seed^Math.imul(b.cohort,37157)),len=.004;
 const rank=rng(),width=len*(b.stem ? .37+.09*rng() : .52+.22*rng()),height=(.29+.09*rank)*len;
 const species=b.stem?ribbedMussel:easternOyster;
 const a={speciesId:species.id,commonName:species.name,scientific:species.scientific,
  id:b.id+':'+b.cohort,baseId:b.id,cement:true,alive:true,carried:false,emerged:true,visibility:1,
  x:b.x+.5*height*b.nx,y:b.y+.5*height*b.ny,z:b.z+.5*height*b.nz,
  nx:b.nx,ny:b.ny,nz:b.nz,bedY:b.y,yaw:2*Math.PI*rng(),rank,phase:rng()*Math.PI*2,
  massStock:spatMass,densityKgM3:1570,capacity:b.diameter,len,width,height,
  wet:0,openness:0,alarm:0,age:0,life:-Math.log(1-rng())*12500,
  state:'closed',stateLabel:'closed valves'};
 if(b.stem){
  // A tuft of threads loads only a fraction of the footprint. Its
  // anterior end stays by the culm while the shell grows outwards.
  a.byssus=.12;
  a.yaw=b.yaw;
  growFromHinge(a,len);
 }
 return a;
}

function growFromHinge(a,extension){
 a.x+=.45*extension*Math.cos(a.yaw);
 a.z+=.45*extension*Math.sin(a.yaw);
}

// Shell closure is quick under disturbance. Reopening and gill flow lag
// the return of water. Biological rates use ecological hours, valve motion
// uses simulation seconds. Low oxygen limits clearance as for other clams.
export function clearance(a,dt,h,water,wet){
 a.wet=wet;
 a.alarm=a.carried?1:a.alarm*exp(-dt*1.6);
 const air=filtrationCapacity(water.oxygen);
 const target=wet*clamp(air*4)*clamp(1-3*a.alarm);
 a.openness+=(target-a.openness)*-Math.expm1(-dt*(target<a.openness?24:.94));
 a.state=a.openness<.08?'closed':wet&&water.algae?'filtering':'closing';
 a.stateLabel=a.state==='closed'?'closed valves':a.state==='filtering'?'filtering phytoplankton':'drawing in the mantle';
 return h*3.4e-5*a.len**2*wet*a.openness*air*water.algae/(water.algae+.31);
}

export function assimilate(a,h,meal,buried){
 const old=a.massStock,limit=tissue(a.len);
 a.age+=h;
 const upkeep=limit*h*(buried?.006:.00018+.00026*a.wet);
 const mass=min(tissue(a.capacity)*1.12,old+.42*meal-upkeep);
 a.alive=mass>0&&a.age<a.life;
 a.massStock=a.alive?mass:0;
 const size=min(a.capacity,Math.cbrt(a.massStock/.055));
 if(a.cement&&size>a.len){
  const scale=size/a.len,rise=.5*a.height*(scale-1);
  a.x+=a.nx*rise;a.y+=a.ny*rise;a.z+=a.nz*rise;
  if(a.byssus)growFromHinge(a,size-a.len);
  a.len=size;a.height*=scale;a.width*=scale;
 }
 return old+meal-a.massStock;
}

const histories=new WeakMap();
// Tides are shared across the coast. Backcast at four-hour resolution
// under the current patch's food and oxygen boundary. The opening bodies
// predate the live ledger and must never withdraw a second founding meal.
function tideHistory(land,years){
 const c=land.climate,clock=lunarClockHours(c);
 const tag=[clock,c.spinOffset,c.moonOffsetDeg,c.seaLevelOffset,c.prevailingWindSpeed,c.prevailingWindHeading,years].join('/');
 const cached=histories.get(land);
 if(cached?.tag===tag)return cached.heights;
 const heights=new Float32Array(years*365*6);
 for(let i=0;i<heights.length;i++)heights[i]=coastalDatum(gulfTideState(c,4*(i-heights.length)+2));
 histories.set(land,{tag,heights});
 return heights;
}

export function seedOysters(rec,land,index,worldAtShore,eco,years=5,mobile=false){
 const sites=settlementSites(land,index,worldAtShore,4,rec.bases);
 for(const b of sites)b.oyster=true;
 seedValves(rec,land,sites,waterFood(eco,'gulf:'+index),years,mobile);
}

export function seedValves(rec,land,sites,water,years,mobile=false){
 if(!sites.length)return;
 const heights=tideHistory(land,years);
 const now=coastalDatum(gulfTideState(land.climate));
 const living=[],visitors=[],crabs=[],residents=[];
 for(const b of sites)b.cohort=0;
 const hour=land.climate.solarHour??12;
 // Process each tide across the entire patch so a mobile predator can
 // reach a neighbouring valve. Prehistory has its own external budgets.
 for(const [step,level] of heights.entries()){
  // Before the longest residence all earlier visitors have gone. The
  // residual exposure to a Poisson arrival is itself exponential.
  const ago=4*(heights.length-step);
  const recent=mobile&&ago<=residenceHours;
  let n=0;
  for(const b of sites){
   if(mobile){
    const incoming=recruitDrill(b,4,level,land);
    if(incoming)visitors.push(incoming);
    if(recent){
     const crab=porcelainArrival(b,4,level,land,null,water);
     if(crab)crabs.push(crab);
    }
   }
   if(!b.resident?.alive){
    if(b.y>=level||!larvalContact(b,4,water))continue;
    b.resident=settleBivalve(b);
   }
   const a=b.resident;
   const intake=clearance(a,50,4,water,immersion(a,level));
   assimilate(a,4,intake,false);
   if(a.alive)living[n++]=a;
   if(mobile&&ago<=reefResidence)for(const traits of colonists){
    const incoming=recruitRim(b,a,traits,4,level,land,null,water);
    if(incoming)residents.push(incoming);
   }
  }
  living.length=n;n=0;
  for(const a of visitors){
   forageDrill(a,living,4,50,level,land);
   if(a.alive)visitors[n++]=a;
  }
  visitors.length=n;
  n=0;
  for(const a of crabs){
   nourishPorcelain(a,4,fanClearance(a,50,4,level,water));
   if(a.alive)crabs[n++]=a;
  }
  crabs.length=n;
  n=0;
  for(const a of residents){
   const intake=reefDemand(a,4,level,hour-ago+2,water);
   reefBalance(a,4,intake);
   if(a.alive)residents[n++]=a;
  }
  residents.length=n;
 }
 for(const b of sites){
  const a=b.resident?.alive?b.resident:null;
  delete b.resident;
  if(mobile){b.openReef=true;b.drillIn=0;}
  b.empty=!a;
  rec.bases.push(b);
  if(a){
   // The last quadrature point is two hours in the past. Bring the
   // fast valve response to the opening tide without a second meal.
   clearance(a,25,0,water,immersion(a,now));
   rec.encrusters.push(a);
  }
 }
 // Resolve foot contacts and reachable cover over the last seconds of
 // the tide. Extinct cohorts never need an articulated body.
 const covers=new Map();
 for(const a of crabs){
  // Up to eight seconds of approach. Terminate a resting pose early.
  for(let i=0;i<64;i++){
   walkPorcelain(a,.125,{land,time:(i-63)*.125},now,living,null,covers);
   if(i>=4&&!a.coverGoal&&a.stride.contacts===6&&Math.hypot(a.vx,a.vy,a.vz)<1e-5)break;
  }
  a.nextProbe=0;
  fanClearance(a,25,0,now,water);
  rec.encrusters.push(a);
 }
 for(const a of residents){
  let contact;
  for(let i=0;i<64;i++){
   contact=moveResident(a,.125,{land,time:(i-63)*.125},now,living,null,covers);
   // A pause between bursts can look stationary before the fish
   // has reached the opening. Only skip a fully settled stance.
   if(i>=5&&a.refuge&&contact&&a.stride?.contacts===8&&Math.hypot(a.vx,a.vy,a.vz)<1e-5)break;
  }
  a.clock=0;
  reefDemand(a,0,now,hour,water,contact);
  rec.encrusters.push(a);
 }
 for(const a of visitors){
  forageDrill(a,living,0,25,now,land);
  rec.encrusters.push(a);
 }
}
