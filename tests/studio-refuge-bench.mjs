// CPU time, separate from the renderer. Run with node tests/studio-refuge-bench.mjs.
import {Scene} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';

const seed=2187,land=new Wetland(seed,undefined,null,1,1.65);
const sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
eco.reset(seed,land.climate);
const physics={},wind={speed:2,x:1,z:1};
const props=new CoastalPropsView({scene:new Scene(),uniforms:{},spectralOptics:true,
 islandShore:true,sketchWildlife:true,activePhysics:physics},'');
props.land=land;physics.shore={props};
sim.assignSupport=(...args)=>props.assignSupport(...args);
sim.smallBedWildlife=sim.speciesCare=sim.sketchWildlife=sim.spectralWildlife=sim.habitatTravel=true;
sim.spawn(land,eco);
const geo=sim._shelters;
const samples={begin:[],step:[],canReach:[],total:[],tick:[]};
const elapsed={};
let calls=0,hits=0;
for(const name of ['begin','step','canReach']){
 const run=geo[name];
 geo[name]=function(...args){
  const start=performance.now(),result=run.apply(this,args);
  elapsed[name]+=performance.now()-start;
  if(name==='canReach'){calls++;hits+=Number(result);}
  return result;
 };
}
for(let i=-15;i<160;i++){
 for(const k of Object.keys(samples))elapsed[k]=0;
 if(!i)calls=hits=0;
 const start=performance.now();
 sim.step(.05,land,wind,null,eco,physics);
 if(i===-15)checkEntrances();
 if(i<0)continue;
 elapsed.tick=performance.now()-start;
 elapsed.total=elapsed.begin+elapsed.step+elapsed.canReach;
 for(const [name,values] of Object.entries(samples))values.push(elapsed[name]);
}
props.dispose();
console.log('Eligible residents',geo.occupants.length,'access checks',calls,'accepted',hits);
for(const [name,values] of Object.entries(samples)){
 const ordered=values.slice().sort((a,b)=>a-b);
 console.log(name,'median / p95 ms',ordered[79].toFixed(3),ordered[151].toFixed(3));
}

// A short unprompted run can repeat the same blocked encounter many
// times. Separately sweep a copy of a generated bird across 40 stances at
// each occupied shell, turning in place as a control. No animals are moved.
function checkEntrances(){
 const a=sim.agents.find(a=>a.speciesId==='wilsons-plover');
 const lift=a.bipedRig.legH+.54*a.height*a.sizeScale;
 let count=0,front=0,back=0;
 for(const p of geo.occupants){
  const o=p.refuge?.door;
  if(o?.kind!=='shell')continue;
  const yaw=Math.atan2(o.dz,o.dx);
  for(let mm=5;mm<=200;mm+=5){
   const x=o.x-.001*mm*Math.cos(yaw),z=o.z-.001*mm*Math.sin(yaw);
   const bird={...a,x,z,y:land.height(x,z)+lift,yaw,pitch:0,headYaw:0};
   front+=Number(geo.canReach(bird,p,true));
   bird.yaw+=Math.PI;
   back+=Number(geo.canReach(bird,p,true));
   count++;
  }
 }
 console.log('Shell stances',count,'facing in',front,'turned away',back);
}
