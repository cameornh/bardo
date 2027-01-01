import {menhadenLane,menhadenPace,swimMenhaden} from './gulf-menhaden.js';
import {mulletPace,swimMullet,shoalIntent} from './striped-mullet.js';
import {bluefishLane,bluefishPace,chaseSchool} from './bluefish.js';
import {ambush} from './gulf-flounder.js';
import {spotLane,spotPace} from './spot.js';
import {swimCroaker,croakerPace} from './atlantic-croaker.js';
import {pitchFishLobes} from './fish-swimming.js';
import {drawBriefSquid,stepArms} from './brief-squid.js';
import {drawCoastalFish} from './fish-form.js';
import {fishLength,youngStage} from './coastal-fish-nursery.js';
import {advanceAlarm,exert,power,respondToCue} from './wildlife-defence.js';
import {drifterWindage,drifterUnits} from './gulf-offshore.js';
import {seatPose} from './fauna-contact.js';
import {catchBriefSquid} from './coastal-migration.js';
import {bottomFood,gulfPassages} from './gulf-cohorts.js';
import {gulfSector,drifterSupply,passageSupply,funded,visitorPresent} from './wildlife-presence.js';
import {canHunt} from './coastal-diets.js';
import {consumePrey,preyExposure} from './coastal-ai.js';
import {INLAND_DIR_X as ix, INLAND_DIR_Z as iz, ALONG_DIR_X as ax, ALONG_DIR_Z as az} from './coastal-climate.js';

const {sin,cos,max,min,hypot,PI}=Math;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
const ray='cownose-ray', sail='portuguese-man-o-war', moon='moon-jelly';
const level=(ctx,x,z)=>ctx.sea?.height?.(x,z)??ctx.seaLevel;

// A finite visiting cohort per stretch of open Gulf, separate from resident
// breeding slots. Each school shares a sweeping route across the shelf.
export function seedVisitors(land,atShore,mid,rng,meadow=[]){
 const visitors=[], seaLevel=land.climate?.seaLevelOffset??0;
 function add(speciesId,d,along,size,route=0,edge=null,index=0){
  const [x,z]=edge
   ? [edge.x-ix*(7+index*1.22)-ax*index*1.65,edge.z-iz*(7+index*1.22)-az*index*1.65]
   : atShore(land,d,along);
  const v={speciesId,x,z,size,homeX:x,homeZ:z,route,phase:rng()*2*PI,
   yaw:rng()*2*PI,hand:rng()<.5?-1:1,dry:0,visibility:1,vx:0,vz:0};
  if(speciesId===ray)swim(v);
  place(v,{land,seaLevel},0);
  visitors.push(v);
 }
 if(rng()<.32){
  const route=rng()*2*PI, location=rng(), d=-30-location*16, count=2+Math.floor(3*rng());
  // Put the inshore turn of the shared orbit over the outer meadow.
  // Choose habitat independently of which shellfish are currently alive.
  const outer=meadow.find(p=>seaLevel-p.bed>1);
  const edge=outer && meadow.filter(p=>p.d===outer.d && seaLevel-p.bed>1);
  const turn=edge?.[Math.floor(location*edge.length)];
  for(let i=0;i<count;i++){
   add(ray,d-i*1.22,mid-1.65*i,.38+.17*rng(),route,turn,i);
   visitors.at(-1).schoolSize=count;
  }
 }
 const cluster=mid+30*(rng()-.5);
 for(let i=0,n=1+Math.floor(rng()*4);i<n;i++)
  add(moon,-1-rng()*13,cluster+10*(rng()-.5),.065+.103*rng());
 if(rng()<.62)add('sea-nettle',-2-rng()*16,mid+38*(rng()-.5),.065+.065*rng());
 if(rng()<.22)add(sail,-.6-rng()*8,mid+36*(rng()-.5),.063+.066*rng());
 return visitors;
}

// Only older shoreline snapshots used a display threshold for encounters.
function inWaterway(v,ctx,previous){
 return ctx.habitatTravel?visitorPresent(v,ctx.ecology):previous;
}

// Store a short escape heading, never the shared sensory scratch record.
function evading(v,dt,ctx){
 v.escapeTime=max(0,(v.escapeTime??0)-dt);
 if(inWaterway(v,ctx,v.presence>.15&&v.visibility>.15)){
  const s=ctx.stimuli?.senseThreat(v,null,ctx.seaLevel);
  if(ctx.habitatTravel&&s?.threat>.18)respondToCue(v,v.attention,ctx.time,.18);
  if(!v.releaseAlarm&&s?.threat>.18){
   const dx=v.x-s.threatX,dz=v.z-s.threatZ;
   const angle=hypot(dx,dz)>.01?Math.atan2(dz,dx):v.yaw;
   v.escapeX=cos(angle);v.escapeZ=sin(angle);
   v.escapeTime=.55;
  }
 }
 if(v.releaseAlarm){
  advanceAlarm(v,dt);
  return true;
 }
 if(v.stamina<1)exert(v,0,dt);
 return v.escapeTime>0;
}

function swim(v){
 const u=16*sin(v.route), w=7*cos(v.route);
 v.x=v.homeX+ax*u+ix*w;
 v.z=v.homeZ+az*u+iz*w;
 v.yaw=Math.atan2(az*16*cos(v.route)-iz*7*sin(v.route),ax*16*cos(v.route)-ix*7*sin(v.route));
}

function place(v,ctx,dt){
 const bed=ctx.land.height(v.x,v.z), surface=level(ctx,v.x,v.z);
 const depth=surface-bed, r=v.size;
 v.bed=bed;
 v.surface=surface;
 v.datum=ctx.sea?.seaLevel??ctx.seaLevel;
 if(v.speciesId===ray){
  v.state='cruising';
  const cruising=bed+max(0,depth)*(.5+.13*sin(v.route*2+v.phase*.12));
  const dive=v.dive??0;
  v.y=cruising+(min(cruising,bed+r*.126)-cruising)*dive*dive*(3-2*dive);
  v.visibility=clamp((depth-.34)/.55,0,1);
  return;
 }
 // Two different clearances keep thin films from repeatedly lifting a bell.
 const afloat=depth>r*(v.state==='stranded'?.57:.19);
 v.state=afloat?'drifting':'stranded';
 // Exposure follows biological time. Damp sand and partial inundation slow
 // drying. Keep the original exposure units for saved visitor records.
 const exposure=ctx.elapsedHours==null?dt:ctx.elapsedHours/.08;
 v.dry=afloat?0:v.dry+exposure*clamp(-depth/.38,.08,1);
 const sailUp=v.speciesId===sail;
 v.y=afloat?(sailUp?surface+.045*r:bed+min(depth*.64,max(.05*r,depth-r*(1.55+.83*sin(v.phase*.43))))):bed+.079*r;
 if(!afloat)v.vx=v.vz=0;
}

