// The first offset separates the pre-existing sculpt from recorded brush
// strokes. Keep the flat, ordered stamps for physics, painting and interchange.
// Only offsets are authored. Sampled fields never go into a library.
import {validatePigment} from './surface-pigment.js';
export const strokeLimit=4096;

export function validateStrokes(part,legacyLimit){
 const {stamps,strokeStarts}=part;
 if(!Array.isArray(stamps)||stamps.length>(strokeStarts===undefined?legacyLimit:strokeLimit))
  throw Error('Library: stamp budget');
 for(const stamp of stamps)validatePigment(stamp);
 if(strokeStarts===undefined)return;
 if(!Array.isArray(strokeStarts)||!strokeStarts.length||strokeStarts.length>stamps.length||
    strokeStarts[0]>legacyLimit)throw Error('Library: stroke boundaries');
 let last=-1;
 for(const i of strokeStarts){
  if(!Number.isInteger(i)||i<=last||i>=stamps.length)throw Error('Library: stroke boundary');
  last=i;
 }
}

export function removeLastStroke(part){
 if(!part.strokeStarts?.length)return false;
 part.stamps.length=part.strokeStarts.pop();
 if(!part.strokeStarts.length)delete part.strokeStarts;
 return true;
}
