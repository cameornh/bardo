// Run with node --expose-gc tests/studio-long-sculpt-memory.mjs
// Compare retained undo entries only. This excludes WebGL and sampled fields.
import {coilVase,localPaint} from './studio-long-sculpt-fixture.js';
import {StudioHistory} from '../src/asset-studio/studio-history.js';
import {History} from '../src/asset-studio/model.js';

if(!global.gc)throw Error('Run with --expose-gc to measure live heap after collection');
function sample(HistoryType){
 const lib=coilVase(),p=lib.assets[0].parts[0],history=new HistoryType();
 global.gc();global.gc();
 const prior=process.memoryUsage().heapUsed;
 for(let i=0;i<30;i++){
  history.push(lib);
  p.strokeStarts.push(p.stamps.length);
  p.stamps.push(localPaint(i));
 }
 global.gc();global.gc();
 const bytes=process.memoryUsage().heapUsed-prior;
 return {bytes,entries:history.past.length};
}

for(let i=0;i<4;i++)console.log({full:sample(History),paged:sample(StudioHistory)});