// Keep the school moving together, dipping to feed over a passing prey bed.
// No target pointers survive a step or get serialized into the sector archive.
function forageRay(v,dt,ctx){
 if(!ctx.ecology)return;
 const other=bottomFood(ctx.ecology,gulfPassages[ray]);
 if(!ctx.scallops&&!other)return;
 v.guild=ray;
 v.energy=Math.max(0,(v.energy??.65)-dt*.003);
 v.satiation=Math.max(0,(v.satiation??.4)-dt*.012);
 let prey=null, nearest=2.5**2;
 if(inWaterway(v,ctx,v.presence>.5&&v.visibility>.5) && v.satiation<.8 && ctx.time>=(v.digestUntil??0)){
  const groups=other?[ctx.scallops,ctx.bedPrey]:[ctx.scallops];
  for(const group of groups)for(const p of group??[]){
   const d2=(p.x-v.x)**2+(p.z-v.z)**2;
   if(d2>=nearest || p.y>=v.surface || (p.visibility??1)<=.05 || !canHunt(v,p,ctx.ecology))continue;
   const score=d2/preyExposure(p,ctx.ecology);
   if(score<nearest){prey=p;nearest=score;}
  }
 }
 // Steer toward reachable prey while descending. Keep only a bounded
 // displacement from the school, so an interrupted dive rejoins smoothly.
 if(prey){
  const rate=-Math.expm1(-dt*1.6);
  const x=v.seekX+rate*(prey.x-v.x),z=v.seekZ+rate*(prey.z-v.z);
  const scale=Math.min(1,2.5/Math.max(.001,hypot(x,z)));
  v.seekX=x*scale;v.seekZ=z*scale;
 }
 v.dive=((v.dive??0)+(prey?dt*1.3:-dt*.6));
 v.dive=clamp(v.dive,0,1);
 if(v.dive>0)v.state='foraging';
 if(prey && nearest<v.size**2 && Math.abs(v.y-prey.y)<.22)consumePrey(v,prey,.25,ctx);
}

// Resolve the initial cohort even when the world opens paused.
export function syncVisitorPresence(v,eco,dt){
 // A school arrives together. Individual drifters occupy independent slots.
 if(eco?.drifters){
  const stock=eco.drifters[v.speciesId];
  v.foodSector=gulfSector(v);
  const {adult,young,supply}=stock?drifterSupply(eco,v,v.foodSector):{supply:visitorSupply(eco,v)};
  v.rank??=v.speciesId===ray?v.route/(2*PI):v.phase/(2*PI);
  if(v.consumedVisit&&v.consumedVisit===v.visit){v.presence=0;return 0;}
  const target=supply<=0?0:clamp((supply-v.rank)*10+.5,0,1);
  v.presence??=target;
  v.presence+=(target-v.presence)*(1-Math.exp(-dt*.7));
  if(stock){
   v.fullSize??=v.size;
   // The feathered edge of a slot can exceed the last occupied rank.
   // Never assign a catch to an absent stage, even during a fade.
   if(!supply)v.presence=0;
   v.stage=adult>0&&(!young||v.rank<adult)?'adult':'young';
   v.size=v.fullSize*(.68+.32*adult/(adult+young+.001));
   return target;
  }
 }
}

