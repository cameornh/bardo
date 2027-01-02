import {enterGround} from './animal-earthwork.js';
import {axialBody,stepAxial} from './axial-motion.js';
import {crawl,fitSpine,links,rememberSpine,sampleSpine,spineLength,spinePose} from './serpentine.js';
import {spinePoint} from './wildlife-anatomy.js';
import {withinStrike} from './shelter-traits.js';
import {drawBeachMouse,mouseLandmarks} from './beach-mouse.js';
import {stepStride,sampleStride,mouseFrame} from './ground-stride.js';
import {notice,obscured} from './animal-attention.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,power,observeDanger,respondToCue} from './wildlife-defence.js';
import {localStock,reserve} from './coastal-food.js';
import {racerunnerExposed} from './coastal-dune-hunters.js';
import {coachwhipReady,duneActivity,duneExposure,duneMeal,mouseCricketReady,mouseHunt,spiderReady,flowerHeights,huntingHeight,pursuitCost} from './coastal-dunes.js';
import {plantWindow,growthOnDay} from './coastal-phenology.js';
import {SPECIES_BY_ID} from './coastal-flora.js';
import {REED_TILE} from './wetland.js';

const profiles={
 bees:['Leafcutter bee','Megachile sp.',5,.32,.013],
 mice:['Choctawhatchee beach mouse','Peromyscus polionotus allophrys',5,.24,.09],
 spiders:['Dune wolf spider','Arctosa sp.',5,.08,.027],
 snakes:['Eastern coachwhip','Masticophis flagellum',1,.38,1.1]
};
// A new nectar site draws on the existing regional pioneer allowance.
const heights={...flowerHeights,'beach-bean':.14,'beach-croton':.85,'seaside-spurge':.55,'beach-evening-primrose':.46,blanketflower:1.12,'coastal-groundcherry':.15,'seaside-goldenrod':2.7,'gopher-apple':1.2,'dune-blueberry':1.62,'woody-goldenrod':2.78,frostweed:4.32,'coastalplain-honeycombhead':2.79};
// Retain only low, dense plant bases within a mouse's usual run. The
// entrance sits just outside the roots. No additional tile generation.
function mouseRefuge(a,plants,sites,land){
 let root=null,best=12**2;
 for(const p of plants){
  const d=(p.x-a.x)**2+(p.z-a.z)**2;
  if(d>=best||sites.some(b=>b!==a&&b.kind==='mice'&&(p.x-b.homeX)**2+(p.z-b.homeZ)**2<4))continue;
  root=p;best=d;
 }
 if(root){
  const angle=a.phase,r=root.radius+.06;
  const x=root.x+r*Math.cos(angle),z=root.z+r*Math.sin(angle);
  const bed=land.height(x,z),env=land.environment(x,z,bed);
  if(bed>(land.climate?.seaLevelOffset??0)+.28&&env.moisture<=.62&&env.salinity<=.46){
   a.homeX=a.x=x;a.homeZ=a.z=z;a.bed=a.y=bed;
  }
 }
 a.burrow={x:a.homeX,z:a.homeZ};
 a.cover=plants.filter(p=>(p.x-a.x)**2+(p.z-a.z)**2<3.5**2);
}

