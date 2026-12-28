// Compare CPU inputs to the optical film against a second checkout.
// The live GPU stencil is validated separately at startup. Skip drawing,
// film transport and readback here to time only the shoreline survey.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PerspectiveCamera} from 'three';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../../src/asset-studio/coastal-climate.js';
import {HZ,M} from '../../src/asset-studio/island-shore/film-grid.js';
import {Wetland} from '../../src/asset-studio/wetland.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {naturalShelf} from '../../src/asset-studio/coastal-props.js';

async function scene(root){
 const base=pathToFileURL(resolve(root,'src/asset-studio')+'/');
 const module=name=>import(new URL(name+'.js',base));
 const {WindSea}=await module('ocean');
 const {Pools}=await module('island-shore/pools');
 const {CPUFilm}=await module('island-shore/swash');
 const {SwashHistory}=await module('island-shore/swash-history');
 const {shelfSurface}=await module('island-shore/shelf-flow');
 const land={coastVersion:1,seed:2187,barrierRevision:0,shoreDistance:(x,z)=>nx*x+nz*z,
  height(x,z){return this.shoreDistance(x,z)*.047+.09*Math.sin(x*.52-z*.4)-.05*this.barrierRevision;}};
 const sea=new WindSea(6.8,220,.23);
 sea.coastal={land,waveDecayLen:18};
 const camera=new PerspectiveCamera(55,16/9,.05,200);
 const film=new CPUFilm(),history=new SwashHistory(film);
 film.step=()=>film.forcing.image.data;
 const sand={version:0,driftHeight(x,z){return .008*Math.sin(this.version*.1+x+z);}};
 const terrain={version:0,offset(x,z){return -.17*Math.max(0,1-(x*x+z*z)*.1);}};
 const water=(count,shift)=>{
  const p=sea.pools=new Pools(sea,(x,z)=>land.height(x,z)+sand.driftHeight(x,z));
  p.basins={surface:(x,z,h)=>x>0&&z<0?Math.max(h,.035):h};
  for(let j=0;j<count;j++){
   const a=(j-count/2)*9.4+shift;
   p.activate(nz*a,-nx*a,.51);
  }
  return p;
 };
 let pools=water(32,0);
 const times=[];
 function step(tick){
  if(tick===28)terrain.version++;
  if(tick===37)land.barrierRevision++;
  if(tick===42)sea.setWind(12,143,.4);
  if(tick===52)pools=water(32,3.75);
  if(tick===68)pools=water(0,0);
  if(tick===75)pools=water(8,0);
  if(tick%5===0)sand.version++;
  sea.seaLevel=.19*Math.sin(.042*tick);
  sea.sampleTime(tick/HZ);
  sea.crests=sea.crests.filter(c=>sea.time-c.t<c.duration);
  if(tick%3===0)sea.breakCrest(2*tick%31-16,6-tick%13,.8,Math.sin(tick),.6,true);
  if(tick%7===0)sea.ripple(.13*tick,-.24*tick,.063);
  if(tick===30)sea.ripple(.4,-.8,0,true).volume=.041;
  for(const c of pools.cells.values()){
   c.blend=.5+.4*Math.sin(tick*.32+c.z);c.bias=.1*Math.cos(c.x-.21*tick);
  }
  camera.position.set(2+tick*.3,1.6,3-tick*.12);camera.updateMatrixWorld();
  const start=performance.now();
  const values=history.advance(sea,land,sand,terrain,camera,918);
  const elapsed=performance.now()-start;
  if(tick>=16)times.push(elapsed);
  return values;
 }
 return {root,times,step,film,shelfSurface,shelfTimes:[]};
}

function report(root,label,times){
 times.sort((x,y)=>x-y);
 console.log(root,label,'median / p95 ms',...[.5,.95].map(p=>times[Math.floor(p*times.length)].toFixed(3)));
}

const builds=await Promise.all([process.cwd(),...process.argv.slice(2)].map(scene));
const order=builds.slice();
let count=0;
for(let t=0;t<96;t++){
 let reference;
 for(const b of order.reverse()){
  const values=b.step(t);
  if(reference)assert.deepEqual(values,reference,'Forcing mismatch at tick '+t);
  else reference=values;
 }
 count+=builds[0].film.pages.filter(p=>p.active).length*M*M;
}
console.log(count,'active forcing nodes, including interpolated and shared edges');
for(const {root,times,film} of builds){
 report(root,'survey',times);
 film.dispose();
}

// The first film survey over a new shelf needs the full outlet network.
// Give both versions exactly the same rocks and exclude their generation.
const land=new Wetland(2187,undefined,null,1,initialRunup);
const shelves=[[2,-6],[5,-8],[6,-8],[7,-9],[8,-9]].map(([i,j])=>{
 const tile=naturalShelf(land,i,j);
 return [tile,tile.groups.find(g=>g.outcrop&&g.formation)];
});
for(let n=0;n<24;n++){
 let reference;
 for(const b of order.reverse()){
  const start=performance.now();
  const tops=shelves.map(([tile,g])=>b.shelfSurface(tile,g));
  if(n>=4)b.shelfTimes.push(performance.now()-start);
  if(n===0){
   const entries=tops.map(map=>Array.from(map));
   if(reference)assert.deepEqual(entries,reference);
   else{
    reference=entries;
    console.log(entries.reduce((total,list)=>total+list.length,0),'shelf columns');
   }
  }
 }
}
for(const b of builds)report(b.root,'five shelves',b.shelfTimes);
