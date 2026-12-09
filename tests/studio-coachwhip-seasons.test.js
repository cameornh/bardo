import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';

// Opt in to full food-web runs. Compare the original autumn start with
// a spring start so the cohorts experience different first seasons.
const years=Number(process.env.BARDO_COACHWHIP_YEARS);
if(years)for(const [seed,start] of [[2187,245],[788,100]]){
 test('coachwhip and mouse persistence, seed '+seed,t=>{
  const e=world(seed,start);
  for(let year=1;year<=years;year++){
   const before=e.duneBudgets.snakes.recruited??0;
   let error=0;
   for(let d=0;d<365;d++){
    for(let h=0;h<24;h+=6)advance(e,1+(start-1+d)%365,h,6);
    error=Math.max(error,residuals(e).dunes);
   }
   const {mice,snakes}=e.dunes;
   const recruited=e.duneBudgets.snakes.recruited-before;
   t.diagnostic(JSON.stringify({seed,year,mice,snakes,recruited,error}));
   assert.ok(error<1e-9 && recruited>0 && mice>0 && snakes>0);
  }
 });
}
