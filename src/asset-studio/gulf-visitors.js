import {FAUNA_SECTOR_M,localStock} from './coastal-food.js';
import {passages} from './coastal-migration.js';
import {canHunt} from './coastal-diets.js';
import {consumePrey} from './coastal-ai.js';
import {INLAND_DIR_X as ix, INLAND_DIR_Z as iz, ALONG_DIR_X as ax, ALONG_DIR_Z as az} from './coastal-climate.js';

const {sin,cos,max,min,hypot,PI}=Math;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
const ray='cownose-ray', sail='portuguese-man-o-war', moon='moon-jelly';
const level=(ctx,x,z)=>ctx.sea?.height?.(x,z)??ctx.seaLevel;

// A finite visiting cohort per stretch of open Gulf, separate from resident
// breeding slots. Each school shares a sweeping route across the shelf.
export function seedVisitors(land,atShore,mid,rng){
 const visitors=[], seaLevel=land.climate?.seaLevelOffset??0;
 function add(speciesId,d,along,size,route=0){
  const [x,z]=atShore(land,d,along);
  const v={speciesId,x,z,size,homeX:x,homeZ:z,route,phase:rng()*2*PI,
   yaw:rng()*2*PI,hand:rng()<.5?-1:1,dry:0,visibility:1,vx:0,vz:0};
  if(speciesId===ray)swim(v);
  place(v,{land,seaLevel},0);
  visitors.push(v);
 }
 if(rng()<.32){
  const route=rng()*2*PI, d=-30-rng()*16, count=2+Math.floor(3*rng());
  for(let i=0;i<count;i++)add(ray,d-i*1.22,mid-1.65*i,.38+.17*rng(),route);
 }
 const cluster=mid+30*(rng()-.5);
 for(let i=0,n=1+Math.floor(rng()*4);i<n;i++)
  add(moon,-1-rng()*13,cluster+10*(rng()-.5),.065+.103*rng());
 if(rng()<.62)add('sea-nettle',-2-rng()*16,mid+38*(rng()-.5),.065+.065*rng());
 if(rng()<.22)add(sail,-.6-rng()*8,mid+36*(rng()-.5),.063+.066*rng());
 return visitors;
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
 v.dry=afloat?0:v.dry+dt;
 const sailUp=v.speciesId===sail;
 v.y=afloat?(sailUp?surface+.045*r:bed+min(depth*.64,max(.05*r,depth-r*(1.55+.83*sin(v.phase*.43))))):bed+.079*r;
 if(!afloat)v.vx=v.vz=0;
}

// Keep the school moving together, dipping to feed over a passing shell bed.
// No target pointers survive a step or get serialized into the sector archive.
function forageRay(v,dt,ctx){
 if(!ctx.ecology||!ctx.scallops)return;
 v.guild=ray;
 v.energy=Math.max(0,(v.energy??.65)-dt*.003);
 v.satiation=Math.max(0,(v.satiation??.4)-dt*.012);
 let prey=null, nearest=2.5**2;
 if(v.presence>.5 && v.visibility>.5 && v.satiation<.8 && ctx.time>=(v.digestUntil??0)){
  for(const p of ctx.scallops){
   const d2=(p.x-v.x)**2+(p.z-v.z)**2;
   if(d2<nearest && p.y<v.surface && canHunt(v,p,ctx.ecology)){
    prey=p;nearest=d2;
   }
  }
 }
 v.dive=((v.dive??0)+(prey?dt*1.3:-dt*.6));
 v.dive=clamp(v.dive,0,1);
 if(v.dive>0)v.state='foraging';
 if(prey && nearest<v.size**2 && Math.abs(v.y-prey.y)<.22)consumePrey(v,prey,.25,ctx);
}

