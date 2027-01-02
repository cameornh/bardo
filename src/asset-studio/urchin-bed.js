import {reefGround,meadowSalt,meadowSite} from './submerged-cover.js';
import {yieldingDepth,displacedRim} from './sediment-column.js';

const {max,min,hypot}=Math;
const clamp=x=>max(0,min(1,x));

// The survey resolves limestone country, not each stone. A new sand
// sheet can cover that lag. A resolved rigid support has no loose layer.
export function bottomLayer(land,x,z,h,span,solid=false){
 const d=land.shoreDistance?.(x,z);
 const f=land.sedimentAt?.(x,z);
 const sand=land._sandTerrainRef;
 // Reconstruct the geological boundary beneath the mobile sand. An
 // excavation must not raise the boundary or leave film on fresh fill.
 const change=sand?(sand.base?.driftHeight?.(x,z)??0)+(sand.version?sand.offset(x,z):0):0;
 const rock=reefGround(x+land.x,z+land.z,d,change-h);
 const soft=solid?0:max(0,(rock?f?.sheet??0:yieldingDepth(f))+change);
 const sediment=clamp(soft/(.25*span));
 const scour=land.coastProfile?(meadowSite(land,x,z,h).scour??1):0;
 return {soft,film:1-sediment,deposit:sediment*(1-clamp(scour))};
}
export const accessibleLayer=(s,p)=>s.urchin.dig?p.deposit:p.film;

export function urchinHabitat(s,land,x,z,h){
 const d=land.shoreDistance?.(x,z);
 if(land.coastProfile&&meadowSalt(land,x,z,h,d)<.58)return 0;
 return accessibleLayer(s,bottomLayer(land,x,z,h,s.span));
}

// Sample on the same transect as the other grazers. Bare rock can
// interrupt a meadow. Test the actual point after the survey offset.
export function urchinPlots(s,land,plots){
 return plots.filter(p=>urchinHabitat(s,land,p.x,p.z,p.bed)>.05);
}

// Strokes deepen the depression in the remaining loose column.
// Wash reduces the working depth. Actual infill needs loose material.
// The equilibrium is also the prior for an undisturbed resident.
export function workingDepth(a,s,layer,scope,flow){
 const H=a.height*a.sizeScale;
 const drive=s.urchin.dig*scope*layer.deposit;
 const wash=.47+4*flow*flow;
 const limit=min(H,layer.soft);
 const rate=drive+wash;
 const depth=limit*drive/rate;
 return {depth,rate,drive};
}
export function coverHeight(a,depth){
 const L=a.len*a.sizeScale,H=a.height*a.sizeScale;
 return depth+displacedRim(L,a.width*a.sizeScale,H,H,depth);
}

// A moving test sweeps an elliptical section. Mix this volume into
// intersected banks, releasing bound grains in place. The banks store
// a fraction, so repeated passes cannot create or destroy sediment.
export function stirBanks(rec,a,advance,penetration){
 if(!rec||!a.burrowDepth||!(advance+penetration>0))return;
 const W=a.width*a.sizeScale,L=a.len*a.sizeScale;
 const swept=W*(advance*a.burrowDepth+penetration*L)*Math.PI/4;
 function mix(p,x,z,r){
  const separation=hypot(x-a.x,z-a.z);
  const overlap=clamp((r+.5*W-separation)/min(W,2*r));
  if(overlap&&Math.abs(p.bed-a.bedY)<a.burrowDepth+r)
   p.bound*=Math.exp(-overlap*swept/(Math.PI*r*r*p.length));
 }
 for(const p of rec.pockets??[])mix(p,p.x,p.z,.5*p.width);
 for(const p of rec.galleries??[])for(const port of p.ports)mix(p,port.x,port.z,p.r);
}
