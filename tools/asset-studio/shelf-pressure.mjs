// Repeat the same surge on the same generated topography at several
// timestep sizes. Report the time of peak fill as well as its magnitude.
import {fileURLToPath} from 'node:url';
import {Wetland} from '../../src/asset-studio/wetland.js';
import {initialRunup} from '../../src/asset-studio/barrier-geology.js';
import {naturalShelf} from '../../src/asset-studio/coastal-props.js';
import {shelfSurface,shelfPatch} from '../../src/asset-studio/island-shore/shelf-flow.js';
import {AREA,key,Pools} from '../../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../../src/asset-studio/island-shore/face-momentum.js';

export function shelfFixture(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const tile=naturalShelf(land,2,-6),rock=tile.groups.find(g=>g.outcrop);
 const bed=(x,z)=>land.height(x,z),patch=shelfPatch(shelfSurface(tile,rock),bed);
 // Select the largest depression by area, before looking at any currents.
 const unvisited=new Set([...patch.values()].filter(c=>c.sill>c.bed+1e-6));
 const steps=[1,-1,key(0,1),key(0,-1)];
 let largest=[];
 for(const start of unvisited){
  const pan=[start];
  unvisited.delete(start);
  for(const c of pan)for(const step of steps){
   const next=patch.get(c.k+step);
   if(unvisited.delete(next))pan.push(next);
  }
  if(pan.length>largest.length)largest=pan;
 }
 if(!largest.length)throw new Error('No depression in the generated shelf');
 return {bed,tile,rock,patch,largest};
}

export function shelfSurge(){
 const {bed,patch,largest}=shelfFixture();
 return (height,hz)=>{
  let level=0;
  const p=new Pools({openHeight:()=>level},bed);
  p.momentum=new FaceMomentum();
  p.seat(patch,initialRunup);
  const cells=largest.map(c=>p.cells.get(c.k));
  const volume=()=>cells.reduce((v,c)=>v+AREA*c.d,0);
  const initial=volume();
  let peak=initial,at=0,residual=0;
  for(let tick=1;tick<=12*hz;tick++){
   const time=tick/hz;
   level=time<10?height*Math.sin(Math.PI*time/10)**2:0;
   p.advance(1/hz);
   const fill=volume();
   if(fill>peak){peak=fill;at=time;}
   residual=Math.max(residual,Math.abs(p.volume()+p.transit+p.infiltration-p.exchange-p.initial));
  }
  return {height,hz,initial,peak,at,final:volume(),residual};
 };
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const run=shelfSurge();
 for(const height of [.18,.38,.41,.46,.54,.78,1.4])for(const hz of [24,30,60,120]){
  const r=run(height,hz);
  console.log(JSON.stringify({...r,addedLitres:1000*(r.peak-r.initial)}));
 }
}