export function stepVisitors(visitors,dt,ctx,deferFish=false){
 if(!(dt>0))return;
 const heading=ctx.wind?.heading*PI/180;
 const windX=Number.isFinite(heading)?cos(heading)*ctx.wind.speed:ctx.windX??0;
 const windZ=Number.isFinite(heading)?sin(heading)*ctx.wind.speed:ctx.windZ??0;
 const eco=ctx.ecology;
 for(const v of visitors){
  if(v.carried)continue;
  if(v.state==='consumed'||v.state==='dried'){
   if(!(eco?.ecoHours>=v.consumedUntil))continue;
   // A new arrival needs water at its entry point and a funded local
   // cohort. Never plant a replacement on an exposed beach at low tide.
   if(level(ctx,v.homeX,v.homeZ)-ctx.land.height(v.homeX,v.homeZ)<=v.size*.19)continue;
   v.x=v.homeX; v.z=v.homeZ;
   if(syncVisitorPresence(v,eco,0)===0)continue;
   v.dry=v.vx=v.vz=v.digestUntil=v.captures=0;
   place(v,ctx,0);
  }
  syncVisitorPresence(v,eco,dt);
  if(v.speciesId===ray){
   if(v.consumedVisit&&v.consumedVisit===v.visit){v.presence=0;continue;}
   const x=v.x,z=v.z,released=v.releaseAlarm,escape=evading(v,dt,ctx);
   v.route+=dt*.047;
   v.phase+=dt*4.2;
   swim(v);
   // Ease back onto the school route instead of snapping to it.
   const recovery=Math.exp(-dt*.65);
   // A carried ray can be far from its old orbit. Start the burst at the
   // release site and ease the displacement away only after it escapes.
   if(released){
    v.offsetX=(x-v.x)/recovery-(v.seekX??0);
    v.offsetZ=(z-v.z)/recovery-(v.seekZ??0);
   }
   v.offsetX=(v.offsetX??0)*recovery+(escape?v.escapeX*dt*2*power(v):0);
   v.offsetZ=(v.offsetZ??0)*recovery+(escape?v.escapeZ*dt*2*power(v):0);
   v.seekX=(v.seekX??0)*recovery;
   v.seekZ=(v.seekZ??0)*recovery;
   v.x+=v.offsetX+v.seekX;v.z+=v.offsetZ+v.seekZ;
   v.vx=(v.x-x)/dt;v.vz=(v.z-z)/dt;
   if(escape||hypot(v.offsetX,v.offsetZ)+hypot(v.seekX,v.seekZ)>.01)v.yaw=Math.atan2(v.vz,v.vx);
   if(escape)v.dive=max(0,(v.dive??0)-dt*2);
   place(v,ctx,dt);
   if(escape)v.state='evading';
   else if(eco?.migration?.[ray]?.mass)forageRay(v,dt,ctx);
   continue;
  }
  const fromX=v.x,fromY=v.y,fromZ=v.z;
  const dtWet=v.state==='stranded'?0:dt;
  const sailing=v.speciesId===sail;
  if(v.pulseTime>0){
   v.phase+=dtWet*6*v.pulseTime;
   v.pulseTime=max(0,v.pulseTime-dt);
  }
  v.phase+=dtWet*(sailing?1.4:3.7+.25*v.hand);
  if(dtWet){
   const flow=ctx.sea?.flow?.(v.x,v.z);
   const shallow=clamp(1-(v.surface-v.bed)/.75,0,1);
   // Wave orbital flow omits the moving tidal datum. Separate the two
   // signals so that a slow ebb transports a floating animal with the
   // retreating waterline, without interpreting a crest as a change of tide.
   const datum=ctx.sea?.seaLevel??ctx.seaLevel;
   const change=v.datum==null||datum==null?0:datum-v.datum;
   const rise=clamp((level(ctx,v.x,v.z)-v.surface-change)/dt,-1,1);
   const wash=shallow*rise*(rise>0?2.6:1.35);
   let tideX=0,tideZ=0;
   if(change && shallow>0){
    // Invert the beach gradient for the local speed of a depth contour.
    // Limit transport on flats and when the user scrubs the clock.
    const dx=ctx.land.height(v.x+.5,v.z)-ctx.land.height(v.x-.5,v.z);
    const dz=ctx.land.height(v.x,v.z+.5)-ctx.land.height(v.x,v.z-.5);
    const slope=max(.035,hypot(dx,dz));
    const alongSlope=clamp(change/(dt*slope),-.48,.48)*shallow*(change<0?1.18:.48);
    tideX=dx/slope*alongSlope;
    tideZ=dz/slope*alongSlope;
   }
   const drag=drifterWindage(v.speciesId), slip=sailing?v.hand*.011:0;
   const response=1-Math.exp(-dt*(3+shallow*7));
   v.vx+=response*(.65*(flow?.x??0)+windX*drag-windZ*slip+ix*wash+tideX-v.vx);
   v.vz+=response*(.65*(flow?.z??0)+windZ*drag+windX*slip+iz*wash+tideZ-v.vz);
   v.x+=dt*v.vx; v.z+=dt*v.vz;
   if(hypot(v.vx,v.vz)>.025){
    const delta=Math.atan2(v.vz,v.vx)-v.yaw;
    v.yaw+=Math.atan2(sin(delta),cos(delta))*dt*1.6;
   }
  }
  place(v,ctx,dt);
  // Retire exported or desiccated visitors before admitting a new arrival.
  const range=hypot(v.x-v.homeX,v.z-v.homeZ);
  v.visibility=min(1,v.visibility+dt*.4,(46-range)/6,(180-v.dry)/22);
  const departed=range>=46||v.dry>=180;
  if(departed){
   const paid=v.dry>=180&&eco?.recordStranding?.(v.speciesId,v.stage,v.foodSector,v.presence);
   if(paid){
    // Publish the spent bell with the same worker transaction as the
    // litter credit. Only the physical residue passes to the shore solver.
    const remains=eco.jellyStrandings;
    if(remains&&(v.speciesId===moon||v.speciesId==='sea-nettle')){
     const {speciesId,x,z,yaw,size}=v;
     const share=min(1,paid/(drifterUnits(v.stage)*.001));
     const loss=eco.gelStock?.['wrack-gel'].loss??0;
     remains.push({serial:(remains.at(-1)?.serial??0)+1,speciesId,x,z,yaw,size,share,loss});
     if(remains.length>16)remains.shift();
    }
    // A dead animal cannot refloat or repeatedly spend the same slot.
    // Reuse the vacancy interval for predation, measured in ecosystem time.
    v.state='dried';
    v.visibility=v.presence=0;
    v.consumedUntil=eco.ecoHours+6;
    continue;
   }
   v.x=v.homeX-ix*6; v.z=v.homeZ-iz*6;
   v.vx=v.vz=v.dry=v.visibility=0;
   place(v,ctx,0);
  }
  const sweep=dtWet && !departed && Number.isFinite(fromY);
  v.stepX=sweep?v.x-fromX:0;
  v.stepY=sweep?v.y-fromY:0;
  v.stepZ=sweep?v.z-fromZ:0;
  if(!deferFish)interceptFish(v,ctx);
 }
}

