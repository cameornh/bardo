// Repeatable hand inputs only. Both trials lift the same strand and draw
// the same tail. In the control the tip comes back out above the loop.
import {Vector3} from 'three';
import {cordHz} from './cord.js';

export function* threadCord(bench,through=true,withdraw=false){
  const r=bench.rod;
  const nearest=r.p.reduce((best,p,i)=>p.distanceTo(new Vector3(.15,0,-.09))<r.p[best].distanceTo(new Vector3(.15,0,-.09))?i:best,0);
  bench.pinch(0,nearest);bench.pinch(1,r.p.length-1);
  function* draw(label,duration,left,right){
    const starts=bench.hands.map(g=>g?.goal.clone());
    const steps=Math.round(duration*cordHz);
    for(let i=1;i<=steps;i++){
      const t=i/steps,u=t*t*(3-2*t);
      for(const [j,to] of [left,right].entries())if(to)bench.move(j,starts[j].clone().lerp(new Vector3(...to),u));
      yield label;
    }
  }
  yield* draw('Lift the loop',.42,[.145,.12,-.09],[.28,.18,.12]);
  yield* draw('Bring the tail across',.54,null,[0,.23,-.09]);
  yield* draw('Lower the tip',.42,null,[0,through ? .016 : .22,-.09]);
  yield* draw('Draw the tail out',.55,null,[.33,through ? .016 : .22,-.09]);
  if(withdraw){
    // Retrace the pass while there is still slack, then pull as before.
    yield* draw('Back through the opening',.55,null,[0,.016,-.09]);
    yield* draw('Lift clear',.42,null,[0,.23,-.09]);
    yield* draw('Return above',.55,null,[.33,.22,-.09]);
  }
  yield* draw('Set down',.35,[.145,.022,-.09],[.38,.036,-.07]);
  bench.release(0);
  yield* draw('Regrip',.18);
  bench.pinch(0,0);
  const span=bench.length*.51;
  yield* draw('Pull both ends',1.24,[-span,.08,0],[span,.08,0]);
  yield* draw('Under load',.55);
  bench.release(0);bench.release(1);
  yield* draw('Released',.64);
}
