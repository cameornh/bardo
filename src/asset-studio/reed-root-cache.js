import {groundGridBounds1D} from './wetland-surface.js';

const fade=(distance,lo,hi)=>{
 const t=Math.min(1,Math.max(0,(distance-lo)/(hi-lo)));
 return 1-t*t*(3-2*t);
};

// The triangles under stationary crowns do not change when wind redistributes
// sand. Cache their substrate and barycentric coordinates. Sample each shared
// moving vertex once per refresh, using the same arithmetic as the ground.
export function reedRootCache(land,ex,ez){
 const columns=new Map(),sites=new WeakMap();
 let stamp=0,sand;
 function node(x,z){
  let column=columns.get(x);
  if(!column)columns.set(x,column=new Map());
  let v=column.get(z);
  if(!v){v={x,z,bed:land.height(x,z),weight:fade(Math.hypot(x-ex,z-ez),25,65),stamp:-1};column.set(z,v);}
  return v;
 }
 function height(v){
  if(v.stamp!==stamp){
   v.h=v.bed+((sand?.transportHeight?.(v.x,v.z)??0)*v.weight);
   v.stamp=stamp;
  }
  return v.h;
 }
 function sample(site,lod){
  const {x,z}=site;
  let r=sites.get(site);
  if(!r||r.x!==x||r.z!==z||r.terrainY!==site.terrainY){
   const d=Math.hypot(x-ex,z-ez);
   r={x,z,terrainY:site.terrainY,d,span:Math.max(Math.abs(x-ex),Math.abs(z-ez)),wind:fade(d,25,65),weight:fade(d,72,180)};
   sites.set(site,r);
  }
  if(r.d>=180)return 0;
  if(r.span<=4.5||(lod<2&&r.span<10.5))return (sand?.transportHeight?.(x,z)??0)*r.wind;
  if(!r.a){
   const [x0,x1,fx]=groundGridBounds1D(x,ex),[z0,z1,fz]=groundGridBounds1D(z,ez);
   const lower=fx+fz<=1;
   r.a=lower?node(x0,z0):node(x1,z1);
   r.b=lower?node(x1,z0):node(x0,z1);
   r.c=lower?node(x0,z1):node(x1,z0);
   r.u=lower?fx:1-fx;r.v=lower?fz:1-fz;
   r.bed=site.terrainY??land.height(x,z);
  }
  const a=height(r.a);
  return (a+r.u*(height(r.b)-a)+r.v*(height(r.c)-a)-r.bed)*r.weight;
 }
 sample.outsideDrift=({x,z})=>Math.abs(x-ex)>75||Math.abs(z-ez)>75;
 return {land,ex,ez,refresh(wind){stamp++;sand=wind;return sample;}};
}