export function seedDuneSites(land,atShore,mid,rng,plantSites){
 if(!land.environment)return [];
 const sites=[],flowers=[],plants=[];
 // Sample two deterministic vegetation tiles independently of rendered LOD.
 for(const offset of [-12,12]){
  const [x,z]=atShore(land,22+rng()*16,mid+offset);
  const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE);
  for(const c of plantSites?.(i,j,land)??land.crowns?.(i,j)??[]){
   const spec=SPECIES_BY_ID.get(c.speciesId);
   if(spec&&spec.guild!=='wetland'&&c.y>(land.climate?.seaLevelOffset??0)+.28){
    const radius=Math.min(.32,.32*spec.minClearance*c.size)*(.55+.45*c.vitality);
    plants.push({x:c.x,z:c.z,radius});
   }
   if(heights[c.speciesId])flowers.push({x:c.x,z:c.z,height:c.size*heights[c.speciesId],window:plantWindow(c.speciesId,'bloom-')});
  }
 }
 for(const [kind,[commonName,scientific,count,,size]] of Object.entries(profiles)){
  for(let i=0;i<count;i++){
   const flower=flowers[Math.floor(rng()*flowers.length)];
   // Hunt along rodent runs and at low blossoms rather than random open sand.
   const near=kind==='snakes'?sites.find(v=>v.kind==='mice'&&v.rank<.7):
    kind==='spiders'?sites.find(v=>v.kind==='bees'&&v.flowers[v.index].height<huntingHeight):null;
   const offset=kind==='snakes'?1.6:.19;
   const [x,z]=near&&i===0?[near.x+offset,near.z]:kind==='bees'&&flower?[flower.x+.25*Math.cos(i*2.4),flower.z+.25*Math.sin(i*2.4)]:atShore(land,17+31*rng(),mid+47*(rng()-.5));
   const bed=land.height(x,z),e=land.environment(x,z,bed);
   if(bed<(land.climate?.seaLevelOffset??0)+.28||e.moisture>.62||e.salinity>.46)continue;
   if(kind==='bees'&&!flower)continue;
   sites.push({kind,commonName,scientific,size,x,z,homeX:x,homeZ:z,bed,y:bed,
    flowers:kind==='bees'?flowers:null,index:flowers.indexOf(flower),phase:rng()*6.28,
    yaw:rng()*6.28,rank:rng(),rest:0,visits:0,vacantUntil:0,present:false});
   if(kind==='mice')mouseRefuge(sites.at(-1),plants,sites,land);
  }
 }
 return sites;
}