export function stepVisitors(visitors,dt,ctx){
 if(!(dt>0))return;
 const heading=ctx.wind?.heading*PI/180;
 const windX=Number.isFinite(heading)?cos(heading)*ctx.wind.speed:ctx.windX;
 const windZ=Number.isFinite(heading)?sin(heading)*ctx.wind.speed:ctx.windZ;
 const eco=ctx.ecology;
 for(const v of visitors){
  // A school arrives together. Individual drifters occupy independent slots.
  if(eco?.drifters){
   const stock=eco.drifters[v.speciesId];
   v.foodSector='gulf:'+Math.floor((ax*v.x+az*v.z)/FAUNA_SECTOR_M);
   const adult=stock && localStock(eco,v.speciesId+'.adult',v.foodSector);
   const young=stock && localStock(eco,v.speciesId+'.young',v.foodSector);
   const supply=stock?adult+.55*young:
    visitorSupply(eco,v,'benthicMollusks');
   v.rank??=v.speciesId===ray?v.route/(2*PI):v.phase/(2*PI);
   const target=supply<=0?0:clamp((supply-v.rank)*10+.5,0,1);
   v.presence??=target;
   v.presence+=(target-v.presence)*(1-Math.exp(-dt*.7));
   if(stock){
    v.fullSize??=v.size;
    v.stage=v.rank<adult?'adult':'young';
    v.size=v.fullSize*(.68+.32*adult/(adult+young+.001));
   }
  }
  if(v.speciesId===ray){
   v.route+=dt*.047;
   v.phase+=dt*4.2;
   swim(v);
   place(v,ctx,dt);
   if(eco?.migration?.[ray]?.mass)forageRay(v,dt,ctx);
   continue;
  }
  const dtWet=v.state==='stranded'?0:dt;
  const sailing=v.speciesId===sail;
  v.phase+=dtWet*(sailing?1.4:3.7+.25*v.hand);
  if(dtWet){
   const flow=ctx.sea?.flow?.(v.x,v.z);
   const shallow=clamp(1-(v.surface-v.bed)/.75,0,1);
   const rise=clamp((level(ctx,v.x,v.z)-v.surface)/dt,-1,1);
   const wash=shallow*rise*(rise>0?2.6:1.35);
   const drag=sailing?.036:.009, slip=sailing?v.hand*.011:0;
   const response=1-Math.exp(-dt*(3+shallow*7));
   v.vx+=response*(.65*(flow?.x??0)+windX*drag-windZ*slip+ix*wash-v.vx);
   v.vz+=response*(.65*(flow?.z??0)+windZ*drag+windX*slip+iz*wash-v.vz);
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
  if(v.visibility<=0){
   if(v.dry>=180)eco?.recordStranding?.(v.speciesId,v.stage,v.foodSector,v.presence);
   v.x=v.homeX-ix*6; v.z=v.homeZ-iz*6;
   v.vx=v.vz=v.dry=v.visibility=0;
   place(v,ctx,0);
  }
 }
}

// Local axes are forward, vertical and across. Keep a continuous disc profile
// on the ray and use backlighting with depth writes to avoid underwater halos.
export function drawVisitors(visitors,camera,limit,out,land,oval,span){
 for(const v of visitors){
  const r=v.size, distance=camera?hypot(camera.x-v.x,camera.y-v.y,camera.z-v.z):0;
  const reach=min(limit, r*185);
  if(distance>=reach||v.visibility<=0)continue;
  const fade=v.visibility*(v.presence??1)*min(1,(reach-distance)/(.22*reach));
  if(fade<.001)continue;
  const detail=distance<r*52, close=distance<r*23;
  const fx=cos(v.yaw),fz=sin(v.yaw), p=v.phase;
  const dry=v.state==='stranded', uw=dry?0:1;
  const bed=dry&&land?land.height(v.x,v.z):v.bed;
  const feeding=v.speciesId===ray?clamp(1-(v.y-v.bed-r*.126)/r,0,1):0;
  const first=out.length;
  function point(a,h,b){
   return [v.x+r*(fx*a-fz*b),(dry?bed+.079*r:v.y)+r*h,v.z+r*(fz*a+fx*b)];
  }
  function lobe(a,h,b,length,height,width,color,opacity=1,soft=.14,slope=0){
   const row=oval(out,...point(a,h,b),fx*r*length,0,fz*r*length,-fz*r*width,slope*r*width,fx*r*width,
    height/(width*hypot(1,slope)),...color,opacity*fade,min(.38,soft),uw,.3,0,soft>=.42?.52:0);
   if(row&&v.speciesId===ray&&color[0]>.1){
    // Continuous normal across overlapping fin sections.
    const ny=1/hypot(1,slope);
    Object.assign(row,{nx:fz*slope*ny,ny,nz:-fx*slope*ny});
   }
  }
  function line(from,to,width,color,opacity=.9,soft=.2){
   span(out,...from,...to,r*width,...color,opacity*fade,min(.35,soft),uw,1,.32,0,soft>=.42?.3:0);
  }
  if(v.speciesId===mackerel){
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
   continue;
  }
  if(v.speciesId===ray){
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
     lobe(.349,.079,.214*side,.031,.027,.026,[.023,.016,.011]);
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
     e.bedAligned=true;
    }
   }
   continue;
  }
  const sailing=v.speciesId===sail, lunar=v.speciesId===moon;
  const pigment=sailing?[.12,.08,.51]:lunar?[.67,.49,.78]:[.73,.238,.059];
  const body=sailing?[.07,.47,.85]:lunar?[.69,.89,.95]:[.98,.67,.335];
  const pulse=dry?0:sin(p), w=1-.12*pulse, h=dry?.09:(lunar?.29:.52)+.092*pulse;
  if(sailing){
   lobe(0,0,0,1,.25,.265,body,.81,.48);
   lobe(0,-.09,0,.96,.13,.29,pigment,.79,.48);
   for(let i=-5;i<=5;i++){
    const t=i/5;
    lobe(.79*t,(.2+.21*(1-t*t))*(dry?.32:1),0,.135,(.08+.245*(1-t*t))*(dry?.3:1),.062,
     i%2?pigment:[.55,.24,.75],.57,.53);
   }
  }else{
   lobe(0,h*.18,0,w*.89,h*.74,w*.89,body,.68,.45);
   lobe(0,h*.64,0,w*.7,h*.45,w*.7,body,.39,.56);
   const n=detail?22:10;
   for(let i=0;i<n;i++){
    const t=2*PI*i/n, t2=t+2*PI/n;
    const rim=a=>point(.94*w*cos(a),-.06*h+.029*sin(8*a),.94*w*sin(a));
    line(rim(t),rim(t2),.047,body,.68,.48);
    if(!lunar&&detail&&i%2===0){
     let last=point(.11*w*cos(t),1.24*h,.11*w*sin(t));
     for(let j=1;j<=5;j++){
      const q=j*PI/10, u=1.04*w*sin(q);
      const next=point(u*cos(t),1.24*h*cos(q),u*sin(t));
      line(last,next,.034,pigment,.67,.39);
      last=next;
     }
    }
   }
   if(lunar&&detail)for(let i=0;i<4;i++){
    const t=i*PI/2;
    const ring=a=>point(w*(.335*cos(t)+.147*cos(a+t)),1.16*h,w*(.335*sin(t)+.147*sin(a+t)));
    for(let j=0;j<7;j++)line(ring(.41+j*.78),ring(.41+(j+1)*.78),.042,pigment,.76,.5);
   }
  }
  // The submerged trail streams aft. On contact it fans over the actual
  // terrain instead of penetrating the beach or hanging vertically in air.
  const count=sailing?6:lunar?4:11, n=close?13:detail?8:4;
  const drag=min(.85,hypot(v.vx,v.vz)*1.9);
  const clearance=max(.01,(v.y-v.bed)/r);
  for(let i=0;i<(detail?count:3);i++){
   const a=i*2.4, spread=sailing?.17:lunar?.23:.66;
   const len=(sailing?7:lunar?1.2:3.9)*(.76+.24*cos(i*9));
   let last=point(spread*cos(a),0,spread*sin(a));
   for(let j=1;j<=n;j++){
    const t=j/n, bend=sin(a+p-7*t)*t*.19;
    const drop=t*len*(1-.38*drag);
    const vertical=clearance*Math.tanh(drop/clearance);
    const aft=dry?len*t*.91:len*t*drag+(drop-vertical)*(.8+.19*cos(a));
    const next=point(spread*cos(a)-aft+bend,dry?-.079:-vertical,
     spread*sin(a)+t*(.42*sin(a)+.14*sin(p-6*t+i))+.19*aft*sin(a));
    if(dry||next[1]<v.bed+.12){
     const floor=land?.height(next[0],next[2])??v.bed;
     next[1]=dry?floor:max(floor,next[1]);
    }
    next[1]+=r*.024;
    line(last,next,(lunar?.11:i%3===0?.054:.029)*(1-.6*t),i%3===0?body:pigment,.71,.47);
    last=next;
   }
  }
 }
}

