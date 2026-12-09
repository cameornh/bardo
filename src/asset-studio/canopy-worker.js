import {Wetland} from './wetland.js';
import {horizonStandsForCell} from './coastal-lod.js';

let assets;
self.onmessage=({data})=>{
 if(data.assets){assets=data.assets;return;}
 // The origin has already been surveyed on the main thread.
 const land=Object.create(Wetland.prototype);
 self.postMessage(data.batch.map(({x,z,habitat,horizon,continuous,stride})=>{
  Object.assign(land,habitat);
  return horizon?horizonStandsForCell(land,x,z,continuous,stride):land.crowns(x,z,assets);
 }));
};
