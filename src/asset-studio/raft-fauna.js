import {Ray,Vector3} from 'three';
import {randomSequence} from './family.js';
import {frondScreen,frondStems,visitRafts} from './shore-sources.js';
import {FAUNA_SECTOR_M as span,localStock,reserve} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {floatingCover,gripPoint,parcelVelocity,stirredFraction} from './raft-habitat.js';
import {circulation,driftVelocity} from './pelagic-drift.js';
import {startMotor,stepSwimmer,plantFeet,wavePose} from './raft-motion.js';
import {incomingNutrition,requestMeal,settleMeals,departure,oxygenAccess,exposedStress} from './raft-feeding.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {ageFilefish,developFilefish,advanceEggs,planehead,pelagicLength,filefishPassage,priorReproduction,year} from './filefish-life.js';
import {swimmer,inletInstar,nurseryInstar,incomingShell,newShell,ageSwimmerCrab} from './raft-molt.js';
import {driftLarvae,firstWidth,pairCrabs,priorBrood} from './raft-brood.js';
export const raftSpecies=[planehead,swimmer];
// The coast axes are stored to six decimal places. Invert their scale
// when reconstructing a world position to avoid drift on repeat visits.
const axisSquared=ALONG_DIR_X**2+ALONG_DIR_Z**2;
const along=a=>(ALONG_DIR_X*a.x+ALONG_DIR_Z*a.z)/axisSquared;
const index=a=>Math.floor(along(a)/span);
const {cos,sin}=Math;

// Open Gulf nursery. Each marked volume of incoming water has an
// independent chance of carrying a visitor. Weight the possible sites
// by intercepted frond area. An empty volume has nothing to recruit from.
const edge=88,strip=8;
const outsideNursery=across=>across>=-2||across< -edge-strip;
// Limit the steady-flow reconstruction to the drift field's 96 h history.
const passageHours=(across,speed)=>Math.min(96,ecologyHoursPerSecond*Math.max(0,across+edge)/speed);
function survey(ctx,i){
 const [x,z]=ctx.worldAtShoreFn(ctx.land,-edge/2,(i+.5)*span);
 const sites=[];
 visitRafts(ctx.land,ctx.sea,ctx.ecology,{x,y:ctx.seaLevel,z},72,ctx.worldAtShoreFn,p=>{
  if(Math.floor(p.along/span)===i&&p.across>=-edge)sites.push(p);
 });
 return sites;
}

function body(species,traits,yaw){
 return {...traits,speciesId:species.id,commonName:species.name,scientific:species.scientific,
  stage:traits.stage??'juvenile',alive:true,emerged:true,visibility:1,paddles:!!species.paddles,yaw,
  state:'sheltering',sizeScale:1};
}

function enterWater(a,ctx){
 const wet=a.y<=a.level&&a.bedY<a.level;
 const flow=wet?parcelVelocity(a,ctx,a.level):{x:0,y:0,z:0};
 a.vx=flow.x;a.vy=flow.y;a.vz=flow.z;
 startMotor(a);
}

