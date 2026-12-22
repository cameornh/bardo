export {supportLoads} from './grain-bridges.js';
export {weatherGrains} from './grain-flow.js';

// A roof is a walking surface, but does not dam the water below its soffit.
export function solidBed(st,x,z,bed,footprint=0){
 const islands=st?.shoreBed?.islands;if(!islands?.length)return bed;
 const bounds=st.shoreBed.bounds;
 if(bounds&&(x<bounds.x0-footprint||x>bounds.x1+footprint||
   z<bounds.z0-footprint||z>bounds.z1+footprint))return bed;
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
 for(const [lo,hi,r] of spans)if(lo<=bed+r*.32)bed=Math.max(bed,hi);
 return bed;
}
