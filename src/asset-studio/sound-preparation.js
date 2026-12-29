import {acousticMaterial,birdSounds} from './sound-synthesis.js';
import {cachedBoundary,rememberBoundary} from './sound-props.js';
import {BoundaryChords} from './island-shore/section-rays.js';

const sourceHardness=acousticMaterial().hard;

// Prepare immutable source data only. Never wait for it or put a voice,
// pose, clock or simulation object in the worker.
export class SoundPreparation {
 phrases=new Map();
 constructor(rate){
  this.rate=rate;
 }
 // Start during audio initialization, before the first room probe.
 // Read existing static groups only. Later surveys include moved pieces.
 begin(view){
  const props=view.garden?.props,ear=view.camera.position;
  if(!props?.tiles)return;
  const near=[];
  for(const tile of props.tiles.values())for(const g of tile.groups){
   if(!g.outcrop||g.spent)continue;
   for(const i of g.indices){
    const e=tile.ellipsoids[i];
    if(e.carving)this.consider(near,e,(e.cx-ear.x)**2+(e.cy-ear.y)**2+(e.cz-ear.z)**2);
   }
  }
  this.request(near);
 }
 consider(near,s,distance2){
  // Two 6 m survey cells of lookahead. This affects cache hits only.
  if(distance2<144&&!cachedBoundary(s))near.push({carving:s.carving,planes:s.planes,distance2});
 }
 survey(cells,ear,fauna){
  if(this.pending||this.failed)return;
  const near=[];
  for(const c of cells)for(const s of c.rows)if(s.carving)this.consider(near,s,ear.distanceToSquared(s.center));
  const nearby=a=>birdSounds.has(a.speciesId)&&ear.distanceToSquared(a)<=65**2;
  const calls=!this.phrases.size&&fauna&&(fauna.agents.some(nearby)||fauna.placedLinks.some(nearby));
  this.request(near,calls);
 }
 request(near,calls){
  if(this.pending||this.failed||(!near.length&&!calls))return;
  this.pending=near.sort((a,b)=>a.distance2-b.distance2).slice(0,16);
  clearTimeout(this.timeout);
  try{
   const worker=this.worker??=new Worker(new URL('./sound-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(this.worker!==worker)return;
    if(data.done){
     this.pending=null;
     clearTimeout(this.timeout);
     this.timeout=setTimeout(()=>this.finish(),5000);
    }else if(data.query){
     const s=this.pending[data.index];
     // A synchronous hit may have arrived first.
     if(!cachedBoundary(s))rememberBoundary(s,BoundaryChords.fromTransfer(data.query));
    }else this.phrases.set(data.kind,data.samples);
   };
   worker.onerror=worker.onmessageerror=()=>{if(this.worker===worker)this.finish(true);};
   this.timeout=setTimeout(()=>this.finish(true),10000);
   worker.postMessage({rate:calls?this.rate:0,sections:this.pending});
  }catch{this.finish(true);}
 }
 finish(failed=false){
  clearTimeout(this.timeout);
  this.worker?.terminate();
  this.worker=null;this.pending=null;this.failed=failed;
 }
 dispose(){
  this.finish();
  this.phrases.clear();
 }
 buffer(ctx,kind,variant,material){
  const voices=this.phrases.get(kind),samples=voices?.[variant];
  // The phrase generator filters breath noise by source hardness.
  if(!samples||acousticMaterial(material).hard!==sourceHardness)return;
  if(!(samples instanceof Float32Array))return samples;
  // Only allocate Web Audio storage when a voice is actually heard.
  const buffer=ctx.createBuffer(1,samples.length,this.rate);
  buffer.copyToChannel(samples,0);
  voices[variant]=buffer;
  return buffer;
 }
}