function immigrant(species,random,id,p,ctx,rec){
 const yaw=6.28*random(),phase=6.28*random(),paddles=!!species.paddles;
 const speed=ctx.ecology.origins.rafts.transport?.inland;
 const travel=rec.crossing==null&&speed>0?passageHours(p.across,speed):0;
 const instar=paddles&&inletInstar(random(),phase,ctx.ecology);
 const size=paddles?instar.width:pelagicLength(random(),phase,ctx.ecology,travel);
 const len=size*(species.length??1),width=size*(species.width??1),height=size*species.height;
 const a=body(species,{id,len,width,height,phase,pace:size*species.pace,
  stamina:.86+.14*random(),tint:random()},yaw);
 if(!paddles)developFilefish(a);
 const balance=incomingNutrition(a,ctx.ecology);
 const fishHistory=!paddles&&ctx.ecology.barrierWildlife;
 if(fishHistory&&balance&&travel&&!filefishPassage(a,ctx.ecology,travel))return;
 // Conditional on an established visitor, sample a reachable station
 // on a twig or below the blade canopy, including its immersion.
 if(paddles){
  const stems=p.stems??=frondStems(p,ctx.sea);
  const toe=gripPoint(p,Math.floor(stems.length*random()),random(),ctx.sea);
  a.x=toe.x;a.z=toe.z;a.y=toe.y+.31*width;
 }else{
  const r=p.r*(.46+.25*cos(.73*ctx.time+phase)),b=phase+.64*ctx.time;
  a.x=p.x+r*cos(b);a.z=p.z+r*sin(b);a.y=p.y-p.h-a.len*(1.35+.53*sin(b));
 }
 a.level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 a.bedY=ctx.land.height(a.x,a.z);
 if(a.level-a.bedY<a.height*2)return;
 a.y=Math.max(a.bedY+a.height*.5,Math.min(a.level-a.height*.44,a.y));
 enterWater(a,ctx);
 // On first survey condition the upstream sample on surviving the trip
 // so far. Live entrants face this exposure in ordinary decision steps.
 let stress=0;
 if(!fishHistory&&travel&&balance){
  stress=exposedStress(0,travel,oxygenAccess(ctx.ecology,a.foodSector),a.nutrition.fill);
  if(stress>=1)return;
 }
 if(paddles){
  incomingShell(a,ctx.ecology,balance,ctx,travel,instar);
  priorBrood(a,rec,ctx.ecology,instar.brood,(q,hours)=>{
   const prior=nurseryInstar(hours,ctx.ecology);
   if(!prior)return;
   const keep=randomSequence(q.seed^0x52ed1);
   const water={x:a.x,z:a.z,level:a.level,bed:a.bedY};
   for(let n=0;n<q.count;n++)if(keep()<prior.retained)youngCrab(rec,ctx,q,n,water,prior);
  });
 }
 if(stress)(a.file??a.shellCycle).stress=stress;
 if(paddles)plantFeet(a,0,[p],ctx.sea,a.bedY);
 return a;
}

function replenish(rec,ctx){
 const raft=ctx.ecology.origins.rafts,i=rec.sectorIdx;
 const seed=ctx.land.seed^Math.imul(i+71,97441);
 // Sample a random phase of the through-flow. The last inlet crossing
 // persists even if all its animals leave or the patch washes ashore.
 const phase=strip*randomSequence(seed)();
 const front=Math.floor((raft.inland+phase)/strip);
 if(rec.crossing===front)return;
 const first=Math.max(front-edge/strip+1,(rec.crossing??-Infinity)+1);
 const sites=survey(ctx,i);
 for(let j=first;j<=front;j++){
  const low=-edge+(front-j)*strip;
  const choices=sites.filter(p=>p.across>=low&&p.across<low+strip);
  for(const [k,sp] of raftSpecies.entries()){
   const random=randomSequence(seed^Math.imul(j,761951)^Math.imul(k+1,918733));
   // Poisson arrivals per square metre of effective canopy. Dense rafts
   // can bring several individuals of either species in a single crossing.
   let serial=0;
   for(const p of choices){
    const mean=.17*Math.PI*p.r*p.r*Math.min(1.5,p.supply);
    for(let draw=-Math.log(1-random());draw<mean;draw-=Math.log(1-random())){
     const id='gulf/'+i+'/'+j+'/'+sp.id+'/'+serial++;
     const a=immigrant(sp,random,id,p,ctx,rec);
     if(a)rec.raftAnimals.push(a);
    }
   }
  }
 }
 rec.crossing=front;
}

function fishAt(ctx,id,p,random,len,history){
 const {x,z}=p,bedY=ctx.land.height(x,z);
 const level=ctx.sea?.height?.(x,z)??ctx.seaLevel;
 const a=body(planehead,{id,x,z,level,bedY,len,phase:6.28*random(),
  width:planehead.width*len,height:planehead.height*len,pace:planehead.pace*len,
  stamina:.86+.14*random(),tint:random()},6.28*random());
 a.foodSector='gulf:'+index(a);
 developFilefish(a,history,history!=null);
 a.y=bedY+a.height*(.5+.06*random());
 if(a.file.settled)a.dive=.18;
 enterWater(a,ctx);
 return a;
}

