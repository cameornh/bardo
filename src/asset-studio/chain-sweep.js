// A synchronous projection only needs positions, inverse mass fractions,
// rest spans and the linearized floor. Pack once for all sweeps. Mounted
// links use a virtual first link, axial links can actively change length.
// A hand, wall or self contact needs an interleaved solve instead.
const X=0,Y=1,Z=2,M=3,FLOOR=4,SPAN=5,SHARE=6,CHORD=7,LOAD=8,S=9;
let work=new Float64Array(32*S);
function project(v,i,j,length,share,bend){
 const x=v[j+X]-v[i+X],y=v[j+Y]-v[i+Y],z=v[j+Z]-v[i+Z];
 const r2=x*x+y*y+z*z;
 if(bend&&r2>=length*length)return;
 const d=Math.sqrt(r2);
 if(d<1e-10)return;
 if(bend)share=v[j+M]/(v[j+M]+v[i+M]);
 const e=(d-length)/d;
 v[i+X]+=x*e*share;v[i+Y]+=y*e*share;v[i+Z]+=z*e*share;
 v[j+X]-=x*e*(1-share);v[j+Y]-=y*e*(1-share);v[j+Z]-=z*e*(1-share);
}

export function sweepChain(nodes,passes,h,base,guide,length,chord){
 const start=base?2*S:0,end=start+nodes.length*S;
 if(work.length<end)work=new Float64Array(end*2);
 const v=work;
 for(let k=0;k<end;k+=S){
  const q=k<start?k?base:guide:nodes[(k-start)/S];
  v[k+X]=q.x;v[k+Y]=q.y;v[k+Z]=q.z;v[k+M]=q.m;
  if(k<start)continue;
  v[k+FLOOR]=base?q.ground+q.r:q.ground;
  v[k+LOAD]=0;
  v[k+SPAN]=base?length:q.span;
  v[k+SHARE]=base?q.m/(q.m+v[k-S+M]):q.share;
  v[k+CHORD]=base?chord:q.chord;
 }
 const first=base?start:S;
 for(let pass=0;pass<passes;pass++){
  const reverse=base?!(pass&1):pass&1,step=reverse?-S:S;
  for(let k=reverse?end-S:first;k<end&&k>=first;k+=step){
   const j=base?k:k+S;
   if(j<end)project(v,j-2*S,j,v[k+CHORD],0,true);
   project(v,k-S,k,v[k+SPAN],v[k+SHARE],false);
  }
  for(let k=start;k<end;k+=S){
   if(v[k+Y]<v[k+FLOOR]){
    v[k+LOAD]+=(v[k+FLOOR]-v[k+Y])/h;
    v[k+Y]=v[k+FLOOR];
   }
  }
 }
 for(let k=0;k<end;k+=S){
  const q=k<start?k?base:guide:nodes[(k-start)/S];
  q.x=v[k+X];q.y=v[k+Y];q.z=v[k+Z];
  if(!base)q.normal=v[k+LOAD];
 }
}
