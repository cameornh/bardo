const capacity=512;
export async function startPerception(){
 try{
  const response=await fetch(new URL('./perception.wasm',import.meta.url));
  const module=await WebAssembly.compile(await response.arrayBuffer());
  return new Perception(module);
 }catch(error){
  console.warn('Using local wildlife queries',error.message);
  return null;
 }
}

// One private memory per island. Keep current-tick queries synchronous so a
// player action or predation affects the next animal, even during catch-up.
export class Perception{
 constructor(module){
  this.kernel=new WebAssembly.Instance(module).exports;
  const k=this.kernel;
  this.sources=new Float64Array(k.memory.buffer,k.sources(),48*4);
  this.hits=new Uint32Array(k.memory.buffer,k.hits(),48);
  this.events=[];
  this.positions=new Float64Array(k.memory.buffer,k.fish(),4*capacity);
  this.indices=new Int32Array(k.memory.buffer,k.nearest(),5*capacity);
  this.batches=0;
 }

 // Refresh on a new tick or a mid-tick alarm. Keep live stimulus identities in JS.
 refresh(slots){
  let i=0;
  this.events.length=0;
  for(const s of slots){
   if(!s.active)continue;
   this.events.push(s);
   this.sources[i++]=s.x;
   this.sources[i++]=s.y;
   this.sources[i++]=s.z;
   this.sources[i++]=s.radius*s.radius;
  }
 }

 school(rows,count){
  if(!count||count>capacity)return null;
  const positions=this.positions;
  for(let i=0;i<count;i++){
   const row=rows[i],j=4*i;
   positions[j]=row.x;
   positions[j+1]=row.y;
   positions[j+2]=row.z;
   positions[j+3]=row.reach;
  }
  this.kernel.school(count);
  this.batches++;
  return this.indices;
 }
}
