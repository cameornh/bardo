import {randomSequence} from './family.js';
import {shelfContact} from './intertidal-settlement.js';
import {valves,pitPosition,lidFraction} from './oyster-form.js';
import {shellFrame} from './barnacle-form.js';
import {Vector3} from 'three';

export const drillId='atlantic-oyster-drill';
const {min,max,hypot,cos,sin,atan2,abs}=Math;
const clamp=x=>max(0,min(1,x));
const turn=x=>atan2(sin(x),cos(x));
const tissue=len=>.047*len**3;
const saline=s=>clamp((s-.43)/.22);

// Adjacent benthos is an open boundary. Predators cross a perimeter
// around feeding habitat on foot. Integrate wet exposure between arrivals
// rather than drawing a new probability on each render or sector visit.
export function recruitDrill(b,h,level,land,cuts){
 if(b.broken||b.y>=level||!h)return;
 // The historical boundary is fixed. A live shoreline can freshen.
 if(b.openReef||b.salt==null)b.salt=land.environment?.(b.x,b.z,b.y)?.salinity??1;
 if(b.entryThreshold==null){
  b.entries??=0;
  b.entryThreshold=-Math.log1p(-randomSequence(b.seed^Math.imul(b.entries+1,18433))());
 }
 b.exposure=(b.exposure??0)+h*saline(b.salt)*b.diameter*.0024;
 if(b.exposure<b.entryThreshold)return;
 b.exposure-=b.entryThreshold;b.entryThreshold=null;
 const rng=randomSequence(b.seed^Math.imul(++b.entries,91229));
 const t=6.283*rng(),len=.025+.010*rng(),height=.64*len;
 const r=b.diameter*.5+len,x=b.x+r*cos(t),z=b.z+r*sin(t);
 const p=shelfContact(land,b.tile,x,z,b.y+.06,cuts);
 if(!p||p.ny<.56||p.y>=level||p.y<land.height(x,z)||abs(p.y-b.y)>.06)return;
 const stock=tissue(len)*(.52+.4*rng());
 b.drillIn=(b.drillIn??0)+stock;
 return {speciesId:drillId,commonName:'Atlantic oyster drill',scientific:'Urosalpinx cinerea',
  id:b.id+':drill:'+b.entries,baseId:b.id+':drill',tile:b.tile,alive:true,cement:false,
  x,y:p.y+.5*height,z,bedY:p.y,nx:p.nx,ny:p.ny,nz:p.nz,yaw:t+Math.PI,phase:6.28*rng(),
  len,width:.56*len,height,rank:rng(),age:0,life:-Math.log1p(-rng())*1950,
  massStock:stock,densityKgM3:1420,carried:false,emerged:true,visibility:1,
  wet:1,alarm:0,pitch:0,extension:0,feel:0,sweep:0,state:'crawling',stateLabel:'crossing the reef'};
}

// The pit lives in the coordinates of the upper valve. A closing valve,
// rotation or a carried shell moves the same unfinished site with it.
export function boreSite(a,o){
 const lid=valves(o)[1];
 const ray=new Vector3().subVectors(a,lid.center);
 const angle=o.bore?.angle??atan2(ray.dot(lid.z)/lid.w,ray.dot(lid.x)/lid.l);
 const {x,y}=pitPosition(o,angle);
 const point=lid.center.clone().addScaledVector(lid.x,x*lid.l)
  .addScaledVector(lid.z,y*lid.w).addScaledVector(lid.y,.25*lid.h);
 return {angle,point};
}
export function drillHead(a){
 const {pos}=shellFrame(a);
 return pos(.35+.44*a.feel,.23,0);
}
export function drillTip(a){
 const head=drillHead(a);
 return head.addScaledVector(new Vector3(cos(a.yaw)*cos(a.pitch),sin(a.pitch),sin(a.yaw)*cos(a.pitch)),a.extension);
}

