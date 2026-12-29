import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';
import {circulation,driftVelocity} from './pelagic-drift.js';
import {frondStems,visitRafts} from './shore-sources.js';
import {blocked,barriers} from './wildlife-barriers.js';

// A moving, porous ceiling. Combine the intercepted area of nearby crowns,
// including overlaps, and discount the trip to get underneath them.
export function floatingCover(a,ctx,range,clearance){
 const r=ctx.ecology?.origins?.rafts;
 if(!r?.field||!ctx.worldAtShoreFn||a.y<ctx.seaLevel-range-1)return;
 const {land,sea,ecology}=ctx;
 let best,score=0;
 const eye={x:a.x,y:a.y,z:a.z};
 const sites=[];
 visitRafts(land,sea,ecology,eye,range+.5,ctx.worldAtShoreFn,p=>{
  const d=Math.hypot(p.x-a.x,p.z-a.z),gap=Math.max(0,d-p.r);
  const y=p.y-p.h-clearance;
  const cost=Math.hypot(gap,y-a.y);
  if(cost>=range||blocked(barriers(land),a.x,a.y,a.z,p.x,y,p.z,.002))return;
  p.distanceToEdge=cost;
  sites.push(p);
 });
 for(const p of sites){
  let area=0;
  for(const q of sites){
   const d2=(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2;
   area+=q.supply*q.r*q.r/(1+d2/(q.r+p.r)**2);
  }
  const value=(1-Math.exp(-7*area))*(1-p.distanceToEdge/range)**2;
  if(value>score){best=p;score=value;}
 }
 if(best)return {site:best,sites,score};
}

// Keep the mixed surface layer moving with the weed. Below it use a
// linear vertical mode with zero normal displacement at the sea floor.
export function stirredFraction(a,level,bed=a.bedY){
 if(bed==null||level<=bed)return 1;
 const depth=level-bed;
 return Math.max(0,Math.min(1,(a.y-bed)/Math.max(depth*.5,depth-.45)));
}

// Share the stirred layer with the floating vegetation. Horizontal components
// are along and across the coast. Surface heave is integrated separately.
export function parcelVelocity(a,ctx,level){
 const r=ctx.ecology?.origins?.rafts,f=r?.transport;
 if(!f)return {x:0,y:0,z:0};
 const wave=ctx.raftCurrent??=circulation(r.field,f);
 const q=driftVelocity({},wave,a.x*ALONG_DIR_X+a.z*ALONG_DIR_Z-r.along,
  ctx.land.shoreDistance(a.x,a.z)-r.inland,level-a.y);
 const u=q.u+f.along,v=q.v+f.inland;
 const fraction=stirredFraction(a,level);
 return {x:fraction*(u*ALONG_DIR_X+v*INLAND_DIR_X),y:-q.down*fraction,
  z:fraction*(u*ALONG_DIR_Z+v*INLAND_DIR_Z)};
}

// Store a contact as a coordinate along one twig. Once the limb cannot
// reach it, the animal has to find purchase again on the moving geometry.
export function gripPoint(p,index,t,sea){
 const twig=(p.stems??=frondStems(p,sea))[index];
 const {a,b,r}=twig;
 return {x:a[0]+t*(b[0]-a[0]),y:a[1]+t*(b[1]-a[1])+r,z:a[2]+t*(b[2]-a[2]),
  seed:p.seed,index,t};
}
export function nearestStem(p,point,sea){
 const list=p.stems??=frondStems(p,sea);
 let best,d2=Infinity,offset;
 for(let i=0;i<list.length;i++){
  const {a,b,r}=list[i],x=point.x-a[0],y=point.y-a[1]-r,z=point.z-a[2];
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz)));
  const s=(x-t*dx)**2+(y-t*dy)**2+(z-t*dz)**2;
  if(s<d2){best=i;offset=t;d2=s;}
 }
 return gripPoint(p,best,offset,sea);
}