// Settlers also reach the meadow from the rest of the shelf. The same
// dated entrants generate an established survey and later immigration.
// Potential arrivals have a random phase per sector, thinned by the area
// of submerged cover and the available oxygen and food at that site.
const interval=year/12;
function shelfArrivals(rec,ctx,now){
 if(!ctx.land.barrierRunup||!rec.seagrass?.length)return;
 const i=rec.sectorIdx,seed=ctx.land.seed^Math.imul(i-219,351071);
 const phase=randomSequence(seed)()*interval;
 const last=Math.floor((now+phase)/interval);
 if(last===rec.shelfCrossing)return;
 const opening=rec.shelfCrossing==null;
 const first=Math.max(last-72,(rec.shelfCrossing??-Infinity)+1);
 const eco=ctx.ecology,key='gulf:'+i;
 const supported=k=>Math.max(0,(localStock(eco,k,key)??0)-reserve(k));
 const support=Math.min(1,supported('marineOxygen')/.18,
  (supported('sandAmphipods')+supported('grassCeriths')+supported('bedWorms'))/.16);
 const recruits=[];
 for(let j=first;j<=last;j++){
  const random=randomSequence(seed^Math.imul(752377,j+1));
  // 7 cross-shore by 14 alongshore sample cells, including bare sites.
  const p=rec.seagrass[Math.floor(98*random())];
  if(!p||random()>=support*p.patch)continue;
  const age=now+phase-interval*j;
  const a=fishAt(ctx,'shelf/'+i+'/'+j,p,random,.08+random()*.034,age);
  if(a.age>=a.file.lifespan||a.level-a.bedY<a.height*2)continue;
  incomingNutrition(a,eco);
  rec.raftAnimals.push(a);
  recruits.push(a);
 }
 rec.shelfCrossing=last;
 if(opening)for(const a of recruits)priorReproduction(a,rec,ctx);
}

// First crabs enter the mixed surface layer. The same identity and
// anatomy apply when reconstructing a recent arrival with its siblings.
function youngCrab(rec,ctx,q,n,water,prior){
 const random=randomSequence(q.seed^Math.imul(n+1,193413));
 const width=prior?.width??firstWidth;
 const angle=random()*2*Math.PI,d=.18*Math.sqrt(random());
 let x=water.x+d*cos(angle),z=water.z+d*sin(angle);
 let bedY=ctx.land.height(x,z),level=ctx.sea?.height?.(x,z)??ctx.seaLevel;
 if(level-bedY<width){x=water.x;z=water.z;bedY=water.bed;level=water.level;}
 const y=level-width*.5-random()*Math.min(.23,level-bedY-width);
 const a=body(swimmer,{id:q.id+'/'+n,x,y,z,level,bedY,width,len:width*swimmer.length,
  height:width*swimmer.height,pace:width*swimmer.pace,phase:6.28*random(),
  stamina:.86+.14*random(),tint:random()},6.28*random());
 a.foodSector='gulf:'+index(a);
 if(prior)incomingShell(a,ctx.ecology,incomingNutrition(a,ctx.ecology),ctx,0,prior);
 else newShell(a);
 enterWater(a,ctx);
 rec.raftAnimals.push(a);
 return a;
}

function hatch(rec,ctx,meals){
 // The leading edge of a larval patch follows the bulk transport even
 // while the sector is archived. Use the current food cell at each step.
 const r=ctx.ecology.origins.rafts;
 driftLarvae(rec,ctx,meals,q=>{
  const across=ctx.land.shoreDistance(q.x,q.z)+(r.inland-q.inland);
  if(outsideNursery(across))return;
  const u=along(q)+(r.along-q.along);
  const [x,z]=ctx.worldAtShoreFn(ctx.land,across,u);
  return {x,z,key:'gulf:'+Math.floor(u/span),bed:ctx.land.height(x,z),
   level:ctx.sea?.height?.(x,z)??ctx.seaLevel};
 },(q,n,water)=>youngCrab(rec,ctx,q,n,water));
 advanceEggs(rec,ctx,(eggs,n,len,random)=>{
  const angle=random()*Math.PI*2,d=Math.sqrt(random())*eggs.radius;
  const site={x:eggs.x+d*cos(angle),z:eggs.z+d*sin(angle)};
  const p=ctx.land.height(site.x,site.z)+len<ctx.seaLevel?site:eggs;
  const a=fishAt(ctx,eggs.id+'/'+n,p,random,len);
  rec.raftAnimals.push(a);
  return a;
 });
}