// Short ground-level sight lines only. A dune crest or flooded run cuts
// off pursuit even in an otherwise open sector.
function clearRun(a,b,d,land,seaLevel){
 const start=a.bed??a.bedY,end=b.bed??b.bedY;
 if(Math.abs(start-end)>d+.04)return false;
 const n=Math.max(2,Math.ceil(d/.25));
 for(let i=1;i<n;i++){
  const t=i/n,bed=land.height(a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
  if(bed<=seaLevel+.08||bed>start+t*(end-start)+.04)return false;
 }
 return true;
}

function canSpot(mouse,snake,d,land,seaLevel,exposure){
 if(!clearRun(mouse,snake,d,land,seaLevel))return false;
 if(d<=.12||!mouse.cover?.length)return true;
 const dx=(snake.x-mouse.x)/d,dz=(snake.z-mouse.z)/d;
 for(const p of mouse.cover){
  const x=p.x-mouse.x,z=p.z-mouse.z,t=Math.max(0,Math.min(d,x*dx+z*dz));
  if((x-t*dx)**2+(z-t*dz)**2<p.radius**2*(1-exposure))return false;
 }
 return true;
}

function accessible(a,land,seaLevel){
 const b=a.burrow;
 if(!b)return false;
 const d=Math.hypot(b.x-a.x,b.z-a.z);
 if(d>4)return false;
 const bed=land.height(b.x,b.z);
 if(bed<=seaLevel+.08)return false;
 for(let i=1;i<Math.ceil(d/.2);i++){
  const t=i*.2/d;
  if(land.height(a.x+t*(b.x-a.x),a.z+t*(b.z-a.z))<=seaLevel+.08)return false;
 }
 return true;
}

// Vision originates at the posed head. Never refresh a memory from
// the position of an animal that is now behind a ridge or wall.
function canSee(land,eye,b){
 const y=b.y+(b.kind==='sand-field-cricket'?.005:0);
 if(obscured(land,eye,b.x,y,b.z))return false;
 const n=Math.ceil(Math.hypot(b.x-eye.x,b.z-eye.z)/.065);
 for(let i=1;i<n;i++){
  const f=i/n;
  if(land.height(eye.x+(b.x-eye.x)*f,eye.z+(b.z-eye.z)*f)>eye.y+(y-eye.y)*f+.001)return false;
 }
 return true;
}

function restStride(a,dt,ctx){
 const reach=a.state?.startsWith('eating')?mouseLandmarks(a).nose:null;
 stepStride(a,dt,ctx,{heading:a.yaw,speed:0,reach});
}

function snout(a){
 const k=spineLength(a)/1.1,c=Math.cos(a.yaw)*k,s=Math.sin(a.yaw)*k;
 return {eye:{x:a.x+.026*c,y:a.y+.026*k,z:a.z+.026*s},
  nose:{x:a.x+.048*c,y:a.y+.019*k,z:a.z+.048*s}};
}

export function stepDuneSites(sites,dt,ctx,crickets=[]){
 const {land,ecology:eco,seaLevel,foodSector:key,stimuli,bioHours}=ctx;
 if(!eco?.dunes)return;
 const {solarHour:hour=12,airTemperature:temp=23,dayOfYear:day=155}=land.climate??{};
 const sun=hour>=6&&hour<19,activity=duneActivity(hour,temp);
 const exposure=activity.overlap||ctx.runners?.length?duneExposure(eco.succession.patches[key]??eco.succession.background,
  localStock(eco,'duneFloraVigor',key)):1;
 for(const a of sites){
  const bee=a.kind==='bees',mouse=a.kind==='mice',snake=a.kind==='snakes';
  if(snake&&ctx.drivenSpines&&a.carried){
   const speed=.5*(a.spine?.body?.pin?.drive??1);
   stepAxial(a,dt,ctx,{heading:Math.atan2(a.escapeZ??0,a.escapeX??1),speed});
  }else if(snake&&ctx.habitatTravel&&a.carried)fitSpine(a);
  if(mouse&&ctx.habitatTravel&&a.carried)stepStride(a,dt,ctx,{heading:a.yaw,speed:0});
  if(a.carried)continue;
  if(a.handMemory&&dt>0)watchHandler(a,stimuli,seaLevel);
  if(a.releaseAlarm){
   advanceAlarm(a,dt);
   if(bioHours>=a.vacantUntil)continue;
  }
  else if(a.stamina<1)exert(a,0,dt);
  const active=bee?sun&&temp>12&&ctx.windSpeed<12:mouse?activity.mice>0:snake?activity.snakes>0:true;
  a.present=active&&bioHours>=a.vacantUntil&&a.rank<localStock(eco,'dune.'+a.kind,key)*1.5&&a.bed>seaLevel;
 }
 const sector=ctx.sectors?.get(key);
 const open=(a,step)=>!sector?.earth||enterGround(a,sector,land,step,.26*a.size)>=.26*a.size;
 // Resolve hidden residents before a predator can acquire a target.
 for(const a of sites)if(!a.carried&&a.kind==='mice'&&a.hidden>0){
  if(!accessible(a,land,seaLevel)||!open(a,0)){
   a.hidden=0;a.retreat=0;a.state='displaced';
   a.bed=a.y=land.height(a.x,a.z);
   if(a.bed<=seaLevel)a.present=false;
   continue;
  }
  const player=stimuli?.player;
  const danger=(player&&Math.hypot(player.x-a.x,player.y-a.y,player.z-a.z)<3)||
   sites.some(b=>b.present&&b.kind==='snakes'&&Math.hypot(b.x-a.x,b.z-a.z)<1.2);
  a.hidden=danger?2:Math.max(0,a.hidden-dt);
  if(a.hidden>0)a.present=false;
  else a.state='emerging';
 }
 for(const a of sites){
  if(!a.present||a.carried)continue;
  const bee=a.kind==='bees',mouse=a.kind==='mice',snake=a.kind==='snakes';
  const player=stimuli?.player;
  let threat=player&&Math.hypot(player.x-a.x,player.y-a.y,player.z-a.z)<(mouse||snake?3:.55)?player:null;
  const walking=mouse&&ctx.habitatTravel;
  const axial=snake&&ctx.drivenSpines;
  if(axial)axialBody(a,land);
  const eyes=walking?mouseLandmarks(a):axial?snout(a):null;
  if(eyes&&threat&&!canSee(land,eyes.eye,threat))threat=null;
  if(mouse&&!threat&&activity.overlap)for(const b of sites){
   if(!b.present||b.kind!=='snakes')continue;
   const d=Math.hypot(a.x-b.x,a.z-b.z);
   if(d<1.2&&canSpot(a,b,d,land,seaLevel,exposure)&&(!walking||canSee(land,eyes.eye,b))){threat=b;break;}
  }
  if(ctx.habitatTravel&&threat&&dt>0&&!a.hidden){
   const distance=Math.hypot(a.x-threat.x,a.z-threat.z);
   const reach=threat===player?(mouse||snake?3:.55):1.2;
   const kind=threat===player?'player':'predator';
   const seen=observeDanger(a,kind,threat.id,threat,1-distance/reach,ctx.time);
   respondToCue(a,seen,ctx.time,.35);
  }
  if(a.releaseAlarm)threat={x:a.x-a.escapeX,z:a.z-a.escapeZ};
  else if(a.escapeTime>0){
   a.escapeTime=Math.max(0,a.escapeTime-dt);
   threat={x:a.x-a.escapeX,z:a.z-a.escapeZ};
  }
  if(mouse&&a.burrow&&dt>0){
   if(threat)a.retreat=4;
   else if(a.retreat>0)a.retreat=Math.max(0,a.retreat-dt);
  }
  // Avoid a direct dash through the pursuer. Keep heading home for a
  // few seconds after losing sight of it behind vegetation.
  const returning=a.retreat>0&&a.refuge?.gap==null&&!a.coverRun&&accessible(a,land,seaLevel)&&(!threat||
   (a.burrow.x-a.x)*(threat.x-a.x)+(a.burrow.z-a.z)*(threat.z-a.z)<=.35*((threat.x-a.x)**2+(threat.z-a.z)**2));
  if(returning)a.coverGoal=null;
  if(returning&&dt>0&&Math.hypot(a.burrow.x-a.x,a.burrow.z-a.z)<.05&&open(a,dt)){
   a.x=a.burrow.x;a.z=a.burrow.z;a.y=a.bed=land.height(a.x,a.z);
   if(sector?.earth)a.y-=enterGround(a,sector,land,0,0);
   if(walking)delete a.stride;
   a.retreat=0;a.hidden=2;a.rest=0;a.present=false;a.state='sheltering';
   continue;
  }
  const flee=!!threat||returning;
  const reach=bee?.38:mouse?1.9:snake?4:.32;
  if(snake&&ctx.habitatTravel&&!axial){
   fitSpine(a);
   if(dt>0)rememberSpine(a);
  }
  const drive=eyes&&ctx.shelters?{heading:a.yaw,speed:0,tolerance:axial?.05*spineLength(a):mouseFrame.stride*.5}:null;
  if(!returning&&ctx.shelters?.step(a,dt,ctx.time,flee,false,drive)){
   if(axial)stepAxial(a,dt,ctx,drive);
   else if(drive)stepStride(a,dt,ctx,drive);
   else if(snake&&ctx.habitatTravel)fitSpine(a);
   continue;
  }
  if(a.rest>0&&!flee){
   a.rest-=dt;
   if(axial)stepAxial(a,dt,ctx);
   if(walking)restStride(a,dt,ctx);
   continue;
  }
  if(bee&&!a.releaseAlarm){
   for(let i=0;i<a.flowers.length;i++){
    const f=a.flowers[a.index];
    if(growthOnDay(f.window,day,f.x,f.z,hour)>.05)break;
    a.index=(a.index+1)%a.flowers.length;
   }
   const f=a.flowers[a.index];
   if(!growthOnDay(f.window,day,f.x,f.z,hour)){a.present=false;continue;}
   a.homeX=f.x;a.homeZ=f.z;
   if(a.height===undefined)a.y=a.bed+f.height+.012;
   a.height=f.height;
  }
  if(flee)a.rest=0;
  // A fed snake still travels and can startle mice. Gate acquisition
  // before the chase, never undo a successful strike.
  const spider=a.kind==='spiders';
  const prey=snake&&coachwhipReady(eco,key)?'mice':spider&&spiderReady(eco,key,'spiders')?'bees':null;
  let target=null,best=reach;
  if(prey)for(const b of sites){
   if(!b.present||b.carried||b.kind!==prey||b.y-b.bed>huntingHeight)continue;
   const d=Math.hypot(a.x-b.x,a.z-b.z);
   if(d>=best||snake&&(d>=reach*(b.cover?.length?1:exposure)||!canSpot(b,a,d,land,seaLevel,exposure)||axial&&!canSee(land,eyes.eye,b)))continue;
   if(b.refuge?.gap!=null&&!ctx.shelters?.canReach(a,b))continue;
   best=d;target=b;
  }
  // The regional prey withdrawal uses the same patch as the actual
  // encounter. No second credit is due when the dead agent is pruned.
  if(snake&&prey&&ctx.runners?.length&&eco.origins&&eco.foodAt('racerunners',key)>reserve('racerunners')){
   for(const b of ctx.runners){
    if(!b.emerged||b.alive===false||b.carried||b.isPlaced||b.foodSector!==key||
       b.state==='sheltered'||b.state==='wind-sheltering'||b.refuge?.gap!=null||
       b.bedY<=seaLevel+.08||b.y-b.bedY>huntingHeight||!racerunnerExposed(eco,temp,b))continue;
    const d=Math.hypot(a.x-b.x,a.z-b.z);
    if(d>=reach*exposure||!clearRun(a,b,d,land,seaLevel)||!canSee(land,eyes?.eye??a,b))continue;
    if(dt>0&&d<1.2&&canSee(land,b,eyes?.eye??a)){
     const seen=observeDanger(b,'predator',a.id,eyes?.eye??a,1-d/1.2,ctx.time);
     respondToCue(b,seen,ctx.time,.35);
    }
    // Reach limits detection, not the price of pursuing the only prey.
    const cost=pursuitCost(d,true);
    if(!target||cost<best){best=cost;target=b;}
   }
  }
  const hunt=mouse && mouseCricketReady(eco,key) && (a.rank+.618*a.visits)%1<mouseHunt(day,temp,
   localStock(eco,'dune.seeds',key),localStock(eco,'sand-field-cricket.adults',key));
  if(hunt||(spider&&spiderReady(eco,key,'cricket')))for(const b of crickets){
   if(b.kind!=='sand-field-cricket'||!b.present||!b.adult||b.carried||b.hop||b.sheltered||b.bed<=seaLevel||b.y-b.bed>.025)continue;
   const d=Math.hypot(a.x-b.x,a.z-b.z);
   if(d>=best||d<=.022&&Math.abs(a.y-b.y)>.04||!clearRun(a,b,d,land,seaLevel)||
      walking&&!canSee(land,eyes.eye,b))continue;
   if(b.refuge?.gap!=null&&!ctx.shelters?.canReach(a,b))continue;
   best=d;target=b;
  }
  const theta=a.rank*19+2.4*a.visits;
  if(eyes&&target&&!flee)notice(a,target.id??target.kind,'prey',target.x,target.y,target.z,.81,ctx.time,.85);
  const memory=eyes&&!target&&a.attention?.kind==='prey'&&a.attention.until>ctx.time?a.attention:null;
  const aim=target??memory;
  const dx=returning?a.burrow.x-a.x:flee?a.x-threat.x:aim?aim.x-a.x:a.homeX-a.x+(bee?0:Math.cos(theta)*reach);
  const dz=returning?a.burrow.z-a.z:flee?a.z-threat.z:aim?aim.z-a.z:a.homeZ-a.z+(bee?0:Math.sin(theta)*reach);
  const dist=Math.hypot(dx,dz),speed=profiles[a.kind][3]*(flee?3*power(a):target?3:1);
  const contact=eyes&&target?Math.hypot(eyes.nose.x-target.x,eyes.nose.y-target.y,eyes.nose.z-target.z)<(axial?.044:.014)&&
   !obscured(land,eyes.nose,target.x,target.y,target.z):dist<(snake?.12:.022);
  if(dt>0&&!flee&&!memory&&(!eyes||contact)&&withinStrike(a,target,ctx,contact)){
   a.state='resting';
   if(target||bee||mouse){
    const lizard=target?.guild==='racerunners';
    const kind=lizard?'lizard':target?.kind==='sand-field-cricket'?(mouse?'mouseCricket':'cricket'):a.kind;
    const eaten=duneMeal(eco,key,kind,day,temp,hour);
    if(eaten){
     a.state=bee?'pollinating':mouse?(target?'eating cricket':'eating seeds'):'feeding';
     if(lizard){target.alive=false;target.visibility=0;target.deathCause='predation';}
     else if(target){target.present=false;target.vacantUntil=bioHours+6;}
    }
   }
   if(walking)restStride(a,dt,ctx);
   if(axial)stepAxial(a,dt,ctx);
   a.visits++;a.rest=1.6+3*a.rank;
   if(bee)a.index=(a.index+1)%a.flowers.length;
   continue;
  }
  a.state=flee?'escaping':target?'stalking':bee?'visiting flowers':'searching';
  const step=Math.min(dt*speed,dist),angle=Math.atan2(dz,dx);
  if(axial){
   // A wet run changes the next search bearing, never the solved pose.
   const shore=land.height(a.x+.19*Math.cos(angle),a.z+.19*Math.sin(angle))<=seaLevel+.08;
   if(shore&&!flee)a.visits++;
   stepAxial(a,dt,ctx,{speed:Math.min(speed,dist*10),heading:shore?angle+Math.PI:angle});
   continue;
  }
  if(snake&&ctx.habitatTravel){crawl(a,step,angle,land,seaLevel+.08);continue;}
  if(walking){
   const remaining=dist-(aim&&!flee?.041:0);
   stepStride(a,dt,ctx,{heading:angle,speed:Math.max(-.10,Math.min(speed,remaining*9)),escaping:flee});
   continue;
  }
  a.yaw+=Math.atan2(Math.sin(angle-a.yaw),Math.cos(angle-a.yaw))*Math.min(1,dt*12);
  const x=a.x+step*Math.cos(a.yaw),z=a.z+step*Math.sin(a.yaw),bed=land.height(x,z);
  if(bed<=seaLevel+.08){a.visits++;if(bee)a.index=(a.index+1)%a.flowers.length;continue;}
  a.x=x;a.z=z;a.bed=bed;a.phase+=step*(snake?9:mouse?68:130);
  const goal=bed+(bee?(a.height??.14)+.012+.07*Math.min(1,dist*3)*(1+.38*Math.sin(a.phase)):0);
  a.y=bee?Math.max(bed+.01,a.y+(goal-a.y)*Math.min(1,dt*8)):bed;
 }
}

export function drawDunes(sites,camera,limit,out,land,oval,span,record,mouseTime=null,focalPixels=0,outside=null,poseLag=0,bed=land?.land){
 for(const resident of sites){
  if(outside?.(resident)||!resident.present)continue;
  const a=resident.spine?sampleSpine(resident,poseLag):resident;
  const d=camera?Math.hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  const range=Math.min(limit,Math.max(3,Math.min(32,a.size*170)));
  if(d>=range)continue;
  const first=out.length,c=Math.cos(a.yaw),s=Math.sin(a.yaw),alpha=Math.min(1,5*(1-d/range));
  // Apply the display mesh's interpolation residual only at grounded
  // points. A suspended loop keeps its actual solved elevation.
  const offset=a.spine?.elevations&&bed&&land!==bed?(x,y,z)=>{
   const floor=bed.height(x,z);
   return Math.abs(y-floor)<.012?land.height(x,z)-floor:0;
  }:null;
  const base=offset?a.y+offset(a.x,a.y,a.z):a.spine?.elevations||a.carried||a.refuge?.gap!=null||a.coverGoal?a.y:(land?.height(a.x,a.z)??a.bed)+(a.y-a.bed);
  const point=(x,y,z)=>[a.x+c*x-s*z,base+y,a.z+s*x+c*z];
  const body=(x,y,z,l,h,w,col,opacity=1)=>oval(out,...point(x,y,z),l*c,0,l*s,-s*w,0,c*w,h/w,...col,alpha*opacity,0,0);
  const line=(p,q,r,col)=>span(out,...point(...p),...point(...q),r,...col,alpha,0,0);
  const dark=[.045,.031,.021],tan=[.55,.36,.19],cream=[.89,.78,.6],pink=[.68,.39,.3];
  if(a.kind==='snakes'){
   let prev;
   const scale=a.spine?spineLength(a)/1.1:1;
   for(let i=0;i<=links;i++){
    const t=i/links,p=a.spine?spinePose(a,i,land):point(...spinePoint(a,t,a.size));
    const r=a.spine?p.pop():.018*(1-.91*t*t);
    if(offset)p[1]+=offset(p[0],p[1]-r,p[2]);
    if(!a.spine){
     const ground=land?.height(p[0],p[2])??a.bed;
     p[1]=r+(a.carried?Math.max(ground,a.y-.32*t*t):ground);
    }
    if(i){
     const [dx,dy,dz]=p.map((n,j)=>(n-prev[j])*.42);
     span(out,prev[0]-dx,prev[1]-dy,prev[2]-dz,p[0]+dx,p[1]+dy,p[2]+dz,r,.06+.5*t,.046+.31*t,.033+.15*t,alpha,0,0);
    }
    prev=p;
   }
   body(.014*scale,.019*scale,0,.034*scale,.017*scale,.021*scale,dark);
   for(const k of [-1,1])body(.026*scale,.026*scale,k*.016*scale,.004*scale,.004*scale,.004*scale,tan);
  }else if(a.kind==='mice'&&mouseTime!==null){
   const pixels=a.size*(focalPixels||600)/Math.max(.02,d);
   const pose=sampleStride(a,poseLag);
   drawBeachMouse(pose,pose.stride?pose.y:base,land,mouseTime,pixels,alpha,out,oval);
   // Preserve the pose in simulation space. Move the whole silhouette
   // by the displayed triangle offset, just like grounded shorebirds.
   if(pose.stride&&bed&&land!==bed&&!pose.carried&&!pose.refuge&&!pose.coverGoal){
    const dy=land.height(pose.x,pose.z)-bed.height(pose.x,pose.z);
    for(let i=first;i<out.length;i++)out[i].cy+=dy;
   }
  }else if(a.kind==='mice'){
   body(-.009,.025,0,.045,.025,.024,tan);
   body(.004,.017,0,.038,.016,.0245,cream);
   body(.033,.034,0,.025,.019,.018,tan);
   body(.052,.029,0,.013,.009,.011,cream);
   body(.064,.031,0,.003,.003,.004,dark);
   for(const k of [-1,1]){
    body(.022,.05,k*.013,.009,.012,.006,pink);
    body(.044,.04,k*.014,.004,.004,.004,dark);
    for(const x of [-.03,.026])body(x+k*.007*Math.sin(a.phase+x*55),.005,k*.014,.013,.005,.005,pink);
   }
   line([-.04,.023,0],[-.078,.009,.013],.003,pink);
   line([-.078,.009,.013],[-.12,.004,.009*Math.sin(a.phase)],.002,pink);
  }else if(a.kind==='bees'){
   body(-.002,0,0,.005,.0026,.0025,dark);
   body(.002,0,0,.003,.003,.003,tan);
   body(.0055,0,0,.002,.002,.002,dark);
   for(const k of [-1,1]){
    body(.006,.0004,k*.0015,.001,.0013,.0007,[.015,.014,.012]);
    for(let i=-1;i<=1;i++)line([.001+i*.0015,0,0],[.001+i*.003,-.003,k*.003],.00028,dark);
    line([.006,.001,k*.001],[.008,.003,k*.002],.00019,dark);
   }
   for(const k of [-1,1])body(-.001,.0025+.001*Math.sin(a.phase),k*.0036,.005,.00055,.0023,[.72,.81,.83],.55);
   for(const x of [-.005,-.003])body(x,0,0,.00055,.0026,.0025,cream);
  }else{
   body(-.004,.005,0,.007,.0045,.005,tan);
   body(.005,.005,0,.005,.004,.004,cream);
   body(-.004,.009,0,.005,.0008,.0015,dark);
   // Enlarged posterior median pair and smaller outward-facing lateral eyes.
   for(const k of [-1,1]){
    const median=body(.009,.007,k*.00165,.001,.001,.001,[.010,.022,.015]);
    const lateral=body(.006,.0074,k*.003,.00063,.00063,.00063,[.010,.022,.015]);
    if(median)median.retroreflection=.68;
    if(lateral)lateral.retroreflection=.36;
   }
   for(const k of [-1,1])for(let i=0;i<4;i++){
    const x=(i-1.5)*.004,knee=[x*1.65,.008,k*.009];
    line([x,.005,0],knee,.0011,tan);
    line(knee,[x*2.4+.002*Math.sin(a.phase+i*3)*k,.0005,k*.014],.00075,dark);
   }
  }
  record?.(resident,first,out.length);
  for(let i=first;i<out.length;i++)out[i].bedAligned=true;
 }
}
