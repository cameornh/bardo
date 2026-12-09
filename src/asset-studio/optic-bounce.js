import {BounceVolume} from './bounce-volume.js';
import {Color,Vector3,Vector4} from 'three';
import {opticalHit,opticalDistance,transformedOptic,traceOptic} from './polished-shapes.js';
import {beamGain} from './ground-caustics.js';

const LIMIT=8;
export function bounceUniforms(){
 const array=()=>({value:Array.from({length:LIMIT},()=>new Vector4())});
 return {bounceStrength:{value:1},bounceCount:{value:0},bounceSite:array(),bounceFlux:array(),bounceAxis:array()};
}
export const bounceGLSL=`
 uniform float bounceStrength;
 uniform int bounceCount;
 uniform vec4 bounceSite[${LIMIT}],bounceFlux[${LIMIT}],bounceAxis[${LIMIT}];
 vec3 focusedBounce(vec3 p,vec3 n){
  if(bounceCount==0)return vec3(0.);
  vec3 total=vec3(0.);

  for(int i=0;i<${LIMIT};i++){
   if(i>=bounceCount)break;
   // Diffuse sites are resolved against world occupancy in SurfaceBounce.
   if(bounceFlux[i].w<.5)break;
   vec3 d=bounceSite[i].xyz-p;
   float q=dot(d,d)*bounceSite[i].w;
   if(q>8.)continue;
   total+=bounceFlux[i].rgb*exp(-q)*max(0.,dot(n,bounceAxis[i].xyz));
  }
  return total*bounceStrength;
 }`;

// World-space first bounce from the lit side of a diffuse solid, or the
// emergent ray of an optic. The floor already has a separate pupil integral.
export function bounceSites(solids,sources,volume){
 const sites=[];
 for(const s of solids)for(const light of sources){
  if(s.object===light.object && s.object)continue;
  const origin=light.position??s.center.clone().addScaledVector(light.direction,-150);
  const ray=s.center.clone().sub(origin).normalize();
  const hit=opticalHit(s,origin,ray);
  if(!hit||solids.some(b=>b!==s&&b.object!==light.object&&opticalDistance(b,origin,ray)<hit.t-.001))continue;
  if(volume?.previous.length&&volume.blocked(hit.point,light.position??hit.point.clone().addScaledVector(ray,-8)))continue;
  let gain=light.position?beamGain(ray.dot(light.direction),light.limit)/(1+hit.t**2/light.range2):1;
  if(gain<.001)continue;
  const color=new Color(s.material.color).multiply(light.color);
  let point=hit.point,axis=hit.normal,width=s.radius*1.25,focus=0;
  if(s.optic){
   const out=traceOptic(s,origin,ray,s.material,hit);
   if(!out)continue;
   let closest=out.direction.y<0?-out.origin.y/out.direction.y:Infinity,receiver;
   for(const other of solids){
    if(other===s)continue;
    const h=opticalHit(other,out.origin,out.direction,.001);
    if(h&&h.t<closest){closest=h.t;receiver=h;}
   }
   if(!receiver)continue;
   point=receiver.point;axis=receiver.normal;focus=1;
   width=s.radius*.46+closest*s.material.roughness;
   gain*=Math.max(0,-axis.dot(out.direction))/(1+.12*closest*closest);
  }else{
   gain*=.65*Math.max(0,-axis.dot(ray))*(1-s.material.metallic);
  }
  color.multiplyScalar(gain);
  const power=Math.max(color.r,color.g,color.b);
  if(power>.002)sites.push({point,axis,width,color,focus,power});
 }
 return sites.sort((a,b)=>b.power-a.power).slice(0,LIMIT);
}

export function updateBounce(view){
 const u=view.shadowUniforms;
 u.bounceCount.value=0;
 // Retain offscreen donors and narrow optical beams in small assemblies.
 // Bound the quadratic visibility work independently of the scene population.
 if(!view.indirectOptics||!u.bounceStrength.value)return;
 if(view.bounceParts?.length||view.bounceVolume)(view.bounceVolume??=new BounceVolume()).update(view);
 const volume=view.bounceVolume;
 if(!view.raySolids.length&&!volume?.patches.length)return;
 const solids=[];
 const parts=view.raySolids;
 const candidates=parts.length<=24?parts:parts.filter(p=>p.optic).concat(parts.filter(p=>!p.optic)).slice(0,24);
 for(const {object,shape,material,optic} of candidates){
  if(!material||!object.visible||!object.parent.visible||material.emission>0)continue;
  object.updateWorldMatrix(true,false);
  const m=object.matrixWorld;
  solids.push({...transformedOptic(shape,m),material,object,optic,
   center:shape.center.clone().applyMatrix4(m),radius:shape.size.length()*m.getMaxScaleOnAxis()});
 }
 const sources=view.activeLamps.map(({object},i)=>({object,position:new Vector3().copy(u.studioLampPosition.value[i]),
  direction:new Vector3().copy(u.studioLampAim.value[i]),limit:u.studioLampAim.value[i].w,
  range2:u.studioLampPosition.value[i].w,color:u.studioLampColor.value[i]}));
 if(view.uniforms.sunDirection.value.y>0)sources.push({direction:view.uniforms.sunDirection.value.clone().normalize().negate(),color:view.uniforms.sunColor.value});
 const sites=bounceSites(solids,sources,volume);
 if(volume){
  for(const {point,axis,material,area} of volume.patches)for(const source of sources){
   const l=source.position?source.position.clone().sub(point):source.direction.clone().negate();
   const d2=l.lengthSq();l.normalize();
   const gain=Math.max(0,axis.dot(l))*(1-material.metallic)*(source.position?
    beamGain(-l.dot(source.direction),source.limit)/(1+d2/source.range2):1);
   if(gain<.01)continue;
   const color=new Color(material.color).multiply(source.color).multiplyScalar(gain*.55*Math.min(1,area));
   const power=Math.max(color.r,color.g,color.b);
   if(power<.002||volume.blocked(point,source.position??point.clone().addScaledVector(l,8)))continue;
   sites.push({point,axis,width:Math.min(2,Math.sqrt(area)*1.35+.3),color,focus:0,power});
  }
 }
 sites.sort((a,b)=>b.focus-a.focus||b.power-a.power);
 for(const {point,width,axis,color,focus} of sites.slice(0,LIMIT)){

  const i=u.bounceCount.value++;
  u.bounceSite.value[i].set(point.x,point.y,point.z,1/(width*width));
  u.bounceAxis.value[i].set(axis.x,axis.y,axis.z,0);
  u.bounceFlux.value[i].set(color.r,color.g,color.b,focus);
 }
}
