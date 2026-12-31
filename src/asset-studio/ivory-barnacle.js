import {reefColonists,reefTraits} from './reef-traits.js';
import {recruitRim,reefBalance,reefDemand} from './reef-settlement.js';
import {moveResident} from './reef-motion.js';
import {stemIntact} from './coastal-periwinkles.js';
import {randomSequence} from './family.js';
import {changeFood,localStock} from './coastal-food.js';
import {gulfSector} from './wildlife-presence.js';
import {settlementSites,sinkOnShelf,undercut} from './intertidal-settlement.js';
import {sandSurvey,prepareSand,feedSand} from './sand-mollusks.js';
import {seaHare,algalStock,hareArrival,browse,assimilateHare} from './sea-hare.js';
import {drillId,recruitDrill,forageDrill} from './oyster-drill.js';
import {carryStride} from './ground-stride.js';
import {porcelainId} from './porcelain-form.js';
import {porcelainArrival,walkPorcelain,fanClearance,nourishPorcelain} from './porcelain-crab.js';
import {waterFood,larvalContact,settleBivalve,spatMass,clearance,assimilate,seedOysters,immersion,shellSite,seatOnValve} from './eastern-oyster.js';

const {min,max,abs,hypot,exp,sin,cos}=Math;
const clamp=x=>max(0,min(1,x));
export const barnacle='ivory-barnacle';
const tissue=d=>.062*d**3; // Regional edible stock units, excluding mineral shell.
// Estimate the fraction of the circumference facing neighbours at
// settlement. Each occupied footprint subtends an arc, weighted down to
// zero across one more shell diameter of clear rock. This is a growth
// condition, so removing a neighbour cannot reshape an existing wall.
export function settlementCrowding(b,bases){
 let occupied=0;
 for(const p of bases){
  if(p===b||p.broken||p.empty)continue;
  const d=hypot(p.x-b.x,p.y-b.y,p.z-b.z),r=.5*p.diameter;
  const gap=d-r-.5*b.diameter;
  if(gap<b.diameter)occupied+=Math.asin(min(1,r/d))*clamp(1-gap/b.diameter);
 }
 return clamp(occupied/Math.PI);
}
function recruit(b,amount,bases){
 const rnd=randomSequence(b.seed+Math.imul(1009,b.cohort));
 const d=b.diameter,h=d*(.57+.26*rnd()),len=min(d,Math.cbrt(amount/.062));
 const height=h*len/d;
 return {id:b.id+':'+b.cohort,wet:0,speciesId:barnacle,commonName:'Ivory barnacle',scientific:'Amphibalanus eburneus',
  x:b.x+b.nx*height*.5,y:b.y+b.ny*height*.5,z:b.z+b.nz*height*.5,
  nx:b.nx,ny:b.ny,nz:b.nz,baseId:b.id,cement:true,capacity:d,rank:rnd(),crowding:settlementCrowding(b,bases),
  height,len,width:len,yaw:6.283*rnd(),densityKgM3:1640,phase:6.283*rnd(),
  massStock:amount,emerged:true,alive:true,openness:0,sweep:0,rate:0,alarm:0,
  state:'closed',stateLabel:'closed plates',plume:0,bedY:b.y,visibility:1};
}

// Supply is a boundary condition, independent of mobile reef residents.
// Single-source surveys retain their original eastern oyster recruitment.
export function seedEncrusters(land,index,worldAtShore,saved,ecology,mobile=false,oysterMix){
 if(saved?.bases){
  for(const b of saved.bases)if(b.oyster){
   if(mobile)b.openReef=true;
   if(oysterMix)b.oysterMix??=oysterMix;
  }
  return {biodeposits:saved.biodeposits??0,bases:saved.bases,encrusters:saved.encrusters.map(a=>({...a,carried:false}))};
 }
 const bases=settlementSites(land,index,worldAtShore);
 const encrusters=bases.map(b=>{
  b.cohort=0;
  return recruit(b,tissue(b.diameter*(.66+.34*randomSequence(b.seed+131)())),bases);
 });
 const rec={bases,encrusters};
 if(ecology?.barrierWildlife&&ecology.origins)seedOysters(rec,land,index,worldAtShore,ecology,5,mobile,oysterMix);
 return rec;
}

