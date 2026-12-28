import {heaveTime} from './wave-support.js';
import {frondMaterial,reach} from './pelagic-drift.js';
import {pigmentAnimal} from './individual-traits.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {randomSequence} from './family.js';

// Luidia on open sand. Probe each arm on the actual bed so the tips
// follow the bottom even on the flank of a sandbar.
export function greyStar(land,x0,z0,span,sea,rand,begin,stroke,item){
 if(rand()>.54)return;
 for(let attempt=0;attempt<5;attempt++){
  const x=x0+(.1+.8*rand())*span,z=z0+(.1+.8*rand())*span;
  const y=land.height(x,z),d=land.shoreDistance(x,z);
  if(d> -6||d< -64||sea-y<.55||sea-y>3.4)continue;
  const slope=Math.hypot(land.height(x+.16,z)-y,land.height(x,z+.16)-y);
  if(slope>.034)continue;
  const size=.073+.062*rand(),angle=rand()*6.28;
  begin(x,z,size,.047,false).seafloor=true;
  const tint=.85+.27*rand();
  for(let i=0;i<5;i++){
   const yaw=angle+i*2*Math.PI/5+.11*(rand()-.5),curl=(rand()-.5)*.95;
   const len=size*(.85+.15*rand());
   let px=x,pz=z,py=y+.077*size;
   for(let k=1;k<=7;k++){
    const u=k/7,a=yaw+curl*u*u,c=Math.cos(a),s=Math.sin(a);
    const qx=px+c*len/7,qz=pz+s*len/7,qy=land.height(qx,qz)+size*(.074-.054*u);
    const width=size*(.138-.112*u);
    stroke(px,py,pz,qx,qy,qz,width,[.27*tint,.226*tint,.175*tint],.68,18,2.35);
    stroke(px,py+.77*width,pz,qx,qy+.77*width,qz,width*.46,[.128,.112,.105],.8,9,2.05);
    for(const side of [-1,1]){
     const w=width*side*.91;
     stroke(px-s*w,py+.36*width,pz+c*w,qx-s*w*.9,qy+.31*width,qz+c*w*.9,width*.245,[.69,.54,.34],.65,6,1.63);
    }
    px=qx;py=qy;pz=qz;
   }
  }
  item({x,y:y+.06*size,z,r:size,materialId:'live-sea-star',label:'Gray sea star · soft-bottom predator'});
  return;
 }
}

