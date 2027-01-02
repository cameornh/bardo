import {buildSlot} from './animal-earthwork.js';
import {relief,shoulder} from './sediment-work.js';
// Binding measures construction effort. On a resolved bed the actual
// excavated columns determine the footing and exposure to flow.
import {randomSequence} from './family.js';
import {bedExposure} from './coastal-bed-life.js';
const {cos,sin,hypot,min,max}=Math;
const clamp=x=>min(1,max(0,x));

export function pocketBed(a){
 const length=a.len*a.sizeScale;
 return {x:a.x,z:a.z,bed:a.bedY,yaw:a.yaw,length,width:.385*length,bound:0};
}

export function rim(p){
 return .45*p.width*p.bound;
}

// Equal and opposite shifts of loose and consolidated fractions, exact
// for constant work and bed shear. Rates are per simulation second.
export function pocketRates(cover,flow,work){
 const speed=hypot(flow.x,flow.z)*bedExposure(cover);
 const bind=.24*work,loosen=.013+2.8*speed*speed;
 return {rate:bind+loosen,limit:bind/(bind+loosen)};
}
export function consolidate(p,rates,dt){
 p.bound+=(rates.limit-p.bound)*-Math.expm1(-rates.rate*dt);
}
export function pocketWork(oxygen,deposit,cover){
 const air=max(0,oxygen-.075),fines=max(0,deposit-.02),leaves=max(0,cover-.15);
 return air/(air+.17)*fines/(fines+.23)*leaves/(leaves+.32);
}

// The open mouth is a slot between banks. At the bed scale the soft
// relief bears feet. The lower walls shield less of a tall visitor.
export function rimHeight(p,x,z,rec){
 if(rec?.earth)return relief(rec,x,z);
 const dx=x-p.x,dz=z-p.z;
 const u=dx*cos(p.yaw)+dz*sin(p.yaw),v=dz*cos(p.yaw)-dx*sin(p.yaw);
 const edge=hypot(max(0,Math.abs(u)-.33*p.length),v)-.5*p.width;
 return rim(p)*max(0,1-(edge/(.24*p.width))**2);
}
export function pocketCover(p,a,rec){
 if(!p||a.carried||a.falling)return 0;
 const dx=a.x-p.x,dz=a.z-p.z;
 const u=dx*cos(p.yaw)+dz*sin(p.yaw),v=dz*cos(p.yaw)-dx*sin(p.yaw);
 const gap=.5*(p.width-a.width*a.sizeScale);
 if(gap<=0)return 0;
 const bottom=a.y-.5*a.height*a.sizeScale-p.bed;
 const depth=rec?.earth?shoulder(rec,p,.78*p.width)-max(bottom,relief(rec,a.x,a.z)):rim(p)-max(0,bottom);
 return clamp(depth/(a.height*a.sizeScale))*clamp(1-hypot(max(0,Math.abs(u)-.33*p.length),v)/gap);
}

const still={x:0,z:0};
export function conditions(eco,key,p,along){
 const cover=eco.canopyAt(key,p.bed,along);
 return {cover,work:pocketWork(eco.foodAt('marineOxygen',key),eco.foodAt('sedimentFood',key),cover)};
}
export function occupiedPocket(a,eco,key){
 const p=pocketBed(a);
 const {cover,work}=conditions(eco,key,p,a.homeAlong);
 // Conditional steady state of an occupied site in background flow.
 p.bound=pocketRates(cover,still,work).limit;
 return p;
}
export function nearestPocket(pockets,a,rec){
 let nearest,dist=a.len*a.sizeScale*5;
 for(const p of pockets??[]){
  // Approach the nearest point along the lip. A builder can find
  // the near end before the centre comes within sensing distance.
  const dx=a.x-p.x,dz=a.z-p.z,c=cos(p.yaw),s=sin(p.yaw);
  const along=rec?.earth?min(.33*p.length,max(-.33*p.length,dx*c+dz*s)):0;
  const radial=hypot(dx-along*c,dz-along*s);
  const d=hypot(rec?.earth?max(0,radial-.5*p.width):radial,a.y-p.bed);
  if(d<dist){nearest=p;dist=d;}
 }
 return nearest;
}