// Active checkpoints preserve the whole rig. Away from the local solver
// keep identities and positions in the moving water parcel, with no stale
// footholds. A confined or beached visitor stays in its own pocket.
export function rememberSwimmers(rec,land,ecology,away){
 const {raftAnimals,crossing}=rec,r=ecology?.origins?.rafts;
 const state={crossing,shelfCrossing:rec.shelfCrossing,filefishEggs:rec.filefishEggs,crabLarvae:rec.crabLarvae};
 if(!away||!r)return {...state,raftAnimals};
 const saved={...state,raftCensus:[],surveyHour:ecology.ecoHours,sectorIdx:rec.sectorIdx};
 if(ecology.barrierWildlife&&r.field){
  saved.parcel={time:r.field.time,drift:r.field.drift,along:r.along,inland:r.inland};
 }
 if(rec.shelfCrossing!=null)saved.seagrass=rec.seagrass;
 for(const a of raftAnimals){
  const {id,speciesId,phase,len,width,height,pace,stamina,tint,handMemory}=a;
  const row={id,speciesId,phase,len,width,height,pace,stamina,tint,handMemory};
  if(a.nutrition)row.nutrition={...a.nutrition};
  if(a.shellCycle){
   const {stage,lifeStage,age,sex,yaw,softHours,shellCycle}=a;
   Object.assign(row,{stage,lifeStage,age,sex,yaw,softHours,shellCycle:{...shellCycle}});
  }
  if(a.file){
   const {age,sex,stage,lifeStage,dive,yaw,file}=a;
   Object.assign(row,{age,sex,stage,lifeStage,dive,yaw,file:{...file}});
  }
  if(a.file?.settled||a.confined||a.level==null||a.y>a.level+a.height||a.level<=a.bedY+a.height){
   row.pocket=[a.x,a.y,a.z];
   row.confined=a.confined;
   if(a.confined)saved.confined=true;
  }else{
   row.u=along(a)-r.along;
   row.v=land.shoreDistance(a.x,a.z)-r.inland;
   row.depth=a.level-a.y;
   if(saved.parcel)row.stirred=stirredFraction(a,a.level);
  }
  saved.raftCensus.push(row);
 }
 return saved;
}

// Archive positions relative to the moving water. A free swimmer also
// feels local convergence and shear at its last depth. Interpolate the
// recorded bulk displacement and wave phase over the survey interval.
// This does not advance the shared field or give the swimmer thrust.
const crossed=(row,r)=>!row.pocket&&outsideNursery(row.v+r.inland);
function surveyRows(saved,r){
 const rows=saved?.raftCensus??[],start=saved?.parcel;
 if(!start||!r.transport||r.field.time<=start.time||!rows.some(a=>!a.pocket))return rows;
 const seconds=r.field.time-start.time;
 const next=rows.map(a=>a.pocket?a:{...a});
 const steps=Math.ceil(seconds),dt=seconds/steps;
 const du=(r.along-start.along)/steps,dv=(r.inland-start.inland)/steps;
 const flow={};
 for(let i=0;i<steps;i++){
  const t=(i+.5)/steps;
  const current=circulation({time:start.time+t*seconds,phase:r.field.phase,
   drift:start.drift+t*(r.field.drift-start.drift)},r.transport);
  for(const row of next){
   if(row.pocket||row.exited)continue;
   const f=row.stirred;
   driftVelocity(flow,current,row.u,row.v,row.depth);
   row.u+=f*dt*flow.u-(1-f)*du;
   row.v+=f*dt*flow.v-(1-f)*dv;
   if(outsideNursery(row.v+start.inland+(i+1)*dv))row.exited=true;
  }
 }
 return next;
}

// Clearing a visitor's counted flags must never edit a saved checkpoint.
const departRow=(row,eco)=>departure(structuredClone(row),eco);
export function driftCensus(archive,eco,ctx){
 const r=eco?.origins?.rafts;
 if(!r)return;
 for(const [key,record] of archive){
  let saved=record;
  if(ctx&&saved.raftCensus&&eco.ecoHours-saved.surveyHour>=.5&&
    (saved.shelfCrossing!=null||saved.filefishEggs?.length||saved.crabLarvae?.length||saved.raftCensus.length)){
   saved=advanceSurvey(saved,ctx);
   archive.set(key,saved);
  }
  const list=saved.raftCensus;
  if(!list?.some(row=>crossed(row,r)))continue;
  // A bulk crossing alone can be a false positive in a return current.
  // Resolve the interval before retiring any of its passengers.
  if(ctx&&saved.parcel?.time<r.field?.time){
   archive.set(key,advanceSurvey(saved,ctx));
   continue;
  }
  const keep=[];
  for(const row of list){
   if(crossed(row,r))departRow(row,eco);
   else keep.push(row);
  }
  archive.set(key,{...saved,raftCensus:keep});
 }
}

