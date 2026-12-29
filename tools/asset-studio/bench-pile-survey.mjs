// Run after bench-beach surveyEdits. Compare exactly the same supported
// deposits and wet station coordinates in one or more checkouts.
// node tools/asset-studio/bench-pile-survey.mjs /tmp/run/piles.json /path/to/control
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {CELL,key} from '../../src/asset-studio/island-shore/hydraulic-grid.js';
import {solidBed as direct} from '../../src/asset-studio/island-shore/structure.js';

const [path,...controls]=process.argv.slice(2);
const trace=JSON.parse(await readFile(path,'utf8'));
const footprint=.44*CELL,stations=new Map();
let count=0;
for(const frame of trace){
 const sites=frame.sites=new Float64Array(frame.sites);
 frame.stations=[];
 for(let i=0;i<sites.length;i+=3){
  const k=key(sites[i]/CELL,sites[i+1]/CELL);
  if(!stations.has(k))stations.set(k,{});
  frame.stations.push(stations.get(k));
  count++;
 }
}
const runs=await Promise.all([process.cwd(),...controls].map(async root=>{
 const {BedGrid,solidBed}=await import(pathToFileURL(resolve(root,'src/asset-studio/island-shore/structure.js')));
 const data=new Float64Array(count),times=[];
 function replay(){
  const st={},grid=BedGrid&&new BedGrid(CELL,footprint);
  let k=0;
  for(const {field,sites,stations} of trace){
   // Fresh snapshot identity on every replay. Keep it across repeated
   // calls only when the live solver also retained the deposit.
   if(field)st.shoreBed={...field};
   for(let i=0;i<sites.length;i+=3){
    const x=sites[i],z=sites[i+1],bed=sites[i+2];
    data[k++]=grid?grid.sample(st,x,z,bed):solidBed(st,x,z,bed,footprint,stations[i/3]);
   }
  }
 }
 return {root,data,times,replay};
}));
assert.ok(count>0&&trace[0].field);
for(let i=0;i<16;i++){
 for(const run of runs){
  const start=performance.now();
  run.replay();
  if(i>=4)run.times.push(performance.now()-start);
 }
 for(const run of runs.slice(1))assert.deepEqual(run.data,runs[0].data);
 runs.reverse();
}
// Even with no control checkout, check every result against the
// ordinary, unindexed contact path outside the timing window.
let lifted=0,k=0;
const st={};
for(const {field,sites} of trace){
 if(field)st.shoreBed=field;
 for(let i=0;i<sites.length;i+=3){
  const bed=sites[i+2],expected=direct(st,sites[i],sites[i+1],bed,footprint);
  assert.equal(runs[0].data[k++],expected);
  if(expected>bed)lifted++;
 }
}
assert.ok(lifted>0&&lifted<count);
console.log(trace.length,'surveys,',count,'stations,',lifted,'raised');
for(const {root,times} of runs){
 times.sort((a,b)=>a-b);
 console.log(root,'ms per full replay, median / max',times[6].toFixed(3),times.at(-1).toFixed(3));
}
