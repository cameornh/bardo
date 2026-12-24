import {loftGeometry,sections,rememberSections,loftVolume} from './carved-solid.js';

// Transfer both the render boundary and its physical samples. Only
// uncut courses use the stream. Cuts are synchronous journal operations.
self.onmessage=({data:{desc,stride,cached}})=>{
 if(cached)rememberSections(desc,cached);
 const loft=sections(desc),g=loftGeometry(desc,stride);
 // Pre-integrate the physical mass as part of the same background job.
 loftVolume(desc);
 const {position,normal,access}=g.attributes;
 const arrays=[position.array,normal.array,access.array,g.index.array];
 const transfer=arrays.map(a=>a.buffer);
 if(!cached)transfer.push(loft.radii.buffer);
 postMessage({loft:cached?null:loft,arrays},transfer);
};
