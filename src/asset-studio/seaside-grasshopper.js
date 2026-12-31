import {stepStride} from './ground-stride.js';
import {hopperFrame} from './hopper-frame.js';
import {drawBirdHopper,birdHopperPose} from './bird-hopper-form.js';
import {beatWings} from './dune-flight.js';
import {plantWindow,growthOnDay} from './coastal-phenology.js';
import {grazingFraction,seaside,birdHopper} from './coastal-insects.js';
import {localStock} from './coastal-food.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,observeDanger,respondToCue,power} from './wildlife-defence.js';
import {notice} from './animal-attention.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {backshoreExtension} from './coastal-morphology.js';
import {SPECIES_BY_ID,speciesSuitability} from './coastal-flora.js';
import {nearestRoot} from './plant-sight.js';

const {sin,cos,atan2,hypot,PI}=Math;
const grasses=new Set(['sea-oats','bitter-panic','gulf-bluestem']);
const grazed=new Set([...grasses,'dune-sandspur','sand-cordgrass']);
const mixed=new Set([...grazed,'blanketflower','dune-sunflower','beach-bean','beach-evening-primrose','seaside-spurge','seabeach-amaranth']);

// Search the rooted stand, including when the visual meadow is culled.
// A crown represents the low sheath and blades within a few cm of its root.
function nearestTuft(a,ctx){
 const day=ctx.ecology.season?.day;
 const p=nearestRoot(ctx,a,.64,a.kind===birdHopper?mixed:grazed,(id,root)=>
  day==null||growthOnDay(plantWindow(id,'leaf-'),day,root.x,root.z)>0);
 return p&&{id:p.id,x:p.x,z:p.z,y:p.y+.006,r:.035*p.size};
}

export function seedGrasshoppers(land,atShore,mid,rng,kind=seaside){
 const bird=kind===birdHopper;
 const traits=bird?{kind,commonName:'American bird grasshopper',scientific:'Schistocerca americana',
  size:.048,strokeLength:.048,strokeHz:24}:{kind,commonName:'Seaside grasshopper',scientific:'Trimerotropis maritima'};
 const sites=[],datum=land.climate?.seaLevelOffset??0;
 if(!land.environment)return sites;
 // Broad dry beaches shift the rooting zone inland. Sample the same
 // establishment field as the grasses, leaving open sand between tufts.
 const origin=ALONG_DIR_X*land.x+ALONG_DIR_Z*land.z;
 for(let i=0;i<52&&sites.length<9;i++){
  const along=mid+47*(rng()-.5);
  const extra=land.coastProfile?backshoreExtension(land.coastProfile,along+origin):0;
  const [x,z]=atShore(land,extra+16+28*rng(),along);
  const bed=land.height(x,z),e=land.environment(x,z,bed);
  if(bed-datum<.28||e.moisture>.53||e.salinity>.4||e.sandMobility>1.65)continue;
  if(land.cloneCover){
   let cover=0;
   for(const id of bird?mixed:grasses){
    const spec=SPECIES_BY_ID.get(id);
    if(spec)cover+=speciesSuitability(spec,e);
   }
   if(rng()>=land.cloneCover(x,z)*Math.min(1,cover))continue;
  }
  if(sites.some(p=>hypot(p.x-x,p.z-z)<1))continue;
  const phase=2*PI*rng();
  // A site samples one stage. Vary density within a stage without turning
  // an adult back into a nymph when its cohort thins.
  sites.push({...traits,...(bird?{adult:sites.length%2===0}:{}),
   homeX:x,homeZ:z,x,y:bed+.008,z,bed,yaw:rng()*2*PI,phase,voice:Math.floor(3*rng()),
   rank:rng(),alarm:0,hop:0,travel:0,rest:6*rng()});
 }
 return sites;
}

const feedingReach=(a,frame)=>frame.length*(a.kind===birdHopper?.38:.46);

