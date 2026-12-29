// Replay one calendar year of each mature coast under the same atmospheric
// history. Only the air temperature passed to the food web differs.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import archive from '../../src/asset-studio/island-shore/coastal-history.json' with {type:'json'};
import {run} from './build-coastal-history.mjs';
import {residuals} from '../coastal-recovery.mjs';

const {seeds,samples,first,spacing}=archive;
const requested=process.argv.slice(2).map(Number);
const read=(row,day)=>JSON.parse(gunzipSync(Buffer.from(row[(day-first)/spacing],'base64')));
const species=['bees','snakes'];
function trial(seed,row,airOffset){
 const state=read(row,0),next=read(row,spacing);
 const min={...state.dunes},mean={bees:0,snakes:0};
 let error=0;
 const e=run(seed,(d,sim)=>{
  for(const id of species){
   const n=sim.dunes[id];
   min[id]=Math.min(min[id],n);
   mean[id]+=n/365;
   if(!airOffset&&d===spacing)assert.ok(Math.abs(next.dunes[id]-n)<1e-9,id);
  }
  if(d%30===0)error=Math.max(error,...Object.values(residuals(sim)));
 },{state,airOffset,from:0,until:365});
 error=Math.max(error,...Object.values(residuals(e)));
 assert.ok(error<1e-7,error);
 const result={seed,airOffset,error};
 for(const id of species){
  const brood=e.duneBudgets[id].nest;
  result[id]={min:min[id],mean:mean[id],end:e.dunes[id],recruits:brood.emerged/brood.unit};
  assert.ok(min[id]>0&&e.dunes[id]>0&&brood.emerged>0,id+' at '+airOffset+' C');
 }
 return result;
}
for(const seed of requested.length?requested:seeds){
 const row=samples[seeds.indexOf(seed)];
 assert.ok(row,'Choose an archived regional seed');
 for(const offset of [0,-4,4])console.log(JSON.stringify(trial(seed,row,offset)));
}
