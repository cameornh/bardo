import {fitValves,incomingFilter,pumpSand} from './burrowing-valves.js';
import {randomSequence} from './family.js';
import {coastalDatum,gulfTideState} from './coastal-climate.js';
import {browseInterval,shelfTides,surveyDay,encounter} from './shelf-tides.js';
import {solidBelow,sinkOnShelf} from './intertidal-settlement.js';
import {filtrationCapacity} from './coastal-mollusks.js';
import {waterFood,clearance,assimilate} from './eastern-oyster.js';
import {huntValves,whelkStock} from './whelk-forage.js';

const {sin,cos,min,max,hypot,PI}=Math;
const clamp=x=>max(0,min(1,x));
const salt=s=>clamp((s-.44)/.36);
const clam={speciesId:'southern-quahog',commonName:'Southern quahog',scientific:'Mercenaria campechiensis'};
const snail={speciesId:'lightning-whelk',commonName:'Lightning whelk',scientific:'Sinistrofulgur sinistrum'};
const residence=144,weathering=72;

// A survey of exposed patches, open to older animals from the surrounding
// bed. Residence measures turnover of the visible layer, not a lifespan.
// Keep imports and exports separate from consumption inside the patch.
export function sandResident(site,seed,filter,x,z,bedY){
 const rng=randomSequence(seed^0x1eb21),rank=rng(),len=filter?.053+.054*rank:.098+.084*rank;
 const height=len*(filter?.81:.64),width=len*(filter?.59:.56);
 const massStock=(filter?.055*len**3:whelkStock(len))*(.55+.37*rng());
 return {...(filter?clam:snail),id:site.id+':'+site.count,baseId:site.id,
  alive:true,carried:false,emerged:true,visibility:1,cement:false,sandShell:true,siphons:filter,
  x,z,bedY,y:bedY+.5*height,nx:0,ny:1,nz:0,yaw:2*PI*rng(),phase:2*PI*rng(),
  rank,len,height,width,densityKgM3:filter?1590:1380,massStock,capacity:len,
  wet:1,alarm:0,age:0,life:-Math.log1p(-rng())*990,exit:residence*(.5+.5*rng()),
  burial:0,openness:0,extend:0,neck:0,contact:0,state:'settling',stateLabel:'settling on the bed'};
}

// A shell lag resists excavation. The supporting sand beneath an overwash
// sheet is accessible only in the uncut portion of the bed.
function yieldingDepth(f){
 return f?(f.sheet??0)+(1-(f.cut??0))*((f.shoal??0)+.32):.32;
}

function recruit(bed,list,land,water,surface,h,cuts,day,history){
 if(!bed?.sites.length||!h)return;
 const oxygen=filtrationCapacity(water.oxygen);
 if(!oxygen)return;
 for(const site of bed.sites){
  const mark=encounter(site,site.seed,14657,h*.074*oxygen,day);
  if(mark==null)continue;
  const rng=randomSequence(mark^0x3a91),angle=2*PI*rng(),r=.55*Math.sqrt(rng());
  const x=site.x+r*cos(angle),z=site.z+r*sin(angle),y=land.height(x,z);
  const level=surface({x,z,y}),depth=level-y;
  if(depth<.15||depth>3.4||solidBelow(land,x,z,level,y,cuts)>y)continue;
  const env=land.environment?.(x,z,y),saline=salt(env?.salinity??1);
  if(rng()>saline*clamp(1-(env?.slope??0)*3))continue;
  const filter=rng()<.79;
  const a=sandResident(site,mark,filter,x,z,y);
  const facies=filter&&land.sedimentAt?.(x,z);
  const soft=filter?yieldingDepth(facies):0;
  const shape=filter&&incomingFilter(facies,saline,rng());
  if(shape)fitValves(a,shape);
  if(filter&&(!water.algae||soft<a.height*.33))continue;
  if(list.some(p=>p.sandShell&&hypot(x-p.x,z-p.z)<.49*(a.len+p.len)))continue;
  history?.set(a,{soft,marine:saline});
  bed.imported+=a.massStock;
  list.push(a);
 }
}

function settle(a,land,level,dt,cuts){
 if(a.carried||a.falling){
  a.burial=0;
  sinkOnShelf(a,dt,land,a.y<level,cuts,{nx:0,ny:1,nz:0,tile:null});
  return;
 }
 const bottom=land.height(a.x,a.z);
 if(bottom===a.bedY&&!cuts)return;
 const y=solidBelow(land,a.x,a.z,a.y+.5*a.height,bottom,cuts);
 // A deposited layer covers the shell. If a cut removes the support
 // below it, the same free sinking law takes over as after release.
 const depth=y-a.y+.5*a.height;
 if(depth< -1e-6){
  a.falling=true;
  sinkOnShelf(a,dt,land,a.y<level,cuts);
 }else{
  a.bedY=y;a.burial=max(0,depth);
 }
}