// Local axes are forward, vertical and across. Keep a continuous disc profile
// on the ray and use backlighting with depth writes to avoid underwater halos.
export function drawVisitors(visitors,camera,limit,out,land,oval,span,physical=null,record,fishPixels=null,outside=null){
 for(const v of visitors){
  if(v.present===false||v.alive===false||outside?.(v))continue;
  const r=v.size, distance=camera?hypot(camera.x-v.x,camera.y-v.y,camera.z-v.z):0;
  const reach=min(limit, r*185);
  if(distance>=reach||v.visibility<=0)continue;
  const fade=v.visibility*(v.presence??(v.speciesId==='brief-squid'?0:1))*min(1,(reach-distance)/(.22*reach));
  if(fade<.001)continue;
  const detail=distance<r*52, close=distance<r*23;
  const fx=cos(v.bodyYaw??v.yaw),fz=sin(v.bodyYaw??v.yaw), p=v.phase;
  const dry=v.state==='stranded', uw=dry?0:1;
  const bed=dry&&land?land.height(v.x,v.z):v.bed;
  const feeding=!v.carried&&v.speciesId===ray?clamp(1-(v.y-v.bed-r*.126)/r,0,1):0;
  const first=out.length;
  function point(a,h,b){
   return [v.x+r*(fx*a-fz*b),(dry?bed+.079*r:v.y)+r*h,v.z+r*(fz*a+fx*b)];
  }
  function lobe(a,h,b,length,height,width,color,opacity=1,soft=.14,slope=0){
   const row=oval(out,...point(a,h,b),fx*r*length,0,fz*r*length,-fz*r*width,slope*r*width,fx*r*width,
    height/(width*hypot(1,slope)),...color,opacity*fade,soft,uw,.3,0,soft>=.42?.52:0);
   if(row&&v.speciesId===ray&&color[0]>.1){
    // Continuous normal across overlapping fin sections.
    const ny=1/hypot(1,slope);
    Object.assign(row,{nx:fz*slope*ny,ny,nz:-fx*slope*ny});
   }
   return row;
  }
  function line(from,to,width,color,opacity=.9,soft=.2){
   span(out,...from,...to,r*width,...color,opacity*fade,soft,uw,1,.32,0,soft>=.42?.3:0);
  }
  function squidEye(side,silver){
    lobe(.48,.04,side*.177,.105,.10,.047,silver);
    lobe(.51,.055,side*.212,.063,.061,.022,[.012,.017,.023]);
  }
  if(v.speciesId==='brief-squid'&&fishPixels!=null){
   drawBriefSquid(v,2*r*fishPixels/max(.01,distance),point,lobe,line,oval,out,fade,uw);
  }else if(v.speciesId==='brief-squid'){
   const contraction=.95+.05*cos(p),flesh=[.52,.34,.32],silver=[.49,.53,.53];
   lobe(-.22,0,0,.65,.20*contraction,.22*contraction,flesh,.93,.17);
   lobe(.48,0,0,.23,.17,.20,[.55,.42,.40]);
   if(detail)for(let i=0;i<13;i++){
    const a=i*2.39996,t=(i+.5)/13,profile=Math.sqrt(1-(2*t-1)**2);
    lobe(-.22+.99*(t-.5),.185*profile*Math.sin(a),.213*profile*Math.cos(a),
     .022+.01*(i%3),.015,.016,[.23,.095,.087],.82);
   }
   for(const side of [-1,1]){
    lobe(-.56,-.015,side*.21,.28,.036,.22,[.54,.38,.37],.78,.31,.25*side*sin(p*.6));
    const stripe=lobe(-.18,.125,side*.14,.45,.058,.071,silver,.94);
    if(stripe)stripe.squidIridophore=true;
    squidEye(side,silver);
   }
   // Taper the eight arms around the mouth. The longer feeding tentacles
   // extend toward prey and have a distinct terminal club.
   for(let i=0;i<8;i++){
    const a=i*PI/4,h=.135*sin(a),b=.15*cos(a),wave=.047*sin(p+i);
    const elbow=point(.88,h*1.27-.035,b*1.32);
    line(point(.60,h,b),elbow,.049,flesh);
    if(detail)line(elbow,point(1.10+.10*cos(3*a),h*.87-.12,b*1.21+wave),.026,flesh);
   }
   for(const side of [-1,1]){
    const reach=v.state==='pursuing baitfish'?1.57:1.16;
    line(point(.62,-.025,side*.08),point(reach,-.085,side*.11),.022,flesh);
    lobe(reach,-.085,side*.11,.085,.026,.036,flesh);
   }
  }else if(v.speciesId==='bluefish'||v.speciesId==='gulf-flounder'||v.speciesId==='spot'||v.speciesId==='atlantic-croaker'||v.speciesId==='striped-mullet'||v.speciesId==='gulf-menhaden'||v.speciesId==='scaled-sardine'){
   drawCoastalFish(out,v,2*r,fade,fishPixels?distance*150/(2*r*fishPixels):distance,oval);
   if(close&&v.speciesId==='atlantic-croaker')for(const side of [-1,1])for(let j=0;j<4;j++){
    const f=.784-.036*j,b=side*(.028+.009*j),y=-.16-.008*j;
    span(out,...point(f,y,b),...point(f-.045,y-.04+.004*j,b*1.18),
     r*.004,.616,.484,.316,fade,.03,1);
   }
   pitchFishLobes(out,first,v);
  }else if(v.speciesId===mackerel&&fishPixels!==null){
   drawCoastalFish(out,v,2*r,fade,fishPixels?distance*150/(2*r*fishPixels):distance,oval);
  }else if(v.speciesId===mackerel){
   const steel=[.06,.21,.26],silver=[.55,.68,.71],beat=.15*sin(p);
   lobe(.1,0,0,.84,.166,.11,silver);
   lobe(.06,.073,0,.76,.11,.098,steel);
   lobe(.18,-.063,0,.64,.111,.1,[.76,.82,.83]);
   line(point(-.37,0,0),point(-.85,0,beat),.068,silver);
   for(const side of [-1,1]){
    line(point(-.8,0,beat),point(-1.08,.24*side,beat*1.3),.047,steel);
    if(!detail)continue;
    lobe(.64,.027,.078*side,.035,.035,.018,[.01,.02,.025]);
    line(point(.31,0,.093*side),point(.01,-.09,.18*side),.032,steel);
    for(let i=0;i<7;i++){
     const a=.36-i*.105;
     lobe(a,.033+.023*sin(i*4),side*.11*Math.sqrt(1-((a-.1)/.84)**2),.035,.022,.009,[.81,.51,.08]);
    }
   }
  }else if(v.speciesId===ray){
   // Broad oscillating wings. Near the sand the downstroke shallows
   // and the tips cup upward while the cephalic lobes unfold to feed.
   const back=[.258,.175,.102], edge=[.169,.108,.062],n=detail?15:8;
   lobe(-.025,0,0,.465,.117,.295,back);
   lobe(.225,.019,0,.224,.122,.218,back);
   lobe(.015,-.066,0,.398,.061,.244,[.76,.7,.565]);
   lobe(-.407,.065,0,.112,.088,.022,edge);
   for(const side of [-1,1]){
    lobe(.411,-.009,.113*side,.156,.086,.113,back);
    lobe(.438,-.049-.046*feeding,.088*side,.105,.038,.076,[.52,.396,.249]);
    if(detail){
     lobe(.332,.06,.193*side,.071,.049,.043,back);
     const eye=lobe(.349,.079,.214*side,.031,.027,.026,[.017,.024,.019]);
     if(eye)eye.retroreflection=.32;
     lobe(.272,.079,.184*side,.044,.016,.028,edge);
    }
    for(let i=1;i<=n;i++){
     const t=i/n, wave=p-1.38*t;
     const beat=.42*(1-.76*feeding),bend=.21*feeding+beat*sin(wave);
     const h=t*t*bend, slope=2*t*bend-1.38*t*t*beat*cos(wave);
     const leading=.418-.32*t-.315*t*t;
     const trailing=-.425+.09*t+.10*t*t;
     lobe((leading+trailing)*.5,h,t*side*.965,(leading-trailing)*.49+.011,
      .092*(1-.92*t),Math.min(1.42/n,.043+.58*(1-t)),i===n?edge:back,1,.13,side*slope);
    }
   }
   let last=point(-.37,0,0);
   for(let i=1;i<=10;i++){
    const t=i/10,next=point(-.37-t*1.55,-.041*t,.089*t*t*sin(p*.46-4*t));
    const before=out.length;
    line(last,next,.006+.022*(1-t)**3,edge);
    if(out.length>before)Object.assign(out[before],{nx:0,ny:1,nz:0});
    last=next;
   }
   if(feeding>0&&land){
    for(let i=first;i<out.length;i++){
     const e=out[i];
     e.cy+=feeding*(land.height(e.cx,e.cz)-v.bed);
     e.bedAligned=1; // Keep the visitor primitive record numeric, including shallow passes.
    }
   }
  }else{
   drawDrifter(v,land,point,lobe,line,detail,close);
  }
  if(physical)seatPose(out,first,v,dry?land:physical,land);
  record?.(v,first,out.length);
 }
}

