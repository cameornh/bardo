import {bore,reach,sweepSection} from './gallery-section.js';
import {NX,NY,NZ,level,step,east,north,column,refine,take,put,advanceGround,parcel,width} from './sediment-volume.js';

const {floor,min,max,abs,cos,sin,hypot,PI}=Math;
const bed=(1<<level)-1;

// Direct the working stroke along the body and out towards the two
// water intakes. The sweep is a tool envelope only. A target may already
// be empty, blocked by rock or inaccessible from the current excavation.
function rake(p,q){
 const {cells,base}=p.soil;
 const cuts=[];
 const routes={};
 const exit=sign=>routes[sign]??=outlet(p,sign);
 for(let i=0;i<cells.length;i++){
  const u=east(i),v=north(i);
  if(abs(u)>reach+q.r||abs(v)>q.r+q.flare+.45*q.fork)continue;
  let crown=level;
  for(let k=level-1;k>=base;k--){
   if(bore(q,u,(k+.5-level)*step,v)>=0)continue;
   crown=k+1;
   break;
  }
  for(let k=crown-1;k>=base;k--){
   if(bore(q,u,(k+.5-level)*step,v)>=0)break;
   if(!(cells[i]&(1<<k)))continue;
   const blocked=cells[i-1]&cells[i+1]&cells[i-NX]&cells[i+NX]&
    (cells[i]>>>1)&((cells[i]<<1)|1);
   if(blocked&(1<<k))break;
   let sign=east(i)<0?-1:1;
   const pack=crown<level&&!(cells[i]&(1<<crown));
   if(!pack&&(k<level-1||cells[i]>>>level)){
    if(!reaches(exit(sign),i,k)){
     sign=-sign;
     if(!reaches(exit(sign),i,k))break;
    }
   }
   cuts.push({i,k,crown,sign,pack});
   break;
  }
 }
 return cuts;
}

// Pack displaced material into the space vacated behind a downstroke.
// Surplus travels out along the run. Deposit at the end of the stroke,
// then let the bed determine the pile and any subsequent slumping.
function displace(p,{i,k,crown,sign,pack}){
 const s=p.soil;
 let dest=i,to=crown;
 if(!pack){
  const r=p.r/p.length;
  // Stagger the paddle phases to avoid a preferred lattice direction.
  const phase=s.revision*1.1999816148643265+i*2.399963229728653;
  const a=phase%PI-PI/2;
  const range=r*(3.5+min(.6,p.sweep*.4)+1.28*sin(k*5.7+i+phase*.37));
  dest=column(sign*(reach+range*cos(a)),range*sin(a));
  if(dest<0)return false;
  to=NY-Math.clz32(s.cells[dest]);
  if(to>=NY)return false;
 }
 if(!take(s,i,k))return false;
 put(s,dest,to,pack);
 return true;
}

// One pass sweeps at most one layer, charged by actual volume. Once
// the run reaches bearing depth the lateral paddle can advance its own
// front. Repeated strokes against already cleared water cost no material.
export function excavate(p,land,dt,effort,fines,limit=p.cut){
 if(!p.soil){
  refine(p,land.sandMaterial,fines);
  p.dig={depth:0,fork:0,credit:0};
 }
 advanceGround(p,land);
 const d=p.dig;
 if(!effort||dt<=0||d.rest===p.soil.revision)return;
 const target=min(level-p.soil.base,floor(limit/step+1e-6));
 const stroke=PI*p.r*p.r*p.length*p.sweep;
 d.credit+=dt*effort*stroke/parcel(p);
 for(let n=0;n<2*level;n++){
  const depth=min(target,d.depth+1);
  const q=sweepSection(p,depth*step);
  const fork=min(q.fork,d.fork+(d.depth>=target?step/.36:0));
  const cuts=rake(p,{...q,fork});
  if(cuts.length>d.credit)break;
  let moved=0;
  for(const cut of cuts)if(displace(p,cut))moved++;
  d.credit-=moved;
  const done=d.depth===depth&&d.fork===fork;
  d.depth=depth;d.fork=fork;
  advanceGround(p,land);
  if(done&&!moved){
   d.rest=p.soil.revision;
   d.credit=0;
   break;
  }
 }
}

// Generate the supported prior by passing one window of material
// through the same strokes. Unused work cannot be banked for later.
export function establishedBed(p,land,fines,limit=p.cut){
 const volume=NX*NZ*NY*parcel(p);
 excavate(p,land,volume/(PI*p.r*p.r*p.length*p.sweep),1,fines,limit);
 p.dig.credit=0;
 if(limit!==p.cut)delete p.dig.rest;
}

// Six-face flood through the actual empty cells below the free surface.
// Above-bed water cannot bridge a blockage. The two submerged ends must
// belong to the same void as the working chamber. Any uncovered chamber
// cross section is a pressure leak to the sea.
const circuits=new WeakMap();
export function circuit(p){
 const s=p.soil;
 const cached=circuits.get(s);
 if(cached?.revision===s.revision)return cached;
 const result={revision:s.revision,volume:0,ends:[0,0],leak:0};
 circuits.set(s,result);
 const mid=column(0,0),start=(~s.cells[mid])&bed;
 if(!start)return result;
 const connected=new Int32Array(NX*NZ);
 connected[mid]=start&-start;
 flood(s,connected,[mid]);
 let cells=0;
 for(let i=0;i<connected.length;i++){
  const mask=connected[i];
  if(!mask)continue;
  for(let v=mask;v;v&=v-1)cells++;
  if(!(mask&(1<<(level-1)))||s.cells[i]&~bed)continue;
  const u=east(i);
  if(atMouth(p,i))result.ends[+(u>0)]++;
  else result.leak++;
 }
 result.volume=cells*parcel(p);
 return result;
}

function atMouth(p,i){
 return hypot(abs(east(i))-reach,north(i))<=p.r/p.length+step*.5;
}

function flood(s,connected,stack){
 while(stack.length){
  const i=stack.pop();
  const open=~s.cells[i]&bed;
  let fill=connected[i],prev;
  do{
   prev=fill;
   fill=(fill|(fill<<1)|(fill>>>1))&open;
  }while(fill!==prev);
  connected[i]=fill;
  for(const j of [i-NX,i+NX,i%NX?i-1:-1,(i+1)%NX?i+1:-1]){
   if(j<0||j>=connected.length)continue;
   const extra=fill&~s.cells[j]&~connected[j];
   if(extra){connected[j]|=extra;stack.push(j);}
  }
 }
}

// Trace a discharge route back from the submerged end of the stroke.
// Use the bed at the beginning of this sweep. A newly cleared opening
// can carry sediment on the next pass. The surface stroke is in open water.
function outlet(p,sign){
 const route=new Int32Array(NX*NZ),stack=[];
 for(let i=0;i<route.length;i++){
  if(p.soil.cells[i]>>>(level-1)||sign*east(i)<0||!atMouth(p,i))continue;
  route[i]=1<<(level-1);
  stack.push(i);
 }
 flood(p.soil,route,stack);
 return route;
}

function reaches(route,i,k){
 return ((route[i-1]|route[i+1]|route[i-NX]|route[i+NX]|route[i]>>>1|route[i]<<1)&(1<<k))!==0;
}
