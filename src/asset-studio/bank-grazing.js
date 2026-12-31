import {REED_TILE} from './wetland.js';
import {stemFrame,stemIntact,marshCover} from './coastal-periwinkles.js';
import {notice} from './animal-attention.js';
import {crabAnatomy} from './crab-form.js';

export const purple='purple-marsh-crab';
const {hypot,min,max,floor,atan2}=Math;

// The same burrow inventory supports mud feeders and stem grazers. A
// grazer needs a rooted culm within a short round trip of the opening.
// Consult neighbouring tiles too, without consuming a snail's stem slot.
export function bankStem(sim,land,cache,x,z,range){
 if(!land.crowns&&!sim.marshCrowns)return;
 let best,nearest=range;
 for(let i=floor((x-range)/REED_TILE);i<=floor((x+range)/REED_TILE);i++){
  for(let j=floor((z-range)/REED_TILE);j<=floor((z+range)/REED_TILE);j++){
   const key='bank/'+i+'/'+j;
   if(!cache.has(key)){
    const crowns=sim.marshCrowns?.(i,j,land)??land.crowns(i,j);
    cache.set(key,crowns.filter(p=>p.speciesId==='smooth-cordgrass').map(p=>stemFrame(p,sim)));
   }
   for(const stem of cache.get(key)){
    const distance=hypot(stem.x-x,stem.z-z);
    if(distance>=nearest||!(stem.height>0)||!stemIntact(stem,sim.marshStand))continue;
    nearest=distance;best=stem;
   }
  }
 }
 return best;
}

export function stemGrazer(stem,sex,size){
 const width=.019+.009*size;
 // Larger shells, especially those of males, take on the violet cast.
 const violet=size*(sex==='M'?1:.72);
 return {speciesId:purple,commonName:'Purple marsh crab',scientific:'Sesarma reticulatum',
  width,len:.91*width,height:.55*width,burrowRadius:.85*width,forageStem:stem,
  color:[.096+.013*violet,.073-.018*violet,.054+.065*violet],
  accent:[.178+.037*violet,.108-.019*violet,.076+.063*violet],stateLabel:'foraging beside cordgrass'};
}

// Resolve the rooted axis at claw height. A broken base is no longer a
// feeding site. The stock is standing swale tissue in this stretch.
function stemPoint(stem,bed,y){
 const f=max(0,min(1,(y-bed)/stem.height));
 return {x:stem.x+f*stem.dx,z:stem.z+f*stem.dz};
}
export function grazeBank(a,ctx,waterAt,history){
 const stem=a.forageStem,site=a.foodSector??a.sectorKey;
 const w=a.width*a.sizeScale,form=crabAnatomy(a);
 const bed=stem&&ctx.land.height(stem.x,stem.z);
 const green=stemIntact(stem,ctx.marshStand)&&marshCover(ctx.ecology,site)>0&&bed>=waterAt(stem.x,stem.z);
 const goal=green?stemPoint(stem,bed,a.y):{x:a.burrowX,z:a.burrowZ};
 const dx=goal.x-a.x,dz=goal.z-a.z,d=hypot(dx,dz);
 const lateral=.5*w*form.tip,forward=.69*a.len*a.sizeScale;
 const side=a.clawRight?1:-1;
 const gap=d-(green?hypot(forward,lateral):0);
 const speed=max(-1.6*w,min(3.8*w,5*gap));
 a.vx=d?dx*speed/d:0;a.vz=d?dz*speed/d:0;
 a.yaw=atan2(dz,dx)-(green?side*atan2(lateral,forward):0);
 a.state=green?'foraging':'returning';
 a.stateLabel=green?'approaching cordgrass':'returning to bank burrow';
 if(!green)return false;
 notice(a,stem.id,'food',goal.x,bed+.5*w,goal.z,.5,ctx.time,.4);
 // Use the solved pincers, including their actual opening and elevation.
 for(const c of a.crabRig.claws){
  if(c.tipY<bed||c.tipY>bed+stem.height)continue;
  const p=stemPoint(stem,bed,c.tipY);
  if(hypot(c.tipX-p.x,c.tipZ-p.z)>.5*w*form.finger+.0013)continue;
  a.state='feeding';a.stateLabel='clipping cordgrass';
  return !history&&c.open<.27;
 }
 return false;
}
