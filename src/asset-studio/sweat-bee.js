import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {backshoreExtension} from './coastal-morphology.js';
import {nectarGuilds} from './coastal-phenology.js';
import {REED_TILE} from './wetland.js';
import {flowerPoint} from './plant-sight.js';
import {duneMeal} from './coastal-dunes.js';
import {localStock} from './coastal-food.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,observeDanger,respondToCue,power} from './wildlife-defence.js';
import {advanceGaze,notice} from './animal-attention.js';

const {sin,cos,atan2,hypot,PI,min,max}=Math;
const tau=2*PI;
const length=a=>a.size*(a.sizeScale??1);

// A forager has a ground entrance and a short flight range. Sample
// potential plants once. Flowering, cuts and water are live queries.
export function seedSweatBees(land,atShore,mid,rng,plantSites){
 const sites=[],seen=new Set();
 if(!land.environment)return sites;
 const origin=ALONG_DIR_X*land.x+ALONG_DIR_Z*land.z;
 for(const offset of [-15,0,15]){
  const along=mid+offset,extra=land.coastProfile?backshoreExtension(land.coastProfile,origin+along):0;
  const [u,v]=atShore(land,extra+19+12*rng(),along);
  const i=Math.floor(u/REED_TILE),j=Math.floor(v/REED_TILE);
  if(seen.has(i+','+j))continue;
  seen.add(i+','+j);
  const flowers=(plantSites?.(i,j,land)??land.crowns?.(i,j)??[]).filter(p=>nectarGuilds[p.speciesId]);
  if(!flowers.length)continue;
  const start=Math.floor(flowers.length*rng());
  let n=0;
  for(let k=0;k<flowers.length&&n<3;k++){
   const p=flowers[(k+start)%flowers.length];
   const yaw=tau*rng(),d=.18+.43*rng(),x=p.x-d*cos(yaw),z=p.z-d*sin(yaw);
   const bed=land.height(x,z),e=land.environment(x,z,bed);
   if(bed<(land.climate?.seaLevelOffset??0)+.28||e.moisture>.52||e.salinity>.39||e.sandMobility>1.65)continue;
   if(sites.some(a=>hypot(a.homeX-x,a.homeZ-z)<.33))continue;
   const patch=flowers.filter(q=>hypot(q.x-x,q.z-z)<1.5).slice(0,6)
    .map(({id,x,y,z,yaw,size,variant,speciesId})=>({id,x,y,z,yaw,size,variant,speciesId}));
   const size=.007+.002*rng(),perch=.28*size;
   sites.push({kind:'sweat-bee',commonName:'Sweat bee',scientific:'Agapostemon sp.',size,
    x,y:bed+perch,z,bed,perch,homeX:x,homeZ:z,yaw,vx:0,vy:0,vz:0,
    phase:tau*rng(),rank:rng(),flowers:patch,visits:0,vacantUntil:0,present:false});
   n++;
  }
 }
 return sites;
}

// Average thrust over the unresolved wingbeats. A pair of coupled wings
// can supply about two body weights at full effort. Lift scales as tip
// speed squared. Wing amplitude lags demand even under restraint.
export function beatWings(a,dt,drive){
 const b=a.buzz??={phase:a.phase,amplitude:0,tilt:0};
 b.amplitude+=(min(1,drive)-b.amplitude)*-Math.expm1(-dt*48);
 b.phase=(b.phase+tau*176*dt*b.amplitude*Math.sqrt(.008/length(a)))%tau;
 return 21*b.amplitude**2*power(a);
}

export function beePose(a){
 const L=length(a),b=a.buzz,c=cos(a.yaw),s=sin(a.yaw);
 const point=(f,y,r=0)=>[a.x+L*(f*c-r*s),a.y+L*(y+f*b.tilt),a.z+L*(f*s+r*c)];
 const turn=(a.gazeYaw??0)*(a.gazeWeight??0)*.54;
 const head=(f,y,r=0)=>point(.19+f*cos(turn)-r*sin(turn),y+f*(a.gazePitch??0)*.28,f*sin(turn)+r*cos(turn));
 const tip=head(.3,-.265);
 const legs=[];
 const fold=min(1,b.amplitude*1.35);
 for(const sign of [-1,1])for(let i=0;i<3;i++){
  const x=.15-.105*i,root=point(x,-.072,.086*sign);
  const foot=point(x+.224*(1-i)-.096*fold,-.28+.045*fold,(.252+.044*i)*sign);
  // Resting tripod pairs on the tangent plane. In flight tuck the feet
  // aft. Two equal links meet at the outer solution of the knee circle.
  if(a.y-a.bed<L*.29)foot[1]=max(a.bed,foot[1]);
  const dx=foot[0]-root[0],dy=foot[1]-root[1],dz=foot[2]-root[2];
  const d=hypot(dx,dy,dz),r=hypot(dx,dz)||.0001;
  const k=Math.sqrt(max(0,((.238+.027*i)*L)**2-.25*d*d))/(d||1);
  const knee=[root[0]+dx*(.5-k*dy/r),root[1]+dy*.5+k*r,root[2]+dz*(.5-k*dy/r)];
  legs.push({root,knee,foot,hind:i===2});
 }
 return {point,head,tip,legs};
}

