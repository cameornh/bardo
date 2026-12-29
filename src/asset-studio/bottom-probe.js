import {fishHead} from './fish-form.js';

// A short suction cone. Use the near surface of segmented and compact
// animals, so a protruding worm can be reached while its far end is buried.
export function probeTarget(predator,prey,profile,ctx){
 if(prey.carried||prey.alive===false||prey.emerged===false||prey.hidden>0||prey.falling||
    (prey.visibility??1)<=.05||prey.refuge?.gap!=null&&!ctx.shelters?.canReach(predator,prey))return;
 const L=2*predator.size,range=L*profile.reach,head=fishHead(predator),lip=head.lip;
 const bed=ctx.land.height(prey.x,prey.z);
 let best;
 for(const p of prey.spine?.body?.nodes??[prey]){
  const r=p.r??.5*(prey.height??0)*(prey.sizeScale??1);
  const floor=p===prey?bed:ctx.land.height(p.x,p.z);
  const depth=floor-p.y-r;
  if(depth>range||depth<-.24*L||floor>=(predator.surface??ctx.seaLevel))continue;
  const d=Math.hypot(p.x-lip.x,p.z-lip.z);
  if(best&&d>=best.d)continue;
  const gap=Math.max(floor,lip.y)-p.y-r;
  best={x:p.x,y:p.y,z:p.z,d,depth,contact:gap>=-head.radius&&gap<=range&&
   Math.hypot(Math.max(0,d-head.radius-r),Math.max(0,gap))<=range};
 }
 return best;
}
