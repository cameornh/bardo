// Sample bulk material independently of object picking. Read from the water
// downwards so excavating sand cannot create extra water in the same pickup.
import {BED_CELL} from './material-bed.js';
import {disturbDeposit} from './deposit-tools.js';
import {nearVolume} from './sediment-hand.js';
import {liftGround} from './ground-interaction.js';

export function grabBulkMaterials(sim,sea,point,radius){
 const matter=sim.matter,base=(x,z)=>matter.substrateHeight(sim,x,z);
 let grabbed=false;
 const ground=(x,z)=>matter.groundHeight(sim,x,z);
 const beds=[...matter.beds.values()];
 if(sea){
  grabbed=sea.grabDrops(point,radius);
  // Finite puddles occupy the column immediately above the solid bed.
  const waterBottom=(x,z)=>{
   let liquidDepth=0;
   for(const bed of beds)if(bed.liquid)liquidDepth=Math.max(liquidDepth,bed.sample(x,z));
   return ground(x,z)+liquidDepth;
  };
  if(sea.liftSphere(point,radius,sim.sea?null:waterBottom))grabbed=true;
 }
 // Use the support height of the rendered deposit, even when a prop
 // took the ray hit. Read liquid heights before removing supporting solids.
 beds.sort((a,b)=>Number(b.liquid)-Number(a.liquid));
 for(const bed of beds){
  const support=bed.liquid?ground:base;
  if(disturbDeposit(sim,bed,point,null,radius,(i,j)=>support(i*BED_CELL,j*BED_CELL)))grabbed=true;
 }
 if(!sim.sea&&(point.y+radius>base(point.x,point.z)||nearVolume(sim,point,radius))&&liftGround(sim,point,radius,base))grabbed=true;
 return grabbed;
}
