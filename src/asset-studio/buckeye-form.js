import {insectDisplayY} from './coastal-insects.js';
import {duneWingPose} from './dune-wings.js';
import {buckeyePose} from './buckeye.js';
import {buckeyeWings} from './buckeye-wing.js';

const {hypot,min,max}=Math;
const ink=[.016,.011,.009],earth=[.12,.066,.036],chestnut=[.244,.105,.05];
const amber=[.58,.252,.054],buff=[.53,.321,.166],wingBrown=[.166,.098,.06];

// Preserve the original entry point for the buckeye model checks.
export {drawScaleWings as drawBuckeyes};

function visitorBody(a,{point:p,head:h,legs,tail,base,tip},line,fine){
 const butterfly=a.buzz.brushFeet;
 const down=[.78,.719,.567],dark=[.021,.014,.009],orange=[.86,.285,.024];
 const thorax=butterfly?dark:down,abdomen=butterfly?[.102,.052,.018]:orange;
 const r=butterfly?.055:.091;
 line(tail(.016),tail(.4),r,abdomen);
 line(tail(.34),tail(.53),r*.76,abdomen);
 line(p(-.107,0),p(.119,.025),butterfly?.091:.128,thorax);
 line(h(-.03,0),h(.113,.015),.082,thorax);
 if(tip)line(base,tip,.006,ink);
 for(const {root,knee,foot} of legs){
  line(root,knee,.013,thorax);line(knee,foot,.009,dark);
 }
 for(const s of [-1,1]){
  line(h(.024,.017,.075*s),h(.105,.022,.073*s),.049,ink,1,.33);
  line(h(.096,-.045,.034*s),h(.166,.003,.039*s),.018,down);
  const root=h(.103,.059,.04*s),joint=h(.317,.099,.10*s);
  line(root,h(.362,.107,.116*s),.009,ink);
  line(joint,h(.542,.118,.2*s),.0085,dark);
  if(butterfly){
   line(h(.518,.118,.189*s),h(.596,.117,.232*s),.016,ink);
   line(h(.59,.117,.229*s),h(.608,.115,.239*s),.012,orange);
   line(p(-.112,.071,.073*s),p(.13,.096,.069*s),.011,down);
   line(tail(.017,0,.051*s),tail(.427,0,.043*s),.013,down);
  }else if(fine&&a.male){
   for(let i=1;i<11;i++){
    const u=i/11,f=.039*Math.sin(Math.PI*u);
    line(h(.106+.395*u,.063+.057*u,s*(.04+.128*u)),h(.136+.394*u,.068+.049*u,s*(.041+.128*u+f)),.0045,dark);
   }
  }
  if(!fine)continue;
  for(let i=0;i<6;i++){
   const d=i*.072+.053,y=r*(1-.18*i/5);
   line(tail(d,.82*y,.46*y*s),tail(d+.022,.8*y,.53*y*s),butterfly?.01:.021,butterfly?down:dark);
  }
  // Tapered tufts follow the convex thorax, independent of illumination.
  for(let j=0;j<25;j++){
   const phi=j*.098,rad=(butterfly?.086:.119)*(1+.036*Math.sin(j*23));
   const y=rad*Math.cos(phi),z=s*rad*Math.sin(phi);
   line(p(.086,.019+y*.91,z*.91),p(-.145-.017*Math.sin(j*9),y*.95,z*.95),.012,thorax);
  }
 }
}

export function drawScaleWings(sites,camera,limit,out,ellipsoid,span,record,outside,focalPixels=0,bed=null){
 for(const a of sites){
  if(!a.present||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(limit,15))continue;
  const first=out.length,L=a.size*(a.sizeScale??1),pixels=(focalPixels||700)*L/max(d,.0001);
  const fine=pixels>36;
  const visitor=a.buzz.scaleWings,pose=visitor?duneWingPose(a):buckeyePose(a);
  const {point:p,head:h,wing,legs,base,tip}=pose;
  function line(u,v,r,c,flat=1,rough=.64){
   const row=span(out,...u,...v,L*r,...c,1,.018,0,flat,rough);
   if(row)row.micro=true;
  }
  // One moving covariance per wing. Both faces, the edge, the shadow
  // and the pointer ray resolve the same contour in these local axes.
  for(const side of [-1,1])for(const panel of buckeyeWings){
   const {fore,level,frame:[x,z,rx,rz]}=panel;
   const q=wing(side,x,z,level);
   const axis=(dx,dz)=>wing(side,x+dx,z+dz,level).map((v,i)=>v-q[i]);
   const row=ellipsoid(out,...q,...axis(rx,0),...axis(0,rz),.05,...(fore?wingBrown:earth),1,.012,0,.72);
   if(row){
    row.micro=true;
    row.scaleWing={...panel,side};
    if(visitor)row.scaleWing.pattern=a.buzz.brushFeet?1+.8*a.pattern:(a.male?1:-1)*(2+.8*a.pattern);
   }
  }
  if(visitor)visitorBody(a,pose,line,fine);
  else{
   line(p(-.59,-.04),p(.066,.002),.062,earth);
   line(p(-.14,.01),p(.29,.025),.1,wingBrown);
   line(h(-.018,0),h(.145,.016),.091,earth);
   line(base,tip,.007,ink);
   for(const {root,knee,foot} of legs){
    line(root,knee,.014,chestnut);line(knee,foot,.009,ink);
   }
   for(const s of [-1,1]){
    line(h(.034,.016,.071*s),h(.122,.023,.076*s),.05,ink,1,.31);
    line(p(.195,-.061,.051*s),p(.29,-.124,.053*s),.021,buff);
    line(p(.29,-.124,.053*s),p(.219,-.092,.084*s),.012,earth);
    const joint=h(.384,.084,.123*s);
    line(h(.112,.064,.035*s),joint,.008,ink);
    line(joint,h(.63,.097,.246*s),.007,ink);
    line(h(.607,.096,.238*s),h(.68,.096,.268*s),.015,amber);
    if(fine){
     line(p(-.46,-.003,.042*s),p(.204,.088,.048*s),.012,buff);
     for(let j=0;j<6;j++){
      const f=-.463+.064*j;
      line(p(f,.028,.02*s),p(f,.002,.061*s),.008,chestnut);
     }
    }
   }
  }
  if(bed&&a.y-a.bed<2*L){
   const dy=insectDisplayY(a,bed)-a.y;
   for(let i=first;i<out.length;i++)out[i].cy+=dy;
  }
  record?.(a,first,out.length);
 }
}
