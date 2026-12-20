// Small prescribed loads and boundary temperatures using the beach laws.
import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {gels,GelLinks} from '../src/asset-studio/island-shore/gels.js';
import {MaterialAir} from '../src/asset-studio/material-air.js';
import {surfaceState,conditionLiquid,react} from '../src/asset-studio/material-reactions.js';
import {mixInventory,withdraw} from '../src/asset-studio/material-transfer.js';
import {steep,setCoating} from '../src/asset-studio/fibre-coating.js';
import {shearCapacity} from '../src/asset-studio/surface-film.js';

const library=seedLibrary();
installCoastalMaterials(library);
const material=id=>library.materials.find(m=>m.id===id);
export const water=material('water'),leaf=material('seagrass-wrack');
export function bath(profile={},kg=.35,t=370){
 const b=surfaceState({...water,...profile,initialTemperature:t},'bath',new Vector3(),.03,kg);
 conditionLiquid(b,101325);
 return b;
}
export function sample(m=leaf){
 return surfaceState({...m,initialTemperature:370},'sample',new Vector3(),.006,.015);
}
export function immerse(s,b,time){
 for(let i=0;i<time*8;i++){
  steep(s,b,.125,s.area*.5);
  setCoating(s,.125);
 }
}
export function dry(s,time){
 s.immersed=false;
 const air=new MaterialAir();
 for(let i=0;i<time*2;i++){
  react(s,air,{water:0,vapour:0,heat:0},.5,2);
  setCoating(s,.5);
 }
}
export function treatment(profile,extraWater,seconds,rinse,area){
 const b=bath(profile),s=sample();
 if(extraWater){
  const water=bath({},extraWater);
  mixInventory(b,water,extraWater);withdraw(water,extraWater);
 }
 immerse(s,b,50);
 dry(s,seconds);
 const before={...s.treatment};
 if(rinse){
  immerse(s,bath({},.35,295),rinse);
  dry(s,seconds);
 }
 return {before,film:s.treatment,force:shearCapacity(area,s.treatment.shearPa)};
}

export function piece(id,px,gel){
 return {id,px,pz:0,floor:0,lift:0,thickness:.02,radius:.05,gel,
  invMass:10,revision:0,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,held:true,carrier:{handles:new Set()}};
}
export function bridge(area,facets,gel='shell-glue'){
 const a=piece(0,0,gel),b=piece(1,.1),links=new GelLinks(),local=new Map([[0,a],[1,b]]);
 const step=(dt=1/24)=>links.advance(dt,local);
 const point=new Vector3(.05,.01,0),normal=new Vector3(1,0,0);
 for(let i=0;i<facets;i++)links.touch(a,b,point,null,area/facets,normal,i);
 step();
 return {a,b,step,links,local,capacity:links.links[0]?.capacity??0};
}
export {gels};