// In undisturbed habitat the short approach ends at the grazing radius.
// Use that resting solution only on first survey. An interrupted insect
// has to walk back under its own power. Never bridge a wet or steep gap.
function settledApproach(a,p,frame,ctx){
 const dx=p.x-a.x,dz=p.z-a.z,d=hypot(dx,dz);
 const reach=p.r+feedingReach(a,frame);
 const run=Math.max(0,d-reach+.001);
 const steps=Math.ceil(run/frame.length);
 let bed=a.bed;
 for(let i=1;i<=steps;i++){
  const t=run*i/(d*steps);
  const h=ctx.land.height(a.x+t*dx,a.z+t*dz);
  if(h<=ctx.seaLevel||Math.abs(h-bed)>run/steps*.63)return;
  bed=h;
 }
 a.yaw=atan2(dz,dx);
 if(run>0){a.x+=dx*run/d;a.z+=dz*run/d;a.bed=bed;}
}

// Folded wings cannot start a jump. After losing contact, a winged
// animal can use part of its escape effort to prolong the ballistic arc.
// As in wingFlight, the moving air is a prescribed momentum reservoir.
function assistJump(a,s,h,ctx,order){
 const clear=!a.carried&&!s.contacts&&a.y>a.bed+.29*s.length&&a.y>ctx.seaLevel;
 if(!clear&&!s.wings)return;
 const b=s.wings??={phase:a.phase,amplitude:0,airX:0,airY:0,airZ:0};
 const thrust=beatWings(a,h,clear&&order.escaping?.64:0,b);
 if(!clear)return;
 const shelter=Math.min(.13,.025+.27*(a.y-a.bed)),drag=3*b.amplitude;
 const dx=h*(.6*thrust*cos(a.yaw)+drag*(shelter*(ctx.windX??0)-a.vx));
 const dz=h*(.6*thrust*sin(a.yaw)+drag*(shelter*(ctx.windZ??0)-a.vz));
 const dy=h*(.8*thrust-drag*a.vy);
 a.vx+=dx;a.vy+=dy;a.vz+=dz;
 b.airX-=s.mass*dx;b.airY-=s.mass*dy;b.airZ-=s.mass*dz;
}