function restoreSurvey(rec,ctx,saved){
 rec.crabLarvae=structuredClone(saved?.crabLarvae??[]);
 rec.filefishEggs=structuredClone(saved?.filefishEggs??[]);
 rec.shelfCrossing=saved?.shelfCrossing;
 const r=ctx.ecology?.origins?.rafts;
 if(!r?.field)return;
 rec.raftAnimals=structuredClone(saved?.raftAnimals??[]);
 rec.crossing=saved?.crossing;
 for(const row of surveyRows(saved,r)){
  if(row.exited||crossed(row,r)){departRow(row,ctx.ecology);continue;}
  const {pocket,u,v,depth,stirred,...traits}=row;
  const species=raftSpecies.find(sp=>sp.id===row.speciesId);
  const a=body(species,structuredClone(traits),row.yaw??ctx.time+row.phase);
  if(pocket)[a.x,a.y,a.z]=pocket;
  else{
   [a.x,a.z]=ctx.worldAtShoreFn(ctx.land,v+r.inland,u+r.along);
  }
  a.level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
  a.bedY=ctx.land.height(a.x,a.z);
  a.y=Math.max(a.bedY+a.height*.5,pocket?a.y:a.level-depth);
  if(a.handMemory?.until<=ctx.time)delete a.handMemory;
  enterWater(a,ctx);
  rec.raftAnimals.push(a);
 }
 // Migrate an earlier census without replaying a meal or resetting a
 // depleted store. A compact record has no feeding pose while away.
 for(const a of rec.raftAnimals){
  if(!a.paddles){
   a.commonName=planehead.name;
   developFilefish(a);
  }
  const balance=incomingNutrition(a,ctx.ecology);
  if(a.paddles)incomingShell(a,ctx.ecology,balance);
 }
}

export function openRaftHabitat(rec,ctx,saved){
 if(!ctx.ecology?.origins?.rafts?.field)return;
 if(saved?.raftCensus&&ctx.ecology.ecoHours>saved.surveyHour)saved=advanceSurvey(saved,ctx);
 restoreSurvey(rec,ctx,saved);
 replenish(rec,ctx);
 shelfArrivals(rec,ctx,ctx.ecology.ecoHours??0);
}

// Away from the active water solver, keep a census in the moving parcel
// or at the last bed station. Sample beak and claw access at rest in
// that parcel. No twig contacts, thrust or local strokes are replayed.
function advanceSurvey(saved,ctx){
 const rec={sectorIdx:saved.sectorIdx,seagrass:saved.seagrass};
 restoreSurvey(rec,ctx,saved);
 const eco=ctx.ecology,now=eco.ecoHours;
 for(let time=saved.surveyHour;time<now;){
  const elapsedHours=Math.min(.5,now-time);
  time+=elapsedHours;
  const step={...ctx,elapsedHours};
  const meals=new Map(),fish=rec.raftAnimals.filter(a=>a.file);
  const present=rec.raftAnimals.length;
  hatch(rec,step,meals);
  for(let i=0;i<present;i++){
   const a=rec.raftAnimals[i];
   a.foodSector='gulf:'+index(a);
   if(a.paddles)ageSwimmerCrab(a,step,rec);
   else ageFilefish(a,rec,step,fish);
   if(a.alive)requestMeal(meals,a,null,step);
  }
  settleMeals(meals,eco);
  rec.raftAnimals=rec.raftAnimals.filter(a=>a.alive);
  shelfArrivals(rec,step,time);
 }
 return {...saved,...rememberSwimmers(rec,ctx.land,eco,true)};
}

export function rehomeSwimmers(sim){
 for(const rec of sim.sectorRecords.values()){
  const group=rec.raftAnimals;
  if(!group)continue;
  for(let i=group.length-1;i>=0;i--){
   const a=group[i];
   if(a.alive===false){group.splice(i,1);continue;}
   if(a.carried)continue;
   const dest=sim.sectorRecords.get('gulf:'+index(a));
   if(dest?.raftAnimals&&dest!==rec){
    group.splice(i,1);
    dest.raftAnimals.push(a);
   }
  }
 }
}

