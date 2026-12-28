import {Ray,Vector3} from 'three';
import {randomSequence} from './family.js';
import {frondScreen,frondStems,visitRafts} from './shore-sources.js';
import {FAUNA_SECTOR_M as span} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {floatingCover,gripPoint,parcelVelocity} from './raft-habitat.js';
import {startMotor,stepSwimmer,plantFeet,wavePose} from './raft-motion.js';
import {incomingNutrition,requestMeal,settleMeals,departure} from './raft-feeding.js';

export const raftSpecies=[
 {id:'planehead-filefish',name:'Juvenile planehead filefish',scientific:'Stephanolepis hispida',
  min:.046,max:.074,width:.155,height:.465,pace:2.45},
 {id:'sargassum-crab',name:'Sargassum swimming crab',scientific:'Portunus sayi',
  min:.014,max:.023,length:.58,height:.32,pace:4.2,paddles:true}
];
// The coast axes are stored to six decimal places. Invert their scale
// when reconstructing a world position to avoid drift on repeat visits.
const axisSquared=ALONG_DIR_X**2+ALONG_DIR_Z**2;
const along=a=>(ALONG_DIR_X*a.x+ALONG_DIR_Z*a.z)/axisSquared;
const index=a=>Math.floor(along(a)/span);
const {cos,sin}=Math;

// Open Gulf nursery. Each marked volume of incoming water has an
// independent chance of carrying a juvenile. Weight the possible sites
// by intercepted frond area. An empty volume has nothing to recruit from.
const edge=88,strip=8;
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
  stage:'juvenile',alive:true,emerged:true,visibility:1,paddles:!!species.paddles,yaw,
  state:'sheltering',sizeScale:1};
}

function enterWater(a,ctx){
 const wet=a.y<=a.level&&a.bedY<a.level;
 const flow=wet?parcelVelocity(a,ctx,a.level):{x:0,y:0,z:0};
 a.vx=flow.x;a.vy=flow.y;a.vz=flow.z;
 startMotor(a);
}

function immigrant(species,random,id,p,ctx){
 const yaw=6.28*random(),phase=6.28*random(),paddles=!!species.paddles;
 const size=species.min+random()*(species.max-species.min);
 const len=size*(species.length??1),width=size*(species.width??1),height=size*species.height;
 const a=body(species,{id,len,width,height,phase,pace:size*species.pace,
  stamina:.86+.14*random(),tint:random()},yaw);
 // Conditional on an established visitor, sample a reachable station
 // on a twig or below the blade canopy, including its immersion.
 if(paddles){
  const stems=p.stems??=frondStems(p,ctx.sea);
  const toe=gripPoint(p,Math.floor(stems.length*random()),random(),ctx.sea);
  a.x=toe.x;a.z=toe.z;a.y=toe.y+.31*width;
 }else{
  const r=p.r*(.46+.25*cos(.73*ctx.time+phase)),b=phase+.64*ctx.time;
  a.x=p.x+r*cos(b);a.z=p.z+r*sin(b);a.y=p.y-p.h-len*(1.35+.53*sin(b));
 }
 a.level=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel;
 a.bedY=ctx.land.height(a.x,a.z);
 if(a.level-a.bedY<height*2)return;
 a.y=Math.max(a.bedY+height*.5,Math.min(a.level-height*.44,a.y));
 enterWater(a,ctx);
 incomingNutrition(a,ctx.ecology);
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
     const a=immigrant(sp,random,id,p,ctx);
     if(a)rec.raftAnimals.push(a);
    }
   }
  }
 }
 rec.crossing=front;
}

// Active checkpoints preserve the whole rig. Away from the local solver
// keep identities and positions in the moving water parcel, with no stale
// footholds. A confined or beached visitor stays in its own pocket.
export function rememberSwimmers(rec,land,ecology,away){
 const {raftAnimals,crossing}=rec,r=ecology?.origins?.rafts;
 if(!away||!r)return {raftAnimals,crossing};
 const saved={crossing,raftCensus:[]};
 for(const a of raftAnimals){
  const {id,speciesId,phase,len,width,height,pace,stamina,tint,handMemory}=a;
  const row={id,speciesId,phase,len,width,height,pace,stamina,tint,handMemory};
  if(a.nutrition)row.nutrition={...a.nutrition};
  if(a.confined||a.level==null||a.y>a.level+a.height||a.level<=a.bedY+a.height){
   row.pocket=[a.x,a.y,a.z];
   row.confined=a.confined;
   if(a.confined)saved.confined=true;
  }else{
   row.u=along(a)-r.along;
   row.v=land.shoreDistance(a.x,a.z)-r.inland;
   row.depth=a.level-a.y;
  }
  saved.raftCensus.push(row);
 }
 return saved;
}

