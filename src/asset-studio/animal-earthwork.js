// Animals supply a tool path and work rate. Terrain owns every excavated
// volume, including after the animal leaves, is lifted or dies.
import {moveSediment,depthAt,patchAt,shoulder} from './sediment-work.js';
import {urchinFrame} from './urchin-frame.js';
import {power,exert} from './wildlife-defence.js';
import {indexAt,surface,width} from './sediment-volume.js';

const {min,max,hypot,cos,sin,PI}=Math;
const bearing=a=>a.yaw??0;
export const siteFor=(a,ctx)=>ctx.sectors?.get(a.sectorKey??ctx.foodSector);

// A shovel rakes down from the exposed entrance and reaches forward
// below the roof. The implement size and bearing describe this stroke,
// never the shape, branch count or lifetime of a finished burrow.
export function entryTool(x,z,yaw,span,height){
 const depth=span+height*2;
 return {x,z,yaw,across:.88*span,along:.8*span,run:1.65*span,
  start:.64*span+height*.63,depth,thickness:.35*span+1.3*height};
}
function mouth(a){
 const scale=a.sizeScale??1;
 if(a.burrowRadius>0&&a.burrowX!=null){
  return entryTool(a.burrowX,a.burrowZ,bearing(a),a.width*scale,a.height*scale);
 }
 if(a.burrow)return entryTool(a.burrow.x,a.burrow.z,bearing(a),.39*a.size,.34*a.size);
 return entryTool(a.homeX,a.homeZ,bearing(a),.44*a.size,.42*a.size);
}

// Sample the obstruction over the body, not just a pinhole at its centre.
export function clearance(rec,t){
 const {x,z,yaw}=t;
 const p=patchAt(rec,x,z);
 if(!p)return 0;
 const c=cos(yaw),s=sin(yaw);
 let gap=Infinity;
 for(const [u,v] of [[0,0],[.44,0],[-.44,0],[0,.5],[0,-.5]]){
  const i=indexAt(p,x+u*t.along*c-v*t.across*s,z+u*t.along*s+v*t.across*c);
  gap=min(gap,-surface(p,i));
 }
 return max(0,gap);
}

function work(a,rec,land,t,dt){
 if(a.carried||a.falling||a.alive===false||!(dt>0))return 0;
 // A pair of loaded strokes per second, limited by the swept cross
 // section. Generation integrates the established excavation in one pass.
 const rate=PI*t.across*t.along*t.depth*2;
 const available=rate*power(a);
 if(!available)return 0;
 const moved=moveSediment(rec,land,t,available*dt);
 if(moved&&Number.isFinite(dt)&&a.stamina!=null)exert(a,moved/(rate*dt),dt);
 return moved;
}

export function enterGround(a,rec,land,dt,need){
 const t=mouth(a);
 let gap=clearance(rec,t);
 if(gap<need&&hypot(a.x-t.x,a.z-t.z)<t.across+t.along&&work(a,rec,land,t,dt))
  gap=clearance(rec,t);
 return gap;
}

// Hidden status requires enough unoccupied space across the carapace.
export function retreatDepth(a,ctx,dt){
 const rec=siteFor(a,ctx);
 const h=a.height*(a.sizeScale??1);
 const gap=enterGround(a,rec,ctx.land,dt,h);
 if(gap<h){
  a.alertStage=2;
  a.state='digging';a.stateLabel='clearing the entrance';
  return 0;
 }
 return gap;
}

// Return achieved penetration. A prescribed stroke cannot carry the
// foot below bedrock or into a filled column. No work on a free fall.
export function plough(rec,land,a,depth,dt,along,across,goal=depth){
 if(!(depth>0)||a.carried||a.falling||a.alive===false)return 0;
 const {x,z}=a;
 const p=patchAt(rec,x,z);
 const pitch=p?width(p):.05*max(1.35*depth,3*across,2.36*along);
 const open=depthAt(rec,x,z);
 // A short tick can move the foot a fraction of a parcel. Let the
 // tool meet the next layer, while the body follows at its own rate.
 const reach=min(max(goal,depth),max(depth,open+pitch));
 if(depth>open&&reach>=open+.5*pitch){
  work(a,rec,land,{x,z,yaw:a.yaw??0,along,across,depth:reach},dt);
 }
 return min(depth,depthAt(rec,x,z));
}

