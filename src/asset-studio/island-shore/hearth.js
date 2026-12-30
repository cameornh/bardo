import {Vector3} from 'three';
import {REED_TILE} from '../wetland.js';
import {MaterialAir} from '../material-air.js';
import {addWater,heat,react} from '../material-reactions.js';
import {FireDynamics} from '../fire-dynamics.js';
import {randomSequence} from '../family.js';
import {woodFuel,finishFibres} from './fibre-heat.js';

// The buildings are inherited, including the last firing of the hearth.
// A finite previous supply of heat from kindling, in joules, shared
// across all exposed stock. No continuing fire source or new fuel.
export function lastFiring(seed){
 const random=randomSequence(seed^0x6792a);
 return {joules:2.6e5+2.4e5*random(),age:4-22*Math.log(1-random())};
}

function establish(shore,pad){
 const {props,sim,land}=shore,w=sim.materialWorld;
 const prior=lastFiring(pad.seed),point=new Vector3(pad.x,land.height(pad.x,pad.z),pad.z);
 const nodes=[],weights=[];
 // A ring can straddle a streaming boundary. Admit one thermal section
 // per billet facing the coals and partition one budget over the lot.
 for(let j=Math.floor((pad.z-pad.r)/REED_TILE);j<=Math.floor((pad.z+pad.r)/REED_TILE);j++)
  for(let i=Math.floor((pad.x-pad.r)/REED_TILE);i<=Math.floor((pad.x+pad.r)/REED_TILE);i++){
   const key=i+','+j,tile=props._loadTile(key,land,sim.sandTerrain);
   for(const g of tile.groups){
    if(g.hearth?.x!==pad.x||g.hearth.z!==pad.z||g.spent||props.settledEdits.has(key+':'+g.id))continue;
    // The terrain triangle correction belongs to presentation only.
    const shift=g.shift??0,hit=point.clone();
    hit.y+=shift;
    const source=woodFuel(sim,key,tile,g,hit);
    if(!source||w.lightning.sites.has(source.key))continue;
    source.position.y-=shift;
    source.offset-=shift;
    const s=w.fire.admit(source);
    if(!s)continue;
    const r2=s.position.distanceToSquared(point);
    nodes.push(s);
    (tile.fireSites??=[]).push(s);
    weights.push(s.area/(.12**2+r2));
   }
  }
 if(!nodes.length)return;
 const total=weights.reduce((a,b)=>a+b,0);
 const air=new MaterialAir();
 air.temperature=w.air.temperature;air.humidity=w.air.humidity;
 const history={air},fire=new FireDynamics(history,pad.seed);
 const dt=.125,weather=w.lightning.weather;
 const elapsed=Math.round((prior.age+(sim.time??0))/dt);
 for(const [i,s] of nodes.entries()){
  const {x,y,z}=s.position;
  s.submerged=sim.pondSea.height(x,z)>=y;
  if(!s.submerged)heat(s,prior.joules*weights[i]/total);
 }
 // Replay reaction and mutual heat transfer on the material clock.
 // Open, ventilated boundary for the previous burn. Only the stock
 // crosses into live play. Old exhaust and airborne ash have left.
 for(let i=0;i<elapsed;i++){
  fire.flux.length=0;
  for(const s of nodes){
   if(!pad.indoor&&weather.rainRateMmHr>0)addWater(s,s.area*weather.rainRateMmHr*dt/3600);
   react(s,air,air.at(s.position),dt,sim.wind.speed,fire);
  }
  fire.transfer({shore,wind:sim.wind,time:(i-elapsed)*dt,materialWorld:history},nodes,dt);
  air.cells.clear();
  if(nodes.every(s=>s.t<350&&!s.burning))break;
 }
 for(const s of nodes)finishFibres(sim,s);
}

export function surveyFires(shore){
 const {props,sim}=shore;
 if(!props?.tiles||!sim.materialWorld?.lightning||!sim.materialWorld.fire)return;
 const seen=shore.firings??=new Set();
 for(const tile of props.tiles.values())if(tile.hearths)for(const [key,pad] of tile.hearths){
  if(seen.has(key))continue;
  seen.add(key);
  establish(shore,pad);
 }
}
