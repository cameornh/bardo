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

// A sparse moving lattice in alongshore and cross-shore coordinates.
// Positions depend on integrated transport, never on camera movement.
// Only nearby fronds need the individual gold floats and flattened blades.
export function visitRafts(land,sea,eco,eye,range,worldAtShore,visit){
 const r=eco?.origins?.rafts;
 if(!r||eye.y>(sea?.seaLevel??0)+range)return;
 const d=land.shoreDistance(eye.x,eye.z),along=ALONG_DIR_X*eye.x+ALONG_DIR_Z*eye.z;
 if(d>range)return;
 const cell=18;
 for(let i=Math.floor((d-range-r.inland)/cell);i<=Math.floor((d+range-r.inland)/cell);i++)
  for(let j=Math.floor((along-range-r.along)/cell);j<=Math.floor((along+range-r.along)/cell);j++){
   const seed=land.seed^Math.imul(i,19349663)^Math.imul(j,73856093);
   const rand=randomSequence(seed);
   const across=(i+.08+.84*rand())*cell+r.inland;
   if(across> -2)continue;
   const mass=across< -40?r.offshore/3:r.approach/1.2;
   if(rand()>=.71*mass)continue;
   const [x,z]=worldAtShore(land,across,(j+.08+.84*rand())*cell+r.along);
   const y=sea?.height?.(x,z)??land.climate.seaLevelOffset;
   if(Math.hypot(x-eye.x,y-eye.y,z-eye.z)>range||land.height(x,z)>y-.28)continue;
   visit({x,y,z,seed,r:(.22+.33*rand())*Math.min(1.26,Math.cbrt(mass)),yaw:rand()*6.28});
  }
}
export function drawRafts(land,sea,eco,eye,worldAtShore,rows,segment,record){
 visitRafts(land,sea,eco,eye,17,worldAtShore,({x,y,z,seed,r,yaw})=>{
  const start=rows.length,rand=randomSequence(seed^0x51b917);
  const close=Math.hypot(x-eye.x,z-eye.z,y-eye.y)<5;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const height=(a,b)=>sea?.height?.(a,b)??y;
  const slopeX=(height(x+r,z)-height(x-r,z))/(2*r),slopeZ=(height(x,z+r)-height(x,z-r))/(2*r);
  const point=(u,v,h)=>[x+r*(u*c-v*s),y+h+r*((u*c-v*s)*slopeX+(u*s+v*c)*slopeZ),z+r*(u*s+v*c)];
  for(let i=0;i<11;i++){
   let u=rand()*.95-.5,v=.36*(rand()-.5);
   const dir=(i%2?-1:1),phase=rand()*6.28,shade=.66+.54*rand();
   let prev=point(u,v,.002);
   for(let j=0;j<8;j++){
    const a=phase+.61*j;
    u+=dir*.096;v+=.086*Math.cos(a);
    const tip=point(u,v,.001+.008*Math.sin(a));
    segment(rows,...prev,...tip,r*(close?.015:.047),.31*shade,.173*shade,.034,1,.14,0,.74);
    if(close){
     const side=j%2?1:-1;
     const leaf=point(u+.123*dir,v+side*.123,.011+.009*Math.cos(a));
     segment(rows,...tip,...leaf,r*.034,.38*shade,.266*shade,.044,1,.09,0,.25);
     const bladder=point(u,v,.019+.005*Math.sin(a));
     segment(rows,...bladder,bladder[0]+r*.016,bladder[1]+.002,bladder[2],r*.022,.62,.34,.058,1,.06,0);
    }
    prev=tip;
   }
  }
  if(land.regionalPalms)pigmentAnimal(land.seed,{speciesId:'floating-sargassum',id:seed},rows,start,rows.length);
  record({speciesId:'floating-sargassum',commonName:'Floating Sargassum',state:'drifting on the Gulf surface'},start,rows.length);
 });
}
