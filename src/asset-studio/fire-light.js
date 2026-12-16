import {Vector3} from 'three';
import {sootRGB} from './fire-spectrum.js';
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
 const radiance=[0,0,0];
 for(const s of p.sources)if(s.site.position.distanceToSquared(center)<1.44){
  const w=s.power*s.flicker,light=s.site.spectrum;
  flux+=w;glow+=s.site.glowW;soot+=s.site.smokeRate;
  const coal=sootRGB(s.site.t);
  for(let c=0;c<3;c++){
   if(light)radiance[c]+=w*(.65*light.hot[c]+.35*light.mid[c])/3.5;
   radiance[c]+=.13*s.site.glowW*coal[c];
  }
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
  const gain=Math.min(18,strength/(92000*scale))/Math.max(1,flux+.13*glow);
  u.studioLampPosition.value[count].set(pos.x,pos.y,pos.z,scale);
  u.studioLampAim.value[count].set(0,-1,0,-1);
  u.studioLampColor.value[count].setRGB(...radiance).multiplyScalar(gain);
  view.activeLamps.push(lamp);count++;
 }
 return count;
}

export function drawFireDetails(world,put){
 const p=world.fire.plume;
 p.ash.draw(put);
 for(const {site:s,size,power,flicker} of p.sources){
  const [x,y,z]=s.fireAnchor??s.position.toArray();
  const value=Math.min(1,(power+s.glowW)/850);
  if(!value)continue;
  if(s.glowW>0)put(x,y+.008,z,size,.027,sootRGB(s.t).map(v=>v*2.8),.68*Math.min(1,s.glowW/850),0,1,0,1);
  if(power>0)put(x,y+.035,z,size*.7,.048,s.spectrum.hot,.53*value*flicker,0,1,0,1,1,s.spectrum);
 }
 for(const b of p.brands.list){
  const dx=b.x-b.prev[0],dy=b.y-b.prev[1],dz=b.z-b.prev[2],len=Math.hypot(dx,dy,dz);
  const glow=Math.min(1,Math.max(0,(b.t-430)/370));
  const r=Math.max(.0015,b.d*.75),h=Math.max(r,b.length*.26);
  const axis=len?[dx/len,dy/len,dz/len]:[1,0,0];
  // A cooling crust, a short incandescent fracture, then a faint wake.
  put(b.x,b.y,b.z,r*3.8,h*1.65,ember,.19*glow,...axis,1);
  put(b.x,b.y,b.z,r*1.45,h,[.26+.65*glow,.044,.009],.93,...axis,1);
  const d=h*.48;
  put(b.x-axis[0]*d,b.y-axis[1]*d,b.z-axis[2]*d,r*.8,h*.63,[4,.06+.42*glow,.016],.96*glow,...axis,1);
  put(b.x+axis[0]*d,b.y+axis[1]*d,b.z+axis[2]*d,r*.55,h*.24,[3.1,.76*glow,.035],.83*glow,...axis,1);
 }
}