// The structure stays at its location even if the builder moves or dies.
// A returning animal or another settler can resume work on the same lip.
export function stepPockets(sectors,residents,ctx,dt){
 for(const a of residents){
  if(a.stride?.walker!=='amphipod'||a.carried||a.falling||a.alive===false||a.ashore||a.releaseAlarm||!a.stride.contacts)continue;
  const rec=sectors.get(a.sectorKey);
  if(!rec)continue;
  const pockets=rec.pockets??=[];
  let p=nearestPocket(pockets,a,rec);
  if(!p){
   p=pocketBed(a);
   const {work}=conditions(ctx.ecology,a.sectorKey,p,ctx.alongWorldFn(ctx.land,p.x,p.z));
   if(!work)continue;
   pockets.push(p);
  }
  // Building occurs only within reach, without pulling on the builder.
  if(hypot(p.x-a.x,p.z-a.z)<.27*p.length&&Math.abs(p.bed-a.bedY)<.11*p.length)p.tended=true;
 }
 for(const [key,rec] of sectors){
  const list=rec.pockets;
  if(!list?.length)continue;
  for(let i=list.length-1;i>=0;i--){
   const p=list[i],floor=ctx.land.height(p.x,p.z);
   const {cover,work}=conditions(ctx.ecology,key,p,ctx.alongWorldFn(ctx.land,p.x,p.z));
   const flow=ctx.sea?.flow?.(p.x,p.z)??still;
   const rate=pocketRates(cover,flow,p.tended&&floor<ctx.seaLevel?work:0);
   consolidate(p,rate,dt);
   if(p.tended)buildSlot(rec,p,ctx.land,dt);
   p.tended=false;
   if(p.bound<.001&&rate.limit===0||Math.abs(floor-p.bed)>p.width)list.splice(i,1);
  }
 }
}

// The same two banks and rounded ends define the bearing surface.
export function drawPockets(list,eye,ground,out,span){
 for(const p of list){
  const distance=eye?hypot(p.x-eye.x,p.bed-eye.y,p.z-eye.z):0;
  if(distance>1.8)continue;
  const h=rim(p);
  if(h<.00002)continue;
  const c=cos(p.yaw),s=sin(p.yaw),r=.5*p.width,w=.24*p.width;
  const y=ground?.height(p.x,p.z)??p.bed;
  const point=(x,z)=>[p.x+c*x-s*z,y,p.z+s*x+c*z];
  const random=randomSequence((p.x*1e5)^(p.z*1e7));
  const sand=(x,z,dy,dx,dz,width,height,tone)=>{
   const e=span(out,x-dx,y+dy,z-dz,x+dx,y+dy,z+dz,width,
    .431*tone,.35*tone,.226*tone,1,.014,1,height/width,.88);
   if(e)e.micro=e.bedAligned=true;
  };
  const wall=(a,b)=>{
   const x=.5*(a[0]+b[0]),z=.5*(a[2]+b[2]),dx=b[0]-a[0],dz=b[2]-a[2];
   const tone=.81+.23*random();
   sand(x,z,0,dx,dz,w*(.89+.16*random()),h*(.84+.16*random()),tone);
   // Bind small, angular grains into the crest of each bank. Use the
   // bearing surface for height, including where the banks curve.
   if(distance>.32)return;
   for(let i=0;i<11;i++){
    const u=random()-.5,v=(random()-.5)*2*w/hypot(dx,dz);
    const gx=x+u*dx-v*dz,gz=z+u*dz+v*dx;
    const size=w*(.055+.127*random()),angle=6.28*random();
    sand(gx,gz,.94*rimHeight(p,gx,gz),size*cos(angle),size*sin(angle),size*.77,min(h*.19,size),tone*(.62+.97*random()));
   }
  };
  for(const side of [-1,1]){
   const u=.33*side*p.length;
   for(let i=0;i<7;i++){
    const a=.5*Math.PI+i*Math.PI/7,b=a+Math.PI/7;
    wall(point(u-side*r*cos(a),r*sin(a)),point(u-side*r*cos(b),r*sin(b)));
   }
   for(let i=-3;i<3;i++)wall(point(.11*i*p.length,side*r),point(.11*(i+1)*p.length,side*r));
  }
 }
}
