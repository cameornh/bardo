// Matched 36 s runs. The opening is the only difference. No display work.
import assert from 'node:assert/strict';
import {FireBox,stepTime,sum} from '../../src/fire-flow/model.js';
import {OXYGEN_ENERGY} from '../../src/asset-studio/material-air.js';

function burn(vent){
 const box=new FireBox({vent,feed:.004}),times=[];
 for(let i=0;i<Math.round(36/stepTime);i++){
  const start=performance.now();
  box.step();
  times.push(performance.now()-start);
 }
 times.sort((a,b)=>a-b);
 const {grid:g,budget:b}=box;
 const energyError=sum(g,box.energy)-b.igniter-b.oxygen*OXYGEN_ENERGY+b.lostJ-b.net[2];
 const massError=sum(g,box.fuel)+sum(g,box.oxygen)+sum(g,box.smoke)+sum(g,box.products)-
  b.supplied-box.initialOxygen*g.cells.length-b.net[0]-b.net[1]-b.net[3]-b.net[4];
 assert.ok(Math.abs(massError)<1e-11&&Math.abs(energyError)<1e-6);
 if(!vent)for(const net of b.net)assert.equal(net,0);
 const s=box.stats();
 return {opening:vent,kW:s.power/1000,oxygen:s.oxygen,sootG:s.smoke*1000,energyError,massError,
  medianMs:times[times.length/2],p95Ms:times[Math.floor(.95*times.length)]};
}
const sealed=burn(0),vented=burn(2/3);
console.table([sealed,vented]);
assert.ok(sealed.kW<.01&&vented.kW>10&&vented.oxygen>sealed.oxygen);
