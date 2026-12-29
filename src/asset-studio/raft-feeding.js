import {animalMass} from './wildlife-anatomy.js';
import {randomSequence} from './family.js';
import {changeFood,localStock,PATCH_COUNT,reserve} from './coastal-food.js';
import {visitorBudget} from './coastal-origins.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {frondStems} from './shore-sources.js';
import {parcelVelocity} from './raft-habitat.js';
import {clawTip} from './raft-limbs.js';
export {clawTip};

const {cos,sin,hypot,min,max,expm1}=Math;
// Same two mandible centres and distal pincer edges as the rendered spans.
// All dimensions are fractions of length or carapace width.
export const upperLip=[.504,-.124,0],lowerLip=[.50,-.137,0];
const prey=(eco,key,source)=>Math.max(0,(localStock(eco,source,key)??0)-reserve(source));
function bottomFood(eco,key){
 const foods=['sandAmphipods','grassCeriths','variegatedUrchins','bedWorms'];
 return foods.reduce((a,b)=>prey(eco,key,b)>prey(eco,key,a)?b:a);
}
// Use the same gape as for a bed bite. Within each estimated interval
// of prey widths the growing beak can handle an increasing fraction.
// This transfers foraging effort, never adding another meal interval.
const gape=a=>.04*a.len;
const handles=(a,lo,hi)=>min(1,max(0,(gape(a)-lo)/(hi-lo)));
const twigShare=(a,eco)=>eco.barrierWildlife?handles(a,.0014,.00228):Number(a.len>=.046);
function diet(a,eco,key){
 if(a.paddles)return [{source:'plankton',effort:1}];
 if(a.file?.settled)return [{source:bottomFood(eco,key),effort:1}];
 const plankton=eco.barrierWildlife?handles(a,.00036,.00068):Number(a.stage!=='larva');
 const twig=twigShare(a,eco);
 const parts=[];
 if(plankton<1)parts.push({source:'protozoa',effort:1-plankton});
 if(plankton>twig)parts.push({source:'plankton',effort:plankton-twig});
 if(twig>0)parts.push({source:'raftFilm',effort:twig});
 return parts;
}
const available=(n,half)=>n/(n+half);

function point(a,u,h,v){
 const L=a.paddles?a.width:a.len,c=cos(a.yaw)*L,s=sin(a.yaw)*L;
 const p=cos(a.dive||0),q=sin(a.dive||0),f=p*u+q*h;
 return {x:a.x+c*f-s*v,y:a.y+(p*h-q*u)*L,z:a.z+s*f+c*v};
}
const mouth=a=>point(a,upperLip[0]+.018,(upperLip[1]+lowerLip[1])*.5,0);
function clear(a,p,ctx,r){
 const level=ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel;
 return p.y<level&&p.y>floorBelow(ctx.land,p.x,p.z,p.y)&&
  !blocked(barriers(ctx.land),a.x,a.y,a.z,p.x,p.y,p.z,r);
}

