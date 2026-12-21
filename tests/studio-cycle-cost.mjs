// Run with node tests/studio-cycle-cost.mjs outside the test runner.
import assert from 'node:assert/strict';
import {Hz,runTransport} from '../src/experiments/construction/transport.js';

for(const capacity of [20000000,36000000]){
 const config={capacity,speed:1,edits:[{tick:155*Hz,normal:3},{tick:339*Hz,normal:0}],
  checkpoints:Array.from({length:129},(_,i)=>i*5*Hz)};
 const modes=['full','guarded','observe'],times={full:[],guarded:[],observe:[]},runs={};
 for(let i=0;i<18;i++){
  for(const mode of modes){
   const start=performance.now();
   runs[mode]=runTransport({...config,mode});
   if(i>=3)times[mode].push(performance.now()-start);
  }
  modes.push(modes.shift());
 }
 for(const mode of modes){
  for(const key of ['samples','events','end'])assert.deepEqual(runs[mode][key],runs.full[key]);
  const ms=times[mode].sort((a,b)=>a-b)[7].toFixed(2);
  console.log(capacity/1e6+' kg',mode,ms+' ms',runs[mode].solved+' steps solved');
 }
}
