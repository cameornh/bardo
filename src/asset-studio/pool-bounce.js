import {DataTexture,LinearFilter,RedFormat,Vector3} from 'three';
import {opticalDistance} from './polished-shapes.js';

// A light map on one broad, level underside. Sample a patch of the actual
// wave field upstream, then forward splat flux. Convergence brightens the
// receiver without drawing the wave texture directly on the ceiling.
const N=64, stride=N+2;
export function poolMap(){
 const texture=new DataTexture(new Uint8Array(N*N),N,N,RedFormat);
 texture.magFilter=texture.minFilter=LinearFilter;
 return {texture,flux:new Float32Array(N*N),heights:new Float32Array(stride*stride)};
}
export function projectPool(map,sea,solids,sun){
 const {flux,heights,texture}=map;
 if(sun.y<.23)return;
 let area=0,plane;
 for(const s of solids){
  const b=s.shape.primitives[0];
  if(s.optic||!b.box||s.shape.primitives.length!==1)continue;
  const e=s.matrix.elements;
  if(Math.abs(e[1])+Math.abs(e[9])+Math.abs(e[2])+Math.abs(e[8])>.0001)continue;
  const x=Math.abs(e[0])*b.size.x,z=Math.abs(e[10])*b.size.z,y=s.center.y-Math.abs(e[5])*b.size.y;
  if(y-sea.seaLevel>.15&&x*z>area){
   area=x*z;plane={x:s.center.x,z:s.center.z,y,width:2*Math.max(x,z),object:s};
  }
 }
 if(!plane)return;
 const {x,z,y,width}=plane,step=width/N,h=y-sea.seaLevel;
 const ox=x+h*sun.x/sun.y-width/2,oz=z+h*sun.z/sun.y-width/2;
 flux.fill(0);
 for(let j=0;j<stride;j++)for(let i=0;i<stride;i++)
  heights[j*stride+i]=sea.height(ox+(i-.5)*step,oz+(j-.5)*step);
 const origin=new Vector3(),normal=new Vector3(),ray=new Vector3();
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const k=(j+1)*stride+i+1;
  origin.set(ox+(i+.5)*step,heights[k],oz+(j+.5)*step);
  normal.set(heights[k-1]-heights[k+1],2*step,heights[k-stride]-heights[k+stride]).normalize();
  const cosine=normal.dot(sun);
  ray.copy(sun).negate().reflect(normal);
  if(ray.y<=.02||cosine<=0||origin.y>=y)continue;
  const t=(y-origin.y)/ray.y;
  const u=(origin.x+ray.x*t-x)/step+N/2-.5,v=(origin.z+ray.z*t-z)/step+N/2-.5;
  if(u< -1||v< -1||u>=N||v>=N)continue;
  if(solids.some(s=>opticalDistance(s,origin,sun)<Infinity||
   (s!==plane.object&&opticalDistance(s,origin,ray)<t)))continue;
  const energy=cosine*(.02+.98*(1-cosine)**5);
  const a=Math.floor(u),b=Math.floor(v);
  for(let iy=b-1;iy<=b+2;iy++)for(let ix=a-1;ix<=a+2;ix++){
   if(ix<0||iy<0||ix>=N||iy>=N)continue;
   flux[iy*N+ix]+=energy*.32*Math.exp(-((ix-u)**2+(iy-v)**2));
  }
 }
 const pixels=texture.image.data;
 for(let i=0;i<flux.length;i++)pixels[i]=Math.min(255,Math.round(1020*flux[i]));
 texture.needsUpdate=true;
 return plane;
}
