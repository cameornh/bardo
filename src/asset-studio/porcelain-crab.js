import {randomSequence} from './family.js';
import {filtrationCapacity} from './coastal-mollusks.js';
import {reefPassage,shelter} from './reef-passage.js';
import {shelfContact} from './intertidal-settlement.js';
import {stepStride} from './ground-stride.js';
import {notice,perceivePlayer,watchNeighbors} from './animal-attention.js';
import {porcelainId,porcelainFrame} from './porcelain-form.js';

const {abs,min,max,hypot,sin,cos,exp,atan2}=Math;
const clamp=x=>min(1,max(0,x));
export const residenceHours=1440;
// The plankton pool supplies settlers. Encounters integrate over flooded
// hard perimeter. A missed landing still consumes the encounter, no food.
export function porcelainArrival(b,h,level,land,cuts,water){
 if(!h||!b.tile||b.broken||b.y>=level||!water.larvae)return;
 const salt=b.salt??land.environment?.(b.x,b.z,b.y)?.salinity??1;
 const rate=.012*b.diameter*clamp((salt-.31)/.36)*water.larvae/(water.larvae+.06);
 const index=(b.porcelainCount??0)+1;
 b.porcelainThreshold??=-Math.log1p(-randomSequence(b.seed^Math.imul(index,71059))());
 b.porcelainExposure=(b.porcelainExposure??0)+h*rate;
 if(b.porcelainExposure<b.porcelainThreshold)return;
 b.porcelainExposure-=b.porcelainThreshold;b.porcelainThreshold=null;b.porcelainCount=index;
 const rnd=randomSequence(b.seed^Math.imul(index,47513));
 const t=rnd()*2*Math.PI,len=.007+.005*rnd(),height=.30*len;
 const r=.5*b.diameter+len,x=b.x+r*cos(t),z=b.z+r*sin(t);
 const p=shelfContact(land,b.tile,x,z,b.y+.06,cuts);
 if(!p||p.ny<.78||p.y+height>=level||p.y<land.height(x,z)||abs(p.y-b.y)>.05)return;
 const capacity=.045*len**3;
 return {id:b.id+':porcelain:'+index,baseId:b.id+':porcelain',speciesId:porcelainId,
  commonName:'Green porcelain crab',scientific:'Petrolisthes armatus',
  x,y:p.y+.52*height,z,bed:p.y,bedY:p.y,tile:b.tile,nx:p.nx,ny:p.ny,nz:p.nz,
  len,width:1.04*len,height,densityKgM3:1140,phase:6.28*rnd(),rank:rnd(),yaw:t+Math.PI,
  alive:true,cement:false,carried:false,emerged:true,visibility:1,age:0,
  life:residenceHours*(.33+.67*rnd()),massStock:capacity*(.63+.27*rnd()),capacity,
  wet:1,alarm:0,openness:0,state:'walking',stateLabel:'crossing the rock'};
}

export function walkPorcelain(a,dt,ctx,level,shells,cuts,covers){
 const {land}=ctx,L=a.len,frame=porcelainFrame(a);
 const end=ctx.time??(a.stride?.time??0)+dt;
 const {near,pass,footingSurface}=reefPassage(a,land,level,shells,cuts,frame.reach,covers);
 const grounded=()=>!a.carried&&a.y-a.bed-frame.base<frame.reach;
 const under=()=>grounded()&&near.length&&pass.fit(a.x,a.z,true);
 const covered=under()&&pass.gap<=2*L;
 if(!a.carried){
  if(ctx.nearList)watchNeighbors(a,a,ctx);
  if(ctx.stimuli?.player)a.alarm=max(a.alarm,perceivePlayer(a,ctx.stimuli,level));
 }
 if(!grounded()||covered||!near.length)a.coverGoal=null;
 else if(!a.nextProbe||end>=a.nextProbe||a.coverGoal&&!near.some(o=>o.id===a.coverGoal.id)){
  a.coverGoal=shelter(a,pass,near,covers);
  a.nextProbe=end+(a.coverGoal ? .38 : 1.4);
 }
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 let facing=hypot(flow.x,flow.z)>.004?atan2(-flow.z,-flow.x):a.yaw;
 let heading=facing,speed=0;
 const goal=a.coverGoal;
 if(goal){
  notice(a,goal.id,'cover',goal.x,goal.y,goal.z,.76,end,.35);
  heading=atan2(goal.z-a.z,goal.x-a.x);
  facing=heading+Math.PI;
  speed=min((1.1+1.7*a.alarm)*L,6*hypot(goal.x-a.x,goal.z-a.z));
 }else if(a.alarm>.1&&!covered){
  if(a.attention?.kind==='player')facing=atan2(a.attention.z-a.z,a.attention.x-a.x);
  heading=facing+Math.PI;speed=1.9*L*a.alarm;
 }
 // Refuse a step into a valve, but allow escape if a moving solid has
 // already trapped the body. The feet stay on the actual cut shelf.
 const blockedStep=near.length&&grounded()&&pass.fit(a.x,a.z)?(x,z)=>(x!==a.x||z!==a.z)&&!pass.fit(x,z):null;
 stepStride(a,dt,{...ctx,time:end,footingSurface,blockedStep,seaLevel:level,flow},
  {heading,speed,facing},frame);
 a.bedY=a.bed;a.falling=!grounded();
 const roof=under();
 a.refuge=roof&&pass.gap<=2*L?{key:roof.key,kind:roof.kind,gap:pass.gap}:null;
}

export function fanClearance(a,dt,h,level,water){
 a.wet=clamp(.5+(level-a.y)/a.height);
 a.alarm=a.carried?1:a.alarm*exp(-dt*1.6);
 const air=filtrationCapacity(water.oxygen);
 const open=a.wet*clamp(4*air)*clamp(1-3*a.alarm);
 a.openness+=(open-a.openness)*-Math.expm1(-dt*(open<a.openness?23:3));
 a.phase+=dt*(5+2*a.rank)*a.openness;
 a.state=a.alarm>.1?'retreating':a.coverGoal?'seeking':a.openness>.1?'filtering':'waiting';
 a.stateLabel=a.alarm>.1?'folding the fans':a.coverGoal?'seeking cover':
  a.openness>.1?'combing plankton from the water':'fans withdrawn';
 return h*4e-6*a.len**2*a.openness*a.wet*air*water.algae/(.12+water.algae);
}

export function nourishPorcelain(a,h,meal){
 const old=a.massStock;
 a.age+=h;
 const upkeep=h*a.capacity*(.00086+.0019*(1-a.wet));
 const next=min(a.capacity,old+.49*meal-upkeep);
 a.alive=next>0&&a.age<a.life;
 a.massStock=a.alive?next:0;
 return old+meal-a.massStock;
}