// The survey clips an already transported field. Neither observing a
// patch nor crossing the edge of its periodic sample changes its history.
export function visitRafts(land,sea,eco,eye,range,worldAtShore,visit,outside){
 const r=eco?.origins?.rafts;
 if(!r?.field||!(r.offshore>0||r.approach>0))return;
 const d=land.shoreDistance(eye.x,eye.z),along=ALONG_DIR_X*eye.x+ALONG_DIR_Z*eye.z;
 if(d>range*2||Math.abs(eye.y-(sea?.seaLevel??0))>range+4)return;
 const parts=r.field.parts;
 for(let slot=0;slot<parts.length;slot++){
  const p=parts[slot],u=p.u+r.along,v=p.v+r.inland;
  const j0=Math.ceil((along-range-u)/reach),j1=Math.floor((along+range-u)/reach);
  for(let j=j0;j<=j1;j++){
   // Alongshore metres are a projection. Invert the curved strand at
   // this particular alongshore coordinate before bracketing the water.
   const a=j*reach+u;
   const offset=a-along;
   const center=land.shoreDistance(eye.x+ALONG_DIR_X*offset,eye.z+ALONG_DIR_Z*offset);
   for(let i=Math.ceil((center-range-v)/reach);i*reach+v<=center+range;i++){
    const across=i*reach+v;
    if(across> -2)continue;
    // The two regional stocks set the frond area carried by each tracer.
    // Blend over the exchange region so crossing it keeps a continuous crown.
    const offshore=Math.max(0,Math.min(1,(-across-34)/12));
    const supply=(1-offshore)*r.approach/1.2+offshore*r.offshore/3;
    if(supply<=0)continue;
    const [x,z]=worldAtShore(land,across,a);
    if((x-eye.x)**2+(z-eye.z)**2>range*range)continue;
    const datum=sea?.seaLevel??land.climate.seaLevelOffset;
    if(outside?.({x,y:datum-p.depth,z,size:p.r+1}))continue;
    // Keep the open-water habitat boundary on the tide. A passing lip
    // or trough cannot repeatedly recruit and retire the same branch.
    const bed=land.height(x,z);
    if(bed>datum-.28)continue;
    const level=sea?.height?.(x,z)??datum;
    // The waterplane of the upper canopy displaces (.5+gas)/h
    // tissue volumes per metre of immersion (see immerse).
    const tau=heaveTime(p.r,p.weight*p.h/(.5+p.gas));
    const support=sea?.supportHeight?.(x,z,tau,p)??level;
    const y=Math.max(bed+p.h,support-p.depth);
    if((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2>range*range)continue;
    const seed=land.seed^(Math.imul(i,19349663)+Math.imul(j,73856093)+Math.imul(slot+1,83492791));
    visit({x,y,z,seed,level,tau,across,along:a,r:p.r,h:p.h,gas:p.gas,depth:p.depth,yaw:p.yaw,supply});
   }
  }
 }
}

// Both the transect and field guide frame an existing concentration.
// Include nearby pieces in depth as well as on the surface.
export function raftView(land,sea,eco,eye,range,worldAtShore){
 const sites=[];
 visitRafts(land,sea,eco,eye,range,worldAtShore,p=>sites.push(p));
 let best,score=-Infinity;
 for(const p of sites){
  const local=sites.filter(q=>Math.abs(p.x-q.x)<1&&Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.88);
  const value=local.reduce((v,q)=>v+q.r*q.r/(1+8*Math.max(0,q.level-q.y-q.h)),0)/
   (1+.009*Math.hypot(p.x-eye.x,p.z-eye.z));
  if(value<=score)continue;
  score=value;
  const x=local.reduce((v,q)=>v+q.x,0)/local.length,z=local.reduce((v,q)=>v+q.z,0)/local.length;
  const r=Math.max(...local.map(q=>Math.hypot(q.x-x,q.z-z)+q.r));
  best={x,y:p.y,z,r};
 }
 return best;
}

export function drawRafts(land,sea,eco,eye,worldAtShore,rows,segment,record,display){
 const visible=[],range=display?.range??68;
 visitRafts(land,sea,eco,eye,range,worldAtShore,p=>{
  p.distance=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
  visible.push(p);
 },display?.outside);
 visible.sort((a,b)=>a.distance-b.distance);
 for(const p of visible){
  const start=rows.length;
  if(display)display.append(p,frondAxes(p,sea),drawFrond,rows,segment);
  else drawFrond(p,sea,rows,segment);
  if(start===rows.length)continue;
  // The stems are suspended in water, even over a shallow patch of sand.
  for(let i=start;i<rows.length;i++){
   rows[i].bedAligned=true;
   rows[i].materialId=frondMaterial;
  }
  if(land.regionalPalms)pigmentAnimal(land.seed,{speciesId:'floating-sargassum',id:p.seed},rows,start,rows.length);
  const below=p.level-p.y-p.h;
  record({speciesId:'floating-sargassum',commonName:'Floating Sargassum',preReduced:!!display,
   state:below>.01?'drifting '+Math.round(100*below)+' cm below the surface':'drifting at the surface'},start,rows.length);
 }
}

// Contact and drawing sample one skeleton. Keep the order and locations
// of load-bearing twigs independent of the viewing distance.
export function frondStems(p,sea){
 const stems=[];
 drawFrond(p,sea,null,null,stems);
 return stems;
}

// For an observation ray the soft blades and gas bladders can hide
// a resident too. Only collect this larger set when framing a view.
export function frondScreen(p,sea){
 const screen=[];
 drawFrond(p,sea,screen,(list,x,y,z,u,v,w,r)=>{
  list.push({a:[x,y,z],b:[u,v,w],r});
 });
 return screen;
}

// A local frame rotated onto the supported plane. The previous vertical
// shear stretched the twigs as the opposite ends crossed a breaking lip.
function frondAxes(p,sea){
 const {x,z,r,yaw,tau,level}=p;
 const read=(a,b)=>sea?.supportHeight?.(a,b,tau,p)??sea?.height?.(a,b)??level;
 const dx=(read(x-r,z)-read(x+r,z))/(2*r),dz=(read(x,z-r)-read(x,z+r))/(2*r);
 const ny=1/Math.hypot(dx,1,dz),nx=dx*ny,nz=dz*ny,k=1/(1+ny);
 const c=Math.cos(yaw),s=Math.sin(yaw);
 const u=nx*c+nz*s,v=nz*c-nx*s;
 return [c-k*nx*u,-u,s-k*nz*u, nx,ny,nz, -s-k*nx*v,-v,c-k*nz*v];
}

function drawFrond(p,sea,rows,segment,stems){
 const {x,y,z,seed,r,h,supply,gas}=p,rand=randomSequence(seed^0x51b917);
 const [ax,ay,az,bx,by,bz,cx,cy,cz]=frondAxes(p,sea);
 const point=(u,v,w)=>[x+r*(u*ax+v*cx)+h*w*bx,y+r*(u*ay+v*cy)+h*w*by,z+r*(u*az+v*cz)+h*w*bz];
 const width=r*Math.min(1.48,Math.sqrt(supply/.57));
 const shade=.69+.58*rand(),green=.48+.27*rand();
 const stem=(a,b,w)=>stems?stems.push({a,b,r:width*w}):segment(rows,...a,...b,width*w,.245*shade,.125*shade,.023,1,.13,0,.85,.68);
 const blade=(a,b,w,tint)=>segment(rows,...a,...b,width*w,.48*tint,green*.48*tint,.046*tint,1,.085,0,.32,.63);
 const phase=rand()*6.28,curve=.09+.16*rand();
 let last=point(-.92,0,-.71);
 for(let i=0;i<11;i++){
  const u=(i+1)/11,bend=phase+u*6.2;
  const x0=1.77*u-.92,z0=curve*(Math.sin(bend)-Math.sin(phase));
  const root=point(x0,z0,.39*Math.sin(bend)-.41);
  stem(last,root,.023);
  last=root;
  const side=i%2?1:-1,spread=(.43+.47*rand())*(1-.44*u);
  const tint=shade*(.68+.52*rand()),lean=.69*rand()-.33;
  const curl=rand()*5.5,buoy=rand()<.5?2:3;
  let branch=root;
  for(let j=1;j<=5;j++){
   const t=j/5;
   const a=x0+spread*t*(lean+.38*t+.22*Math.sin(curl+4*t));
   const b=z0+side*spread*t*(1-.3*t);
   const tip=point(a,b,.49*Math.sin(curl+4*t)-.09);
   stem(branch,tip,.015);
   branch=tip;
   const lip=j%2?1:-1,span=.13+.16*rand();
   const w=1.58*rand()-.82;
   if(!stems){
    blade(tip,point(a+span*(.68*lip+lean),b+side*span*.63,w),.043,tint);
    if(j<5)blade(tip,point(a-span*.45*lip,b+side*.93*span,-.24-.61*w),.034,.81*tint);
   }
   if(!stems&&j===buoy){
    // Total gas volume varies with the cube of vesicle radius.
    const radius=.035*r*Math.cbrt(gas/.11*supply/.57);
    const bladder=point(a-.052,b+.074*side,.84);
    stem(tip,bladder,.012);
    const vesicle=segment(rows,...point(a-.052,b+.074*side,.84-radius/h),...point(a-.052,b+.074*side,.84+radius/h),
     radius,.73*shade,.404*shade,.061,1,.055,0);
    if(vesicle&&typeof vesicle==='object')vesicle.bladder=true;
   }
  }
 }
}