export function stepGrasshoppers(sites,dt,ctx,firstSurvey=false){
 const {ecology:eco,land,time,seaLevel,foodSector:key}=ctx;
 if(!eco?.insects)return;
 const leaves=Math.max(0,localStock(eco,'duneFloraVigor',key)-.15);
 let kind,food,adults,young,paid;
 for(const a of sites){
  if(a.carried||!eco.insects[a.kind])continue;
  if(kind!==a.kind){
   kind=a.kind;
   food=grazingFraction(eco,key,kind)*leaves;
   adults=localStock(eco,kind+'.adults',key);
   young=localStock(eco,kind+'.nymphs',key);
   const rations=eco.insectBudgets?.[kind]?.rations;
   paid=rations?.[key]??rations?.rest;
  }
  const bird=kind===birdHopper;
  a.foodSector=key;
  if((ctx.bioHours??0)<a.vacantUntil){a.present=false;continue;}
  if(a.alive===false){
   a.alive=true;a.visibility=1;a.hop=a.travel=0;
   delete a.deathCause;delete a.stride;delete a.tuft;delete a.scan;
  }
  if(a.handMemory&&dt>0)watchHandler(a,ctx.stimuli,seaLevel);
  a.bed=land.height(a.x,a.z);
  const habitat=Math.min(2,Math.sqrt(7*food));
  if(!bird)a.adult=a.rank<adults*habitat;
  const density=bird?(a.adult?adults:young):young+adults;
  a.present=!!a.releaseAlarm||a.rank<density*habitat&&a.bed>seaLevel;
  if(!a.present)continue;
  const frame=hopperFrame(a);
  const forage=food>0&&paid?.fraction>0&&!a.releaseAlarm&&ctx.windSpeed<9;
  if(firstSurvey&&forage){
   a.tuft=nearestTuft(a,ctx);
   if(a.tuft)settledApproach(a,a.tuft,frame,ctx);
   a.scan=time+.32+.34*a.rest/6;
  }
  if(a.stride?.length!==frame.length){
   delete a.stride;
   if(!a.hop)a.y=a.bed+frame.base;
   stepStride(a,0,ctx,null,frame);
  }
  if(!dt&&!firstSurvey)continue;
  const player=ctx.stimuli?.player;
  if(player&&Math.abs(player.y-a.y)<2.3){
   const risk=1-hypot(player.x-a.x,player.z-a.z)/(1.2+.18*(player.speed??0));
   respondToCue(a,observeDanger(a,'player','player',player,risk,time),time,.45);
  }
  const alarm=a.releaseAlarm;
  if(alarm)advanceAlarm(a,dt);
  else if(a.stamina<1)exert(a,0,dt);
  if(!forage||alarm)a.tuft=null;
  else if(!(a.scan>time)){
   a.tuft=nearestTuft(a,ctx);
   a.scan=time+.32+.34*a.rest/6;
  }
  const p=a.tuft;
  if(p)notice(a,p.id,'food',p.x,p.y,p.z,.52,time,.6);
  const close=p&&hypot(p.x-a.x,p.z-a.z)<=p.r+feedingReach(a,frame);
  const bearing=p&&atan2(p.z-a.z,p.x-a.x);
  const aligned=close&&cos(bearing-a.yaw)>.75;
  const mouth=bird&&aligned?birdHopperPose(a,frame.length,0,true).mouth:null;
  const reaches=!mouth||hypot(mouth[0]-p.x,mouth[1]-p.y,mouth[2]-p.z)<p.r+.09*frame.length;
  const grazing=aligned&&reaches&&!a.hop&&(time/5+a.rest/6)%1<paid.fraction;
  a.feeding=grazing?'duneFloraVigor':null;
  if(!dt){a.state=grazing?'grazing':'resting';continue;}
  const home=hypot(a.x-a.homeX,a.z-a.homeZ)>1.4;
  const heading=alarm?atan2(alarm.z,alarm.x):p?bearing:home?atan2(a.homeZ-a.z,a.homeX-a.x):a.phase;
  const walking=alarm||p&&!close||!p&&sin(.88*time+a.rest)>.52&&ctx.windSpeed<9;
  const speed=walking?frame.length*(alarm?3:1.55)*power(a):0;
  stepStride(a,dt,ctx,{heading:walking||p?heading:a.yaw,speed,escaping:!!alarm,
   jump:alarm?.risk>.32&&power(a)>.4,aerodynamics:a.adult&&a.strokeHz?assistJump:null},frame);
  a.hop=+(a.y>a.bed+frame.base+.002);
  a.travel=hypot(a.vx,a.vz);
  a.state=a.hop?(a.stride.wings?.amplitude>.16?'flying':'jumping'):alarm?'evading':grazing?'grazing':walking?'searching':'resting';
 }
}

