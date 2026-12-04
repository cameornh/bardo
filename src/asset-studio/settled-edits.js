// Index by destination. The source tile can be arbitrarily far from a drop.
const cell=x=>Math.floor(x/16);
const key=p=>cell(p.x)+','+cell(p.z);
export class SettledEdits extends Map{
 buckets=new Map();
 set(id,pose){
  this.delete(id);
  const k=key(pose);
  if(!this.buckets.has(k))this.buckets.set(k,new Set());
  this.buckets.get(k).add(id);
  return super.set(id,pose);
 }
 delete(id){
  const pose=this.get(id);
  if(!pose)return false;
  const k=key(pose),bucket=this.buckets.get(k);
  bucket.delete(id);
  if(!bucket.size)this.buckets.delete(k);
  return super.delete(id);
 }
 clear(){super.clear();this.buckets.clear();}
 *nearby(x,z,r){
  const x0=cell(x-r),x1=cell(x+r),z0=cell(z-r),z1=cell(z+r);
  // Caller performs the exact radial check.
  if((x1-x0+1)*(z1-z0+1)>=this.size){yield* this;return;}
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
   const bucket=this.buckets.get(i+','+j);
   if(bucket)for(const id of bucket)yield [id,this.get(id)];
  }
 }
}
