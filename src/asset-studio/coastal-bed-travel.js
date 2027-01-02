import {urchinPlots} from './urchin-bed.js';
import {extendedProbe,followRoute,floorBelow,bodyClearance} from './wildlife-routes.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {sampleReachable,pitch,limit} from './wildlife-paths.js';
import {bedById,bedPlots,meadowPlots} from './coastal-bed-stocks.js';

// The moving and unloaded animals both follow the edited bottom. A tide can
// strand a crawler, but it won't climb out of the water or scale a sheer step.
export function bedPassable(from,to,run,ceiling){
 return (from>ceiling||to<=ceiling)&&Math.abs(to-from)<=run+1e-6;
}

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
  if(!row[24]||!bedById.get(row[0])?.bed)continue;
  const {x,z,y}=row[24];
  // Preserve position and bearing in a passage. The returning survey
  // resolves the floor left by intervening work and erosion.
  if(bedById.get(row[0]).duct&&saved.galleries?.some(p=>
    Math.hypot(x-p.x,z-p.z)<.38*p.length&&y<=p.bed+.25*p.length)){
   // Archive the site on the regional bed separately from the
   // resident's stance. Depth can change while a sector is away.
   const pose=row[24];
   if(Number.isFinite(pose.bed)&&Number.isFinite(pose.bedY)&&pose.bed<pose.bedY&&!pose.falling){
    pose.floorClearance=y-pose.bed;
    pose.y=pose.bedY;
   }
   delete pose.spine;
   continue;
  }
  if(row[24].stride?.walker==='amphipod'&&saved.pockets?.some(p=>
    Math.hypot(x-p.x,z-p.z,y-p.bed)<.38*p.length))continue;
  const half=.5*row[10]*(row[14]??1);
  const swimmer=bedById.get(row[0]).swimmer;
  const anchor=extendedProbe({x,z,y,len:row[8],width:row[9],height:row[10],sizeScale:row[14]},land,swimmer?'swim':'bottom',
   (a,b,d)=>swimmer?b<level-2*half:bedPassable(a,b,d,level-half));
  if(anchor){row[24]={pocket:anchor};continue;}
  if(swimmer&&!openBottom(land,x,z,level)){row[24]={pocket:[x,z,y]};continue;}
  // A walker following the flood can resume from its feeding patch even
  // on open sand. Retain the route origin only, just as for a tidal pool.
  if(saved.tidalFlat&&row[4]==='adult'&&bedById.get(row[0]).walker){
   row[24]={pocket:[x,z]};
   continue;
  }
  // Retain development, but discard world coordinates on an open bottom.
  if(openBottom(land,x,z,level))row.length=row[23]?24:row[17]?18:17;
  else{
   const shore=land.shoreDistance?.(x,z);
   row[24]={pocket:shore>=0&&shore<225?[x,z,y]:[x,z]};
  }
 }
}

export function samplePocket(land,[x,z],ceiling,speed,seconds,random){
 if(land.height(x,z)>ceiling)speed*=.24;
 return sampleReachable(land,[x,z],speed,seconds,random,(a,b,d)=>bedPassable(a,b,d,ceiling));
}

function openSite(land,plots,s,level,random){
 // Reuse the current habitat survey, with a sand fallback for a displaced
 // grazer whose former meadow has disappeared. Settlement remains separate.
 const sand=plots.filter(p=>level-p.bed>.16&&level-p.bed<4.8);
 const habitat=s.urchin?urchinPlots(s,land,sand):s.meadow?meadowPlots(s,sand,level):[];
 const preferred=habitat.length?habitat:bedPlots(s,sand,level);
 const sites=preferred.length?preferred:sand;
 const start=Math.floor(random()*sites.length);
 for(let i=0;i<sites.length;i++){
  const p=sites[(start+i)%sites.length],angle=random()*Math.PI*2,r=.43*Math.sqrt(random());
  const x=p.x+r*Math.cos(angle),z=p.z+r*Math.sin(angle);
  if(openBottom(land,x,z,level))return [x,z];
 }
}

export function returnBedPose(land,plots,s,pocket,level,clearance,seconds,random){
 const point=pocket?.length===3?followRoute(land,pocket,s.speed,seconds,random,s.swimmer?'swim':'bottom',
  (a,b,d)=>s.swimmer?b<level-2*clearance:bedPassable(a,b,d,level-clearance),bodyClearance({len:s.span,width:s.span*s.width,height:2*clearance}),level):
  pocket?samplePocket(land,pocket,level-clearance,s.speed,seconds,random):
  openSite(land,plots,s,level,random);
 if(!point)return;
 const [x,z,y]=point,bedY=y==null?land.height(x,z):floorBelow(land,x,z,y);
 return {x,z,bedY,y:y??bedY+(s.swimmer?Math.min((level-bedY)*.6,.7*s.span):clearance),...(y!=null?{confined:true}:null),homeX:x,homeZ:z,homeAlong:x*ALONG_DIR_X+z*ALONG_DIR_Z,
  gait:random()*Math.PI*2,yaw:random()*Math.PI*2,state:'foraging',stateLabel:s.form};
}