// The jaw can approach an immersed twig from below. Project onto the
// submerged portion of the axis, then measure to the near surface. A
// drawing LOD may omit this branch but cannot change the contact.
export function feedingSite(a,p,ctx,flow,dt=0){
 if(!p||a.paddles||!a.nutrition||a.carried||a.file?.settled||!twigShare(a,ctx.ecology))return;
 const lip=mouth(a),L=a.len;
 // The frond has already advected to the end of this decision interval.
 // Aim relative to the water carrying the swimmer over the same interval.
 // At the actual bite dt is zero and only the solved jaw is admitted.
 const driftX=dt*(flow?.x??0),driftZ=dt*(flow?.z??0);
 lip.x+=driftX;lip.z+=driftZ;
 if(hypot(lip.x-p.x,lip.z-p.z)>1.5*p.r+3*L)return;
 const ceiling=a.level-.44*a.height+(lip.y-a.y);
 let gap=dt?3*L:.032*L,chosen;
 for(const {a:u,b:v,r} of p.stems??=frondStems(p,ctx.sea)){
  const dx=v[0]-u[0],dy=v[1]-u[1],dz=v[2]-u[2];
  const y=ceiling+r;
  if(min(u[1],v[1])>y)continue;
  const length2=dx*dx+dy*dy+dz*dz;
  let t=length2?((lip.x-u[0])*dx+(lip.y-u[1])*dy+(lip.z-u[2])*dz)/length2:0;
  t=max(0,min(1,t));
  if(u[1]+t*dy>y)t=(y-u[1])/dy;
  const x=u[0]+t*dx,z=u[2]+t*dz,h=u[1]+t*dy;
  const d=hypot(lip.x-x,lip.y-h,lip.z-z);
  if(d-r>=gap)continue;
  const f=d?r/max(r,d):0;
  const q={x:x+(lip.x-x)*f,y:h+(lip.y-h)*f,z:z+(lip.z-z)*f};
  if(q.y>ceiling){
   // At the upper limit of the jaw's travel the accessible cross
   // section is a smaller disc, not the entire projected stem.
   const radius=Math.sqrt(max(0,r*r-(ceiling-h)**2));
   const scale=min(1,radius/max(1e-12,hypot(lip.x-x,lip.z-z)));
   q.x=x+(lip.x-x)*scale;q.y=ceiling;q.z=z+(lip.z-z)*scale;
  }
  const distance=hypot(lip.x-q.x,lip.y-q.y,lip.z-q.z);
  if(distance>=gap||!clear(a,q,ctx,L*.01))continue;
  gap=distance;
  chosen=q;
 }
 if(!chosen)return;
 if(!dt)return {target:chosen,contact:clear(a,lip,ctx,.012*L)};
 const x=chosen.x-driftX,z=chosen.z-driftZ;
 const angle=Math.atan2(z-a.z,x-a.x),reach=(upperLip[0]+.018)*L;
 const value=available(prey(ctx.ecology,a.foodSector,'raftFilm'),.004);
 const hunger=1-a.nutrition.fill;
 // Compare the return at the beak with the effort of leaving shelter.
 const seek=hunger*value*twigShare(a,ctx.ecology)>.10+.06*gap/L;
 return {target:chosen,angle,seek,x:x-reach*cos(angle),y:chosen.y+a.y-lip.y,z:z-reach*sin(angle)};
}

// Incoming flow through two small apertures. Carrier motion, yaw and
// swimming prey all matter. A buried, exposed or blocked claw cannot fish.
const capture=speed=>available(hypot(speed,.006),.013);
export function sweptFraction(a,ctx){
 const W=a.width,c=cos(a.yaw),s=sin(a.yaw);
 const flow=parcelVelocity(a,ctx,a.level);
 let sum=0;
 for(const side of [-1,1]){
  const tip=point(a,...clawTip(side,0));
  if(!clear(a,tip,ctx,W*.024))continue;
  const x=flow.x-a.vx+a.motor.rate*(tip.z-a.z);
  const z=flow.z-a.vz-a.motor.rate*(tip.x-a.x);
  const through=((x*c+z*s)*.187-(z*c-x*s)*side*.152)/hypot(.187,.152);
  // A 6 mm/s random prey velocity sustains encounters at rest. Handling
  // time limits the benefit of a strong current.
  sum+=.5*capture(through);
 }
 return sum;
}

// One local stock unit per kg of equivalent wet biomass. Only a labile
// fraction is available for metabolism. Recalculate capacity after every
// transfer to growing tissue. Rates use ecological hours.
export const biomass=a=>animalMass(a)/PATCH_COUNT;
export const reserveFraction=.08;
export const capacity=a=>reserveFraction*biomass(a);
export const thermal=eco=>1.45**(((eco.waterTempC??25)-25)/10);
const efficiency=.58;
const maintenance=(a,drive)=>.064*(1+drive)*(.06/max(.005,a.len))**.19;
const encounter=(a,source,n,access)=>access*available(n,a.paddles ? .29 : source==='raftFilm' ? .004 : .08)*.9;
const aerobic=(eco,key)=>available(prey(eco,key,'marineOxygen'),.16);

// Sample the upstream balance between intake and maintenance. The open
// Gulf supplies a range of through-flows and submerged feeding time.
// Use the pooled water at the inlet, not the gains of a local competitor.
// Reuse the individual's seed without advancing the recruitment stream.
function inletRation(a,eco){
 const random=randomSequence(a.phase*1e8);
 const key=a.foodSector;
 const access=a.paddles?capture(.024*random()):a.file?.settled ? .31+.53*random() : .02+.39*random();
 const drive=random()*.5;
 let rate=0;
 for(const {source,effort} of diet(a,eco,key)){
  const suspended=!a.paddles&&eco.barrierWildlife&&(source==='plankton'||source==='protozoa');
  rate+=effort*encounter(a,source,prey(eco,key,source),suspended?capture(a.pace*drive):access);
 }
 return {rate:rate*aerobic(eco,key),loss:maintenance(a,drive)};
}
export function incomingNutrition(a,eco){
 if(a.nutrition||eco?.resources?.raftFilm==null)return;
 const {rate,loss}=inletRation(a,eco);
 a.nutrition={fill:rate/(rate+loss),counted:false};
 return {rate,loss};
}

