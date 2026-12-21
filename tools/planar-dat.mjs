// Run with Node from the project root. Keep timing out of pass/fail checks.
import {foldTrial,cordTrial,freeStrike} from '../src/experiments/dat-trials.js';
import {sweptProject} from '../src/experiments/swept-projection.js';

function time(trial){
 for(let i=0;i<150;i++)trial.run();
 const samples=[];
 for(let i=0;i<21;i++){
  const start=performance.now();
  for(let j=0;j<100;j++)trial.run();
  samples.push((performance.now()-start)*10);
 }
 return samples.sort((a,b)=>a-b)[10];
}
console.log('CPU',process.version,'median microseconds per step, 21 batches of 100');
for(const kind of ['double','edges','single','slide']){
 const rows=[];
 for(const passes of [0,1,3,5,10]){
  const trial=foldTrial(kind,{passes});
  const us=time(trial),result=trial.measure();
  rows.push({kind,passes,us,...result});
 }
 // Give plain XPBD the same measured wall budget as the three-pass trial.
 // Remeasure the actual cost rather than assuming exact linear scaling.
 const iterations=Math.max(5,Math.round(5*rows[2].us/rows[0].us));
 const extra=foldTrial(kind,{iterations});
 rows.push({kind,iterations,us:time(extra),...extra.measure()});
 const projected=foldTrial(kind,{passes:3,sweeps:8});
 rows.push({kind,passes:3,sweeps:8,us:time(projected),...projected.measure()});
 const swept=foldTrial(kind,{passes:3,sweeps:8,projector:sweptProject});
 rows.push({kind,method:'swept',us:time(swept),...swept.measure()});
 for(const row of rows)console.log(JSON.stringify(row));
}
for(const kind of ['withdraw','wrap','crossing'])for(const passes of [0,1,3,5]){
 for(const friction of kind==='withdraw'?[0,.45]:[.45])for(const sweeps of passes===5?[0,8]:[0])
  console.log(JSON.stringify({kind,passes,friction,sweeps,...cordTrial(kind,{passes,friction,sweeps})}));
 if(passes===5)for(const friction of kind==='withdraw'?[0,.45]:[.45])
  console.log(JSON.stringify({kind,passes,friction,method:'swept',...cordTrial(kind,{passes,friction,sweeps:8,projector:sweptProject})}));
}
for(const spin of [0,20,-20])console.log(JSON.stringify({kind:'free',spin,...freeStrike(sweptProject,{spin})}));
