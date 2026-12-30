import {insectDisplayY} from './coastal-insects.js';
import {buckeyePose} from './buckeye.js';
import {buckeyeWings} from './buckeye-wing.js';

const {hypot,min,max}=Math;
const ink=[.016,.011,.009],earth=[.12,.066,.036],chestnut=[.244,.105,.05];
const amber=[.58,.252,.054],buff=[.53,.321,.166],wingBrown=[.166,.098,.06];

export function drawBuckeyes(sites,camera,limit,out,ellipsoid,span,record,outside,focalPixels=0,bed=null){
 for(const a of sites){
  if(!a.present||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(limit,15))continue;
  const first=out.length,L=a.size*(a.sizeScale??1),pixels=(focalPixels||700)*L/max(d,.0001);
  const fine=pixels>36;
  const {point:p,head:h,wing,legs,base,tip}=buckeyePose(a);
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
   }
  }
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
  if(bed&&a.y-a.bed<2*L){
   const dy=insectDisplayY(a,bed)-a.y;
   for(let i=first;i<out.length;i++)out[i].cy+=dy;
  }
  record?.(a,first,out.length);
 }
}