export function bodyStroke(a,ctx,depth,dt,goal,reach=0){
 const rec=siteFor(a,ctx);
 if(!rec?.earth)return depth;
 const sc=a.sizeScale??1;
 // Include the reach of loaded feet beyond the body wall. Otherwise
 // they end up straddling the two piles they have just pushed aside.
 const along=.5*a.len*sc+reach,across=.5*a.width*sc+reach;
 return plough(rec,ctx.land,a,depth,dt,along,across,goal);
}

export function rakeBed(a,rec,land,stroke,dt){
 const point=a.spine?.body.nodes[0]??a;
 if(a.worm&&!a.contacts||a.ashore||point.y>land.height(point.x,point.z)+a.height*a.sizeScale)return;
 const span=a.width*a.sizeScale,h=a.height*a.sizeScale;
 const yaw=a.spine?.course??a.yaw;
 const t=entryTool(point.x,point.z,yaw,span,h);
 t.run=min(t.run,.4*a.len*a.sizeScale);
 t.depth=min(t.depth,stroke*h);
 t.start=min(t.start,t.depth);
 work(a,rec,land,t,dt);
}

export function shellStroke(a,rec,land,dt){
 if(!rec.earth||!a.siphons||!a.burial||a.carried||a.falling||a.emptyShell)return;
 const hit=plough(rec,land,a,a.burial,dt,.5*(a.infauna?.span??a.len),a.width*.5,a.height);
 a.y+=a.burial-hit;
 a.burial=hit;
 a.spoil=shoulder(rec,a,.75*a.width);
}

function slot(p){
 return {x:p.x,z:p.z,yaw:p.yaw,along:p.length*.46,across:p.width*.55,
  depth:p.width*.43*p.bound};
}
export function buildSlot(rec,p,land,dt){
 if(!rec.earth||!p.bound)return;
 const t=slot(p);
 if(depthAt(rec,p.x,p.z)<t.depth*.65)work(p,rec,land,t,dt);
}

export function openNest(a,ctx,dt){
 const rec=ctx.sectors?.get(a.foodSector??ctx.foodSector??a.sectorKey);
 if(!rec?.earth)return true;
 return enterGround(a,rec,ctx.land,dt,.23*a.size)>=.23*a.size;
}

// One prior for surveyed homes, evaluated only for a new survey. An
// empty list on restore is meaningful. Never replay it over a hand edit.
export function surveyEarth(sim,key,land,surveyed){
 const rec=sim.sectorRecords.get(key);
 rec.earth??=[];
 if(surveyed)return;
 for(const a of sim.agents){
  if(a.sectorKey!==key||a.alive===false||a.carried||a.isPlaced)continue;
  if(a.burrowRadius>0&&a.burrowX!=null){
   const t=mouth(a);
   if(!patchAt(rec,t.x,t.z))work(a,rec,land,t,Infinity);
   if(a.alertStage===3){
    const gap=clearance(rec,t);
    const h=a.height*(a.sizeScale??1);
    if(gap<h){
     a.alertStage=2;a.state='dashing-burrow';a.stateLabel='seeking cover';
     a.burrowDepth=0;a.y=a.bedY+.92*h;
    }else{
     a.burrowDepth=gap;
     a.y=land.height(a.x,a.z)-gap+.55*h;
    }
   }
  }else if(a.burrowDepth>0||a.state==='buried-resting'){
   const depth=a.burrowDepth||.19*a.height*(a.sizeScale??1);
   const goal=a.state==='buried-resting'?.5*a.height*(a.sizeScale??1):depth;
   bodyStroke(a,{land,sectors:sim.sectorRecords},depth,Infinity,goal,a.urchin?urchinFrame(a).reach:0);
  }
 }
 const prepare=a=>{
  const t=mouth(a);
  if(!patchAt(rec,t.x,t.z))work(a,rec,land,t,Infinity);
 };
 for(const a of rec.duneSites??[])if(a.burrow)prepare(a);
 for(const sites of [rec.miningBees,rec.blueberryBees,rec.sandWasps,rec.sweatBees]){
  for(const a of sites??[])if((a.adult||a.present)&&a.size)prepare(a);
 }
 for(const list of [rec.pockets,rec.bankPockets])for(const p of list??[])if(!patchAt(rec,p.x,p.z))buildSlot(rec,p,land,Infinity);
 for(const a of rec.encrusters??[])shellStroke(a,rec,land,Infinity);
}