function bellProfile(point,p,radius,rise,pulse){
 return (a,t)=>{
  const q=t*PI*.5, fringe=t**6;
  const d=radius*sin(q)*(1+.023*fringe*cos(16*a));
  const h=rise*cos(q)+fringe*(.028*sin(8*a+p)+.019*cos(16*a)-.04*pulse);
  return point(d*cos(a),h,d*sin(a));
 };
}

// Keep the physical strands at full detail even when the view draws fewer.
function filaments(v,land,point,meridian){
 const lunar=v.speciesId===moon, sailing=v.speciesId===sail;
 const dry=v.state==='stranded', p=v.phase, r=v.size;
 const radius=.96-.115*(dry?0:sin(p));
 const drag=min(.8,hypot(v.vx,v.vz)*1.55);
 const clearance=max(.01,(v.y-v.bed)/r);
 // The oral arms are folded ribbons inside a separate curtain of fine filaments.
 return function trail(i,count,arm,steps,visit){
  const a=i*2*PI/count, seed=2.4*i+.6*v.hand;
  const length=(sailing?6.3:lunar?.92:arm?2.55:3.75)*(.78+.22*cos(seed));
  const spread=sailing?.16:arm?.15:radius;
  const x=sailing?-.32+.33*cos(a):spread*cos(a), z=spread*sin(a);
  let prev=arm||sailing?point(x,0,z):meridian(a,1);
  for(let j=1;j<=steps;j++){
   const t=j/steps, phase=p*.78+seed-7*t;
   const drop=t*length*(1-.32*drag), vertical=clearance*Math.tanh(drop/clearance);
   const aft=dry?length*t*.93:length*t*drag+(drop-vertical)*(.8+.16*cos(a));
   const flare=t*(sailing?.37:arm?.23:.14)+.085*sin(phase)*sin(t*PI);
   const curl=arm?.058*sin(phase*3):0;
   const next=point(x-aft+flare*cos(a)+.11*t*sin(phase)+curl,
    dry?-.079:-vertical,z+flare*sin(a)+.21*t*cos(phase)+.15*aft*sin(a)+curl*cos(a));
   if(dry||next[1]<v.bed+.12){
    const floor=land?.height(next[0],next[2])??v.bed;
    next[1]=(dry?floor:max(floor,next[1]))+.012*r;
   }
   const width=arm?.123+.046*cos(phase*2):sailing?.021:.012;
   if(visit(prev,next,width*(1-.63*t),t))return true;
   prev=next;
  }
 };
}

// Closest separation of a finite strand segment and the fish's last swim.
// Clamp both ends, including for parallel paths and fish holding still.
function separationSquared(a,b,f,dx,dy,dz){
 const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
 const u=a[0]-f.x,w=a[1]-f.y,q=a[2]-f.z;
 const aa=x*x+y*y+z*z, bb=x*dx+y*dy+z*dz, cc=dx*dx+dy*dy+dz*dz;
 const d=x*u+y*w+z*q,e=dx*u+dy*w+dz*q,den=aa*cc-bb*bb;
 const s=den>1e-18?clamp((bb*e-cc*d)/den,0,1):0;
 const t=cc>0?clamp((bb*s+e)/cc,0,1):0;
 const h=aa>0?clamp((bb*t-d)/aa,0,1):0;
 return (u+x*h-dx*t)**2+(w+y*h-dy*t)**2+(q+z*h-dz*t)**2;
}

function makeTrace(v,land){
 const fx=cos(v.yaw),fz=sin(v.yaw),pulse=sin(v.phase),r=v.size;
 const point=(a,h,b)=>[v.x+r*(fx*a-fz*b),v.y+r*h,v.z+r*(fz*a+fx*b)];
 return filaments(v,land,point,bellProfile(point,v.phase,.96-.115*pulse,(v.speciesId===moon?.34:.64)+.115*pulse,pulse));
}

function intersects(v,trace,hit){
 const sailing=v.speciesId===sail,count=sailing?8:v.speciesId===moon?0:12;
 for(let i=0;i<count;i++)if(trace(i,count,false,16,hit))return true;
 if(!sailing)for(let i=0;i<4;i++)if(trace(i,4,true,20,hit))return true;
 return false;
}

