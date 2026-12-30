import {Color} from 'three';
import {birdMaterials,greenShell,greenShellBase,greenShellFinish} from './organism-materials.js';
import {finishIndex} from './spectral-optics.js';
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
const mix=(u,v,t)=>u.map((x,i)=>x+(v[i]-x)*t);
const unit=v=>{const r=hypot(...v);return v.map(x=>x/r);};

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

function beeFrame(a){
 const L=length(a),b=a.buzz,c=cos(a.yaw),s=sin(a.yaw);
 const point=(f,y,r=0)=>[a.x+L*(f*c-r*s),a.y+L*(y+f*b.tilt),a.z+L*(f*s+r*c)];
 const turn=(a.gazeYaw??0)*(a.gazeWeight??0)*.54;
 const head=(f,y,r=0)=>point(.19+f*cos(turn)-r*sin(turn),y+f*(a.gazePitch??0)*.28,f*sin(turn)+r*cos(turn));
 return {point,head,tip:head(.3,-.265)};
}

export function beePose(a){
 const L=length(a),b=a.buzz,c=cos(a.yaw),s=sin(a.yaw);
 const {point,head,tip}=beeFrame(a),legs=[];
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
  // Hinge the tibia and foot on the same endpoint constraint. The ankle
  // folds back in the plane of travel, even as the body yaws or pitches.
  const delta=foot.map((x,j)=>x-knee[j]);
  const reach=hypot(...delta),axis=delta.map(x=>x/reach);
  const along=axis[0]*c+axis[2]*s;
  const aft=unit([axis[0]*along-c,axis[1]*along,axis[2]*along-s]);
  const tibia=(.238+.027*i)*L*.76,tarsus=tibia*.428;
  const u=min(tibia,.5*(reach+(tibia*tibia-tarsus*tarsus)/reach));
  const bend=Math.sqrt(max(0,tibia*tibia-u*u));
  const ankle=knee.map((x,j)=>x+axis[j]*u+aft[j]*bend);
  legs.push({root,knee,ankle,foot,hind:i===2});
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
 const [x,y,z]=beeFrame(a).tip;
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

// All dimensions below are proportions of the same body length used by
// the feet, flower contact and flight model. The abdomen narrows at both
// the petiole and the tip. Each tergite overlaps the following one.
const tergites=[
 // centre x, height, fore-aft radius, breadth, vertical radius
 [-.189,.006,.088,.107,.087],
 [-.26,.013,.094,.137,.114],
 [-.34,.019,.095,.141,.12],
 [-.415,.021,.088,.128,.11],
 [-.48,.015,.075,.102,.09],
 [-.532,.005,.063,.065,.061]
];
const pigment=new Color(greenShellBase).toArray();
const coating=finishIndex(greenShellFinish.structuralFinish);
const dark=[.044,.025,.014],umber=[.115,.063,.025],eye=[.037,.033,.026];
const setae=[.54,.395,.181],silk=[.62,.526,.36];

// Stable, decorrelated offsets along each patch of hair.
const scatter=i=>{const v=sin(132.54*i+32.6)*7321.99;return v-Math.floor(v);};

export function drawSweatBees(sites,camera,limit,out,span,record,outside,focalPixels=0){
 for(const a of sites){
  if(!a.present||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(limit,8))continue;
  const first=out.length,L=length(a),{point:p,head:h,legs,tip}=beePose(a);
  const pixels=(focalPixels||700)*L/max(d,.00001);
  const detailed=pixels>9,close=pixels>32;
  const hairFraction=min(1,max(0,(pixels-32)/255));
  function line(u,v,r,c,rough=.42,flat=1,soft=.02,density=1,trans=0){
   const e=span(out,...u,...v,r*L,...c,density,soft,0,flat,rough,0,trans);
   if(e)e.micro=true;
   return e;
  }
  function plate(frame,x,y,z,rx,rz,ry,spacing=1,pitch=.016){
   const end=frame(x+rx,y,z);
   const e=line(frame(x-rx,y,z),end,rz,pigment,greenShellFinish.roughness,ry/rz);
   if(!e)return;
   // Restore the prescribed semi-axis. The default joint overlap is for limbs.
   e.ax=end[0]-e.cx;e.ay=end[1]-e.cy;e.az=end[2]-e.cz;
   e.materialId=greenShell;
   e.coating=coating;
   e.spacing=spacing;
   e.poreSpacing=L*pitch;
  }
  function lens(u,v,r,flat){
   const e=line(u,v,r,eye,.1,flat);
   if(e)e.materialId=birdMaterials.eye;
  }
  function hair(u,v,r,c){
   line(u,v,r,c,.72,1,.49,.34,.35);
  }
  // Intersegmental membrane is visible only between the plates.
  line(p(-.19,.003),p(-.074,-.018),.063,dark);
  if(detailed){
   for(let j=1;j<tergites.length;j++){
    const [x,y,,rz,ry]=tergites[j],prev=tergites[j-1];
    const r=.466*(rz+prev[3]),u=.5*(x+prev[0])+.19*(rz-prev[3]);
    line(p(u-.014,y),p(u+.014,y),r,dark,.46,ry/rz);
   }
   for(const [x,y,rx,rz,ry] of tergites)plate(p,x,y,0,rx,rz,ry,.993,.012);
   plate(p,-.091,.064,0,.071,.106,.060,1.018);
   plate(p,.144,.058,0,.053,.123,.087,.996);
  }else plate(p,-.345,.016,0,.237,.139,.117,.993);
  plate(p,.04,.005,0,.171,.155,.146,1,.014);
  plate(h,.122,.008,0,.099,.149,.129,1.008,.011);
  if(detailed)plate(h,.171,-.063,0,.055,.084,.075,1.017,.011);
  for(const sign of [-1,1]){
   const z=sign*.128;
   lens(h(.146,.082,z),h(.177,-.069,z*.89),.062,.86);
   // The two wing pairs share the stroke. The smaller hindwing fans
   // behind the leading membrane. Keep span constant as elevation changes.
   const fold=min(1,1.42*a.buzz.amplitude);
   const sweep=.16+fold*(.74+.57*sin(a.buzz.phase));
   const rise=.129+.52*fold*cos(a.buzz.phase);
   function wing(x,angle,len,width,hind){
    const root=p(x,.112,.105*sign);
    const heading=angle-sign*a.yaw;
    const along=[-cos(heading)*cos(rise),sin(rise),sign*sin(heading)*cos(rise)];
    // Pitch the leading edge about the span as the stroke reverses.
    const pitch=.17-.59*fold*cos(a.buzz.phase);
    const across=[sin(heading)*cos(pitch)+cos(heading)*sin(rise)*sin(pitch),
     cos(rise)*sin(pitch),sign*(cos(heading)*cos(pitch)-sin(heading)*sin(rise)*sin(pitch))];
    const at=(t,v=0)=>root.map((x,i)=>x+L*(len*t*along[i]+width*v*across[i]));
    const e=line(root,at(1),width,[.116,.091,.068],.2,.05,.46,.62,.21);
    if(e){
     e.materialId='insect-wing';
     e.sx=across[0]*L*width;e.sy=across[1]*L*width;e.sz=across[2]*L*width;
    }
    if(!detailed)return;
    // Connected marginal, radial and cross veins, all in the wing plane.
    function vein(radius,...nodes){
     let u=at(...nodes[0]);
     for(let i=1;i<nodes.length;i++){
      const v=at(...nodes[i]);
      line(u,v,radius,umber,.37,1,.44,.70,.16);
      u=v;
     }
    }
    vein(hind?.004:.005,[0,0],[.31,.68],[.69,.72],[.90,.48],[.98,.22]);
    vein(.0029,[.98,.22],[1,0],[.973,-.25],[.87,-.42],[.64,-.84],[.36,-.76],[.14,-.41],[0,0]);
    vein(.0035,[0,0],[.34,.03],[.66,-.18],[.87,-.42]);
    if(hind||!close)return;
    vein(.003,[.31,.68],[.34,.03],[.26,-.34],[.065,-.24]);
    vein(.003,[.34,.03],[.52,.41],[.69,.72]);
    vein(.003,[.52,.41],[.62,.19],[.81,.18],[.90,.39]);
    vein(.003,[.62,.19],[.66,-.18],[.79,-.14],[.81,.18]);
    vein(.003,[.26,-.34],[.48,-.63],[.66,-.18]);
    vein(.0026,[.48,-.63],[.64,-.84]);
   }
   wing(.098,sweep,.674,.103,false);
   if(pixels<3.5)continue;
   wing(.027,sweep-.27*fold,.46,.063,true);
   plate(p,.092,.103,sign*.11,.043,.028,.025,1.02);
   const elbow=h(.306,.118,sign*.073);
   line(h(.193,.023,sign*.042),elbow,.0115,dark);
   const bend=h(.382,.103,sign*.151),joint=h(.442,.058,sign*.198);
   line(elbow,bend,.011,umber);
   line(bend,joint,.011,dark);
   line(joint,h(.462,.007,sign*.218),.008,dark);
   if(!detailed)continue;
   line(h(.164,-.094,sign*.062),h(.216,-.153,sign*.017),.023,umber);
   lens(h(.086,.135,sign*.047),h(.107,.143,sign*.047),.015,1);
   if(!close)continue;
   // Standing hairs around the collar and on the cheeks. Keep their
   // roots in the plate, with a light scattering of longer guard hairs.
   for(let j=0;j<151*hairFraction;j++){
    const u=scatter(2*j),v=scatter(2*j+1);
    const f=.17*cos(2*PI*u),t=sin(2*PI*u);
    const phi=.23+1.28*v;
    const y=.146*t*cos(phi),z=.155*sin(phi)*Math.abs(t)*sign;
    const r=1.21+.22*scatter(j+400);
    hair(p(.04+f,y,z),p(.013+f*r,y*r+.016*(u-.5),z*r),.00135,silk);
   }
   for(let j=0;j<37*hairFraction;j++){
    const x=.215-.027*scatter(j+55),z=sign*.075*scatter(j+66);
    const y=-.08+.107*scatter(j);
    hair(h(x-.021,y,z),h(x+.025,y-.041*scatter(j+34),z*1.19),.0011,silk);
   }
   for(const [x,y,,rz,ry] of tergites.slice(1)){
    for(let i=0;i<18*hairFraction;i++){
     const t=PI*scatter(i+x),dy=ry*cos(t),z=sign*rz*sin(t);
     const r=1.08+.13*scatter(i-x);
     hair(p(x-.018,y+dy,z),p(x-.053,y+dy*r,z*r),.00125,setae);
    }
   }
  }
  if(pixels>=3.5){
   if(detailed)lens(h(.145,.13),h(.164,.137),.015,1);
   line(h(.189,-.08),tip,.011,dark);
   for(const {root,knee,ankle,foot,hind} of legs){
    const heel=mix(ankle,foot,.62);
    line(root,knee,hind?.027:.021,dark,.4,.76);
    line(knee,ankle,hind?.029:.017,umber,.38,hind?.74:.92);
    line(ankle,heel,hind?.015:.010,dark);
    line(heel,foot,.0085,umber);
    if(!close||!hind)continue;
    // Pollen brushes grow radially around the hind tibia. Transport
    // their directions with the leg when the bee tucks up in flight.
    const axis=unit(ankle.map((x,i)=>x-knee[i]));
    const side=hypot(axis[0],axis[2])>1e-8?unit([-axis[2],0,axis[0]]):[1,0,0];
    const normal=[axis[1]*side[2],axis[2]*side[0]-axis[0]*side[2],-axis[1]*side[0]];
    for(let i=0;i<124*hairFraction;i++){
     const t=.08+.84*scatter(i),theta=i*2.39996;
     const len=.034+.031*sin(PI*t)*(.4+.73*scatter(i+140));
     const v=mix(knee,ankle,t+.13).map((x,k)=>x+L*len*(side[k]*cos(theta)+normal[k]*sin(theta)));
     hair(mix(knee,ankle,t),v,.00255,setae);
    }
   }
  }
  record?.(a,first,out.length);
 }
}
