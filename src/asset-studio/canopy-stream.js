// Only distant visual tiles are deferred. Keep the climate at first request,
// even if the tide or weather changes while a batch is running.
export function canopyHabitat({seed,x,z,coastProfile,barrierRunup,regionalPalms,varyPlantTraits,climate,hydrology,windDirX,windDirZ}){
 return {seed,x,z,coastProfile,barrierRunup,regionalPalms,varyPlantTraits,climate:{seaLevelOffset:climate.seaLevelOffset},hydrology:{...hydrology},windDirX,windDirZ};
}

export class CanopyStream{
 constructor(worker,assets,receive,fail,standMeta=null){
  this.worker=worker;
  this.receive=receive;
  this.fail=fail;
  this.pending=new Map();
  this.batch=[];
  worker.onmessage=({data})=>{
   clearTimeout(this.timer);
   for(const [i,job] of this.batch.entries()){
    if(this.pending.get(job.id)!==job)continue;
    this.pending.delete(job.id);
    this.receive(job,data[i]);
   }
   this.batch=[];
   this.send();
  };
  worker.onerror=event=>{event.preventDefault();this.stop();};
  worker.onmessageerror=()=>this.stop();
  worker.postMessage({standMeta,assets:assets.map(({id,name,speciesId,ecology})=>({id,name,speciesId,ecology:{palmRole:ecology?.palmRole}}))});
 }

 request(missing,land,placed=[]){
  this.placed=placed;
  const wanted=new Map();
  let habitat;
  for(const tile of missing){
   const id=(tile.horizon?'h':'m')+tile.key;
   habitat??=canopyHabitat(land);
   const job=this.pending.get(id)??{...tile,id,habitat};
   job.dist=tile.dist;
   wanted.set(id,job);
  }
  this.pending=wanted;
  this.queue=[...wanted.values()].filter(job=>!this.batch.includes(job)).sort((a,b)=>b.dist-a.dist);
  this.send();
 }

 send(){
  if(this.batch.length||!this.queue.length)return;
  // One outstanding message bounds stale work after a camera jump.
  while(this.queue.length&&this.batch.length<32)this.batch.push(this.queue.pop());
  this.timer=setTimeout(()=>this.stop(),8000);
  try{this.worker.postMessage({batch:this.batch,placed:this.placed.map(({x,z})=>({x,z}))});}catch{this.stop();}
 }

 stop(){
  this.dispose();
  this.fail();
 }

 dispose(){
  clearTimeout(this.timer);
  this.worker.onmessage=this.worker.onerror=this.worker.onmessageerror=null;
  this.worker.terminate();
 }
}
