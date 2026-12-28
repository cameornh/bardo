import {animalMass} from './wildlife-anatomy.js';
import {randomSequence} from './family.js';
import {changeFood,localStock,PATCH_COUNT,reserve} from './coastal-food.js';
import {visitorBudget} from './coastal-origins.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {frondStems} from './shore-sources.js';
import {parcelVelocity} from './raft-habitat.js';

const {cos,sin,hypot,min,max,expm1}=Math;
// Same two mandible centres and distal pincer edges as the rendered spans.
// All dimensions are fractions of length or carapace width.
export const upperLip=[.504,-.124,0],lowerLip=[.50,-.137,0];
export const clawTip=(side,h)=>[.717,.035+.027*h,.278*side];
const food=a=>a.paddles?'plankton':'raftFilm';
const prey=(eco,key,source)=>Math.max(0,localStock(eco,source,key)-reserve(source));
const available=(n,half)=>n/(n+half);

function point(a,u,h,v){
 const L=a.paddles?a.width:a.len,c=cos(a.yaw)*L,s=sin(a.yaw)*L;
 return {x:a.x+c*u-s*v,y:a.y+h*L,z:a.z+s*u+c*v};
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
 if(!p||a.paddles||!a.nutrition||a.carried)return;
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
 const seek=hunger*value>.10+.06*gap/L;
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
// fraction is available for metabolism. Structural mass and the inertial
// ellipsoid stay constant over a passage. Rates use ecological hours.
const capacity=a=>.08*animalMass(a)/PATCH_COUNT;
const efficiency=.58;
const maintenance=(a,drive)=>.064*(1+drive)*(.06/max(.005,a.len))**.19;
const encounter=(a,n,access)=>access*available(n,a.paddles ? .29 : .004)*.9;
const aerobic=(eco,key)=>available(prey(eco,key,'marineOxygen'),.16);

// Sample the upstream balance between intake and maintenance. The open
// Gulf supplies a range of through-flows and submerged feeding time.
// Use the pooled water at the inlet, not the gains of a local competitor.
// Reuse the individual's seed without advancing the recruitment stream.
export function incomingNutrition(a,eco){
 if(a.nutrition||eco?.resources?.raftFilm==null)return;
 const random=randomSequence(a.phase*1e8);
 const access=a.paddles?capture(.024*random()):.02+.39*random();
 const rate=aerobic(eco)*encounter(a,prey(eco,null,food(a)),access);
 a.nutrition={fill:rate/(rate+maintenance(a,random()*.5)),counted:false};
}

export function departure(a,eco){
 if(!a.nutrition?.counted)return;
 const b=eco?.origins?.rafts.visitors?.[a.speciesId];
 if(!b)return;
 const amount=capacity(a)*a.nutrition.fill;
 b.departures+=amount;
 b.stored-=amount;
}

// Gather demand at the solved pose. Even animals in different home
// sectors share one pool when they meet at the same feeding ground.
export function requestMeal(meals,a,site,ctx){
 const h=ctx.elapsedHours,eco=ctx.ecology;
 if(!a.nutrition||!(h>0)||!a.alive)return;
 const source=food(a),key=a.foodSector;
 const accounts=eco.origins.rafts.visitors??={};
 const b=accounts[a.speciesId]??=visitorBudget(),cap=capacity(a),store=a.nutrition;
 if(!store.counted){
  b.imports+=cap*store.fill;
  b.stored+=cap*store.fill;
  store.counted=true;
 }
 const level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 const temp=1.45**(((eco.waterTempC??25)-25)/10);
 const used=store.fill*-expm1(-h*temp*maintenance(a,a.motor.drive));
 store.fill-=used;
 if(a.y>=level||a.y<floorBelow(ctx.land,a.x,a.z,a.y)){
  b.air+=cap*used;
  b.stored-=cap*used;
  return;
 }
 const canFeed=!a.carried&&!a.releaseAlarm&&a.state!=='escaping';
 const access=!canFeed?0:a.paddles?sweptFraction(a,ctx):Number(!!feedingSite(a,site,ctx)?.contact);
 const id=key+'/'+source;
 let group=meals.get(id);
 if(!group){
  group={b,source,key,stock:prey(eco,key,source),request:0,spent:0,shares:[]};
  meals.set(id,group);
 }
 group.spent+=cap*used;
 if(access>0){
  const rate=temp*aerobic(eco,key)*encounter(a,group.stock,access);
  const gain=(1-store.fill)*-expm1(-rate*h);
  if(gain>0){
   group.request+=cap*gain/efficiency;
   group.shares.push({a,gain});
  }
 }
}

// One withdrawal per sector and food. Return only what fits in the
// receiving stocks. Respired nutrient and rejected particles take separate
// paths, and excess leaves the regional water column just once.
export function settleMeals(meals,eco){
 for(const {b,source,key,request,spent,shares} of meals.values()){
  const taken=request>0?-changeFood(eco,source,key,-request):0;
  const fraction=request>0?min(1,taken/request):0;
  for(const {a,gain} of shares){
   a.nutrition.fill+=gain*fraction;
   if(fraction>0)a.stateLabel=a.paddles?'catching plankton':'nipping a submerged twig';
  }
  const waste=taken*(1-efficiency);
  const dissolved=changeFood(eco,'marineNutrients',key,spent);
  const particles=changeFood(eco,'sedimentFood',key,waste);
  const water=eco.marineBudget;
  water.meals+=taken;
  water.excretion+=dissolved;
  water.biodeposits+=particles;
  water.oxygenUse-=changeFood(eco,'marineOxygen',key,-.42*spent);
  b.meals+=taken;
  b.stored+=taken*efficiency-spent;
  b.respiration+=dissolved;
  b.waste+=particles;
  b.overflow+=spent-dissolved+waste-particles;
 }
}
