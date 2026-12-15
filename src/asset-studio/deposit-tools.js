// Lift or splash a handful of the actual material under the pointer. Each
// bed node stores volume as thickness times cell area, independent of camera.
import {bindHeldGrains} from './physical-hand.js';
import {Vector3} from 'three';
import {BED_CELL} from './material-bed.js';
import {activeMass,phaseState,surfaceState} from './material-reactions.js';
import {takeDeposit} from './deposit-heat.js';

// On a live sphere grab, integrate the portion of each finite deposit cell
// inside the sphere. Subcell samples also cover grips smaller than one bed cell.
function clippedDeposit(cell,point,radius,bottom,bed){
 const position=new Vector3();
 let volume=0;
 const cellX=cell.x*BED_CELL,cellZ=cell.z*BED_CELL,step=BED_CELL/4;
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const x=cellX+(i-1.5)*step,z=cellZ+(j-1.5)*step;
  const q=radius**2-(point.x-x)**2-(point.z-z)**2;
  if(q<=0)continue;
  const dy=Math.sqrt(q),lo=Math.max(point.y-dy,bottom),hi=Math.min(point.y+dy,bottom+cell.h);
  if(lo>=hi)continue;
  const v=(hi-lo)*step**2;
  position.x+=x*v;position.y+=(hi+lo)*.5*v;position.z+=z*v;volume+=v;
 }
 if(!volume)return null;
 position.divideScalar(volume);
 if(bed.liquid)volume*=cell.thermal?.melt??1;
 if(volume<1e-7)return null;
 return {position,volume,radius:.87*Math.cbrt(3*volume/(4*Math.PI)),material:bed.material,owner:cell.owner,gripOffset:position.clone().sub(point)};
}

export function disturbDeposit(sim,bed,point,force=null,radius=1.65*BED_CELL,layerBottom=null){
 if(!bed||sim.heldDeposit||sim.heldChunk)return false;
 const m=bed.material,area=BED_CELL**2,extent=Math.ceil(radius/BED_CELL);
 const i=Math.round(point.x/BED_CELL),j=Math.round(point.z/BED_CELL),samples=[];
 let total=0;
 for(let x=i-extent;x<=i+extent;x++)for(let z=j-extent;z<=j+extent;z++){
  const cell=bed.at(x,z);
  if(!cell?.h)continue;
  if(layerBottom){
   const packet=clippedDeposit(cell,point,radius,layerBottom(x,z),bed);
   if(packet){samples.push({cell,packet});total+=packet.volume;}
   continue;
  }
  const dx=x*BED_CELL-point.x,dz=z*BED_CELL-point.z;
  const weight=Math.max(0,1-(dx*dx+dz*dz)/radius**2);
  const mobile=bed.liquid?(cell.thermal?.melt??1):1;
  const volume=Math.min(radius*Math.sqrt(weight),cell.h)*area*weight*mobile;
  if(volume<1e-7)continue;
  const r=.87*Math.cbrt(3*volume/(4*Math.PI));
  const top=sim.matter.groundHeight(sim,x*BED_CELL,z*BED_CELL)+(bed.liquid?cell.h:0);
  const position=new Vector3(x*BED_CELL,top+r,z*BED_CELL);
  samples.push({cell,packet:{position,volume,radius:r,material:m,owner:cell.owner,gripOffset:position.clone().sub(point)}});
  total+=volume;
 }
 if(!samples.length||sim.matter.activeCount+samples.length>768)return false;
 const key='handful-'+(++sim.chunkSerial);
 const group=sim.matter.addPackets(sim,key,m,samples.map(s=>s.packet),true,key);
 const state=surfaceState(m,key,point.clone(),4*total**(2/3),total*m.density);
 state.mass=total*m.density;state.h=0;state.fuel=0;state.water=0;state.bulkWater=0;
 for(const {cell,packet} of samples){
  const kg=packet.volume*m.density;
  const source=cell.thermal??surfaceState(m,'',packet.position,area,kg);
  const share=kg/activeMass(source);
  state.trapped+=(source.trapped||0)*packet.volume/total;state.h+=source.h*packet.volume/total;state.fuel+=source.fuel*packet.volume/total;
  if(source.charFuel)state.charFuel=(state.charFuel??0)+source.charFuel*packet.volume/total;
  state.water+=source.water*share;state.bulkWater+=source.bulkWater*share;
  if(cell.thermal)takeDeposit(cell.thermal,kg);
  cell.h=Math.max(0,cell.h-packet.volume/area);
 }
 Object.assign(state,phaseState(m,state.h),{group,radius:Math.cbrt(total)*.4});
 group.thermal=state;sim.materialWorld.loose.set(key,state);bed.version++;
 if(samples.some(s=>s.cell.thermal&&s.cell.thermal===sim.materialWorld.probe))sim.materialWorld.probe=state;
 if(layerBottom){
  const grip=sim.sphereGrip;
  for(const packet of group.packets){
   const body=packet.body,mass=body.mass();
   packet.sphereHeld=true;grip.packets.push(packet);
   grip.items.push({body,mass,local:new Vector3(),offset:packet.gripOffset});
   grip.mass+=mass;
  }
  bindHeldGrains(sim,group.packets);
 }else if(force===null){
  group.grip={target:point.clone()};sim.heldDeposit=group;bindHeldGrains(sim,group.packets);
 }else{
  const speed=Math.min(4,force*.045/(total*m.density));
  sim.soundContacts?.impulse(point,m,radius,force,bed.liquid?{volume:total,speed}:undefined);
  for(const {packet} of samples){
   const v=packet.gripOffset.clone();v.y=0;v.multiplyScalar(.7*speed/radius);v.y=speed;
   packet.body.setLinvel(v,true);
  }
 }
 return true;
}
