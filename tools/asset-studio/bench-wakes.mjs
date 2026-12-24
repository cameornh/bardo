// Isolate contact, hydraulic update and publication from rendering and AI.
// Run from the repository root with node tools/asset-studio/bench-wakes.mjs.
import {Pools} from '../../src/asset-studio/island-shore/pools.js';
import {WaterExchange,fluidImpulse} from '../../src/asset-studio/animal-water.js';
const dt=1/24,N=32,strokes=6;
function experiment(wake){
 const sea={height:()=>.245,openHeight:()=>.245,flow:(x,z)=>({x:.16,y:0,z:.025})},land={height:()=>0};
 const p=sea.pools=new Pools(sea,land.height),ctx={sea,land};
 const durations=[];
 let bytes;
 for(let j=0;j<200;j++){
  const start=performance.now();
  const e=new WaterExchange(ctx,dt);
  for(let n=0;n<N;n++)for(let i=0;i<strokes;i++){
   const t=j/6+3*i+5*n;
   const x=.004*j+.032*Math.cos(t),z=.52*n+.035*Math.sin(t),y=.17+.022*Math.sin(t+.3);
   const c=wake?e.point(x,y,z,.245,0):e.at(x,z,.245,0);
   const q={vx:.24,vy:.1,vz:.11};
   for(let k=0;k<3;k++)fluidImpulse(q,.091,c,.07*(c.u-q.vx),.07*(c.v-q.vy),.07*(c.w-q.vz),.07);
  }
  e.finish();p.advance(dt);
  const data=p.snapshot();
  const ms=performance.now()-start;
  if(j>=60)durations.push(ms);
  bytes=data?.byteLength??data.wake.byteLength+data.columns.byteLength;
 }
 durations.sort((a,b)=>a-b);
 return {model:wake?'depth resolved':'mean',medianMs:+durations[70].toFixed(3),
  p95Ms:+durations[133].toFixed(3),columns:p.cells.size,faces:p.wake?.rows.size??0,bytes};
}
console.table([false,true,true,false].map(experiment));