function visitorSupply(eco,v,prey){
 const c=eco.migration?.[v.speciesId];
 if(!c?.mass)return 0;
 if(v.visit!==c.visits){
  v.visit=c.visits;
  v.digestUntil=0;
  v.satiation=.4;
  v.energy=.65;
  v.dive=0;
 }
 const route=passages[v.speciesId];
 return Math.sqrt(max(0,localStock(eco,prey,v.foodSector)-.02)/route.typical)*min(1,c.mass/route.size);
}

const mackerel='spanish-mackerel';
export function seedMackerel(land,atShore,mid,rng){
 if(rng()>.34)return [];
 const route=rng()*2*PI, d=-11-6*rng();
 return Array.from({length:3+Math.floor(3*rng())},(_,i)=>{
  const [x,z]=atShore(land,d+.95*(rng()-.5),mid-.76*i+.32*(rng()-.5));
  return {speciesId:mackerel,guild:mackerel,homeX:x,homeZ:z,x,z,y:land.height(x,z)+.3,
   rank:route/(2*PI),route,depthOffset:.6*(rng()-.5),phase:rng()*2*PI,size:.22+.1*rng(),yaw:0,visibility:0,presence:0};
 });
}

export function stepMackerel(school,dt,ctx){
 const eco=ctx.ecology;
 for(const v of school){
  v.foodSector='gulf:'+Math.floor((ax*v.x+az*v.z)/FAUNA_SECTOR_M);
  const supply=eco?visitorSupply(eco,v,'baitfish'):0;
  const target=supply>0?clamp((supply-v.rank)*10+.5,0,1):0;
  v.presence+=(target-v.presence)*(1-Math.exp(-dt*.7));
  if(v.presence<.001 && !target)continue;
  v.route+=dt*.085;
  v.satiation=max(0,v.satiation-.016*dt);
  const hunting=target && v.presence>.5 && v.visibility>.5 && v.satiation<.8 &&
   ctx.time>=v.digestUntil && hypot(v.x-v.homeX,v.z-v.homeZ)<19;
  const prey=hunting && ctx.fishNeighborhood?.closestBait(v,3.2);
  const u=16*sin(v.route),w=3*cos(v.route);
  const dx=(prey?prey.x:v.homeX+ax*u+ix*w)-v.x;
  const dz=(prey?prey.z:v.homeZ+az*u+iz*w)-v.z;
  const turn=Math.atan2(dz,dx)-v.yaw;
  v.yaw+=Math.atan2(sin(turn),cos(turn))*(1-Math.exp(-dt*5));
  const travel=min(hypot(dx,dz),dt*(prey?3.6:1.8));
  v.x+=travel*cos(v.yaw);
  v.z+=travel*sin(v.yaw);
  v.phase+=dt*8+travel*4;
  v.bed=ctx.land.height(v.x,v.z);
  v.surface=level(ctx,v.x,v.z);
  const depth=v.surface-v.bed;
  v.visibility=clamp((depth-.32)*3,0,1);
  const y=prey?prey.y:v.surface-min(depth*(.52+(v.depthOffset??0)*.45),1.4+.45*sin(2*v.route+v.rank)+(v.depthOffset??0));
  v.y=clamp(v.y+(y-v.y)*(1-Math.exp(-dt*3)),v.bed+.13,v.surface-.12);
  if(prey && v.visibility>.5 && hypot(prey.x-v.x,prey.z-v.z,prey.y-v.y)<v.size+.08)
   consumePrey(v,prey,.12,ctx);
 }
}
