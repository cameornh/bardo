import {pigmentAnimal} from './individual-traits.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';

// Same reserves and optical depth as the ecological production calculation.
// A patch's film is distributed over the surviving leaf area.
export const bladeArea=grass=>.4+grass;
export const bladeTransmission=(film,grass)=>Math.exp(-1.35*film/bladeArea(grass));
export function bedExposure(grass){
 return 1/(1+.85*Math.max(0,grass-.15));
}
// A fixed sweep of bottom often misses dispersed prey. Edible biomass
// excludes the reserve. Additional cover increases the search area.
export const bottomEncounter=(x,cover=0)=>x/(x+.025+cover);
export function bladeCover(eco,key){
 if(!eco?.foodAt)return 0;
 const film=Math.max(0,eco.foodAt('epiphytes',key)-.02);
 const area=Math.max(0,eco.foodAt('seagrassHealth',key)-.15);
 return area>0?1-bladeTransmission(film,area):0;
}

const saturate=v=>Math.max(0,Math.min(1,v));
function hash(i){
 i=Math.imul(i^(i>>>16),0x7feb352d);
 i=Math.imul(i^(i>>>15),0x846ca68b);
 return ((i^(i>>>16))>>>0)/4294967296;
}

// A stable, sparse sample of the deposit-feeder pool. Occupancy is evaluated
// from physical substrate, never the moving clipmap. Only the final pose is
// seated on the rendered bed. Looking for worms cannot create a food patch.
export function visitTubeWorms(land,eco,eye,visit){
 const level=land.climate?.seaLevelOffset??0;
 if(!eco?.foodAt||!eye||eye.y>level+2.5||eye.y<level-6)return;
 const spacing=1.32,cx=Math.floor(eye.x/spacing),cz=Math.floor(eye.z/spacing);
 for(let i=cx-2;i<=cx+2;i++)for(let j=cz-2;j<=cz+2;j++){
  const seed=Math.imul(i,19349663)^Math.imul(j,73856093)^land.seed;
  const x=(i+.1+.8*hash(seed))*spacing,z=(j+.1+.8*hash(seed+1))*spacing;
  const d2=(x-eye.x)**2+(z-eye.z)**2;
  if(d2>6.25)continue;
  const y=land.height(x,z),depth=level-y;
  if(depth<.09||depth>3.4||d2+(y-eye.y)**2>6.25)continue;
  const shore=land.shoreDistance(x,z);
  if(shore>0&&shore<=225)continue;
  const key=(shore>225?'bay:':'gulf:')+Math.floor((x*ALONG_DIR_X+z*ALONG_DIR_Z)/FAUNA_SECTOR_M);
  const worms=Math.max(0,eco.foodAt('bedWorms',key)-.02);
  const food=Math.max(0,eco.foodAt('sedimentFood',key)-.02);
  const oxygen=Math.max(0,eco.foodAt('marineOxygen',key)-.02);
  const occupancy=worms/(.55+worms)*saturate(depth/.48);
  if(hash(seed+2)>=occupancy)continue;
  // Low oxygen and an empty deposit leave a retracted animal in its tube.
  const feeding=food/(.34+food)*oxygen/(.16+oxygen);
  visit({x,y,z,key,feeding,phase:hash(seed+3)*6.283,yaw:hash(seed+4)*6.283,
   size:.72+.5*hash(seed+5),distance:Math.sqrt(d2+(y-eye.y)**2)});
 }
}

export function drawTubeWorms(land,eco,eye,bed,time,rows,segment,record){
 visitTubeWorms(land,eco,eye,w=>{
  const start=rows.length,{x,z,yaw,phase,feeding,distance}=w;
  const size=w.size*saturate((2.5-distance)*2);
  if(size<.03)return;
  const c=Math.cos(yaw),s=Math.sin(yaw),sweep=Math.sin(time*.86+phase);
  const point=(u,h,v)=>{
   const px=x+size*(u*c-v*s),pz=z+size*(u*s+v*c);
   return [px,bed.height(px,pz)+size*h,pz];
  };
  function stroke(p,q,r,rgb){
   segment(rows,...p,...q,size*r,...rgb,1,.06,1,1,.62,0,0,0);
  }
  const lip=point(0,.006,0);
  stroke(point(0,-.001,0),lip,.0036,[.34,.22,.11]);
  stroke(lip,point(0,.0066,0),.0029,[.058,.026,.016]);
  if(feeding>.02){
   // The buried body stays put. Two grooved palps sweep the sediment.
   const head=point(.004*feeding,.0065+.006*feeding,0);
   stroke(lip,head,.0023,[.46,.105,.058]);
   const n=distance<.75?9:3;
   for(const side of [-1,1]){
    let p=head;
    for(let k=1;k<=n;k++){
     const t=k/n,spread=side*(.014+.005*Math.sin(phase+3*t+time*.51))+.006*sweep;
     const q=point(.044*t*feeding,.001+(.0055+.006*feeding)*(1-t)+.007*feeding*Math.sin(5.5*t)*(1-t),spread*t*feeding);
     stroke(p,q,.00125-.00064*t,k%3===1?[.54,.17,.078]:[.87,.52,.26]);
     p=q;
    }
   }
  }
  for(let i=start;i<rows.length;i++)rows[i].bedAligned=true;
  if(land.regionalPalms)pigmentAnimal(land.seed,{speciesId:'spionid',id:x+'/'+z},rows,start,rows.length);
  record?.({speciesId:'spionid',commonName:'Spionid worm',scientific:'Spionidae',state:feeding>.02?'sweeping sediment':'retracted'},start,rows.length);
 });
}
