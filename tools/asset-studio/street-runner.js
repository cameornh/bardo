import {street} from './wake-street.js';

self.onmessage=({data})=>{
 const run=street({...data,record:true});
 self.postMessage(run,run.frames.map(f=>f.buffer));
};