// Test once all sectors have moved, including animals crossing sector edges.
export function resolveDrifterMeals(drifters,ctx){
 if(ctx.paused||!ctx.ecology?.consumeDrifter)return;
 for(const v of drifters){
  if(v.speciesId!=='sea-nettle'||v.state!=='drifting'||!inWaterway(v,ctx,v.visibility>0&&v.presence>=.05)||
     ctx.time<(v.digestUntil??0))continue;
  let trace;
  for(const m of ctx.nearList?.('drifters',v)??drifters){
   if(m.speciesId!==moon||m.state!=='drifting'||!inWaterway(m,ctx,m.visibility>0&&m.presence>.05)||m.size>.8*v.size||
      Math.abs(m.x-v.x)>6*v.size||Math.abs(m.z-v.z)>6*v.size||Math.abs(m.y-v.y)>6*v.size)continue;
   trace??=makeTrace(v,ctx.land);
   if(!intersects(v,trace,(a,b,w)=>separationSquared(a,b,m,0,0,0)<=(w*v.size+.7*m.size)**2))continue;
   if(!ctx.ecology.consumeDrifter(m,v))continue;
   v.digestUntil=ctx.time+20;
   v.captures=(v.captures??0)+1;
   break;
  }
 }
}

export function interceptFish(v,ctx){
 const {ecology:eco,time=0,land}=ctx;
 if(!eco?.recordDrifterCapture||ctx.paused||v.state!=='drifting'||!inWaterway(v,ctx,v.visibility>0&&v.presence>=.05))return;
 const sailing=v.speciesId===sail,lunar=v.speciesId===moon,r=v.size;
 const potency=sailing?1:lunar?.18:.65;
 const limit=r*(sailing?.78:lunar?.09:.24), reach=r*(sailing?9:lunar?2:6);
 let trace;
 for(const f of ctx.nearList?.('forageFish',v)??[]){
  if(f.speciesId!=='baitfish'||f.carried||f.isPlaced||f.alive===false||!f.emerged||
     (ctx.habitatTravel?f.outOfHabitat:f.visibility<=.05)||!(f.len>0))continue;
  let dx=(f.swimFromX??f.x)-f.x,dy=(f.swimFromY??f.y)-f.y,dz=(f.swimFromZ??f.z)-f.z;
  if(dx*dx+dy*dy+dz*dz>1)dx=dy=dz=0;
  // Translate the old fish position into the current bell frame. This
  // sweeps the strands with the swell without counting shared drift twice.
  dx+=v.stepX; dy+=v.stepY; dz+=v.stepZ;
  const length=eco.baitfishBudget?.young?fishLength(f):f.len;
  const maturity=clamp(length/.045,0,1), notice=.025+.28*maturity, range=reach+notice;
  if(Math.abs(f.x-v.x)>range+Math.abs(dx)||Math.abs(f.z-v.z)>range+Math.abs(dz)||
     Math.abs(f.y-v.y)>range+Math.abs(dy)||f.y>level(ctx,f.x,f.z)||f.y<land.height(f.x,f.z))continue;
  trace??=makeTrace(v,land);
  let nearest=Infinity,awayX,awayZ;
  const contact=intersects(v,trace,(a,b,width)=>{
   const d2=separationSquared(a,b,f,dx,dy,dz),radius=width*r+.15*length;
   if(d2<nearest||d2<=radius*radius){
    nearest=d2;
    awayX=f.x-(a[0]+b[0])*.5;
    awayZ=f.z-(a[2]+b[2])*.5;
   }
   return d2<=radius*radius;
  });
  if(contact||nearest<notice*notice){
   const strength=contact?1:(1-Math.sqrt(nearest)/notice)*maturity*(.5+.5*potency);
   if(!(f.jellyUntil>time)||strength>=f.jellyRisk){
    const d=hypot(awayX,awayZ);
    f.jellyX=d>.0001?awayX/d:cos(f.yaw??0);
    f.jellyZ=d>.0001?awayZ/d:sin(f.yaw??0);
    f.jellyRisk=strength;
    f.jellyUntil=time+.32;
   }
  }
  if(!contact)continue;
  if(length>limit||time<(v.digestUntil??0)){
   if(!(time<(f.stingUntil??0))){
    f.state='evading';
    f.stateLabel='recoiling from a sting';
    f.stingUntil=time+1.6;
    f.stingDose=potency;
    f.energy=max(0,(f.energy??.7)-.025*potency);
   }
   continue;
  }
  const sector=f.foodSector??v.foodSector;
  const meal=.00012*(length/.065)**3;
  if(!eco.recordDrifterCapture(v.speciesId,v.stage,sector,meal,youngStage(eco,f)))continue;
  f.alive=false;
  f.visibility=0;
  f.deathCause='predation';
  v.digestUntil=time+2+10*length/limit;
  v.captures=(v.captures??0)+1;
 }
}

