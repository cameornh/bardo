import {insectInputs,sameMotion} from './wildlife-insect-motion.js';
import {hearingMargin} from './wildlife-events.js';
import {skin} from './wildlife-neighbors.js';
import {reserveInputs,reserveOutputs} from './wildlife-metabolism.js';

export function startWildlifeWorker(){
 if(typeof Worker==='undefined')return null;
 try{return new WildlifeRunner(new Worker(new URL('./wildlife-worker.js',import.meta.url),{type:'module'}));}
 catch{return null;}
}

export class WildlifeRunner {
 constructor(worker,spatialOnly=false){
  this.spatialOnly=spatialOnly;
  this.worker=worker;
  this.backend='starting wildlife worker';
  this.stats={batches:0,reserveHits:0,reserveMisses:0,schoolTicks:0,spinePoses:0,hearingQueries:0,insectUpdates:0};
  worker.onmessage=({data})=>{
   if(!this.worker)return;
   this.backend=data.backend;this.reason=data.reason;this.gpuKernels=data.gpuKernels;
   if(data.ready){this.ready=!this.spatialOnly||data.validation===true||data.gpuKernels?.length>0;this.validation=data.validation;return;}
   if(!this.flight)return;
   if(data.insects)this.insects={...this.flight.insects,paths:data.insects};
   if(data.audible)this.hearing={...this.flight.hearing,mask:data.audible};
   this.reserves={...this.flight.reserves,output:data.reserves};
   for(let i=0;i<this.flight.poses.length;i++){
    const {spine,revision}=this.flight.poses[i];
    if(!spine.pending||spine.revision!==revision)continue;
    const offset=spine.offsets??=new Float64Array(4);
    for(let k=0;k<4;k++)offset[k]=data.offsets[4*i+k];
    spine.solvedRevision=revision;this.stats.spinePoses++;
   }
   if(data.activity)this.activityResult={...this.flight.activity,values:data.activity};
   if(data.mask)this.school={...this.flight.school,mask:data.mask};
   this.flight=null;this.stats.batches++;
  };
  worker.onerror=worker.onmessageerror=()=>this.dispose();
 }
 dispose(){
  this.worker?.terminate();this.worker=null;this.ready=false;this.flight=null;
  this.capture=this.reserves=this.school=this.hearing=this.insects=this.activityResult=null;this.backend='local JS';
 }
 activities(climate,wind,weather){
  const last=this.activityResult;
  if(!last||last.speed!==wind?.speed||last.cloud!==weather?.cloudCover||last.rain!==weather?.rainIntensity)return null;
  for(const key in climate)if(last.climate[key]!==climate[key])return null;
  for(const key in last.climate)if(last.climate[key]!==climate[key])return null;
  return last.values;
 }
 begin(count,dt){
  if(!this.ready||this.flight||!(dt>0))return;
  this.capture=this.spatialOnly?{}:{rows:new Float64Array(count*reserveInputs),index:new WeakMap(),agents:[]};
 }
 readReserves(agent,live,out){
  if(this.spatialOnly)return false;
  // Reuse inputs already sampled by this tick. In particular, avoid a second
  // pass calculating every animal's work, exposure, hunger and fatigue.
  const capture=this.capture;
  if(capture){
   const slot=capture.agents.length;
   capture.rows.set(live,slot*reserveInputs);
   capture.index.set(agent,slot);
   capture.agents.push(agent);
  }
  const batch=this.reserves,i=batch?.index.get(agent);
  if(i!==undefined){
   const start=i*reserveInputs;
   let k=4;
   while(k<13 && live[k]===batch.rows[start+k])k++;
   if(k===13){
    for(let j=0;j<reserveOutputs;j++)out[j]=batch.output[i*reserveOutputs+j];
    this.stats.reserveHits++;return true;
   }
  }
  this.stats.reserveMisses++;return false;
 }
 insectMotion(a,dt,seaLevel,player,marsh){
  const batch=this.insects,i=batch?.index.get(a);
  if(i===undefined||batch.dt!==dt||batch.rows[i].marsh!==marsh)return null;
  if(marsh&&batch.seaLevel!==seaLevel)return null;
  const old=batch.player;
  if(!!player!==!!old || (player && (player.x!==old.x||player.y!==old.y||player.z!==old.z||player.speed!==old.speed)))return null;
  let start=batch.rows[i].start;
  for(const pose of batch.paths[i]){
   if(sameMotion(a,start)){this.stats.insectUpdates++;return pose;}
   start=pose;
  }
  return null;
 }
 prepareHearing(field){
  const batch=this.hearing;
  if(!batch)return;
  if(batch.changedAt===field.eventRevision && batch.field===field)return;
  batch.field=field;batch.changedAt=field.eventRevision;
  const changed=batch.changed??=new Uint32Array(2);
  changed.fill(0);
  for(let i=0;i<field.slots.length;i++){
   const s=field.slots[i],j=4*i,p=batch.sources;
   if(s.active && (s.x!==p[j]||s.y!==p[j+1]||s.z!==p[j+2]||s.radius!==p[j+3]))changed[i>>>5]|=1<<(i&31);
  }
 }
 audible(agent,field){
  const b=this.hearing,i=b?.index.get(agent);
  if(i===undefined)return null;
  const j=3*i,p=b.positions;
  if((p[j]-agent.x)**2+(p[j+1]-agent.y)**2+(p[j+2]-agent.z)**2>=hearingMargin**2)return null;
  this.prepareHearing(field);
  const hits=this.audibleSlots??=[];
  hits.length=0;
  for(let word=0;word<b.changed.length;word++){
   let bits=b.mask[2*i+word]|b.changed[word];
   while(bits){
    const k=31-Math.clz32(bits&-bits);
    hits.push(field.slots[word*32+k]);bits&=bits-1;
   }
  }
  this.stats.hearingQueries++;
  return hits;
 }
 candidates(neighborhood){
  const item=this.school,n=neighborhood.count,limit=(skin/2)**2;
  if(!item||item.agents.length!==n)return null;
  for(let i=0;i<n;i++){
   const row=neighborhood.rows[i],j=4*i,p=item.points;
   if(item.agents[i]!==row.agent||p[j+3]!==row.reach||
      (p[j]-row.x)**2+(p[j+1]-row.y)**2+(p[j+2]-row.z)**2>=limit)return null;
  }
  this.stats.schoolTicks++;return item.mask;
 }
 submit(agents,neighborhood,dt,ctx,sectors){
  const capture=this.capture;
  if(!capture)return;
  this.capture=null;
  const listeners=this.spatialOnly?agents.filter(a=>a.alive!==false&&a.emerged):capture.agents;
  const n=listeners.length,index=capture.index??new WeakMap();
  const reserves={rows:capture.rows?.subarray(0,n*reserveInputs)??new Float64Array(),index};
  let hearing;
  if(ctx.stimuli?.slots.length===48){
   const sources=new Float64Array(4*48),positions=new Float64Array(3*n);
   for(let i=0;i<48;i++){
    const s=ctx.stimuli.slots[i],j=4*i;
    sources[j]=s.x;sources[j+1]=s.y;sources[j+2]=s.z;sources[j+3]=s.active?s.radius:-1;
   }
   for(let i=0;i<n;i++){
    const a=listeners[i];
    if(this.spatialOnly)index.set(a,i);
    positions[3*i]=a.x;positions[3*i+1]=a.y;positions[3*i+2]=a.z;
   }
   hearing={sources,positions,index};
  }
  let school,points;
  if(neighborhood.count && neighborhood.count<=512 && (!neighborhood.candidates||this.stats.batches%8===0)){
   points=new Float64Array(neighborhood.count*4);
   const members=[];
   for(let i=0;i<neighborhood.count;i++){
    const row=neighborhood.rows[i],a=row.agent,j=4*i;
    members.push(a);points[j]=a.x;points[j+1]=a.y;points[j+2]=a.z;points[j+3]=row.reach;
   }
   school={points,agents:members};
  }
  const poses=[];
  for(const agent of agents){
   const spine=agent.fishSpine;
   if(spine?.pending&&agent.alive!==false&&!agent.carried)poses.push({spine,revision:spine.revision});
  }
  const shapes=new Float64Array(poses.length*8);
  for(let i=0;i<poses.length;i++)shapes.set(poses[i].spine.shape,8*i);
  let activity;
  const climate=ctx.land.climate;
  if(!this.spatialOnly&&!this.activities(climate,ctx.wind,ctx.weather)){
   activity={climate:{...climate},speed:ctx.wind?.speed,cloud:ctx.weather?.cloudCover,rain:ctx.weather?.rainIntensity,
    guilds:[...new Set(agents.map(a=>a.guild))]};
  }
  let insects;
  if(!this.spatialOnly&&sectors&&ctx.ecology?.insects){
   const rows=[],index=new WeakMap(),p=ctx.stimuli.player;
   for(const sector of sectors.values())for(const a of sector.callSites??[]){
    if(!a.present||a.carried||a.alive===false)continue;
    index.set(a,rows.length);rows.push({start:insectInputs(a),marsh:a.kind==='marsh-conehead'});
   }
   insects={rows,index,dt,seaLevel:ctx.seaLevel,player:p?{x:p.x,y:p.y,z:p.z,speed:p.speed}:null};
  }
  this.flight={reserves,school,poses,activity,hearing,insects};
  try{this.worker.postMessage({insects:insects&&{rows:insects.rows,dt,seaLevel:insects.seaLevel,player:insects.player},points,reserves:reserves.rows,shapes,activity,listeners:hearing?.positions,sources:hearing?.sources},[shapes.buffer]);}catch{this.dispose();}
 }
}
