// Offline CPU experiment. Pass one regional seed per process to run in parallel.
// The ordinary run continues uninterrupted beyond the archived year. With
// --mature, change only the initial food web, then replay the exact same
// calendar, weather and tides. No stock corrections during either run.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import archive from '../../src/asset-studio/island-shore/coastal-history.json' with {type:'json'};
import {run,pack,seeds,years,spacing,first,last} from './build-coastal-history.mjs';
import {residuals} from '../coastal-recovery.mjs';

const mature=process.argv.includes('--mature');
const checkpoints=process.argv.includes('--checkpoints');
assert.ok(!(mature&&checkpoints),'Use one experiment at a time');
const requested=process.argv.slice(2).filter(a=>a!=='--mature'&&a!=='--checkpoints').map(Number);
const unpack=s=>JSON.parse(gunzipSync(Buffer.from(s,'base64')));
const checkpoint=(i,d)=>unpack(archive.samples[i][(d-first)/spacing]);

// Replay each adjacent pair. Compare the entire archived state, including
// cohorts and outstanding transfers. Reset the error at each boundary by
// starting the next comparison from the stored predecessor.
function compare(actual,expected,path){
 if(typeof expected==='number'){
  const delta=Math.abs(actual-expected);
  assert.ok(delta<1e-9,path+' differs by '+delta);
  return delta;
 }
 if(!expected||typeof expected!=='object'){
  assert.equal(actual,expected,path);
  return 0;
 }
 assert.deepEqual(Object.keys(actual),Object.keys(expected),path);
 let largest=0;
 for(const key in expected)largest=Math.max(largest,compare(actual[key],expected[key],path+'.'+key));
 return largest;
}
assert.deepEqual(archive.seeds,seeds);
assert.deepEqual([archive.years,archive.first,archive.spacing],[years,first,spacing]);
for(const seed of requested.length?requested:seeds){
 const i=seeds.indexOf(seed);
 assert.ok(i>=0,'Choose a seed from build-coastal-history.mjs');
 if(checkpoints){
  let largest=0,count=0;
  run(seed,(d,e)=>{
   if(d===first||(d-first)%spacing)return;
   const target=checkpoint(i,d);
   largest=Math.max(largest,compare(unpack(pack(e.snapshot())),target,seed+'/'+d));
   count++;
   e.restore(target);
  },{state:checkpoint(i,first),from:first,until:last+1});
  assert.equal(count,archive.samples[i].length-1);
  console.log(seed,count,'transitions, maximum absolute difference',largest);
  continue;
 }
 const state=mature?checkpoint((i+1)%seeds.length,0):undefined;
 if(state)state.seed=seed;
 const until=mature?last+1:365*5;
 const errors={};
 function visit(d,e){
  const year=years+Math.floor(d/365),day=d+365*(years-year);
  if(d>=first&&d<=last&&(d-first)%spacing===0){
   const target=checkpoint(i,d);
   for(const key of ['bees','snakes','mice','spiders']){
    const delta=Math.abs(e.dunes[key]-target.dunes[key]);
    (errors[key]??=[]).push(delta);
    if(!mature)assert.ok(delta<1e-9,key+' on day '+d);
   }
  }
  if(![0,30,154,294,364].includes(day))return;
  const worst=Math.max(...Object.values(residuals(e)));
  assert.ok(worst<1e-6,'Cumulative imbalance '+worst);
  console.log(JSON.stringify({seed,year,day,worst,...e.dunes,bee:e.beeNest,snake:e.coachwhipNest,
   prey:e.guilds.racerunners,scrub:e.succession.cover.scrub,grub:e.duneBudgets.snakes.background,
   food:e.duneBudgets.bees.background,beeFlow:e.duneBudgets.bees.nest,snakeFlow:e.duneBudgets.snakes.nest}));
 }
 const e=run(seed,visit,{state,until});
 if(!mature)visit(until,e);
 for(const [key,a] of Object.entries(errors)){
  assert.equal(a.length,25);
  console.log(seed,key,'mean absolute difference',a.reduce((s,v)=>s+v,0)/a.length,'maximum',Math.max(...a));
 }
}
