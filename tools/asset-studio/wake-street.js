import {CELL,AREA,Pools,key} from '../../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../../src/asset-studio/island-shore/face-momentum.js';
import {staggered} from './shore-wake.js';
import {WindSea} from '../../src/asset-studio/ocean.js';

// Froude-similar enlargement on the fixed world grid. For length ratio r,
// speed and time scale as sqrt(r), viscosity and discharge as r^(3/2).
// Output is in the original metres and seconds at all resolutions.
export function street({scale=1,hz=24,seconds=96,sign=1,nu=1e-6,head=.017,axis='x',
  rock=true,seed=.001,mode='shared',record=false}={}){
 const L=20*scale,W=10*scale,h=.28*scale,root=Math.sqrt(scale);
 const dt=1/(hz*root),rate=hz*scale;
 const sea=new WindSea(0,0);
 sea.seaLevel=h;sea.sampleTime(0);sea.openHeight=()=>h;sea.airX=sea.airZ=0;
 const swap=axis==='z';
 const address=(i,j)=>swap?key(j,i):key(i,j);
 const ground=(x,z)=>{
  const i=(swap?z:x)/CELL,j=(swap?x:z)/CELL;
  return Math.abs(i)>L||Math.abs(j)>W||rock&&i*i+j*j<=9*scale*scale?scale:0;
 };
 const p=sea.pools=new Pools(sea,ground);
 p.viscosity=nu*scale*root;
 if(mode==='shared')p.momentum=new FaceMomentum();
 if(mode==='centered')p.faceTransport=staggered;
 const at=(i,j)=>p.cells.get(address(i,j));
 const ends=[],patch=new Map(),rows=[];
 let wet=0;
 for(let j=-W-1;j<=W+1;j++)for(let i=-L-1;i<=L+1;i++){
  const x=(swap?j:i)*CELL,z=(swap?i:j)*CELL,bed=ground(x,z),k=address(i,j);
  patch.set(k,{x,z,k,h:bed,bed});
  if(!bed)wet++;
 }
 p.seat(patch,h);
 for(let j=-W;j<=W;j++)for(let i=-L;i<=L;i++){
  const c=at(i,j);
  if(Math.abs(i)===L)ends.push({c,d:h-Math.sign(i)*sign*head*scale});
  rows.push(c);
 }
 const kick=at(-5*sign*scale,0);
 if(swap)kick.qx=seed*root*scale;else kick.qz=seed*root*scale;
 const vx=c=>swap?c.vz:c.vx,vz=c=>swap?c.vx:c.vz;
 const curl=(i,j)=>(vz(at(i+1,j))-vz(at(i-1,j))-vx(at(i,j+1))+vx(at(i,j-1)))*sign*root/(2*CELL);
 const near=[],far=[],cross=[],frames=[];
 const costs=[];
 let reservoir=0,back=0,speed=0,minimum=Infinity,maximum=0;
 const steps=Math.round(seconds*rate);
 for(let t=0;t<steps;t++){
  for(const {c,d} of ends){
   reservoir+=(d-c.d)*AREA;
   c.d=d;
  }
  const clock=performance.now();
  p.advance(dt);
  if(t>=steps/2){
   costs.push(performance.now()-clock);
   near.push(curl(7*sign*scale,0));
   far.push(curl(12*sign*scale,0));
   cross.push(vz(at(9*sign*scale,0))/root);
   back+=vx(at(5*sign*scale,0))*sign/root;
   speed+=vx(at(-10*sign*scale,0))*sign/root;
   if(t%rate===0)for(const c of rows)if(c.bed===0){
    minimum=Math.min(minimum,c.d/scale);maximum=Math.max(maximum,c.d/scale);
   }
   if(record&&t>=steps-18*rate&&t%Math.max(1,Math.round(rate/12))===0){
    const image=new Float32Array(rows.length*3);
    for(let k=0;k<rows.length;k++){
     const c=rows[k];
     if(!c.d){image[3*k+2]=NaN;continue;}
     image[3*k]=vx(c)/root;image[3*k+1]=vz(c)/root;
     image[3*k+2]=curl(k%(2*L+1)-L,Math.floor(k/(2*L+1))-W)*sign;
    }
    frames.push(image);
   }
  }
 }
 const rms=q=>Math.sqrt(q.reduce((s,v)=>s+v*v,0)/q.length);
 const half=cross.length>>1;
 const early=rms(cross.slice(0,half)),late=rms(cross.slice(half));
 const edges=[];
 for(let i=1;i<cross.length;i++)if(cross[i-1]<=0&&cross[i]>0)
  edges.push(i-cross[i]/(cross[i]-cross[i-1]));
 const intervals=edges.slice(1).map((v,i)=>(v-edges[i])/rate);
 // Never report periods or phase delays for floating point noise.
 const reversal=Math.min(Math.max(...far),-Math.min(...far));
 const resolved=late>.001&&reversal>.01;
 const cycles=resolved?intervals.length:0;
 const period=cycles?intervals.reduce((s,x)=>s+x,0)/cycles:null;
 const jitter=cycles>1?rms(intervals.map(x=>x-period))/period:null;
 const mean=costs.reduce((s,x)=>s+x,0)/costs.length;
 costs.sort((a,b)=>a-b);
 const n=cross.length;
 const result={speed:speed/n,back:back/n,early,late,cycles,period,jitter,minimum,maximum,
  ms:mean,p95:costs[Math.floor(.95*costs.length)],wet,
  residual:(p.volume()+p.transit+p.infiltration-p.initial-p.exchange-reservoir)/scale**3};
 const correlations=lagSeries(near,far,rate);
 const best=correlations.indexOf(Math.max(...correlations));
 result.lag=resolved?best/rate:null;result.coherence=resolved?correlations[best]:null;
 result.spin=rms(near);result.reversal=reversal;
 return {result,frames,near,far,cross,rate,correlations,cols:2*L+1,rows:2*W+1};
}

// Compare the same fixed observation window at every downstream lag.
export function lagSeries(a,b,rate){
 const count=rate*4,n=a.length-count,out=[];
 for(let lag=0;lag<=count;lag++){
  let aa=0,bb=0,ab=0;
  for(let i=0;i<n;i++){
   const u=a[i],v=b[i+lag];
   aa+=u*u;bb+=v*v;ab+=u*v;
  }
  out.push(aa*bb>1e-20?ab/Math.sqrt(aa*bb):0);
 }
 return out;
}
