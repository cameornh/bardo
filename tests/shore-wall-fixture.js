import {Vector3} from 'three';
import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../src/asset-studio/coastal-climate.js';

// Two wet courses across the swash. Only the initial grain positions are
// prescribed. Bonding, settling, hydraulic contact and erosion are live.
export function layWall(sim,x,z){
 const r=.081,packets=[];
 for(let row=0;row<2;row++)for(let i=-11;i<=11;i++){
  const u=x+i*iz*2*r,v=z-i*ix*2*r;
  const y=sim.matter.groundHeight(sim,u,v)+r*(2*row+1);
  packets.push({radius:r,volume:4*Math.PI*r**3/3,position:new Vector3(u,y,v)});
 }
 const pile=sim.matter.addPackets(sim,'wall',sim.groundMaterial,packets,true,undefined,true);
 pile.wet=pile.surfaceMoisture=1;
 for(const p of packets)p.shoreWet=1;
}
