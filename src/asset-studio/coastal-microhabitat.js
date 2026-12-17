// Representative forms for existing, local stocks. Samples are read-only. A site belongs to a world cell even when no viewer is there.
import {Vector3} from 'three';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {duneCoordinate,backshoreExtension} from './coastal-morphology.js';
import {CoastalGroundContact} from './coastal-ground-contact.js';

export const microLife=[
 // Stock, half-saturation and representative span (metres), not counts per litre.
 {id:'zooplankton',name:'Zooplankton',form:'Calanoid copepod',pool:'plankton',half:.29,span:.0045},
 {id:'marine-bacteria',name:'Marine snow',form:'Bacterial film on suspended debris',pool:'microbes',half:.13,span:.009},
 {id:'meiofauna',name:'Reworked sediment',form:'Meiofaunal activity',pool:'meiofauna',half:.12,span:.045,bed:true},
 {id:'swale-larvae',name:'Swale insect larvae',form:'Midge larva',pool:'swaleLarvae',half:.65,span:.012,bed:true,swale:true},
];
export {hash as siteHash};
function hash(n){
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const along=(x,z)=>ALONG_DIR_X*x+ALONG_DIR_Z*z;
const sector=(x,z,bay)=>(bay?'bay:':'gulf:')+Math.floor(along(x,z)/FAUNA_SECTOR_M);
function cover(eco,s,key){
 const amount=Math.max(0,(eco.foodAt(s.pool,key)??0)-.02);
 return amount/(s.half+amount);
}
const cell=.24;
export function waterSites(land,eco,eye,time,visit,only,level=land.climate.seaLevelOffset){
 if(!eco?.foodAt || eye.y>level+.35 || eye.y<level-5)return;
 const i0=Math.floor(eye.x/cell),j0=Math.floor(eye.z/cell);
 for(let i=i0-2;i<=i0+2;i++)for(let j=j0-2;j<=j0+2;j++){
  const seed=Math.imul(i,19349663)^Math.imul(j,73856093)^land.seed;
  const x=(i+.15+.7*hash(seed))*cell,z=(j+.15+.7*hash(seed+1))*cell;
  const d2=(x-eye.x)**2+(z-eye.z)**2;
  if(d2>.45**2)continue;
  const shore=land.shoreDistance(x,z),bay=shore>225;
  const d=land.coastProfile?duneCoordinate(shore,backshoreExtension(land.coastProfile,along(x+land.x,z+land.z))):shore;
  const swale=d>38&&d<80;
  if(shore>0&&!bay&&!swale)continue;
  const y=land.height(x,z),depth=level-y;
  if(depth<.055||depth>5)continue;
  const key=sector(x,z,bay);
  for(const [k,s] of microLife.entries()){
   if(!!s.swale!==swale||(only&&s!==only))continue;
   const a=seed+10+k*13,amount=cover(eco,s,key);
   if(hash(a)>=amount)continue;
   const phase=hash(a+1)*6.283,t=time*.42+phase;
   // Small bounded excursions cannot carry a sample across its parent cell.
   const px=s.bed?x:x+.003*Math.cos(t),pz=s.bed?z:z+.003*Math.sin(t);
   const py=s.bed?y:level-(.24+.5*hash(a+2)+.002*Math.sin(t*.8))*Math.min(depth,2.4);
   if(!only&&Math.abs(py-eye.y)>.48)continue;
   visit({s,key,id:s.id+'/'+i+'/'+j,x:px,y:py,z:pz,amount,phase,seed:a,
    yaw:6.283*hash(a+3),size:s.span*(.86+.25*hash(a+4))});
  }
 }
}

export function sampleView(s,land,eco,views,physics,wind,time,level=land.climate.seaLevelOffset){
 const [x,,z]=(s.swale?views.swale:views.nearshore).target;
 let best,rank=-Infinity;
 function offer(p){
  const score=p.amount-.15*Math.hypot(p.x-x,p.z-z)+.15*p.size/s.span;
  if(score>rank){rank=score;best=p;}
 }
 for(const step of [0,-1,1,-2,2,-4,4,-8,8,-16,16]){
  const eye={x:x+step*ALONG_DIR_X,z:z+step*ALONG_DIR_Z,y:level};
  waterSites(land,eco,eye,time,p=>{if(p.y<level-.14)offer(p)},s,level);
  if(best)break;
 }
 if(!best)return null;
 const target=new Vector3(best.x,best.y,best.z);
 const dir=s.bed?new Vector3(0,.95,.312):new Vector3(0,.11,.994);
 const position=target.clone().addScaledVector(dir,s.bed?.074:.049);
 if(s.bed){
  const bed=new CoastalGroundContact();
  bed.update(land,position,wind,physics?.sandTerrain);
  position.y+=bed.height(best.x,best.z)+.055*best.size-target.y;
  target.y=bed.height(best.x,best.z)+.055*best.size;
 }
 return {position:position.toArray(),target:target.toArray(),sample:best.id};
}