// Constant upstream conditions. Charge maintenance before feeding, in
// the same order as a live meal. Only surviving mass crosses the inlet.
export function upstreamMeal(a,eco,h){
 const {rate,loss}=inletRation(a,eco);
 const hours=h*thermal(eco);
 const left=a.nutrition.fill*Math.exp(-hours*loss);
 a.nutrition.fill=left+(1-left)*-expm1(-hours*rate);
}

export function visitorAccount(eco,id){
 const accounts=eco.origins.rafts.visitors??={};
 const b=accounts[id]??=visitorBudget();
 // The original visitor ledger only held food reserves.
 b.tissue??=0;b.eggs??=0;b.carrion??=0;b.casts??=0;b.larvae??=0;
 return b;
}

export function admit(a,eco){
 const b=visitorAccount(eco,a.speciesId),store=a.nutrition;
 if(!store.counted){
  const amount=capacity(a)*store.fill;
  b.imports+=amount;
  b.stored+=amount;
  store.counted=true;
 }
 const life=a.file??a.shellCycle;
 if(life&&!life.counted){
  const tissue=biomass(a)+(life.roe??0);
  // A loose casing from before the first survey was already detached.
  // Reconcile it with opening mass on the same tick as its owner's entry.
  if(life.priorCast){
   b.opening+=life.priorCast;b.casts+=life.priorCast;
   delete life.priorCast;
  }
  b.imports+=tissue;
  b.tissue+=tissue;
  life.counted=true;
 }
 return b;
}

// All exits draw from the same individual. Eggs already laid and cuticle
// already shed have separate owners. Older saves can hold just a reserve.
export function withdrawVisitor(a,b){
 let amount=0;
 if(a.nutrition?.counted){
  amount=capacity(a)*a.nutrition.fill;
  b.stored-=amount;
  a.nutrition.counted=false;
 }
 const life=a.file??a.shellCycle;
 if(life?.counted){
  const tissue=biomass(a)+(life.roe??0);
  amount+=tissue;
  b.tissue-=tissue;
  life.counted=false;
 }
 return amount;
}

export function departure(a,eco){
 const b=eco?.origins?.rafts.visitors?.[a.speciesId];
 if(b)b.departures+=withdrawVisitor(a,b);
}

export function deposit(eco,b,key,amount){
 const kept=changeFood(eco,'sedimentFood',key,amount);
 eco.marineBudget.biodeposits+=kept;
 b.waste+=kept;b.overflow+=amount-kept;
}

// Spent reserves and low oxygen compound. A well-fed visitor in
// oxygenated water can recover. Apply this to the prior passage too.
export const oxygenAccess=(eco,key)=>min(1,prey(eco,key,'marineOxygen')/.18);
export function exposedStress(prior,h,air,fill){
 const deficit=max(0,1-fill/.12);
 return max(0,prior+h*((1-air)/3+deficit/48-air*min(.05,fill*.12)));
}

// A visitor's whole body, including developing eggs or a new shell,
// leaves the living account once. Isolated budget runs have no bodies
// to carry the remains and close the transfer in sediment instead.
export function survival(a,ctx,life,b){
 const h=ctx.elapsedHours,eco=ctx.ecology;
 const wet=a.y<(ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel)&&a.y>=a.bedY;
 const air=wet?oxygenAccess(eco,a.foodSector):0;
 const fill=a.nutrition.fill;
 life.stress=exposedStress(life.stress,h,air,fill);
 if((life.stress>=1||(life.lifespan!=null&&a.age>=life.lifespan))&&!a.carried){
  a.alive=false;
  a.deathCause=life.stress>=1?(air<.5?'asphyxia':'starvation'):'senescence';
  const amount=withdrawVisitor(a,b);
  if(ctx.leaveVisitor){
   b.carrion+=amount;
   ctx.leaveVisitor(a,amount);
  }else deposit(eco,b,a.foodSector,amount);
 }
 return air;
}

function feedingAccess(a,source,site,ctx){
 if(a.carried||a.releaseAlarm||a.state==='escaping'||a.softHours>0)return 0;
 if(a.paddles)return sweptFraction(a,ctx);
 if(source==='raftFilm')return Number(!!feedingSite(a,site,ctx)?.contact);
 const lip=mouth(a);
 if(!clear(a,lip,ctx,.012*a.len))return 0;
 if(source==='protozoa'||source==='plankton')return capture(a.pace*a.motor.drive);
 // The active beak must reach within one gape of the substrate.
 const gap=lip.y-floorBelow(ctx.land,lip.x,lip.z,lip.y);
 return Number(gap>=0&&gap<gape(a));
}

