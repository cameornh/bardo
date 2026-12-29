export {supportLoads} from './grain-bridges.js';
export {weatherGrains} from './grain-flow.js';

function sections(islands,x,z,footprint){
 const spans=[];
 for(const i of islands){
  const b=i.bounds,r=i.radius+footprint;
  if(x<b.x0-r||x>b.x1+r||z<b.z0-r||z>b.z1+r)continue;
  for(const p of i.packets){
   // A water column has area. Test its footprint against the grain,
   // keeping the vertical void below a bridge at its actual height.
   const dx=Math.max(0,Math.abs(x-p.position.x)-footprint),dz=Math.max(0,Math.abs(z-p.position.z)-footprint);
   const h2=p.radius**2-dx*dx-dz*dz;
   if(h2>0){const h=Math.sqrt(h2);spans.push([p.position.y-h,p.position.y+h,p.radius]);}
  }
 }
 spans.sort((a,b)=>a[0]-b[0]);
 return spans;
}

// Only fixed stations reuse grain intersections. The snapshot owns its
// survey, so a restore with the same revision or a retired water column
// cannot keep old grains alive. An unversioned pile is always sampled.
const surveys=new WeakMap();
function stationSections(field,station,x,z,footprint){
 let survey=surveys.get(field);
 if(!survey||survey.version!==field.version){
  survey={version:field.version,sites:new WeakMap()};
  surveys.set(field,survey);
 }
 let hit=survey.sites.get(station);
 if(!hit||hit.x!==x||hit.z!==z||hit.footprint!==footprint){
  hit={x,z,footprint,spans:sections(field.islands,x,z,footprint)};
  survey.sites.set(station,hit);
 }
 return hit.spans;
}

// Recheck contact from the current ground up. A roof can become a dam
// when sand rises under it and reopen a gap when the bed erodes.
export function solidBed(st,x,z,bed,footprint=0,station){
 const field=st?.shoreBed;
 if(!field?.islands?.length)return bed;
 const bounds=field.bounds;
 if(bounds&&(x<bounds.x0-footprint||x>bounds.x1+footprint||
   z<bounds.z0-footprint||z>bounds.z1+footprint))return bed;
 const spans=station&&field.version!=null?stationSections(field,station,x,z,footprint):
  sections(field.islands,x,z,footprint);
 for(const [lo,hi,r] of spans)if(lo<=bed+r*.32)bed=Math.max(bed,hi);
 return bed;
}
