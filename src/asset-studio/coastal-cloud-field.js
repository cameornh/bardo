// Wind carries this regional moisture field past the island. Sample the same
// periodic lattice on the CPU at the station and on the GPU along sky rays.
// A full tile is wider than the visible weather on both sides of the island.
export const FIELD_KM=384, FIELD_SIZE=128;
export function moistureField(seed){
 let s=(seed^0x5ac52971)>>>0;
 const data=new Uint8Array(FIELD_SIZE**2);
 for(const [size,weight] of [[7,.55],[17,.3],[37,.15]]){
  const cells=Float32Array.from({length:size**2},()=> (s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const sample=(x,z)=>cells[(z%size)*size+x%size];
  const smooth=t=>t*t*(3-2*t);
  for(let j=0;j<FIELD_SIZE;j++)for(let i=0;i<FIELD_SIZE;i++){
   const x=i*size/FIELD_SIZE,z=j*size/FIELD_SIZE,u=Math.floor(x),v=Math.floor(z);
   const a=smooth(x-u),b=smooth(z-v);
   const row=y=>sample(u,y)*(1-a)+sample(u+1,y)*a;
   const k=j*FIELD_SIZE+i;
   data[k]=Math.min(255,data[k]+Math.round(255*weight*((1-b)*row(v)+b*row(v+1))));
  }
 }
 return data;
}
export function moistureAt(data,x,z){
 const u=x*FIELD_SIZE/FIELD_KM,v=z*FIELD_SIZE/FIELD_KM;
 const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,mask=FIELD_SIZE-1;
 const row=y=>((1-a)*data[(y&mask)*FIELD_SIZE+(i&mask)]+a*data[(y&mask)*FIELD_SIZE+((i+1)&mask)])/255;
 return (1-b)*row(j)+b*row(j+1);
}