function steer(a,dt,ctx,goal,alarm){
 const L=length(a),air=ctx.windSpeed??0;
 const dx=goal.x-a.x,dz=goal.z-a.z,dy=goal.y-a.y;
 const yaw=atan2(dz,dx),delta=yaw-a.yaw;
 if(hypot(dx,dz)>.35*L)a.yaw+=atan2(sin(delta),cos(delta))*-Math.expm1(-dt*11);
 const speed=(alarm?.speed||.54)*Math.sqrt(L/.008);
 const gain=min(12,speed/max(.0001,hypot(dx,dy,dz)));
 // Close to the sand the canopy shelters the insect from most wind.
 const shelter=min(.13,.025+.27*max(0,a.y-a.bed));
 const wx=shelter*(ctx.windX??air),wz=shelter*(ctx.windZ??0);
 const landing=!alarm&&goal.home&&hypot(dx,dz)<L&&a.y-a.bed<.38*L;
 const ax=(gain*dx-a.vx)*16+(a.vx-wx)*3,az=(gain*dz-a.vz)*16+(a.vz-wz)*3;
 const ay=9.81+(gain*dy-a.vy)*16+3*a.vy;
 const request=hypot(ax,ay,az);
 const lift=beatWings(a,dt,landing||a.y<ctx.seaLevel?0:Math.sqrt(request/21))/(request||1);
 a.buzz.tilt+=(-.022*(ax*cos(a.yaw)+az*sin(a.yaw))*lift-a.buzz.tilt)*-Math.expm1(-dt*10);
 a.vx+=dt*(lift*ax+3*(wx-a.vx));a.vz+=dt*(lift*az+3*(wz-a.vz));
 a.vy+=dt*(lift*ay-9.81-3*a.vy);
 a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;
 a.bed=ctx.land.height(a.x,a.z);
 if(a.y<a.bed+.28*L){
  a.y=a.bed+.28*L;a.vy=max(0,a.vy);
  const friction=landing&&a.buzz.amplitude<.08?0:Math.exp(-dt*65);
  a.vx*=friction;a.vz*=friction;
 }
}

function findFlower(a,ctx,day){
 let best=Infinity,flower;
 for(const p of a.flowers){
  const q=flowerPoint(ctx,p,day);
  if(!q)continue;
  const d=hypot(q.x-a.x,q.y-a.y,q.z-a.z);
  if(d<best){best=d;flower=q;}
 }
 return flower;
}

function forage(a,dt,ctx,t,alarm){
 const L=length(a),p=a.blossom;
 const home={home:true,x:a.homeX,y:ctx.land.height(a.homeX,a.homeZ)+.28*L,z:a.homeZ};
 // Alternate approach and return. Flight is integrated on both legs.
 const headingHome=!p||sin(.82*t+a.phase)<-.58;
 const goal=alarm?{x:a.x+alarm.x,y:a.y+.22,z:a.z+alarm.z}:headingHome?home:
  {x:p.x-.475*L*cos(a.yaw),y:p.y+.318*L,z:p.z-.475*L*sin(a.yaw)};
 if(!alarm)notice(a,headingHome?'nest':p.id,headingHome?'shelter':'food',
  headingHome?home.x:p.x,headingHome?home.y:p.y,headingHome?home.z:p.z,.56,t,.35);
 advanceGaze(a,dt,t);
 steer(a,dt,ctx,goal,alarm);
 a.state=alarm?'evading':headingHome?a.buzz.amplitude<.08?'resting':'returning':'foraging';
 if(headingHome||alarm||hypot(goal.x-a.x,goal.y-a.y,goal.z-a.z)>L)return false;
 const [x,y,z]=beePose(a).tip;
 return hypot(x-p.x,y-p.y,z-p.z)<min(p.r,.19*L);
}

