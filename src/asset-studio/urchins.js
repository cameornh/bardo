import {shoulder,relief} from './sediment-work.js';
import {bodyStroke,siteFor} from './animal-earthwork.js';
import {notice} from './animal-attention.js';
import {stepStride} from './ground-stride.js';
import {urchinFrame} from './urchin-frame.js';
import {segmentPoint} from './meadow-frame.js';
import {aerobicScope,bedById} from './coastal-bed-stocks.js';
import {surveyMeals} from './coastal-bed-meals.js';
import {bottomLayer,accessibleLayer,workingDepth,coverHeight,stirBanks} from './urchin-bed.js';
import {floorBelow} from './wildlife-routes.js';
import {power} from './wildlife-defence.js';

const {min,max,sin,cos,hypot}=Math;
const stock=(a,ctx,name)=>max(0,ctx.ecology.foodAt(name,a.foodSector??a.sectorKey)-.02);
const scale=a=>a.len*a.sizeScale;
const breathing=(a,ctx)=>aerobicScope(stock(a,ctx,'marineOxygen'));

export function startUrchin(a,land){
 const t=bedById.get(a.speciesId).urchin;
 a.densityKgM3=t.density;
 a.bodyMaterial='shell-calc';
 a.bed??=a.bedY;
 a.burrowDepth??=0;
 a.urchin??={effort:0,scan:0,bearing:a.yaw};
 if(!a.stride)stepStride(a,0,{land},null,urchinFrame(a));
}

export function feedingPoint(a){
 const t=bedById.get(a.speciesId).urchin;
 return segmentPoint(a,t.oral*scale(a),-.5*a.height*a.sizeScale);
}

// Probe the near edge and the centre of the feeding field. A surface
// scraper must put its teeth on exposed film. The collector obtains
// particles only through the submerged portion of its anterior furrow.
export function urchinRation(a,s,ctx){
 if(a.ashore||a.carried||a.falling||!a.stride.contacts)return 0;
 const p=feedingPoint(a),L=scale(a);
 const h=floorBelow(ctx.land,p.x,p.z,p.y),solid=a.bed>a.bedY+.002*L;
 const layer=bottomLayer(ctx.land,p.x,p.z,h,L,solid);
 const gap=p.y-(solid?a.bed:h);
 const reach=1-min(1,max(0,gap-.04*L)/(.064*L));
 const contact=s.urchin.dig?min(1,max(0,-gap)/(.14*L)):reach;
 const food=stock(a,ctx,s.food)*accessibleLayer(s,layer);
 return contact*breathing(a,ctx)*food/(s.urchin.half+food);
}

// Tube feet sense local food and disturbances. There is no head to
// swivel. The radial animal can lead with any sector, while a furrow
// carried on one end of the test needs that end to follow the bearing.
function probe(a,s,ctx,water){
 const r=a.urchin,L=scale(a);
 const direction=r.bearing+.63*sin(a.gait+.8*a.phase);
 let best=-Infinity;
 for(const da of [0,-1.15,1.15,Math.PI]){
  const angle=direction+da;
  const x=a.x+.71*L*cos(angle),z=a.z+.71*L*sin(angle);
  const h=floorBelow(ctx.land,x,z,a.y);
  const layer=bottomLayer(ctx.land,x,z,h,L);
  const value=accessibleLayer(s,layer)*stock(a,ctx,s.food);
  const score=(a.ashore?(a.bedY-h)/L:water<h? -1:value/(value+s.urchin.half))+.08*cos(da);
  if(score>best){
   best=score;r.bearing=angle;
  }
 }
 r.scan=1.2+.35*cos(a.phase);
 if(best>.1&&!a.ashore){
  const p=feedingPoint(a);
  notice(a,s.food,'food',p.x+.35*L*cos(r.bearing),p.y,p.z+.35*L*sin(r.bearing),.32,ctx.time,r.scan);
 }
}