// Valve gape drives the paired siphons. A buried clam can still pump if
// their ends clear the sediment and remain submerged. The foot does work
// against yielding grains only while wet, aerated and in contact.
function digAndFilter(a,land,level,water,h,dt,habitat){
 const L=a.len,grounded=!a.falling&&!a.carried;
 const marine=habitat?.marine??salt(land.environment?.(a.x,a.z,a.bedY)?.salinity??1);
 const waterline=grounded?a.bedY:a.y-.5*a.height;
 const wet=clamp((level-waterline)/a.height)*marine;
 const active=grounded?wet*filtrationCapacity(water.oxygen)*clamp(1-3*a.alarm):0;
 const soft=habitat?.soft??(grounded&&a.bedY<=land.height(a.x,a.z)+1e-6?yieldingDepth(land.sedimentAt?.(a.x,a.z)):0);
 if(a.infauna)return pumpSand(a,soft,wet,water,level,dt,h);
 const goal=min(soft,a.height*(.48+.42*a.rank));
 const stroke=max(0,goal-a.burial)*-Math.expm1(-active*h*.8);
 a.burial+=stroke;
 a.y-=stroke;
 const blocked=a.y+.58*L<=a.bedY;
 const flow=blocked||!grounded?0:wet*clamp((level-a.y-.48*L)/(.10*L));
 const demand=clearance(a,dt,h,water,flow);
 a.extend+=(a.openness-a.extend)*-Math.expm1(-dt*3.8);
 if(stroke>h*.01*L){a.state='digging';a.stateLabel='burrowing into the sand';}
 return {a,demand,buried:blocked,work:.01*.055*L**2*stroke};
}

function remains(a){
 a.emptyShell=a.loose=true;
 a.exportAt=a.age+weathering;
 a.state='empty';a.stateLabel='empty shell';
 a.massStock=0;a.extend=a.contact=0;
 a.attention=null;
 if(a.infauna)Object.assign(a.infauna,{foot:0,anchor:0,squeeze:0,fluid:0});
 a.openness=a.siphons?1:0;
}

// Stage demands so attached and buried filters share one finite withdrawal.
// The replay uses the same steps under the pre-survey food boundary.
export function prepareSand(rec,land,water,surface,h,dt,cuts,day,history){
 const list=rec.encrusters,bed=rec.sandBed;
 recruit(bed,list,land,water,surface,h,cuts,day,history);
 const filters=[],hunters=[];
 let demand=0,n=0;
 for(const a of list){
  if(!a.sandShell){list[n++]=a;continue;}
  if(!a.carried&&!a.falling&&a.age>=(a.exportAt??a.exit)){
   bed.exported+=a.massStock;
   continue;
  }
  list[n++]=a;
  const level=surface(a);
  if(!history)settle(a,land,level,dt,cuts);
  if(a.emptyShell){a.age+=h;a.wet=clamp((level-a.y)/a.height+.5);continue;}
  if(!a.siphons){hunters.push({a,level});continue;}
  const v=digAndFilter(a,land,level,water,h,dt,history?.get(a));
  filters.push(v);demand+=v.demand;
 }
 list.length=n;
 return {hunters,filters,demand};
}

export function feedSand(batch,land,water,h,dt,cuts,ration,neighbors=[]){
 const {filters,hunters}=batch;
 let waste=0;
 for(const v of filters)waste+=assimilate(v.a,h,ration*v.demand,v.buried,v.work);
 if(hunters.length){
  const prey=filters.map(v=>v.a);
  for(const v of neighbors)if(!v.buried)prey.push(v.a);
  for(const {a,level} of hunters){
   waste+=huntValves(a,prey,water,land,level,h,dt,cuts);
   if(!a.alive)remains(a);
  }
 }
 for(const {a} of filters)if(!a.alive)remains(a);
 return waste;
}

export const sandSurvey=()=>({sites:[],imported:0,exported:0});
export function seedSand(rec,land,eco,key){
 const bed=rec.sandBed=sandSurvey();
 const seed=land.seed^Math.imul(42379,rec.sectorIdx)^0x7a124;
 const rng=randomSequence(seed);
 const plots=rec.seagrass.filter(p=>p.bed<-.25&&p.bed>-3.1);
 for(let i=0;i<3&&plots.length;i++){
  const [p]=plots.splice(Math.floor(rng()*plots.length),1);
  bed.sites.push({id:key+':sand:'+i,x:p.x,z:p.z,count:0,seed:seed^Math.imul(i+1,77213)});
 }
 if(!bed.sites.length)return;
 const water=waterFood(eco,key),patch={sandBed:bed,encrusters:[]};
 // Allow an extra residence for earlier hunters and their prey. Older
 // interactions can propagate indirectly, so this is a finite backcast.
 // During this synchronous replay, only the snail moves horizontally.
 // Sample geology and salinity at each stationary animal just once.
 const history=new WeakMap();
 const hours=2*residence+weathering,h=browseInterval,dt=h/.08;
 for(const [i,level] of shelfTides(land,hours).entries()){
  const day=surveyDay(land,hours-(i+.5)*h);
  const batch=prepareSand(patch,land,water,()=>level,h,dt,null,day,history);
  feedSand(batch,land,water,h,dt,null,1);
 }
 bed.imported=bed.exported=0;
 const now=coastalDatum(gulfTideState(land.climate));
 const batch=prepareSand(patch,land,water,()=>now,0,1);
 feedSand(batch,land,water,0,1,null,1);
 rec.encrusters.push(...patch.encrusters);
}