// Gather demand at the solved pose. Even animals in different home
// sectors share one pool when they meet at the same feeding ground.
export function requestMeal(meals,a,site,ctx){
 const h=ctx.elapsedHours,eco=ctx.ecology;
 if(!a.nutrition||!(h>0)||!a.alive)return;
 const key=a.foodSector;
 const b=admit(a,eco),cap=capacity(a),store=a.nutrition;
 const level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 const temp=thermal(eco);
 const used=store.fill*-expm1(-h*temp*maintenance(a,a.motor.drive));
 store.fill-=used;
 if(a.y>=level||a.y<floorBelow(ctx.land,a.x,a.z,a.y)){
  b.air+=cap*used;
  b.stored-=cap*used;
  return;
 }
 const portions=diet(a,eco,key);
 let total=0;
 for(const part of portions){
  const {source,effort}=part;
  const access=feedingAccess(a,source,site,ctx);
  const {group,share}=ration(meals,eco,key,source,b);
  share.spent+=effort*cap*used;
  group.spent+=effort*cap*used;
  part.rate=effort*encounter(a,source,group.stock,access);
  part.group=group;part.share=share;
  total+=part.rate;
 }
 if(!(total>0))return;
 const intake=(1-store.fill)*-expm1(-temp*aerobic(eco,key)*total*h);
 for(const {group,share,rate} of portions){
  const gain=intake*(rate/total);
  if(!(gain>0))continue;
  share.request+=cap*gain/efficiency;
  group.request+=cap*gain/efficiency;
  group.shares.push({a,gain});
 }
}

function ration(meals,eco,key,source,b){
 const id=key+'/'+source;
 let group=meals.get(id);
 if(!group){
  group={source,key,stock:prey(eco,key,source),request:0,spent:0,shares:[],accounts:new Map()};
  meals.set(id,group);
 }
 // Different consumers can draw on the same water. Divide a shortfall
 // by demand, keeping each population's respiration and waste separate.
 let share=group.accounts.get(b);
 if(!share){
  share={request:0,spent:0};
  group.accounts.set(b,share);
 }
 return {group,share};
}

// A microscopic cohort eats from the same suspension as individual
// swimmers. Its assimilate goes straight into the growing larvae.
export function requestLarvalMeal(meals,eco,key,b,cohort,gain,spent){
 const {group,share}=ration(meals,eco,key,'plankton',b);
 share.spent+=spent;
 group.spent+=spent;
 group.request+=gain/efficiency;
 share.request+=gain/efficiency;
 group.shares.push({cohort,gain,share,spent});
}

// One withdrawal per sector and food. Return only what fits in the
// receiving stocks. Respired nutrient and rejected particles take separate
// paths, and excess leaves the regional water column just once.
export function settleMeals(meals,eco){
 for(const {accounts,source,key,request,spent,shares} of meals.values()){
  const taken=request>0?-changeFood(eco,source,key,-request):0;
  const fraction=request>0?min(1,taken/request):0;
  for(const {a,gain,cohort,share,spent:cost} of shares){
   if(cohort){
    const net=gain*fraction-cost;
    cohort.mass+=net;
    share.larvae=(share.larvae??0)+net;
    continue;
   }
   a.nutrition.fill+=gain*fraction;
   if(a.paddles&&a.state==='courting')continue;
   if(fraction>0)a.stateLabel=a.shellCycle?.incubation!=null?'carrying eggs and catching plankton':
    source==='plankton'||source==='protozoa'?'catching plankton':
    a.file?.settled?'picking prey from the bed':'nipping a submerged twig';
  }
  const waste=taken*(1-efficiency);
  const dissolved=changeFood(eco,'marineNutrients',key,spent);
  const particles=changeFood(eco,'sedimentFood',key,waste);
  const water=eco.marineBudget;
  water.meals+=taken;
  water.excretion+=dissolved;
  water.biodeposits+=particles;
  water.oxygenUse-=changeFood(eco,'marineOxygen',key,-.42*spent);
  for(const [b,share] of accounts){
   const amount=share.request*fraction;
   const gas=spent>0?dissolved*share.spent/spent:0;
   const solids=request>0?particles*share.request/request:0;
   b.meals+=amount;
   b.stored+=amount*efficiency-share.spent-(share.larvae??0);
   if(share.larvae)b.larvae+=share.larvae;
   b.respiration+=gas;
   b.waste+=solids;
   b.overflow+=share.spent-gas+amount*(1-efficiency)-solids;
  }
 }
}
