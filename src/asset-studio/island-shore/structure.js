import {key} from './hydraulic-grid.js';

export {supportLoads} from './grain-bridges.js';
export {weatherGrains} from './grain-flow.js';

// A water column has area. Test its footprint against the grain,
// keeping the vertical void below a bridge at its actual height.
function span(p,x,z,footprint){
 const dx=Math.max(0,Math.abs(x-p.position.x)-footprint),dz=Math.max(0,Math.abs(z-p.position.z)-footprint);
 const h2=p.radius**2-dx*dx-dz*dz;
 if(h2>0){const h=Math.sqrt(h2);return [p.position.y-h,p.position.y+h,p.radius];}
}
const byFloor=(a,b)=>a[0]-b[0];
function sections(islands,x,z,footprint){
 const spans=[];
 for(const i of islands){
  const b=i.bounds,r=i.radius+footprint;
  if(x<b.x0-r||x>b.x1+r||z<b.z0-r||z>b.z1+r)continue;
  for(const p of i.packets){
   const s=span(p,x,z,footprint);
   if(s)spans.push(s);
  }
 }
 spans.sort(byFloor);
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
function support(spans,bed){
 for(const [lo,hi,r] of spans)if(lo<=bed+r*.32)bed=Math.max(bed,hi);
 return bed;
}
export function solidBed(st,x,z,bed,footprint=0,station){
 const field=st?.shoreBed;
 if(!field?.islands?.length)return bed;
 const bounds=field.bounds;
 if(bounds&&(x<bounds.x0-footprint||x>bounds.x1+footprint||
   z<bounds.z0-footprint||z>bounds.z1+footprint))return bed;
 const spans=station&&field.version!=null?stationSections(field,station,x,z,footprint):
  sections(field.islands,x,z,footprint);
 return support(spans,bed);
}

// Invert the same intersection query for a regular survey. Moving one
// pile can invalidate thousands of empty stations. Project each grain
// onto just the grid points it reaches and retain only nonempty spans.
export class BedGrid{
 constructor(step,footprint=0){
  this.step=step;this.footprint=footprint;
  this.field=null;this.version=null;this.sites=null;
 }
 project(field){
  const {step,footprint}=this,sites=new Map();
  for(const island of field.islands)for(const p of island.packets){
   const {x,z}=p.position,r=p.radius+footprint;
   // Round outwards, including at negative and non-binary grid edges.
   const x1=Math.ceil((x+r)/step),z1=Math.ceil((z+r)/step);
   for(let j=Math.floor((z-r)/step);j<=z1;j++)
    for(let i=Math.floor((x-r)/step);i<=x1;i++){
     const s=span(p,i*step,j*step,footprint);
     if(!s)continue;
     const k=key(i,j),spans=sites.get(k);
     if(spans)spans.push(s);
     else sites.set(k,[s]);
    }
  }
  for(const spans of sites.values())if(spans.length>1)spans.sort(byFloor);
  return sites;
 }
 sample(st,x,z,bed){
  const field=st?.shoreBed;
  if(field!==this.field||field?.version!==this.version){
   this.field=field;this.version=field?.version;this.sites=null;
  }
  if(!field?.islands?.length)return bed;
  const {step,footprint}=this,b=field.bounds;
  if(b&&(x<b.x0-footprint||x>b.x1+footprint||z<b.z0-footprint||z>b.z1+footprint))return bed;
  const i=Math.round(x/step),j=Math.round(z/step);
  if(field.version==null||i*step!==x||j*step!==z)return solidBed(st,x,z,bed,footprint);
  const spans=(this.sites??=this.project(field)).get(key(i,j));
  return spans?support(spans,bed):bed;
 }
}
