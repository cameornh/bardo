// Controlled flyby. Only the predator's path is prescribed. Freeze the
// school habitat and compare with the very same feed-free interval at rest.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {StimulusField,updateAgentAI} from '../../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim} from '../../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../../src/asset-studio/wetland.js';
import {FishNeighborhood} from '../../src/asset-studio/fish-swimming.js';
import {verticalRadius} from '../../src/asset-studio/island-shore/surface-swimming.js';
import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz,ALONG_DIR_X as ax,ALONG_DIR_Z as az} from '../../src/asset-studio/coastal-climate.js';

const cross=(x,z)=>x*ix+z*iz;
const mean=(items,fn)=>items.reduce((sum,a)=>sum+fn(a),0)/items.length;
// Count connected groups using the same five-neighbour limit and sensory
// range as steering. An observation in either direction links two fish.
function groups(fish,school,time){
 const labels=new Map(fish.map(a=>[a,a.id]));
 for(const a of fish){
  for(const {agent} of school.observe(a,time).nearest){
   const from=labels.get(agent),to=labels.get(a);
   if(from!==to)for(const [b,label] of labels)if(label===from)labels.set(b,to);
  }
 }
 return new Set(labels.values()).size;
}

function measure(fish,land,parts){
 const x=mean(fish,a=>a.x),y=mean(fish,a=>a.y),z=mean(fish,a=>a.z);
 const nearest=mean(fish,a=>{
  let d=Infinity;
  for(const b of fish)if(a!==b)d=Math.min(d,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
  return d;
 });
 return {parts,radius:Math.sqrt(mean(fish,a=>(a.x-x)**2+(a.y-y)**2+(a.z-z)**2)),
  nearest,depth:mean(fish,a=>-land.height(a.x,a.z)),alarmed:fish.filter(a=>a.panicTimer>0).length};
}

// Use the actual school spawn geometry, sizes and initial headings. Translate
// the school onto a known slope, with the shoreline ten metres inland.
export function schoolPass(seed,offset=null,{slope=.1,hz=30,surface=false,depth=1,hunterY=-.75}={}){
 const sim=new CoastalFaunaSim(seed);
 sim.spawnSector(0,new Wetland(seed),'gulf');
 const fish=sim.agents.filter(a=>a.speciesId==='baitfish'&&a.podId===0);
 assert.ok(fish.length>1);
 const land={height:(x,z)=>-depth+slope*cross(x,z),shoreDistance:(x,z)=>cross(x,z)-10};
 const cx=mean(fish,a=>a.x),cz=mean(fish,a=>a.z);
 for(const a of fish){
  const fraction=a.y/a.bedY;
  a.x-=cx;a.z-=cz;
  a.bedY=land.height(a.x,a.z);
  a.y=a.bedY*fraction;
  a.podObj.worldX=0;a.podObj.worldZ=0;
 }
 const speed=-fish[0].podObj.driftSign*1.8;
 const hunter={id:'pass',y:hunterY,width:.09,len:.45,vx:speed*ax,vz:speed*az};
 const stimuli=new StimulusField();
 stimuli.land=land;
 const ctx={land,seaLevel:0,stimuli,predatorsSea:offset===null?[]:[hunter],
  waterHeightAtFn:()=>0,fishNeighborhood:new FishNeighborhood(),time:0};
 if(surface){
  ctx.habitatTravel=true;
  ctx.resolveThreat=id=>id===hunter.id?hunter:null;
 }
 const rows=[],breaches=new Set(),cleared=new Set();
 let peak=0;
 for(let i=0;i<12*hz;i++){
  const t=ctx.time=(i+1)/hz;
  hunter.x=(t-3)*hunter.vx+(offset??0)*ix;
  hunter.z=(t-3)*hunter.vz+(offset??0)*iz;
  stimuli.step(1/hz);
  ctx.fishNeighborhood.clear();
  for(const a of fish)ctx.fishNeighborhood.add(a);
  rows.push(measure(fish,land,groups(fish,ctx.fishNeighborhood,t)));
  for(const a of fish){
   const below=a.y<=0;
   updateAgentAI(a,1/hz,ctx);
   if(below&&a.y>0)breaches.add(a.id);
   if(surface){
    if(a.y>verticalRadius(a))cleared.add(a.id);
    peak=Math.max(peak,a.y);
   }
   assert.ok(a.alive!==false&&a.y>land.height(a.x,a.z));
  }
 }
 const result={size:fish.length,rows,breaches:breaches.size};
 if(surface)Object.assign(result,{peak,cleared:cleared.size,stillOut:fish.filter(a=>a.y+verticalRadius(a)>0).length});
 return result;
}

export function response(control,pass){
 const {rows,size,breaches}=pass;
 const window=rows.slice(0,rows.length/2);
 const radius=window.map((s,i)=>s.radius/control.rows[i].radius);
 const spacing=window.map((s,i)=>s.nearest/control.rows[i].nearest);
 const end=rows.slice(-rows.length/6);
 return {size,breaches,alarmed:Math.max(...rows.map(r=>r.alarmed)),
  groups:Math.max(...rows.map(r=>r.parts)),finalGroups:Math.max(...end.map(r=>r.parts)),
  minSpacing:Math.min(...spacing),maxSpacing:Math.max(...spacing),
  minRadius:Math.min(...radius),maxRadius:Math.max(...radius),
  shallow:Math.max(...window.map((s,i)=>control.rows[i].depth-s.depth)),
  finalRadius:mean(end,r=>r.radius)/mean(control.rows.slice(-end.length),r=>r.radius),
  finalAlarm:Math.max(...end.map(r=>r.alarmed))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const seed of [733,3191,842,4253]){
  if(process.argv.includes('--surface')){
   for(const hz of [30,60]){
    for(const [depth,hunterY,slope] of [[1,-.1,.1],[1,-.75,.1],[.75,-.68,0],[2,-1.9,0]]){
     const trial={surface:true,hz,depth,hunterY,slope};
     const quiet=schoolPass(seed,null,trial),pass=schoolPass(seed,0,trial);
     const {size,breaches,cleared,stillOut,peak,rows}=pass;
     console.log(JSON.stringify({seed,hz,depth,hunterY,slope,size,quiet:quiet.breaches,
      breaches,cleared,stillOut,peak,alarmed:rows.at(-1).alarmed,groups:rows.at(-1).parts}));
    }
   }
   continue;
  }
  const control=schoolPass(seed);
  for(const offset of [-6,-.95,0,.95]){
   console.log(JSON.stringify({seed,offset,...response(control,schoolPass(seed,offset))}));
  }
 }
}