// Bell, canals and fringe all follow the same contracting meridian.
// Thin, overlapping strokes leave the water and internal folds visible.
function drawDrifter(v,land,point,lobe,line,detail,close){
 const lunar=v.speciesId===moon, sailing=v.speciesId===sail;
 const dry=v.state==='stranded', p=v.phase, r=v.size;
 const pulse=dry?0:sin(p), radius=.96-.115*pulse;
 const rise=dry?.085:(lunar?.34:.64)+.115*pulse;
 const milk=[.82,.95,1], lilac=[.62,.32,.84], blue=[.025,.09,.57];
 const tissue=sailing?[.13,.56,.98]:lunar?[.55,.86,.98]:[1,.72,.39];
 const pigment=sailing?blue:lunar?lilac:[.67,.135,.046];
 const stroke=(a,b,w,c,alpha)=>line(a,b,w,c,alpha,.56);
 const meridian=bellProfile(point,p,radius,rise,pulse);
 const trace=filaments(v,land,point,meridian);
 function trail(i,count,arm){
  trace(i,count,arm,close?arm?20:16:detail?9:4,(prev,next,width,t)=>{
   stroke(prev,next,width,arm?milk:i%3?pigment:tissue,arm?.47:.65);
   if(arm&&detail)stroke(prev,next,.025*(1-.55*t),lunar?lilac:tissue,.43);
  });
 }
 if(sailing){
  const n=close?22:detail?14:7, lift=dry?.45:1;
  const crest=t=>point(.95*t,lift*(.11+.51*(1-t*t)*(1-.36*t)+.016*cos(38*t)),
   v.hand*.105*(1-t*t));
  for(let i=0;i<(detail?8:3);i++)trail(i,detail?8:3,false);
  // Taper the gas bladder towards the trailing end and pleat the sail.
  lobe(-.16,.065*lift,0,.61,.214*lift,.24,tissue,.58,.54);
  lobe(.48,.036*lift,0,.39,.14*lift,.17,milk,.29,.57);
  for(let i=0;i<n;i++){
   const t=(i+.5)*2/n-1, u=1-t*t;
   const root=point(.91*t,.04*lift,0);
   stroke(root,crest(t),1.05/n,i%2?lilac:tissue,.32);
   stroke(crest(t-1/n),crest(t+1/n),.037,[1,.32,.62],.79);
   lobe(.9*t,-.024,0,1.22/n,.066*u+.021,.14*u+.026,blue,.55,.52);
   if(detail&&t<.24)lobe(.63*t,-.1-.047*sin(23*t),.067*cos(18*t),.059,.105*u,.054,
    i%2?blue:lilac,.63,.55);
  }
  return;
 }
 if(!lunar)for(let i=0;i<(detail?12:4);i++)trail(i,detail?12:4,false);
 for(let i=0;i<4;i++)trail(i,4,true);
 const n=close?48:detail?24:12;
 // A clear mantle over the canals, with a brighter scalloped margin.
 lobe(0,rise*.36,0,radius*.79,rise*.45,radius*.79,tissue,.45,.53);
 lobe(0,rise*.69,0,radius*.58,rise*.285,radius*.58,milk,.27,.53);
 for(let i=0;i<n;i++){
  const a=i*2*PI/n,b=(i+1)*2*PI/n;
  stroke(meridian(a,1),meridian(b,1),.036,milk,.44);
  if(detail)for(let j=2;j<=4;j++)
   stroke(meridian(a,(j-1)/4),meridian(a,j/4),.103,tissue,.14*24/n);
  if(close&&lunar)stroke(meridian(a,1),point(radius*cos(a)*1.025,-.09+.029*sin(7*a+p),radius*sin(a)*1.025),.013,milk,.43);
  if(detail&&i%(n/12)===0){
   for(let j=1;j<=6;j++)stroke(meridian(a,(j-1)/6),meridian(a,j/6),
    lunar?.009:.014+.014*sin(j*.49),lunar?milk:pigment,lunar?.35:.51);
  }
 }
 if(lunar){
  for(let i=0;i<4;i++){
   const a=i*PI*.5, ring=t=>{
    const q=.33-.155*cos(t), b=.126*sin(t);
    return point(radius*(q*cos(a)-b*sin(a)),rise*.8,radius*(q*sin(a)+b*cos(a)));
   };
   if(detail)for(let j=0;j<10;j++)stroke(ring(.55+j*.518),ring(.55+(j+1)*.518),.033,lilac,.67);
   else lobe(.31*cos(a),.8*rise,.31*sin(a),.13,.052,.13,lilac,.48,.56);
  }
 }
}

function presenceTarget(supply,rank){
 return supply>0?clamp((supply-rank)*10+.5,0,1):0;
}
// Survey the same slot a streamed sector will use, without buying an arrival or reviving a catch.
export function squidSurveyVisibility(v,eco,surface,bed){
 const cohort=eco.migration['brief-squid'];
 if(!cohort?.mass || v.consumedVisit===cohort.visits)return 0;
 const supply=passageSupply(eco,v,gulfSector(v));
 return funded(supply,v.rank)?presenceTarget(supply,v.rank)*hunterVisibility(surface-bed):0;
}
export function resolveSurveyedSquid(v,eco,surface,bed){
 if(squidSurveyVisibility(v,eco,surface,bed)<=.15)return false;
 // Evaluate the normal fade over the elapsed visit when cutting directly to its habitat.
 syncVisitorPresence(v,eco,eco.migration['brief-squid'].age*3600);
 v.bed=bed;v.surface=surface;
 v.visibility=hunterVisibility(surface-bed);
 v.y=clamp(v.y,bed+.13,surface-.12);
 return v.visibility*v.presence>=.15;
}
function hunterVisibility(depth){return clamp((depth-.32)*3,0,1);}
function visitorSupply(eco,v){
 const c=eco.migration?.[v.speciesId];
 if(!c?.mass)return 0;
 if(v.visit!==c.visits){
  v.visit=c.visits;
  v.digestUntil=0;
  v.consumedVisit=0;
  v.satiation=.4;
  v.energy=.65;
  v.dive=0;
 }
 return passageSupply(eco,v,v.foodSector);
}

const mackerel='spanish-mackerel';
export function seedMackerel(land,atShore,mid,rng){
 if(rng()>.34)return [];
 const route=rng()*2*PI, d=-11-6*rng();
 const schoolSize=3+Math.floor(3*rng());
 return Array.from({length:schoolSize},(_,i)=>{
  const [x,z]=atShore(land,d+.95*(rng()-.5),mid-.76*i+.32*(rng()-.5));
  return {speciesId:mackerel,guild:mackerel,schoolSize,homeX:x,homeZ:z,x,z,y:land.height(x,z)+.3,
   rank:route/(2*PI),route,depthOffset:.6*(rng()-.5),phase:rng()*2*PI,size:.22+.1*rng(),yaw:0,visibility:0,presence:0};
 });
}

export function seedBriefSquid(land,atShore,mid,rng){
 if(rng()>.55)return [];
 const d=-14-rng()*12,along=mid+18*(rng()-.5),route=rng()*2*PI,rank=rng();
 const sea=land.climate?.seaLevelOffset??0;
 const school=[];
 for(let i=0,count=1+Math.floor(rng()*3);i<count;i++){
  const [x,z]=atShore(land,d+rng()-.5,along+i*.45),bed=land.height(x,z);
  if(sea-bed<.38)continue;
  school.push({speciesId:'brief-squid',scientific:'Lolliguncula brevis',guild:'brief-squid',homeX:x,homeZ:z,
   x,y:bed+(sea-bed)*.53,z,bed,surface:sea,rank,route,phase:rng()*2*PI,size:.047+.026*rng(),
   depthOffset:.3*(rng()-.5),yaw:rng()*2*PI,visibility:1,state:'fin swimming'});
 }
 return school;
}

