import {gulfTideState,coastalDatum} from './coastal-climate.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {bedById} from './coastal-bed-stocks.js';
import {adultTraits,spawningIntent,incubate} from './horseshoe-life.js';
import {walkBottom} from './benthic-walker.js';
import {finishShields} from './shield-contact.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {beachDecisionSteps} from './playback-pacing.js';

const crab=bedById.get('horseshoe-crab');
const {cos,sin,min,max,abs,hypot,log1p,sqrt,PI}=Math;
const hoursPerSecond=.08;
export const tidalShore=sim=>sim.smallBedWildlife&&sim.habitatTravel&&sim.land?.barrierRunup&&
 sim.ecology?.benthicBrood&&Number.isFinite(sim.ecology.tide?.effectiveDatumM);

// Reconstruct the astronomical excursion ending at the actual water level.
// Hold the current weather residual over this one tide. The astronomical
// clock is already advanced on the live beach.
export function recentTide(land,eco){
 const clock=eco.liveCalendar?0:eco.ecoHours??0;
 const now=eco.tide,base=gulfTideState(land.climate,clock);
 const at=ago=>{
  if(!ago)return now;
  const t=gulfTideState(land.climate,clock-ago);
  t.effectiveDatumM=now.effectiveDatumM+(t.effectiveDatumM-base.effectiveDatumM);
  t.effectiveDatumM=coastalDatum(t);
  t.waveRunupM=now.waveRunupM;
  return t;
 };
 let low=0,rate=now.tideRateMPerHr;
 for(let i=1;i<=104;i++){
  const h=i/4,t=at(h);
  if(rate>=0&&t.tideRateMPerHr<0){low=h-.25+.25*rate/(rate-t.tideRateMPerHr);break;}
  rate=t.tideRateMPerHr;
 }
 return {at,low};
}

// Poisson encounters per unit area. A point is a productive patch of
// bottom prey. Its footprint is unresolved below the 48 m food cell.
// Sample independent foragers in that footprint, with no pair assignments.
// Density and foraging radius are provisional simulation parameters.
function samples(mean,random,visit){
 // Exponential spacings in integrated density. Map the zero endpoint to
 // the infinite spacing so a zero cannot consume the same point twice.
 while(mean>0){
  const u=random();
  if(!u)return;
  mean+=log1p(-u);
  if(mean>0)visit();
 }
}
export function surveyFlats(land,eco,key,level,shore,random){
 const [side,sector]=key.split(':'),start=Number(sector)*FAUNA_SECTOR_M;
 const stock=pool=>max(0,(eco.foodAt(pool,key)??0)-.02);
 const available=stock(crab.pool);
 // The same prey mix supports the bottom search after the survey. Saturate
 // encounter rates on a rich flat as the area occupied by the prey fills.
 const food=Object.entries(crab.prey).reduce((s,[pool,w])=>s+w*stock(pool),0);
 const sites=[];
 if(!(available>.00001&&food>0&&eco.foodAt('marineOxygen',key)>.075))return sites;
 const [inner,outer]=side==='bay'?[225,286]:[-18,6];
 const area=(outer-inner)*FAUNA_SECTOR_M;
 const field=barriers(land);
 samples(area/520*food/(.095+food),random,()=>{
  const d=inner+random()*(outer-inner),along=start+random()*FAUNA_SECTOR_M;
  const [cx,cz]=shore(land,d,along),bed=land.height(cx,cz);
  if(level-bed<.09||level-bed>.56)return;
  const reach=4*crab.span;
  samples(7.2*available/(.016+available),random,()=>{
   const theta=2*PI*random(),r=reach*sqrt(random());
   const a=along+r*cos(theta),cross=d+r*sin(theta);
   if(a<start||a>=start+FAUNA_SECTOR_M||cross<inner||cross>outer)return;
   const [x,z]=shore(land,cross,a);
   const body=adultTraits(land,random,random()<.5?'M':'F',x,z);
   if(level-body.bedY<body.height||abs(body.bedY-bed)>r*.36||
      blocked(field,cx,bed+.5*body.height,cz,x,body.y,z,.4*body.width))return;
   if(sites.some(b=>hypot(b.x-x,b.z-z)<.5*(body.width+b.width)))return;
   sites.push({...body,homeAlong:a,speciesId:crab.id,commonName:crab.name,scientific:crab.scientific,
    guild:crab.pool,bedAnimal:true,skipNursery:true,lifeStage:'adult',rank:0,wingSpan:0,
    gait:2*PI*random(),state:'foraging',stateLabel:crab.form});
  });
 });
 return sites;
}

// Use the live wildlife interval. Changing the stride changes how far the
// hook can travel before the next load solve. Omit the fine fringe until
// the handoff. Existing clutches have already
// incubated on the regional clock, so only advance new deposits here.
export function visitTide(sim,group,at,hours){
 if(!group.length||!(hours>0))return;
 const {land,ecology}=sim,first=ecology.benthicBrood.clutches.length;
 const ctx={land,ecology,nearList:()=>group,shieldSteps:[]};
 for(let remaining=hours/hoursPerSecond;remaining>1e-8;){
  const dt=min(remaining,beachDecisionSteps/120);
  remaining-=dt;
  const ago=remaining*hoursPerSecond;
  ctx.time=sim.time-remaining;
  ctx.bioHours=sim.bioHours-ago;
  ctx.tide=at(ago);
  ctx.seaLevel=coastalDatum(ctx.tide);
  incubate(sim,ctx,dt*hoursPerSecond,first);
  for(const a of group){
   if(a.carried||a.falling||a.releaseAlarm)continue;
   const floor=floorBelow(land,a.x,a.z,a.y);
   const intent=spawningIntent(a,dt,ctx,floor,ctx.seaLevel);
   a.ashore=floor+.5*a.height>ctx.seaLevel;
   const speed=crab.speed*(intent?.pace??0)*(a.ashore?.24:1);
   if(intent||abs(a.vx)+abs(a.vz)>.0001||a.walk.feet.some(f=>f.reaching)||remaining<.5)
    walkBottom(a,dt,land,ctx.seaLevel,floor,intent?.heading??a.yaw,speed,undefined,undefined,remaining<beachDecisionSteps/120,
     {target:intent?.reach,steps:ctx.shieldSteps});
   a.state=a.stateLabel=intent?.state??'foraging';
  }
  finishShields(ctx,dt,group);
 }
}
