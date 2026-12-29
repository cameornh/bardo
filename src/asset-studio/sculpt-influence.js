// Reject consecutive marks only if none can be the next one to change
// the sample. For a sphere with unequal radii r, the level set at d+k
// fits in a ball of radius max(r) * (1 + (abs(d)+k) / min(r)).
// Box and capsule distances grow at unit rate outside a containing ball.
// Paint needs only the original ball. The f32 margin rounds outwards.
export const groupSize=8;
export function influence(stamps,first,end){
 const bounds=new Float32Array(8*Math.ceil((end-first)/groupSize));
 for(let i=first;i<end;i+=groupSize){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  let radius=0,scale=0;
  for(let j=i;j<Math.min(i+groupSize,end);j++){
   const s=stamps[j],r=s.size;
   for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],s.position[k]);hi[k]=Math.max(hi[k],s.position[k]);
   }
   const size=s.shape==='sphere'?Math.max(...r):s.shape==='capsule'?r[0]+r[1]:Math.hypot(...r);
   const slope=s.mode==='paint'?0:s.shape==='sphere'?size/Math.min(...r):1;
   radius=Math.max(radius,size+slope*s.blend);
   scale=Math.max(scale,slope);
  }
  bounds.set([...lo,scale*1.00001,...hi,radius*1.00001+.001],8*(i-first)/groupSize);
 }
 return bounds;
}