// A short head turns on the pronotum. The eyes are fixed to it.
// The six leg joints and foot tips also supply the collision envelope.
export function drawGrasshoppers(sites,camera,limit,out,span,record,bed,outside){
 for(const a of sites){
  if(!a.present||outside?.(a))continue;
  const distance=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(distance>Math.min(limit,15))continue;
  const first=out.length,k=hopperFrame(a).length/35;
  const dy=bed&&!a.carried&&!a.hop?bed.height(a.x,a.z)-a.bed:0;
  if(a.kind===birdHopper){
   drawBirdHopper(a,k*35,dy,distance,out,span);
   record?.(a,first,out.length);
   continue;
  }
  const pitch=a.stride?.pitch??0;
  const c=cos(a.yaw),s=sin(a.yaw);
  const point=(f,y,b=0)=>[a.x+k*(f*c-b*s),a.y+dy+k*(y+f*sin(pitch)),a.z+k*(f*s+b*c)];
  const line=(p,q,r,col,flat=1)=>span(out,...p,...q,r*k,...col,1,.025,0,flat,.51);
  const sand=[.48,.355,.223],tan=[.285,.207,.142],umber=[.102,.065,.043],pale=[.69,.572,.402];
  line(point(-14,-1),point(7,0),3.65,tan);
  line(point(1,.25),point(10,.4),4.09,tan);
  line(point(1,3.44),point(9,4),1.83,sand,.46);
  const head=(f,y,b=0)=>{
   const gaze=(a.gazeYaw??0)*(a.gazeWeight??0)*.5;
   return point(9+f*cos(gaze)-b*sin(gaze),y+f*(a.feeding?-.47:(a.gazePitch??0)*.4),f*sin(gaze)+b*cos(gaze));
  };
  line(head(-.55,.68),head(5.95,-.25),3.46,sand,1.13);
  line(head(2,-2),head(4,-4.9),1.9,tan);
  for(const side of [-1,1]){
   const wing=a.adult?-19:-6;
   line(point(4,2.9,side*1.75),point(wing,.25,side),2.25,sand,.68);
   if(distance>3.5)continue;
   line(head(.94,1.9,side*3.16),head(3.86,.35,side*3.15),1.61,[.064,.039,.023]);
   line(head(.8,-.45,side*3.4),head(2.6,-2.8,side*2.84),.42,tan);
   line(head(4,1.3,side*1.5),head(10,5.6,side*4.25),.257,umber);
   line(head(10,5.6,side*4.25),head(15,7.14,side*6.36),.172,tan);
   line(point(.45,1.62,side*3.53),point(8,1.73,side*3.65),.95,umber);
   line(point(2,-.2,side*3.89),point(8.62,-.66,side*3.42),.76,pale);
   line(point(.5,3.5,side*1.72),point(wing,1.37,side*1.05),.52,pale,.52);
   line(point(3,3.1,side*2.4),point(8,3.1,side*2.69),.51,pale);
   // Irregular, interrupted bands in the folded forewing cuticle.
   for(let i=0;i<(a.adult?7:3);i++){
    const f=1-i*2.9,tip=(f-wing)/(4-wing),h=.32+2.58*tip;
    const y=.27*sin(a.rank*44+i*13.5);
    line(point(f,h+1.23,side*(.78+tip)),point(f-1.1,h+1.24,side*(1.68+tip)),.71,i%2?tan:umber,.72);
    line(point(f,h+.88+y,side*(1.55+tip)),point(f-1.68,h-.15+y,side*(2.33+tip)),.84,i%3===1?pale:umber);
   }
  }
  for(const f of a.stride?.feet??[]){
   const hip=[f.hx,f.hy+dy,f.hz],knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
   line(hip,knee,f.extensor?1.81:.68,f.extensor?sand:tan);
   line(knee,foot,f.extensor?.69:.42,f.extensor?[.435,.143,.039]:sand);
   if(distance>2)continue;
   if(f.extensor){
    const along=t=>hip.map((x,i)=>x+(knee[i]-x)*t);
    line(along(.27),along(.38),1.76,tan);
    line(along(.53),along(.68),1.84,umber);
    line(along(.76),along(.86),1.51,pale);
    for(const t of [.17,.42,.67]){
     const q=knee.map((x,i)=>x+t*(foot[i]-x));
     line(q,[q[0]-.0016*c,q[1]+.0012,q[2]-.0016*s],.25,tan);
    }
    line(along(.88),knee,1.15,umber);
   }
   line(foot,[f.x+c*.003,f.y+dy,f.z+s*.003],.39,umber);
  }
  record?.(a,first,out.length);
 }
}