// The bulk current moves even when no local joint poses are being solved.
// Close each passage on the drift clock. Copy on departure so a restored
// sector never edits the checkpoint it was read from.
const crossed=(row,r)=>!row.pocket&&row.v+r.inland>=-2;
export function driftCensus(archive,eco){
 const r=eco?.origins?.rafts;
 if(!r)return;
 for(const [key,saved] of archive){
  const list=saved.raftCensus;
  if(!list?.some(row=>crossed(row,r)))continue;
  const keep=[];
  for(const row of list){
   if(crossed(row,r))departure(row,eco);
   else keep.push(row);
  }
  archive.set(key,{...saved,raftCensus:keep});
 }
}

export function openRaftHabitat(rec,ctx,saved){
 const r=ctx.ecology?.origins?.rafts;
 if(!r?.field)return;
 rec.raftAnimals=structuredClone(saved?.raftAnimals??[]);
 rec.crossing=saved?.crossing;
 for(const row of saved?.raftCensus??[]){
  if(crossed(row,r)){departure(row,ctx.ecology);continue;}
  const {pocket,u,v,depth,...traits}=row;
  const species=raftSpecies.find(sp=>sp.id===row.speciesId);
  const a=body(species,structuredClone(traits),ctx.time+row.phase);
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
 for(const a of rec.raftAnimals)incomingNutrition(a,ctx.ecology);
 replenish(rec,ctx);
}

export function rehomeSwimmers(sim){
 for(const rec of sim.sectorRecords.values()){
  const group=rec.raftAnimals;
  if(!group)continue;
  for(let i=group.length-1;i>=0;i--){
   const a=group[i];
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
 for(let i=list.length-1;i>=0;i--){
  const a=list[i];
  a.foodSector='gulf:'+index(a);
  const site=stepSwimmer(a,dt,ctx);
  // The coastal survey ends at both open Gulf boundaries. A carried
  // or stranded animal remains a physical body outside the water.
  const d=ctx.land.shoreDistance(a.x,a.z);
  if(!a.carried&&!a.confined&&!a.releaseAlarm&&
     (d>=-2||d< -edge-strip)&&a.level>a.bedY+a.height&&a.y<=a.level){
   departure(a,ctx.ecology);
   a.alive=false;
   list.splice(i,1);
   continue;
  }
  a.foodSector='gulf:'+index(a);
  if(dt>0)requestMeal(meals,a,site,ctx);
 }
 if(!batch)settleMeals(meals,ctx.ecology);
}

// Start below the surface. Prefer a clear view of a wide shell or a
// broad flank, leaving the animal and the frond exactly where they are.
function raftPortrait(subject,ctx){
 const a=wavePose(subject,ctx?.sea);
 const d=a.paddles?Math.max(.054,3.26*a.width):2.12*a.len;
 const rise=a.paddles?Math.min(1.22*d,a.level-a.y-.012):-.38*d;
 const target=[a.x,a.y,a.z];
 const sites=ctx&&floatingCover(a,ctx,1,a.height)?.sites;
 const stems=sites?.flatMap(p=>frondScreen(p,ctx.sea))??[];
 const ray=new Ray(),p=new Vector3(),q=new Vector3(),hit=new Vector3();
 const size=Math.max(a.width,a.len);
 const angles=a.paddles?[.46,-.46,1,-1,1.6,-1.6,2.4,-2.4]:[1.32,-1.32,1.82,-1.82];
 let best,penalty=Infinity;
 for(const dy of a.paddles?[rise,Math.min(.4*d,rise),-.33*d]:[rise,Math.min(.08*d,a.level-a.y-.012)])for(const theta of angles){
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

export function findSwimmer(records,id,origin,ctx){
 let best,score=-Infinity;
 for(const rec of records)for(const a of rec.raftAnimals??[]){
  if(a.speciesId!==id||!a.alive||a.carried)continue;
  const distance=Math.hypot(a.x-origin.x,a.z-origin.z);
  const value=10*Math.min(.088,a.level-a.y)+12*Math.max(a.width,a.len)+a.tint*.19+
   .12*(a.motor.load||0)-.003*distance;
  if(value<=score)continue;
  const view=raftPortrait(a,ctx);
  const clear=value-.55*view.penalty;
  if(clear>score){best=view;score=clear;}
 }
 return best;
}