export function walkUrchin(a,dt,ctx,s,water,escape){
 const L=scale(a),r=a.urchin,frame=urchinFrame(a),alert=escape!=null;
 const {land}=ctx,x=a.x,z=a.z,h=floorBelow(land,x,z,a.y);
 const wet=water>a.y,scope=wet?breathing(a,ctx):0;
 const flow=ctx.flow??ctx.sea?.flow?.(x,z);
 const layer=bottomLayer(land,x,z,h,L,a.bed>h+.002*L);
 const rates=workingDepth(a,s,layer,scope,hypot(flow?.x??0,flow?.z??0));
 const before=a.burrowDepth;
 const loaded=a.stride.contacts&&!a.carried&&a.y<=h+frame.base+.03*L;
 r.effort=loaded&&!alert?rates.drive:0;
 const goal=r.effort?rates.depth:0;
 a.burrowDepth=min(layer.soft,before+(goal-before)*-Math.expm1(-dt*rates.rate));
 if(a.carried||a.y>h+frame.base+.09*L)a.burrowDepth=0;
 // The depressed surface bears the tube feet. Rigid supports are
 // still resolved independently by the contact solver.
 a.burrowDepth=bodyStroke(a,ctx,a.burrowDepth,dt,goal,frame.reach);
 const rec=siteFor(a,ctx);
 const contact=a.burrowDepth?{...ctx,footingSurface:{
  floor:(u,v)=>floorBelow(land,u,v,a.y)+(rec?.earth?relief(rec,u,v):-a.burrowDepth),
  height:()=>-Infinity
 }}:ctx;
 r.scan-=dt;
 if(alert)r.bearing=escape;
 else if(r.scan<=0&&loaded)probe(a,s,ctx,water);
 const facing=s.urchin.oral?r.bearing:a.yaw;
 const shelter=rec?.earth?a.burrowDepth+shoulder(rec,a,.75*a.width*a.sizeScale):coverHeight(a,a.burrowDepth);
 const pace=(wet?scope:.25)*(alert?2.6*power(a):1);
 // Steering and forward travel draw on the same foot strokes.
 // Drag and external impulses remain active even with no drive.
 frame.maxTurn*=min(1,pace);
 const speed=s.speed*pace/(1+2*shelter/L);
 stepStride(a,dt,contact,{heading:r.bearing,facing,speed,escaping:alert},frame);
 a.speed=hypot(a.vx,a.vz);
 a.bedY=floorBelow(land,a.x,a.z,a.y);
 a.ashore=a.y>=water;
 a.falling=!a.stride.contacts&&a.y>a.bed+frame.base+.04*L;
 if(loaded)stirBanks(ctx.sectors?.get(a.sectorKey),a,hypot(a.x-x,a.z-z),max(0,a.burrowDepth-before));
 a.gait+=dt*speed/L*6;
 const ration=alert?0:urchinRation(a,s,ctx);
 a.state=a.stateLabel=a.falling?(a.ashore?'falling':'sinking'):alert?'escaping':
  a.ashore?'seeking water':ration?s.form:r.effort?'burrowing':'searching';
 if(a.ashore)a.energy=max(0,a.energy-dt*.002);
 return ration;
}

// Seed an occupied bottom at the balance of digging and wash. Resolve
// the recent phase of contact and weight bearing with the actual feet,
// then reconstruct individual meals without charging the stock twice.
export function settleUrchin(a,s,land,ecology,seaLevel,opening=true){
 const ctx={land,ecology,seaLevel};
 const h=a.bedY,L=scale(a),layer=bottomLayer(land,a.x,a.z,h,L);
 const rates=workingDepth(a,s,layer,breathing(a,ctx),0);
 a.burrowDepth=rates.depth;
 a.bed=h-rates.depth;a.y=a.bed+urchinFrame(a).base;
 a.stride=null;
 startUrchin(a,land);
 let ration=0;
 const n=20+Math.floor(32*(a.gait/(2*Math.PI)%1));
 for(let i=1;i<=n;i++){
  ctx.time=(i-n)*.05;
  ration+=walkUrchin(a,.05,ctx,s,seaLevel,null);
 }
 if(opening)surveyMeals(a,ctx,()=>ration/n,6*a.speed/L,24+a.age%24);
}