export function stepGulfHunters(school,dt,ctx,squidNeighbors=[]){
 if(!(dt>0))return;
 const eco=ctx.ecology;
 const straining=school[0]?.speciesId==='gulf-menhaden';
 const spot=school[0]?.speciesId==='spot';
 const pursuit=school[0]?.speciesId==='bluefish';
 const shoal=pursuit||straining||spot||school[0]?.speciesId==='striped-mullet'?
  school.map(v=>shoalIntent(v,school,pursuit?bluefishLane:straining?menhadenLane:spot?spotLane:undefined)):null;
 for(const [i,v] of school.entries()){
  if(v.carried)continue;
  v.foodSector=gulfSector(v);
  const supply=eco?visitorSupply(eco,v):0;
  if(v.consumedVisit && v.consumedVisit===v.visit){v.presence=0;continue;}
  const target=presenceTarget(supply,v.rank);
  v.presence??=target;
  v.presence+=(target-v.presence)*(1-Math.exp(-dt*.7));
  if(!target&&!v.releaseAlarm&&(ctx.habitatTravel||v.presence<.001))continue;
  const squid=v.speciesId==='brief-squid';
  if(squid&&eco?.migration?.['brief-squid']?.shelf)v.schoolSize??=school.length;
  const croaker=v.speciesId==='atlantic-croaker';
  const bottom=gulfPassages[v.speciesId]?.ambush;
  if(!bottom)v.route+=dt*(squid?.041:pursuit?bluefishPace:straining?menhadenPace:spot?spotPace:shoal?mulletPace:croaker?croakerPace:.085);
  v.satiation=max(0,v.satiation-.016*dt);
  const escape=evading(v,dt,ctx);
  const hunting=!ctx.paused && !escape && target && inWaterway(v,ctx,v.presence>.5&&v.visibility>.5) && v.satiation<.8 &&
   ctx.time>=v.digestUntil && (bottom||hypot(v.x-v.homeX,v.z-v.homeZ)<19);
  if(pursuit){chaseSchool(v,dt,ctx,escape,hunting,consumePrey,shoal[i]);continue;}
  if(bottom){ambush(v,dt,ctx,escape,hunting,consumePrey);continue;}
  if(straining){swimMenhaden(v,dt,ctx,escape,hunting,shoal[i]);continue;}
  if(croaker||spot){swimCroaker(v,dt,ctx,escape,hunting,consumePrey,shoal?.[i]);continue;}
  if(shoal){swimMullet(v,dt,ctx,escape,hunting,shoal[i]);continue;}
  let prey=hunting && ctx.fishNeighborhood?.closestBait(v,squid?1.15:3.2,squid?1.15*v.size:Infinity);
  // A nearby exposed squid is an alternative when the bait school is out of reach.
  if(hunting && !prey && !squid){
   let reach=1.15;
   for(const candidate of squidNeighbors){
    if(candidate.carried||candidate.consumedVisit||!inWaterway(candidate,ctx,candidate.presence*candidate.visibility>.5))continue;
    const dist=hypot(v.x-candidate.x,v.y-candidate.y,v.z-candidate.z);
    if(dist<reach){prey=candidate;reach=dist;}
   }
  }
  const u=(squid?4.6:16)*sin(v.route),w=(squid?1.2:3)*cos(v.route);
  const dx=escape?v.escapeX:(prey?prey.x:v.homeX+ax*u+ix*w)-v.x;
  const dz=escape?v.escapeZ:(prey?prey.z:v.homeZ+az*u+iz*w)-v.z;
  const turn=Math.atan2(dz,dx)-v.yaw;
  v.yaw+=Math.atan2(sin(turn),cos(turn))*(1-Math.exp(-dt*5));
  const speed=escape?power(v)*(squid?1.3:3.6):squid?(prey?.75:.20+.07*cos(v.phase)):(prey?3.6:1.8);
  const travel=min(hypot(dx,dz),dt*speed);
  v.state=escape?(squid?'jetting away':'evading'):prey?.speciesId==='brief-squid'?'pursuing squid':prey?'pursuing baitfish':squid?'fin swimming':'cruising';
  v.vx=cos(v.yaw)*travel/dt;v.vz=sin(v.yaw)*travel/dt;
  v.x+=travel*cos(v.yaw);
  v.z+=travel*sin(v.yaw);
  v.phase+=dt*(squid?(escape?12:4):8)+travel*4;
  v.bed=ctx.land.height(v.x,v.z);
  v.surface=level(ctx,v.x,v.z);
  const depth=v.surface-v.bed;
  v.visibility=hunterVisibility(depth);
  const y=prey?prey.y:v.surface-min(depth*(.52+(v.depthOffset??0)*.45),1.4+.45*sin(2*v.route+v.rank)+(v.depthOffset??0));
  v.y=clamp(v.y+(y-v.y)*(1-Math.exp(-dt*3)),v.bed+.13,v.surface-.12);
  if(squid){
   const posture=v.yaw+(escape?PI:0);
   const diff=posture-(v.bodyYaw??v.yaw);
   v.bodyYaw=(v.bodyYaw??v.yaw)+Math.atan2(sin(diff),cos(diff))*(1-Math.exp(-6*dt));
   if(ctx.smallBedWildlife)stepArms(v,dt,ctx.sea?.flow?.(v.x,v.z),
    escape?{x:v.x-dx,z:v.z-dz}:prey);
  }
  if(prey && inWaterway(v,ctx,v.visibility>.5) && hypot(prey.x-v.x,prey.z-v.z,prey.y-v.y)<v.size+.08){
   if(prey.speciesId==='brief-squid'){
    const site=eco?.migration?.['brief-squid']?.shelf?gulfSector(prey):v.foodSector;
    if(catchBriefSquid(eco,.000008,site)>0){
     prey.consumedVisit=prey.visit;prey.presence=0;
     v.satiation=min(1,v.satiation+.12);v.energy=min(1,v.energy+.042);
     v.digestUntil=ctx.time+3;v.captures=(v.captures??0)+1;
    }
   }else consumePrey(v,prey,.12,ctx);
  }
 }
}

// Historical mackerel fixtures use the original entry point.
export {stepGulfHunters as stepMackerel};
