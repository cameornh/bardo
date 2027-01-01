import {reefColonists} from './reef-traits.js';
import {reefFood,reefResidence,recruitRim,reefBalance,reefDemand} from './reef-settlement.js';
import {moveResident} from './reef-motion.js';
import {randomSequence} from './family.js';
import {coastalDatum,gulfTideState} from './coastal-climate.js';
import {browseInterval,shelfTides,surveyDay} from './shelf-tides.js';
import {filtrationCapacity} from './coastal-mollusks.js';
import {valves} from './oyster-form.js';
import {easternOyster,crestedOyster,hookedMussel} from './coastal-bed-stocks.js';
import {localStock} from './coastal-food.js';
import {recruitDrill,forageDrill} from './oyster-drill.js';
import {porcelainArrival,walkPorcelain,fanClearance,nourishPorcelain,residenceHours} from './porcelain-crab.js';
import {settlementSites,sinkOnShelf} from './intertidal-settlement.js';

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
// A single supply of competent larvae competes for each vacant patch.
// Relative recruitment shifts towards O. equestris in marine water. Draw
// once per settlement, independently of site exposure and shell shape.
export const gulfOysterMix={crestedPerEastern:.45};
export function crestedShare(salt,mix){
 const odds=mix.crestedPerEastern*clamp((salt-.52)/.40);
 return odds/(1+odds);
}
export {settleBivalve as settleOyster};
export function settleBivalve(b,land){
 b.cohort++;
 b.arrivals=0;b.threshold=null;b.empty=false;
 const rng=randomSequence(b.seed^Math.imul(b.cohort,37157)),len=.004;
 const salt=b.oysterMix&&land?(land.environment?.(b.x,b.z,b.y)?.salinity??1):0;
 const crested=salt>0&&randomSequence(b.seed^Math.imul(b.cohort,0x9e3779b1))()<crestedShare(salt,b.oysterMix);
 const rank=rng(),width=len*(b.host ? .46+.09*rng() : b.stem ? .37+.09*rng() : crested ? .75+.16*rng() : .52+.22*rng());
 const height=(crested?.35+.06*rank:.29+.09*rank)*len;
 const species=b.host?hookedMussel:b.stem?ribbedMussel:crested?crestedOyster:easternOyster;
 const a={speciesId:species.id,commonName:species.name,scientific:species.scientific,
  id:b.id+':'+b.cohort,baseId:b.id,cement:true,alive:true,carried:false,emerged:true,visibility:1,
  x:b.x+.5*height*b.nx,y:b.y+.5*height*b.ny,z:b.z+.5*height*b.nz,
  nx:b.nx,ny:b.ny,nz:b.nz,bedY:b.y,yaw:2*Math.PI*rng(),rank,phase:rng()*Math.PI*2,
  massStock:spatMass,densityKgM3:1570,capacity:b.diameter,len,width,height,
  wet:0,openness:0,alarm:0,age:0,life:-Math.log(1-rng())*12500,
  state:'closed',stateLabel:'closed valves'};
 if(crested){
  a.crested=true;
  a.capacity=min(b.diameter,.05);
 }else if(b.host){
  a.byssus=.12;
  a.hostShell=b.host;
  a.yaw=b.yaw;
 }else if(b.stem){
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
 const target=wet*clamp(air*4)*clamp(1-3*a.alarm)*(1-(a.infauna?.squeeze??0));
 a.openness+=(target-a.openness)*-Math.expm1(-dt*(target<a.openness?24:.94));
 // The previous contact load resists closure until the next force
 // solve. A wedged but alarmed valve cannot pump at its forced gape.
 const pumping=a.wedge?0:a.openness;
 if(a.wedge){
  if(!a.carried)a.openness=max(a.openness,a.wedge);
  a.wedge=0;
 }
 a.state=a.openness<.08?'closed':wet&&pumping&&water.algae?'filtering':'closing';
 a.stateLabel=a.state==='closed'?'closed valves':a.state==='filtering'?'filtering phytoplankton':'drawing in the mantle';
 return h*3.4e-5*(a.tissueLength??a.len)**2*wet*pumping*air*water.algae/(water.algae+.31);
}

export function assimilate(a,h,meal,buried,work=0){
 const old=a.massStock,limit=tissue(a.tissueLength??a.len);
 a.age+=h;
 const upkeep=limit*h*(buried?.006:.00018+.00026*a.wet);
 const mass=min(tissue(a.tissueLength??a.capacity)*1.12,old+.42*meal-upkeep-work);
 a.alive=mass>0&&a.age<a.life;
 a.massStock=a.alive?mass:0;
 const size=min(a.capacity,Math.cbrt(a.massStock/.055));
 if(a.cement&&size>a.len){
  const scale=size/a.len,rise=.5*a.height*(scale-1);
  a.x+=a.nx*rise;a.y+=a.ny*rise;a.z+=a.nz*rise;
  if(a.byssus&&!a.hostShell)growFromHinge(a,size-a.len);
  a.len=size;a.height*=scale;a.width*=scale;
 }
 return old+meal-a.massStock;
}

// One exposed patch on the convex upper valve. Limit the footprint by
// both dimensions and keep the encounter integral with this shell, so a
// replacement oyster never inherits the previous occupant or its clock.
export function shellSite(a,base){
 if(!a.alive||!a.cement||base?.broken||!base?.oyster||a.width<.012)return;
 const site=a.lidBed??={id:a.id+'/lid',host:a.id,cohort:0,empty:true,
  seed:base.seed^Math.imul(base.cohort,73819),yaw:a.yaw};
 if(site.length!==a.len||site.open!==a.openness){
  const {center,y:n,h}=valves(a)[1];
  site.length=a.len;site.open=a.openness;
  site.diameter=min(.057,.67*a.len,1.02*a.width);
  site.x=center.x+h*n.x;site.y=center.y+h*n.y;site.z=center.z+h*n.z;
  site.nx=n.x;site.ny=n.y;site.nz=n.z;
 }
 return site;
}

// A broken thread bed cannot be restored by touching the host again.
// Use the same valve frame for growth, feeding, contact and drawing.
export function seatOnValve(a,b){
 if(!a.cement)return;
 if(!b||b.host!==a.hostShell){a.cement=false;a.falling=true;return;}
 const h=.5*a.height;
 a.x=b.x+h*b.nx;a.y=b.y+h*b.ny;a.z=b.z+h*b.nz;
 a.nx=b.nx;a.ny=b.ny;a.nz=b.nz;a.bedY=b.y;a.capacity=b.diameter;
}

export function seedOysters(rec,land,index,worldAtShore,eco,years=5,mobile=false,oysterMix){
 const sites=settlementSites(land,index,worldAtShore,4,rec.bases);
 for(const b of sites){
  b.oyster=true;
  if(oysterMix)b.oysterMix=oysterMix;
 }
 seedValves(rec,land,sites,waterFood(eco,'gulf:'+index),years,mobile,eco.sketchWildlife);
}

export function seedValves(rec,land,sites,water,years,mobile=false,sketches=false){
 if(!sites.length)return;
 const heights=shelfTides(land,years*365*24,4);
 const shallows=mobile?shelfTides(land,reefResidence):null;
 const now=coastalDatum(gulfTideState(land.climate));
 const living=[],visitors=[],crabs=[],residents=[],loose=[];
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
   if(mobile&&!b.stem){
    const incoming=recruitDrill(b,4,level,land);
    if(incoming)visitors.push(incoming);
    if(recent){
     const crab=porcelainArrival(b,4,level,land,null,water);
     if(crab)crabs.push(crab);
    }
   }
   if(!b.resident?.alive){
    if(b.y>=level||!larvalContact(b,4,water))continue;
    b.resident=settleBivalve(b,land);
   }
   const a=b.resident;
   const intake=clearance(a,50,4,water,immersion(a,level));
   assimilate(a,4,intake,false);
   if(a.alive)living[n++]=a;
   if(mobile&&!b.stem){
    const crown=shellSite(a,b);
    if(!crown)continue;
    if(!b.lodger?.alive&&crown.y<level&&larvalContact(crown,4,water))b.lodger=settleBivalve(crown);
    const m=b.lodger;
    if(!m?.alive)continue;
    seatOnValve(m,crown);
    assimilate(m,4,clearance(m,50,4,water,immersion(m,level)),false);
    if(m.alive)living[n++]=m;
   }
  }
  for(const m of loose){
   if(!m.alive)continue;
   const buried=land.height(m.x,m.z)>m.y+.5*m.height*m.ny;
   const intake=clearance(m,50,4,water,buried?0:immersion(m,level));
   assimilate(m,4,intake,buried);
   if(m.alive)living[n++]=m;
  }
  living.length=n;n=0;
  for(const a of visitors){
   forageDrill(a,living,4,50,level,land);
   if(a.alive)visitors[n++]=a;
  }
  visitors.length=n;
  // A fall from the host takes seconds within a four-hour interval.
  // Keep the live animal and its remaining tissue after the valve is lost.
  n=0;
  for(const m of loose)if(m.alive)loose[n++]=m;
  loose.length=n;
  if(mobile)for(const b of sites)if(b.lodger&&(!b.resident?.alive||!b.lodger.alive)){
   const m=b.lodger;
   if(m.alive){
    seatOnValve(m,null);
    sinkOnShelf(m,50,land,m.y<level);
    loose.push(m);
   }
   if(b.resident?.lidBed)b.resident.lidBed.empty=true;
   delete b.lodger;
  }
  n=0;
  for(const a of crabs){
   nourishPorcelain(a,4,fanClearance(a,50,4,level,water));
   if(a.alive)crabs[n++]=a;
  }
  crabs.length=n;
  // An animal can be exposed and flooded again between two oyster
  // growth steps. Sample light and wetting together over its residence.
  if(mobile&&ago<=reefResidence)for(let t=ago;t>ago-4;t-=browseInterval){
   const day=surveyDay(land,t-browseInterval*.5);
   const waterline=shallows[shallows.length-t/browseInterval];
   for(const b of sites)if(b.resident?.alive)for(const traits of reefColonists(sketches,b)){
    const incoming=recruitRim(b,b.resident,traits,browseInterval,waterline,land,null,water,day,residents);
    if(incoming)residents.push(incoming);
   }
   n=0;
   for(const a of residents){
    const intake=reefDemand(a,browseInterval,waterline,hour-t+browseInterval*.5,water);
    reefBalance(a,browseInterval,intake);
    if(a.alive)residents[n++]=a;
   }
   residents.length=n;
  }
 }
 for(const b of sites){
  const a=b.resident?.alive?b.resident:null;
  const m=b.lodger;
  delete b.lodger;
  delete b.resident;
  if(mobile&&!b.stem){b.openReef=true;b.drillIn=0;}
  b.empty=!a;
  rec.bases.push(b);
  if(a){
   // The last quadrature point is two hours in the past. Bring the
   // fast valve response to the opening tide without a second meal.
   clearance(a,25,0,water,immersion(a,now));
   rec.encrusters.push(a);
   if(m?.alive){
    seatOnValve(m,shellSite(a,b));
    clearance(m,25,0,water,immersion(m,now));
    rec.encrusters.push(m);
   }
  }
 }
 for(const m of loose){
  clearance(m,25,0,water,immersion(m,now));
  rec.encrusters.push(m);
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
   if(i>=5&&a.refuge&&contact&&a.stride&&a.stride.contacts===a.stride.feet.length&&Math.hypot(a.vx,a.vy,a.vz)<1e-5)break;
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
