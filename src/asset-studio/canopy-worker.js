import {Wetland} from './wetland.js';
import {horizonStandsForCell} from './coastal-lod.js';

import {fitStands} from './stand-lod.js';

let assets,standMeta;
self.onmessage=({data})=>{
 if(data.assets){assets=data.assets;standMeta=data.standMeta;return;}
 // The origin has already been surveyed on the main thread.
 const land=Object.create(Wetland.prototype);
 self.postMessage(data.batch.map(({x,z,habitat,horizon,continuous,stride})=>{
  Object.assign(land,habitat);
  if(horizon)return horizonStandsForCell(land,x,z,continuous,stride);
  const rows=land.crowns(x,z,assets);
  if(!standMeta)return rows;
  const visible=data.placed.length?rows.filter(c=>data.placed.every(p=>Math.hypot(p.x-c.x,p.z-c.z)>1.1)):rows;
  return {sites:visible.filter(c=>standMeta[c.variant].specMax>=120),stands:fitStands(visible,standMeta)};
 }));
};