// Effective carbonate thickness and removal speed in metres and wet
// ecological hours. A stopped attack leaves the channel in the valve.
export function bore(a,o,site,h){
 if(!(h>0&&o.alive&&a.alive)||o.carried||a.carried||a.falling)return 0;
 if(drillTip(a).distanceTo(site.point)>.044*a.len)return 0;
 const pit=o.bore??={angle:site.angle,depth:0,thickness:.067*o.height*(lidFraction(o)/.178)};
 pit.depth+=h*.000017*(a.len/.03);
 if(pit.depth<pit.thickness)return 0;
 const meal=o.massStock;
 o.alive=false;o.massStock=0;
 const gain=min(.39*meal,max(0,tissue(a.len)*1.2-a.massStock));
 a.massStock+=gain;
 return meal-gain;
}

// A single creeping sole. In the overdamped limit traction balances
// drag. No pedal thrust across a gap, on a dry surface or while carried.
function crawl(a,h,land,dx,dz,range,cuts){
 if(h<=0||range<=0)return;
 const pace=min(.005*h*a.len/.03,range);
 const x=a.x+dx*pace,z=a.z+dz*pace;
 const contact=shelfContact(land,a.tile,x,z,a.bedY+.27*a.len,cuts);
 const bed=land.height(x,z),p=contact&&contact.y>bed?contact:{y:bed,nx:0,ny:1,nz:0};
 if(p.ny<.55||abs(p.y-a.bedY)>.27*a.len)return;
 a.x=x;a.z=z;a.y=p.y+.5*a.height;a.bedY=p.y;
 a.nx=p.nx;a.ny=p.ny;a.nz=p.nz;
 a.sweep+=pace/a.len*6.28;
}

export function forageDrill(a,prey,h,seconds,level,land,cuts){
 a.age+=h;
 const wet=a.wet=clamp((level-a.y+.5*a.height)/a.height);
 a.alarm*=Math.exp(-seconds*.92);
 const stock=a.massStock;
 a.massStock-=min(stock,h*tissue(a.len)*(.0007+.00028*wet));
 if(a.massStock<=0||a.age>=a.life){
  a.alive=false;a.massStock=0;return stock;
 }
 let waste=stock-a.massStock;
 const moving=!a.carried&&!a.falling&&a.alarm<.12&&wet>0;
 const active=moving?wet*saline(land.environment?.(a.x,a.z,a.y)?.salinity??1):0;
 const g=-Math.expm1(-seconds*3.6);
 a.feel+=g*(active-a.feel);
 let target,best=5*a.len;
 if(active&&a.massStock<tissue(a.len))for(const o of prey){
  if(!o.alive||o.carried||o.falling||!o.wet)continue;
  const range=hypot(a.x-o.x,a.z-o.z,a.y-o.y);
  if(range>=best||range<.1*a.len)continue;
  const cost=range*(1+.52*abs(Math.log(o.len/a.len)));
  if(cost<best){best=cost;target=o;}
 }
 const site=target&&boreSite(a,target);
 const point=site?.point;
 let heading=a.yaw+.72*sin(a.phase+a.sweep*.67),travel=a.len;
 if(target){
  heading=atan2(point.z-a.z,point.x-a.x);
  const d=hypot(a.x-point.x,a.z-point.z);
  travel=max(0,d-.63*a.len);
 }
 const angle=turn(heading-a.yaw);
 const duration=h*active;
 a.yaw=turn(a.yaw+Math.sign(angle)*min(abs(angle),duration*2.4));
 const alignment=max(0,cos(heading-a.yaw));
 if(active)crawl(a,duration*alignment,land,cos(a.yaw),sin(a.yaw),travel,cuts);
 const head=drillHead(a);
 const length=point?head.distanceTo(point):0;
 const pitch=point?Math.atan2(point.y-head.y,hypot(point.x-head.x,point.z-head.z)):0;
 a.pitch=(a.pitch??0)+g*(pitch-(a.pitch??0));
 a.extension+=g*(min(.78*a.len,length)*alignment-a.extension);
 const touching=point&&drillTip(a).distanceTo(point)<.044*a.len;
 if(touching){
  // Count only the fraction of this interval left after the approach.
  const hours=max(0,duration-travel/(.005*a.len/.03)-abs(angle)/2.4);
  waste+=bore(a,target,site,hours*min(wet,target.wet));
 }
 a.preyId=target?.id;
 a.state=!active?'withdrawn':touching?'boring':target?'tracking':'crawling';
 a.stateLabel=touching?'boring through a valve':a.state;
 return waste;
}
