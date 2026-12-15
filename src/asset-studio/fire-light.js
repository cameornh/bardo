import {Vector3} from 'three';
import {MAX_LAMPS} from './lamp-shadows.js';

const ember=[2.8,.39,.036];
// Aggregate the luminous volume into a lower and upper sample. The same
// lamp atlas and material shaders light sand, solids, foliage and ripples.
export function fireLamps(view,world,count){
 const p=world?.fire?.plume;
 if(!p?.sources.length||count>=MAX_LAMPS)return count;
 const u=view.shadowUniforms,eye=view.camera.position;
 let best=null,score=0;
 for(const s of p.sources){
  const value=(s.power+.13*s.site.glowW)/(1+eye.distanceToSquared(s.site.position));
  if(value>score){score=value;best=s;}
 }
 if(!best||score<.5)return count;
 const lamps=p.lights??=Array.from({length:2},()=>({object:{visible:false},position:new Vector3()}));
 const center=best.site.position;
 // Sample the brightest source and any nearby tongues sharing its base.
 let flux=0,soot=0,glow=0;
 for(const s of p.sources)if(s.site.position.distanceToSquared(center)<1.44){
  flux+=s.power*s.flicker;glow+=s.site.glowW;soot+=s.site.smokeRate;
 }
 const number=flux>800&&score>4&&count+1<MAX_LAMPS?2:1;
 const transmission=Math.exp(-Math.min(2,soot*52));
 for(let i=0;i<number;i++){
  const lamp=lamps[i],pos=lamp.position;
  let x=0,y=0,z=0,total=0;
  for(const q of p.particles){
   if(q.kind||q.origin.position.distanceToSquared(center)>=1.44)continue;
   const age=q.age/q.life,weight=Math.max(0,1-Math.abs(age-(i?.56:.18))/.35);
   x+=q.x*weight;y+=q.y*weight;z+=q.z*weight;total+=weight;
  }
  if(total>0)pos.set(x/total,y/total,z/total);
  else pos.copy(center);
  pos.y=Math.max(pos.y,center.y+.045+(i?.36:.12)*best.height);
  const scale=Math.max(.022,best.size**2*2);
  const strength=(flux+.13*glow)*transmission*(number===1?1:i?.36:.64);
  const warm=flux/(1+flux+glow);
  u.studioLampPosition.value[count].set(pos.x,pos.y,pos.z,scale);
  u.studioLampAim.value[count].set(0,-1,0,-1);
  u.studioLampColor.value[count].setRGB(1,.135+.21*warm,.018+.048*warm)
   .multiplyScalar(Math.min(18,strength/(92000*scale)));
  view.activeLamps.push(lamp);count++;
 }
 return count;
}

export function drawFireDetails(world,put){
 const p=world.fire.plume;
 for(const {site:s,size,power,flicker} of p.sources){
  const [x,y,z]=s.fireAnchor??s.position.toArray();
  const value=Math.min(1,(power+s.glowW)/850);
  if(!value)continue;
  put(x,y+.008,z,size,.027,ember,.68*value,0,1,0,1);
  if(power>0)put(x,y+.035,z,size*.7,.048,[3.6,1.24,.18],.53*value*flicker,0,1,0,1);
 }
 for(const b of p.brands.list){
  const dx=b.x-b.prev[0],dy=b.y-b.prev[1],dz=b.z-b.prev[2],len=Math.hypot(dx,dy,dz);
  const glow=Math.min(1,Math.max(0,(b.t-430)/370));
  const r=Math.max(.002,b.d*1.15),h=Math.max(r,b.length*.22,.26*len);
  const axis=len?[dx/len,dy/len,dz/len]:[1,0,0];
  put(b.x,b.y,b.z,r*3,h*1.4,ember,.13*glow,...axis,1);
  put(b.x,b.y,b.z,r,h,[4,.34+.66*glow,.036],.92*glow,...axis,1);
 }
}
