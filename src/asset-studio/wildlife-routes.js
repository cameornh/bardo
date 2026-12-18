import {barriers,blocked} from './wildlife-barriers.js';
import {pitch,cell,limit} from './wildlife-paths.js';
import {SAND_METRES} from './wind-sand.js';
import {bodyLength} from './island-shore/animal-contact.js';

const reach=32,local=cell*limit;
const axes=[[1,0],[-1,0],[0,1],[0,-1]];
export function bodyClearance(a){
 const l=bodyLength(a);
 return Math.max(.001,.45*Math.min(a.width??.32*l,a.kind ? .25*l : a.height??.25*l)*(a.sizeScale??1));
}

// A sand arch has a floor and a roof. The normal heightfield reports
// the top. Under the arch use the unraised floor and sweep its packets.
export function floorBelow(land,x,z,y){
 const st=land._sandTerrainRef;
 if(!st?.shoreBed?.islands?.length)return land.height(x,z);
 if(y!==-Infinity){
  const top=land.height(x,z);
  if(top<=y)return top;
 }
 const base=land._baseLandForSand;
 return (base.faunaHeight??base.height).call(base,x,z)+(st.base?.driftHeight?.(x,z)??0)+(st.version?st.offset(x,z):0);
}

// Skip empty stretches between edits. The hard limit bounds the cost of a
// continent of connected terrain. Rigid tests sweep continuously, including
// walls narrower than the terrain sampling interval.
function terrainRange(land,x,z,dx,dz){
 const st=land._sandTerrainRef;
 if(!st)return land.faunaHeight?0:reach;
 if(!st.version)return 0;
 if(!st.tile)return reach;
 let last=0;
 const side=SAND_METRES;
 // At most five tile columns per ray, regardless of the edit history.
 const x0=Math.floor((Math.min(x,x+dx*reach)-.5)/side),x1=Math.floor((Math.max(x,x+dx*reach)+.5)/side);
 const z0=Math.floor((Math.min(z,z+dz*reach)-.5)/side),z1=Math.floor((Math.max(z,z+dz*reach)+.5)/side);
 for(let tx=x0;tx<=x1;tx++)for(let tz=z0;tz<=z1;tz++){
  if(!st.tile(tx,tz))continue;
  const u=(tx+.5)*SAND_METRES-x,v=(tz+.5)*SAND_METRES-z;
  const half=.54*SAND_METRES,along=u*dx+v*dz;
  if(Math.abs(u*dz-v*dx)<=half&&along>=-half&&along<reach+half)last=Math.max(last,along+half);
 }
 return Math.min(reach,last);
}

export function extendedProbe(a,land,mode,pass){
 const field=barriers(land),st=land._sandTerrainRef;
 if(!st?.version&&land.faunaHeight&&(!field||
    a.x<field.minX||a.x>field.maxX||a.z<field.minZ||a.z>field.maxZ))return;
 const {x,z}=a,r=bodyClearance(a);
 const y=Number.isFinite(a.y)?a.y:land.height(x,z)+r;
 const air=mode==='air';
 if(air&&!blocked(field,x,y,z,x,y+reach,z,r))return;
 let wide=false;
 for(const [dx,dz] of axes){
  if(blocked(field,x,y,z,x+reach*dx,y,z+reach*dz,r))continue;
  if(air)return;
  const end=terrainRange(land,x,z,dx,dz);
  if(!end)return;
  let h=floorBelow(land,x,z,y),closed=false;
  const stride=st?.tile ? .12 : pitch;
  const count=Math.ceil(end/stride);
  for(let i=1;i<=count;i++){
   const u=x+i*stride*dx,v=z+i*stride*dz;
   const b=floorBelow(land,u,v,y);
   if(!pass(h,b,stride)){closed=true;break;}
   if(i*stride>=local)wide=true;
   h=b;
  }
  if(!closed)return;
 }
 if(field||wide)return [x,z,y];
}

// A shallow approach along a steep wall can pass a directional slope
// test. Check the cross-slope too, only on cells with displaced sand.
export function stableSlope(land,x,z,y,u,v,bed,h,run,grade=1.15){
 const st=land._sandTerrainRef;
 if(!run||!st?.version||!st.tile||!st.offset(u,v))return true;
 const across=floorBelow(land,u+(v-z),v-(u-x),y)-h;
 return Math.hypot(h-bed,across)<=run*grade+1e-6;
}

// Continue long walks and 3D travel with a seeded persistent random walk.
// Every accepted segment costs its length. A blocked proposal changes the
// heading instead of jumping to a disconnected destination. This avoids
// allocating a room-sized 3D flood fill per animal.
export function followRoute(land,anchor,speed,seconds,random,mode,pass,r,level){
 let [x,z,y]=anchor;
 const field=barriers(land),air=mode==='air',swim=mode==='swim',drift=mode==='drift';
 let bed=floorBelow(land,x,z,y);
 const lift=Math.max(r,y-bed);
 let remaining=Math.min(reach*2,speed*seconds);
 let angle=random()*Math.PI*2,slope=0,run=0;
 const stride=air ? .12 : pitch;
 let rejected=0;
 for(let i=0;i<1800&&remaining>1e-7;i++){
  if(run<=0){
   run=.25+random()*Math.max(.4,Math.min(5,speed*6));
   angle+=2.4*(random()-.5);
   slope=air?1.8*(random()-.5):swim ? .76*(random()-.5) : 0;
  }
  const step=Math.min(stride,remaining)/Math.hypot(1,slope);
  const u=x+step*Math.cos(angle),v=z+step*Math.sin(angle);
  const h=floorBelow(land,u,v,y);
  const py=air?y+slope*step:swim?Math.min(level-r,Math.max(h+r,y+slope*step)):
   drift?Math.max(h+r,y):h+lift;
  const distance=Math.hypot(step,py-y);
  if(distance>remaining+1e-7)break;
  const clear=air?py>=h+r:pass(bed,h,step)&&
   (swim||drift||stableSlope(land,x,z,y,u,v,bed,h,step,mode==='bottom'?1:1.15));
  if(!clear||blocked(field,x,y,z,u,py,v,r)){
   if(++rejected>=24)break; // A closed or newly occupied cell has no useful next step.
   angle+=Math.PI*(.55+.9*random());run=0;continue;
  }
  rejected=0;x=u;y=py;z=v;bed=h;remaining-=distance;run-=distance;
 }
 return [x,z,y];
}
