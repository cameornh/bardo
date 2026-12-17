import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {bedById} from './coastal-bed-stocks.js';

// The moving and unloaded animals both follow the edited bottom. A tide can
// strand a crawler, but it won't climb out of the water or scale a sheer step.
export function bedPassable(from,to,run,ceiling){
 return (from>ceiling||to<=ceiling)&&Math.abs(to-from)<=run+1e-6;
}

const pitch=.04,cell=2*pitch,limit=30; // 2.4 m of local travel, sampled every 4 cm
function corridor(land,x,z,bed,dx,dz,ceiling){
 for(let i=1;i<=2*limit;i++){
  const h=land.height(x+i*dx,z+i*dz);
  if(!bedPassable(bed,h,pitch,ceiling))return false;
  bed=h;
 }
 return true;
}

// Only keep an anchor when we can't establish broad access to open water.
// Err on the side of local movement near banks, even if a winding exit exists.
export function openBottom(land,x,z,level){
 // Inland swales can be much wider than the local search. Do not mix
 // them into the offshore survey just because the middle is unobstructed.
 const d=land.shoreDistance?.(x,z);
 if(d>=0&&d<225)return false;
 const bed=land.height(x,z),ceiling=level-.09;
 if(bed>ceiling)return false;
 return corridor(land,x,z,bed,pitch,0,ceiling)&&corridor(land,x,z,bed,-pitch,0,ceiling)&&
  corridor(land,x,z,bed,0,pitch,ceiling)&&corridor(land,x,z,bed,0,-pitch,ceiling);
}

// Active checkpoints still have exact poses. Strip those on eviction, also
// when importing older inactive records. The clock is shared by the sector.
export function recordBedAbsence(saved,land,level,now){
 if(!saved.bedResidents||saved.bedAwaySince!=null)return;
 saved.bedAwaySince=now;
 for(const row of saved.rows){
  if(!row[24]||!bedById.has(row[0]))continue;
  const {x,z}=row[24];
  // The census ends at field 16 unless a handling deadline is still live.
  if(openBottom(land,x,z,level))row.length=row[23]?24:17;
  else row[24]={pocket:[x,z]};
 }
}

// Four-connected shortest paths prevent crossing dry corners or cutting
// through a spit. Only build this temporary field when a pocket reopens.
// The travel budget bounds path length, while the random walk spreads at
// sqrt(time) after several seconds of persistent motion.
export function samplePocket(land,[x,z],ceiling,speed,seconds,random){
 const start=land.height(x,z);
 if(start>ceiling)speed*=.24;
 const budget=Math.min(limit*cell,speed*Math.max(0,seconds));
 if(!budget)return [x,z];
 const radius=Math.floor(budget/cell),side=2*radius+1,count=side*side;
 const depth=new Int16Array(count).fill(-1),queue=new Uint16Array(count);
 const heights=new Float64Array(count),center=radius*(side+1);
 queue[0]=center;depth[center]=0;heights[center]=start;
 const persistence=5; // seconds before a typical turn
 const spread2=Math.max(cell*cell,2*speed*speed*seconds*persistence);
 let picked=center,total=1,tail=1;
 const steps=[[1,pitch,0],[-1,-pitch,0],[side,0,pitch],[-side,0,-pitch]];
 for(let head=0;head<tail;head++){
  const i=queue[head],d=depth[i];
  if(d>=radius)continue;
  const u=x+(i%side-radius)*cell,v=z+(Math.floor(i/side)-radius)*cell;
  for(const [delta,dx,dz] of steps){
   const j=i+delta;
   if(depth[j]!==-1)continue;
   const mid=land.height(u+dx,v+dz);
   if(!bedPassable(heights[i],mid,pitch,ceiling))continue;
   const h=land.height(u+2*dx,v+2*dz);
   if(!bedPassable(mid,h,pitch,ceiling))continue;
   depth[j]=d+1;heights[j]=h;queue[tail++]=j;
   const distance=(d+1)*cell,weight=Math.exp(-distance*distance/(2*spread2));
   // Weighted reservoir draw, without retaining a second list of targets.
   total+=weight;
   if(random()*total<weight)picked=j;
  }
 }
 // A final short step gives even a slow snail movement below grid scale.
 const u=x+(picked%side-radius)*cell,v=z+(Math.floor(picked/side)-radius)*cell;
 const run=Math.min(pitch,budget-depth[picked]*cell)*Math.sqrt(random()),angle=random()*Math.PI*2;
 const px=u+run*Math.cos(angle),pz=v+run*Math.sin(angle);
 return bedPassable(heights[picked],land.height(px,pz),run,ceiling)?[px,pz]:[u,v];
}

function openSite(land,plots,s,level,random){
 // Reuse the current habitat survey, with a sand fallback for a displaced
 // grazer whose former meadow has disappeared. Settlement remains separate.
 const sand=plots.filter(p=>level-p.bed>.16&&level-p.bed<4.8);
 const blades=s.meadow?sand.filter(p=>p.patch>=.36):[];
 const sites=blades.length?blades:sand;
 const start=Math.floor(random()*sites.length);
 for(let i=0;i<sites.length;i++){
  const p=sites[(start+i)%sites.length],angle=random()*Math.PI*2,r=.43*Math.sqrt(random());
  const x=p.x+r*Math.cos(angle),z=p.z+r*Math.sin(angle);
  if(openBottom(land,x,z,level))return [x,z];
 }
}

export function returnBedPose(land,plots,s,pocket,level,clearance,seconds,random){
 const point=pocket?samplePocket(land,pocket,level-clearance,s.speed,seconds,random):
  openSite(land,plots,s,level,random);
 if(!point)return;
 const [x,z]=point,bedY=land.height(x,z);
 return {x,z,bedY,y:bedY+clearance,homeX:x,homeZ:z,homeAlong:x*ALONG_DIR_X+z*ALONG_DIR_Z,
  gait:random()*Math.PI*2,yaw:random()*Math.PI*2,state:'foraging',stateLabel:s.form};
}
