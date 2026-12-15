// Representative forms for existing, local stocks. Samples are read-only. A site belongs to a world cell even when no viewer is there.
import {Matrix4,Vector3} from 'three';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {duneCoordinate,backshoreExtension} from './coastal-morphology.js';
import {CoastalGroundContact} from './coastal-ground-contact.js';
import {REED_TILE} from './wetland.js';
import {crownTransform,reedPartMatrix} from './reed-stand.js';

export const microLife=[
 // Stock, half-saturation and representative span (metres), not counts per litre.
 {id:'zooplankton',name:'Zooplankton',form:'Calanoid copepod',pool:'plankton',half:.29,span:.0045},
 {id:'marine-bacteria',name:'Marine snow',form:'Bacterial film on suspended debris',pool:'microbes',half:.13,span:.009},
 {id:'meiofauna',name:'Reworked sediment',form:'Meiofaunal activity',pool:'meiofauna',half:.12,span:.045,bed:true},
 {id:'swale-larvae',name:'Swale insect larvae',form:'Midge larva',pool:'swaleLarvae',half:.65,span:.012,bed:true,swale:true},
 {id:'cordgrass-fungi',name:'Cordgrass fungi',form:'Fungal growth on a grazed blade',pool:'marshFungi',half:.006,span:.038,leaf:true}
];
const fungus=microLife.find(s=>s.leaf);
function hash(n){
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const along=(x,z)=>ALONG_DIR_X*x+ALONG_DIR_Z*z;
const sector=(x,z,bay)=>(bay?'bay:':'gulf:')+Math.floor(along(x,z)/FAUNA_SECTOR_M);
function cover(eco,s,key){
 const amount=Math.max(0,(eco.foodAt(s.pool,key)??0)-(s.leaf?0:.02));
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
   if(s.leaf||!!s.swale!==swale||(only&&s!==only))continue;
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

// Follow the same stem and painted hinge used by picking, including wind,
// parked joints, displaced roots and the leaf's quadratic curl.
export function fungalSite(land,eco,site,reeds,physics){
 const asset=reeds.assets[site.variant];
 if(asset?.speciesId!=='smooth-cordgrass'||site.vitality<=0)return;
 const key=sector(site.x,site.z,land.shoreDistance(site.x,site.z)>175);
 const amount=cover(eco,fungus,key),seed=Math.floor(site.x*937+site.z*811)^land.seed;
 if(hash(seed)>=amount)return;
 const part=asset.parts[0],mark=part?.marks?.find(m=>m.id==='leaf-2');
 if(mark?.kind!=='ribbon')return;
 const dy=reeds.disturbedSites?.get(site.id)?.dy??0;
 const root=dy?{...site,y:site.y+dy}:site,stand=physics?.stand;
 const matrix=stand?stand.pose(root,part,new Matrix4()):crownTransform(root).multiply(reedPartMatrix(part));
 const active=physics?.get?.(site.id,part.id),sample=stand?.sample(site);
 const hinges=active?physics.paintedHinges.parts.get(active.key):
  stand?.parked.get(site.id)?.saved.get(part.id)?.hinges??stand?.windWorld?.paintedHinges.parts.get(sample?.site.id+':'+part.id);
 const angle=hinges?.find(h=>h.mark.id===mark.id)?.angle??0;
 const axis=new Vector3(...mark.axis),up=new Vector3(...mark.up);
 const side=axis.clone().cross(up).normalize();
 axis.applyAxisAngle(side,angle);up.applyAxisAngle(side,angle);
 const t=.36+.22*hash(seed+1);
 const blade=q=>new Vector3(...mark.root).addScaledVector(axis,q*mark.length)
  .addScaledVector(up,.48*mark.curl*mark.length*q*q).applyMatrix4(matrix);
 const center=blade(t);
 const tangent=axis.clone().addScaledVector(up,.96*mark.curl*t).transformDirection(matrix);
 side.transformDirection(matrix);
 const normal=side.clone().cross(tangent).normalize();
 center.addScaledVector(normal,.002*site.size);
 return {s:fungus,id:fungus.id+'/'+site.id,key,seed,amount,x:center.x,y:center.y,z:center.z,
  blade,tangent,normal,side,size:fungus.span*site.size,phase:0};
}

export function sampleView(s,land,eco,views,reeds,physics,wind,time,level=land.climate.seaLevelOffset){
 const [x,,z]=(s.swale||s.leaf?views.swale:views.nearshore).target;
 let best,rank=-Infinity;
 function offer(p){
  if(!p||s.leaf&&p.y<level+.12)return;
  const score=p.amount-(s.leaf?.003:.15)*Math.hypot(p.x-x,p.z-z)+.15*p.size/s.span;
  if(score>rank){rank=score;best=p;}
 }
 if(s.leaf){
  const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE);
  for(let r=0;r<=3&&!best;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
   if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
   // Match the stand's exclusion radius around manually placed plants.
   const sites=reeds.tiles?.get((tx+i)+','+(tz+j))??land.crowns(tx+i,tz+j,reeds.assets);
   for(const site of sites){
    if(reeds.placed?.some(p=>Math.hypot(p.x-site.x,p.z-site.z)<=1.1))continue;
    offer(fungalSite(land,eco,site,reeds,physics));
   }
  }
 }else{
  for(const step of [0,-1,1,-2,2,-4,4,-8,8,-16,16]){
   const eye={x:x+step*ALONG_DIR_X,z:z+step*ALONG_DIR_Z,y:level};
   waterSites(land,eco,eye,time,p=>{if(p.y<level-.14)offer(p)},s,level);
   if(best)break;
  }
 }
 if(!best)return null;
 const target=new Vector3(best.x,best.y,best.z);
 const dir=s.leaf?best.normal:s.bed?new Vector3(0,.95,.312):new Vector3(0,.11,.994);
 const position=target.clone().addScaledVector(dir,s.leaf||s.bed?.074:.049);
 if(s.bed){
  const bed=new CoastalGroundContact();
  bed.update(land,position,wind,physics?.sandTerrain);
  position.y+=bed.height(best.x,best.z)+.055*best.size-target.y;
  target.y=bed.height(best.x,best.z)+.055*best.size;
 }
 return {position:position.toArray(),target:target.toArray(),sample:best.id};
}
