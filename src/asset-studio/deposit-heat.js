import {Vector3} from 'three';
import {surfaceState} from './material-reactions.js';
import {mixInventory} from './material-transfer.js';
export {withdraw as takeDeposit} from './material-transfer.js';

// Move a well-mixed fraction of a parcel or bed cell. h is specific enthalpy;
// moisture and dissolved water are extensive, while fuel is a mass fraction.
export function depositState(bed,c,cell){
 if(c.thermal)return c.thermal;
 const m=bed.material,area=cell*cell;
 const s=surfaceState(m,'deposit/'+m.id+'/'+c.x+','+c.z,new Vector3(c.x*cell,0,c.z*cell),area);
 s.mass=c.h*area*m.density;s.water=s.mass*m.moisture;s.bulkWater=s.mass*m.waterContent;
 s.radius=cell*.5;c.thermal=s;s.deposit=c;s.depositBed=bed;bed.thermalCells.push(c);
 return s;
}
export function mixDeposit(bed,c,volume,source,cell){
 const m=bed.material,area=cell*cell,incoming=volume*m.density;
 if(!source&&!c.thermal)return;
 depositState(bed,c,cell);
 const dest=c.thermal;
 const src=source??surfaceState(m,'',dest.position,area,incoming);
 mixInventory(dest,src,incoming);
 return dest;
}
