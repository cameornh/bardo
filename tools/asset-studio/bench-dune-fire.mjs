// Paired material updates, without beach generation, rendering or weather.
import {Vector3} from 'three';
import {seedLibrary} from '../../src/asset-studio/model.js';
import {MaterialWorld} from '../../src/asset-studio/material-world.js';
import {heat,surfaceState,react} from '../../src/asset-studio/material-reactions.js';
import {FireDynamics} from '../../src/asset-studio/fire-dynamics.js';
import {FireCurrent} from '../../src/asset-studio/fire-current.js';
import {AirCurrents} from '../../src/asset-studio/air-current.js';

function sample(speed,flow){
 const m=seedLibrary().materials.find(m=>m.id==='wood');
 const w=new MaterialWorld([m]),fire=w.fire=new FireDynamics(w);
 w.ground=()=>null;w.air.currents=new AirCurrents();
 if(flow)w.plume.patch=new FireCurrent(w.air);
 const sim={materialWorld:w,wind:{speed,heading:30},matter:{groundHeight:()=>0}};
 const s=surfaceState(m,'sample',new Vector3(.35,.09,.25),.14,1.2);
 s.radius=Math.sqrt(s.area/Math.PI);
 heat(s,(800-s.t)*s.mass*m.heatCapacity);
 const costs=[];
 for(let i=0;i<100;i++){
  sim.time=i/8;
  const t=performance.now();
  fire.prepare(sim);
  react(s,w.air,w.air.at(s.position),.125,speed,fire);
  fire.transfer(sim,[s],.125);
  w.air.advance(.125,sim.wind,sim);
  w.plume.setSources([s]);w.plume.step(.125,sim.wind,sim);
  if(i>=20)costs.push(performance.now()-t);
 }
 costs.sort((a,b)=>a-b);
 return {speed,flow,ms:costs[40].toFixed(2),p95:costs[76].toFixed(2),
  kW:(fire.totals.releasedJ/12500).toFixed(2),substeps:w.plume.patch?.steps};
}
console.table([0,1.35,6,20].flatMap(speed=>[sample(speed,false),sample(speed,true)]));