export function swimPatch(rec,ctx,dt,batch){
 const list=rec.raftAnimals;
 if(!list||!ctx.ecology?.origins?.rafts?.field)return;
 replenish(rec,ctx);
 const meals=batch??new Map();
 if(dt>0){
  shelfArrivals(rec,ctx,ctx.ecology.ecoHours??0);
  hatch(rec,ctx,meals);
 }
 const neighbours=ctx.filefish??list.filter(a=>a.file);
 const crabs=ctx.raftCrabs??list.filter(a=>a.paddles&&a.stage==='adult');
 for(let i=list.length-1;i>=0;i--){
  const a=list[i];
  a.foodSector='gulf:'+index(a);
  const site=stepSwimmer(a,dt,ctx,a.paddles?crabs:neighbours,rec.seagrass);
  // The coastal survey ends at both open Gulf boundaries. A carried
  // or stranded animal remains a physical body outside the water.
  const d=ctx.land.shoreDistance(a.x,a.z);
  if(!a.carried&&!a.confined&&!a.releaseAlarm&&
     outsideNursery(d)&&a.level>a.bedY+a.height&&a.y<=a.level){
   departure(a,ctx.ecology);
   a.alive=false;
   list.splice(i,1);
   continue;
  }
  a.foodSector='gulf:'+index(a);
  if(dt>0){
   if(a.paddles)ageSwimmerCrab(a,ctx,rec);
   else ageFilefish(a,rec,ctx,neighbours);
   if(!a.alive)list.splice(i,1);
   else requestMeal(meals,a,site,ctx);
  }
 }
 if(!ctx.raftCrabs)pairCrabs(crabs,ctx,dt);
 if(!batch)settleMeals(meals,ctx.ecology);
}

// Start below the surface. Prefer a clear view of a wide shell or a
// broad flank, leaving the animal and the frond exactly where they are.
function raftPortrait(subject,ctx){
 const a=wavePose(subject,ctx?.sea);
 const underside=ctx?.broodView&&a.shellCycle?.incubation!=null;
 const d=underside?1.9*a.width:a.paddles?Math.max(.054,3.26*a.width):2.12*a.len;
 const rise=underside?-1.62*d:a.paddles?Math.min(1.22*d,a.level-a.y-.012):a.file?.settled ? .26*d : -.38*d;
 const target=[a.x,a.y,a.z];
 const sites=ctx&&floatingCover(a,ctx,1,a.height)?.sites;
 const stems=sites?.flatMap(p=>frondScreen(p,ctx.sea))??[];
 const ray=new Ray(),p=new Vector3(),q=new Vector3(),hit=new Vector3();
 const size=Math.max(a.width,a.len);
 const angles=a.paddles?[.46,-.46,1,-1,1.6,-1.6,2.4,-2.4]:[1.32,-1.32,1.82,-1.82];
 let best,penalty=Infinity;
 const heights=underside?[rise,-2*d,-1.2*d]:a.paddles?[rise,Math.min(.4*d,rise),-.33*d]:[rise,Math.min(.08*d,a.level-a.y-.012)];
 for(const dy of heights)for(const theta of angles){
  const b=a.yaw+theta,position=[a.x+d*cos(b),a.y+dy,a.z+d*sin(b)];
  ray.origin.fromArray(position);
  ray.direction.fromArray(target).sub(ray.origin);
  const distance=ray.direction.length();
  ray.direction.normalize();
  let cost=.08*Math.abs(dy-rise)/d;
  for(const stem of stems){
   const gap=Math.sqrt(ray.distanceSqToSegment(p.fromArray(stem.a),q.fromArray(stem.b),hit))-stem.r;
   // A wide blade whose centre is behind the animal can still cover it.
   // Allow the view cone to widen toward the legs and fins at the target.
   const depth=hit.distanceTo(ray.origin);
   if(depth-stem.r<distance){
    cost+=Math.max(0,.56*Math.min(1,depth/distance)-gap/size);
    if(cost>=penalty)break;
   }
  }
  if(cost<penalty){best=position;penalty=cost;}
  if(!cost)return {subject,sample:true,target,position:best,penalty};
 }
 return {subject,sample:true,target,position:best,penalty};
}

export function findSwimmer(records,id,origin,ctx,stage){
 let best,score=-Infinity;
 for(const rec of records)for(const a of rec.raftAnimals??[]){
  if(a.speciesId!==id||!a.alive||a.carried||stage&&a.stage!==stage)continue;
  const distance=Math.hypot(a.x-origin.x,a.z-origin.z);
  const nursery=stage==='juvenile'&&!a.file?.settled;
  const value=(nursery?2:0)+10*Math.min(.088,a.level-a.y)+12*Math.max(a.width,a.len)+a.tint*.19+
   .12*(a.motor.load||0)-.003*distance;
  if(value<=score)continue;
  const view=raftPortrait(a,ctx);
  const clear=value-.55*view.penalty;
  if(clear>score){best=view;score=clear;}
 }
 return best;
}
