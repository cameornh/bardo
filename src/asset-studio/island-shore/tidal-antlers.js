import {Vector3} from 'three';
import {randomSequence} from '../family.js';

const tau=Math.PI*2;
const sat=x=>Math.max(0,Math.min(1,x));
export const lightAt=depth=>Math.exp(-.28*Math.max(0,depth));
export const tidalTips=rand=>4+Math.floor(4*rand());

// A colony puts its first fork in the shallow, well-lit layer. An
// exposed tip has a limited splash allowance. A deep attachment can
// exhaust its axial reach before the fork ever clears the surface.
export function antlerSite(root,level,rand){
 const {x,y,z,nx=0,ny=1,nz=0}=root,d=level-y;
 const wall=Math.hypot(nx,nz);
 const a=wall>.15?Math.atan2(nz,nx):tau*rand();
 const spread=.52+.71*rand(),reach=3.3+1.95*rand();
 const fork=Math.min(reach,Math.max(.23,d-.39+.47*rand()));
 const crown=Math.min(spread,.42+fork*.55);
 const h=fork+crown;
 return {x,y,z,a,h,white:true,stem:fork/h,splay:crown/h,wall:wall>.15?wall:0,ny,
  drift:Math.min(.72,fork*.37)*(.8+rand()*.4)/h};
}

// A separate seed stream from the salmon reef, identical for the food
// survey and the drawable colony. Offshore falloff follows the substrate
// depth, so protruding ridges can carry occasional outlying colonies.
export function antlerBed(land,i,j,size){
 if(land.coastVersion!==1)return;
 const rand=randomSequence(land.seed^Math.imul(i,0x5d39647)^Math.imul(j,0x31c89df)^0x3ac75);
 if(rand()>.29)return;
 const x=(i+.08+.84*rand())*size,z=(j+.08+.84*rand())*size;
 const offshore=-land.shoreDistance(x,z);
 if(offshore<6||offshore>115)return;
 const y=land.height(x,z),level=land.climate.seaLevelOffset??0,d=level-y;
 if(d<.57||rand()>sat((lightAt(d)-.17)*2.95))return;
 const slope=Math.hypot(land.height(x+.4,z)-y,land.height(x,z+.4)-y);
 if(slope>.108)return;
 return {site:antlerSite({x,y,z},level,rand),rand};
}

// Centreline and elliptical cross sections use the same interface as
// the fan coral. A lateral sprout first follows its support normal then
// curves upward. The daughter axes divide the available canopy by span.
export function antlerGrowth(s,rand){
 const count=tidalTips(rand),lean=rand()-.5;
 const stem=s.stem,spread=s.splay;
 const crown=new Vector3(s.drift*(s.wall||lean),stem,.22*s.drift*(rand()-.5));
 const tips=Array.from({length:count},(_,i)=>{
  const t=2*(i+.24+.52*rand())/count-1;
  const offset=t*spread*(.68+.36*rand())+.10*lean*spread;
  // Keep wall-facing buds out of the rock as the fan opens.
  const outward=s.wall?Math.max(offset,-.71*crown.x):offset;
  return crown.clone().add(new Vector3(outward,
   spread*(.76+.28*rand()-.28*t*t),spread*(.38*rand()-.19)));
 });
 const gauge=Math.min(.049,.015+.013*Math.sqrt(s.h))/s.h;
 function branch(base,lo,hi,level){
  const n=hi-lo,children=[],end=new Vector3();
  for(let i=lo;i<hi;i++)end.add(tips[i]);
  end.multiplyScalar(1/n);
  if(!level)end.copy(crown);
  else if(n>1)end.lerp(base,.32+.26*rand());
  const ctrl=base.clone().lerp(end,.52);
  if(level){
   ctrl.x+=(end.x-base.x)*.47;ctrl.z+=(end.z-base.z)*.23;
   ctrl.y-=(end.y-base.y)*(.17+.18*rand());
  }else{
   ctrl.y=stem*(s.wall?.06:.45);
   ctrl.x+=s.wall?s.drift*.53:(rand()-.5)*.41*stem;
  }
  const length=ctrl.distanceTo(base)+ctrl.distanceTo(end);
  if(n>1){
   const split=lo+Math.floor(n/2);
   children.push(branch(end,lo,split,level+1),branch(end,split,hi,level+1));
  }
  return {base,end,length,tips:n,children,at(t){
   const p=base.clone().multiplyScalar((1-t)**2).addScaledVector(ctrl,2*t*(1-t)).addScaledVector(end,t*t);
   const bud=n===1?.6*Math.sin(2.48*t**3):.15*t*t;
   // Radius follows the cross section needed to support the living
   // tips downstream. Leave the rounded polyp seat above a narrow neck.
   const radius=gauge*(.08+.34*Math.sqrt(n))*(1+bud+(level?0:.85*(1-t)**6));
   return {p,width:radius,depth:radius*.93};
  }};
 }
 const axis=branch(new Vector3(),0,count,0);
 const steps=Math.max(3,Math.ceil(axis.length*s.h/.085));
 axis.feedingNodes=[Math.round(steps*.45),Math.round(steps*.78)];
 axis.feedingHeights=axis.feedingNodes.map(i=>axis.at(i/steps).p.y);
 return axis;
}
