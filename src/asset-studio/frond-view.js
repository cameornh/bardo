import {gaussianBudget,reduceGaussians} from './gaussian-budget.js';
import {waterScale} from './coastal-water-column.js';

// Cache the plant in its own frame. A change in wave slope or heading
// rotates every fitted covariance, without rebuilding the branch hierarchy.
// Only the previous survey is retained. No tracer owns drawing state.
export class FrondView{
 constructor(){this.next=new Map();this.cut=[];}
 begin(pixels,range,outside,water,capacity){
  this.pixels=pixels;
  this.range=range;
  this.outside=outside;
  this.water=water;
  this.capacity=capacity;
  this.previous=this.next;
  this.next=new Map();
  return this;
 }
 append(p,axes,generate,rows,segment){
  const free=this.capacity-rows.length;
  if(free<=0)return;
  let source=this.previous.get(p.seed);
  if(!source||source.radius!==p.r||source.gas!==p.gas||source.height!==p.h){
   source=[];
   source.nodes=new Map();
   source.radius=p.r;source.gas=p.gas;source.height=p.h;
   generate({...p,x:0,y:0,z:0,yaw:0,level:0,supply:.57},null,source,segment);
  }
  this.next.set(p.seed,source);
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=axes;
  const d=Math.max(.001,p.distance-p.r);
  const fade=Math.min(1,Math.max(0,(1-p.distance/this.range)/.28));
  const coverage=fade*fade*(3-2*fade);
  // Project the width of a half fan, from the central stem to its tips.
  const pixels=p.r*this.pixels*waterScale(this.water,d,p.y+p.h)/d;
  const budget=Math.min(free,gaussianBudget(source.length,pixels*coverage));
  this.cut.length=0;
  reduceGaussians(source,budget,this.cut,true);
  // A resolved stem changes girth with stock. In an unresolved crown
  // the span belongs to the arrangement of stems, so vary optical depth.
  const width=Math.min(1.48,Math.sqrt(p.supply/.57));
  const detail=Math.min(1,budget/source.length);
  const scale=1+(width-1)*detail;
  const gasScale=1+(Math.cbrt(p.supply/.57)-1)*detail;
  for(const e of this.cut){
   const {cx:x,cy:y,cz:z,ax:u,ay:v,az:w,sx:i,sy:j,sz:k}=e;
   const b=e.bladder?gasScale:scale,a=e.bladder?gasScale:1;
   rows.push({...e,
    cx:p.x+x*ax+y*bx+z*cx,cy:p.y+x*ay+y*by+z*cy,cz:p.z+x*az+y*bz+z*cz,
    ax:(u*ax+v*bx+w*cx)*a,ay:(u*ay+v*by+w*cy)*a,az:(u*az+v*bz+w*cz)*a,
    sx:(i*ax+j*bx+k*cx)*b,sy:(i*ay+j*by+k*cy)*b,sz:(i*az+j*bz+k*cz)*b,
    density:e.density*coverage*width/scale});
  }
 }
}