// A circular cement joint resists shear and tensile opening. Compression
// seats the shell. Return its reaction to the same compliant hand spring.
const stiffness=2.4e6,strength=13800; // N/m³ and Pa, effective porous interface
const area=a=>Math.PI*.43**2*a.len*(a.width??a.len)*(a.byssus??1);
export function cementHolds(a,fx,fy,fz){
 const compression=min(0,fx*a.nx+fy*a.ny+fz*a.nz);
 const tension=hypot(fx-compression*a.nx,fy-compression*a.ny,fz-compression*a.nz);
 if(tension>strength*area(a))a.cement=false;
 return a.cement;
}
export function bond(a,x,y,z){
 const k=stiffness*area(a);
 return cementHolds(a,k*(x-a.x),k*(y-a.y),k*(z-a.z))?k:0;
}
export function liftEncruster(a,x,y,z){
 a.alarm=1;
 if(a.cement&&bond(a,x,y,z))return;
 Object.assign(a,{x,y,z,falling:true,vy:0});
 if(a.stride)carryStride(a);
 if(a.stride||a.reefMobile)a.refuge=a.coverGoal=null;
}
export function releaseEncruster(a,sim,sector){
 a.alarm=1;a.carried=false;
 if(a.cement)return;
 const key=(sim.land.shoreDistance?.(a.x,a.z)>175?'bay:':'gulf:')+gulfSector(a).slice(5);
 if(key===sector)return;
 const target=sim.sectorRecords.get(key);
 if(!target)return;
 const src=sim.sectorRecords.get(sector)?.encrusters,i=src?.indexOf(a);
 if(i>=0){
  src.splice(i,1);target.bases??=[];
  if(a.sandShell)target.sandBed??=sandSurvey();
  (target.encrusters??=[]).push(a);
 }
}

// Each pair of cirri sweeps with a delay along the opercular slit. The
// bend lags the stroke and responds to incident water, even at rest.
export function feedStroke(a,dt,wet,food,flow=0,disturbance=0){
 a.alarm=max(a.carried?1:disturbance,a.alarm*exp(-dt*.74));
 const safe=wet*clamp(1-3.2*a.alarm);
 const open=safe*clamp(food*21);
 a.openness+=(open-a.openness)*(1-exp(-dt*(open>a.openness?3.6:22)));
 const s=a.openness;
 a.phase+=dt*s*(4.4+2.9*a.rank)/(1+abs(flow));
 let swept=0;
 const count=max(1,Math.ceil(dt*90)),h=dt/count;
 for(let j=0;j<count;j++){
  const target=.82*sin(a.phase)*s;
  a.rate+=h*(180*(target-a.sweep)+54*s*flow-19*a.rate);
  a.sweep+=h*a.rate;
  swept+=h*max(0,-a.rate);
 }
 a.plume=s*clamp((s-.05)*2);
 a.state=s<.08?'closed':open>.2?'feeding':'withdrawing';
 a.stateLabel=a.state==='feeding'?'sweeping for plankton':a.state==='closed'?'closed plates':'retracting cirri';
 // Swept volume plus passive interception by an open fan.
 return wet*a.plume*a.len*a.len*(.29*a.len*swept+abs(flow)*dt*.084);
}

function sink(a,dt,land,wet,cuts){
 // A crawling sole needs the landing face, which may be on a different reef.
 const contact=a.speciesId===drillId||a.speciesId===seaHare?{nx:0,ny:1,nz:0,tile:null}:null;
 sinkOnShelf(a,dt,land,wet,cuts,contact);
}

function grow(a){
 const old=a.len;
 const next=min(a.capacity,Math.cbrt(a.massStock/.062));
 if(!(next>old))return;
 const delta=.5*a.height*(next/old-1);
 a.height*=next/old;a.len=a.width=next;
 a.x+=a.nx*delta;a.y+=a.ny*delta;a.z+=a.nz*delta;
}

// Encrusters hold their own tissue outside the regional water and bed
// inventories. Count only accepted transfers across that boundary.
function filter(e,key,demand,source='plankton'){
 const intake=-changeFood(e,source,key,-demand);
 if(e.marineBudget)e.marineBudget.filterFeeding+=intake;
 return intake;
}