export function stepSweatBees(sites,dt,ctx,firstSurvey=false){
 const {land,ecology:eco,foodSector:key,time,seaLevel}=ctx;
 const {dayOfYear:day=155,airTemperature:temp=23,solarHour:hour=12}=land.climate??{};
 const adults=localStock(eco,'groundNest.sweatBees',key);
 const open=hour>=6&&hour<19&&temp>12&&(ctx.windSpeed??0)<10&&localStock(eco,'dune.nectar',key)>0;
 for(const a of sites){
  if(a.carried||(!dt&&!firstSurvey&&a.buzz))continue;
  a.foodSector=key;
  const funded=a.rank<adults/.023&&land.height(a.homeX,a.homeZ)>seaLevel;
  a.present=!!a.releaseAlarm||funded&&(ctx.bioHours??0)>=a.vacantUntil;
  if(!a.present)continue;
  if(a.alive===false){a.alive=true;a.visibility=1;delete a.deathCause;delete a.buzz;}
  if(a.handMemory&&dt>0)watchHandler(a,ctx.stimuli,seaLevel);
  const player=ctx.stimuli?.player;
  if(dt&&player){
   const risk=1-hypot(player.x-a.x,player.y-a.y,player.z-a.z)/.36;
   respondToCue(a,observeDanger(a,'player','player',player,risk,time),time,.3);
  }
  if(!open||a.releaseAlarm)a.blossom=null;
  else if(!(a.scan>time)){
   a.blossom=findFlower(a,ctx,day);
   a.scan=time+.21+.14*a.rank;
  }
  // A phase sample of the same foraging circuit. The cohort already
  // accounts for past visits. Never bill the sector for a survey.
  if(!a.buzz){
   a.vx??=0;a.vy??=0;a.vz??=0;
   beatWings(a,0,0);
   if(firstSurvey&&a.blossom&&!a.confined)for(let j=144;j>0;j--)forage(a,1/48,ctx,time-j/48);
  }
  if(!dt){a.state??='resting';continue;}
  const alarm=a.releaseAlarm;
  if(alarm)advanceAlarm(a,dt);
  else exert(a,.56*a.buzz.amplitude**2,dt);
  const steps=Math.ceil(dt*60);
  let touching=false;
  for(let j=1;j<=steps;j++)touching=forage(a,dt/steps,ctx,time-dt+j*dt/steps,alarm);
  if(touching){
   const p=a.flowers.find(p=>p.id===a.blossom.id);
   if(!p||!flowerPoint(ctx,p,day)){a.blossom=null;continue;}
   a.state='visiting';
   const eaten=duneMeal(eco,key,'sweatBees',day,temp);
   if(eaten>0){a.visits++;a.lastVisit=time;}
  }
 }
}

export function drawSweatBees(sites,camera,limit,out,span,record,outside){
 for(const a of sites){
  if(!a.present||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(limit,8))continue;
  const first=out.length,L=length(a),{point:p,head:h,legs,tip}=beePose(a);
  const line=(u,v,r,c,flat=1,metal=0,trans=0)=>span(out,...u,...v,r*L,...c,1,.02,0,flat,.33,metal,trans);
  const green=[.028,.142+.068*a.rank,.063],jade=[.046,.207,.103],ink=[.009,.009,.008];
  const bronze=[.15,.078,.023],brown=[.062,.042,.026];
  line(p(-.54,.005),p(-.038,-.028),.149,green,.89,.46);
  line(p(-.098,0),p(.234,.013),.162,jade,1,.49);
  line(h(-.015,0),h(.215,-.029),.138,green,1.03,.47);
  for(const sign of [-1,1]){
   line(h(.088,.082,sign*.137),h(.163,-.093,sign*.127),.065,ink);
   const b=a.buzz,fold=min(1,1.42*b.amplitude);
   const stroke=fold*(.56+.44*sin(b.phase));
   const root=p(.078,.113,sign*.086),end=p(-.56+.43*stroke,.15+.31*fold*cos(b.phase),sign*(.08+.61*stroke));
   line(root,end,.102,[.29,.231,.137],.076,.04,.78);
   if(d>1.7)continue;
   const vein=(t,x,y)=>root.map((v,i)=>v+(end[i]-v)*t+L*[x*cos(a.yaw)-sign*y*sin(a.yaw),x*.07,x*sin(a.yaw)+sign*y*cos(a.yaw)][i]);
   const joint=vein(.63,.062,.055);
   line(root,joint,.0075,bronze);
   line(joint,end,.0075,bronze);
   line(vein(.3,0,0),vein(.88,-.042,-.039),.006,brown);
   line(root,p(-.41+.29*stroke,.1+.29*fold*cos(b.phase),sign*(.16+.43*stroke)),.064,[.49,.43,.31],.1,0,.73);
   const elbow=h(.31,.14,sign*.094);
   line(h(.201,.025,sign*.046),elbow,.013,brown);
   line(elbow,h(.433,.07,sign*.207),.013,ink);
   // Follow the taper of the abdomen with narrow dark segment margins.
   for(const x of [-.198,-.29,-.38,-.462]){
    const r=.164*Math.sqrt(1-((x+.289)/.31)**2);
    let prev;
    for(let j=0;j<=8;j++){
     const q=p(x+.009*cos(j*PI/8),-.01+r*.91*cos(j*PI/8),sign*r*sin(j*PI/8));
     if(prev)line(prev,q,.011,[.022,.046,.019]);
     prev=q;
    }
   }
  }
  if(d<=1.7){
   line(h(.189,-.08),tip,.015,brown);
   for(const {root,knee,foot,hind} of legs){
    line(root,knee,.024,brown);
    const ankle=knee.map((v,i)=>v+.76*(foot[i]-v));
    line(knee,ankle,hind?.034:.021,hind?bronze:brown);
    line(ankle,foot,.013,brown);
   }
  }
  record?.(a,first,out.length);
 }
}
