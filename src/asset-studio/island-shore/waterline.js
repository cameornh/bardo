import {stride} from './hydraulic-grid.js';

// Cell-centred finite volumes end at a wet/dry face. The interpolant needs
// one more sample to intersect the actual finer terrain. Use the wet trace
// on the uphill side of that face, leaving the stored depth and all fluxes
// untouched. A dry ridge shared by two pools takes the lower trace. Never
// extrapolate down a step or use an extended sample as another source.
const offsets=[1,-1,stride,-stride,1+stride,1-stride,-1+stride,-1-stride];
export const filmDepth=.0003;
export function bankLevel(cells,k,bed,links){
 let h=Infinity;
 for(let i=0;i<8;i++){
  if(i===4&&h<Infinity)break;
  const p=i<4&&links?links[i]:cells.get(k+offsets[i]);
  if(!p||!(p.d>filmDepth)||p.blend!==1)continue;
  const level=p.bed+p.d;
  if(level<=bed&&level<h)h=level;
 }
 return h===Infinity?undefined:Math.min(h,bed-filmDepth);
}

// Idle survey data have only a height. Keep the temporary depths private
// so the extra samples can never be mistaken for a hydraulic column.
export function restingSurface(patch,highWater){
 const surface=new Map();
 for(const c of patch.values()){
  const bias=Math.min(c.sill,highWater);
  const d=bias-c.bed;
  if(d>filmDepth)surface.set(c.k,{x:c.x,z:c.z,k:c.k,bias,bed:c.bed,d,blend:1,stain:0,foam:0,weight:1});
 }
 for(const c of patch.values()){
  if(surface.has(c.k))continue;
  // Dry extensions have no depth and cannot become sources.
  const bias=bankLevel(surface,c.k,c.bed);
  if(bias!==undefined)surface.set(c.k,{x:c.x,z:c.z,k:c.k,bias,blend:1,stain:0,foam:0,weight:1});
 }
 return surface;
}