// Pool the patch withdrawal once. Individual capture still requires the
// mouth to be submerged, unburied and sweeping. Unassimilated food, upkeep
// and dead tissue go to sediment. An empty site needs new larval supply.
export function stepEncrusters(rec,key,dt,ctx,cuts){
 const {land,sea,seaLevel,ecology:e,elapsedHours}=ctx;
 if(!(dt>0))return;
 if(cuts?.settlement){
  const offered=new Map((cuts.settlement[key]??[]).map(p=>[p.id,p]));
  rec.bases??=[];rec.encrusters??=[];
  let count=0;
  for(const b of rec.bases){
   if(b.onSupport&&!offered.delete(b.id)){
    for(const a of rec.encrusters)if(a.cement&&a.baseId===b.id){a.cement=false;a.falling=true;}
   }else rec.bases[count++]=b;
  }
  rec.bases.length=count;
  for(const b of offered.values())rec.bases.push({...b,empty:true,cohort:0});
 }
 const h=elapsedHours??dt*.08;
 const food=e?.foodPatches?max(0,(localStock(e,'plankton',key)??0)-.02):0;
 const surface=p=>ctx.waterHeightAtFn?.(sea,land,p.x,p.z)??seaLevel;
 const requests=[],valves=[],crabs=[],residents=[],browsers=[];
 let algae,rasped=0;
 let sum=0,waste=rec.biodeposits??0,total=0,water;
 const sites=new Map();
 for(const b of rec.bases??[]){
  sites.set(b.id,b);
  if(!b.broken){
   const lost=b.stem?!stemIntact(b.stem,ctx.marshStand)||land.height(b.x,b.z)<b.y-.035:undercut(land,b,cuts);
   if(lost)b.broken=true;
  }
  if(b.grazers){
   const grazer=hareArrival(b,h,surface(b),land,algae??=algalStock(e,key),cuts);
   if(grazer)rec.encrusters.push(grazer);
  }
  if(b.openReef){
   const drill=recruitDrill(b,h,surface(b),land,cuts);
   if(drill)rec.encrusters.push(drill);
   if(food){
    const crab=porcelainArrival(b,h,surface(b),land,cuts,water??=waterFood(e,key));
    if(crab){
     const stock=filter(e,key,crab.massStock);
     if(stock<crab.massStock)waste+=stock;
     else rec.encrusters.push(crab);
    }
   }
  }
  if(b.broken||!b.empty||!food||b.y>=surface(b)||land.height(b.x,b.z)>=b.y)continue;
  if(b.oyster||b.stem){
   if(!larvalContact(b,h,water??=waterFood(e,key)))continue;
   const amount=filter(e,key,spatMass);
   if(amount<spatMass){waste+=amount;continue;}
   rec.encrusters.push(settleBivalve(b,land));
   continue;
  }
  b.arrivals=(b.arrivals??0)+h*food*.002*b.diameter**2;
  const seed=tissue(.003);
  if(b.arrivals<seed)continue;
  const input=filter(e,key,seed);
  if(input<seed){waste+=input;continue;}
  b.cohort++;b.arrivals=0;b.empty=false;
  rec.encrusters.push(recruit(b,input,rec.bases));
 }
 // The upper surface moves with the parent. Collect the whole set of
 // usable supports before visiting occupants, independent of array order.
 const lids=new Map();
 for(const a of rec.encrusters){
  if(!a.cement)continue;
  if(a.hostShell){lids.set(a.hostShell,a);continue;}
  const b=sites.get(a.baseId);
  if(!b?.openReef)continue;
  const site=shellSite(a,b);
  if(site)sites.set(site.id,site);
 }
 for(const site of sites.values()){
  site.empty=true;
  if(!site.host||lids.has(site.host)||!food||site.y>=surface(site)||land.height(site.x,site.z)>=site.y)continue;
  if(!larvalContact(site,h,water??=waterFood(e,key)))continue;
  const amount=filter(e,key,spatMass);
  if(amount<spatMass){waste+=amount;continue;}
  const m=settleBivalve(site);
  lids.set(site.host,m);rec.encrusters.push(m);
 }
 const sand=rec.sandBed&&prepareSand(rec,land,water??=e?.foodPatches?waterFood(e,key):{oxygen:0,algae:0},surface,h,dt,cuts);
 if(sand)total+=sand.demand;
 let keep=0;
 for(const a of rec.encrusters){
  if(a.sandShell){rec.encrusters[keep++]=a;continue;}
  const base=a.cement&&sites.get(a.baseId);
  if(a.hostShell)seatOnValve(a,base);
  if(base?.broken){a.cement=false;a.falling=true;}
  const level=surface(a);
  if(a.reefMobile){
   residents.push(a);rec.encrusters[keep++]=a;
   continue;
  }
  if(a.speciesId===porcelainId){
   crabs.push({a,level});rec.encrusters[keep++]=a;
   continue;
  }
  if(a.speciesId===seaHare){
   sink(a,dt,land,a.y<level,cuts);
   const demand=browse(a,land,level,algae??=algalStock(e,key),h,dt,cuts);
   browsers.push({a,demand});rasped+=demand;
   rec.encrusters[keep++]=a;
   continue;
  }
  if(a.speciesId===drillId){
   if(a.falling||cuts||land.height(a.x,a.z)>a.bedY)sink(a,dt,land,a.y<level,cuts);
   rec.encrusters[keep++]=a;
   continue;
  }
  if(!a.cement)sink(a,dt,land,a.y<level,cuts);
  const lip=a.y+.5*a.height*a.ny;
  const buried=land.height(a.x,a.z)>lip;
  const wet=a.wet=buried?0:immersion(a,level);
  if(a.speciesId==='eastern-oyster'||a.crested||a.byssus){
   water??=e?.foodPatches?waterFood(e,key):{algae:0,oxygen:0};
   const demand=clearance(a,dt,h,water,wet);
   valves.push({a,base,buried,demand});
   total+=demand;
   if(base&&a.cement)base.empty=false;
   rec.encrusters[keep++]=a;
   continue;
  }
  const flow=wet&&sea?.flow?.(a.x,a.z);
  const velocity=flow?flow.x*cos(a.yaw)+flow.z*sin(a.yaw):0;
  const stroke=feedStroke(a,dt,wet,food,velocity,clamp((abs(velocity)-.78)*2));
  const cost=tissue(a.len)*h*(buried?.055:!a.cement?.024:.002+.002*wet);
  const spent=min(cost,a.massStock);
  waste+=spent;a.massStock-=spent;
  if(a.massStock<=0){a.alive=false;continue;}
  const demand=min(tissue(a.capacity)*1.18-a.massStock,stroke*.018*food*h/dt);
  if(demand>0){requests.push({a,demand});sum+=demand;}
  if(a.cement&&base)base.empty=false;
  rec.encrusters[keep++]=a;
 }
 rec.encrusters.length=keep;
 let prey,covers,deaths=0;
 // All grazers in the patch share what the bed can actually supply.
 // Attached algae are outside the plankton budget. Droppings enter it
 // with the other biodeposits below.
 const share=rasped>0?-changeFood(e,'benthicAlgae',key,-rasped)/rasped:0;
 for(const {a,demand} of browsers){
  waste+=assimilateHare(a,h,demand*share);
  if(!a.alive)deaths++;
 }
 for(const entry of crabs){
  const {a,level}=entry;
  prey??=valves.map(v=>v.a);
  water??=e?.foodPatches?waterFood(e,key):{algae:0,oxygen:0};
  walkPorcelain(a,dt,ctx,level,prey,cuts,covers??=new Map());
  entry.demand=fanClearance(a,dt,h,level,water);
  total+=entry.demand;
 }
 const ration=total>0?filter(e,key,total,'phytoplankton')/total:0;
 for(const {a,buried,demand} of valves)waste+=assimilate(a,h,ration*demand,buried);
 if(sand)waste+=feedSand(sand,land,water,h,dt,cuts,ration,valves);
 for(const {a,demand} of crabs){
  waste+=nourishPorcelain(a,h,ration*demand);
  if(!a.alive)deaths++;
 }
 for(const a of rec.encrusters)if(a.speciesId===drillId){
  prey??=valves.map(v=>v.a);
  waste+=forageDrill(a,prey,h,dt,surface(a),land,cuts);
  if(!a.alive)deaths++;
 }
 // Growth, valve motion or predation may have changed the support.
 if(lids.size)for(const {a,base} of valves){
  const m=lids.get(a.id);
  if(m?.alive)seatOnValve(m,shellSite(a,base));
 }
 // The same valve can supply shelter for multiple cohorts. Pay for
 // incoming tissue once. Returning a saved reef never settles it again.
 if(food&&h)for(const {a,base} of valves)if(base?.openReef||(base?.stem&&ctx.habitatTravel)){
  for(const traits of reefColonists(e.sketchWildlife,base)){
   const newcomer=recruitRim(base,a,traits,h,surface(base),land,cuts,water,undefined,residents);
   if(!newcomer)continue;
   const stock=filter(e,key,newcomer.massStock);
   if(stock<newcomer.massStock)waste+=stock;
   else{rec.encrusters.push(newcomer);residents.push(newcomer);}
  }
 }
 covers?.clear(); // assimilation and drilling can change the shell geometry
 for(const a of residents){
  prey??=valves.map(v=>v.a);
  water??=e?.foodPatches?waterFood(e,key):{oxygen:0};
  const level=surface(a),spec=reefTraits(a);
  const contact=moveResident(a,dt,ctx,level,prey,cuts,covers??=new Map());
  const demand=reefDemand(a,h,level,land.climate?.solarHour??12,water,contact);
  const eaten=demand>0?-changeFood(e,spec.food,key,-demand):0;
  if(e?.marineBudget)e.marineBudget.meals+=eaten;
  waste+=reefBalance(a,h,eaten);
  if(!a.alive)deaths++;
 }
 for(const {a,base} of valves)if(!a.alive){
  if(base&&a.cement)base.empty=true;
  deaths++;
 }
 if(deaths)rec.encrusters=rec.encrusters.filter(a=>a.alive||a.emptyShell);
 const intake=sum>0?filter(e,key,sum):0;
 for(const {a,demand} of requests){
  const share=intake*demand/sum;
  a.massStock+=.47*share;waste+=.53*share;
  if(a.cement)grow(a);
 }
 if(e?.foodPatches&&waste>0){
  const returned=changeFood(e,'sedimentFood',key,waste);
  if(e.marineBudget)e.marineBudget.biodeposits+=returned;
  waste-=returned;
 }
 rec.biodeposits=waste;
}
